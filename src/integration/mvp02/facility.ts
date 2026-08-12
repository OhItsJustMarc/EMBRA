/**
 * MVP 0.2E's React-free facility composition.  This module owns integration
 * contracts and derived service projections only.  Electrical and mechanical
 * controllers remain their respective domain adapters; neither adapter writes
 * the other's state.
 */
import {
  mapMvp02ElectricalCommand,
  mvp02ElectricalAlarmIds,
  mvp02ElectricalDomainAdapter,
  mvp02ElectricalEngineering,
  mvp02FailureIds,
  projectMvp02ElectricalControlState,
} from '@/electrical/mvp02';
import type { Mvp02ElectricalCommand, Mvp02ElectricalControlState } from '@/electrical/mvp02';
import {
  createMvp02MechanicalDomainAdapter,
  mapMvp02MechanicalCommand,
  mvp02MechanicalAlarmIds,
  mvp02MechanicalFailureIds,
} from '@/mechanical/mvp02';
import type { Mvp02MechanicalCommand, Mvp02MechanicalControlState } from '@/mechanical/mvp02';
import { createSimulationKernel } from '@/simulation/kernel';
import type {
  CommandResult,
  DomainAction,
  DomainAdapter,
  DomainCommand,
  DomainEvent,
  DomainValidation,
  JsonValue,
  RuntimeState,
  SimulationCommand,
  SimulationDefinitions,
  SimulationKernel,
  SimulationSnapshot,
} from '@/simulation/types';

const domainId = 'mvp02-facility';
const electricalStateEvent = 'domain.mvp02-electrical.state';
const electricalControlEvent = 'domain.mvp02-electrical.control';
const mechanicalStateEvent = 'domain.mvp02-mechanical.state';
const mechanicalControlEvent = 'domain.mvp02-mechanical.control';
const contractEvent = 'domain.mvp02-facility.contract';

type Train = 'A' | 'B';
export type FacilityStatus = 'NORMAL' | 'DEGRADED' | 'CRITICAL' | 'FAILED';
export type ServiceRedundancy = 'REDUNDANT' | 'LOST' | 'NONE';
export type TrainServiceStatus = 'NORMAL' | 'EMERGENCY' | 'UNAVAILABLE';
export type PowerQuality = 'GOOD' | 'UNAVAILABLE';

export interface Mvp02MechanicalTrainPowerContract {
  readonly energized: boolean;
  readonly voltageAcceptable: boolean;
  readonly availableCapacityKw: number;
  readonly connectedDemandKw: number;
  readonly sourcePosture: TrainServiceStatus;
  readonly redundancy: ServiceRedundancy;
  readonly quality: PowerQuality;
}

export interface Mvp02MechanicalPowerProjection {
  readonly trains: Readonly<Record<Train, boolean>>;
  /** Typed downstream contract; mechanical code need not inspect MV/LV topology. */
  readonly service: Readonly<Record<Train, Mvp02MechanicalTrainPowerContract>>;
  readonly equipment: Readonly<
    Record<
      | 'MECH-SWBD-A'
      | 'CHILLER-1'
      | 'CHWP-1'
      | 'CWP-1'
      | 'CT-1-FAN'
      | 'CRAH-1'
      | 'CONTROLS-A'
      | 'MECH-SWBD-B'
      | 'CHILLER-2'
      | 'CHWP-2'
      | 'CRAH-2'
      | 'CONTROLS-B',
      boolean
    >
  >;
}

export interface Mvp02MechanicalDemandProjection {
  readonly trains: Readonly<Record<Train, number>>;
  readonly totalKw: number;
}

export interface Mvp02ItPowerProjection {
  readonly requiredItLoadKw: number;
  readonly deliveredItPowerKw: number;
  readonly unservedItLoadKw: number;
  readonly trainAllocationKw: Readonly<Record<Train, number>>;
  readonly redundancy: ServiceRedundancy;
}

export interface Mvp02CoolingProjection {
  readonly requiredCoolingKw: number;
  readonly deliveredCoolingKw: number;
  readonly unservedCoolingKw: number;
  readonly redundancy: ServiceRedundancy;
}

export interface Mvp02ElectricalTrainLoadingProjection {
  readonly itLoadKw: number;
  readonly mechanicalSwitchboardLoadKw: number;
  readonly lvBusLoadKw: number;
  readonly transformerLoadKw: number;
  readonly generatorLoadKw: number;
  readonly sourceAvailableCapacityKw: number;
  readonly sourceRemainingCapacityKw: number;
}

export interface Mvp02FacilityServiceProjection {
  readonly status: FacilityStatus;
  readonly itPower: Mvp02ItPowerProjection;
  readonly cooling: Mvp02CoolingProjection;
  readonly electricalTrains: Readonly<Record<Train, TrainServiceStatus>>;
  readonly electricalLoading: Readonly<Record<Train, Mvp02ElectricalTrainLoadingProjection>>;
  readonly mechanicalTrains: Readonly<Record<Train, TrainServiceStatus>>;
  readonly sourcePosture: 'UTILITY_NORMAL' | 'EMERGENCY_GENERATION' | 'MIXED' | 'UNAVAILABLE';
}

export interface Mvp02FacilityControlState {
  readonly electrical: Mvp02ElectricalControlState;
  readonly mechanical: Mvp02MechanicalControlState;
  readonly mechanicalPower: Mvp02MechanicalPowerProjection;
  readonly mechanicalDemand: Mvp02MechanicalDemandProjection;
  readonly service: Mvp02FacilityServiceProjection;
}

export type Mvp02FacilityCommand = Mvp02ElectricalCommand | Mvp02MechanicalCommand;

export interface Mvp02FacilityKernel {
  readonly sharedKernel: SimulationKernel;
  getState(): Mvp02FacilityControlState & {
    readonly clock: RuntimeState['clock'];
    readonly alarms: RuntimeState['alarms'];
    readonly failures: RuntimeState['failures'];
    readonly events: readonly DomainEvent[];
  };
  dispatch(command: Mvp02FacilityCommand): CommandResult;
  createSnapshot(): SimulationSnapshot;
  restoreSnapshot(
    snapshot: SimulationSnapshot,
    commandId: string,
    correlationId?: string,
  ): CommandResult;
  reset(commandId: string, correlationId?: string): CommandResult;
  replay(commands?: readonly SimulationCommand[]): ReturnType<SimulationKernel['replay']>;
  checksum(): string;
}

const mechanicalAdapter = createMvp02MechanicalDomainAdapter();

function facilityOf(runtime: RuntimeState): Mvp02FacilityControlState {
  return runtime.domain as unknown as Mvp02FacilityControlState;
}

function withDomain<T extends JsonValue>(runtime: RuntimeState, domain: T): RuntimeState {
  return { ...runtime, domain };
}

function round(value: number): number {
  return Number(value.toFixed(3));
}

function powerProjection(electrical: Mvp02ElectricalControlState): Mvp02MechanicalPowerProjection {
  const energized = (assetId: string) => electrical.projection.assets[assetId]?.energized === true;
  const trainA = energized('MECH-SWBD-A');
  const trainB = energized('MECH-SWBD-B');
  const redundancyFor = (available: boolean): ServiceRedundancy =>
    trainA && trainB ? 'REDUNDANT' : available ? 'LOST' : 'NONE';
  const service = (train: Train, available: boolean): Mvp02MechanicalTrainPowerContract => {
    const trainProjection = electrical.projection.trains[train];
    return {
      energized: available,
      voltageAcceptable:
        available && electrical.projection.assets[`LV-BUS-${train}`]?.nominalVoltageV === 480,
      availableCapacityKw: trainProjection.availableCapacityKw,
      connectedDemandKw: trainProjection.connectedLoadKw,
      sourcePosture: trainStatus(electrical, train),
      redundancy: redundancyFor(available),
      quality: available ? 'GOOD' : 'UNAVAILABLE',
    };
  };
  return {
    trains: { A: trainA, B: trainB },
    service: { A: service('A', trainA), B: service('B', trainB) },
    equipment: {
      'MECH-SWBD-A': trainA,
      'CHILLER-1': trainA,
      'CHWP-1': trainA,
      'CWP-1': trainA,
      'CT-1-FAN': trainA,
      'CRAH-1': trainA,
      'CONTROLS-A': trainA,
      'MECH-SWBD-B': trainB,
      'CHILLER-2': trainB,
      'CHWP-2': trainB,
      'CRAH-2': trainB,
      'CONTROLS-B': trainB,
    },
  };
}

function electricalLoadingProjection(
  electrical: Mvp02ElectricalControlState,
  mechanicalDemand: Mvp02MechanicalDemandProjection,
): Readonly<Record<Train, Mvp02ElectricalTrainLoadingProjection>> {
  return Object.fromEntries(
    (['A', 'B'] as const).map((train) => {
      const status = trainStatus(electrical, train);
      const itLoadKw = electrical.trainDemandKw[train];
      const mechanicalSwitchboardLoadKw = mechanicalDemand.trains[train];
      const lvBusLoadKw = round(itLoadKw + mechanicalSwitchboardLoadKw);
      const sourceAvailableCapacityKw =
        status === 'UNAVAILABLE'
          ? 0
          : status === 'EMERGENCY'
            ? mvp02ElectricalEngineering.generatorCapacityKw
            : mvp02ElectricalEngineering.transformerUsableCapacityKw;
      return [
        train,
        {
          itLoadKw,
          mechanicalSwitchboardLoadKw,
          lvBusLoadKw,
          transformerLoadKw: lvBusLoadKw,
          generatorLoadKw: status === 'EMERGENCY' ? lvBusLoadKw : 0,
          sourceAvailableCapacityKw,
          sourceRemainingCapacityKw: Math.max(0, sourceAvailableCapacityKw - lvBusLoadKw),
        },
      ];
    }),
  ) as Readonly<Record<Train, Mvp02ElectricalTrainLoadingProjection>>;
}

function itPowerProjection(electrical: Mvp02ElectricalControlState): Mvp02ItPowerProjection {
  const trainUsable = (train: Train) =>
    electrical.ups[train].outputAvailable &&
    !electrical.distribution[train].phaseLost &&
    !electrical.distribution[train].tripped;
  const availableA = trainUsable('A');
  const availableB = trainUsable('B');
  const dualA = availableA && availableB ? 250 : availableA ? 500 : 0;
  const dualB = availableA && availableB ? 250 : availableB ? 500 : 0;
  const stsSource = electrical.sts.activeSource;
  const stsServed = stsSource !== 'NONE' && trainUsable(stsSource) ? 100 : 0;
  const trainAllocationKw = {
    A: dualA + (stsSource === 'A' ? stsServed : 0),
    B: dualB + (stsSource === 'B' ? stsServed : 0),
  };
  const deliveredItPowerKw = trainAllocationKw.A + trainAllocationKw.B;
  return {
    requiredItLoadKw: 600,
    deliveredItPowerKw,
    unservedItLoadKw: 600 - deliveredItPowerKw,
    trainAllocationKw,
    redundancy: availableA && availableB ? 'REDUNDANT' : availableA || availableB ? 'LOST' : 'NONE',
  };
}

function cubicDemand(maximumKw: number, speedPercent: number, running: boolean): number {
  return running ? maximumKw * Math.pow(Math.max(0, Math.min(100, speedPercent)) / 100, 3) : 0;
}

/** Frozen 0.2E electrical demand contract; Chiller-2's integral fans are included once. */
function mechanicalDemandProjection(
  mechanical: Mvp02MechanicalControlState,
): Mvp02MechanicalDemandProjection {
  const powered = mechanical.powerAvailability;
  const running = (state: string) => state === 'RUNNING' || state === 'STARTING';
  const chiller1 = mechanical.chillers['CHILLER-1'];
  const chiller2 = mechanical.chillers['CHILLER-2'];
  const crah1 = mechanical.crahs['CRAH-1'];
  const crah2 = mechanical.crahs['CRAH-2'];
  const trainA = powered.A
    ? 5 +
      cubicDemand(
        10,
        mechanical.pumps['CHWP-1'].speedPercent,
        running(mechanical.pumps['CHWP-1'].state),
      ) +
      (running(mechanical.condenser.cwpState) ? 10 : 0) +
      (mechanical.condenser.ctFanAvailable && running(chiller1.state) ? 15 : 0) +
      (running(chiller1.state) ? (111 * chiller1.loadKw) / 600 : 0) +
      cubicDemand(30, crah1.fanSpeedPercent, running(crah1.state))
    : 0;
  const trainB = powered.B
    ? 5 +
      cubicDemand(
        10,
        mechanical.pumps['CHWP-2'].speedPercent,
        running(mechanical.pumps['CHWP-2'].state),
      ) +
      // 194 kW includes Chiller-2's condenser fans; do not add a second fan term.
      (running(chiller2.state) ? (194 * chiller2.loadKw) / 600 : 0) +
      cubicDemand(30, crah2.fanSpeedPercent, running(crah2.state))
    : 0;
  return { trains: { A: round(trainA), B: round(trainB) }, totalKw: round(trainA + trainB) };
}

function trainStatus(electrical: Mvp02ElectricalControlState, train: Train): TrainServiceStatus {
  if (!electrical.projection.assets[`LV-BUS-${train}`]?.energized) return 'UNAVAILABLE';
  return electrical.transfers[train].state === 'NORMAL' ? 'NORMAL' : 'EMERGENCY';
}

function serviceProjection(
  electrical: Mvp02ElectricalControlState,
  mechanical: Mvp02MechanicalControlState,
  power: Mvp02MechanicalPowerProjection,
  mechanicalDemand: Mvp02MechanicalDemandProjection,
): Mvp02FacilityServiceProjection {
  const itPower = itPowerProjection(electrical);
  const requiredCoolingKw = itPower.deliveredItPowerKw;
  const runningChillerCapacity = Object.values(mechanical.chillers).reduce(
    (total, chiller) => total + (chiller.state === 'RUNNING' ? chiller.capacityKw : 0),
    0,
  );
  const crahCooling = Object.values(mechanical.crahs).reduce(
    (total, crah) => total + crah.deliveredCoolingKw,
    0,
  );
  const deliveredCoolingKw = Math.min(requiredCoolingKw, runningChillerCapacity, crahCooling);
  const mechanicalRedundant = power.trains.A && power.trains.B;
  const cooling: Mvp02CoolingProjection = {
    requiredCoolingKw,
    deliveredCoolingKw,
    unservedCoolingKw: requiredCoolingKw - deliveredCoolingKw,
    redundancy: mechanicalRedundant ? 'REDUNDANT' : deliveredCoolingKw > 0 ? 'LOST' : 'NONE',
  };
  const electricalTrains = { A: trainStatus(electrical, 'A'), B: trainStatus(electrical, 'B') };
  const electricalLoading = electricalLoadingProjection(electrical, mechanicalDemand);
  const mechanicalTrains = {
    A: power.trains.A ? electricalTrains.A : 'UNAVAILABLE',
    B: power.trains.B ? electricalTrains.B : 'UNAVAILABLE',
  } as const;
  const sourcePosture =
    electricalTrains.A === 'UNAVAILABLE' && electricalTrains.B === 'UNAVAILABLE'
      ? 'UNAVAILABLE'
      : electricalTrains.A === 'NORMAL' && electricalTrains.B === 'NORMAL'
        ? 'UTILITY_NORMAL'
        : electricalTrains.A === 'EMERGENCY' && electricalTrains.B === 'EMERGENCY'
          ? 'EMERGENCY_GENERATION'
          : 'MIXED';
  const status: FacilityStatus =
    itPower.deliveredItPowerKw === 0
      ? 'FAILED'
      : itPower.unservedItLoadKw > 0 || cooling.unservedCoolingKw > 0
        ? 'CRITICAL'
        : itPower.redundancy !== 'REDUNDANT' ||
            cooling.redundancy !== 'REDUNDANT' ||
            sourcePosture !== 'UTILITY_NORMAL'
          ? 'DEGRADED'
          : 'NORMAL';
  return {
    status,
    itPower,
    cooling,
    electricalTrains,
    electricalLoading,
    mechanicalTrains,
    sourcePosture,
  };
}

function initialState(): Mvp02FacilityControlState {
  const initialElectrical =
    mvp02ElectricalDomainAdapter.initialState as unknown as Mvp02ElectricalControlState;
  const mechanical = mechanicalAdapter.initialState as unknown as Mvp02MechanicalControlState;
  const mechanicalDemand = mechanicalDemandProjection(mechanical);
  const electrical = {
    ...initialElectrical,
    mechanicalDemandKw: mechanicalDemand.trains,
    projection: projectMvp02ElectricalControlState({
      ...initialElectrical,
      mechanicalDemandKw: mechanicalDemand.trains,
    }),
  };
  const mechanicalPower = powerProjection(electrical);
  return {
    electrical,
    mechanical,
    mechanicalPower,
    mechanicalDemand,
    service: serviceProjection(electrical, mechanical, mechanicalPower, mechanicalDemand),
  };
}

function stateAction(
  kind: 'power' | 'demand' | 'cooling-demand' | 'service',
  value: JsonValue,
  correlationId?: string,
): DomainAction {
  return {
    kind: 'event',
    event: {
      type: contractEvent,
      data: { kind, value },
      ...(correlationId === undefined ? {} : { correlationId }),
    },
  };
}

function same(left: unknown, right: unknown): boolean {
  return JSON.stringify(left) === JSON.stringify(right);
}

function correlation(
  runtime: RuntimeState,
  electrical: Mvp02ElectricalControlState,
): string | undefined {
  return electrical.firstOut?.correlationId ?? runtime.events.at(-1)?.correlationId;
}

function facilityAdapter(): DomainAdapter {
  return {
    id: domainId,
    initialState: initialState() as unknown as JsonValue,
    isCommand: (command): command is DomainCommand =>
      command.type === 'domain.command' &&
      (mvp02ElectricalDomainAdapter.isCommand(command) || mechanicalAdapter.isCommand(command)),
    validateCommand: (command, runtime): DomainValidation => {
      const facility = facilityOf(runtime);
      if (mvp02ElectricalDomainAdapter.isCommand(command))
        return mvp02ElectricalDomainAdapter.validateCommand(
          command,
          withDomain(runtime, facility.electrical as unknown as JsonValue),
        );
      if (mechanicalAdapter.isCommand(command))
        return mechanicalAdapter.validateCommand(
          command,
          withDomain(runtime, facility.mechanical as unknown as JsonValue),
        );
      return { accepted: false };
    },
    handleCommand: (command, runtime): readonly DomainAction[] => {
      const facility = facilityOf(runtime);
      if (mvp02ElectricalDomainAdapter.isCommand(command))
        return mvp02ElectricalDomainAdapter.handleCommand(
          command,
          withDomain(runtime, facility.electrical as unknown as JsonValue),
        );
      if (mechanicalAdapter.isCommand(command))
        return mechanicalAdapter.handleCommand(
          command,
          withDomain(runtime, facility.mechanical as unknown as JsonValue),
        );
      return [];
    },
    reduceEvent: (runtime, event) => {
      const facility = facilityOf(runtime);
      if (event.type === electricalStateEvent) {
        return {
          ...runtime,
          domain: {
            ...facility,
            electrical: event.data.state as Mvp02ElectricalControlState,
          } as unknown as JsonValue,
        };
      }
      if (event.type === mechanicalStateEvent) {
        return {
          ...runtime,
          domain: {
            ...facility,
            mechanical: event.data.state as Mvp02MechanicalControlState,
          } as unknown as JsonValue,
        };
      }
      if (event.type === electricalControlEvent || event.type === mechanicalControlEvent)
        return runtime;
      if (event.type !== contractEvent) return undefined;
      const kind = event.data.kind;
      const value = event.data.value;
      if (kind === 'power') {
        const power = value as Mvp02MechanicalPowerProjection;
        return {
          ...runtime,
          domain: {
            ...facility,
            mechanicalPower: power,
            mechanical: { ...facility.mechanical, powerAvailability: power.trains },
          } as unknown as JsonValue,
        };
      }
      if (kind === 'demand') {
        const demand = value as Mvp02MechanicalDemandProjection;
        const itPower = itPowerProjection(facility.electrical);
        return {
          ...runtime,
          domain: {
            ...facility,
            mechanicalDemand: demand,
            electrical: (() => {
              const electrical = {
                ...facility.electrical,
                mechanicalDemandKw: demand.trains,
                // IT load is post-UPS; mechanical demand branches at LV and is
                // kept separate so UPS/PDU protection never includes it.
                trainDemandKw: itPower.trainAllocationKw,
              };
              return {
                ...electrical,
                projection: projectMvp02ElectricalControlState(electrical, runtime),
              };
            })(),
          } as unknown as JsonValue,
        };
      }
      if (kind === 'cooling-demand') {
        const coolingDemandKw = value as number;
        return {
          ...runtime,
          domain: {
            ...facility,
            mechanical: { ...facility.mechanical, coolingDemandKw },
          } as unknown as JsonValue,
        };
      }
      if (kind === 'service') {
        return { ...runtime, domain: { ...facility, service: value } as unknown as JsonValue };
      }
      return runtime;
    },
    onClockAdvanced: (runtime, fromTimeMs, toTimeMs) => {
      const facility = facilityOf(runtime);
      return [
        ...mvp02ElectricalDomainAdapter.onClockAdvanced!(
          withDomain(runtime, facility.electrical as unknown as JsonValue),
          fromTimeMs,
          toTimeMs,
        ),
        ...mechanicalAdapter.onClockAdvanced!(
          withDomain(runtime, facility.mechanical as unknown as JsonValue),
          fromTimeMs,
          toTimeMs,
        ),
      ];
    },
    stabilize: (runtime) => {
      const facility = facilityOf(runtime);
      // The shared kernel calls this repeatedly until no contract or domain
      // reducer produces another immutable action; no simulation time advances.
      const electricalActions =
        mvp02ElectricalDomainAdapter.stabilize?.(
          withDomain(runtime, facility.electrical as unknown as JsonValue),
        ) ?? [];
      const electrical = electricalActions.reduce((current, action) => {
        if (action.kind !== 'event' || action.event.type !== electricalStateEvent) return current;
        return action.event.data?.state as unknown as Mvp02ElectricalControlState;
      }, facility.electrical);
      const mechanicalActions =
        mechanicalAdapter.stabilize?.(
          withDomain(runtime, facility.mechanical as unknown as JsonValue),
        ) ?? [];
      const mechanical = mechanicalActions.reduce((current, action) => {
        if (action.kind !== 'event' || action.event.type !== mechanicalStateEvent) return current;
        return action.event.data?.state as unknown as Mvp02MechanicalControlState;
      }, facility.mechanical);
      const power = powerProjection(electrical);
      const demand = mechanicalDemandProjection(mechanical);
      const coolingDemandKw = itPowerProjection(electrical).deliveredItPowerKw;
      const service = serviceProjection(electrical, mechanical, power, demand);
      const rootCorrelation = correlation(runtime, electrical);
      return [
        ...electricalActions,
        ...mechanicalActions,
        ...(same(power, facility.mechanicalPower)
          ? []
          : [stateAction('power', power as unknown as JsonValue, rootCorrelation)]),
        ...(same(demand, facility.mechanicalDemand)
          ? []
          : [stateAction('demand', demand as unknown as JsonValue, rootCorrelation)]),
        ...(coolingDemandKw === facility.mechanical.coolingDemandKw
          ? []
          : [stateAction('cooling-demand', coolingDemandKw, rootCorrelation)]),
        ...(same(service, facility.service)
          ? []
          : [stateAction('service', service as unknown as JsonValue, rootCorrelation)]),
      ];
    },
    stabilizationSignature: (runtime) => JSON.stringify(facilityOf(runtime)),
    alarmConditions: (runtime) => {
      const facility = facilityOf(runtime);
      return {
        ...mvp02ElectricalDomainAdapter.alarmConditions!(
          withDomain(runtime, facility.electrical as unknown as JsonValue),
        ),
        ...mechanicalAdapter.alarmConditions!(
          withDomain(runtime, facility.mechanical as unknown as JsonValue),
        ),
      };
    },
    alarmCorrelationId: (runtime, alarmId) => {
      const facility = facilityOf(runtime);
      const mechanicalCorrelation = mechanicalAdapter.alarmCorrelationId?.(
        withDomain(runtime, facility.mechanical as unknown as JsonValue),
        alarmId,
      );
      return mechanicalCorrelation ?? correlation(runtime, facility.electrical);
    },
  };
}

const definitions: SimulationDefinitions = {
  id: 'embra-mvp-0.2-integrated-facility',
  equipment: [],
  failures: [...mvp02FailureIds, ...mvp02MechanicalFailureIds].map((id) => ({
    id,
    clearable: true,
  })),
  alarms: [
    ...mvp02ElectricalAlarmIds.map((id) => ({
      id,
      severity:
        id.includes('output-unavailable') || id.includes('lockout') || id.includes('utility')
          ? ('alarm' as const)
          : ('warning' as const),
    })),
    ...mvp02MechanicalAlarmIds.map((id) => ({
      id,
      severity:
        id === 'mechanical-pump-trip' ||
        id === 'mechanical-chiller-trip' ||
        id === 'mechanical-crah-airflow' ||
        id === 'mechanical-basin-low-low'
          ? ('alarm' as const)
          : ('warning' as const),
    })),
  ],
  maxStabilizationIterations: 64,
};

function normalize(command: Mvp02FacilityCommand): SimulationCommand {
  return command.type === 'mvp02.mechanical.command'
    ? mapMvp02MechanicalCommand(command)
    : mapMvp02ElectricalCommand(command as Mvp02ElectricalCommand);
}

/**
 * The one canonical 0.2E facility kernel.  It is intentionally headless and
 * delegates every runtime concern to src/simulation's shared kernel.
 */
export function createMvp02FacilityKernel(): Mvp02FacilityKernel {
  const sharedKernel = createSimulationKernel(definitions, { domainAdapter: facilityAdapter() });
  return {
    sharedKernel,
    getState: () => {
      const state = sharedKernel.getState();
      return {
        ...facilityOf(state),
        clock: state.clock,
        alarms: state.alarms,
        failures: state.failures,
        events: state.events,
      };
    },
    dispatch: (command) => sharedKernel.dispatch(normalize(command)),
    createSnapshot: () => sharedKernel.createSnapshot(),
    restoreSnapshot: (snapshot, commandId, correlationId) =>
      sharedKernel.restoreSnapshot(snapshot, commandId, correlationId),
    reset: (commandId, correlationId) => sharedKernel.reset(commandId, correlationId),
    replay: (commands) => sharedKernel.replay(commands),
    checksum: () => sharedKernel.checksum(),
  };
}
