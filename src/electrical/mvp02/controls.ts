import { checksumValue } from '@/simulation/checksum';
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
import { mvp02ElectricalDefinition } from '@/electrical/mvp02/definition';
import { solveMvp02ElectricalTopology } from '@/electrical/mvp02/solver';
import type {
  Mvp02ElectricalStaticProjection,
  Mvp02SourceId,
  Mvp02StsSource,
} from '@/electrical/mvp02/types';

const domainId = 'mvp02-electrical';
const stateEvent = 'domain.mvp02-electrical.state';
const controlEvent = 'domain.mvp02-electrical.control';
const e = mvp02ElectricalDefinition.engineering;
const c = e.controls;
const trains = ['A', 'B'] as const;
type Train = (typeof trains)[number];
type BreakerPosition = 'OPEN' | 'CLOSED';
type BreakerMotion = 'IDLE' | 'OPENING' | 'CLOSING' | 'FAILED_OPEN' | 'FAILED_CLOSE';
type GeneratorState =
  | 'STOPPED'
  | 'START_REQUESTED'
  | 'CRANKING'
  | 'STABILIZING'
  | 'AVAILABLE'
  | 'LOADED'
  | 'FAILED_TO_START'
  | 'LOCKED_OUT';
type UpsMode =
  | 'DOUBLE_CONVERSION'
  | 'ON_BATTERY'
  | 'REQUESTED_STATIC_BYPASS'
  | 'FORCED_STATIC_BYPASS'
  | 'MAINTENANCE_BYPASS'
  | 'OUTPUT_UNAVAILABLE';
type UpsBatteryCondition = 'NORMAL' | 'LOW' | 'DEPLETED' | 'UNAVAILABLE';
type TransferState =
  | 'NORMAL'
  | 'VALIDATING_UTILITY_LOSS'
  | 'STARTING_GENERATOR'
  | 'OPENING_UTILITY_MAIN'
  | 'VALIDATING_UTILITY_MAIN_OPEN'
  | 'CLOSING_GENERATOR_BREAKER'
  | 'COMPLETE'
  | 'FAILED';
type StsState = 'ON_A' | 'ON_B' | 'TRANSFERRING' | 'INHIBITED' | 'FAILED' | 'LOCKED_OUT';
type Quality = 'GOOD' | 'DEGRADED' | 'UNACCEPTABLE';
type InstrumentQuality = 'GOOD' | 'FAILED' | 'STALE' | 'FORCED' | 'SUSPECT';

const breakerIds = mvp02ElectricalDefinition.assets
  .filter((asset) => asset.kind === 'breaker')
  .map((asset) => asset.id);

function breakerFailureId(breakerId: string, kind: string): string {
  return `breaker:${breakerId}:${kind}`;
}

const mvp02FailureIds = [
  ...trains.flatMap((train) => [
    `utility:${train}:unavailable`,
    `utility:${train}:quality-unacceptable`,
    `generator:GEN-${train}:failed-start`,
    `generator:GEN-${train}:starting-battery-unavailable`,
    `generator:GEN-${train}:fuel-unavailable`,
    `generator:GEN-${train}:voltage-unacceptable`,
    `generator:GEN-${train}:frequency-unacceptable`,
    `generator:GEN-${train}:lockout`,
    `transformer:XFMR-${train}:overload`,
    `transformer:XFMR-${train}:high-temperature`,
    `transformer:XFMR-${train}:trip`,
    `ups:UPS-${train}:rectifier-failed`,
    `ups:UPS-${train}:inverter-failed`,
    `ups:UPS-${train}:static-switch-failed`,
    `ups:UPS-${train}:battery-unavailable`,
    `ups:UPS-${train}:battery-depleted`,
    `ups:UPS-${train}:bypass-source-unacceptable`,
    `ups:UPS-${train}:overload`,
    `distribution:PDU-${train}:overload`,
    `distribution:PDU-${train}:phase-loss`,
    `sts:source-${train}:unacceptable`,
    `sts:scr-${train}:open`,
  ]),
  'sts:scr:short',
  'sts:failed-transfer',
  ...breakerIds.flatMap((breakerId) => [
    breakerFailureId(breakerId, 'failed-open'),
    breakerFailureId(breakerId, 'failed-close'),
    breakerFailureId(breakerId, 'false-open'),
    breakerFailureId(breakerId, 'false-closed'),
    breakerFailureId(breakerId, 'control-power-loss'),
    breakerFailureId(breakerId, 'trip'),
  ]),
  'instrument:voltage:failed',
  'instrument:power:forced',
] as const;

export type Mvp02ElectricalFailureId = (typeof mvp02FailureIds)[number];

interface FourPosition {
  readonly commanded: BreakerPosition;
  readonly physical: BreakerPosition;
  readonly indicated: BreakerPosition;
  readonly controllerObserved: BreakerPosition;
}

interface BreakerRuntime extends FourPosition {
  readonly id: string;
  readonly controlPowerAvailable: boolean;
  readonly mechanismReady: boolean;
  readonly tripLatched: boolean;
  readonly lockout: boolean;
  readonly motion: BreakerMotion;
  readonly motionDueAtMs?: number;
  readonly disagreementDueAtMs?: number;
  readonly disagreementConfirmed: boolean;
}

interface GeneratorRuntime {
  readonly state: GeneratorState;
  readonly startAttempts: number;
  readonly voltagePercent: number;
  readonly frequencyHz: number;
  readonly protectionLatched: boolean;
  readonly phaseDueAtMs?: number;
}

interface TransformerRuntime {
  readonly lockedOut: boolean;
  readonly tripped: boolean;
  readonly temperatureC: number;
  readonly overloadDueAtMs?: number;
  readonly temperatureTripDueAtMs?: number;
}

interface DistributionRuntime {
  readonly phaseLost: boolean;
  readonly overloadActive: boolean;
  readonly tripped: boolean;
  readonly overloadDueAtMs?: number;
}

interface UpsRuntime {
  readonly mode: UpsMode;
  readonly batteryPercent: number;
  readonly batteryCondition: UpsBatteryCondition;
  readonly batteryAvailable: boolean;
  readonly rectifierAvailable: boolean;
  readonly inverterAvailable: boolean;
  readonly staticSwitchAvailable: boolean;
  readonly bypassSourceAvailable: boolean;
  readonly bypassSelected: boolean;
  readonly outputAvailable: boolean;
  readonly overloadDueAtMs?: number;
}

interface StsRuntime {
  readonly state: StsState;
  readonly activeSource: Mvp02StsSource;
  readonly transferInhibited: boolean;
  readonly loadCurrentA: number;
  readonly sourceVoltagePercent: Readonly<Record<Train, number>>;
  readonly sourceFrequencyHz: Readonly<Record<Train, number>>;
  readonly sourcePhaseAngleDegrees: Readonly<Record<Train, number>>;
  readonly sourceRotationCorrect: Readonly<Record<Train, boolean>>;
  readonly transferDueAtMs?: number;
  readonly preferredStableDueAtMs?: number;
  readonly inhibitResetDueAtMs?: number;
  readonly inhibitResetReady: boolean;
}

interface TransferRuntime {
  readonly state: TransferState;
  readonly correlationId?: string;
  readonly validationDueAtMs?: number;
  readonly lastReason?: string;
}

interface MeasurementRuntime {
  readonly truth: number;
  readonly observed: number;
  readonly tolerance: number;
  readonly quality: InstrumentQuality;
  readonly disagreementDueAtMs?: number;
  readonly disagreementConfirmed: boolean;
}

export interface Mvp02ElectricalControlState {
  readonly breakers: Readonly<Record<string, BreakerRuntime>>;
  readonly generators: Readonly<Record<Train, GeneratorRuntime>>;
  readonly transformers: Readonly<Record<Train, TransformerRuntime>>;
  readonly distribution: Readonly<Record<Train, DistributionRuntime>>;
  readonly ups: Readonly<Record<Train, UpsRuntime>>;
  readonly transfers: Readonly<Record<Train, TransferRuntime>>;
  readonly sts: StsRuntime;
  readonly measurements: Readonly<Record<string, MeasurementRuntime>>;
  /** IT demand on the post-UPS distribution path; mechanical load is LV-side. */
  readonly trainDemandKw: Readonly<Record<Train, number>>;
  /**
   * Immutable 0.2E input published by the mechanical domain.  It is kept
   * separate from IT demand so capacity/protection never double-counts a load.
   */
  readonly mechanicalDemandKw: Readonly<Record<Train, number>>;
  readonly projection: Mvp02ElectricalStaticProjection;
  readonly firstOut?: { readonly failureId: string; readonly correlationId: string };
}

export type Mvp02ElectricalCommand =
  | (SimulationCommand & { readonly type: Exclude<SimulationCommand['type'], 'domain.command'> })
  | {
      readonly id: string;
      readonly correlationId?: string;
      readonly type: 'mvp02.breaker.command';
      readonly breakerId: string;
      readonly action: 'OPEN' | 'CLOSE' | 'TRIP' | 'RESET';
    }
  | {
      readonly id: string;
      readonly correlationId?: string;
      readonly type: 'mvp02.generator.command';
      readonly generatorId: `GEN-${Train}`;
      readonly action: 'START' | 'RESET';
    }
  | {
      readonly id: string;
      readonly correlationId?: string;
      readonly type: 'mvp02.ups.command';
      readonly upsId: `UPS-${Train}`;
      readonly action:
        | 'REQUEST_STATIC_BYPASS'
        | 'CLOSE_MAINTENANCE_BYPASS'
        | 'OPEN_OUTPUT_ISOLATION'
        | 'OPEN_INPUT_ISOLATION'
        | 'RESTORE_DOUBLE_CONVERSION';
    }
  | {
      readonly id: string;
      readonly correlationId?: string;
      readonly type: 'mvp02.sts.command';
      readonly action: 'TRANSFER_TO_A' | 'TRANSFER_TO_B' | 'RESET' | 'SET_LOAD_CURRENT';
      readonly loadCurrentA?: number;
    }
  | {
      readonly id: string;
      readonly correlationId?: string;
      readonly type: 'mvp02.failure.set';
      readonly failureId: Mvp02ElectricalFailureId;
      readonly active: boolean;
    }
  | {
      readonly id: string;
      readonly correlationId?: string;
      readonly type: 'mvp02.transformer.command';
      readonly transformerId: `XFMR-${Train}`;
      readonly action: 'RESET' | 'SET_TEMPERATURE';
      readonly temperatureC?: number;
    }
  | {
      readonly id: string;
      readonly correlationId?: string;
      readonly type: 'mvp02.distribution.command';
      readonly pduId: `PDU-${Train}`;
      readonly action: 'RESET';
    }
  | {
      readonly id: string;
      readonly correlationId?: string;
      readonly type: 'mvp02.load.set';
      readonly train: Train;
      readonly demandKw: number;
    }
  | {
      readonly id: string;
      readonly correlationId?: string;
      readonly type: 'mvp02.measurement.set';
      readonly measurementId: 'voltage' | 'power';
      readonly observed: number;
      readonly quality: InstrumentQuality;
    };

export interface Mvp02ElectricalKernel {
  readonly sharedKernel: SimulationKernel;
  getState(): Mvp02ElectricalControlState & {
    readonly clock: RuntimeState['clock'];
    readonly alarms: RuntimeState['alarms'];
    readonly failures: RuntimeState['failures'];
    readonly events: readonly DomainEvent[];
  };
  dispatch(command: Mvp02ElectricalCommand): CommandResult;
  createSnapshot(): SimulationSnapshot;
  restoreSnapshot(
    snapshot: SimulationSnapshot,
    commandId: string,
    correlationId?: string,
  ): CommandResult;
  reset(commandId: string, correlationId?: string): CommandResult;
  replay(commands?: readonly SimulationCommand[]): {
    readonly state: RuntimeState;
    readonly checksum: string;
    readonly events: readonly DomainEvent[];
  };
  checksum(): string;
}

function fourPosition(position: BreakerPosition): FourPosition {
  return {
    commanded: position,
    physical: position,
    indicated: position,
    controllerObserved: position,
  };
}

function initialBreakers(): Readonly<Record<string, BreakerRuntime>> {
  return Object.fromEntries(
    mvp02ElectricalDefinition.assets
      .filter((asset) => asset.kind === 'breaker')
      .map((asset) => {
        const position: BreakerPosition = asset.normallyOpen === true ? 'OPEN' : 'CLOSED';
        return [
          asset.id,
          {
            id: asset.id,
            ...fourPosition(position),
            controlPowerAvailable: true,
            mechanismReady: true,
            tripLatched: false,
            lockout: false,
            motion: 'IDLE',
            disagreementConfirmed: false,
          },
        ];
      }),
  ) as Readonly<Record<string, BreakerRuntime>>;
}

function initialDomainState(): Mvp02ElectricalControlState {
  const base: Omit<Mvp02ElectricalControlState, 'projection'> = {
    breakers: initialBreakers(),
    generators: Object.fromEntries(
      trains.map((train) => [
        train,
        {
          state: 'STOPPED',
          startAttempts: 0,
          voltagePercent: 100,
          frequencyHz: 60,
          protectionLatched: false,
        },
      ]),
    ) as Mvp02ElectricalControlState['generators'],
    transformers: Object.fromEntries(
      trains.map((train) => [train, { lockedOut: false, tripped: false, temperatureC: 75 }]),
    ) as Mvp02ElectricalControlState['transformers'],
    distribution: Object.fromEntries(
      trains.map((train) => [train, { phaseLost: false, overloadActive: false, tripped: false }]),
    ) as Mvp02ElectricalControlState['distribution'],
    ups: Object.fromEntries(
      trains.map((train) => [
        train,
        {
          mode: 'DOUBLE_CONVERSION',
          batteryPercent: 100,
          batteryCondition: 'NORMAL',
          batteryAvailable: true,
          rectifierAvailable: true,
          inverterAvailable: true,
          staticSwitchAvailable: true,
          bypassSourceAvailable: true,
          bypassSelected: false,
          outputAvailable: true,
        },
      ]),
    ) as Mvp02ElectricalControlState['ups'],
    transfers: Object.fromEntries(
      trains.map((train) => [train, { state: 'NORMAL' }]),
    ) as Mvp02ElectricalControlState['transfers'],
    sts: {
      state: 'ON_A',
      activeSource: 'A',
      transferInhibited: false,
      loadCurrentA: 133,
      sourceVoltagePercent: { A: 100, B: 100 },
      sourceFrequencyHz: { A: 60, B: 60 },
      sourcePhaseAngleDegrees: { A: 0, B: 0 },
      sourceRotationCorrect: { A: true, B: true },
      inhibitResetReady: false,
    },
    measurements: {
      voltage: {
        truth: 100,
        observed: 100,
        tolerance: c.meterTolerance.voltagePercent,
        quality: 'GOOD',
        disagreementConfirmed: false,
      },
      power: {
        truth: e.totalItLoadKw,
        observed: e.totalItLoadKw,
        tolerance: c.meterTolerance.powerPercent,
        quality: 'GOOD',
        disagreementConfirmed: false,
      },
    },
    trainDemandKw: { A: e.normalTrainALoadKw, B: e.normalTrainBLoadKw },
    mechanicalDemandKw: { A: 0, B: 0 },
  };
  return { ...base, projection: projectMvp02ElectricalControlState(base) };
}

function isFailureActive(runtime: RuntimeState, failureId: string): boolean {
  return runtime.failures[failureId]?.active === true;
}

function stateOf(runtime: RuntimeState): Mvp02ElectricalControlState {
  return runtime.domain as unknown as Mvp02ElectricalControlState;
}

function breakerOpenIds(state: Mvp02ElectricalControlState): readonly string[] {
  return Object.values(state.breakers)
    .filter((breaker) => breaker.physical === 'OPEN')
    .map((breaker) => breaker.id);
}

function sourceQuality(
  runtime: RuntimeState | undefined,
  state: Mvp02ElectricalControlState,
  train: Train,
): Quality {
  if (
    runtime !== undefined &&
    (isFailureActive(runtime, `utility:${train}:unavailable`) ||
      isFailureActive(runtime, `utility:${train}:quality-unacceptable`))
  )
    return 'UNACCEPTABLE';
  return 'GOOD';
}

function generatorAvailable(
  runtime: RuntimeState | undefined,
  state: Mvp02ElectricalControlState,
  train: Train,
): boolean {
  const generator = state.generators[train];
  return (
    ['AVAILABLE', 'LOADED'].includes(generator.state) && generatorQualityGood(runtime, state, train)
  );
}

function generatorQualityGood(
  runtime: RuntimeState | undefined,
  state: Mvp02ElectricalControlState,
  train: Train,
): boolean {
  const generator = state.generators[train];
  return (
    generator.voltagePercent >= 95 &&
    generator.voltagePercent <= 105 &&
    generator.frequencyHz >= 59.5 &&
    generator.frequencyHz <= 60.5 &&
    !generator.protectionLatched &&
    !(runtime !== undefined && isFailureActive(runtime, `generator:GEN-${train}:lockout`))
  );
}

function pduUsableCapacityKw(): number {
  return e.pduRatingKva * e.facilitySizingPowerFactor;
}

function pduOverload(state: Mvp02ElectricalControlState, train: Train): boolean {
  return (
    state.distribution[train].overloadActive || state.trainDemandKw[train] > pduUsableCapacityKw()
  );
}

/** Transformer and source loading include LV mechanical branches; UPS/PDU loading does not. */
function totalTrainDemandKw(state: Mvp02ElectricalControlState, train: Train): number {
  return state.trainDemandKw[train] + state.mechanicalDemandKw[train];
}

export function projectMvp02ElectricalControlState(
  state: Omit<Mvp02ElectricalControlState, 'projection'> | Mvp02ElectricalControlState,
  runtime?: RuntimeState,
): Mvp02ElectricalStaticProjection {
  const completeState = state as Mvp02ElectricalControlState;
  const availableSources: Partial<Readonly<Record<Mvp02SourceId, boolean>>> = {
    'PUBLIC-UTILITY': trains.some(
      (train) => sourceQuality(runtime, completeState, train) !== 'UNACCEPTABLE',
    ),
    'GEN-A': generatorAvailable(runtime, completeState, 'A'),
    'GEN-B': generatorAvailable(runtime, completeState, 'B'),
  };
  const openSwitchAssetIds = [...breakerOpenIds(completeState)];
  const unavailableAssetIds = trains.flatMap((train) => {
    const distribution = completeState.distribution[train];
    return distribution.phaseLost || distribution.tripped ? [`PDU-${train}`] : [];
  });
  for (const train of trains) {
    // One physical public-service source feeds both trains. A train-local
    // quality failure removes only that feeder's conductive contribution while
    // preserving the other train's independently observed utility quality.
    if (
      sourceQuality(runtime, completeState, train) === 'UNACCEPTABLE' &&
      !openSwitchAssetIds.includes(utilityBreaker(train))
    )
      openSwitchAssetIds.push(utilityBreaker(train));
    const ups = completeState.ups[train];
    if (ups.mode === 'FORCED_STATIC_BYPASS' || ups.mode === 'REQUESTED_STATIC_BYPASS') {
      if (!openSwitchAssetIds.includes(`UOB-${train}`)) openSwitchAssetIds.push(`UOB-${train}`);
    }
    if (ups.mode === 'OUTPUT_UNAVAILABLE' && !openSwitchAssetIds.includes(`UOB-${train}`))
      openSwitchAssetIds.push(`UOB-${train}`);
  }
  const projection = solveMvp02ElectricalTopology(mvp02ElectricalDefinition, {
    availableSources,
    openSwitchAssetIds,
    unavailableAssetIds,
    stsSelectedSource: completeState.sts.activeSource,
  });
  const mechanicalDemand = completeState.mechanicalDemandKw ?? { A: 0, B: 0 };
  if (mechanicalDemand.A === 0 && mechanicalDemand.B === 0) return projection;
  const augmentedTrains = Object.fromEntries(
    trains.map((train) => {
      const previous = projection.trains[train];
      const connectedLoadKw = previous.connectedLoadKw + mechanicalDemand[train];
      return [
        train,
        {
          ...previous,
          connectedLoadKw,
          loadingPercent:
            previous.availableCapacityKw === 0
              ? 0
              : Number(((connectedLoadKw / previous.availableCapacityKw) * 100).toFixed(3)),
        },
      ];
    }),
  ) as Mvp02ElectricalStaticProjection['trains'];
  const checksumInput = {
    definitionId: projection.definitionId,
    assets: projection.assets,
    loads: projection.loads,
    trains: augmentedTrains,
    totalItDemandKw: projection.totalItDemandKw,
    deliveredItLoadKw: projection.deliveredItLoadKw,
    unservedItLoadKw: projection.unservedItLoadKw,
    sourceConflictAssetIds: projection.sourceConflictAssetIds,
  };
  return {
    ...checksumInput,
    checksum: checksumValue(checksumInput as unknown as JsonValue),
  };
}

function copyState(
  state: Mvp02ElectricalControlState,
  patch: Partial<Mvp02ElectricalControlState>,
): Mvp02ElectricalControlState {
  const next = { ...state, ...patch } as Mvp02ElectricalControlState;
  return { ...next, projection: projectMvp02ElectricalControlState(next) };
}

function stateAction(state: Mvp02ElectricalControlState): DomainAction {
  return {
    kind: 'event',
    event: { type: stateEvent, data: { state: state as unknown as JsonValue } },
  };
}

function eventAction(
  type: `domain.${string}`,
  data: Readonly<Record<string, JsonValue>> = {},
): DomainAction {
  return { kind: 'event', event: { type, data } };
}

function domainCommand(
  id: string,
  action: string,
  payload: JsonValue,
  correlationId?: string,
): DomainCommand {
  return correlationId === undefined
    ? { id, type: 'domain.command', domainId, action, payload }
    : { id, correlationId, type: 'domain.command', domainId, action, payload };
}

function scheduled(
  id: string,
  dueAtMs: number,
  payload: JsonValue,
  correlationId: string,
): DomainAction {
  return {
    kind: 'schedule',
    schedule: {
      scheduleId: id,
      dueAtMs,
      command: domainCommand(`${id}:command`, 'due', payload, correlationId),
      correlationId,
    },
  };
}

function record(payload: JsonValue | undefined): Readonly<Record<string, JsonValue>> {
  return payload !== null && typeof payload === 'object' && !Array.isArray(payload)
    ? (payload as Readonly<Record<string, JsonValue>>)
    : {};
}

function value(recordValue: Readonly<Record<string, JsonValue>>, name: string): string | undefined {
  const candidate = recordValue[name];
  return typeof candidate === 'string' ? candidate : undefined;
}

function numberValue(
  recordValue: Readonly<Record<string, JsonValue>>,
  name: string,
): number | undefined {
  const candidate = recordValue[name];
  return typeof candidate === 'number' ? candidate : undefined;
}

function evidence(
  id: string,
  passed: boolean,
  message: string,
  kind: 'permissive' | 'interlock' = 'permissive',
) {
  return { id, passed, message, kind } as const;
}

function reject(
  code: string,
  message: string,
  requiredCondition: string,
  evidenceItems: readonly ReturnType<typeof evidence>[] = [],
): DomainValidation {
  return {
    accepted: false,
    evidence: evidenceItems,
    rejection: { code, message, requiredCondition },
  };
}

function utilityBreaker(train: Train): string {
  return `CB-U${train}`;
}

function generatorBreaker(train: Train): string {
  return `CB-G${train}`;
}

function breakerIsClosed(state: Mvp02ElectricalControlState, breakerId: string): boolean {
  return state.breakers[breakerId]?.physical === 'CLOSED';
}

function busIsEnergized(state: Mvp02ElectricalControlState, train: Train): boolean {
  return state.projection.assets[`MV-BUS-${train}`]?.energized === true;
}

function independentlySourced(state: Mvp02ElectricalControlState): boolean {
  const a = state.projection.assets['MV-BUS-A']?.suppliedBy ?? [];
  const b = state.projection.assets['MV-BUS-B']?.suppliedBy ?? [];
  return a.length === 1 && b.length === 1 && a[0] !== b[0];
}

function sourceIsAcceptable(state: Mvp02ElectricalControlState, train: Train): boolean {
  const ups = state.ups[train];
  return (
    ups.outputAvailable &&
    state.sts.sourceVoltagePercent[train] >= 90 &&
    state.sts.sourceVoltagePercent[train] <= 110 &&
    state.sts.sourceFrequencyHz[train] >= 57 &&
    state.sts.sourceFrequencyHz[train] <= 63 &&
    state.sts.sourceRotationCorrect[train]
  );
}

function bypassIsAcceptable(state: Mvp02ElectricalControlState, train: Train): boolean {
  return (
    sourceIsAcceptable(state, train) &&
    state.ups[train].staticSwitchAvailable &&
    state.ups[train].bypassSourceAvailable
  );
}

function syncIsAcceptable(state: Mvp02ElectricalControlState): boolean {
  return (
    Math.abs(state.sts.sourceFrequencyHz.A - state.sts.sourceFrequencyHz.B) <= 0.2 &&
    Math.abs(state.sts.sourcePhaseAngleDegrees.A - state.sts.sourcePhaseAngleDegrees.B) <= 15
  );
}

function validation(command: DomainCommand, runtime: RuntimeState): DomainValidation {
  const state = stateOf(runtime);
  const payload = record(command.payload);
  if (command.action === 'breaker') {
    const breakerId = value(payload, 'breakerId');
    const action = value(payload, 'action');
    const breaker = breakerId === undefined ? undefined : state.breakers[breakerId];
    if (breaker === undefined || !['OPEN', 'CLOSE', 'TRIP', 'RESET'].includes(action ?? ''))
      return reject(
        'INTERLOCK_ACTIVE',
        'Breaker command is not defined for this fixed topology.',
        'Choose a defined breaker and operation.',
      );
    const checks = [
      evidence(
        `${breakerId}-control-power`,
        breaker.controlPowerAvailable,
        'Control power is available.',
      ),
      evidence(`${breakerId}-mechanism-ready`, breaker.mechanismReady, 'Mechanism is ready.'),
    ];
    if (action === 'RESET') {
      if (breaker.lockout && isFailureActive(runtime, breakerFailureId(breaker.id, 'trip')))
        return reject(
          'BREAKER_LOCKED_OUT',
          `${breakerId} remains locked out.`,
          'Clear the initiating condition before reset.',
          checks,
        );
      return { accepted: true, evidence: checks };
    }
    if (action === 'TRIP') return { accepted: true, evidence: checks };
    if (!breaker.controlPowerAvailable)
      return reject(
        'CONTROL_POWER_UNAVAILABLE',
        `${breakerId} has no control power.`,
        'Restore breaker control power.',
        checks,
      );
    if (!breaker.mechanismReady)
      return reject(
        'BREAKER_NOT_READY',
        `${breakerId} mechanism is not ready.`,
        'Restore breaker mechanism readiness.',
        checks,
      );
    if (action === 'CLOSE' && breaker.tripLatched)
      return reject(
        breaker.lockout ? 'BREAKER_LOCKED_OUT' : 'BREAKER_TRIPPED',
        `${breakerId} trip latch blocks closure.`,
        'Reset the breaker after its initiating condition clears.',
        checks,
      );
    if (action === 'CLOSE' && (breakerId === 'CB-GA' || breakerId === 'CB-GB')) {
      const train = breakerId.endsWith('A') ? 'A' : 'B';
      const utility = state.breakers[utilityBreaker(train)]!;
      const generatorReady = generatorAvailable(runtime, state, train);
      const utilityPhysicalOpen = utility.physical === 'OPEN';
      const utilityObservedOpen = utility.controllerObserved === 'OPEN';
      checks.push(
        evidence(`GEN-${train}-available`, generatorReady, `Generator ${train} is available.`),
      );
      checks.push(
        evidence(
          `${utilityBreaker(train)}-physical-open`,
          utilityPhysicalOpen,
          'Utility main is physically open.',
          'interlock',
        ),
      );
      checks.push(
        evidence(
          `${utilityBreaker(train)}-observed-open`,
          utilityObservedOpen,
          'Controller observes utility main open.',
          'interlock',
        ),
      );
      if (!generatorReady)
        return reject(
          'GENERATOR_NOT_AVAILABLE',
          `CB-G${train} cannot close until GEN-${train} is available with GOOD voltage and frequency.`,
          'Start and stabilize the corresponding generator.',
          checks,
        );
      if (!utilityPhysicalOpen || !utilityObservedOpen)
        return reject(
          'UTILITY_MAIN_NOT_OPEN',
          `CB-G${train} closure would parallel the utility source.`,
          'Physically open and validate the corresponding utility main.',
          checks,
        );
    }
    if (action === 'CLOSE' && (breakerId === 'CB-UA' || breakerId === 'CB-UB')) {
      const train = breakerId.endsWith('A') ? 'A' : 'B';
      const generatorClosed = breakerIsClosed(state, generatorBreaker(train));
      checks.push(
        evidence(
          `${generatorBreaker(train)}-open`,
          !generatorClosed,
          'Generator breaker is open.',
          'interlock',
        ),
      );
      if (generatorClosed)
        return reject(
          'SOURCE_PARALLEL_INTERLOCK',
          `CB-U${train} closure would parallel sources.`,
          'Open the corresponding generator breaker first.',
          checks,
        );
    }
    if (action === 'CLOSE' && breakerId === 'CB-TIE-MV') {
      const aLive = busIsEnergized(state, 'A');
      const bLive = busIsEnergized(state, 'B');
      const known = state.projection.sourceConflictAssetIds.length === 0;
      checks.push(
        evidence('mv-tie-topology-known', known, 'Both bus source states are known.', 'interlock'),
      );
      checks.push(
        evidence(
          'mv-tie-no-independent-sources',
          !independentlySourced(state),
          'No independently sourced buses are paralleled.',
          'interlock',
        ),
      );
      checks.push(
        evidence(
          'mv-tie-safe-energization',
          !(aLive && bLive),
          'At least one bus is dead before tie closure.',
          'interlock',
        ),
      );
      if (!known)
        return reject(
          'BUS_STATE_UNKNOWN',
          'MV tie closure requires known source topology.',
          'Resolve source/bus state before closing the tie.',
          checks,
        );
      if (independentlySourced(state))
        return reject(
          'INDEPENDENT_SOURCES_PRESENT',
          'MV tie cannot parallel independently sourced buses.',
          'De-energize one bus before tie closure.',
          checks,
        );
      if (aLive && bLive)
        return reject(
          'SOURCE_PARALLEL_INTERLOCK',
          'MV tie cannot close between two energized buses.',
          'De-energize one bus before tie closure.',
          checks,
        );
    }
    if (action === 'CLOSE' && breaker.id.startsWith('MBB-')) {
      const train = breaker.id.endsWith('A') ? 'A' : 'B';
      const ups = state.ups[train]!;
      if (!(ups.mode === 'REQUESTED_STATIC_BYPASS' || ups.mode === 'FORCED_STATIC_BYPASS'))
        return reject(
          'UPS_NOT_ON_STATIC_BYPASS',
          `${breaker.id} requires static bypass transfer first.`,
          'Establish a valid static-bypass path before closing maintenance bypass.',
        );
    }
    return { accepted: true, evidence: checks };
  }
  if (command.action === 'generator') {
    const generatorId = value(payload, 'generatorId');
    const action = value(payload, 'action');
    if (generatorId === undefined || !['START', 'RESET'].includes(action ?? ''))
      return reject(
        'INTERLOCK_ACTIVE',
        'Generator command is invalid.',
        'Choose a defined generator operation.',
      );
    const train: Train = generatorId.endsWith('A') ? 'A' : 'B';
    const generator = state.generators[train];
    if (action === 'START' && (generator.state === 'LOCKED_OUT' || generator.protectionLatched))
      return reject(
        'BREAKER_LOCKED_OUT',
        `${generatorId} is locked out.`,
        'Clear the initiating failure and reset the generator.',
        [evidence(`${generatorId}-not-locked-out`, false, 'Generator is not locked out.')],
      );
    if (
      action === 'RESET' &&
      (isFailureActive(runtime, `generator:${generatorId}:failed-start`) ||
        isFailureActive(runtime, `generator:${generatorId}:lockout`))
    )
      return reject(
        'INTERLOCK_ACTIVE',
        `${generatorId} initiating failure remains active.`,
        'Clear the initiating generator failure before reset.',
      );
    return { accepted: true, evidence: [] };
  }
  if (command.action === 'ups') {
    const upsId = value(payload, 'upsId');
    const action = value(payload, 'action');
    if (upsId === undefined || action === undefined)
      return reject('UPS_NOT_READY', 'UPS command is invalid.', 'Choose a defined UPS command.');
    const train: Train = upsId.endsWith('A') ? 'A' : 'B';
    const ups = state.ups[train];
    if (action === 'REQUEST_STATIC_BYPASS') {
      const bypass = bypassIsAcceptable(state, train);
      const sync = syncIsAcceptable(state);
      const output = ups.outputAvailable;
      const checks = [
        evidence(
          `${upsId}-bypass-acceptable`,
          bypass,
          'Bypass source voltage, frequency, and static switch are acceptable.',
        ),
        evidence(`${upsId}-synchronized`, sync, 'Bypass is synchronized to output.'),
        evidence(`${upsId}-output-valid`, output, 'UPS output path is valid.'),
      ];
      if (!bypass)
        return reject(
          'BYPASS_SOURCE_UNACCEPTABLE',
          `${upsId} bypass source is unacceptable.`,
          'Restore an acceptable bypass source and static switch.',
          checks,
        );
      if (!sync)
        return reject(
          'UPS_NOT_SYNCHRONIZED',
          `${upsId} bypass is not synchronized.`,
          'Meet frozen frequency and phase synchronization limits.',
          checks,
        );
      if (!output)
        return reject(
          'DOWNSTREAM_PATH_UNAVAILABLE',
          `${upsId} output path is unavailable.`,
          'Restore a valid UPS output path.',
          checks,
        );
      return { accepted: true, evidence: checks };
    }
    if (
      action === 'CLOSE_MAINTENANCE_BYPASS' &&
      !['REQUESTED_STATIC_BYPASS', 'FORCED_STATIC_BYPASS'].includes(ups.mode)
    )
      return reject(
        'UPS_NOT_ON_STATIC_BYPASS',
        `${upsId} must be on static bypass first.`,
        'Transfer to valid static bypass before closing MBB.',
      );
    if (action === 'OPEN_OUTPUT_ISOLATION' && !breakerIsClosed(state, `MBB-${train}`))
      return reject(
        'INTERLOCK_ACTIVE',
        `${upsId} output isolation requires a closed maintenance bypass.`,
        'Close and validate MBB first.',
      );
    if (action === 'OPEN_INPUT_ISOLATION' && state.breakers[`UOB-${train}`]?.physical !== 'OPEN')
      return reject(
        'INTERLOCK_ACTIVE',
        `${upsId} input isolation requires output isolation first.`,
        'Open and validate UOB before opening UIB.',
      );
    if (action === 'RESTORE_DOUBLE_CONVERSION') {
      const inputClosed = breakerIsClosed(state, `UIB-${train}`);
      const outputClosed = breakerIsClosed(state, `UOB-${train}`);
      const maintenanceOpen = state.breakers[`MBB-${train}`]?.physical === 'OPEN';
      const checks = [
        evidence(`${upsId}-inverter-available`, ups.inverterAvailable, 'Inverter is available.'),
        evidence(`${upsId}-input-isolation-closed`, inputClosed, 'Input isolation is closed.'),
        evidence(`${upsId}-output-isolation-closed`, outputClosed, 'Output isolation is closed.'),
        evidence(
          `${upsId}-maintenance-bypass-open`,
          maintenanceOpen,
          'Maintenance bypass is open.',
        ),
      ];
      if (!ups.inverterAvailable)
        return reject(
          'UPS_NOT_READY',
          `${upsId} inverter is unavailable.`,
          'Restore inverter health before returning online.',
          checks,
        );
      if (!inputClosed || !outputClosed || !maintenanceOpen)
        return reject(
          'INTERLOCK_ACTIVE',
          `${upsId} recovery sequence is incomplete.`,
          'Close UIB and UOB, open MBB, then restore double conversion.',
          checks,
        );
      return { accepted: true, evidence: checks };
    }
    return { accepted: true, evidence: [] };
  }
  if (command.action === 'sts') {
    const action = value(payload, 'action');
    if (!['TRANSFER_TO_A', 'TRANSFER_TO_B', 'RESET', 'SET_LOAD_CURRENT'].includes(action ?? ''))
      return reject('INTERLOCK_ACTIVE', 'STS command is invalid.', 'Choose a defined STS command.');
    if (action === 'SET_LOAD_CURRENT') return { accepted: true, evidence: [] };
    if (action === 'RESET' && !['LOCKED_OUT', 'INHIBITED'].includes(state.sts.state))
      return { accepted: true, evidence: [] };
    if (action === 'RESET' && isFailureActive(runtime, 'sts:scr:short'))
      return reject(
        'STS_FAULT_LOCKOUT',
        'STS remains locked out by the active SCR-short condition.',
        'Clear the initiating SCR fault before reset.',
      );
    if (action === 'RESET' && !state.sts.inhibitResetReady)
      return reject(
        'STS_TRANSFER_INHIBITED',
        'STS lockout reset remains inhibited until the frozen current reset interval completes.',
        'Keep load below 250 A for the required three-second reset interval.',
      );
    if (action === 'RESET') return { accepted: true, evidence: [] };
    const destination: Train = action === 'TRANSFER_TO_A' ? 'A' : 'B';
    const acceptable = sourceIsAcceptable(state, destination);
    const sync = syncIsAcceptable(state);
    const inhibit = state.sts.loadCurrentA > c.stsTransferInhibitA;
    const checks = [
      evidence(`sts-source-${destination}`, acceptable, 'Destination STS source is acceptable.'),
      evidence('sts-synchronized', sync, 'Sources meet synchronization limits.'),
      evidence(
        'sts-load-inhibit-clear',
        !inhibit,
        'Load current is below the transfer inhibit threshold.',
        'interlock',
      ),
    ];
    if (state.sts.state === 'LOCKED_OUT')
      return reject(
        'STS_FAULT_LOCKOUT',
        'STS is locked out after an SCR short.',
        'Reset only after the fault clears and load inhibit resets.',
        checks,
      );
    if (!acceptable)
      return reject(
        'STS_SOURCE_UNACCEPTABLE',
        'STS destination source is unacceptable.',
        'Restore voltage, frequency, rotation, and valid path.',
        checks,
      );
    if (inhibit)
      return reject(
        'STS_TRANSFER_INHIBITED',
        'STS transfer is inhibited by load current.',
        'Reduce current below the frozen inhibit threshold.',
        checks,
      );
    if (!sync)
      return reject(
        'STS_NOT_SYNCHRONIZED',
        'Manual STS transfer requires synchronization.',
        'Meet frequency and phase-angle limits.',
        checks,
      );
    return { accepted: true, evidence: checks };
  }
  if (command.action === 'transformer') {
    const transformerId = value(payload, 'transformerId');
    const action = value(payload, 'action');
    if (transformerId === undefined || !['RESET', 'SET_TEMPERATURE'].includes(action ?? ''))
      return reject(
        'INTERLOCK_ACTIVE',
        'Transformer command is invalid.',
        'Choose a defined transformer command.',
      );
    const train: Train = transformerId.endsWith('A') ? 'A' : 'B';
    if (
      action === 'RESET' &&
      state.transformers[train].lockedOut &&
      (isFailureActive(runtime, `transformer:${transformerId}:trip`) ||
        isFailureActive(runtime, `transformer:${transformerId}:high-temperature`))
    )
      return reject(
        'TRANSFORMER_LOCKOUT',
        `${transformerId} initiating condition remains active.`,
        'Clear the initiating transformer condition before reset.',
      );
    return { accepted: true, evidence: [] };
  }
  if (command.action === 'distribution') {
    const pduId = value(payload, 'pduId');
    const action = value(payload, 'action');
    if (pduId === undefined || action !== 'RESET')
      return reject(
        'INTERLOCK_ACTIVE',
        'Distribution command is invalid.',
        'Choose a defined PDU protection reset.',
      );
    const train: Train = pduId.endsWith('A') ? 'A' : 'B';
    const distribution = state.distribution[train];
    if (distribution.phaseLost || distribution.overloadActive || pduOverload(state, train))
      return reject(
        'INTERLOCK_ACTIVE',
        `${pduId} initiating condition remains active.`,
        'Clear the phase-loss/overload condition and restore safe loading before reset.',
      );
    return { accepted: true, evidence: [] };
  }
  if (command.action === 'load') return { accepted: true, evidence: [] };
  if (command.action === 'measurement') return { accepted: true, evidence: [] };
  if (command.action === 'due') return { accepted: true, evidence: [] };
  return reject(
    'INTERLOCK_ACTIVE',
    'Undefined MVP 0.2B command.',
    'Use a defined electrical command.',
  );
}

function transition(
  state: Mvp02ElectricalControlState,
  train: Train,
  nextState: TransferState,
  reason: string,
  correlationId: string,
): Mvp02ElectricalControlState {
  return copyState(state, {
    transfers: {
      ...state.transfers,
      [train]: { state: nextState, correlationId, lastReason: reason },
    },
  });
}

function commandBreaker(
  state: Mvp02ElectricalControlState,
  breakerId: string,
  position: BreakerPosition,
  now: number,
): Mvp02ElectricalControlState {
  const breaker = state.breakers[breakerId]!;
  return copyState(state, {
    breakers: {
      ...state.breakers,
      [breakerId]: {
        ...breaker,
        commanded: position,
        motion: position === 'OPEN' ? 'OPENING' : 'CLOSING',
        motionDueAtMs: now + c.breakerMotionMs,
      },
    },
  });
}

function startsWithFailure(runtime: RuntimeState, id: string): boolean {
  return Object.keys(runtime.failures).some(
    (failureId) => failureId.startsWith(id) && isFailureActive(runtime, failureId),
  );
}

function applyFailureState(
  state: Mvp02ElectricalControlState,
  runtime: RuntimeState,
): Mvp02ElectricalControlState {
  let next = state;
  const breakers = Object.fromEntries(
    Object.entries(state.breakers).map(([breakerId, breaker]) => {
      const falseOpen = isFailureActive(runtime, breakerFailureId(breakerId, 'false-open'));
      const falseClosed = isFailureActive(runtime, breakerFailureId(breakerId, 'false-closed'));
      const trip = isFailureActive(runtime, breakerFailureId(breakerId, 'trip'));
      const indicated: BreakerPosition = falseOpen
        ? 'OPEN'
        : falseClosed
          ? 'CLOSED'
          : breaker.physical;
      const disagreement = indicated !== breaker.physical && breaker.motion === 'IDLE';
      return [
        breakerId,
        {
          ...breaker,
          indicated,
          controllerObserved: breaker.physical,
          controlPowerAvailable: !isFailureActive(
            runtime,
            breakerFailureId(breakerId, 'control-power-loss'),
          ),
          tripLatched: breaker.tripLatched || trip,
          lockout: breaker.lockout || trip,
          physical: trip ? 'OPEN' : breaker.physical,
          commanded: trip ? 'OPEN' : breaker.commanded,
          motion: trip ? 'IDLE' : breaker.motion,
          disagreementConfirmed: disagreement ? breaker.disagreementConfirmed : false,
          disagreementDueAtMs: disagreement ? breaker.disagreementDueAtMs : undefined,
        },
      ];
    }),
  ) as Mvp02ElectricalControlState['breakers'];
  next = copyState(next, { breakers });
  const generators = Object.fromEntries(
    trains.map((train) => {
      const generator = next.generators[train];
      const locked = isFailureActive(runtime, `generator:GEN-${train}:lockout`);
      const connected = next.breakers[generatorBreaker(train)]?.physical === 'CLOSED';
      const operatingState =
        generator.state === 'AVAILABLE' || generator.state === 'LOADED'
          ? connected
            ? 'LOADED'
            : 'AVAILABLE'
          : generator.state;
      return [
        train,
        {
          ...generator,
          voltagePercent: isFailureActive(runtime, `generator:GEN-${train}:voltage-unacceptable`)
            ? 80
            : 100,
          frequencyHz: isFailureActive(runtime, `generator:GEN-${train}:frequency-unacceptable`)
            ? 55
            : 60,
          protectionLatched: generator.protectionLatched || locked,
          state: locked ? 'LOCKED_OUT' : operatingState,
        },
      ];
    }),
  ) as Mvp02ElectricalControlState['generators'];
  next = copyState(next, { generators });
  const transformers = Object.fromEntries(
    trains.map((train) => {
      const transformer = next.transformers[train];
      const trip = isFailureActive(runtime, `transformer:XFMR-${train}:trip`);
      const hot = isFailureActive(runtime, `transformer:XFMR-${train}:high-temperature`);
      return [
        train,
        {
          ...transformer,
          tripped: transformer.tripped || trip,
          lockedOut: transformer.lockedOut || trip,
          temperatureC: hot ? 205 : transformer.temperatureC,
        },
      ];
    }),
  ) as Mvp02ElectricalControlState['transformers'];
  const measurements = {
    ...next.measurements,
    voltage: {
      ...next.measurements.voltage!,
      quality: isFailureActive(runtime, 'instrument:voltage:failed')
        ? 'FAILED'
        : next.measurements.voltage!.quality,
    },
    power: {
      ...next.measurements.power!,
      quality: isFailureActive(runtime, 'instrument:power:forced')
        ? 'FORCED'
        : next.measurements.power!.quality,
    },
  };
  const transformerBreakers = { ...next.breakers };
  for (const train of trains) {
    if (!transformers[train].lockedOut) continue;
    for (const breakerId of [`CB-X${train}`, `CB-LV${train}`]) {
      const breaker = transformerBreakers[breakerId]!;
      transformerBreakers[breakerId] = {
        ...breaker,
        ...fourPosition('OPEN'),
        motion: 'IDLE',
        tripLatched: true,
        lockout: true,
      };
    }
  }
  next = copyState(next, { transformers, breakers: transformerBreakers });
  const distribution = Object.fromEntries(
    trains.map((train) => {
      const unit = next.distribution[train];
      return [
        train,
        {
          ...unit,
          phaseLost: isFailureActive(runtime, `distribution:PDU-${train}:phase-loss`),
          overloadActive: isFailureActive(runtime, `distribution:PDU-${train}:overload`),
        },
      ];
    }),
  ) as Mvp02ElectricalControlState['distribution'];
  const ups = Object.fromEntries(
    trains.map((train) => {
      const current = next.ups[train];
      return [
        train,
        {
          ...current,
          batteryAvailable:
            !isFailureActive(runtime, `ups:UPS-${train}:battery-unavailable`) &&
            !isFailureActive(runtime, `ups:UPS-${train}:battery-depleted`),
          batteryCondition: isFailureActive(runtime, `ups:UPS-${train}:battery-unavailable`)
            ? 'UNAVAILABLE'
            : isFailureActive(runtime, `ups:UPS-${train}:battery-depleted`)
              ? 'DEPLETED'
              : current.batteryPercent <= 0
                ? 'DEPLETED'
                : current.batteryPercent <= c.upsBatteryLowPercent
                  ? 'LOW'
                  : 'NORMAL',
          rectifierAvailable: !isFailureActive(runtime, `ups:UPS-${train}:rectifier-failed`),
          inverterAvailable: !isFailureActive(runtime, `ups:UPS-${train}:inverter-failed`),
          staticSwitchAvailable: !isFailureActive(runtime, `ups:UPS-${train}:static-switch-failed`),
          bypassSourceAvailable: !isFailureActive(
            runtime,
            `ups:UPS-${train}:bypass-source-unacceptable`,
          ),
        },
      ];
    }),
  ) as Mvp02ElectricalControlState['ups'];
  const sts = {
    ...next.sts,
    state: isFailureActive(runtime, 'sts:scr:short') ? 'LOCKED_OUT' : next.sts.state,
    activeSource: isFailureActive(runtime, 'sts:scr:short') ? 'NONE' : next.sts.activeSource,
    sourceVoltagePercent: {
      A: isFailureActive(runtime, 'sts:source-A:unacceptable') ? 80 : 100,
      B: isFailureActive(runtime, 'sts:source-B:unacceptable') ? 80 : 100,
    },
  };
  return copyState(next, { distribution, ups, sts, measurements });
}

function reconcileUps(
  state: Mvp02ElectricalControlState,
  runtime?: RuntimeState,
): Mvp02ElectricalControlState {
  let next = state;
  const ups = Object.fromEntries(
    trains.map((train) => {
      const current = next.ups[train];
      const input =
        next.projection.assets[`LV-BUS-${train}`]?.energized === true &&
        breakerIsClosed(next, `UIB-${train}`);
      const bypass = bypassIsAcceptable(next, train);
      let mode = current.mode;
      let outputAvailable = current.outputAvailable;
      if (!current.inverterAvailable) {
        mode = bypass ? 'FORCED_STATIC_BYPASS' : 'OUTPUT_UNAVAILABLE';
        outputAvailable = bypass;
      } else if (mode === 'MAINTENANCE_BYPASS') {
        outputAvailable = breakerIsClosed(next, `MBB-${train}`) && bypass;
      } else if (mode === 'REQUESTED_STATIC_BYPASS' || mode === 'FORCED_STATIC_BYPASS') {
        outputAvailable = bypass;
      } else if (input && current.rectifierAvailable) {
        mode = 'DOUBLE_CONVERSION';
        outputAvailable = true;
      } else if (current.batteryAvailable && current.batteryPercent > 0) {
        mode = 'ON_BATTERY';
        outputAvailable = true;
      } else {
        mode = 'OUTPUT_UNAVAILABLE';
        outputAvailable = false;
      }
      return [train, { ...current, mode, outputAvailable }];
    }),
  ) as Mvp02ElectricalControlState['ups'];
  next = copyState(next, { ups });
  return runtime === undefined
    ? next
    : { ...next, projection: projectMvp02ElectricalControlState(next, runtime) };
}

function armTimedConditions(
  state: Mvp02ElectricalControlState,
  now: number,
): Mvp02ElectricalControlState {
  const breakers = Object.fromEntries(
    Object.entries(state.breakers).map(([breakerId, breaker]) => {
      const disagreement = breaker.physical !== breaker.indicated && breaker.motion === 'IDLE';
      return [
        breakerId,
        {
          ...breaker,
          disagreementDueAtMs:
            disagreement &&
            !breaker.disagreementConfirmed &&
            breaker.disagreementDueAtMs === undefined
              ? now + c.breakerDisagreementMs
              : breaker.disagreementDueAtMs,
        },
      ];
    }),
  ) as Mvp02ElectricalControlState['breakers'];
  const measurements = Object.fromEntries(
    Object.entries(state.measurements).map(([measurementId, measurement]) => {
      const disagreement =
        Math.abs(measurement.truth - measurement.observed) > measurement.tolerance * 2;
      return [
        measurementId,
        {
          ...measurement,
          disagreementDueAtMs:
            disagreement &&
            !measurement.disagreementConfirmed &&
            measurement.disagreementDueAtMs === undefined
              ? now + c.analogDisagreementMs
              : measurement.disagreementDueAtMs,
        },
      ];
    }),
  ) as Mvp02ElectricalControlState['measurements'];
  const transformers = Object.fromEntries(
    trains.map((train) => {
      const transformer = state.transformers[train];
      const overload = totalTrainDemandKw(state, train) > e.transformerUsableCapacityKw;
      return [
        train,
        {
          ...transformer,
          overloadDueAtMs:
            overload && transformer.overloadDueAtMs === undefined
              ? now + c.transformerOverloadMs
              : transformer.overloadDueAtMs,
          temperatureTripDueAtMs:
            transformer.temperatureC >= c.transformerTripTemperatureC &&
            transformer.temperatureTripDueAtMs === undefined
              ? now + c.transformerTripTemperatureMs
              : transformer.temperatureTripDueAtMs,
        },
      ];
    }),
  ) as Mvp02ElectricalControlState['transformers'];
  const distribution = Object.fromEntries(
    trains.map((train) => {
      const unit = state.distribution[train];
      return [
        train,
        {
          ...unit,
          overloadDueAtMs:
            pduOverload(state, train) && !unit.tripped && unit.overloadDueAtMs === undefined
              ? now + c.feederOverloadMs
              : unit.overloadDueAtMs,
        },
      ];
    }),
  ) as Mvp02ElectricalControlState['distribution'];
  const ups = Object.fromEntries(
    trains.map((train) => {
      const unit = state.ups[train];
      const loading = (state.trainDemandKw[train] / e.upsCapacityKw) * 100;
      const duration =
        loading > 150
          ? c.upsInstantOverloadMs
          : loading > 125
            ? c.upsSevereOverloadMs
            : c.upsNormalOverloadMs;
      return [
        train,
        {
          ...unit,
          overloadDueAtMs:
            loading > 100 && unit.overloadDueAtMs === undefined
              ? now + duration
              : unit.overloadDueAtMs,
        },
      ];
    }),
  ) as Mvp02ElectricalControlState['ups'];
  const armed = copyState(state, { breakers, measurements, transformers, distribution, ups });
  // Arming timers does not change physical topology. Preserve the failure-aware
  // projection that was just derived by the stabilization pass.
  return { ...armed, projection: state.projection };
}

function timedConditionSchedules(
  before: Mvp02ElectricalControlState,
  armed: Mvp02ElectricalControlState,
  correlationId: string,
): readonly DomainAction[] {
  const actions: DomainAction[] = [];
  for (const [breakerId, breaker] of Object.entries(armed.breakers)) {
    if (
      before.breakers[breakerId]?.disagreementDueAtMs === undefined &&
      breaker.disagreementDueAtMs !== undefined
    )
      actions.push(
        scheduled(
          `mvp02:breaker-disagreement:${breakerId}:${breaker.disagreementDueAtMs}`,
          breaker.disagreementDueAtMs,
          { kind: 'breaker-disagreement', breakerId },
          correlationId,
        ),
      );
  }
  for (const [measurementId, measurement] of Object.entries(armed.measurements)) {
    if (
      before.measurements[measurementId]?.disagreementDueAtMs === undefined &&
      measurement.disagreementDueAtMs !== undefined
    )
      actions.push(
        scheduled(
          `mvp02:analog-disagreement:${measurementId}:${measurement.disagreementDueAtMs}`,
          measurement.disagreementDueAtMs,
          { kind: 'analog-disagreement', measurementId },
          correlationId,
        ),
      );
  }
  for (const train of trains) {
    const beforeTransformer = before.transformers[train];
    const transformer = armed.transformers[train];
    if (
      beforeTransformer.overloadDueAtMs === undefined &&
      transformer.overloadDueAtMs !== undefined
    )
      actions.push(
        scheduled(
          `mvp02:transformer-overload:${train}:${transformer.overloadDueAtMs}`,
          transformer.overloadDueAtMs,
          { kind: 'transformer-overload', train },
          correlationId,
        ),
      );
    if (
      before.distribution[train].overloadDueAtMs === undefined &&
      armed.distribution[train].overloadDueAtMs !== undefined
    )
      actions.push(
        scheduled(
          `mvp02:pdu-overload:${train}:${armed.distribution[train].overloadDueAtMs}`,
          armed.distribution[train].overloadDueAtMs,
          { kind: 'pdu-overload', train },
          correlationId,
        ),
      );
    if (
      beforeTransformer.temperatureTripDueAtMs === undefined &&
      transformer.temperatureTripDueAtMs !== undefined
    )
      actions.push(
        scheduled(
          `mvp02:transformer-temp-trip:${train}:${transformer.temperatureTripDueAtMs}`,
          transformer.temperatureTripDueAtMs,
          { kind: 'transformer-temperature-trip', train },
          correlationId,
        ),
      );
    if (
      before.ups[train].overloadDueAtMs === undefined &&
      armed.ups[train].overloadDueAtMs !== undefined
    )
      actions.push(
        scheduled(
          `mvp02:ups-overload:${train}:${armed.ups[train].overloadDueAtMs}`,
          armed.ups[train].overloadDueAtMs,
          { kind: 'ups-overload', train },
          correlationId,
        ),
      );
  }
  return actions;
}

function stabilize(runtime: RuntimeState): readonly DomainAction[] {
  const original = stateOf(runtime);
  const correlationId = runtime.events.at(-1)?.correlationId ?? 'mvp02-baseline';
  let next = applyFailureState(original, runtime);
  next = { ...next, projection: projectMvp02ElectricalControlState(next, runtime) };
  next = reconcileUps(next, runtime);
  next = armTimedConditions(next, runtime.clock.currentTimeMs);
  let firstOut = next.firstOut;
  if (firstOut === undefined) {
    const firstFailure = runtime.events.find((event) => event.type === 'failure.activated');
    if (firstFailure !== undefined)
      firstOut = {
        failureId: String(firstFailure.data.failureId),
        correlationId: firstFailure.correlationId,
      };
  }
  if (firstOut !== next.firstOut) next = copyState(next, { firstOut });
  const actions: DomainAction[] = [];
  if (JSON.stringify(original) !== JSON.stringify(next)) actions.push(stateAction(next));
  const active = next;
  for (const train of trains) {
    const transfer = active.transfers[train];
    if (transfer.state === 'NORMAL' && sourceQuality(runtime, active, train) === 'UNACCEPTABLE') {
      const dueAtMs = runtime.clock.currentTimeMs + c.utilityLossValidationMs;
      const started = transition(
        active,
        train,
        'VALIDATING_UTILITY_LOSS',
        'utility quality unacceptable',
        correlationId,
      );
      actions.push(
        eventAction(controlEvent, {
          train,
          from: 'NORMAL',
          to: 'VALIDATING_UTILITY_LOSS',
          reason: 'utility quality unacceptable',
        }),
      );
      actions.push(stateAction(started));
      actions.push(
        scheduled(
          `mvp02:utility-validation:${train}:${runtime.clock.currentTimeMs}`,
          dueAtMs,
          { kind: 'utility-validation', train },
          correlationId,
        ),
      );
    }
    if (transfer.state === 'STARTING_GENERATOR' && generatorAvailable(runtime, active, train)) {
      const opening = transition(
        active,
        train,
        'OPENING_UTILITY_MAIN',
        'generator available',
        transfer.correlationId ?? correlationId,
      );
      const command = commandBreaker(
        opening,
        utilityBreaker(train),
        'OPEN',
        runtime.clock.currentTimeMs,
      );
      actions.push(
        eventAction(controlEvent, {
          train,
          from: 'STARTING_GENERATOR',
          to: 'OPENING_UTILITY_MAIN',
          reason: 'generator available',
        }),
      );
      actions.push(stateAction(command));
      actions.push(
        scheduled(
          `mvp02:breaker-motion:${utilityBreaker(train)}:${runtime.clock.currentTimeMs}`,
          runtime.clock.currentTimeMs + c.breakerMotionMs,
          { kind: 'breaker-motion', breakerId: utilityBreaker(train), position: 'OPEN' },
          transfer.correlationId ?? correlationId,
        ),
      );
    }
    if (
      transfer.state === 'OPENING_UTILITY_MAIN' &&
      active.breakers[utilityBreaker(train)]?.physical === 'OPEN'
    ) {
      const validating = transition(
        active,
        train,
        'VALIDATING_UTILITY_MAIN_OPEN',
        'utility main physically open',
        transfer.correlationId ?? correlationId,
      );
      actions.push(
        eventAction(controlEvent, {
          train,
          from: 'OPENING_UTILITY_MAIN',
          to: 'VALIDATING_UTILITY_MAIN_OPEN',
          reason: 'utility main physically open',
        }),
      );
      actions.push(stateAction(validating));
      actions.push(
        scheduled(
          `mvp02:utility-open-validation:${train}:${runtime.clock.currentTimeMs}`,
          runtime.clock.currentTimeMs + c.transferVerificationMs,
          { kind: 'utility-open-validation', train },
          transfer.correlationId ?? correlationId,
        ),
      );
    }
    if (
      transfer.state === 'CLOSING_GENERATOR_BREAKER' &&
      active.breakers[generatorBreaker(train)]?.physical === 'CLOSED'
    ) {
      const complete = transition(
        active,
        train,
        'COMPLETE',
        'generator breaker closed',
        transfer.correlationId ?? correlationId,
      );
      actions.push(
        eventAction(controlEvent, {
          train,
          from: 'CLOSING_GENERATOR_BREAKER',
          to: 'COMPLETE',
          reason: 'generator breaker closed',
        }),
      );
      actions.push(stateAction(complete));
    }
  }
  const sts = active.sts;
  if (sts.state !== 'LOCKED_OUT') {
    const current = sts.activeSource;
    const alternate: Train = current === 'A' ? 'B' : 'A';
    const currentOk = current === 'NONE' ? false : sourceIsAcceptable(active, current);
    const alternateOk = sourceIsAcceptable(active, alternate);
    const inhibit = sts.loadCurrentA > c.stsTransferInhibitA;
    if (!currentOk && alternateOk && sts.transferDueAtMs === undefined) {
      if (inhibit)
        actions.push(
          stateAction(
            copyState(active, { sts: { ...sts, state: 'INHIBITED', transferInhibited: true } }),
          ),
        );
      else {
        const dueAtMs = runtime.clock.currentTimeMs + c.stsSourceValidationMs;
        actions.push(
          stateAction(
            copyState(active, { sts: { ...sts, state: 'TRANSFERRING', transferDueAtMs: dueAtMs } }),
          ),
        );
        actions.push(
          scheduled(
            `mvp02:sts-auto-transfer:${runtime.clock.currentTimeMs}`,
            dueAtMs,
            { kind: 'sts-transfer', destination: alternate, automatic: true },
            correlationId,
          ),
        );
      }
    }
    if (
      sts.activeSource === 'B' &&
      sourceIsAcceptable(active, 'A') &&
      sts.preferredStableDueAtMs === undefined &&
      !inhibit
    ) {
      const dueAtMs = runtime.clock.currentTimeMs + c.stsRetransferStableMs;
      actions.push(
        stateAction(copyState(active, { sts: { ...sts, preferredStableDueAtMs: dueAtMs } })),
      );
      actions.push(
        scheduled(
          `mvp02:sts-retransfer:${runtime.clock.currentTimeMs}`,
          dueAtMs,
          { kind: 'sts-retransfer' },
          correlationId,
        ),
      );
    }
  }
  if (
    ['INHIBITED', 'LOCKED_OUT'].includes(sts.state) &&
    !isFailureActive(runtime, 'sts:scr:short') &&
    sts.loadCurrentA < e.stsAmpacityA &&
    !sts.inhibitResetReady &&
    sts.inhibitResetDueAtMs === undefined
  ) {
    const dueAtMs = runtime.clock.currentTimeMs + c.stsResetInhibitMs;
    actions.push(
      stateAction(copyState(active, { sts: { ...sts, inhibitResetDueAtMs: dueAtMs } })),
      scheduled(
        `mvp02:sts-reset-inhibit:${dueAtMs}`,
        dueAtMs,
        { kind: 'sts-reset-inhibit' },
        correlationId,
      ),
    );
  }
  actions.push(...timedConditionSchedules(original, active, correlationId));
  return actions;
}

function handleDue(
  state: Mvp02ElectricalControlState,
  runtime: RuntimeState,
  payload: Readonly<Record<string, JsonValue>>,
  correlationId: string,
): readonly DomainAction[] {
  const now = runtime.clock.currentTimeMs;
  const kind = value(payload, 'kind');
  const trainValue = value(payload, 'train');
  const train = trainValue === 'A' || trainValue === 'B' ? trainValue : undefined;
  if (kind === 'breaker-motion') {
    const breakerId = value(payload, 'breakerId');
    const position = value(payload, 'position') as BreakerPosition | undefined;
    if (breakerId === undefined || position === undefined) return [];
    const breaker = state.breakers[breakerId];
    if (breaker === undefined || breaker.motionDueAtMs === undefined) return [];
    const failure =
      isFailureActive(
        runtime,
        breakerFailureId(breakerId, position === 'OPEN' ? 'failed-open' : 'failed-close'),
      ) || !breaker.controlPowerAvailable;
    const nextBreaker: BreakerRuntime = failure
      ? {
          ...breaker,
          motion: position === 'OPEN' ? 'FAILED_OPEN' : 'FAILED_CLOSE',
          motionDueAtMs: undefined,
        }
      : {
          ...breaker,
          physical: position,
          controllerObserved: position,
          motion: 'IDLE',
          motionDueAtMs: undefined,
        };
    const next = copyState(state, { breakers: { ...state.breakers, [breakerId]: nextBreaker } });
    return [
      eventAction(controlEvent, {
        kind: failure ? 'breaker-motion-failed' : 'breaker-motion-complete',
        breakerId,
        position,
      }),
      stateAction(next),
    ];
  }
  if (kind === 'utility-validation' && train !== undefined) {
    if (
      state.transfers[train].state !== 'VALIDATING_UTILITY_LOSS' ||
      sourceQuality(runtime, state, train) !== 'UNACCEPTABLE'
    )
      return [];
    const generator = state.generators[train];
    const requested = {
      ...generator,
      state: 'START_REQUESTED' as const,
      startAttempts: generator.startAttempts + 1,
      phaseDueAtMs: now + c.generatorStartRequestMs,
    };
    const next = transition(
      copyState(state, { generators: { ...state.generators, [train]: requested } }),
      train,
      'STARTING_GENERATOR',
      'utility loss validated',
      correlationId,
    );
    return [
      eventAction(controlEvent, {
        train,
        from: 'VALIDATING_UTILITY_LOSS',
        to: 'STARTING_GENERATOR',
        reason: 'utility loss validated',
      }),
      stateAction(next),
      scheduled(
        `mvp02:generator-phase:${train}:${now}`,
        requested.phaseDueAtMs!,
        { kind: 'generator-phase', train },
        correlationId,
      ),
    ];
  }
  if (kind === 'generator-phase' && train !== undefined) {
    const generator = state.generators[train];
    let nextGenerator = generator;
    let dueAtMs: number | undefined;
    if (generator.state === 'START_REQUESTED') {
      nextGenerator = { ...generator, state: 'CRANKING' };
      dueAtMs = now + c.generatorCrankMs;
    } else if (generator.state === 'CRANKING') {
      const failed =
        startsWithFailure(runtime, `generator:GEN-${train}:failed-start`) ||
        isFailureActive(runtime, `generator:GEN-${train}:starting-battery-unavailable`) ||
        isFailureActive(runtime, `generator:GEN-${train}:fuel-unavailable`);
      nextGenerator = failed
        ? {
            ...generator,
            state:
              generator.startAttempts >= c.generatorMaxAttempts ? 'LOCKED_OUT' : 'FAILED_TO_START',
            protectionLatched: generator.startAttempts >= c.generatorMaxAttempts,
          }
        : { ...generator, state: 'STABILIZING' };
      dueAtMs = failed ? undefined : now + c.generatorStabilizationMs;
    } else if (generator.state === 'STABILIZING') {
      const qualityGood = generatorQualityGood(runtime, state, train);
      nextGenerator = {
        ...generator,
        state: qualityGood ? 'AVAILABLE' : 'LOCKED_OUT',
        protectionLatched: !qualityGood,
      };
    }
    if (nextGenerator === generator) return [];
    nextGenerator = { ...nextGenerator, phaseDueAtMs: dueAtMs };
    const next = copyState(state, { generators: { ...state.generators, [train]: nextGenerator } });
    const actions: DomainAction[] = [
      eventAction(controlEvent, { kind: 'generator-transition', train, to: nextGenerator.state }),
      stateAction(next),
    ];
    if (dueAtMs !== undefined)
      actions.push(
        scheduled(
          `mvp02:generator-phase:${train}:${now}`,
          dueAtMs,
          { kind: 'generator-phase', train },
          correlationId,
        ),
      );
    return actions;
  }
  if (kind === 'utility-open-validation' && train !== undefined) {
    const transfer = state.transfers[train];
    const utility = state.breakers[utilityBreaker(train)]!;
    if (transfer.state !== 'VALIDATING_UTILITY_MAIN_OPEN') return [];
    if (utility.physical !== 'OPEN' || utility.controllerObserved !== 'OPEN') {
      const failed = transition(
        state,
        train,
        'FAILED',
        'utility-main physical/controller-open validation failed',
        correlationId,
      );
      return [
        eventAction(controlEvent, {
          train,
          from: transfer.state,
          to: 'FAILED',
          reason: 'utility main validation failed',
        }),
        stateAction(failed),
      ];
    }
    const closing = transition(
      state,
      train,
      'CLOSING_GENERATOR_BREAKER',
      'utility main open validated',
      correlationId,
    );
    const commanded = commandBreaker(closing, generatorBreaker(train), 'CLOSED', now);
    return [
      eventAction(controlEvent, {
        train,
        from: transfer.state,
        to: 'CLOSING_GENERATOR_BREAKER',
        reason: 'utility main open validated',
      }),
      stateAction(commanded),
      scheduled(
        `mvp02:breaker-motion:${generatorBreaker(train)}:${now}`,
        now + c.breakerMotionMs,
        { kind: 'breaker-motion', breakerId: generatorBreaker(train), position: 'CLOSED' },
        correlationId,
      ),
    ];
  }
  if (kind === 'ups-bypass' && train !== undefined) {
    const ups = state.ups[train];
    const bypassBreakers = { ...state.breakers };
    for (const breakerId of [`BIB-${train}`, `SSIB-${train}`]) {
      const breaker = bypassBreakers[breakerId]!;
      bypassBreakers[breakerId] = { ...breaker, ...fourPosition('CLOSED'), motion: 'IDLE' };
    }
    const next = copyState(state, {
      breakers: bypassBreakers,
      ups: {
        ...state.ups,
        [train]: {
          ...ups,
          mode: 'REQUESTED_STATIC_BYPASS',
          bypassSelected: true,
          outputAvailable: true,
        },
      },
    });
    return [
      eventAction(controlEvent, { kind: 'ups-requested-static-bypass', train }),
      stateAction(next),
    ];
  }
  if (kind === 'sts-transfer') {
    const destination = value(payload, 'destination');
    if ((destination !== 'A' && destination !== 'B') || !sourceIsAcceptable(state, destination))
      return [];
    const destinationTrain: Train = destination;
    const failed =
      isFailureActive(runtime, 'sts:failed-transfer') ||
      isFailureActive(runtime, `sts:scr-${destinationTrain}:open`);
    const next = copyState(state, {
      sts: failed
        ? { ...state.sts, state: 'FAILED', activeSource: 'NONE', transferDueAtMs: undefined }
        : {
            ...state.sts,
            state: destinationTrain === 'A' ? 'ON_A' : 'ON_B',
            activeSource: destinationTrain,
            transferDueAtMs: undefined,
            transferInhibited: false,
          },
    });
    return [
      eventAction(controlEvent, {
        kind: failed ? 'sts-transfer-failed' : 'sts-transfer-complete',
        destination: destinationTrain,
      }),
      stateAction(next),
    ];
  }
  if (kind === 'sts-retransfer') {
    if (!sourceIsAcceptable(state, 'A') || state.sts.activeSource !== 'B') return [];
    const next = copyState(state, {
      sts: { ...state.sts, state: 'ON_A', activeSource: 'A', preferredStableDueAtMs: undefined },
    });
    return [
      eventAction(controlEvent, { kind: 'sts-retransfer-complete', destination: 'A' }),
      stateAction(next),
    ];
  }
  if (kind === 'sts-reset-inhibit') {
    if (
      !['INHIBITED', 'LOCKED_OUT'].includes(state.sts.state) ||
      state.sts.loadCurrentA >= e.stsAmpacityA
    )
      return [];
    const next = copyState(state, {
      sts: { ...state.sts, inhibitResetDueAtMs: undefined, inhibitResetReady: true },
    });
    return [eventAction(controlEvent, { kind: 'sts-reset-inhibit-cleared' }), stateAction(next)];
  }
  if (kind === 'breaker-disagreement') {
    const breakerId = value(payload, 'breakerId');
    if (breakerId === undefined) return [];
    const breaker = state.breakers[breakerId];
    if (
      breaker === undefined ||
      breaker.motion !== 'IDLE' ||
      breaker.physical === breaker.indicated
    )
      return [];
    const next = copyState(state, {
      breakers: {
        ...state.breakers,
        [breakerId]: { ...breaker, disagreementConfirmed: true, disagreementDueAtMs: undefined },
      },
    });
    return [
      eventAction(controlEvent, { kind: 'breaker-disagreement-confirmed', breakerId }),
      stateAction(next),
    ];
  }
  if (kind === 'analog-disagreement') {
    const measurementId = value(payload, 'measurementId');
    if (measurementId === undefined) return [];
    const measurement = state.measurements[measurementId];
    if (
      measurement === undefined ||
      Math.abs(measurement.truth - measurement.observed) <= measurement.tolerance * 2
    )
      return [];
    const next = copyState(state, {
      measurements: {
        ...state.measurements,
        [measurementId]: {
          ...measurement,
          disagreementConfirmed: true,
          disagreementDueAtMs: undefined,
        },
      },
    });
    return [
      eventAction(controlEvent, { kind: 'analog-disagreement-confirmed', measurementId }),
      stateAction(next),
    ];
  }
  if (kind === 'pdu-overload' && train !== undefined) {
    const distribution = state.distribution[train];
    if (!pduOverload(state, train) || distribution.tripped) return [];
    const next = copyState(state, {
      distribution: {
        ...state.distribution,
        [train]: { ...distribution, tripped: true, overloadDueAtMs: undefined },
      },
    });
    return [
      eventAction(controlEvent, { kind: 'pdu-overload-trip', train, pduId: `PDU-${train}` }),
      stateAction(next),
    ];
  }
  if (kind === 'transformer-overload' && train !== undefined) {
    if (totalTrainDemandKw(state, train) <= e.transformerUsableCapacityKw) return [];
    const transformer = state.transformers[train];
    const next = copyState(state, {
      transformers: {
        ...state.transformers,
        [train]: { ...transformer, tripped: true, lockedOut: true, overloadDueAtMs: undefined },
      },
    });
    return [
      eventAction(controlEvent, { kind: 'transformer-overload-trip', train }),
      stateAction(next),
    ];
  }
  if (kind === 'transformer-temperature-trip' && train !== undefined) {
    if (state.transformers[train].temperatureC < c.transformerTripTemperatureC) return [];
    const transformer = state.transformers[train];
    const next = copyState(state, {
      transformers: {
        ...state.transformers,
        [train]: {
          ...transformer,
          tripped: true,
          lockedOut: true,
          temperatureTripDueAtMs: undefined,
        },
      },
    });
    return [
      eventAction(controlEvent, { kind: 'transformer-temperature-trip', train }),
      stateAction(next),
    ];
  }
  if (kind === 'ups-overload' && train !== undefined) {
    const ups = state.ups[train];
    const validBypass = bypassIsAcceptable(state, train);
    const next = copyState(state, {
      ups: {
        ...state.ups,
        [train]: {
          ...ups,
          mode: validBypass ? 'FORCED_STATIC_BYPASS' : 'OUTPUT_UNAVAILABLE',
          outputAvailable: validBypass,
          overloadDueAtMs: undefined,
        },
      },
    });
    return [
      eventAction(controlEvent, {
        kind: 'ups-overload-protection',
        train,
        mode: next.ups[train].mode,
      }),
      stateAction(next),
    ];
  }
  return [];
}

function handleCommand(command: DomainCommand, runtime: RuntimeState): readonly DomainAction[] {
  const state = stateOf(runtime);
  const payload = record(command.payload);
  const now = runtime.clock.currentTimeMs;
  const correlationId = command.correlationId ?? command.id;
  if (command.action === 'due') return handleDue(state, runtime, payload, correlationId);
  if (command.action === 'breaker') {
    const breakerId = value(payload, 'breakerId')!;
    const action = value(payload, 'action')!;
    const breaker = state.breakers[breakerId]!;
    if (action === 'TRIP') {
      const next = copyState(state, {
        breakers: {
          ...state.breakers,
          [breakerId]: {
            ...breaker,
            ...fourPosition('OPEN'),
            tripLatched: true,
            lockout: true,
            motion: 'IDLE',
          },
        },
      });
      return [eventAction(controlEvent, { kind: 'breaker-tripped', breakerId }), stateAction(next)];
    }
    if (action === 'RESET') {
      const next = copyState(state, {
        breakers: {
          ...state.breakers,
          [breakerId]: { ...breaker, tripLatched: false, lockout: false, motion: 'IDLE' },
        },
      });
      return [eventAction(controlEvent, { kind: 'breaker-reset', breakerId }), stateAction(next)];
    }
    const position: BreakerPosition = action === 'OPEN' ? 'OPEN' : 'CLOSED';
    const next = commandBreaker(state, breakerId, position, now);
    return [
      eventAction(controlEvent, { kind: 'breaker-commanded', breakerId, position }),
      stateAction(next),
      scheduled(
        `mvp02:breaker-motion:${breakerId}:${now}`,
        now + c.breakerMotionMs,
        { kind: 'breaker-motion', breakerId, position },
        correlationId,
      ),
    ];
  }
  if (command.action === 'generator') {
    const generatorId = value(payload, 'generatorId')!;
    const train: Train = generatorId.endsWith('A') ? 'A' : 'B';
    const generator = state.generators[train];
    if (value(payload, 'action') === 'RESET') {
      const next = copyState(state, {
        generators: {
          ...state.generators,
          [train]: { ...generator, state: 'STOPPED', startAttempts: 0, protectionLatched: false },
        },
      });
      return [eventAction(controlEvent, { kind: 'generator-reset', train }), stateAction(next)];
    }
    const requested = {
      ...generator,
      state: 'START_REQUESTED' as const,
      startAttempts: generator.startAttempts + 1,
      phaseDueAtMs: now + c.generatorStartRequestMs,
    };
    const next = copyState(state, { generators: { ...state.generators, [train]: requested } });
    return [
      eventAction(controlEvent, { kind: 'generator-start-requested', train }),
      stateAction(next),
      scheduled(
        `mvp02:generator-phase:${train}:${now}`,
        requested.phaseDueAtMs!,
        { kind: 'generator-phase', train },
        correlationId,
      ),
    ];
  }
  if (command.action === 'ups') {
    const upsId = value(payload, 'upsId')!;
    const train: Train = upsId.endsWith('A') ? 'A' : 'B';
    const action = value(payload, 'action')!;
    const ups = state.ups[train];
    if (action === 'REQUEST_STATIC_BYPASS')
      return [
        scheduled(
          `mvp02:ups-bypass:${train}:${now}`,
          now + c.stsSourceValidationMs,
          { kind: 'ups-bypass', train },
          correlationId,
        ),
      ];
    if (action === 'CLOSE_MAINTENANCE_BYPASS') {
      const next = commandBreaker(state, `MBB-${train}`, 'CLOSED', now);
      return [
        stateAction(next),
        scheduled(
          `mvp02:breaker-motion:MBB-${train}:${now}`,
          now + c.breakerMotionMs,
          { kind: 'breaker-motion', breakerId: `MBB-${train}`, position: 'CLOSED' },
          correlationId,
        ),
      ];
    }
    if (action === 'OPEN_OUTPUT_ISOLATION') {
      const next = commandBreaker(state, `UOB-${train}`, 'OPEN', now);
      return [
        stateAction(next),
        scheduled(
          `mvp02:breaker-motion:UOB-${train}:${now}`,
          now + c.breakerMotionMs,
          { kind: 'breaker-motion', breakerId: `UOB-${train}`, position: 'OPEN' },
          correlationId,
        ),
      ];
    }
    if (action === 'OPEN_INPUT_ISOLATION') {
      const moved = commandBreaker(state, `UIB-${train}`, 'OPEN', now);
      const next = copyState(moved, {
        ups: {
          ...moved.ups,
          [train]: { ...ups, mode: 'MAINTENANCE_BYPASS', outputAvailable: true },
        },
      });
      return [
        stateAction(next),
        scheduled(
          `mvp02:breaker-motion:UIB-${train}:${now}`,
          now + c.breakerMotionMs,
          { kind: 'breaker-motion', breakerId: `UIB-${train}`, position: 'OPEN' },
          correlationId,
        ),
      ];
    }
    const next = copyState(state, {
      ups: {
        ...state.ups,
        [train]: {
          ...ups,
          mode: 'DOUBLE_CONVERSION',
          bypassSelected: false,
          outputAvailable: true,
        },
      },
    });
    return [
      eventAction(controlEvent, { kind: 'ups-double-conversion-restored', train }),
      stateAction(next),
    ];
  }
  if (command.action === 'sts') {
    const action = value(payload, 'action')!;
    if (action === 'SET_LOAD_CURRENT') {
      const loadCurrentA = numberValue(payload, 'loadCurrentA') ?? state.sts.loadCurrentA;
      return [
        eventAction(controlEvent, { kind: 'sts-load-current-set', loadCurrentA }),
        stateAction(
          copyState(state, {
            sts: {
              ...state.sts,
              loadCurrentA,
              inhibitResetDueAtMs: undefined,
              inhibitResetReady: false,
            },
          }),
        ),
      ];
    }
    if (action === 'RESET') {
      const next = copyState(state, {
        sts: {
          ...state.sts,
          state: state.sts.activeSource === 'A' ? 'ON_A' : 'ON_B',
          transferInhibited: false,
          inhibitResetDueAtMs: undefined,
          inhibitResetReady: false,
        },
      });
      return [eventAction(controlEvent, { kind: 'sts-reset' }), stateAction(next)];
    }
    const destination: Train = action === 'TRANSFER_TO_A' ? 'A' : 'B';
    const transferring = copyState(state, {
      sts: { ...state.sts, state: 'TRANSFERRING', transferDueAtMs: now + c.stsSyncValidationMs },
    });
    return [
      eventAction(controlEvent, { kind: 'sts-transfer-started', destination }),
      stateAction(transferring),
      scheduled(
        `mvp02:sts-manual-transfer:${now}`,
        now + c.stsSyncValidationMs,
        { kind: 'sts-transfer', destination, automatic: false },
        correlationId,
      ),
    ];
  }
  if (command.action === 'transformer') {
    const transformerId = value(payload, 'transformerId')!;
    const train: Train = transformerId.endsWith('A') ? 'A' : 'B';
    const transformer = state.transformers[train];
    if (value(payload, 'action') === 'RESET') {
      const next = copyState(state, {
        transformers: {
          ...state.transformers,
          [train]: { ...transformer, lockedOut: false, tripped: false },
        },
      });
      return [eventAction(controlEvent, { kind: 'transformer-reset', train }), stateAction(next)];
    }
    const temperatureC = numberValue(payload, 'temperatureC') ?? transformer.temperatureC;
    const next = copyState(state, {
      transformers: { ...state.transformers, [train]: { ...transformer, temperatureC } },
    });
    return [
      eventAction(controlEvent, { kind: 'transformer-temperature-set', train, temperatureC }),
      stateAction(next),
    ];
  }
  if (command.action === 'distribution') {
    const pduId = value(payload, 'pduId')!;
    const train: Train = pduId.endsWith('A') ? 'A' : 'B';
    const next = copyState(state, {
      distribution: {
        ...state.distribution,
        [train]: {
          ...state.distribution[train],
          tripped: false,
          overloadDueAtMs: undefined,
        },
      },
    });
    return [
      eventAction(controlEvent, { kind: 'pdu-protection-reset', train, pduId }),
      stateAction(next),
    ];
  }
  if (command.action === 'load') {
    const train = value(payload, 'train') as Train;
    const demandKw = numberValue(payload, 'demandKw')!;
    return [
      stateAction(
        copyState(state, { trainDemandKw: { ...state.trainDemandKw, [train]: demandKw } }),
      ),
    ];
  }
  if (command.action === 'measurement') {
    const measurementId = value(payload, 'measurementId')!;
    const observed = numberValue(payload, 'observed')!;
    const quality = value(payload, 'quality') as InstrumentQuality;
    const measurement = state.measurements[measurementId]!;
    return [
      stateAction(
        copyState(state, {
          measurements: {
            ...state.measurements,
            [measurementId]: {
              ...measurement,
              observed,
              quality,
              disagreementConfirmed: false,
              disagreementDueAtMs: undefined,
            },
          },
        }),
      ),
    ];
  }
  return [];
}

function onClockAdvanced(
  runtime: RuntimeState,
  fromMs: number,
  toMs: number,
): readonly DomainAction[] {
  if (toMs <= fromMs) return [];
  const state = stateOf(runtime);
  let next = state;
  const ups = { ...state.ups };
  for (const train of trains) {
    const unit = ups[train];
    if (unit.mode !== 'ON_BATTERY') continue;
    const rate =
      (100 * state.trainDemandKw[train]) / (e.upsCapacityKw * c.upsBatteryRuntimeAtFullLoadMs);
    const batteryPercent = Math.max(
      0,
      Number((unit.batteryPercent - (toMs - fromMs) * rate).toFixed(6)),
    );
    ups[train] = {
      ...unit,
      batteryPercent,
      batteryCondition:
        batteryPercent <= 0
          ? 'DEPLETED'
          : batteryPercent <= c.upsBatteryLowPercent
            ? 'LOW'
            : unit.batteryCondition,
    };
  }
  if (JSON.stringify(ups) !== JSON.stringify(state.ups)) next = copyState(state, { ups });
  return next === state ? [] : [stateAction(next)];
}

function alarmConditions(runtime: RuntimeState): Readonly<Record<string, boolean>> {
  const state = stateOf(runtime);
  const breakerDisagreement = Object.values(state.breakers).some(
    (breaker) => breaker.disagreementConfirmed,
  );
  const breakerMotionFailure = Object.values(state.breakers).some(
    (breaker) => breaker.motion === 'FAILED_OPEN' || breaker.motion === 'FAILED_CLOSE',
  );
  const analogDisagreement = Object.values(state.measurements).some(
    (measurement) => measurement.disagreementConfirmed,
  );
  const transformerLockout = trains.some((train) => state.transformers[train].lockedOut);
  return {
    'mvp02-utility-a-unavailable': sourceQuality(runtime, state, 'A') === 'UNACCEPTABLE',
    'mvp02-utility-b-unavailable': sourceQuality(runtime, state, 'B') === 'UNACCEPTABLE',
    'mvp02-breaker-position-disagreement': breakerDisagreement,
    'mvp02-breaker-motion-failure': breakerMotionFailure,
    'mvp02-instrument-disagreement': analogDisagreement,
    'mvp02-transformer-lockout': transformerLockout,
    'mvp02-pdu-a-phase-loss': state.distribution.A.phaseLost,
    'mvp02-pdu-b-phase-loss': state.distribution.B.phaseLost,
    'mvp02-pdu-a-overload': state.distribution.A.tripped,
    'mvp02-pdu-b-overload': state.distribution.B.tripped,
    'mvp02-generator-a-lockout': state.generators.A.state === 'LOCKED_OUT',
    'mvp02-generator-b-lockout': state.generators.B.state === 'LOCKED_OUT',
    'mvp02-ups-a-on-battery': state.ups.A.mode === 'ON_BATTERY',
    'mvp02-ups-b-on-battery': state.ups.B.mode === 'ON_BATTERY',
    'mvp02-ups-a-battery-low': state.ups.A.batteryCondition === 'LOW',
    'mvp02-ups-b-battery-low': state.ups.B.batteryCondition === 'LOW',
    'mvp02-ups-a-battery-depleted': state.ups.A.batteryCondition === 'DEPLETED',
    'mvp02-ups-b-battery-depleted': state.ups.B.batteryCondition === 'DEPLETED',
    'mvp02-ups-a-output-unavailable': state.ups.A.mode === 'OUTPUT_UNAVAILABLE',
    'mvp02-ups-b-output-unavailable': state.ups.B.mode === 'OUTPUT_UNAVAILABLE',
    'mvp02-sts-transfer-inhibited': state.sts.transferInhibited,
    'mvp02-sts-failed': ['FAILED', 'LOCKED_OUT'].includes(state.sts.state),
  };
}

export const mvp02ElectricalAlarmIds = [
  'mvp02-utility-a-unavailable',
  'mvp02-utility-b-unavailable',
  'mvp02-breaker-position-disagreement',
  'mvp02-breaker-motion-failure',
  'mvp02-instrument-disagreement',
  'mvp02-transformer-lockout',
  'mvp02-pdu-a-phase-loss',
  'mvp02-pdu-b-phase-loss',
  'mvp02-pdu-a-overload',
  'mvp02-pdu-b-overload',
  'mvp02-generator-a-lockout',
  'mvp02-generator-b-lockout',
  'mvp02-ups-a-on-battery',
  'mvp02-ups-b-on-battery',
  'mvp02-ups-a-battery-low',
  'mvp02-ups-b-battery-low',
  'mvp02-ups-a-battery-depleted',
  'mvp02-ups-b-battery-depleted',
  'mvp02-ups-a-output-unavailable',
  'mvp02-ups-b-output-unavailable',
  'mvp02-sts-transfer-inhibited',
  'mvp02-sts-failed',
] as const;

export const mvp02ElectricalDomainAdapter: DomainAdapter = {
  id: domainId,
  initialState: initialDomainState() as unknown as JsonValue,
  isCommand: (command): command is DomainCommand =>
    command.type === 'domain.command' && command.domainId === domainId,
  validateCommand: validation,
  handleCommand,
  reduceEvent: (runtime, event) => {
    if (event.type === controlEvent) return runtime;
    if (event.type !== stateEvent) return undefined;
    const state = event.data.state as Mvp02ElectricalControlState | undefined;
    if (state === undefined) throw new Error('MVP 0.2B state event requires domain state.');
    return { ...runtime, domain: state as unknown as JsonValue };
  },
  onClockAdvanced,
  stabilize,
  stabilizationSignature: (runtime) => checksumValue(stateOf(runtime) as unknown as JsonValue),
  alarmConditions,
};

const definitions: SimulationDefinitions = {
  id: 'embra-mvp-0.2-electrical-controls',
  equipment: [],
  failures: mvp02FailureIds.map((id) => ({ id, clearable: true })),
  alarms: mvp02ElectricalAlarmIds.map((id) => ({
    id,
    severity:
      id.includes('output-unavailable') || id.includes('lockout') || id.includes('utility')
        ? 'alarm'
        : 'warning',
  })),
  maxStabilizationIterations: 32,
};

export function mapMvp02ElectricalCommand(command: Mvp02ElectricalCommand): SimulationCommand {
  if (command.type === 'mvp02.failure.set')
    return command.active
      ? {
          id: command.id,
          correlationId: command.correlationId,
          type: 'failure.activate',
          failureId: command.failureId,
        }
      : {
          id: command.id,
          correlationId: command.correlationId,
          type: 'failure.clear',
          failureId: command.failureId,
        };
  if (command.type === 'mvp02.breaker.command')
    return domainCommand(
      command.id,
      'breaker',
      { breakerId: command.breakerId, action: command.action },
      command.correlationId,
    );
  if (command.type === 'mvp02.generator.command')
    return domainCommand(
      command.id,
      'generator',
      { generatorId: command.generatorId, action: command.action },
      command.correlationId,
    );
  if (command.type === 'mvp02.ups.command')
    return domainCommand(
      command.id,
      'ups',
      { upsId: command.upsId, action: command.action },
      command.correlationId,
    );
  if (command.type === 'mvp02.sts.command')
    return domainCommand(
      command.id,
      'sts',
      {
        action: command.action,
        ...(command.loadCurrentA === undefined ? {} : { loadCurrentA: command.loadCurrentA }),
      },
      command.correlationId,
    );
  if (command.type === 'mvp02.transformer.command')
    return domainCommand(
      command.id,
      'transformer',
      {
        transformerId: command.transformerId,
        action: command.action,
        ...(command.temperatureC === undefined ? {} : { temperatureC: command.temperatureC }),
      },
      command.correlationId,
    );
  if (command.type === 'mvp02.distribution.command')
    return domainCommand(
      command.id,
      'distribution',
      { pduId: command.pduId, action: command.action },
      command.correlationId,
    );
  if (command.type === 'mvp02.load.set')
    return domainCommand(
      command.id,
      'load',
      { train: command.train, demandKw: command.demandKw },
      command.correlationId,
    );
  if (command.type === 'mvp02.measurement.set')
    return domainCommand(
      command.id,
      'measurement',
      {
        measurementId: command.measurementId,
        observed: command.observed,
        quality: command.quality,
      },
      command.correlationId,
    );
  return command;
}

function project(runtime: RuntimeState): ReturnType<Mvp02ElectricalKernel['getState']> {
  const state = stateOf(runtime);
  return {
    ...state,
    clock: runtime.clock,
    alarms: runtime.alarms,
    failures: runtime.failures,
    events: runtime.events,
  };
}

/**
 * Headless MVP 0.2B facade. It delegates clock, event sequencing, failure and
 * alarm engines, scheduling, reset, snapshots, replay, checksum, and bounded
 * stabilization to the shared Phase 2 kernel; it owns only electrical domain
 * reducers, control decisions, and projections for the frozen 0.2 topology.
 */
export function createMvp02ElectricalKernel(): Mvp02ElectricalKernel {
  const sharedKernel = createSimulationKernel(definitions, {
    domainAdapter: mvp02ElectricalDomainAdapter,
  });
  return {
    sharedKernel,
    getState: () => project(sharedKernel.getState()),
    dispatch: (command) => sharedKernel.dispatch(mapMvp02ElectricalCommand(command)),
    createSnapshot: () => sharedKernel.createSnapshot(),
    restoreSnapshot: (snapshot, commandId, correlationId) =>
      sharedKernel.restoreSnapshot(snapshot, commandId, correlationId),
    reset: (commandId, correlationId) => sharedKernel.reset(commandId, correlationId),
    replay: (commands) => sharedKernel.replay(commands),
    checksum: () => sharedKernel.checksum(),
  };
}

export { mvp02FailureIds };
