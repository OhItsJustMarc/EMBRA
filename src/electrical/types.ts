import type {
  CommandResult,
  DomainEvent,
  SimulationCommand,
  SimulationKernel,
  SimulationSnapshot,
} from '@/simulation';
import type {
  MechanicalCommand,
  MechanicalDomainState,
  MechanicalFailureId,
} from '@/mechanical/types';
import type { ScenarioCommand, ScenarioRuntimeState } from '@/scenario/types';

/** React-free electrical contracts projected from the shared Phase 2 runtime. */
export type ElectricalEquipmentId =
  | 'UTILITY-A'
  | 'MAIN-A'
  | 'TRANSFORMER-A'
  | 'CRITICAL-BUS-A'
  | 'GENERATOR-A'
  | 'GEN-BREAKER-A'
  | 'UPS-A'
  | 'CRITICAL-LOAD'
  | 'MECHANICAL-DISTRIBUTION';

export type BreakerId = 'MAIN-A' | 'GEN-BREAKER-A';
export type BreakerPosition = 'open' | 'closed';
export type GeneratorState =
  | 'STOPPED'
  | 'START_REQUESTED'
  | 'CRANKING'
  | 'STABILIZING'
  | 'AVAILABLE'
  | 'LOADED'
  | 'COOLING_DOWN'
  | 'FAILED_TO_START'
  | 'LOCKED_OUT';
export type UpsState =
  | 'OFF'
  | 'STARTING'
  | 'ONLINE'
  | 'ON_BATTERY'
  | 'STATIC_BYPASS'
  | 'MAINTENANCE_BYPASS'
  | 'OVERLOAD'
  | 'BATTERY_LOW'
  | 'BATTERY_DEPLETED'
  | 'FAILED';
export type TransferState =
  | 'NORMAL'
  | 'VALIDATING_UTILITY_LOSS'
  | 'STARTING_GENERATOR'
  | 'OPENING_MAIN'
  | 'VALIDATING_MAIN_OPEN'
  | 'CLOSING_GENERATOR'
  | 'COMPLETE'
  | 'TIMEOUT';
export type ElectricalAlarmSeverity = 'CRITICAL' | 'WARNING' | 'ADVISORY' | 'INFO';

export interface FourStateEquipment {
  readonly commandedState: string;
  readonly physicalState: string;
  readonly indicatedState: string;
  readonly controllerObservedState: string;
}

export interface BreakerRuntime extends FourStateEquipment {
  readonly id: BreakerId;
  readonly controlPowerAvailable: boolean;
  readonly mechanismReady: boolean;
  readonly tripLatched: boolean;
  readonly lockout: boolean;
  readonly pendingPosition?: { readonly position: BreakerPosition; readonly dueAtMs: number };
}

export interface GeneratorRuntime extends FourStateEquipment {
  readonly state: GeneratorState;
  readonly startAttempts: number;
  readonly phaseDueAtMs?: number;
}

export interface UpsRuntime extends FourStateEquipment {
  readonly state: UpsState;
  readonly batteryPercent: number;
  readonly outputAvailable: boolean;
  readonly phaseDueAtMs?: number;
}

export interface TransferRuntime {
  readonly state: TransferState;
  readonly activeTimer?: string;
  readonly dueAtMs?: number;
  readonly timeoutDueAtMs?: number;
  readonly correlationId?: string;
  readonly lastTransition?: {
    readonly from: TransferState;
    readonly to: TransferState;
    readonly atMs: number;
    readonly reason: string;
  };
  readonly timeoutCondition?: string;
}

export interface ElectricalDerivedState {
  readonly utilityAvailable: boolean;
  readonly utilityConducting: boolean;
  readonly generatorAvailable: boolean;
  readonly generatorConducting: boolean;
  readonly prohibitedParallel: boolean;
  readonly criticalBusEnergized: boolean;
  readonly activeSource: 'Utility A' | 'Generator A' | 'None';
  readonly connectedLoadKw: number;
  readonly availableCapacityKw: number;
  readonly loadingPercent: number;
  readonly sourceOverload: boolean;
  readonly upsInputAvailable: boolean;
  readonly criticalLoadEnergized: boolean;
  readonly mechanicalDistributionEnergized: boolean;
}

export type ElectricalFailureId =
  | 'utility-unavailable'
  | 'generator-failed-to-start'
  | 'main-breaker-failed-to-open'
  | 'main-breaker-failed-to-close'
  | 'generator-breaker-failed-to-open'
  | 'generator-breaker-failed-to-close'
  | 'breaker-control-power-loss'
  | 'main-breaker-false-open'
  | 'main-breaker-false-closed'
  | 'generator-breaker-false-open'
  | 'generator-breaker-false-closed'
  | 'breaker-trip-lockout'
  | 'ups-battery-low'
  | 'ups-battery-depleted'
  | 'ups-overload'
  | 'ups-failed'
  | 'electrical-source-overload'
  | 'transfer-automation-timeout';

export interface ElectricalFailureRuntime {
  readonly id: ElectricalFailureId;
  readonly active: boolean;
  readonly activatedAtMs?: number;
}

export interface ElectricalAlarmRuntime {
  readonly id: string;
  readonly severity: ElectricalAlarmSeverity;
  readonly title: string;
  readonly active: boolean;
  readonly acknowledged: boolean;
  readonly lastChangedAtMs?: number;
}

export interface ElectricalDomainState {
  readonly utility: FourStateEquipment;
  readonly transformer: FourStateEquipment;
  readonly breakers: Readonly<Record<BreakerId, BreakerRuntime>>;
  readonly generator: GeneratorRuntime;
  readonly ups: UpsRuntime;
  readonly bus: FourStateEquipment;
  readonly criticalLoad: FourStateEquipment;
  readonly mechanicalDistribution: FourStateEquipment;
  readonly transfer: TransferRuntime;
  readonly parallelCloseAttempted: boolean;
  readonly derived: ElectricalDerivedState;
  /** Phase 4 fixed chilled-water domain hosted by this same shared-runtime adapter. */
  readonly mechanical: MechanicalDomainState;
  /** Phase 5 observer/controller state hosted by the same shared-runtime adapter. */
  readonly scenario: ScenarioRuntimeState;
}

export interface ElectricalRuntimeState extends ElectricalDomainState {
  readonly definitionId: 'mvp-0.1-electrical-a';
  readonly clock: {
    readonly status: 'paused' | 'running';
    readonly currentTimeMs: number;
    readonly speed: number;
  };
  readonly failures: Readonly<
    Record<ElectricalFailureId | MechanicalFailureId, ElectricalFailureRuntime>
  >;
  readonly alarms: Readonly<Record<string, ElectricalAlarmRuntime>>;
  readonly events: readonly DomainEvent[];
  readonly commandLog: readonly SimulationCommand[];
  readonly nextEventSequence: number;
  readonly stabilization: {
    readonly status: string;
    readonly iterations: number;
    readonly detail?: string;
  };
}

export interface ElectricalCommandBase {
  readonly id: string;
  readonly correlationId?: string;
}
export type ElectricalClockCommand =
  | (ElectricalCommandBase & { readonly type: 'clock.start' })
  | (ElectricalCommandBase & { readonly type: 'clock.pause' })
  | (ElectricalCommandBase & { readonly type: 'clock.step'; readonly durationMs: number })
  | (ElectricalCommandBase & { readonly type: 'clock.advance'; readonly durationMs: number })
  | (ElectricalCommandBase & { readonly type: 'clock.set-speed'; readonly speed: number });
export type ElectricalBreakerCommand = ElectricalCommandBase & {
  readonly type: 'breaker.command';
  readonly breakerId: BreakerId;
  readonly action: 'open' | 'close' | 'trip' | 'reset';
};
export type ElectricalGeneratorCommand = ElectricalCommandBase & {
  readonly type: 'generator.command';
  readonly action: 'start' | 'stop' | 'reset';
};
export type ElectricalUpsCommand = ElectricalCommandBase & {
  readonly type: 'ups.command';
  readonly action:
    'start' | 'stop' | 'static-bypass' | 'maintenance-bypass' | 'return-online' | 'reset';
};
export type ElectricalFailureCommand = ElectricalCommandBase & {
  readonly type: 'failure.set';
  readonly failureId: ElectricalFailureId;
  readonly active: boolean;
};
export type ElectricalAlarmAcknowledgeCommand = ElectricalCommandBase & {
  readonly type: 'alarm.acknowledge';
  readonly alarmId: string;
};
export type ElectricalResetCommand = ElectricalCommandBase & { readonly type: 'simulation.reset' };
export type ElectricalCommand =
  | ElectricalClockCommand
  | ElectricalBreakerCommand
  | ElectricalGeneratorCommand
  | ElectricalUpsCommand
  | ElectricalFailureCommand
  | ElectricalAlarmAcknowledgeCommand
  | ElectricalResetCommand
  | MechanicalCommand
  | ScenarioCommand;

export type ElectricalEvent = DomainEvent;
export type ElectricalCommandResult = CommandResult;
export type ElectricalSnapshot = SimulationSnapshot;
export interface ElectricalReplayResult {
  readonly state: ElectricalRuntimeState;
  readonly events: readonly DomainEvent[];
  readonly checksum: string;
}

export interface ElectricalKernel {
  /** The single authoritative Phase 2 runtime used by this electrical facade. */
  readonly sharedKernel: SimulationKernel;
  getState(): ElectricalRuntimeState;
  dispatch(command: ElectricalCommand): ElectricalCommandResult;
  createSnapshot(): ElectricalSnapshot;
  restoreSnapshot(snapshot: ElectricalSnapshot, commandId: string): ElectricalCommandResult;
  reset(commandId: string): ElectricalCommandResult;
  replay(commands?: readonly SimulationCommand[]): ElectricalReplayResult;
  checksum(): string;
}
