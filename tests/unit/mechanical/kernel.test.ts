import { createFacilityKernel, createMechanicalOscillationFixture } from '@/electrical';
import type { ElectricalKernel } from '@/electrical';
import { mechanicalEngineering, mechanicalFailureIds } from '@/mechanical';

function step(kernel: ElectricalKernel, id: string, durationMs: number): void {
  expect(kernel.dispatch({ id, type: 'clock.step', durationMs }).accepted).toBe(true);
}

function mechanicalFailure(
  kernel: ElectricalKernel,
  id: string,
  failureId: (typeof mechanicalFailureIds)[number],
  active = true,
): void {
  expect(kernel.dispatch({ id, type: 'mechanical.failure.set', failureId, active }).accepted).toBe(
    true,
  );
}

function restoreMechanicalOperation(kernel: ElectricalKernel): void {
  step(kernel, 'mechanical-bootstrap', mechanicalEngineering.restartValidationMs);
  step(kernel, 'mechanical-restart', 20_000);
}

describe('Phase 4 mechanical domain on the shared facility kernel', () => {
  it('uses the accepted shared runtime rather than a separate mechanical kernel', () => {
    const kernel = createFacilityKernel();
    expect(kernel.getState().mechanical).toBeDefined();
    expect(kernel.getState().clock).toBe(kernel.sharedKernel.getState().clock);
    expect(kernel.getState().derived.mechanicalDistributionEnergized).toBe(true);
  });

  it('runs the deterministic restart sequence: power, pump, flow, chiller, then CRAH cooling', () => {
    const kernel = createFacilityKernel();
    restoreMechanicalOperation(kernel);
    expect(kernel.getState().mechanical.controller.state).toBe('COMPLETE');
    expect(kernel.getState().mechanical.pump.state).toBe('RUNNING');
    expect(kernel.getState().mechanical.derived.flowAvailable).toBe(true);
    expect(kernel.getState().mechanical.chiller.state).toBe('LOADED');
    expect(kernel.getState().mechanical.crah.state).toBe('COOLING_AVAILABLE');
    expect(kernel.getState().mechanical.derived.availableCoolingCapacityKw).toBe(800);
  });

  it('rejects a pump start without real Mechanical Distribution electrical power', () => {
    const kernel = createFacilityKernel();
    expect(
      kernel.dispatch({
        id: 'utility-loss',
        type: 'failure.set',
        failureId: 'utility-unavailable',
        active: true,
      }).accepted,
    ).toBe(true);
    const result = kernel.dispatch({
      id: 'pump-without-power',
      type: 'pump.command',
      action: 'start',
    });
    expect(result.accepted).toBe(false);
    expect(result.rejection?.code).toBe('power-unavailable');
    expect(kernel.getState().mechanical.pump.state).toBe('UNAVAILABLE');
  });

  it('uses simulation-time pump start and separates running from confirmed flow', () => {
    const kernel = createFacilityKernel();
    kernel.dispatch({ id: 'manual-stop', type: 'pump.command', action: 'stop' });
    kernel.dispatch({ id: 'manual-pump-start', type: 'pump.command', action: 'start' });
    step(kernel, 'pump-one-second', 1_000);
    expect(kernel.getState().mechanical.pump.state).toBe('STARTING');
    step(kernel, 'pump-running', 1_000);
    expect(kernel.getState().mechanical.pump.state).toBe('RUNNING');
    expect(kernel.getState().mechanical.pump.flowConfirmed).toBe(false);
    step(kernel, 'pump-flow-confirmation', 1_000);
    expect(kernel.getState().mechanical.pump.flowConfirmed).toBe(true);
  });

  it('keeps the fixed AUTO control-mode evidence and supports a false-running indication', () => {
    const kernel = createFacilityKernel();
    const result = kernel.dispatch({
      id: 'pump-auto-evidence',
      type: 'pump.command',
      action: 'start',
    });
    expect(result.evidence).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: 'pump-auto-control-mode', passed: true }),
      ]),
    );
    mechanicalFailure(kernel, 'pump-false-running', 'pump-false-running-indication');
    expect(kernel.getState().mechanical.pump.physicalState).not.toBe(
      kernel.getState().mechanical.pump.indicatedState,
    );
    expect(kernel.getState().alarms['pump-state-disagreement']?.active).toBe(true);
    mechanicalFailure(kernel, 'clear-pump-false-running', 'pump-false-running-indication', false);
    expect(kernel.getState().mechanical.pump.physicalState).toBe(
      kernel.getState().mechanical.pump.indicatedState,
    );
  });

  it('raises and clears a failed-pump-start alarm, and supports trip/reset', () => {
    const kernel = createFacilityKernel();
    mechanicalFailure(kernel, 'set-pump-fail', 'pump-failed-to-start');
    kernel.dispatch({ id: 'pump-start', type: 'pump.command', action: 'start' });
    step(kernel, 'pump-fail-due', mechanicalEngineering.pumpStartTimeoutMs);
    expect(kernel.getState().mechanical.pump.state).toBe('FAILED_TO_START');
    expect(kernel.getState().alarms['pump-failed-to-start']?.active).toBe(true);
    mechanicalFailure(kernel, 'clear-pump-fail', 'pump-failed-to-start', false);
    kernel.dispatch({ id: 'pump-trip', type: 'pump.command', action: 'trip' });
    expect(kernel.getState().mechanical.pump.state).toBe('TRIPPED');
    kernel.dispatch({ id: 'pump-reset', type: 'pump.command', action: 'reset' });
    expect(kernel.getState().mechanical.pump.state).toBe('STOPPED');
  });

  it('models pump electrical and control-power loss as independent blocking conditions', () => {
    const kernel = createFacilityKernel();
    mechanicalFailure(kernel, 'pump-feed-loss', 'pump-electrical-power-loss');
    const feedResult = kernel.dispatch({
      id: 'pump-no-feed',
      type: 'pump.command',
      action: 'start',
    });
    expect(feedResult.accepted).toBe(false);
    expect(kernel.getState().mechanical.pump.state).toBe('UNAVAILABLE');
    mechanicalFailure(kernel, 'clear-pump-feed-loss', 'pump-electrical-power-loss', false);
    mechanicalFailure(kernel, 'control-power-loss', 'mechanical-control-power-loss');
    const controlResult = kernel.dispatch({
      id: 'pump-no-control',
      type: 'pump.command',
      action: 'start',
    });
    expect(controlResult.accepted).toBe(false);
    expect(controlResult.rejection?.requiredCondition).toContain('control power');
  });

  it('runs the valve false-indication lifecycle through shared events and deterministic replay', () => {
    const kernel = createFacilityKernel();
    const baseline = kernel.getState().mechanical.valve;

    mechanicalFailure(kernel, 'activate-false-valve-indication', 'valve-false-indication');
    const active = kernel.getState();
    expect(active.failures['valve-false-indication'].active).toBe(true);
    expect(active.mechanical.valve.commandedPositionPercent).toBe(
      baseline.commandedPositionPercent,
    );
    expect(active.mechanical.valve.physicalPositionPercent).toBe(baseline.physicalPositionPercent);
    expect(active.mechanical.valve.indicatedPositionPercent).not.toBe(
      active.mechanical.valve.physicalPositionPercent,
    );
    expect(active.mechanical.valve.controllerObservedPositionPercent).toBe(
      active.mechanical.valve.physicalPositionPercent,
    );
    expect(active.alarms['valve-position-disagreement']?.active).toBe(true);
    expect(
      active.events.some(
        (event) =>
          event.type === 'failure.activated' && event.data.failureId === 'valve-false-indication',
      ),
    ).toBe(true);
    expect(
      active.events.some(
        (event) =>
          event.type === 'alarm.activated' && event.data.alarmId === 'valve-position-disagreement',
      ),
    ).toBe(true);
    expect(active.events.some((event) => event.type === 'domain.mechanical.state')).toBe(true);

    mechanicalFailure(kernel, 'clear-false-valve-indication', 'valve-false-indication', false);
    const cleared = kernel.getState();
    expect(cleared.mechanical.valve.indicatedPositionPercent).toBe(
      cleared.mechanical.valve.physicalPositionPercent,
    );
    expect(cleared.alarms['valve-position-disagreement']?.active).toBe(false);
    expect(
      cleared.events.some(
        (event) =>
          event.type === 'failure.cleared' && event.data.failureId === 'valve-false-indication',
      ),
    ).toBe(true);
    expect(
      cleared.events.some(
        (event) =>
          event.type === 'alarm.cleared' && event.data.alarmId === 'valve-position-disagreement',
      ),
    ).toBe(true);

    const replay = kernel.replay();
    expect(replay.checksum).toBe(kernel.checksum());
    expect(replay.events).toEqual(cleared.events);
  });

  it('resets a valve false indication and its stale alarm to the documented baseline', () => {
    const kernel = createFacilityKernel();
    mechanicalFailure(kernel, 'activate-false-valve-before-reset', 'valve-false-indication');
    expect(kernel.getState().alarms['valve-position-disagreement']?.active).toBe(true);

    expect(kernel.reset('reset-false-valve-indication').accepted).toBe(true);
    const reset = kernel.getState();
    expect(reset.failures['valve-false-indication'].active).toBe(false);
    expect(reset.alarms['valve-position-disagreement']?.active).toBe(false);
    expect(reset.mechanical.valve).toMatchObject({
      commandedPositionPercent: 100,
      physicalPositionPercent: 100,
      indicatedPositionPercent: 100,
      controllerObservedPositionPercent: 100,
    });
  });

  it('uses valve motion time and blocks flow when closed', () => {
    const kernel = createFacilityKernel();
    restoreMechanicalOperation(kernel);
    kernel.dispatch({ id: 'valve-close', type: 'valve.command', action: 'close' });
    expect(kernel.getState().mechanical.valve.commandedPositionPercent).toBe(0);
    expect(kernel.getState().mechanical.valve.physicalPositionPercent).toBe(100);
    step(kernel, 'valve-close-due', mechanicalEngineering.valveClosingDelayMs);
    expect(kernel.getState().mechanical.valve.physicalPositionPercent).toBe(0);
    expect(kernel.getState().mechanical.derived.flowAvailable).toBe(false);
  });

  it.each([
    ['valve-failed-open', 100],
    ['valve-failed-closed', 0],
  ] as const)(
    'applies %s physical behavior after a commanded valve motion',
    (failureId, expectedPosition) => {
      const kernel = createFacilityKernel();
      mechanicalFailure(kernel, `failure-${failureId}`, failureId);
      kernel.dispatch({
        id: `command-${failureId}`,
        type: 'valve.command',
        action: expectedPosition === 100 ? 'close' : 'open',
      });
      step(kernel, `due-${failureId}`, mechanicalEngineering.valveClosingDelayMs);
      expect(kernel.getState().mechanical.valve.physicalPositionPercent).toBe(expectedPosition);
    },
  );

  it('keeps a stuck valve at its last physical position and reports flow-switch loss separately', () => {
    const kernel = createFacilityKernel();
    restoreMechanicalOperation(kernel);
    kernel.dispatch({
      id: 'set-intermediate-valve',
      type: 'valve.command',
      action: 'set-position',
      positionPercent: 50,
    });
    step(kernel, 'intermediate-valve-due', mechanicalEngineering.valveClosingDelayMs);
    expect(kernel.getState().mechanical.valve.physicalPositionPercent).toBe(50);
    mechanicalFailure(kernel, 'stuck-valve', 'valve-stuck');
    kernel.dispatch({ id: 'close-stuck-valve', type: 'valve.command', action: 'close' });
    step(kernel, 'stuck-valve-due', mechanicalEngineering.valveClosingDelayMs);
    expect(kernel.getState().mechanical.valve.physicalPositionPercent).toBe(50);
    expect(kernel.getState().mechanical.derived.flowAvailable).toBe(true);
    mechanicalFailure(kernel, 'flow-switch-loss', 'flow-switch-failed');
    expect(kernel.getState().mechanical.pump.state).toBe('RUNNING');
    expect(kernel.getState().mechanical.derived.flowAvailable).toBe(false);
    expect(kernel.getState().alarms['loss-of-flow']?.active).toBe(true);
    expect(kernel.getState().alarms['flow-indication-disagreement']?.active).toBe(true);
  });

  it('prevents chiller availability without flow, then deterministically starts with confirmed flow', () => {
    const kernel = createFacilityKernel();
    kernel.dispatch({ id: 'chiller-without-flow', type: 'chiller.command', action: 'enable' });
    expect(kernel.getState().mechanical.chiller.state).toBe('WAITING_FOR_FLOW');
    restoreMechanicalOperation(kernel);
    expect(['AVAILABLE', 'LOADED']).toContain(kernel.getState().mechanical.chiller.state);
  });

  it('raises chiller failed-enable alarms and supports trip/reset after clearing the cause', () => {
    const kernel = createFacilityKernel();
    mechanicalFailure(kernel, 'chiller-enable-fail', 'chiller-failed-to-enable');
    restoreMechanicalOperation(kernel);
    expect(kernel.getState().mechanical.chiller.state).toBe('FAILED_TO_ENABLE');
    expect(kernel.getState().alarms['chiller-failed-to-enable']?.active).toBe(true);
    mechanicalFailure(kernel, 'clear-chiller-enable-fail', 'chiller-failed-to-enable', false);
    kernel.dispatch({ id: 'chiller-trip', type: 'chiller.command', action: 'trip' });
    expect(kernel.getState().mechanical.chiller.state).toBe('TRIPPED');
    kernel.dispatch({ id: 'chiller-reset', type: 'chiller.command', action: 'reset' });
    expect(kernel.getState().mechanical.chiller.state).toBe('DISABLED');
    expect(kernel.getState().alarms['chiller-failed-to-enable']?.active).toBe(false);
  });

  it('keeps CRAH airflow separate from cooling and reports fan failure', () => {
    const kernel = createFacilityKernel();
    kernel.dispatch({ id: 'crah-start', type: 'crah.command', action: 'start' });
    step(kernel, 'crah-airflow', mechanicalEngineering.crahFanStartDelayMs);
    expect(kernel.getState().mechanical.derived.crahAirflowAvailable).toBe(true);
    expect(kernel.getState().mechanical.derived.crahCoolingAvailable).toBe(false);
    mechanicalFailure(kernel, 'crah-failure', 'crah-fan-failed');
    expect(kernel.getState().mechanical.crah.state).toBe('AIRFLOW_FAILED');
    expect(kernel.getState().mechanical.derived.crahAirflowAvailable).toBe(false);
  });

  it('derates fixed cooling capacity and presents explicit LIMITED equipment states', () => {
    const kernel = createFacilityKernel();
    restoreMechanicalOperation(kernel);
    mechanicalFailure(kernel, 'capacity-derate', 'chiller-capacity-limited');
    expect(kernel.getState().mechanical.chiller.state).toBe('LIMITED');
    expect(kernel.getState().mechanical.crah.state).toBe('COOLING_LIMITED');
    expect(kernel.getState().mechanical.derived.availableCoolingCapacityKw).toBe(400);
    expect(kernel.getState().alarms['cooling-capacity-limited']?.active).toBe(true);
    mechanicalFailure(kernel, 'clear-capacity-derate', 'chiller-capacity-limited', false);
    expect(kernel.getState().mechanical.chiller.state).toBe('LOADED');
    expect(kernel.getState().mechanical.crah.state).toBe('COOLING_AVAILABLE');
    expect(kernel.getState().mechanical.derived.availableCoolingCapacityKw).toBe(800);
  });

  it('replays a failed mechanical restart with identical event order and checksum', () => {
    const kernel = createFacilityKernel();
    mechanicalFailure(kernel, 'replay-failure', 'chiller-failed-to-enable');
    restoreMechanicalOperation(kernel);
    const replay = kernel.replay();
    expect(replay.checksum).toBe(kernel.checksum());
    expect(replay.events.map((event) => event.type)).toEqual(
      kernel.getState().events.map((event) => event.type),
    );
    expect(kernel.getState().mechanical.chiller.state).toBe('FAILED_TO_ENABLE');
  });

  it('acknowledges a mechanical alarm and reaches timeout through the shared failure and event systems', () => {
    const kernel = createFacilityKernel();
    mechanicalFailure(kernel, 'restart-timeout', 'mechanical-restart-timeout');
    step(kernel, 'timeout-stabilize', 1_000);
    expect(kernel.getState().mechanical.controller.state).toBe('TIMEOUT');
    expect(kernel.getState().alarms['mechanical-automation-timeout']?.active).toBe(true);
    expect(
      kernel.dispatch({
        id: 'acknowledge-timeout',
        type: 'alarm.acknowledge',
        alarmId: 'mechanical-automation-timeout',
      }).accepted,
    ).toBe(true);
    expect(kernel.getState().alarms['mechanical-automation-timeout']?.acknowledged).toBe(true);
  });

  it('produces identical normal outputs and detects a mechanical oscillation through the shared guard', () => {
    const first = createFacilityKernel();
    const second = createFacilityKernel();
    restoreMechanicalOperation(first);
    restoreMechanicalOperation(second);
    expect(first.getState().mechanical.derived).toEqual(second.getState().mechanical.derived);
    expect(first.checksum()).toBe(second.checksum());
    const oscillating = createMechanicalOscillationFixture();
    const result = oscillating.dispatch({ id: 'mechanical-oscillate', type: 'runtime.stabilize' });
    expect(result.stabilization?.status).toBe('oscillation');
  });
});
