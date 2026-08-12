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

import { mvp02MechanicalDefinition } from '@/mechanical/mvp02/definition';

const domainId = 'mvp02-mechanical';
const stateEvent = 'domain.mvp02-mechanical.state';
const controlEvent = 'domain.mvp02-mechanical.control';
const e = mvp02MechanicalDefinition.engineering;
const c = e.controls;
const pumpIds = ['CHWP-1', 'CHWP-2'] as const;
const chillerIds = ['CHILLER-1', 'CHILLER-2'] as const;
const crahIds = ['CRAH-1', 'CRAH-2'] as const;
const isolationValveIds = [
  'CHILLER-1-EVAP-ISO-IN',
  'CHILLER-1-EVAP-ISO-OUT',
  'CHILLER-2-EVAP-ISO-IN',
  'CHILLER-2-EVAP-ISO-OUT',
  'CHILLER-1-COND-ISO-IN',
  'CHILLER-1-COND-ISO-OUT',
  'CRAH-1-ISOLATION',
  'CRAH-2-ISOLATION',
] as const;

type PumpState =
  | 'STOPPED'
  | 'START_REQUESTED'
  | 'STARTING'
  | 'RUNNING'
  | 'FAILED_TO_START'
  | 'TRIPPED'
  | 'UNAVAILABLE';
type ChillerState =
  | 'DISABLED'
  | 'WAITING_FOR_FLOW'
  | 'STARTING'
  | 'RUNNING'
  | 'STOPPING'
  | 'FAILED_TO_START'
  | 'TRIPPED'
  | 'UNAVAILABLE';
type CrahState = 'STOPPED' | 'STARTING' | 'RUNNING' | 'AIRFLOW_FAILED' | 'COOLING_LIMITED';
export type Mvp02MechanicalInstrumentQuality = 'GOOD' | 'FAILED' | 'STALE' | 'FORCED' | 'SUSPECT';
type IsolationValvePosition = 'OPEN' | 'CLOSED' | 'OPENING' | 'CLOSING';
export type Mvp02MechanicalSensorMode =
  'NORMAL' | 'DROPOUT' | 'STALE' | 'FORCED' | 'STUCK_HIGH' | 'STUCK_LOW' | 'BIAS' | 'SUSPECT';
export type Mvp02MechanicalAlarmRecoveryClass =
  'AUTO_CLEAR' | 'CONDITION_RECOVERY' | 'LATCHED_MANUAL_RESET';

interface IsolationValveRuntime {
  readonly commandedPosition: 'OPEN' | 'CLOSED';
  readonly physicalPosition: IsolationValvePosition;
  readonly indicatedPosition: IsolationValvePosition;
  readonly controllerObservedPosition: IsolationValvePosition;
  readonly controlPowerAvailable: boolean;
  readonly positionDisagreement: boolean;
  readonly failureMode?: 'STUCK_OPEN' | 'STUCK_CLOSED' | 'FAILED_MOTION' | 'FALSE_INDICATION';
}

interface PumpRuntime {
  readonly state: PumpState;
  readonly commandedRunning: boolean;
  readonly physicalRunning: boolean;
  readonly indicatedRunning: boolean;
  readonly controllerObservedRunning: boolean;
  readonly speedPercent: number;
  readonly flowGpm: number;
  readonly flowProven: boolean;
  readonly flowProofMs: number;
  readonly lowFlowMs: number;
  readonly tripLatched: boolean;
  readonly lockout: boolean;
  readonly startedAtMs?: number;
}

interface ChillerRuntime {
  readonly state: ChillerState;
  readonly capacityKw: number;
  readonly loadKw: number;
  readonly flowProven: boolean;
  readonly tripLatched: boolean;
  readonly lockout: boolean;
  readonly startedAtMs?: number;
  readonly condenserLowFlowMs: number;
  readonly evaporatorLowFlowMs: number;
  readonly highCondenserMs: number;
  readonly condenserWarningMs: number;
  readonly postFlowUntilMs?: number;
  readonly circuit2A: 'RUNNING' | 'FAILED';
  readonly circuit2B: 'STOPPED' | 'RUNNING' | 'FAILED';
  readonly circuitTimerMs: number;
  readonly circuitDestageTimerMs: number;
  readonly highAmbientMs: number;
}

interface CrahRuntime {
  readonly state: CrahState;
  readonly startedAtMs?: number;
  readonly fanSpeedPercent: number;
  readonly commandedAirflowCfm: number;
  readonly actualAirflowCfm: number;
  readonly airflowProven: boolean;
  readonly airflowProofMs: number;
  readonly airflowProofLossMs: number;
  readonly commandedValvePercent: number;
  readonly physicalValvePercent: number;
  readonly indicatedValvePercent: number;
  readonly controllerObservedValvePercent: number;
  readonly branchFlowGpm: number;
  readonly coolingCapable: boolean;
  readonly deliveredCoolingKw: number;
  readonly valveDisagreementMs: number;
  readonly valveDisagreementActive: boolean;
  readonly coolingLimitedMs: number;
}

export interface Mvp02MechanicalControlState {
  readonly controller: {
    readonly state: 'NORMAL' | 'RECOVERING_FLOW' | 'STAGING' | 'DEGRADED';
    readonly leadPumpId: (typeof pumpIds)[number];
    readonly leadChillerId: (typeof chillerIds)[number];
    readonly stageDemandMs: number;
    readonly destageStableMs: number;
    readonly supervisoryDegraded: boolean;
  };
  readonly pumps: Readonly<Record<(typeof pumpIds)[number], PumpRuntime>>;
  readonly chillers: Readonly<Record<(typeof chillerIds)[number], ChillerRuntime>>;
  readonly crahs: Readonly<Record<(typeof crahIds)[number], CrahRuntime>>;
  readonly condenser: {
    readonly cwpState: PumpState;
    readonly flowGpm: number;
    readonly flowProvenMs: number;
    readonly ctFanAvailable: boolean;
    readonly basinLevelPercent: number;
    readonly makeupAvailable: boolean;
    readonly makeupValveOpen: boolean;
    readonly lowBasinMs: number;
    readonly lowLowBasinMs: number;
    readonly lowBasinWarning: boolean;
    readonly lowLowBasinTrip: boolean;
    readonly ecwtF: number;
  };
  readonly bypass: {
    readonly commandedPositionPercent: number;
    readonly physicalPositionPercent: number;
  };
  readonly instruments: Readonly<Record<string, Mvp02MechanicalInstrumentQuality>>;
  readonly isolationValves: Readonly<
    Record<(typeof isolationValveIds)[number], IsolationValveRuntime>
  >;
  readonly sensorValues: Readonly<
    Record<
      string,
      {
        readonly truth: number;
        readonly observed: number;
        readonly quality: Mvp02MechanicalInstrumentQuality;
        readonly configuredMode: Mvp02MechanicalSensorMode;
        readonly activeFailureMode: Mvp02MechanicalSensorMode;
        readonly configuredValue?: number;
        readonly configuredBias?: number;
      }
    >
  >;
  readonly coolingDemandKw: number;
  /**
   * Immutable electrical-service contract supplied by the 0.2E facility
   * integration adapter. It represents upstream eligibility, not a local
   * mechanical equipment failure or trip.
   */
  readonly powerAvailability: Readonly<Record<'A' | 'B', boolean>>;
  readonly chwsF: number;
  readonly outdoorAirF: number;
  readonly effectiveOutdoorAirF: number;
  readonly firstOut?: { readonly failureId: string; readonly correlationId: string };
  readonly alarmPresentation: {
    readonly primaryFailureId?: string;
    readonly causalParentCorrelationId?: string;
    readonly consequentialAlarmIds: readonly string[];
    readonly suppressedFromPrimaryPresentation: readonly string[];
  };
  readonly alarmCorrelations: Readonly<Record<string, string>>;
}

export const mvp02MechanicalFailureIds = [
  'pump:CHWP-1:failed-start',
  'pump:CHWP-1:trip',
  'pump:CHWP-2:failed-start',
  'pump:CHWP-2:trip',
  'pump:CHWP-1:false-running-indication',
  'pump:CHWP-2:false-running-indication',
  'bypass:stuck-closed',
  'bypass:stuck-open',
  'cwp:failed',
  'cwp:failed-start',
  'cwp:trip',
  'ct-fan:failed',
  'makeup:unavailable',
  'basin:leak',
  'chiller:CHILLER-1:failed-start',
  'chiller:CHILLER-2:failed-start',
  'chiller:CHILLER-1:internal-trip',
  'chiller:CHILLER-1:capacity-degraded',
  'sensor:chiller-1-evap:failed',
  'sensor:condenser-flow:failed',
  'sensor:ecwt:failed',
  'chiller2:circuit-2a:failed',
  'chiller2:circuit-2b:failed',
  'chiller2:fan-group-2a:failed',
  'chiller2:fan-group-2b:failed',
  'chiller2:condenser-effectiveness-degraded',
  'ambient:high',
  'crah:CRAH-1:fan-failed',
  'crah:CRAH-2:fan-failed',
  'crah:CRAH-1:airflow-failed',
  'crah:CRAH-2:airflow-failed',
  'crah:CRAH-1:picv-stuck-closed',
  'crah:CRAH-1:picv-stuck-open',
  'crah:CRAH-2:picv-stuck-closed',
  'crah:CRAH-2:picv-stuck-open',
  'crah:CRAH-2:picv-stuck-partial',
  'crah:CRAH-1:picv-false-indication',
  'crah:CRAH-2:picv-false-indication',
  'sensor:evap-flow:failed',
  'sensor:remote-dp:failed',
  'sensor:crah-airflow:failed',
  'sensor:crah-sat:failed',
  'sensor:evap-flow:stale',
  'sensor:evap-flow:forced',
  'sensor:evap-flow:suspect',
  'sensor:remote-dp:stale',
  'sensor:remote-dp:forced',
  'sensor:remote-dp:suspect',
  'sensor:crah-airflow:stale',
  'sensor:crah-sat:stale',
  'sensor:oadb:failed',
  'sensor:evap-flow:stuck-high',
  'sensor:evap-flow:stuck-low',
  'sensor:evap-flow:bias',
  'sensor:condenser-flow:stale',
  'sensor:condenser-flow:forced',
  'sensor:condenser-flow:stuck-high',
  'sensor:condenser-flow:stuck-low',
  'sensor:condenser-flow:bias',
  'sensor:condenser-flow:suspect',
  'sensor:remote-dp:stuck-high',
  'sensor:remote-dp:stuck-low',
  'sensor:remote-dp:bias',
  'sensor:crah-airflow:forced',
  'sensor:crah-airflow:stuck-high',
  'sensor:crah-airflow:stuck-low',
  'sensor:crah-airflow:bias',
  'sensor:crah-airflow:suspect',
  'sensor:crah-sat:forced',
  'sensor:crah-sat:stuck-high',
  'sensor:crah-sat:stuck-low',
  'sensor:crah-sat:bias',
  'sensor:crah-sat:suspect',
  'sensor:ecwt:stale',
  'sensor:ecwt:forced',
  'sensor:ecwt:stuck-high',
  'sensor:ecwt:stuck-low',
  'sensor:ecwt:bias',
  'sensor:ecwt:suspect',
  'sensor:oadb:stale',
  'sensor:oadb:forced',
  'sensor:oadb:stuck-high',
  'sensor:oadb:stuck-low',
  'sensor:oadb:bias',
  'sensor:oadb:suspect',
  'valve:CHILLER-1-EVAP-ISO-IN:stuck-open',
  'valve:CHILLER-1-EVAP-ISO-IN:stuck-closed',
  'valve:CHILLER-1-EVAP-ISO-IN:failed-motion',
  'valve:CHILLER-1-EVAP-ISO-IN:false-indication',
  'valve:CHILLER-1-EVAP-ISO-IN:control-power-loss',
  'valve:CHILLER-1-EVAP-ISO-OUT:stuck-open',
  'valve:CHILLER-1-EVAP-ISO-OUT:stuck-closed',
  'valve:CHILLER-1-EVAP-ISO-OUT:failed-motion',
  'valve:CHILLER-1-EVAP-ISO-OUT:false-indication',
  'valve:CHILLER-1-EVAP-ISO-OUT:control-power-loss',
  'valve:CHILLER-2-EVAP-ISO-IN:stuck-open',
  'valve:CHILLER-2-EVAP-ISO-IN:stuck-closed',
  'valve:CHILLER-2-EVAP-ISO-IN:failed-motion',
  'valve:CHILLER-2-EVAP-ISO-IN:false-indication',
  'valve:CHILLER-2-EVAP-ISO-IN:control-power-loss',
  'valve:CHILLER-2-EVAP-ISO-OUT:stuck-open',
  'valve:CHILLER-2-EVAP-ISO-OUT:stuck-closed',
  'valve:CHILLER-2-EVAP-ISO-OUT:failed-motion',
  'valve:CHILLER-2-EVAP-ISO-OUT:false-indication',
  'valve:CHILLER-2-EVAP-ISO-OUT:control-power-loss',
  'valve:CHILLER-1-COND-ISO-IN:stuck-open',
  'valve:CHILLER-1-COND-ISO-IN:stuck-closed',
  'valve:CHILLER-1-COND-ISO-IN:failed-motion',
  'valve:CHILLER-1-COND-ISO-IN:false-indication',
  'valve:CHILLER-1-COND-ISO-IN:control-power-loss',
  'valve:CHILLER-1-COND-ISO-OUT:stuck-open',
  'valve:CHILLER-1-COND-ISO-OUT:stuck-closed',
  'valve:CHILLER-1-COND-ISO-OUT:failed-motion',
  'valve:CHILLER-1-COND-ISO-OUT:false-indication',
  'valve:CHILLER-1-COND-ISO-OUT:control-power-loss',
  'valve:CRAH-1-ISOLATION:stuck-open',
  'valve:CRAH-1-ISOLATION:stuck-closed',
  'valve:CRAH-1-ISOLATION:failed-motion',
  'valve:CRAH-1-ISOLATION:false-indication',
  'valve:CRAH-1-ISOLATION:control-power-loss',
  'valve:CRAH-2-ISOLATION:stuck-open',
  'valve:CRAH-2-ISOLATION:stuck-closed',
  'valve:CRAH-2-ISOLATION:failed-motion',
  'valve:CRAH-2-ISOLATION:false-indication',
  'valve:CRAH-2-ISOLATION:control-power-loss',
] as const;
export type Mvp02MechanicalFailureId = (typeof mvp02MechanicalFailureIds)[number];

export const mvp02MechanicalAlarmRecovery = {
  'mechanical-pump-trip': 'LATCHED_MANUAL_RESET',
  'mechanical-chiller-trip': 'LATCHED_MANUAL_RESET',
  'mechanical-condenser-warning': 'AUTO_CLEAR',
  'mechanical-ambient-warning': 'AUTO_CLEAR',
  'mechanical-crah-airflow': 'CONDITION_RECOVERY',
  'mechanical-cooling-limited': 'CONDITION_RECOVERY',
  'mechanical-valve-disagreement': 'AUTO_CLEAR',
  'mechanical-isolation-valve-disagreement': 'AUTO_CLEAR',
  'mechanical-basin-low': 'AUTO_CLEAR',
  'mechanical-basin-low-low': 'CONDITION_RECOVERY',
  'mechanical-instrument': 'CONDITION_RECOVERY',
} as const satisfies Readonly<Record<string, Mvp02MechanicalAlarmRecoveryClass>>;

export interface Mvp02MechanicalSensorConfiguration {
  readonly mode: Mvp02MechanicalSensorMode;
  readonly value?: number;
  readonly bias?: number;
}

export type Mvp02MechanicalCommand =
  | SimulationCommand
  | {
      readonly id: string;
      readonly correlationId?: string;
      readonly type: 'mvp02.mechanical.command';
      readonly action:
        | 'PUMP_START'
        | 'PUMP_STOP'
        | 'PUMP_RESET'
        | 'CHILLER_START'
        | 'CHILLER_STOP'
        | 'CHILLER_RESET'
        | 'CRAH_START'
        | 'ISOLATION_VALVE_OPEN'
        | 'ISOLATION_VALVE_CLOSE'
        | 'SET_DEMAND'
        | 'SET_CHWS'
        | 'SET_AMBIENT'
        | 'SET_BASIN'
        | 'SET_INSTRUMENT'
        | 'SET_SENSOR_MODE';
      readonly equipmentId?: string;
      readonly value?:
        number | Mvp02MechanicalInstrumentQuality | Mvp02MechanicalSensorConfiguration;
    };

export interface Mvp02MechanicalKernel {
  readonly sharedKernel: SimulationKernel;
  getState(): Mvp02MechanicalControlState & {
    readonly clock: RuntimeState['clock'];
    readonly alarms: RuntimeState['alarms'];
    readonly failures: RuntimeState['failures'];
    readonly events: readonly DomainEvent[];
  };
  dispatch(command: Mvp02MechanicalCommand): CommandResult;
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

function initialPump(state: PumpState): PumpRuntime {
  const running = state === 'RUNNING';
  return {
    state,
    commandedRunning: running,
    physicalRunning: running,
    indicatedRunning: running,
    controllerObservedRunning: running,
    speedPercent: running ? (e.singleChillerBypassTargetGpm / e.chwpRatedFlowGpm) * 100 : 0,
    flowGpm: running ? e.singleChillerBypassTargetGpm : 0,
    flowProven: running,
    flowProofMs: running ? c.pumpFlowProofMs : 0,
    lowFlowMs: 0,
    tripLatched: false,
    lockout: false,
  };
}

function initialCrah(): CrahRuntime {
  return {
    state: 'RUNNING',
    fanSpeedPercent: 45,
    commandedAirflowCfm: 47_400,
    actualAirflowCfm: 47_400,
    airflowProven: true,
    airflowProofMs: c.crahAirflowProofMs,
    airflowProofLossMs: 0,
    commandedValvePercent: 49,
    physicalValvePercent: 49,
    indicatedValvePercent: 49,
    controllerObservedValvePercent: 49,
    branchFlowGpm: 171,
    coolingCapable: true,
    deliveredCoolingKw: 300,
    valveDisagreementMs: 0,
    valveDisagreementActive: false,
    coolingLimitedMs: 0,
  };
}

function initialIsolationValve(): IsolationValveRuntime {
  return {
    commandedPosition: 'OPEN',
    physicalPosition: 'OPEN',
    indicatedPosition: 'OPEN',
    controllerObservedPosition: 'OPEN',
    controlPowerAvailable: true,
    positionDisagreement: false,
  };
}

function initialSensor(truth: number) {
  return {
    truth,
    observed: truth,
    quality: 'GOOD' as const,
    configuredMode: 'NORMAL' as const,
    activeFailureMode: 'NORMAL' as const,
  };
}

function initialState(): Mvp02MechanicalControlState {
  return {
    controller: {
      state: 'NORMAL',
      leadPumpId: 'CHWP-1',
      leadChillerId: 'CHILLER-1',
      stageDemandMs: 0,
      destageStableMs: 0,
      supervisoryDegraded: false,
    },
    pumps: { 'CHWP-1': initialPump('RUNNING'), 'CHWP-2': initialPump('STOPPED') },
    chillers: {
      'CHILLER-1': {
        state: 'RUNNING',
        capacityKw: 650,
        loadKw: 600,
        flowProven: true,
        tripLatched: false,
        lockout: false,
        condenserLowFlowMs: 0,
        evaporatorLowFlowMs: 0,
        highCondenserMs: 0,
        condenserWarningMs: 0,
        circuit2A: 'RUNNING',
        circuit2B: 'STOPPED',
        circuitTimerMs: 0,
        circuitDestageTimerMs: 0,
        highAmbientMs: 0,
      },
      'CHILLER-2': {
        state: 'DISABLED',
        capacityKw: 650,
        loadKw: 0,
        flowProven: false,
        tripLatched: false,
        lockout: false,
        condenserLowFlowMs: 0,
        evaporatorLowFlowMs: 0,
        highCondenserMs: 0,
        condenserWarningMs: 0,
        circuit2A: 'RUNNING',
        circuit2B: 'STOPPED',
        circuitTimerMs: 0,
        circuitDestageTimerMs: 0,
        highAmbientMs: 0,
      },
    },
    crahs: { 'CRAH-1': initialCrah(), 'CRAH-2': initialCrah() },
    condenser: {
      cwpState: 'RUNNING',
      flowGpm: 550,
      flowProvenMs: c.condenserFlowProofMs,
      ctFanAvailable: true,
      basinLevelPercent: 100,
      makeupAvailable: true,
      makeupValveOpen: false,
      lowBasinMs: 0,
      lowLowBasinMs: 0,
      lowBasinWarning: false,
      lowLowBasinTrip: false,
      ecwtF: 85,
    },
    bypass: { commandedPositionPercent: 0, physicalPositionPercent: 0 },
    instruments: {
      'evap-flow': 'GOOD',
      'condenser-flow': 'GOOD',
      'remote-dp': 'GOOD',
      'crah-airflow': 'GOOD',
      'crah-sat': 'GOOD',
      ecwt: 'GOOD',
      oadb: 'GOOD',
    },
    isolationValves: Object.fromEntries(
      isolationValveIds.map((id) => [id, initialIsolationValve()]),
    ) as Mvp02MechanicalControlState['isolationValves'],
    sensorValues: {
      'evap-flow': initialSensor(e.singleChillerBypassTargetGpm),
      'condenser-flow': initialSensor(e.chiller1CondenserPumpFlowGpm),
      'remote-dp': initialSensor(e.remoteDifferentialPressurePsi),
      'crah-airflow': initialSensor(47_400),
      'crah-sat': initialSensor(e.crahSupplyAirSetpointF),
      ecwt: initialSensor(85),
      oadb: initialSensor(e.chiller2ReferenceOutdoorAirF),
    },
    coolingDemandKw: e.designCoolingLoadKw,
    powerAvailability: { A: true, B: true },
    chwsF: e.chilledWaterSupplySetpointF,
    outdoorAirF: e.chiller2ReferenceOutdoorAirF,
    effectiveOutdoorAirF: e.chiller2ReferenceOutdoorAirF,
    alarmPresentation: {
      consequentialAlarmIds: [],
      suppressedFromPrimaryPresentation: [],
    },
    alarmCorrelations: {},
  };
}

function stateOf(runtime: RuntimeState): Mvp02MechanicalControlState {
  return runtime.domain as unknown as Mvp02MechanicalControlState;
}

function stateAction(state: Mvp02MechanicalControlState, correlationId?: string): DomainAction {
  return {
    kind: 'event',
    event: {
      type: stateEvent,
      data: { state: state as unknown as JsonValue },
      ...(correlationId === undefined ? {} : { correlationId }),
    },
  };
}

function eventAction(
  kind: string,
  data: Readonly<Record<string, JsonValue>> = {},
  correlationId?: string,
): DomainAction {
  return {
    kind: 'event',
    event: {
      type: controlEvent,
      data: { kind, ...data },
      ...(correlationId === undefined ? {} : { correlationId }),
    },
  };
}

function schedule(id: string, dueAtMs: number, correlationId: string): DomainAction {
  return {
    kind: 'schedule',
    schedule: {
      scheduleId: id,
      dueAtMs,
      correlationId,
      command: { id, correlationId, type: 'domain.command', domainId, action: 'due' },
    },
  };
}

function active(runtime: RuntimeState, id: Mvp02MechanicalFailureId): boolean {
  return runtime.failures[id]?.active === true;
}

function capacityAtAmbient(ambientF: number): number {
  if (ambientF <= 100) return 650;
  if (ambientF <= 120) return 650 - ((ambientF - 100) * 130) / 20;
  if (ambientF <= 130) return 520 - ((ambientF - 120) * 130) / 10;
  return 390;
}

function sensorModeFor(
  runtime: RuntimeState,
  sensorId: string,
  configured: Mvp02MechanicalSensorMode,
): Mvp02MechanicalSensorMode {
  const modes: readonly [Mvp02MechanicalSensorMode, string][] = [
    ['DROPOUT', 'failed'],
    ['STALE', 'stale'],
    ['FORCED', 'forced'],
    ['STUCK_HIGH', 'stuck-high'],
    ['STUCK_LOW', 'stuck-low'],
    ['BIAS', 'bias'],
    ['SUSPECT', 'suspect'],
  ];
  return (
    modes.find(([, suffix]) =>
      active(runtime, `sensor:${sensorId}:${suffix}` as Mvp02MechanicalFailureId),
    )?.[0] ?? configured
  );
}

function qualityForMode(mode: Mvp02MechanicalSensorMode): Mvp02MechanicalInstrumentQuality {
  if (mode === 'DROPOUT') return 'FAILED';
  if (mode === 'STALE') return 'STALE';
  if (mode === 'FORCED' || mode === 'STUCK_HIGH' || mode === 'STUCK_LOW' || mode === 'BIAS')
    return 'FORCED';
  if (mode === 'SUSPECT') return 'SUSPECT';
  return 'GOOD';
}

function observedSensor(
  previous: Mvp02MechanicalControlState['sensorValues'][string],
  truth: number,
  mode: Mvp02MechanicalSensorMode,
): Mvp02MechanicalControlState['sensorValues'][string] {
  const quality = qualityForMode(mode);
  const configuredValue = previous.configuredValue;
  const configuredBias = previous.configuredBias;
  const observed =
    mode === 'DROPOUT'
      ? 0
      : mode === 'STALE'
        ? previous.observed
        : mode === 'FORCED'
          ? (configuredValue ?? previous.observed)
          : mode === 'STUCK_HIGH'
            ? (configuredValue ?? truth)
            : mode === 'STUCK_LOW'
              ? (configuredValue ?? truth)
              : mode === 'BIAS'
                ? truth + (configuredBias ?? 0)
                : truth;
  return {
    truth,
    observed,
    quality,
    configuredMode: previous.configuredMode,
    activeFailureMode: mode,
    ...(configuredValue === undefined ? {} : { configuredValue }),
    ...(configuredBias === undefined ? {} : { configuredBias }),
  };
}

function valveFailureMode(
  runtime: RuntimeState,
  id: (typeof isolationValveIds)[number],
): IsolationValveRuntime['failureMode'] {
  if (active(runtime, `valve:${id}:stuck-open` as Mvp02MechanicalFailureId)) return 'STUCK_OPEN';
  if (active(runtime, `valve:${id}:stuck-closed` as Mvp02MechanicalFailureId))
    return 'STUCK_CLOSED';
  if (active(runtime, `valve:${id}:failed-motion` as Mvp02MechanicalFailureId))
    return 'FAILED_MOTION';
  if (active(runtime, `valve:${id}:false-indication` as Mvp02MechanicalFailureId))
    return 'FALSE_INDICATION';
  return undefined;
}

function deriveIsolationValves(
  state: Mvp02MechanicalControlState,
  runtime: RuntimeState,
  deltaMs: number,
): Mvp02MechanicalControlState['isolationValves'] {
  return Object.fromEntries(
    isolationValveIds.map((id) => {
      const previous = state.isolationValves[id];
      const failureMode = valveFailureMode(runtime, id);
      const controlPowerAvailable = !active(
        runtime,
        `valve:${id}:control-power-loss` as Mvp02MechanicalFailureId,
      );
      const physicalPosition =
        failureMode === 'STUCK_OPEN'
          ? 'OPEN'
          : failureMode === 'STUCK_CLOSED'
            ? 'CLOSED'
            : failureMode === 'FAILED_MOTION' || !controlPowerAvailable
              ? previous.physicalPosition
              : (previous.physicalPosition === 'OPENING' ||
                    previous.physicalPosition === 'CLOSING') &&
                  deltaMs === 0
                ? previous.physicalPosition
                : previous.commandedPosition;
      const indicatedPosition =
        failureMode === 'FALSE_INDICATION'
          ? physicalPosition === 'OPEN'
            ? 'CLOSED'
            : 'OPEN'
          : physicalPosition;
      return [
        id,
        {
          ...previous,
          physicalPosition,
          indicatedPosition,
          controllerObservedPosition: indicatedPosition,
          controlPowerAvailable,
          positionDisagreement: indicatedPosition !== physicalPosition,
          failureMode,
        },
      ];
    }),
  ) as Mvp02MechanicalControlState['isolationValves'];
}

function valvePathIsOpen(
  valves: Mvp02MechanicalControlState['isolationValves'],
  ids: readonly (typeof isolationValveIds)[number][],
): boolean {
  return ids.every(
    (id) =>
      valves[id].physicalPosition === 'OPEN' && valves[id].controllerObservedPosition === 'OPEN',
  );
}

function correlationForFailure(runtime: RuntimeState, failureId: string): string | undefined {
  return [...runtime.events]
    .reverse()
    .find((event) => event.type === 'failure.activated' && event.data.failureId === failureId)
    ?.correlationId;
}

function activeFailureCorrelation(
  runtime: RuntimeState,
  candidates: readonly string[],
): string | undefined {
  const failureId = candidates.find((candidate) =>
    active(runtime, candidate as Mvp02MechanicalFailureId),
  );
  return failureId === undefined ? undefined : correlationForFailure(runtime, failureId);
}

function buildAlarmCorrelations(runtime: RuntimeState): Readonly<Record<string, string>> {
  const sources: Readonly<Record<string, readonly string[]>> = {
    'mechanical-pump-trip': ['pump:CHWP-1:trip', 'pump:CHWP-2:trip'],
    'mechanical-chiller-trip': [
      'chiller:CHILLER-1:internal-trip',
      'cwp:failed',
      'cwp:trip',
      'ct-fan:failed',
      'pump:CHWP-1:trip',
      'pump:CHWP-2:trip',
      'ambient:high',
    ],
    'mechanical-condenser-warning': ['ct-fan:failed', 'sensor:ecwt:failed'],
    'mechanical-ambient-warning': ['ambient:high', 'sensor:oadb:failed'],
    'mechanical-crah-airflow': [
      'crah:CRAH-1:fan-failed',
      'crah:CRAH-2:fan-failed',
      'crah:CRAH-1:airflow-failed',
      'crah:CRAH-2:airflow-failed',
      'sensor:crah-airflow:failed',
    ],
    'mechanical-cooling-limited': [
      'crah:CRAH-1:picv-stuck-closed',
      'crah:CRAH-2:picv-stuck-closed',
      'crah:CRAH-2:picv-stuck-partial',
    ],
    'mechanical-valve-disagreement': [
      'crah:CRAH-1:picv-false-indication',
      'crah:CRAH-2:picv-false-indication',
    ],
    'mechanical-isolation-valve-disagreement': isolationValveIds.map(
      (id) => `valve:${id}:false-indication`,
    ),
    'mechanical-basin-low': ['basin:leak', 'makeup:unavailable'],
    'mechanical-basin-low-low': ['basin:leak', 'makeup:unavailable'],
    'mechanical-instrument': mvp02MechanicalFailureIds.filter((id) => id.startsWith('sensor:')),
  };
  return Object.fromEntries(
    Object.entries(sources)
      .map(([alarmId, failures]) => [alarmId, activeFailureCorrelation(runtime, failures)] as const)
      .filter(([, correlationId]) => correlationId !== undefined),
  ) as Readonly<Record<string, string>>;
}

function targetPumpFlow(state: Mvp02MechanicalControlState): number {
  const activeChillers = chillerIds.filter((id) =>
    ['STARTING', 'RUNNING'].includes(state.chillers[id].state),
  ).length;
  const activePumps = pumpIds.filter((id) =>
    ['STARTING', 'RUNNING'].includes(state.pumps[id].state),
  ).length;
  return activeChillers >= 2 || activePumps >= 2
    ? e.twoChillerBypassTargetGpm
    : activeChillers === 1 || activePumps === 1
      ? e.singleChillerBypassTargetGpm
      : 0;
}

function runningPumps(state: Mvp02MechanicalControlState): readonly (typeof pumpIds)[number][] {
  return pumpIds.filter((id) => ['STARTING', 'RUNNING'].includes(state.pumps[id].state));
}

function updatePump(
  pump: PumpRuntime,
  targetFlowGpm: number,
  deltaMs: number,
  failed: boolean,
): PumpRuntime {
  if (failed)
    return {
      ...pump,
      state: 'TRIPPED',
      speedPercent: 0,
      flowGpm: 0,
      flowProven: false,
      tripLatched: true,
      lockout: true,
    };
  if (!['STARTING', 'RUNNING'].includes(pump.state)) return pump;
  const targetSpeed =
    targetFlowGpm === 0
      ? 0
      : Math.max(
          c.pumpMinimumSpeedPercent,
          Math.min(c.pumpMaximumSpeedPercent, (targetFlowGpm / e.chwpRatedFlowGpm) * 100),
        );
  const ramp = (c.pumpRampPercentPerSecond * deltaMs) / 1000;
  const speedPercent = Math.min(targetSpeed, pump.speedPercent + ramp);
  const flowGpm = (speedPercent / 100) * e.chwpRatedFlowGpm;
  const meetsFlow = flowGpm >= e.chillerMinimumEvaporatorFlowGpm;
  const flowProofMs = meetsFlow ? pump.flowProofMs + deltaMs : 0;
  const lowFlowMs = pump.state === 'RUNNING' && !meetsFlow ? pump.lowFlowMs + deltaMs : 0;
  if (lowFlowMs >= c.pumpLowFlowTripMs)
    return {
      ...pump,
      state: 'TRIPPED',
      speedPercent: 0,
      flowGpm: 0,
      flowProven: false,
      tripLatched: true,
      lockout: true,
      lowFlowMs,
    };
  return {
    ...pump,
    state: flowProofMs >= c.pumpFlowProofMs ? 'RUNNING' : pump.state,
    speedPercent,
    flowGpm,
    flowProven: flowProofMs >= c.pumpFlowProofMs,
    flowProofMs,
    lowFlowMs,
  };
}

/**
 * Applies the immutable upstream electrical-service contract after local
 * mechanical derivation.  Losing a train makes its assets ineligible; it is
 * deliberately not represented as a local failed-start, trip, or failure
 * injection.  Restoring a train restores eligibility without stealing the
 * current recovery lead back from the healthy train.
 */
function applyElectricalEligibility(
  state: Mvp02MechanicalControlState,
  now: number,
): Mvp02MechanicalControlState {
  const unavailablePump = (pump: PumpRuntime): PumpRuntime => ({
    ...pump,
    state: 'UNAVAILABLE',
    commandedRunning: false,
    physicalRunning: false,
    indicatedRunning: false,
    controllerObservedRunning: false,
    speedPercent: 0,
    flowGpm: 0,
    flowProven: false,
    flowProofMs: 0,
    lowFlowMs: 0,
    startedAtMs: undefined,
  });
  const unavailableChiller = (chiller: ChillerRuntime): ChillerRuntime => ({
    ...chiller,
    state: 'UNAVAILABLE',
    capacityKw: 0,
    loadKw: 0,
    flowProven: false,
    startedAtMs: undefined,
  });
  const unavailableCrah = (crah: CrahRuntime): CrahRuntime => ({
    ...crah,
    state: 'STOPPED',
    fanSpeedPercent: 0,
    commandedAirflowCfm: 0,
    actualAirflowCfm: 0,
    airflowProven: false,
    airflowProofMs: 0,
    branchFlowGpm: 0,
    coolingCapable: false,
    deliveredCoolingKw: 0,
    startedAtMs: undefined,
  });
  const restorePump = (pump: PumpRuntime): PumpRuntime =>
    pump.state === 'UNAVAILABLE' ? initialPump('STOPPED') : pump;
  const restoreChiller = (chiller: ChillerRuntime): ChillerRuntime =>
    chiller.state === 'UNAVAILABLE'
      ? { ...chiller, state: 'DISABLED', capacityKw: 650, loadKw: 0, flowProven: false }
      : chiller;
  const restoreCrah = (crah: CrahRuntime): CrahRuntime =>
    crah.state === 'STOPPED' && crah.actualAirflowCfm === 0
      ? { ...crah, state: 'STARTING', startedAtMs: now }
      : crah;

  const pumps = { ...state.pumps };
  const chillers = { ...state.chillers };
  const crahs = { ...state.crahs };
  let condenser = state.condenser;
  let controller = state.controller;

  if (!state.powerAvailability.A) {
    pumps['CHWP-1'] = unavailablePump(pumps['CHWP-1']);
    chillers['CHILLER-1'] = unavailableChiller(chillers['CHILLER-1']);
    crahs['CRAH-1'] = unavailableCrah(crahs['CRAH-1']);
    condenser = {
      ...condenser,
      cwpState: 'UNAVAILABLE',
      flowGpm: 0,
      flowProvenMs: 0,
      ctFanAvailable: false,
    };
  } else {
    pumps['CHWP-1'] = restorePump(pumps['CHWP-1']);
    chillers['CHILLER-1'] = restoreChiller(chillers['CHILLER-1']);
    crahs['CRAH-1'] = restoreCrah(crahs['CRAH-1']);
    if (condenser.cwpState === 'UNAVAILABLE') {
      condenser = { ...condenser, cwpState: 'RUNNING', ctFanAvailable: true };
    }
  }

  if (!state.powerAvailability.B) {
    pumps['CHWP-2'] = unavailablePump(pumps['CHWP-2']);
    chillers['CHILLER-2'] = unavailableChiller(chillers['CHILLER-2']);
    crahs['CRAH-2'] = unavailableCrah(crahs['CRAH-2']);
  } else {
    pumps['CHWP-2'] = restorePump(pumps['CHWP-2']);
    chillers['CHILLER-2'] = restoreChiller(chillers['CHILLER-2']);
    crahs['CRAH-2'] = restoreCrah(crahs['CRAH-2']);
  }

  if (
    state.powerAvailability.B &&
    !state.powerAvailability.A &&
    pumps['CHWP-2'].state === 'STOPPED'
  ) {
    pumps['CHWP-2'] = {
      ...pumps['CHWP-2'],
      state: 'STARTING',
      speedPercent: c.pumpStartupSpeedPercent,
      startedAtMs: now,
    };
    controller = { ...controller, state: 'RECOVERING_FLOW', leadPumpId: 'CHWP-2' };
  }
  if (
    state.powerAvailability.A &&
    state.powerAvailability.B &&
    pumps['CHWP-1'].state === 'STOPPED' &&
    chillers['CHILLER-1'].state === 'DISABLED' &&
    controller.leadChillerId === 'CHILLER-1'
  ) {
    pumps['CHWP-1'] = {
      ...pumps['CHWP-1'],
      state: 'STARTING',
      speedPercent: c.pumpStartupSpeedPercent,
      startedAtMs: now,
    };
    controller = { ...controller, state: 'RECOVERING_FLOW', leadPumpId: 'CHWP-1' };
  }

  return { ...state, pumps, chillers, crahs, condenser, controller };
}

function derive(
  state: Mvp02MechanicalControlState,
  runtime: RuntimeState,
  deltaMs: number,
): Mvp02MechanicalControlState {
  const failedPump1 = active(runtime, 'pump:CHWP-1:trip');
  const failedPump2 = active(runtime, 'pump:CHWP-2:trip');
  let controller = state.controller;
  const pumps = { ...state.pumps };
  const targetFlow = active(runtime, 'bypass:stuck-closed') ? 200 : targetPumpFlow(state);
  const running = runningPumps(state);
  const perPumpFlow = running.length === 0 ? 0 : targetFlow / running.length;
  pumps['CHWP-1'] = updatePump(pumps['CHWP-1'], perPumpFlow, deltaMs, failedPump1);
  pumps['CHWP-2'] = updatePump(pumps['CHWP-2'], perPumpFlow, deltaMs, failedPump2);
  for (const id of pumpIds) {
    const pump = pumps[id];
    if (
      active(runtime, `pump:${id}:failed-start` as Mvp02MechanicalFailureId) &&
      state.pumps[id].state === 'STARTING' &&
      pump.startedAtMs !== undefined &&
      runtime.clock.currentTimeMs - pump.startedAtMs >= c.pumpFlowProofMs
    ) {
      pumps[id] = {
        ...pump,
        state: 'FAILED_TO_START',
        speedPercent: 0,
        flowGpm: 0,
        flowProven: false,
      };
    }
    const physicalRunning = pumps[id].state === 'RUNNING';
    const indicatedRunning = active(
      runtime,
      `pump:${id}:false-running-indication` as Mvp02MechanicalFailureId,
    )
      ? !physicalRunning
      : physicalRunning;
    pumps[id] = {
      ...pumps[id],
      commandedRunning: ['STARTING', 'RUNNING'].includes(pumps[id].state),
      physicalRunning,
      indicatedRunning,
      controllerObservedRunning: indicatedRunning,
    };
  }
  if (pumps['CHWP-1'].state === 'TRIPPED' && pumps['CHWP-2'].state === 'STOPPED') {
    pumps['CHWP-2'] = {
      ...pumps['CHWP-2'],
      state: 'STARTING',
      speedPercent: c.pumpStartupSpeedPercent,
      startedAtMs: runtime.clock.currentTimeMs,
    };
    controller = { ...controller, state: 'RECOVERING_FLOW', leadPumpId: 'CHWP-2' };
  }
  const totalFlow = pumps['CHWP-1'].flowGpm + pumps['CHWP-2'].flowGpm;
  const sensor = (id: string) => state.sensorValues[id]!;
  const evapMode = active(runtime, 'sensor:chiller-1-evap:failed')
    ? 'DROPOUT'
    : sensorModeFor(runtime, 'evap-flow', sensor('evap-flow').configuredMode);
  const condenserMode = active(runtime, 'sensor:condenser-flow:failed')
    ? 'DROPOUT'
    : sensorModeFor(runtime, 'condenser-flow', sensor('condenser-flow').configuredMode);
  const remoteDpMode = sensorModeFor(runtime, 'remote-dp', sensor('remote-dp').configuredMode);
  const airflowMode = sensorModeFor(runtime, 'crah-airflow', sensor('crah-airflow').configuredMode);
  const supplyAirMode = sensorModeFor(runtime, 'crah-sat', sensor('crah-sat').configuredMode);
  const ecwtMode = sensorModeFor(runtime, 'ecwt', sensor('ecwt').configuredMode);
  const oadbMode = sensorModeFor(runtime, 'oadb', sensor('oadb').configuredMode);
  const evapQuality = qualityForMode(evapMode);
  const condenserQuality = qualityForMode(condenserMode);
  const remoteDpQuality = qualityForMode(remoteDpMode);
  const airflowQuality = qualityForMode(airflowMode);
  const supplyAirQuality = qualityForMode(supplyAirMode);
  const ecwtQuality = qualityForMode(ecwtMode);
  const oadbQuality = qualityForMode(oadbMode);
  const sensorValues = {
    ...state.sensorValues,
    'evap-flow': observedSensor(sensor('evap-flow'), totalFlow, evapMode),
    'condenser-flow': observedSensor(
      sensor('condenser-flow'),
      state.condenser.flowGpm,
      condenserMode,
    ),
    'remote-dp': observedSensor(sensor('remote-dp'), e.remoteDifferentialPressurePsi, remoteDpMode),
    'crah-airflow': observedSensor(sensor('crah-airflow'), 47_400, airflowMode),
    'crah-sat': observedSensor(sensor('crah-sat'), e.crahSupplyAirSetpointF, supplyAirMode),
    ecwt: observedSensor(sensor('ecwt'), state.condenser.ecwtF, ecwtMode),
    oadb: observedSensor(sensor('oadb'), state.outdoorAirF, oadbMode),
  };
  const instruments = {
    ...state.instruments,
    'evap-flow': evapQuality,
    'condenser-flow': condenserQuality,
    'remote-dp': remoteDpQuality,
    'crah-airflow': airflowQuality,
    'crah-sat': supplyAirQuality,
    ecwt: ecwtQuality,
    oadb: oadbQuality,
  };
  const isolationValves = deriveIsolationValves(state, runtime, deltaMs);
  if (remoteDpQuality !== 'GOOD' || supplyAirQuality !== 'GOOD' || oadbQuality !== 'GOOD')
    controller = {
      ...controller,
      state: controller.state === 'NORMAL' ? 'DEGRADED' : controller.state,
      supervisoryDegraded: true,
    };
  else if (controller.supervisoryDegraded)
    controller = {
      ...controller,
      state: controller.state === 'DEGRADED' ? 'NORMAL' : controller.state,
      supervisoryDegraded: false,
    };
  const evapProof = totalFlow >= e.chillerMinimumEvaporatorFlowGpm && evapQuality === 'GOOD';
  const cwpFailedStart = active(runtime, 'cwp:failed-start');
  const condenserFailure = active(runtime, 'cwp:failed') || active(runtime, 'cwp:trip');
  const fanFailure = active(runtime, 'ct-fan:failed');
  const effectiveOutdoorAirF = active(runtime, 'ambient:high') ? 131 : state.outdoorAirF;
  const basinLeak = active(runtime, 'basin:leak');
  const makeupAvailable = !active(runtime, 'makeup:unavailable');
  const makeupValveOpen = state.condenser.basinLevelPercent < 100 && makeupAvailable && !basinLeak;
  const basinLevelPercent = Math.max(
    0,
    Math.min(
      100,
      state.condenser.basinLevelPercent +
        (makeupValveOpen ? deltaMs / 1000 : 0) -
        (basinLeak ? deltaMs / 1000 : 0),
    ),
  );
  const lowBasinMs =
    basinLevelPercent < c.basinLowPercent ? state.condenser.lowBasinMs + deltaMs : 0;
  const lowLowBasinMs =
    basinLevelPercent < c.basinLowLowPercent ? state.condenser.lowLowBasinMs + deltaMs : 0;
  const lowLowBasinTrip = lowLowBasinMs >= c.basinLowLowTripMs;
  const cwpState: PumpState = cwpFailedStart
    ? 'FAILED_TO_START'
    : condenserFailure || lowLowBasinTrip
      ? 'TRIPPED'
      : state.condenser.cwpState;
  const condenserFlowGpm = cwpState === 'RUNNING' ? e.chiller1CondenserPumpFlowGpm : 0;
  const ecwtF = fanFailure
    ? state.condenser.ecwtF + deltaMs / 1000
    : Math.max(85, state.condenser.ecwtF - deltaMs / 1000);
  const condenser = {
    ...state.condenser,
    cwpState,
    flowGpm: condenserFlowGpm,
    flowProvenMs:
      condenserFlowGpm >= c.condenserFlowProofGpm ? state.condenser.flowProvenMs + deltaMs : 0,
    ctFanAvailable: !fanFailure,
    basinLevelPercent,
    makeupAvailable,
    makeupValveOpen,
    lowBasinMs,
    lowLowBasinMs,
    lowBasinWarning: lowBasinMs >= c.basinLowWarningMs,
    lowLowBasinTrip,
    ecwtF,
  };
  const chillers = { ...state.chillers };
  const ch1 = chillers['CHILLER-1'];
  const evaporatorLowFlowMs =
    ch1.state === 'RUNNING' && !evapProof ? ch1.evaporatorLowFlowMs + deltaMs : 0;
  const condenserProof = condenserFlowGpm >= c.condenserFlowProofGpm && condenserQuality === 'GOOD';
  const condenserLowFlowMs =
    state.powerAvailability.A && !condenserProof ? ch1.condenserLowFlowMs + deltaMs : 0;
  const highCondenserMs =
    state.powerAvailability.A && ecwtF > 100 ? ch1.highCondenserMs + deltaMs : 0;
  const condenserWarningMs =
    state.powerAvailability.A && ecwtF > 90 ? ch1.condenserWarningMs + deltaMs : 0;
  const ch1Trip =
    active(runtime, 'chiller:CHILLER-1:internal-trip') ||
    evaporatorLowFlowMs >= c.chillerLowFlowTripMs ||
    condenserLowFlowMs >= c.condenserLowFlowTripMs ||
    highCondenserMs >= c.condenserHighTripMs ||
    lowLowBasinTrip;
  const ch1Capacity = ecwtF <= 90 ? 650 : ecwtF >= 98 ? 520 : 650 - ((ecwtF - 90) * 130) / 8;
  chillers['CHILLER-1'] = ch1Trip
    ? {
        ...ch1,
        state: 'TRIPPED',
        capacityKw: 0,
        loadKw: 0,
        tripLatched: true,
        lockout: true,
        condenserLowFlowMs,
        evaporatorLowFlowMs,
        highCondenserMs,
        condenserWarningMs,
      }
    : {
        ...ch1,
        capacityKw: active(runtime, 'chiller:CHILLER-1:capacity-degraded') ? 325 : ch1Capacity,
        flowProven: evapProof,
        condenserLowFlowMs,
        evaporatorLowFlowMs,
        highCondenserMs,
        condenserWarningMs,
      };
  const ch2 = chillers['CHILLER-2'];
  const circuit2AFailed =
    active(runtime, 'chiller2:circuit-2a:failed') ||
    active(runtime, 'chiller2:fan-group-2a:failed');
  const circuit2BFailed =
    active(runtime, 'chiller2:circuit-2b:failed') ||
    active(runtime, 'chiller2:fan-group-2b:failed');
  const circuit2A = circuit2AFailed ? 'FAILED' : ch2.circuit2A;
  const shouldStageCircuit = state.coolingDemandKw > 300;
  const circuitTimerMs = shouldStageCircuit ? ch2.circuitTimerMs + deltaMs : 0;
  const circuitDestageTimerMs =
    state.coolingDemandKw < 250 && circuit2BFailed === false && circuit2AFailed === false
      ? ch2.circuitDestageTimerMs + deltaMs
      : 0;
  const circuit2B = circuit2BFailed
    ? 'FAILED'
    : circuit2AFailed || circuitTimerMs >= c.chiller2CircuitStageMs
      ? 'RUNNING'
      : ch2.circuit2B === 'RUNNING' && circuitDestageTimerMs >= c.chiller2CircuitDestageMs
        ? 'STOPPED'
        : ch2.circuit2B;
  const highAmbientMs = effectiveOutdoorAirF > 130 ? ch2.highAmbientMs + deltaMs : 0;
  const ch2Trip = highAmbientMs >= c.highAmbientTripMs;
  const availableCircuits = Number(circuit2A === 'RUNNING') + Number(circuit2B === 'RUNNING');
  const ch2Capacity = ch2Trip
    ? 0
    : Math.min(
        active(runtime, 'chiller2:condenser-effectiveness-degraded')
          ? 325
          : capacityAtAmbient(effectiveOutdoorAirF),
        availableCircuits * e.chiller2CircuitCapacityKw,
      );
  chillers['CHILLER-2'] = ch2Trip
    ? {
        ...ch2,
        state: 'TRIPPED',
        capacityKw: 0,
        loadKw: 0,
        tripLatched: true,
        lockout: true,
        circuit2A,
        circuit2B,
        circuitTimerMs,
        circuitDestageTimerMs,
        highAmbientMs,
      }
    : {
        ...ch2,
        capacityKw: ch2Capacity,
        circuit2A,
        circuit2B,
        circuitTimerMs,
        circuitDestageTimerMs,
        highAmbientMs,
        flowProven: evapProof,
      };
  if (
    state.powerAvailability.B &&
    ['TRIPPED', 'UNAVAILABLE'].includes(chillers['CHILLER-1'].state) &&
    chillers['CHILLER-2'].state === 'DISABLED'
  ) {
    if (pumps['CHWP-2'].state === 'STOPPED')
      pumps['CHWP-2'] = {
        ...pumps['CHWP-2'],
        state: 'STARTING',
        speedPercent: c.pumpStartupSpeedPercent,
        startedAtMs: runtime.clock.currentTimeMs,
      };
    if (
      pumps['CHWP-2'].flowProven &&
      (chillers['CHILLER-1'].state === 'RUNNING'
        ? totalFlow >= e.twoChillerMinimumAggregateFlowGpm
        : totalFlow >= e.chillerMinimumEvaporatorFlowGpm)
    )
      chillers['CHILLER-2'] = {
        ...chillers['CHILLER-2'],
        state: 'STARTING',
        startedAtMs: runtime.clock.currentTimeMs,
      };
    controller = { ...controller, state: 'STAGING', leadChillerId: 'CHILLER-2' };
  }
  for (const id of chillerIds) {
    const chiller = chillers[id];
    const failedStart = active(runtime, `chiller:${id}:failed-start` as Mvp02MechanicalFailureId);
    if (
      chiller.state === 'STARTING' &&
      chiller.startedAtMs !== undefined &&
      runtime.clock.currentTimeMs - chiller.startedAtMs >= c.chillerStartTimeoutMs &&
      (failedStart || !evapProof)
    ) {
      chillers[id] = {
        ...chiller,
        state: 'FAILED_TO_START',
        capacityKw: 0,
        loadKw: 0,
        startedAtMs: undefined,
      };
      continue;
    }
    if (
      chiller.state === 'STARTING' &&
      chiller.startedAtMs !== undefined &&
      runtime.clock.currentTimeMs - chiller.startedAtMs >= c.chillerStartMs &&
      evapProof &&
      !failedStart
    ) {
      chillers[id] = {
        ...chiller,
        state: 'RUNNING',
        loadKw: Math.min(chiller.capacityKw, state.coolingDemandKw),
        flowProven: true,
        startedAtMs: undefined,
      };
    }
  }
  if (
    state.powerAvailability.A &&
    controller.state === 'RECOVERING_FLOW' &&
    controller.leadChillerId === 'CHILLER-1' &&
    chillers['CHILLER-1'].state === 'DISABLED' &&
    pumps['CHWP-1'].flowProven
  ) {
    chillers['CHILLER-1'] = {
      ...chillers['CHILLER-1'],
      state: 'STARTING',
      startedAtMs: runtime.clock.currentTimeMs,
    };
  }
  for (const id of chillerIds) {
    const chiller = chillers[id];
    if (chiller.state !== 'RUNNING') continue;
    const targetLoadKw = Math.min(chiller.capacityKw, state.coolingDemandKw);
    const loadingKw = (c.chillerLoadingKwPerSecond * deltaMs) / 1000;
    const unloadingKw = (c.chillerUnloadingKwPerSecond * deltaMs) / 1000;
    chillers[id] = {
      ...chiller,
      loadKw:
        targetLoadKw >= chiller.loadKw
          ? Math.min(targetLoadKw, chiller.loadKw + loadingKw)
          : Math.max(targetLoadKw, chiller.loadKw - unloadingKw),
    };
  }
  const activeCapacity = chillerIds.reduce(
    (sum, id) => sum + (chillers[id].state === 'RUNNING' ? chillers[id].capacityKw : 0),
    0,
  );
  const stageCondition = activeCapacity < state.coolingDemandKw || state.chwsF > 47;
  controller = {
    ...controller,
    stageDemandMs: stageCondition ? controller.stageDemandMs + deltaMs : 0,
  };
  if (
    controller.stageDemandMs >= c.chillerStageDelayMs &&
    chillers['CHILLER-2'].state === 'DISABLED'
  ) {
    if (pumps['CHWP-2'].state === 'STOPPED')
      pumps['CHWP-2'] = {
        ...pumps['CHWP-2'],
        state: 'STARTING',
        speedPercent: c.pumpStartupSpeedPercent,
        startedAtMs: runtime.clock.currentTimeMs,
      };
    if (
      pumps['CHWP-2'].flowProven &&
      (chillers['CHILLER-1'].state === 'RUNNING'
        ? totalFlow >= e.twoChillerMinimumAggregateFlowGpm
        : totalFlow >= e.chillerMinimumEvaporatorFlowGpm)
    )
      chillers['CHILLER-2'] = {
        ...chillers['CHILLER-2'],
        state: 'STARTING',
        startedAtMs: runtime.clock.currentTimeMs,
      };
  }
  const destageEligible =
    chillers['CHILLER-1'].state === 'RUNNING' &&
    chillers['CHILLER-2'].state === 'RUNNING' &&
    chillers['CHILLER-1'].capacityKw - state.coolingDemandKw >= 25 &&
    state.chwsF <= 46;
  controller = {
    ...controller,
    destageStableMs: destageEligible ? controller.destageStableMs + deltaMs : 0,
  };
  if (controller.destageStableMs >= c.chillerDestageStableMs) {
    chillers['CHILLER-2'] = {
      ...chillers['CHILLER-2'],
      state: 'STOPPING',
      postFlowUntilMs: runtime.clock.currentTimeMs + c.chillerPostFlowMs,
      loadKw: 0,
    };
  }
  if (
    chillers['CHILLER-2'].state === 'STOPPING' &&
    chillers['CHILLER-2'].postFlowUntilMs !== undefined &&
    runtime.clock.currentTimeMs >= chillers['CHILLER-2'].postFlowUntilMs
  ) {
    chillers['CHILLER-2'] = {
      ...chillers['CHILLER-2'],
      state: 'DISABLED',
      postFlowUntilMs: undefined,
    };
  }
  for (const id of chillerIds) {
    if (
      chillers[id].state === 'DISABLED' &&
      chillers[id].postFlowUntilMs !== undefined &&
      runtime.clock.currentTimeMs >= chillers[id].postFlowUntilMs
    ) {
      chillers[id] = { ...chillers[id], postFlowUntilMs: undefined };
    }
  }
  const bypassRequired =
    targetFlow > totalFlow &&
    (chillers['CHILLER-1'].state === 'RUNNING' || chillers['CHILLER-2'].state === 'RUNNING');
  const bypassPosition = active(runtime, 'bypass:stuck-closed')
    ? 0
    : active(runtime, 'bypass:stuck-open') || bypassRequired
      ? 100
      : 0;
  const crahs = { ...state.crahs };
  const crah1Failed =
    active(runtime, 'crah:CRAH-1:fan-failed') || active(runtime, 'crah:CRAH-1:airflow-failed');
  const crah2Failed =
    active(runtime, 'crah:CRAH-2:fan-failed') || active(runtime, 'crah:CRAH-2:airflow-failed');
  // The existing CRAH-airflow instrumentation point is the lead CRAH proof point.
  // A bad lead proof must protect that CRAH while the independently healthy peer can take over.
  const proofSensorValidFor = (id: (typeof crahIds)[number]) =>
    id === 'CRAH-1' ? airflowQuality === 'GOOD' : true;
  const crahProofFailed = (id: (typeof crahIds)[number]) =>
    !proofSensorValidFor(id) &&
    (state.crahs[id].state === 'RUNNING' || state.crahs[id].state === 'AIRFLOW_FAILED') &&
    state.crahs[id].airflowProofLossMs + deltaMs >= c.crahAirflowProofMs;
  const takeover =
    (!state.powerAvailability.A && state.powerAvailability.B) ||
    crah1Failed ||
    crah2Failed ||
    crahProofFailed('CRAH-1') ||
    crahProofFailed('CRAH-2');
  for (const id of crahIds) {
    const previousCrah = state.crahs[id];
    const proofSensorValid = proofSensorValidFor(id);
    const proofFailure = crahProofFailed(id);
    const hardwareFailure = id === 'CRAH-1' ? crah1Failed : crah2Failed;
    const failure = hardwareFailure || proofFailure;
    const picvClosed = active(runtime, `crah:${id}:picv-stuck-closed` as Mvp02MechanicalFailureId);
    const picvOpen = active(runtime, `crah:${id}:picv-stuck-open` as Mvp02MechanicalFailureId);
    const picvPartial = id === 'CRAH-2' && active(runtime, 'crah:CRAH-2:picv-stuck-partial');
    const falseIndication = active(
      runtime,
      `crah:${id}:picv-false-indication` as Mvp02MechanicalFailureId,
    );
    const targetAirflow = takeover && !failure ? 94_800 : 47_400;
    const actualAirflow = hardwareFailure ? 0 : targetAirflow;
    const airflowProofMs =
      actualAirflow >= c.crahMinimumAirflowCfm && proofSensorValid
        ? state.crahs[id].airflowProofMs + deltaMs
        : 0;
    const airflowProofLossMs =
      (state.crahs[id].state === 'RUNNING' || state.crahs[id].state === 'AIRFLOW_FAILED') &&
      !proofSensorValid
        ? state.crahs[id].airflowProofLossMs + deltaMs
        : 0;
    const commandedValvePercent = takeover && !failure ? 97 : 49;
    const targetValvePercent = picvClosed
      ? 0
      : picvOpen
        ? 100
        : picvPartial
          ? 40
          : commandedValvePercent;
    const valveRamp = (c.crahValveRampPercentPerSecond * deltaMs) / 1000;
    const physicalValvePercent =
      deltaMs === 0
        ? targetValvePercent
        : Math.max(
            state.crahs[id].physicalValvePercent - valveRamp,
            Math.min(targetValvePercent, state.crahs[id].physicalValvePercent + valveRamp),
          );
    const indicatedValvePercent = falseIndication
      ? Math.max(0, Math.min(100, physicalValvePercent + (physicalValvePercent > 50 ? -30 : 30)))
      : physicalValvePercent;
    const disagreement = Math.abs(indicatedValvePercent - physicalValvePercent) > 10;
    const valveDisagreementMs = disagreement ? state.crahs[id].valveDisagreementMs + deltaMs : 0;
    const deliveredCoolingKw =
      failure || picvClosed ? 0 : picvPartial ? 250 : takeover && !failure ? 600 : 300;
    const starting = previousCrah.state === 'STARTING' && previousCrah.startedAtMs !== undefined;
    const startAgeMs = starting ? runtime.clock.currentTimeMs - previousCrah.startedAtMs! : 0;
    const crahState: CrahState = failure
      ? !starting || startAgeMs >= c.crahStartTimeoutMs
        ? 'AIRFLOW_FAILED'
        : 'STARTING'
      : airflowProofLossMs >= c.crahAirflowProofMs
        ? 'AIRFLOW_FAILED'
        : picvClosed || picvPartial
          ? 'COOLING_LIMITED'
          : starting && startAgeMs >= c.crahStartTimeoutMs
            ? 'AIRFLOW_FAILED'
            : starting && airflowProofMs < c.crahAirflowProofMs
              ? 'STARTING'
              : 'RUNNING';
    crahs[id] = {
      ...crahs[id],
      state: crahState,
      ...(crahState === 'RUNNING' ? { startedAtMs: undefined } : {}),
      fanSpeedPercent: (targetAirflow / e.crahDesignAirflowCfm) * 100,
      commandedAirflowCfm: targetAirflow,
      actualAirflowCfm: actualAirflow,
      airflowProven: airflowProofMs >= c.crahAirflowProofMs,
      airflowProofMs,
      airflowProofLossMs,
      commandedValvePercent,
      physicalValvePercent,
      indicatedValvePercent,
      controllerObservedValvePercent: indicatedValvePercent,
      branchFlowGpm:
        physicalValvePercent === 0
          ? 0
          : picvOpen
            ? 350
            : takeover && !failure
              ? 341
              : picvPartial
                ? 120
                : 171,
      coolingCapable: deliveredCoolingKw > 0 && activeCapacity > 0,
      deliveredCoolingKw,
      valveDisagreementMs,
      valveDisagreementActive: valveDisagreementMs >= c.crahValveDisagreementMs,
    };
  }
  const activatedFailureId = mvp02MechanicalFailureIds.find((id) => active(runtime, id));
  const correlationId = runtime.events.find(
    (event) => event.type === 'failure.activated' && event.data.failureId === activatedFailureId,
  )?.correlationId;
  const firstOut =
    state.firstOut ??
    (activatedFailureId === undefined
      ? undefined
      : {
          failureId: activatedFailureId,
          correlationId: correlationId ?? 'mvp02-mechanical-baseline',
        });
  const consequentialAlarmIds =
    firstOut !== undefined &&
    ['cwp:failed', 'cwp:trip', 'pump:CHWP-1:trip', 'pump:CHWP-2:trip', 'ct-fan:failed'].includes(
      firstOut.failureId,
    )
      ? ['mechanical-chiller-trip']
      : [];
  const alarmPresentation = {
    ...(firstOut === undefined ? {} : { primaryFailureId: firstOut.failureId }),
    ...(firstOut === undefined ? {} : { causalParentCorrelationId: firstOut.correlationId }),
    consequentialAlarmIds,
    suppressedFromPrimaryPresentation: consequentialAlarmIds,
  };
  return applyElectricalEligibility(
    {
      ...state,
      controller,
      pumps,
      chillers,
      condenser,
      bypass: { commandedPositionPercent: bypassPosition, physicalPositionPercent: bypassPosition },
      crahs,
      instruments,
      isolationValves,
      sensorValues,
      effectiveOutdoorAirF,
      alarmPresentation,
      alarmCorrelations: buildAlarmCorrelations(runtime),
      ...(firstOut === undefined ? {} : { firstOut }),
    },
    runtime.clock.currentTimeMs,
  );
}

function derivedActions(
  previous: Mvp02MechanicalControlState,
  next: Mvp02MechanicalControlState,
): readonly DomainAction[] {
  if (JSON.stringify(previous) === JSON.stringify(next)) return [];
  const correlationId = next.firstOut?.correlationId;
  const actions: DomainAction[] = [];
  for (const id of pumpIds) {
    if (previous.pumps[id].state !== 'TRIPPED' && next.pumps[id].state === 'TRIPPED')
      actions.push(eventAction('pump-tripped', { id }, correlationId));
  }
  for (const id of chillerIds) {
    if (previous.chillers[id].state !== 'TRIPPED' && next.chillers[id].state === 'TRIPPED')
      actions.push(eventAction('chiller-tripped', { id }, correlationId));
    if (previous.chillers[id].state !== 'STARTING' && next.chillers[id].state === 'STARTING') {
      actions.push(eventAction('chiller-start-requested', { id }, correlationId));
      const startedAtMs = next.chillers[id].startedAtMs;
      if (startedAtMs !== undefined)
        actions.push(
          schedule(
            `mvp02-mech:auto-chiller:${id}:${startedAtMs}`,
            startedAtMs + c.chillerStartMs,
            correlationId ?? `mvp02-mechanical:auto-chiller:${id}:${startedAtMs}`,
          ),
        );
    }
  }
  for (const id of crahIds) {
    if (previous.crahs[id].state !== 'AIRFLOW_FAILED' && next.crahs[id].state === 'AIRFLOW_FAILED')
      actions.push(eventAction('crah-airflow-protected', { id }, correlationId));
  }
  return [...actions, stateAction(next, correlationId)];
}

function reject(code: string, message: string, requiredCondition: string): DomainValidation {
  return {
    accepted: false,
    evidence: [{ id: code, kind: 'permissive', passed: false, message }],
    rejection: { code, message, requiredCondition },
  };
}

function validate(command: DomainCommand, runtime: RuntimeState): DomainValidation {
  const state = stateOf(runtime);
  const payload = (command.payload ?? {}) as Readonly<Record<string, JsonValue>>;
  if (command.action === 'PUMP_START') {
    const id = payload.equipmentId;
    if (id !== 'CHWP-1' && id !== 'CHWP-2')
      return reject('invalid-command', 'A valid CHWP is required.', 'known pump');
    if (state.pumps[id].tripLatched)
      return reject('EQUIPMENT_TRIPPED', `${id} is latched tripped.`, 'manual reset');
  }
  if (command.action === 'PUMP_RESET') {
    const id = payload.equipmentId;
    if (id !== 'CHWP-1' && id !== 'CHWP-2')
      return reject('invalid-command', 'A valid CHWP is required.', 'known pump');
    if (active(runtime, `pump:${id}:trip` as Mvp02MechanicalFailureId))
      return reject(
        'INTERLOCK_ACTIVE',
        `${id} trip cause is still active.`,
        'clear unsafe trip cause',
      );
  }
  if (command.action === 'ISOLATION_VALVE_OPEN' || command.action === 'ISOLATION_VALVE_CLOSE') {
    const id = payload.equipmentId;
    if (
      typeof id !== 'string' ||
      !isolationValveIds.includes(id as (typeof isolationValveIds)[number])
    )
      return reject(
        'invalid-command',
        'A defined isolation valve is required.',
        'known isolation valve',
      );
    const isolationId = id as (typeof isolationValveIds)[number];
    const valve = state.isolationValves[isolationId];
    if (!valve.controlPowerAvailable)
      return reject(
        'CONTROL_POWER_UNAVAILABLE',
        `${isolationId} control power is unavailable.`,
        'valve control power',
      );
    const chillerId = isolationId.startsWith('CHILLER-1')
      ? 'CHILLER-1'
      : isolationId.startsWith('CHILLER-2')
        ? 'CHILLER-2'
        : undefined;
    const crahId = isolationId.startsWith('CRAH-1')
      ? 'CRAH-1'
      : isolationId.startsWith('CRAH-2')
        ? 'CRAH-2'
        : undefined;
    if (
      command.action === 'ISOLATION_VALVE_CLOSE' &&
      chillerId !== undefined &&
      (['STARTING', 'RUNNING', 'STOPPING'].includes(state.chillers[chillerId].state) ||
        (state.chillers[chillerId].postFlowUntilMs ?? 0) > runtime.clock.currentTimeMs)
    )
      return reject(
        'INTERLOCK_ACTIVE',
        `${isolationId} cannot close while ${chillerId} is operating or in post-flow.`,
        'protected chiller stopped and post-flow complete',
      );
    if (
      command.action === 'ISOLATION_VALVE_CLOSE' &&
      crahId !== undefined &&
      ['STARTING', 'RUNNING'].includes(state.crahs[crahId].state)
    )
      return reject(
        'INTERLOCK_ACTIVE',
        `${isolationId} cannot close while ${crahId} is operating.`,
        'protected CRAH stopped',
      );
  }
  if (command.action === 'CHILLER_START') {
    const id = payload.equipmentId;
    if (id !== 'CHILLER-1' && id !== 'CHILLER-2')
      return reject('invalid-command', 'A valid chiller is required.', 'known chiller');
    if (state.chillers[id].lockout)
      return reject('EQUIPMENT_TRIPPED', `${id} is locked out.`, 'manual reset');
    const requiredIsolationValves: readonly (typeof isolationValveIds)[number][] =
      id === 'CHILLER-1'
        ? [
            'CHILLER-1-EVAP-ISO-IN',
            'CHILLER-1-EVAP-ISO-OUT',
            'CHILLER-1-COND-ISO-IN',
            'CHILLER-1-COND-ISO-OUT',
          ]
        : ['CHILLER-2-EVAP-ISO-IN', 'CHILLER-2-EVAP-ISO-OUT'];
    if (!valvePathIsOpen(state.isolationValves, requiredIsolationValves))
      return reject(
        'VALVE_NOT_OPEN',
        `${id} requires its isolation path physically and controller-observably OPEN.`,
        'validated isolation path open',
      );
    if (state.instruments['evap-flow'] !== 'GOOD')
      return reject(
        'FLOW_NOT_PROVEN',
        'Evaporator-flow proof instrument is not valid.',
        'valid evaporator flow proof',
      );
    const total = state.pumps['CHWP-1'].flowGpm + state.pumps['CHWP-2'].flowGpm;
    if (
      id === 'CHILLER-2' &&
      (!state.pumps['CHWP-2'].flowProven || total < e.twoChillerMinimumAggregateFlowGpm)
    )
      return reject(
        'INSUFFICIENT_SYSTEM_FLOW',
        'Second chiller requires the second CHWP and 420 GPM proven aggregate flow.',
        'two proven pumps and aggregate flow',
      );
    if (
      id === 'CHILLER-1' &&
      state.pumps['CHWP-1'].flowGpm + state.pumps['CHWP-2'].flowGpm <
        e.chillerMinimumEvaporatorFlowGpm
    )
      return reject(
        'FLOW_NOT_PROVEN',
        'Chiller-1 requires 210 GPM evaporator flow.',
        'evaporator flow proof',
      );
    if (
      id === 'CHILLER-1' &&
      (state.condenser.flowGpm < c.condenserFlowProofGpm ||
        state.condenser.ecwtF > 90 ||
        state.instruments['condenser-flow'] !== 'GOOD' ||
        state.instruments.ecwt !== 'GOOD' ||
        state.condenser.lowLowBasinTrip)
    )
      return reject(
        state.condenser.ecwtF > 90 ? 'ECWT_TOO_HIGH' : 'CONDENSER_FLOW_NOT_PROVEN',
        'Chiller-1 condenser permissives are not met.',
        'condenser flow and ECWT',
      );
  }
  if (command.action === 'CHILLER_RESET') {
    const id = payload.equipmentId;
    if (id !== 'CHILLER-1' && id !== 'CHILLER-2')
      return reject('invalid-command', 'A valid chiller is required.', 'known chiller');
    const unsafe =
      (id === 'CHILLER-1' &&
        (active(runtime, 'cwp:failed') ||
          active(runtime, 'chiller:CHILLER-1:internal-trip') ||
          state.condenser.lowLowBasinTrip)) ||
      (id === 'CHILLER-2' && state.effectiveOutdoorAirF > 130);
    if (unsafe)
      return reject(
        'INTERLOCK_ACTIVE',
        `${id} protection condition remains active.`,
        'safe reset condition',
      );
  }
  return { accepted: true, evidence: [] };
}

function handle(command: DomainCommand, runtime: RuntimeState): readonly DomainAction[] {
  const state = stateOf(runtime);
  const payload = (command.payload ?? {}) as Readonly<Record<string, JsonValue>>;
  const now = runtime.clock.currentTimeMs;
  const correlationId = command.correlationId ?? command.id;
  if (command.action === 'due') return [stateAction(derive(state, runtime, 0), correlationId)];
  if (command.action === 'PUMP_START') {
    const id = payload.equipmentId as (typeof pumpIds)[number];
    const failureId = `pump:${id}:failed-start` as Mvp02MechanicalFailureId;
    const next = {
      ...state,
      pumps: {
        ...state.pumps,
        [id]: {
          ...state.pumps[id],
          state: 'STARTING' as const,
          speedPercent: c.pumpStartupSpeedPercent,
          startedAtMs: now,
          ...(active(runtime, failureId) ? { flowProofMs: 0 } : {}),
        },
      },
    };
    return [
      eventAction('pump-start-requested', { id }),
      stateAction(next),
      schedule(`mvp02-mech:pump:${id}:${now}`, now + c.pumpFlowProofMs, correlationId),
    ];
  }
  if (command.action === 'PUMP_STOP' || command.action === 'PUMP_RESET') {
    const id = payload.equipmentId as (typeof pumpIds)[number];
    const nextPump =
      command.action === 'PUMP_RESET'
        ? initialPump('STOPPED')
        : { ...initialPump('STOPPED'), tripLatched: state.pumps[id].tripLatched };
    return [
      eventAction(command.action.toLowerCase(), { id }),
      stateAction({ ...state, pumps: { ...state.pumps, [id]: nextPump } }),
    ];
  }
  if (command.action === 'CHILLER_START') {
    const id = payload.equipmentId as (typeof chillerIds)[number];
    const next = {
      ...state,
      chillers: {
        ...state.chillers,
        [id]: {
          ...state.chillers[id],
          state: 'STARTING',
          startedAtMs: now,
        },
      },
    };
    return [
      eventAction('chiller-start-requested', { id }),
      stateAction(next),
      schedule(`mvp02-mech:chiller:${id}:${now}`, now + c.chillerStartMs, correlationId),
    ];
  }
  if (command.action === 'CHILLER_STOP' || command.action === 'CHILLER_RESET') {
    const id = payload.equipmentId as (typeof chillerIds)[number];
    const next = {
      ...state,
      chillers: {
        ...state.chillers,
        [id]: {
          ...state.chillers[id],
          state: 'DISABLED' as const,
          loadKw: 0,
          tripLatched: false,
          lockout: false,
          postFlowUntilMs: now + c.chillerPostFlowMs,
        },
      },
    };
    return [eventAction(command.action.toLowerCase(), { id }), stateAction(next)];
  }
  if (command.action === 'CRAH_START') {
    const id = payload.equipmentId as (typeof crahIds)[number];
    return [
      stateAction({
        ...state,
        crahs: {
          ...state.crahs,
          [id]: { ...state.crahs[id], state: 'STARTING', startedAtMs: now },
        },
      }),
    ];
  }
  if (command.action === 'ISOLATION_VALVE_OPEN' || command.action === 'ISOLATION_VALVE_CLOSE') {
    const id = payload.equipmentId as (typeof isolationValveIds)[number];
    const commandedPosition = command.action === 'ISOLATION_VALVE_OPEN' ? 'OPEN' : 'CLOSED';
    return [
      eventAction('isolation-valve-commanded', { id, commandedPosition }),
      stateAction({
        ...state,
        isolationValves: {
          ...state.isolationValves,
          [id]: {
            ...state.isolationValves[id],
            commandedPosition,
            physicalPosition: commandedPosition === 'OPEN' ? 'OPENING' : 'CLOSING',
          },
        },
      }),
    ];
  }
  const numeric = typeof payload.value === 'number' ? payload.value : undefined;
  if (command.action === 'SET_DEMAND' && numeric !== undefined)
    return [stateAction({ ...state, coolingDemandKw: numeric })];
  if (command.action === 'SET_CHWS' && numeric !== undefined)
    return [stateAction({ ...state, chwsF: numeric })];
  if (command.action === 'SET_AMBIENT' && numeric !== undefined)
    return [stateAction({ ...state, outdoorAirF: numeric })];
  if (command.action === 'SET_BASIN' && numeric !== undefined)
    return [
      stateAction({ ...state, condenser: { ...state.condenser, basinLevelPercent: numeric } }),
    ];
  if (
    command.action === 'SET_INSTRUMENT' &&
    typeof payload.equipmentId === 'string' &&
    typeof payload.value === 'string'
  ) {
    const previous = state.sensorValues[payload.equipmentId];
    const nextInstruments = {
      ...state.instruments,
      [payload.equipmentId]: payload.value as Mvp02MechanicalInstrumentQuality,
    };
    return [
      stateAction({
        ...state,
        instruments: nextInstruments,
        ...(previous === undefined
          ? {}
          : {
              sensorValues: {
                ...state.sensorValues,
                [payload.equipmentId]: {
                  ...previous,
                  configuredMode:
                    payload.value === 'FAILED'
                      ? 'DROPOUT'
                      : payload.value === 'STALE'
                        ? 'STALE'
                        : payload.value === 'FORCED'
                          ? 'FORCED'
                          : payload.value === 'SUSPECT'
                            ? 'SUSPECT'
                            : 'NORMAL',
                },
              },
            }),
      }),
    ];
  }
  if (
    command.action === 'SET_SENSOR_MODE' &&
    typeof payload.equipmentId === 'string' &&
    payload.value !== null &&
    typeof payload.value === 'object' &&
    !Array.isArray(payload.value)
  ) {
    const configuration = payload.value as unknown as Mvp02MechanicalSensorConfiguration;
    const previous = state.sensorValues[payload.equipmentId];
    if (previous === undefined) return [];
    return [
      eventAction('sensor-mode-configured', {
        sensorId: payload.equipmentId,
        mode: configuration.mode,
      }),
      stateAction({
        ...state,
        sensorValues: {
          ...state.sensorValues,
          [payload.equipmentId]: {
            ...previous,
            configuredMode: configuration.mode,
            ...(configuration.value === undefined ? {} : { configuredValue: configuration.value }),
            ...(configuration.bias === undefined ? {} : { configuredBias: configuration.bias }),
          },
        },
      }),
    ];
  }
  return [];
}

export function createMvp02MechanicalDomainAdapter(): DomainAdapter {
  return {
    id: domainId,
    initialState: initialState() as unknown as JsonValue,
    isCommand: (command): command is DomainCommand =>
      command.type === 'domain.command' && command.domainId === domainId,
    validateCommand: validate,
    handleCommand: handle,
    reduceEvent: (runtime, event) => {
      if (event.type === stateEvent) return { ...runtime, domain: event.data.state as JsonValue };
      if (event.type === controlEvent) return runtime;
      return undefined;
    },
    onClockAdvanced: (runtime, from, to) => {
      const previous = stateOf(runtime);
      const next = derive(previous, runtime, to - from);
      return derivedActions(previous, next);
    },
    stabilize: (runtime) => {
      const previous = stateOf(runtime);
      const next = derive(previous, runtime, 0);
      return derivedActions(previous, next);
    },
    stabilizationSignature: (runtime) => JSON.stringify(stateOf(runtime)),
    alarmConditions: (runtime) => {
      const state = stateOf(runtime);
      return {
        'mechanical-pump-trip': pumpIds.some((id) => state.pumps[id].state === 'TRIPPED'),
        'mechanical-chiller-trip':
          !state.alarmPresentation.suppressedFromPrimaryPresentation.includes(
            'mechanical-chiller-trip',
          ) && chillerIds.some((id) => state.chillers[id].state === 'TRIPPED'),
        'mechanical-condenser-warning':
          state.chillers['CHILLER-1'].condenserWarningMs >= c.condenserHighWarningMs,
        'mechanical-ambient-warning': state.effectiveOutdoorAirF > 110,
        'mechanical-crah-airflow': crahIds.some((id) => state.crahs[id].state === 'AIRFLOW_FAILED'),
        'mechanical-cooling-limited': crahIds.some(
          (id) => state.crahs[id].state === 'COOLING_LIMITED',
        ),
        'mechanical-valve-disagreement': crahIds.some(
          (id) => state.crahs[id].valveDisagreementActive,
        ),
        'mechanical-isolation-valve-disagreement': isolationValveIds.some(
          (id) => state.isolationValves[id].positionDisagreement,
        ),
        'mechanical-basin-low': state.condenser.lowBasinWarning,
        'mechanical-basin-low-low': state.condenser.lowLowBasinTrip,
        'mechanical-instrument': Object.values(state.instruments).some(
          (quality) => quality !== 'GOOD',
        ),
      };
    },
    alarmCorrelationId: (runtime, alarmId) => {
      const state = stateOf(runtime);
      return state.alarmCorrelations[alarmId] ?? state.firstOut?.correlationId;
    },
  };
}

export const mvp02MechanicalAlarmIds = [
  'mechanical-pump-trip',
  'mechanical-chiller-trip',
  'mechanical-condenser-warning',
  'mechanical-ambient-warning',
  'mechanical-crah-airflow',
  'mechanical-cooling-limited',
  'mechanical-valve-disagreement',
  'mechanical-isolation-valve-disagreement',
  'mechanical-basin-low',
  'mechanical-basin-low-low',
  'mechanical-instrument',
] as const;

const definitions: SimulationDefinitions = {
  id: 'embra-mvp-0.2-mechanical-controls',
  equipment: [],
  failures: mvp02MechanicalFailureIds.map((id) => ({ id, clearable: true })),
  alarms: mvp02MechanicalAlarmIds.map((id) => ({
    id,
    severity:
      id === 'mechanical-pump-trip' ||
      id === 'mechanical-chiller-trip' ||
      id === 'mechanical-crah-airflow' ||
      id === 'mechanical-basin-low-low'
        ? 'alarm'
        : 'warning',
  })),
  maxStabilizationIterations: 16,
};

export function mapMvp02MechanicalCommand(command: Mvp02MechanicalCommand): SimulationCommand {
  if (command.type !== 'mvp02.mechanical.command') return command;
  return {
    id: command.id,
    correlationId: command.correlationId,
    type: 'domain.command',
    domainId,
    action: command.action,
    payload: {
      ...(command.equipmentId === undefined ? {} : { equipmentId: command.equipmentId }),
      ...(command.value === undefined ? {} : { value: command.value as JsonValue }),
    },
  };
}

export function createMvp02MechanicalKernel(): Mvp02MechanicalKernel {
  const sharedKernel = createSimulationKernel(definitions, {
    domainAdapter: createMvp02MechanicalDomainAdapter(),
  });
  return {
    sharedKernel,
    getState: () => ({
      ...stateOf(sharedKernel.getState()),
      clock: sharedKernel.getState().clock,
      alarms: sharedKernel.getState().alarms,
      failures: sharedKernel.getState().failures,
      events: sharedKernel.getState().events,
    }),
    dispatch: (command) => sharedKernel.dispatch(mapMvp02MechanicalCommand(command)),
    createSnapshot: () => sharedKernel.createSnapshot(),
    restoreSnapshot: (snapshot, commandId, correlationId) =>
      sharedKernel.restoreSnapshot(snapshot, commandId, correlationId),
    reset: (commandId, correlationId) => sharedKernel.reset(commandId, correlationId),
    replay: (commands) => sharedKernel.replay(commands),
    checksum: () => sharedKernel.checksum(),
  };
}
