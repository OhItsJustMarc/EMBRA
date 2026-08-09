import { createFacilityKernel, electricalFailureIds, type ElectricalKernel } from '@/electrical';
import { mechanicalFailureIds } from '@/mechanical';
import { createScenarioExport, scenarioEngineering } from '@/scenario';

function step(kernel: ElectricalKernel, id: string, durationMs: number): void {
  expect(kernel.dispatch({ id, type: 'clock.step', durationMs }).accepted).toBe(true);
}

function start(
  kernel: ElectricalKernel,
  id = 'scenario-start',
  correlationId = 'scenario-run',
): void {
  const result = kernel.dispatch({ id, correlationId, type: 'scenario.command', action: 'start' });
  expect(result.accepted).toBe(true);
}

function failure(
  kernel: ElectricalKernel,
  id: string,
  failureId:
    | 'generator-failed-to-start'
    | 'main-breaker-failed-to-open'
    | 'generator-breaker-failed-to-close'
    | 'ups-battery-depleted'
    | 'pump-failed-to-start'
    | 'flow-switch-failed'
    | 'chiller-failed-to-enable'
    | 'crah-fan-failed',
): void {
  if (electricalFailureIds.includes(failureId as (typeof electricalFailureIds)[number])) {
    expect(
      kernel.dispatch({
        id,
        type: 'failure.set',
        failureId: failureId as (typeof electricalFailureIds)[number],
        active: true,
      }).accepted,
    ).toBe(true);
    return;
  }
  expect(mechanicalFailureIds).toContain(failureId as (typeof mechanicalFailureIds)[number]);
  expect(
    kernel.dispatch({
      id,
      type: 'mechanical.failure.set',
      failureId: failureId as (typeof mechanicalFailureIds)[number],
      active: true,
    }).accepted,
  ).toBe(true);
}

describe('Phase 5 Integrated Utility Failure scenario on the shared kernel', () => {
  it('runs the nominal electrical transfer and mechanical restart with a zero-millisecond critical interruption', () => {
    const kernel = createFacilityKernel();
    start(kernel);
    step(kernel, 'scenario-nominal', 35_000);

    const state = kernel.getState();
    expect(state.scenario.state).toBe('COMPLETE');
    expect(state.scenario.result).toBe('SUCCESS');
    expect(state.scenario.criticalLoadInterruptionMs).toBe(0);
    expect(state.scenario.milestones).toEqual(
      expect.objectContaining({
        'utility-failure': expect.objectContaining({ complete: true }),
        'ups-support': expect.objectContaining({ complete: true }),
        'generator-available': expect.objectContaining({ complete: true }),
        'electrical-transfer-complete': expect.objectContaining({ complete: true }),
        'mechanical-power-restored': expect.objectContaining({ complete: true }),
        'pump-flow-confirmed': expect.objectContaining({ complete: true }),
        'chiller-available': expect.objectContaining({ complete: true }),
        'crah-cooling': expect.objectContaining({ complete: true }),
        'emergency-operation-stable': expect.objectContaining({ complete: true }),
      }),
    );
    expect(state.transfer.state).toBe('COMPLETE');
    expect(state.generator.state).toBe('LOADED');
    expect(state.ups.state).toBe('ONLINE');
    expect(state.mechanical.controller.state).toBe('COMPLETE');
    expect(state.mechanical.derived.crahCoolingAvailable).toBe(true);
  });

  it.each([
    ['generator failed start', 'generator-failed-to-start', 45_000],
    ['main breaker failed open', 'main-breaker-failed-to-open', 30_000],
    ['generator breaker failed close', 'generator-breaker-failed-to-close', 30_000],
    ['UPS battery depletion', 'ups-battery-depleted', 1_000],
    ['pump failed start', 'pump-failed-to-start', 35_000],
    ['flow confirmation loss', 'flow-switch-failed', 35_000],
    ['chiller enable failure', 'chiller-failed-to-enable', 35_000],
    ['CRAH fan failure', 'crah-fan-failed', 35_000],
  ] as const)(
    'fails cleanly for %s without completing downstream milestones',
    (_, failureId, durationMs) => {
      const kernel = createFacilityKernel();
      failure(kernel, `inject-${failureId}`, failureId);
      start(kernel, `start-${failureId}`, `scenario-${failureId}`);
      step(kernel, `advance-${failureId}`, durationMs);

      const state = kernel.getState();
      expect(['FAILED', 'TIMED_OUT']).toContain(state.scenario.state);
      expect(state.scenario.result).not.toBe('SUCCESS');
      expect(state.scenario.blockingReason).toBeTruthy();
      expect(
        state.events.some(
          (event) =>
            event.type === 'domain.scenario.failed' || event.type === 'domain.scenario.timed-out',
        ),
      ).toBe(true);
      expect(state.scenario.milestones['emergency-operation-stable'].complete).toBe(false);
    },
  );

  it('uses the shared scheduler watchdog and clears scenario state, failures, alarms, and stale work on reset', () => {
    const kernel = createFacilityKernel();
    failure(kernel, 'inject-pump-start', 'pump-failed-to-start');
    start(kernel, 'watchdog-start');
    step(kernel, 'watchdog-advance', scenarioEngineering.integratedScenarioTimeoutMs);
    expect(['FAILED', 'TIMED_OUT']).toContain(kernel.getState().scenario.state);

    expect(kernel.reset('scenario-reset').accepted).toBe(true);
    const reset = kernel.getState();
    expect(reset.scenario).toMatchObject({ state: 'IDLE', result: 'PENDING' });
    expect(reset.failures['utility-unavailable'].active).toBe(false);
    expect(reset.failures['pump-failed-to-start'].active).toBe(false);
    expect(Object.values(reset.alarms).every((alarm) => !alarm.active)).toBe(true);
    expect(kernel.sharedKernel.getState().scheduler.items).toEqual([]);
  });

  it('replays nominal and failed scenarios with event sequences, state, alarms, and checksums intact', () => {
    const run = (failed: boolean) => {
      const kernel = createFacilityKernel();
      if (failed) failure(kernel, 'replay-chiller-failure', 'chiller-failed-to-enable');
      start(kernel, failed ? 'failed-replay-start' : 'nominal-replay-start');
      step(kernel, failed ? 'failed-replay-advance' : 'nominal-replay-advance', 35_000);
      return kernel;
    };

    for (const failed of [false, true]) {
      const first = run(failed);
      const second = run(failed);
      expect(first.getState()).toEqual(second.getState());
      expect(first.checksum()).toBe(second.checksum());
      expect(
        first.getState().events.map(({ type, sequence, data }) => ({ type, sequence, data })),
      ).toEqual(
        second.getState().events.map(({ type, sequence, data }) => ({ type, sequence, data })),
      );
      const replay = first.replay();
      expect(replay.state).toEqual(first.getState());
      expect(replay.events).toEqual(first.getState().events);
      expect(replay.checksum).toBe(first.checksum());
    }
  });

  it('retains one scenario correlation across scenario, transfer, restart, failure, and alarm evidence', () => {
    const kernel = createFacilityKernel();
    start(kernel, 'correlation-start', 'integrated-correlation');
    step(kernel, 'correlation-advance', 35_000);
    const scenarioEvents = kernel
      .getState()
      .events.filter(
        (event) =>
          event.type.startsWith('domain.scenario.') ||
          event.type === 'failure.activated' ||
          event.type === 'domain.electrical.transfer.transitioned' ||
          event.type === 'domain.mechanical.controller.transitioned',
      );
    expect(scenarioEvents).not.toHaveLength(0);
    expect(scenarioEvents.every((event) => event.correlationId === 'integrated-correlation')).toBe(
      true,
    );
  });

  it('exports the shared immutable audit history and current checksum without browser state', () => {
    const kernel = createFacilityKernel();
    start(kernel, 'export-start', 'export-correlation');
    step(kernel, 'export-advance', 35_000);

    const exported = createScenarioExport(kernel.getState(), kernel.checksum());
    expect(exported.schemaVersion).toBe(1);
    expect(exported.scenario).toEqual(kernel.getState().scenario);
    expect(exported.checksum).toBe(kernel.checksum());
    expect(exported.events).toHaveLength(kernel.getState().events.length);
    expect(exported.events.at(-1)).toMatchObject({
      sequence: kernel.getState().events.at(-1)?.sequence,
    });
  });
});
