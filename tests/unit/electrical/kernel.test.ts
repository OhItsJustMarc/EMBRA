import {
  createElectricalKernel,
  createElectricalOscillationFixture,
  electricalEngineering,
  electricalFailureIds,
} from '@/electrical';
import { presentElectricalTimeline } from '@/electrical/presentation';
import type { ElectricalKernel } from '@/electrical';

function step(kernel: ElectricalKernel, id: string, durationMs: number): void {
  expect(kernel.dispatch({ id, type: 'clock.step', durationMs }).accepted).toBe(true);
}

function setFailure(
  kernel: ElectricalKernel,
  id: string,
  failureId: (typeof electricalFailureIds)[number],
  active = true,
): void {
  expect(
    kernel.dispatch({
      id,
      type: 'failure.set',
      failureId,
      active,
      correlationId: 'transfer-correlation',
    }).accepted,
  ).toBe(true);
}

function startGenerator(kernel: ElectricalKernel, prefix = 'generator'): void {
  expect(
    kernel.dispatch({ id: `${prefix}-start`, type: 'generator.command', action: 'start' }).accepted,
  ).toBe(true);
  step(kernel, `${prefix}-request`, electricalEngineering.generatorStartRequestDelayMs);
  step(kernel, `${prefix}-crank`, electricalEngineering.generatorCrankMs);
  step(kernel, `${prefix}-stabilize`, electricalEngineering.generatorStabilizationMs);
}

describe('Phase 3 electrical domain on the shared Phase 2 kernel', () => {
  it('uses one shared kernel for clock, scheduler, snapshots, replay, checksum, and stabilization', () => {
    const kernel = createElectricalKernel();
    expect(kernel.sharedKernel.getState().domain).toBeDefined();
    expect(kernel.getState().clock).toBe(kernel.sharedKernel.getState().clock);
    expect(
      kernel.dispatch({ id: 'pause-step', type: 'clock.step', durationMs: 100 }).accepted,
    ).toBe(true);
    const snapshot = kernel.createSnapshot();
    const replay = kernel.replay();
    expect(replay.checksum).toBe(kernel.checksum());
    expect(kernel.restoreSnapshot(snapshot, 'restore').accepted).toBe(true);
    expect(kernel.getState().stabilization.status).toBe('stable');
  });

  it('solves utility and transformer paths, load, capacity, loading, UPS input, and mechanical availability deterministically', () => {
    const first = createElectricalKernel();
    const second = createElectricalKernel();
    for (const kernel of [first, second]) {
      expect(kernel.getState().derived).toMatchObject({
        utilityConducting: true,
        criticalBusEnergized: true,
        upsInputAvailable: true,
        criticalLoadEnergized: true,
        mechanicalDistributionEnergized: true,
        connectedLoadKw: 900,
        availableCapacityKw: 2500,
        loadingPercent: 36,
      });
    }
    expect(first.getState().derived).toEqual(second.getState().derived);
    expect(first.checksum()).toBe(second.checksum());
    setFailure(first, 'source-overload', 'electrical-source-overload');
    expect(first.getState().derived).toMatchObject({
      availableCapacityKw: 500,
      sourceOverload: true,
    });
    expect(first.getState().alarms['electrical-overload']!.active).toBe(true);
    setFailure(first, 'clear-source-overload', 'electrical-source-overload', false);
    expect(first.getState().derived).toMatchObject({
      availableCapacityKw: 2500,
      sourceOverload: false,
    });
  });

  it.each([
    ['MAIN-A', 'open', 'main-breaker-failed-to-open'],
    ['MAIN-A', 'close', 'main-breaker-failed-to-close'],
    ['GEN-BREAKER-A', 'open', 'generator-breaker-failed-to-open'],
    ['GEN-BREAKER-A', 'close', 'generator-breaker-failed-to-close'],
  ] as const)(
    'retains %s physical position when %s motion fails',
    (breakerId, action, failureId) => {
      const kernel = createElectricalKernel();
      if (breakerId === 'MAIN-A' && action === 'close') {
        kernel.dispatch({
          id: 'open-main-first',
          type: 'breaker.command',
          breakerId,
          action: 'open',
        });
        step(kernel, 'open-main-first-due', 1_000);
      }
      if (breakerId === 'GEN-BREAKER-A' && action === 'close') {
        startGenerator(kernel, 'available');
        kernel.dispatch({
          id: 'open-main-for-gen',
          type: 'breaker.command',
          breakerId: 'MAIN-A',
          action: 'open',
        });
        step(kernel, 'open-main-for-gen-due', 1_000);
      }
      if (breakerId === 'GEN-BREAKER-A' && action === 'open') {
        startGenerator(kernel, 'gen-open');
        kernel.dispatch({
          id: 'open-main-for-gen-open',
          type: 'breaker.command',
          breakerId: 'MAIN-A',
          action: 'open',
        });
        step(kernel, 'open-main-for-gen-open-due', 1_000);
        kernel.dispatch({
          id: 'close-gen-first',
          type: 'breaker.command',
          breakerId,
          action: 'close',
        });
        step(kernel, 'close-gen-first-due', 1_000);
      }
      setFailure(kernel, `fail-${failureId}`, failureId);
      const before = kernel.getState().breakers[breakerId].physicalState;
      kernel.dispatch({
        id: `command-${breakerId}-${action}`,
        type: 'breaker.command',
        breakerId,
        action,
      });
      step(kernel, `due-${breakerId}-${action}`, 1_000);
      expect(kernel.getState().breakers[breakerId].physicalState).toBe(before);
      expect(
        kernel
          .getState()
          .events.some((event) => event.type === 'domain.electrical.breaker.motion.timeout'),
      ).toBe(true);
    },
  );

  it('blocks unsafe breaker commands with evidence and preserves state on rejection', () => {
    const kernel = createElectricalKernel();
    const before = kernel.checksum();
    const unavailable = kernel.dispatch({
      id: 'reject-unavailable',
      type: 'breaker.command',
      breakerId: 'GEN-BREAKER-A',
      action: 'close',
    });
    expect(unavailable).toMatchObject({
      accepted: false,
      rejection: { code: 'generator-unavailable', requiredCondition: expect.any(String) },
    });
    expect(
      unavailable.evidence.some((item) => item.id === 'generator-available' && !item.passed),
    ).toBe(true);
    expect(kernel.checksum()).toBe(before);
    startGenerator(kernel);
    const parallel = kernel.dispatch({
      id: 'reject-parallel',
      type: 'breaker.command',
      breakerId: 'GEN-BREAKER-A',
      action: 'close',
    });
    expect(parallel).toMatchObject({
      accepted: false,
      rejection: { code: 'main-breaker-not-open' },
    });
  });

  it('blocks Main Breaker A closing onto a closed Generator Breaker A', () => {
    const kernel = createElectricalKernel();
    startGenerator(kernel);
    kernel.dispatch({
      id: 'open-main',
      type: 'breaker.command',
      breakerId: 'MAIN-A',
      action: 'open',
    });
    step(kernel, 'open-main-due', 1_000);
    kernel.dispatch({
      id: 'close-gen',
      type: 'breaker.command',
      breakerId: 'GEN-BREAKER-A',
      action: 'close',
    });
    step(kernel, 'close-gen-due', 1_000);
    expect(
      kernel.dispatch({
        id: 'parallel-main',
        type: 'breaker.command',
        breakerId: 'MAIN-A',
        action: 'close',
      }),
    ).toMatchObject({ accepted: false, rejection: { code: 'generator-breaker-closed' } });
  });

  it.each([
    ['main-breaker-false-open', 'open'],
    ['main-breaker-false-closed', 'closed'],
    ['generator-breaker-false-open', 'open'],
    ['generator-breaker-false-closed', 'closed'],
  ] as const)('models %s as a distinct indication', (failureId, expectedIndication) => {
    const kernel = createElectricalKernel();
    setFailure(kernel, `set-${failureId}`, failureId);
    const breakerId = failureId.startsWith('main') ? 'MAIN-A' : 'GEN-BREAKER-A';
    expect(kernel.getState().breakers[breakerId].indicatedState).toBe(expectedIndication);
    if (kernel.getState().breakers[breakerId].physicalState !== expectedIndication) {
      expect(kernel.getState().alarms['breaker-position-disagreement']!.active).toBe(true);
    }
  });

  it('enforces lockout and permits reset only after its failure clears', () => {
    const kernel = createElectricalKernel();
    setFailure(kernel, 'lockout', 'breaker-trip-lockout');
    expect(kernel.getState().breakers['MAIN-A'].lockout).toBe(true);
    expect(
      kernel.dispatch({
        id: 'locked-close',
        type: 'breaker.command',
        breakerId: 'MAIN-A',
        action: 'close',
      }),
    ).toMatchObject({ accepted: false, rejection: { code: 'breaker-lockout' } });
    expect(
      kernel.dispatch({
        id: 'locked-reset',
        type: 'breaker.command',
        breakerId: 'MAIN-A',
        action: 'reset',
      }),
    ).toMatchObject({ accepted: false, rejection: { code: 'breaker-lockout' } });
    setFailure(kernel, 'unlock', 'breaker-trip-lockout', false);
    expect(
      kernel.dispatch({
        id: 'allowed-reset',
        type: 'breaker.command',
        breakerId: 'MAIN-A',
        action: 'reset',
      }).accepted,
    ).toBe(true);
  });

  it('uses exact simulation-time generator attempts, lockout, reset, cooldown, and loaded connectivity', () => {
    const kernel = createElectricalKernel();
    setFailure(kernel, 'start-failure', 'generator-failed-to-start');
    for (let attempt = 1; attempt <= 3; attempt += 1) {
      kernel.dispatch({ id: `start-${attempt}`, type: 'generator.command', action: 'start' });
      step(kernel, `failed-attempt-${attempt}`, 7_000);
      if (attempt < 3) {
        setFailure(kernel, `clear-${attempt}`, 'generator-failed-to-start', false);
        kernel.dispatch({ id: `reset-${attempt}`, type: 'generator.command', action: 'reset' });
        setFailure(kernel, `restore-${attempt}`, 'generator-failed-to-start');
      }
    }
    expect(kernel.getState().generator.state).toBe('LOCKED_OUT');
    expect(
      kernel.dispatch({ id: 'locked-start', type: 'generator.command', action: 'start' }),
    ).toMatchObject({
      accepted: false,
      rejection: { code: 'generator-locked-out', requiredCondition: expect.any(String) },
    });
    setFailure(kernel, 'clear-last', 'generator-failed-to-start', false);
    kernel.dispatch({ id: 'reset-lockout', type: 'generator.command', action: 'reset' });
    expect(kernel.getState().generator).toMatchObject({ state: 'STOPPED', startAttempts: 0 });
    startGenerator(kernel, 'restart');
    kernel.dispatch({
      id: 'open-main-connect',
      type: 'breaker.command',
      breakerId: 'MAIN-A',
      action: 'open',
    });
    step(kernel, 'open-main-connect-due', 1_000);
    kernel.dispatch({
      id: 'close-gen-connect',
      type: 'breaker.command',
      breakerId: 'GEN-BREAKER-A',
      action: 'close',
    });
    step(kernel, 'close-gen-connect-due', 1_000);
    expect(kernel.getState().generator.state).toBe('LOADED');
    kernel.dispatch({
      id: 'open-gen-for-stop',
      type: 'breaker.command',
      breakerId: 'GEN-BREAKER-A',
      action: 'open',
    });
    step(kernel, 'open-gen-for-stop-due', 1_000);
    kernel.dispatch({ id: 'cooldown', type: 'generator.command', action: 'stop' });
    step(kernel, 'cooldown-before', 9_999);
    expect(kernel.getState().generator.state).toBe('COOLING_DOWN');
    step(kernel, 'cooldown-complete', 1);
    expect(kernel.getState().generator.state).toBe('STOPPED');
  });

  it('models precise UPS low, depleted, overload, bypass, startup, failure, and automatic online restoration', () => {
    const kernel = createElectricalKernel();
    setFailure(kernel, 'hold-main', 'main-breaker-failed-to-open');
    setFailure(kernel, 'utility-loss', 'utility-unavailable');
    expect(kernel.getState().ups.state).toBe('ON_BATTERY');
    step(kernel, 'battery-to-low', 480_000);
    expect(kernel.getState().ups.state).toBe('BATTERY_LOW');
    step(kernel, 'battery-before-empty', 119_999);
    expect(kernel.getState().ups.state).toBe('BATTERY_LOW');
    step(kernel, 'battery-empty', 1);
    expect(kernel.getState().ups).toMatchObject({
      state: 'BATTERY_DEPLETED',
      outputAvailable: false,
    });
    setFailure(kernel, 'clear-depleted', 'ups-battery-depleted', false);
    const overload = createElectricalKernel();
    setFailure(overload, 'overload', 'ups-overload');
    expect(overload.getState().ups).toMatchObject({ state: 'OVERLOAD', outputAvailable: true });
    expect(overload.getState().alarms['ups-overload']!.active).toBe(true);
    overload.dispatch({ id: 'stop-ups', type: 'ups.command', action: 'stop' });
    overload.dispatch({ id: 'start-ups', type: 'ups.command', action: 'start' });
    expect(overload.getState().ups.state).toBe('STARTING');
    step(overload, 'ups-start-due', 1_000);
    expect(overload.getState().ups.state).toBe('OVERLOAD');
    const bypass = createElectricalKernel();
    bypass.dispatch({ id: 'static', type: 'ups.command', action: 'static-bypass' });
    expect(bypass.getState().ups.state).toBe('STATIC_BYPASS');
    bypass.dispatch({ id: 'maintenance', type: 'ups.command', action: 'maintenance-bypass' });
    expect(bypass.getState().ups.state).toBe('MAINTENANCE_BYPASS');
    const failedUps = createElectricalKernel();
    setFailure(failedUps, 'ups-failed', 'ups-failed');
    expect(failedUps.getState().ups).toMatchObject({ state: 'FAILED', outputAvailable: false });
    const transfer = createElectricalKernel();
    setFailure(transfer, 'transfer-utility-loss', 'utility-unavailable');
    step(transfer, 'transfer-complete', 18_000);
    expect(transfer.getState().ups.state).toBe('ONLINE');
  });

  it('runs the required transfer controller progression with preserved correlation and timeout handling', () => {
    const kernel = createElectricalKernel();
    setFailure(kernel, 'utility-failure', 'utility-unavailable');
    step(kernel, 'transfer', 18_000);
    const transitions = kernel
      .getState()
      .events.filter((event) => event.type === 'domain.electrical.transfer.transitioned');
    expect(transitions.map((event) => event.data.to)).toEqual([
      'VALIDATING_UTILITY_LOSS',
      'STARTING_GENERATOR',
      'OPENING_MAIN',
      'VALIDATING_MAIN_OPEN',
      'CLOSING_GENERATOR',
      'COMPLETE',
    ]);
    expect(transitions.every((event) => event.correlationId === 'transfer-correlation')).toBe(true);
    expect(kernel.getState().derived).toMatchObject({
      activeSource: 'Generator A',
      criticalBusEnergized: true,
      criticalLoadEnergized: true,
      mechanicalDistributionEnergized: true,
      availableCapacityKw: 2000,
      loadingPercent: 45,
    });
    const failed = createElectricalKernel();
    setFailure(failed, 'fail-gen-close', 'generator-breaker-failed-to-close');
    setFailure(failed, 'fail-utility', 'utility-unavailable');
    step(failed, 'failed-transfer', 24_000);
    expect(failed.getState().transfer.state).toBe('TIMEOUT');
    expect(failed.getState().alarms['transfer-sequence-timeout']!.active).toBe(true);
  });

  it('replays independent nominal and failed transfers with identical state, event order, payloads, and checksum', () => {
    const run = (failed = false) => {
      const kernel = createElectricalKernel();
      if (failed) setFailure(kernel, 'failure-gen-close', 'generator-breaker-failed-to-close');
      setFailure(kernel, 'failure-utility', 'utility-unavailable');
      step(kernel, 'run-transfer', failed ? 24_000 : 18_000);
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
      expect(replay.checksum).toBe(first.checksum());
    }
  });

  it('uses Phase 2 oscillation detection for an intentionally oscillating electrical fixture', () => {
    const kernel = createElectricalOscillationFixture();
    const result = kernel.dispatch({ id: 'oscillate', type: 'runtime.stabilize' });
    expect(result.stabilization).toMatchObject({ status: 'oscillation' });
    expect(result.events.some((event) => event.type === 'stabilization.failed')).toBe(true);
  });

  it('presents the complete immutable electrical event history in chronological order', () => {
    const kernel = createElectricalKernel();
    setFailure(kernel, 'timeline-utility-loss', 'utility-unavailable');
    step(kernel, 'timeline-transfer', 18_000);

    const timeline = presentElectricalTimeline(kernel.getState());
    expect(timeline).toHaveLength(kernel.getState().events.length);
    expect(timeline.map((item) => item.id)).toEqual(
      kernel.getState().events.map((event) => String(event.sequence)),
    );
    expect(timeline.some((item) => item.title === 'Transfer COMPLETE')).toBe(true);
  });
});
