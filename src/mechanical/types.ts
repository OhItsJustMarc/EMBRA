import type { DomainEvent, SimulationCommand } from '@/simulation';

/** React-free contracts for the fixed MVP chilled-water train. */
export type MechanicalEquipmentId =
  'MECH-DIST' | 'CHWP-1' | 'CHILLER-1' | 'CHW-SUPPLY' | 'CHW-VALVE-1' | 'CRAH-1' | 'CHW-RETURN';

export type PumpState =
  | 'STOPPED'
  | 'START_REQUESTED'
  | 'STARTING'
  | 'RUNNING'
  | 'FAILED_TO_START'
  | 'TRIPPED'
  | 'UNAVAILABLE';

export type ChillerState =
  | 'DISABLED'
  | 'ENABLE_REQUESTED'
  | 'WAITING_FOR_FLOW'
  | 'STARTING'
  | 'AVAILABLE'
  | 'LOADED'
  | 'LIMITED'
  | 'TRIPPED'
  | 'FAILED_TO_ENABLE'
  | 'UNAVAILABLE';

export type CrahState =
  | 'OFF'
  | 'FAN_STARTING'
  | 'AIRFLOW_AVAILABLE'
  | 'COOLING_AVAILABLE'
  | 'COOLING_LIMITED'
  | 'AIRFLOW_FAILED'
  | 'UNAVAILABLE';

export type MechanicalControllerState =
  | 'WAITING_FOR_POWER'
  | 'VALIDATING_RESTORATION'
  | 'STARTING_PUMP'
  | 'WAITING_FOR_FLOW'
  | 'ENABLING_CHILLER'
  | 'WAITING_FOR_CHILLER'
  | 'STARTING_CRAH'
  | 'COMPLETE'
  | 'TIMEOUT';

/** Phase 4 keeps the fixed train in automatic control; mode switching is not in MVP scope. */
export type MechanicalControlMode = 'AUTO';

export type MechanicalFailureId =
  | 'pump-failed-to-start'
  | 'pump-trip'
  | 'pump-electrical-power-loss'
  | 'pump-false-running-indication'
  | 'flow-switch-failed'
  | 'valve-failed-open'
  | 'valve-failed-closed'
  | 'valve-stuck'
  | 'valve-false-indication'
  | 'chiller-failed-to-enable'
  | 'chiller-trip'
  | 'chiller-capacity-limited'
  | 'crah-fan-failed'
  | 'mechanical-control-power-loss'
  | 'mechanical-restart-timeout';

export interface MechanicalFourState {
  readonly commandedState: string;
  readonly physicalState: string;
  readonly indicatedState: string;
  readonly controllerObservedState: string;
}

export interface PumpRuntime extends MechanicalFourState {
  readonly state: PumpState;
  readonly controlMode: MechanicalControlMode;
  readonly flowConfirmed: boolean;
  readonly phaseDueAtMs?: number;
  readonly activeTimer?: string;
}

export interface ValveRuntime extends MechanicalFourState {
  readonly commandedPositionPercent: number;
  readonly physicalPositionPercent: number;
  readonly indicatedPositionPercent: number;
  readonly controllerObservedPositionPercent: number;
  readonly pendingPositionPercent?: number;
  readonly phaseDueAtMs?: number;
}

export interface ChillerRuntime extends MechanicalFourState {
  readonly state: ChillerState;
  readonly phaseDueAtMs?: number;
  readonly activeTimer?: string;
}

export interface CrahRuntime extends MechanicalFourState {
  readonly state: CrahState;
  readonly fanRunning: boolean;
  readonly airflowAvailable: boolean;
  readonly phaseDueAtMs?: number;
}

export interface MechanicalControllerRuntime {
  readonly state: MechanicalControllerState;
  readonly activeStep: string;
  readonly activeTimer?: string;
  readonly dueAtMs?: number;
  readonly timeoutDueAtMs?: number;
  readonly correlationId?: string;
  readonly lastTransition?: {
    readonly from: MechanicalControllerState;
    readonly to: MechanicalControllerState;
    readonly atMs: number;
    readonly reason: string;
  };
  readonly timeoutCondition?: string;
}

export interface MechanicalDerivedState {
  readonly electricalPowerAvailable: boolean;
  readonly pumpAvailable: boolean;
  readonly pumpRunning: boolean;
  readonly flowIndicated: boolean;
  readonly flowAvailable: boolean;
  readonly supplyHeaderAvailable: boolean;
  readonly returnHeaderAvailable: boolean;
  readonly valvePathOpen: boolean;
  readonly validChilledWaterPath: boolean;
  readonly chillerAvailable: boolean;
  readonly availableCoolingCapacityKw: number;
  readonly crahAirflowAvailable: boolean;
  readonly crahCoolingAvailable: boolean;
  readonly flowLps: number;
  readonly blockingDependency: string;
  readonly operatingStatus: 'NORMAL' | 'LIMITED' | 'UNAVAILABLE';
}

export interface MechanicalDomainState {
  readonly distribution: MechanicalFourState;
  readonly pump: PumpRuntime;
  readonly valve: ValveRuntime;
  readonly chiller: ChillerRuntime;
  readonly crah: CrahRuntime;
  readonly supplyHeader: MechanicalFourState;
  readonly returnHeader: MechanicalFourState;
  readonly controller: MechanicalControllerRuntime;
  readonly derived: MechanicalDerivedState;
}

export interface MechanicalCommandBase {
  readonly id: string;
  readonly correlationId?: string;
}

export type MechanicalPumpCommand = MechanicalCommandBase & {
  readonly type: 'pump.command';
  readonly action: 'start' | 'stop' | 'trip' | 'reset';
};

export type MechanicalValveCommand = MechanicalCommandBase & {
  readonly type: 'valve.command';
  readonly action: 'open' | 'close' | 'set-position';
  readonly positionPercent?: number;
};

export type MechanicalChillerCommand = MechanicalCommandBase & {
  readonly type: 'chiller.command';
  readonly action: 'enable' | 'disable' | 'trip' | 'reset';
};

export type MechanicalCrahCommand = MechanicalCommandBase & {
  readonly type: 'crah.command';
  readonly action: 'start' | 'stop' | 'reset';
};

export type MechanicalFailureCommand = MechanicalCommandBase & {
  readonly type: 'mechanical.failure.set';
  readonly failureId: MechanicalFailureId;
  readonly active: boolean;
};

export type MechanicalCommand =
  | MechanicalPumpCommand
  | MechanicalValveCommand
  | MechanicalChillerCommand
  | MechanicalCrahCommand
  | MechanicalFailureCommand;

export type MechanicalEvent = DomainEvent;
export type MechanicalReplayCommand = SimulationCommand;
