/**
 * Phase 2 kernel contracts. These types intentionally describe generic facility
 * primitives only; electrical and mechanical equipment behaviour arrives in later phases.
 */

export type JsonPrimitive = boolean | number | string | null;
export type JsonValue =
  JsonPrimitive | readonly JsonValue[] | { readonly [key: string]: JsonValue };

export type ClockStatus = 'paused' | 'running';
export type EquipmentKind =
  'generic-source' | 'generic-switch' | 'generic-load' | 'generic-controller';

export interface EquipmentRuntimeState {
  readonly commandedState: string;
  readonly physicalState: string;
  readonly indicatedState: string;
  readonly controllerObservedState: string;
}

export interface EquipmentDefinition {
  readonly id: string;
  readonly kind: EquipmentKind;
  readonly initialState: EquipmentRuntimeState;
  readonly allowedCommandedStates: readonly string[];
  readonly permissiveIds?: readonly string[];
  readonly interlockIds?: readonly string[];
}

export interface ControllerTransitionDefinition {
  readonly from: string;
  readonly signal: string;
  readonly to: string;
  readonly guard?: RuleExpression;
}

export interface ControllerDefinition {
  readonly id: string;
  readonly initialState: string;
  readonly transitions: readonly ControllerTransitionDefinition[];
}

export type RuleLiteral = boolean | number | string | null;

export type RuleExpression =
  | { readonly kind: 'literal'; readonly value: RuleLiteral }
  | { readonly kind: 'path'; readonly path: string }
  | { readonly kind: 'not'; readonly operand: RuleExpression }
  | { readonly kind: 'all'; readonly operands: readonly RuleExpression[] }
  | { readonly kind: 'any'; readonly operands: readonly RuleExpression[] }
  | {
      readonly kind: 'equals';
      readonly left: RuleExpression;
      readonly right: RuleExpression;
    }
  | {
      readonly kind: 'not-equals';
      readonly left: RuleExpression;
      readonly right: RuleExpression;
    }
  | {
      readonly kind: 'greater-than';
      readonly left: RuleExpression;
      readonly right: RuleExpression;
    }
  | {
      readonly kind: 'greater-than-or-equal';
      readonly left: RuleExpression;
      readonly right: RuleExpression;
    }
  | {
      readonly kind: 'less-than';
      readonly left: RuleExpression;
      readonly right: RuleExpression;
    }
  | {
      readonly kind: 'less-than-or-equal';
      readonly left: RuleExpression;
      readonly right: RuleExpression;
    };

export interface RequirementDefinition {
  readonly id: string;
  readonly kind: 'permissive' | 'interlock';
  readonly expression: RuleExpression;
  readonly message: string;
}

export interface AlarmDefinition {
  readonly id: string;
  readonly severity: 'advisory' | 'warning' | 'alarm';
  /** Generic definitions use a rule; a registered domain may supply the condition. */
  readonly when?: RuleExpression;
}

export interface FailureDefinition {
  readonly id: string;
  readonly clearable: boolean;
}

export interface StabilizationRule {
  readonly id: string;
  readonly targetPath: string;
  readonly value: RuleExpression;
  readonly when?: RuleExpression;
}

export interface SimulationDefinitions {
  readonly id: string;
  readonly equipment: readonly EquipmentDefinition[];
  readonly controllers?: readonly ControllerDefinition[];
  readonly requirements?: readonly RequirementDefinition[];
  readonly alarms?: readonly AlarmDefinition[];
  readonly failures?: readonly FailureDefinition[];
  readonly stabilizationRules?: readonly StabilizationRule[];
  readonly maxStabilizationIterations?: number;
}

export interface SimulationClock {
  readonly status: ClockStatus;
  readonly currentTimeMs: number;
  readonly speed: number;
}

export interface ControllerRuntimeState {
  readonly state: string;
  readonly activeStep: string;
  readonly lastTransition?: {
    readonly from: string;
    readonly to: string;
    readonly signal: string;
    readonly atMs: number;
  };
}

export interface AlarmRuntimeState {
  readonly active: boolean;
  readonly acknowledged: boolean;
  readonly lastChangedAtMs?: number;
}

export interface FailureRuntimeState {
  readonly active: boolean;
  readonly activatedAtMs?: number;
}

export interface TimerRuntimeState {
  readonly id: string;
  readonly dueAtMs: number;
  readonly active: boolean;
  readonly causationId: string;
  readonly correlationId: string;
}

export type ScheduledWork =
  | { readonly kind: 'timer-expiry'; readonly timerId: string }
  | { readonly kind: 'command'; readonly command: SchedulableCommand };

export interface ScheduledItem {
  readonly id: string;
  readonly dueAtMs: number;
  readonly order: number;
  readonly work: ScheduledWork;
  readonly causationId: string;
  readonly correlationId: string;
}

export interface SchedulerRuntimeState {
  readonly nextOrder: number;
  readonly items: readonly ScheduledItem[];
}

export interface StabilizationRuntimeState {
  readonly status: 'idle' | 'stable' | 'iteration-limit' | 'oscillation';
  readonly iterations: number;
  readonly detail?: string;
}

export type DomainEventType =
  | 'command.accepted'
  | 'command.rejected'
  | 'clock.started'
  | 'clock.paused'
  | 'clock.speed-set'
  | 'clock.advanced'
  | 'equipment.commanded'
  | 'timer.started'
  | 'timer.expired'
  | 'scheduler.scheduled'
  | 'scheduler.executed'
  | 'controller.transitioned'
  | 'alarm.activated'
  | 'alarm.cleared'
  | 'alarm.acknowledged'
  | 'failure.activated'
  | 'failure.cleared'
  | 'state.stabilized'
  | 'stabilization.completed'
  | 'stabilization.failed'
  | 'simulation.reset'
  | 'snapshot.restored'
  | `domain.${string}`;

export interface DomainEvent {
  readonly id: string;
  readonly sequence: number;
  readonly type: DomainEventType;
  readonly atMs: number;
  readonly causationId: string;
  readonly correlationId: string;
  readonly data: Readonly<Record<string, unknown>>;
}

export interface RuntimeState {
  readonly definitionsId: string;
  readonly clock: SimulationClock;
  readonly equipment: Readonly<Record<string, EquipmentRuntimeState>>;
  readonly controllers: Readonly<Record<string, ControllerRuntimeState>>;
  readonly alarms: Readonly<Record<string, AlarmRuntimeState>>;
  readonly failures: Readonly<Record<string, FailureRuntimeState>>;
  readonly timers: Readonly<Record<string, TimerRuntimeState>>;
  readonly scheduler: SchedulerRuntimeState;
  readonly stabilization: StabilizationRuntimeState;
  /** Domain-owned serializable state, reduced only by its registered adapter. */
  readonly domain: JsonValue;
  readonly events: readonly DomainEvent[];
  readonly commandLog: readonly SimulationCommand[];
  readonly nextEventSequence: number;
}

export interface CommandBase {
  readonly id: string;
  readonly correlationId?: string;
}

export type ClockStartCommand = CommandBase & { readonly type: 'clock.start' };
export type ClockPauseCommand = CommandBase & { readonly type: 'clock.pause' };
export type ClockSetSpeedCommand = CommandBase & {
  readonly type: 'clock.set-speed';
  readonly speed: number;
};
export type ClockStepCommand = CommandBase & {
  readonly type: 'clock.step';
  readonly durationMs: number;
};
export type ClockAdvanceCommand = CommandBase & {
  readonly type: 'clock.advance';
  readonly durationMs: number;
};
export type EquipmentCommand = CommandBase & {
  readonly type: 'equipment.command';
  readonly equipmentId: string;
  readonly commandedState: string;
};
export type TimerStartCommand = CommandBase & {
  readonly type: 'timer.start';
  readonly timerId: string;
  readonly durationMs: number;
};
export type ControllerSignalCommand = CommandBase & {
  readonly type: 'controller.signal';
  readonly controllerId: string;
  readonly signal: string;
};
export type FailureActivateCommand = CommandBase & {
  readonly type: 'failure.activate';
  readonly failureId: string;
};
export type FailureClearCommand = CommandBase & {
  readonly type: 'failure.clear';
  readonly failureId: string;
};
export type AlarmAcknowledgeCommand = CommandBase & {
  readonly type: 'alarm.acknowledge';
  readonly alarmId: string;
};
export type DomainCommand = CommandBase & {
  readonly type: 'domain.command';
  readonly domainId: string;
  readonly action: string;
  readonly payload?: JsonValue;
};

export type SchedulableCommand =
  | EquipmentCommand
  | ControllerSignalCommand
  | FailureActivateCommand
  | FailureClearCommand
  | DomainCommand;

export type ScheduleCommand = CommandBase & {
  readonly type: 'scheduler.schedule';
  readonly scheduleId: string;
  readonly dueAtMs: number;
  readonly command: SchedulableCommand;
};
export type StabilizeCommand = CommandBase & { readonly type: 'runtime.stabilize' };
export type ResetCommand = CommandBase & { readonly type: 'simulation.reset' };

export type SimulationCommand =
  | ClockStartCommand
  | ClockPauseCommand
  | ClockSetSpeedCommand
  | ClockStepCommand
  | ClockAdvanceCommand
  | EquipmentCommand
  | TimerStartCommand
  | ControllerSignalCommand
  | FailureActivateCommand
  | FailureClearCommand
  | AlarmAcknowledgeCommand
  | DomainCommand
  | ScheduleCommand
  | StabilizeCommand
  | ResetCommand;

export interface RequirementEvidence {
  readonly id: string;
  readonly kind: 'permissive' | 'interlock';
  readonly passed: boolean;
  readonly message: string;
}

export interface CommandRejection {
  readonly code:
    | 'invalid-command'
    | 'unknown-equipment'
    | 'unknown-controller'
    | 'unknown-failure'
    | 'duplicate-command'
    | 'invalid-clock-state'
    | 'invalid-speed'
    | 'invalid-duration'
    | 'invalid-schedule'
    | 'invalid-transition'
    | 'permissive-unsatisfied'
    | 'interlock-active'
    | 'failure-not-clearable'
    | (string & {});
  readonly message: string;
  readonly requiredCondition?: string;
}

export interface DomainEventDraft {
  readonly type: `domain.${string}`;
  readonly data?: Readonly<Record<string, JsonValue>>;
  /** Allows a domain controller to preserve an originating scenario correlation. */
  readonly correlationId?: string;
}

export interface DomainScheduleDraft {
  readonly scheduleId: string;
  readonly dueAtMs: number;
  readonly command: DomainCommand;
  /** Defaults to the originating command correlation. */
  readonly correlationId?: string;
}

export type DomainAction =
  | { readonly kind: 'event'; readonly event: DomainEventDraft }
  | { readonly kind: 'schedule'; readonly schedule: DomainScheduleDraft };

export interface DomainValidation {
  readonly accepted: boolean;
  readonly evidence?: readonly RequirementEvidence[];
  readonly rejection?: CommandRejection;
}

export interface DomainAdapter {
  readonly id: string;
  readonly initialState: JsonValue;
  isCommand(command: SimulationCommand): command is DomainCommand;
  validateCommand(command: DomainCommand, state: RuntimeState): DomainValidation;
  handleCommand(command: DomainCommand, state: RuntimeState): readonly DomainAction[];
  reduceEvent(state: RuntimeState, event: DomainEvent): RuntimeState | undefined;
  onClockAdvanced?(
    state: RuntimeState,
    fromTimeMs: number,
    toTimeMs: number,
  ): readonly DomainAction[];
  stabilize?(state: RuntimeState): readonly DomainAction[];
  stabilizationSignature?(state: RuntimeState): string;
  alarmConditions?(state: RuntimeState): Readonly<Record<string, boolean>>;
  /** Lets a domain retain an initiating correlation when a delayed condition changes an alarm. */
  alarmCorrelationId?(state: RuntimeState, alarmId: string): string | undefined;
}

export interface StabilizationReport {
  readonly status: StabilizationRuntimeState['status'];
  readonly iterations: number;
  readonly detail?: string;
}

export interface CommandResult {
  readonly accepted: boolean;
  readonly commandId: string;
  readonly events: readonly DomainEvent[];
  readonly evidence: readonly RequirementEvidence[];
  readonly rejection?: CommandRejection;
  readonly stabilization?: StabilizationReport;
}

export interface SimulationSnapshot {
  readonly schemaVersion: 1;
  readonly definitionsId: string;
  readonly state: RuntimeState;
  readonly checksum: string;
}

export interface ReplayResult {
  readonly state: RuntimeState;
  readonly events: readonly DomainEvent[];
  readonly checksum: string;
}

export interface KernelOptions {
  readonly initialState?: RuntimeState;
  /** React-free domain behaviour hosted by the shared kernel. */
  readonly domainAdapter?: DomainAdapter;
}

export interface SimulationKernel {
  readonly definitions: SimulationDefinitions;
  getState(): RuntimeState;
  dispatch(command: SimulationCommand): CommandResult;
  start(commandId: string, correlationId?: string): CommandResult;
  pause(commandId: string, correlationId?: string): CommandResult;
  setSpeed(commandId: string, speed: number, correlationId?: string): CommandResult;
  step(commandId: string, durationMs: number, correlationId?: string): CommandResult;
  advance(commandId: string, durationMs: number, correlationId?: string): CommandResult;
  createSnapshot(): SimulationSnapshot;
  restoreSnapshot(
    snapshot: SimulationSnapshot,
    commandId: string,
    correlationId?: string,
  ): CommandResult;
  reset(commandId: string, correlationId?: string): CommandResult;
  replay(commands?: readonly SimulationCommand[]): ReplayResult;
  checksum(): string;
}
