/**
 * Phase 5 integrated-scenario contracts. These are intentionally presentation-free
 * and live beside the Phase 2 runtime rather than introducing a second orchestrator.
 */

export const scenarioMilestoneIds = [
  'utility-failure',
  'ups-support',
  'generator-available',
  'electrical-transfer-complete',
  'mechanical-power-restored',
  'pump-flow-confirmed',
  'chiller-available',
  'crah-cooling',
  'emergency-operation-stable',
] as const;

export type ScenarioMilestoneId = (typeof scenarioMilestoneIds)[number];

export type ScenarioState =
  | 'IDLE'
  | 'ELECTRICAL_TRANSFER'
  | 'ELECTRICAL_RESTORED'
  | 'MECHANICAL_RESTART'
  | 'STABILIZING'
  | 'COMPLETE'
  | 'FAILED'
  | 'TIMED_OUT'
  | 'ABORTED';

export type ScenarioResult = 'PENDING' | 'SUCCESS' | 'FAILED' | 'TIMED_OUT' | 'ABORTED';

export interface ScenarioMilestoneRuntime {
  readonly complete: boolean;
  readonly completedAtMs?: number;
  readonly detail: string;
}

export interface ScenarioRuntimeState {
  readonly id?: string;
  readonly name: 'Integrated Utility Failure';
  readonly state: ScenarioState;
  readonly activeStep: string;
  readonly result: ScenarioResult;
  readonly correlationId?: string;
  readonly startedAtMs?: number;
  readonly completedAtMs?: number;
  readonly timeoutDueAtMs?: number;
  readonly blockingReason?: string;
  readonly criticalLoadInterruptionMs: number;
  readonly criticalLoadInterruptionStartedAtMs?: number;
  readonly milestones: Readonly<Record<ScenarioMilestoneId, ScenarioMilestoneRuntime>>;
  readonly lastTransition?: {
    readonly from: ScenarioState;
    readonly to: ScenarioState;
    readonly atMs: number;
    readonly reason: string;
  };
}

export interface ScenarioCommandBase {
  readonly id: string;
  readonly correlationId?: string;
}

export type ScenarioCommand =
  | (ScenarioCommandBase & { readonly type: 'scenario.command'; readonly action: 'start' })
  | (ScenarioCommandBase & { readonly type: 'scenario.command'; readonly action: 'abort' });

export interface ScenarioExport {
  readonly schemaVersion: 1;
  readonly scenario: ScenarioRuntimeState;
  readonly checksum: string;
  readonly events: readonly {
    readonly sequence: number;
    readonly type: string;
    readonly atMs: number;
    readonly causationId: string;
    readonly correlationId: string;
    readonly data: Readonly<Record<string, unknown>>;
  }[];
}
