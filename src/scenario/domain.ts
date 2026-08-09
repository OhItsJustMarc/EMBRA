import type { ElectricalDomainState } from '@/electrical/types';
import type {
  DomainAction,
  DomainCommand,
  DomainValidation,
  JsonValue,
  RuntimeState,
} from '@/simulation';
import {
  scenarioMilestoneIds,
  type ScenarioMilestoneId,
  type ScenarioRuntimeState,
  type ScenarioState,
} from '@/scenario/types';

export const scenarioDomainId = 'scenario';
export const scenarioStateEvent = 'domain.scenario.state';
const scenarioTransitionEvent = 'domain.scenario.transitioned';
const scenarioMilestoneEvent = 'domain.scenario.milestone.completed';

/** A bounded, engineering-facing Phase 5 scenario watchdog—not a second timer system. */
export const scenarioEngineering = {
  integratedScenarioTimeoutMs: 90_000,
} as const;

function initialMilestones(): ScenarioRuntimeState['milestones'] {
  return Object.fromEntries(
    scenarioMilestoneIds.map((id) => [id, { complete: false, detail: 'Pending' }]),
  ) as ScenarioRuntimeState['milestones'];
}

export function createInitialScenarioState(): ScenarioRuntimeState {
  return {
    name: 'Integrated Utility Failure',
    state: 'IDLE',
    activeStep: 'Ready to start from the reset facility baseline',
    result: 'PENDING',
    criticalLoadInterruptionMs: 0,
    milestones: initialMilestones(),
  };
}

function eventAction(
  type: `domain.${string}`,
  data: Readonly<Record<string, JsonValue>>,
  correlationId?: string,
): DomainAction {
  return { kind: 'event', event: { type, data, correlationId } };
}

function stateAction(state: ScenarioRuntimeState): DomainAction {
  return eventAction(
    scenarioStateEvent,
    { state: state as unknown as JsonValue },
    state.correlationId,
  );
}

function dueSchedule(state: ScenarioRuntimeState, now: number): DomainAction {
  const correlationId = state.correlationId!;
  const scheduleId = `scenario:${state.id}:timeout:${now}`;
  return {
    kind: 'schedule',
    schedule: {
      scheduleId,
      dueAtMs: state.timeoutDueAtMs!,
      correlationId,
      command: {
        id: `${scheduleId}:command`,
        correlationId,
        type: 'domain.command',
        domainId: scenarioDomainId,
        action: 'due',
        payload: { kind: 'timeout' },
      },
    },
  };
}

function terminal(state: ScenarioState): boolean {
  return ['COMPLETE', 'FAILED', 'TIMED_OUT', 'ABORTED'].includes(state);
}

function transition(
  state: ScenarioRuntimeState,
  to: ScenarioState,
  now: number,
  reason: string,
  result: ScenarioRuntimeState['result'] = state.result,
  blockingReason?: string,
): ScenarioRuntimeState {
  if (state.state === to && state.activeStep === reason && state.result === result) return state;
  return {
    ...state,
    state: to,
    activeStep: reason,
    result,
    ...(blockingReason === undefined ? {} : { blockingReason }),
    ...(terminal(to) ? { completedAtMs: now } : {}),
    lastTransition: { from: state.state, to, atMs: now, reason },
  };
}

function markMilestone(
  state: ScenarioRuntimeState,
  id: ScenarioMilestoneId,
  now: number,
  detail: string,
): ScenarioRuntimeState {
  if (state.milestones[id].complete) return state;
  return {
    ...state,
    milestones: {
      ...state.milestones,
      [id]: { complete: true, completedAtMs: now, detail },
    },
  };
}

function transitionAction(state: ScenarioRuntimeState): DomainAction | undefined {
  const last = state.lastTransition;
  return last === undefined
    ? undefined
    : eventAction(
        scenarioTransitionEvent,
        { from: last.from, to: last.to, reason: last.reason },
        state.correlationId,
      );
}

function failureReason(state: ElectricalDomainState): string | undefined {
  if (state.ups.state === 'BATTERY_DEPLETED')
    return 'UPS battery depleted before transfer success.';
  if (state.generator.state === 'LOCKED_OUT') return 'Generator A locked out after failed starts.';
  if (state.generator.state === 'FAILED_TO_START') return 'Generator A failed to start.';
  if (state.transfer.state === 'TIMEOUT') return 'Electrical transfer controller timed out.';
  if (state.mechanical.controller.state === 'TIMEOUT')
    return 'Mechanical restart controller timed out.';
  if (state.mechanical.pump.state === 'FAILED_TO_START')
    return 'Chilled-Water Pump 1 failed to start.';
  if (state.mechanical.chiller.state === 'FAILED_TO_ENABLE') return 'Chiller 1 failed to enable.';
  if (state.mechanical.crah.state === 'AIRFLOW_FAILED') return 'CRAH 1 airflow failed.';
  return undefined;
}

function electricalTransferComplete(state: ElectricalDomainState): boolean {
  return (
    state.transfer.state === 'COMPLETE' &&
    state.generator.state === 'LOADED' &&
    state.breakers['MAIN-A'].physicalState === 'open' &&
    state.breakers['GEN-BREAKER-A'].physicalState === 'closed' &&
    state.derived.criticalBusEnergized &&
    state.derived.criticalLoadEnergized &&
    state.ups.state === 'ONLINE'
  );
}

function mechanicalComplete(state: ElectricalDomainState): boolean {
  return (
    state.derived.mechanicalDistributionEnergized &&
    state.mechanical.pump.state === 'RUNNING' &&
    state.mechanical.derived.flowAvailable &&
    state.mechanical.derived.chillerAvailable &&
    state.mechanical.chiller.state === 'LOADED' &&
    state.mechanical.derived.crahCoolingAvailable &&
    state.mechanical.crah.state === 'COOLING_AVAILABLE' &&
    state.mechanical.controller.state === 'COMPLETE'
  );
}

export function validateScenarioCommand(
  command: DomainCommand,
  scenario: ScenarioRuntimeState,
  runtime: RuntimeState,
): DomainValidation {
  if (command.action === 'start') {
    const scenarioReady = scenario.state === 'IDLE';
    const utilityFailureClear = !(runtime.failures['utility-unavailable']?.active ?? false);
    const evidence = [
      {
        id: 'scenario-reset-baseline',
        kind: 'permissive' as const,
        passed: scenarioReady,
        message: 'Scenario can start only from the reset baseline.',
      },
      {
        id: 'utility-failure-clear',
        kind: 'permissive' as const,
        passed: utilityFailureClear,
        message: 'Utility failure must be clear before the integrated scenario starts.',
      },
    ];
    const failed = evidence.find((item) => !item.passed);
    return failed === undefined
      ? { accepted: true, evidence }
      : {
          accepted: false,
          evidence,
          rejection: {
            code: 'scenario-not-ready',
            message: failed.message,
            requiredCondition: failed.id,
          },
        };
  }
  if (command.action === 'abort') {
    const active = !terminal(scenario.state) && scenario.state !== 'IDLE';
    return active
      ? { accepted: true, evidence: [] }
      : {
          accepted: false,
          evidence: [],
          rejection: {
            code: 'scenario-not-running',
            message: 'Only a running scenario can be aborted.',
            requiredCondition: 'scenario-running',
          },
        };
  }
  if (command.action === 'due') return { accepted: true, evidence: [] };
  return {
    accepted: false,
    evidence: [],
    rejection: {
      code: 'invalid-command',
      message: `Unknown scenario action "${command.action}".`,
    },
  };
}

export function handleScenarioCommand(
  command: DomainCommand,
  scenario: ScenarioRuntimeState,
  now: number,
): readonly DomainAction[] {
  const correlationId = command.correlationId ?? command.id;
  if (command.action === 'start') {
    const next: ScenarioRuntimeState = {
      ...createInitialScenarioState(),
      id: `integrated-utility-failure-${now}`,
      state: 'ELECTRICAL_TRANSFER',
      activeStep: 'Utility A failure requested through the shared failure engine',
      correlationId,
      startedAtMs: now,
      timeoutDueAtMs: now + scenarioEngineering.integratedScenarioTimeoutMs,
      lastTransition: {
        from: 'IDLE',
        to: 'ELECTRICAL_TRANSFER',
        atMs: now,
        reason: 'Scenario started',
      },
    };
    return [
      eventAction('domain.scenario.started', { scenarioId: next.id ?? 'unknown' }, correlationId),
      transitionAction(next)!,
      stateAction(next),
      dueSchedule(next, now),
    ];
  }
  if (command.action === 'abort') {
    const next = transition(scenario, 'ABORTED', now, 'Scenario aborted by operator', 'ABORTED');
    return [
      eventAction(
        'domain.scenario.aborted',
        { scenarioId: next.id ?? 'unknown' },
        next.correlationId,
      ),
      transitionAction(next)!,
      stateAction(next),
    ];
  }
  if (command.action === 'due') {
    const payload = command.payload;
    const kind =
      payload !== null && typeof payload === 'object' && !Array.isArray(payload)
        ? (payload as Readonly<Record<string, JsonValue>>).kind
        : undefined;
    if (kind === 'timeout' && !terminal(scenario.state) && scenario.state !== 'IDLE') {
      const next = transition(
        scenario,
        'TIMED_OUT',
        now,
        'Integrated scenario watchdog expired',
        'TIMED_OUT',
        'Integrated scenario did not meet all electrical and mechanical criteria within 90 s.',
      );
      return [
        eventAction(
          'domain.scenario.timed-out',
          { scenarioId: next.id ?? 'unknown' },
          next.correlationId,
        ),
        transitionAction(next)!,
        stateAction(next),
      ];
    }
  }
  return [];
}

export function stabilizeScenarioDomain(
  facility: ElectricalDomainState,
  scenario: ScenarioRuntimeState,
  now: number,
): readonly DomainAction[] {
  if (scenario.state === 'IDLE' || terminal(scenario.state)) return [];

  const failed = failureReason(facility);
  if (failed !== undefined) {
    const next = transition(scenario, 'FAILED', now, failed, 'FAILED', failed);
    return [
      eventAction('domain.scenario.failed', { reason: failed }, next.correlationId),
      transitionAction(next)!,
      stateAction(next),
    ];
  }

  let next = scenario;
  if (
    !facility.derived.criticalLoadEnergized &&
    next.criticalLoadInterruptionStartedAtMs === undefined
  )
    next = { ...next, criticalLoadInterruptionStartedAtMs: now };
  if (
    facility.derived.criticalLoadEnergized &&
    next.criticalLoadInterruptionStartedAtMs !== undefined
  )
    next = {
      ...next,
      criticalLoadInterruptionMs:
        next.criticalLoadInterruptionMs + now - next.criticalLoadInterruptionStartedAtMs,
      criticalLoadInterruptionStartedAtMs: undefined,
    };

  const completed: Array<{ readonly id: ScenarioMilestoneId; readonly detail: string }> = [];
  const mark = (id: ScenarioMilestoneId, condition: boolean, detail: string): void => {
    if (condition && !next.milestones[id].complete) {
      next = markMilestone(next, id, now, detail);
      completed.push({ id, detail });
    }
  };

  mark('utility-failure', !facility.derived.utilityAvailable, 'Utility A is unavailable.');
  mark(
    'ups-support',
    ['ON_BATTERY', 'BATTERY_LOW', 'ONLINE'].includes(facility.ups.state) &&
      facility.ups.outputAvailable &&
      !facility.derived.utilityAvailable,
    `UPS A is supporting the Critical Load (${facility.ups.state}).`,
  );
  mark(
    'generator-available',
    facility.derived.generatorAvailable,
    `Generator A is ${facility.generator.state}.`,
  );
  mark(
    'electrical-transfer-complete',
    electricalTransferComplete(facility),
    'Critical Bus A restored from Generator A; UPS A returned online.',
  );
  mark(
    'mechanical-power-restored',
    electricalTransferComplete(facility) && facility.derived.mechanicalDistributionEnergized,
    'Mechanical Distribution electrical availability restored.',
  );
  mark(
    'pump-flow-confirmed',
    facility.mechanical.pump.state === 'RUNNING' && facility.mechanical.derived.flowAvailable,
    'Chilled-Water Pump 1 running with confirmed flow.',
  );
  mark(
    'chiller-available',
    facility.mechanical.derived.chillerAvailable && facility.mechanical.chiller.state === 'LOADED',
    'Chiller 1 available and loaded.',
  );
  mark(
    'crah-cooling',
    facility.mechanical.derived.crahCoolingAvailable &&
      facility.mechanical.crah.state === 'COOLING_AVAILABLE',
    'CRAH 1 airflow and cooling available.',
  );

  const allOperational = mechanicalComplete(facility) && electricalTransferComplete(facility);
  mark(
    'emergency-operation-stable',
    allOperational,
    'Stable emergency operation confirmed across both studios.',
  );

  if (allOperational) {
    next = transition(
      next,
      'COMPLETE',
      now,
      'Integrated utility-failure scenario completed',
      'SUCCESS',
    );
  } else if (electricalTransferComplete(facility)) {
    next = transition(next, 'MECHANICAL_RESTART', now, 'Mechanical restart automation in progress');
  } else if (facility.derived.generatorConducting) {
    next = transition(next, 'ELECTRICAL_RESTORED', now, 'Electrical source restoration validating');
  }

  if (JSON.stringify(next) === JSON.stringify(scenario)) return [];
  const actions: DomainAction[] = completed.map(({ id, detail }) =>
    eventAction(scenarioMilestoneEvent, { milestone: id, detail }, next.correlationId),
  );
  const transitionEvent = transitionAction(next);
  if (transitionEvent !== undefined) actions.push(transitionEvent);
  actions.push(stateAction(next));
  return actions;
}
