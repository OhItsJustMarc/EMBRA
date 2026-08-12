import {
  createMvp02MechanicalKernel,
  mvp02MechanicalAlarmRecovery,
  mvp02MechanicalFailureIds,
  type Mvp02MechanicalSensorMode,
} from '@/mechanical';

function step(
  kernel: ReturnType<typeof createMvp02MechanicalKernel>,
  id: string,
  durationMs: number,
) {
  expect(kernel.dispatch({ id, type: 'clock.step', durationMs }).accepted).toBe(true);
}

function failure(
  kernel: ReturnType<typeof createMvp02MechanicalKernel>,
  id: string,
  failureId: string,
  active = true,
  correlationId?: string,
) {
  expect(
    kernel.dispatch({
      id,
      ...(correlationId === undefined ? {} : { correlationId }),
      type: active ? 'failure.activate' : 'failure.clear',
      failureId,
    }).accepted,
  ).toBe(true);
}

describe('MVP 0.2D mechanical controls on the shared kernel', () => {
  it('initializes the frozen normal lead/lag posture without React', () => {
    expect(globalThis.document).toBeUndefined();
    const state = createMvp02MechanicalKernel().getState();
    expect(state.controller).toMatchObject({
      state: 'NORMAL',
      leadPumpId: 'CHWP-1',
      leadChillerId: 'CHILLER-1',
    });
    expect(state.pumps['CHWP-1'].state).toBe('RUNNING');
    expect(state.chillers['CHILLER-1'].state).toBe('RUNNING');
    expect(state.crahs['CRAH-1'].airflowProven && state.crahs['CRAH-2'].airflowProven).toBe(true);
  });

  it('uses shared simulation time for VFD ramp/flow proof and rejects a second chiller without its second pump', () => {
    const kernel = createMvp02MechanicalKernel();
    expect(
      kernel.dispatch({
        id: 'early-ch2',
        type: 'mvp02.mechanical.command',
        action: 'CHILLER_START',
        equipmentId: 'CHILLER-2',
      }).rejection?.code,
    ).toBe('INSUFFICIENT_SYSTEM_FLOW');
    expect(
      kernel.dispatch({
        id: 'start-p2',
        type: 'mvp02.mechanical.command',
        action: 'PUMP_START',
        equipmentId: 'CHWP-2',
      }).accepted,
    ).toBe(true);
    step(kernel, 'prove-p2', 3_000);
    expect(kernel.getState().pumps['CHWP-2']).toMatchObject({ state: 'RUNNING', flowProven: true });
    expect(
      kernel.dispatch({
        id: 'start-ch2',
        type: 'mvp02.mechanical.command',
        action: 'CHILLER_START',
        equipmentId: 'CHILLER-2',
      }).accepted,
    ).toBe(true);
    step(kernel, 'start-ch2-due', 15_000);
    expect(kernel.getState().chillers['CHILLER-2'].state).toBe('RUNNING');
  });

  it('keeps rejected starts, accepted failed starts, and running trips distinct', () => {
    const kernel = createMvp02MechanicalKernel();
    failure(kernel, 'failed-start-cause', 'pump:CHWP-2:failed-start');
    expect(
      kernel.dispatch({
        id: 'failed-start',
        type: 'mvp02.mechanical.command',
        action: 'PUMP_START',
        equipmentId: 'CHWP-2',
      }).accepted,
    ).toBe(true);
    expect(kernel.getState().pumps['CHWP-2'].state).toBe('STARTING');
    step(kernel, 'failed-start-timeout', 3_000);
    expect(kernel.getState().pumps['CHWP-2'].state).toBe('FAILED_TO_START');
    failure(kernel, 'running-trip', 'pump:CHWP-1:trip');
    expect(kernel.getState().pumps['CHWP-1'].state).toBe('TRIPPED');
  });

  it('uses common-loop lag-pump failover to preserve Chiller-1 and does not auto-fail back', () => {
    const kernel = createMvp02MechanicalKernel();
    failure(kernel, 'lead-pump-trip', 'pump:CHWP-1:trip', true, 'pump-root');
    step(kernel, 'lag-pump-flow', 3_000);
    expect(kernel.getState().pumps['CHWP-2'].flowProven).toBe(true);
    expect(kernel.getState()).toMatchObject({
      controller: { leadPumpId: 'CHWP-2' },
      chillers: { 'CHILLER-1': { state: 'RUNNING' } },
    });
    failure(kernel, 'clear-lead-trip', 'pump:CHWP-1:trip', false);
    expect(kernel.getState().controller.leadPumpId).toBe('CHWP-2');
  });

  it('models bypass failures and CWP-derived Chiller-1 protection with Chiller-2 recovery', () => {
    const kernel = createMvp02MechanicalKernel();
    failure(kernel, 'bypass-open', 'bypass:stuck-open');
    expect(kernel.getState().bypass.physicalPositionPercent).toBe(100);
    failure(kernel, 'bypass-open-clear', 'bypass:stuck-open', false);
    failure(kernel, 'bypass-closed', 'bypass:stuck-closed');
    expect(kernel.getState().bypass.physicalPositionPercent).toBe(0);
    failure(kernel, 'bypass-closed-clear', 'bypass:stuck-closed', false);
    failure(kernel, 'cwp-cause', 'cwp:failed', true, 'cwp-root');
    step(kernel, 'condenser-trip', 5_000);
    expect(kernel.getState().chillers['CHILLER-1']).toMatchObject({
      state: 'TRIPPED',
      tripLatched: true,
    });
    expect(kernel.getState().pumps['CHWP-2'].state).toBe('STARTING');
    step(kernel, 'lag-pump-proves-before-chiller-start', 3_000);
    expect(kernel.getState().chillers['CHILLER-2'].state).toBe('STARTING');
  });

  it('derates CT-fan loss before high-condenser trip and preserves Chiller-2 circuit degradation', () => {
    const kernel = createMvp02MechanicalKernel();
    failure(kernel, 'ct-fan', 'ct-fan:failed');
    step(kernel, 'derated', 14_000);
    expect(kernel.getState().chillers['CHILLER-1']).toMatchObject({
      state: 'RUNNING',
      capacityKw: 520,
    });
    step(kernel, 'high-high', 11_000);
    expect(kernel.getState().chillers['CHILLER-1'].state).toBe('TRIPPED');
    failure(kernel, 'circuit-failure', 'chiller2:circuit-2b:failed');
    expect(kernel.getState().chillers['CHILLER-2'].capacityKw).toBe(325);
  });

  it('uses deterministic ambient warning/trip and separates CRAH airflow from PICV cooling capability', () => {
    const kernel = createMvp02MechanicalKernel();
    kernel.dispatch({
      id: 'ambient-warning',
      type: 'mvp02.mechanical.command',
      action: 'SET_AMBIENT',
      value: 115,
    });
    step(kernel, 'ambient-warning-delay', 10_000);
    expect(kernel.getState().alarms['mechanical-ambient-warning']?.active).toBe(true);
    kernel.dispatch({
      id: 'ambient-trip',
      type: 'mvp02.mechanical.command',
      action: 'SET_AMBIENT',
      value: 131,
    });
    step(kernel, 'ambient-trip-delay', 30_000);
    expect(kernel.getState().chillers['CHILLER-2'].state).toBe('TRIPPED');
    failure(kernel, 'crah-fan', 'crah:CRAH-1:fan-failed');
    failure(kernel, 'picv', 'crah:CRAH-2:picv-stuck-partial');
    expect(kernel.getState().crahs['CRAH-1'].state).toBe('AIRFLOW_FAILED');
    expect(kernel.getState().chillers['CHILLER-2'].state).toBe('TRIPPED');
    expect(kernel.getState().crahs['CRAH-2']).toMatchObject({
      actualAirflowCfm: 94800,
      state: 'COOLING_LIMITED',
      deliveredCoolingKw: 250,
    });
  });

  it('uses simulation-time staging and 120-second stable destaging with post-flow', () => {
    const kernel = createMvp02MechanicalKernel();
    kernel.dispatch({
      id: 'start-p2',
      type: 'mvp02.mechanical.command',
      action: 'PUMP_START',
      equipmentId: 'CHWP-2',
    });
    step(kernel, 'p2-proof', 3_000);
    kernel.dispatch({
      id: 'start-ch2',
      type: 'mvp02.mechanical.command',
      action: 'CHILLER_START',
      equipmentId: 'CHILLER-2',
    });
    step(kernel, 'ch2-running', 15_000);
    kernel.dispatch({
      id: 'lower-demand',
      type: 'mvp02.mechanical.command',
      action: 'SET_DEMAND',
      value: 600,
    });
    kernel.dispatch({
      id: 'good-chws',
      type: 'mvp02.mechanical.command',
      action: 'SET_CHWS',
      value: 45,
    });
    step(kernel, 'destage-stable', 120_000);
    expect(kernel.getState().chillers['CHILLER-2'].state).toBe('STOPPING');
    step(kernel, 'post-flow', 30_000);
    expect(kernel.getState().chillers['CHILLER-2'].state).toBe('DISABLED');
  });

  it('handles critical and supervisory instrumentation, acknowledgement, clear-vs-reset, correlation, reset, and replay', () => {
    const kernel = createMvp02MechanicalKernel();
    kernel.dispatch({
      id: 'stop-one',
      type: 'mvp02.mechanical.command',
      action: 'CHILLER_STOP',
      equipmentId: 'CHILLER-1',
    });
    kernel.dispatch({
      id: 'proof-failed',
      type: 'mvp02.mechanical.command',
      action: 'SET_INSTRUMENT',
      equipmentId: 'evap-flow',
      value: 'FAILED',
    });
    expect(
      kernel.dispatch({
        id: 'blocked',
        type: 'mvp02.mechanical.command',
        action: 'CHILLER_START',
        equipmentId: 'CHILLER-1',
      }).rejection?.code,
    ).toBe('FLOW_NOT_PROVEN');
    kernel.dispatch({
      id: 'supervisory-failed',
      type: 'mvp02.mechanical.command',
      action: 'SET_INSTRUMENT',
      equipmentId: 'remote-dp',
      value: 'FAILED',
    });
    expect(kernel.getState().alarms['mechanical-instrument']?.active).toBe(true);
    failure(kernel, 'first-out', 'cwp:failed', true, 'root-cwp');
    step(kernel, 'trip', 5_000);
    expect(kernel.getState().firstOut).toEqual({
      failureId: 'cwp:failed',
      correlationId: 'root-cwp',
    });
    kernel.dispatch({ id: 'ack', type: 'alarm.acknowledge', alarmId: 'mechanical-chiller-trip' });
    failure(kernel, 'clear', 'cwp:failed', false);
    expect(kernel.getState().chillers['CHILLER-1'].tripLatched).toBe(true);
    expect(kernel.replay().checksum).toBe(kernel.checksum());
    kernel.reset('reset');
    expect(kernel.getState().controller.leadPumpId).toBe('CHWP-1');
  });

  it('models basin low and low-low independently from makeup availability, then protects the condenser train on the frozen timers', () => {
    const kernel = createMvp02MechanicalKernel();
    failure(kernel, 'makeup-off', 'makeup:unavailable', true, 'basin-root');
    kernel.dispatch({
      id: 'basin-low',
      type: 'mvp02.mechanical.command',
      action: 'SET_BASIN',
      value: 29,
    });
    step(kernel, 'low-warning', 10_000);
    expect(kernel.getState().condenser).toMatchObject({
      makeupAvailable: false,
      lowBasinWarning: true,
      lowLowBasinTrip: false,
    });
    kernel.dispatch({
      id: 'basin-low-low',
      type: 'mvp02.mechanical.command',
      action: 'SET_BASIN',
      value: 14,
    });
    step(kernel, 'low-low-trip', 5_000);
    expect(kernel.getState().condenser).toMatchObject({
      lowLowBasinTrip: true,
      cwpState: 'TRIPPED',
    });
    expect(kernel.getState().alarms['mechanical-basin-low-low']?.active).toBe(true);
  });

  it('keeps physical truth separate from stale, forced, suspect, and failed sensor observations without random noise', () => {
    const kernel = createMvp02MechanicalKernel();
    const initialFlow = kernel.getState().sensorValues['evap-flow']!.observed;
    failure(kernel, 'flow-stale', 'sensor:evap-flow:stale');
    failure(kernel, 'pump-loss', 'pump:CHWP-1:trip');
    step(kernel, 'flow-change', 3_000);
    const staleFlow = kernel.getState().sensorValues['evap-flow']!;
    expect(staleFlow.truth).not.toBe(initialFlow);
    expect(staleFlow).toMatchObject({
      observed: initialFlow,
      quality: 'STALE',
      activeFailureMode: 'STALE',
    });
    failure(kernel, 'flow-stale-clear', 'sensor:evap-flow:stale', false);
    failure(kernel, 'flow-forced', 'sensor:evap-flow:forced');
    expect(kernel.getState().sensorValues['evap-flow']!.quality).toBe('FORCED');
    failure(kernel, 'dp-suspect', 'sensor:remote-dp:suspect');
    expect(kernel.getState().controller.supervisoryDegraded).toBe(true);
    failure(kernel, 'dp-suspect-clear', 'sensor:remote-dp:suspect', false);
    failure(kernel, 'flow-dropout', 'sensor:evap-flow:failed');
    expect(kernel.getState().sensorValues['evap-flow']).toMatchObject({
      quality: 'FAILED',
      observed: 0,
    });
  });

  it('raises and clears a PICV disagreement only after the frozen five-second stable mismatch timer', () => {
    const kernel = createMvp02MechanicalKernel();
    failure(kernel, 'picv-indication', 'crah:CRAH-1:picv-false-indication');
    expect(kernel.getState().crahs['CRAH-1']).toMatchObject({
      commandedValvePercent: 49,
      physicalValvePercent: 49,
      indicatedValvePercent: 79,
      controllerObservedValvePercent: 79,
      valveDisagreementActive: false,
    });
    step(kernel, 'before-threshold', 4_999);
    expect(kernel.getState().alarms['mechanical-valve-disagreement']?.active).toBe(false);
    step(kernel, 'at-threshold', 1);
    expect(kernel.getState().alarms['mechanical-valve-disagreement']?.active).toBe(true);
    failure(kernel, 'picv-indication-clear', 'crah:CRAH-1:picv-false-indication', false);
    expect(kernel.getState().crahs['CRAH-1']).toMatchObject({
      physicalValvePercent: 49,
      indicatedValvePercent: 49,
      valveDisagreementActive: false,
    });
    expect(kernel.getState().alarms['mechanical-valve-disagreement']?.active).toBe(false);
  });

  it('keeps pump commanded, physical, indicated, and observed state distinct and delays the condenser warning by its frozen timer', () => {
    const kernel = createMvp02MechanicalKernel();
    failure(kernel, 'false-pump-running', 'pump:CHWP-1:false-running-indication');
    expect(kernel.getState().pumps['CHWP-1']).toMatchObject({
      commandedRunning: true,
      physicalRunning: true,
      indicatedRunning: false,
      controllerObservedRunning: false,
    });
    failure(kernel, 'ct-fan-loss-for-warning', 'ct-fan:failed');
    step(kernel, 'before-condenser-warning', 9_999);
    expect(kernel.getState().alarms['mechanical-condenser-warning']?.active).toBe(false);
    step(kernel, 'at-condenser-warning', 1);
    expect(kernel.getState().alarms['mechanical-condenser-warning']?.active).toBe(true);
  });

  it('distinguishes accepted chiller failed-start from rejected chiller start and a later latched running trip', () => {
    const kernel = createMvp02MechanicalKernel();
    expect(
      kernel.dispatch({
        id: 'start-p2-for-failed-start',
        type: 'mvp02.mechanical.command',
        action: 'PUMP_START',
        equipmentId: 'CHWP-2',
      }).accepted,
    ).toBe(true);
    step(kernel, 'prove-p2-for-failed-start', 3_000);
    failure(kernel, 'chiller-failed-start-cause', 'chiller:CHILLER-2:failed-start');
    expect(
      kernel.dispatch({
        id: 'chiller-failed-start',
        type: 'mvp02.mechanical.command',
        action: 'CHILLER_START',
        equipmentId: 'CHILLER-2',
      }).accepted,
    ).toBe(true);
    expect(kernel.getState().chillers['CHILLER-2'].state).toBe('STARTING');
    step(kernel, 'chiller-failed-start-timeout', 20_000);
    expect(kernel.getState().chillers['CHILLER-2'].state).toBe('FAILED_TO_START');
    expect(
      kernel.dispatch({
        id: 'bad-chiller-start',
        type: 'mvp02.mechanical.command',
        action: 'CHILLER_START',
        equipmentId: 'unknown',
      }).rejection?.code,
    ).toBe('invalid-command');
    failure(kernel, 'cwp-trip-cause', 'cwp:failed');
    step(kernel, 'chiller-running-trip', 5_000);
    expect(kernel.getState().chillers['CHILLER-1']).toMatchObject({
      state: 'TRIPPED',
      lockout: true,
    });
    expect(
      kernel.dispatch({
        id: 'unsafe-reset',
        type: 'mvp02.mechanical.command',
        action: 'CHILLER_RESET',
        equipmentId: 'CHILLER-1',
      }).rejection?.code,
    ).toBe('INTERLOCK_ACTIVE');
  });

  it('keeps ACK, clear failure, and safe manual reset as distinct shared-kernel operations', () => {
    const kernel = createMvp02MechanicalKernel();
    failure(kernel, 'pump-trip-cause', 'pump:CHWP-1:trip');
    expect(
      kernel.dispatch({
        id: 'ack-pump',
        type: 'alarm.acknowledge',
        alarmId: 'mechanical-pump-trip',
      }).accepted,
    ).toBe(true);
    expect(kernel.getState().pumps['CHWP-1'].tripLatched).toBe(true);
    failure(kernel, 'pump-trip-clear', 'pump:CHWP-1:trip', false);
    expect(kernel.getState().pumps['CHWP-1'].tripLatched).toBe(true);
    expect(
      kernel.dispatch({
        id: 'pump-safe-reset',
        type: 'mvp02.mechanical.command',
        action: 'PUMP_RESET',
        equipmentId: 'CHWP-1',
      }).accepted,
    ).toBe(true);
    expect(kernel.getState().pumps['CHWP-1']).toMatchObject({
      state: 'STOPPED',
      tripLatched: false,
    });
  });

  it('preserves CWP first-out correlation while rationalizing its consequential chiller-trip alarm and keeps a second cause independent', () => {
    const kernel = createMvp02MechanicalKernel();
    failure(kernel, 'cwp-root', 'cwp:failed', true, 'cwp-root-correlation');
    failure(kernel, 'independent-fan', 'crah:CRAH-2:fan-failed', true, 'crah-root-correlation');
    step(kernel, 'cwp-chain', 5_000);
    expect(kernel.getState().firstOut).toEqual({
      failureId: 'cwp:failed',
      correlationId: 'cwp-root-correlation',
    });
    expect(kernel.getState().alarms['mechanical-chiller-trip']?.active).toBe(false);
    const failures = kernel
      .getState()
      .events.filter((event) => event.type === 'failure.activated')
      .map((event) => event.correlationId);
    expect(failures).toEqual(
      expect.arrayContaining(['cwp-root-correlation', 'crah-root-correlation']),
    );
  });

  it('uses deterministic replay and canonical reset across a timed mechanical failure sequence', () => {
    const kernel = createMvp02MechanicalKernel();
    const baseline = kernel.createSnapshot();
    failure(kernel, 'replay-pump-trip', 'pump:CHWP-1:trip', true, 'replay-root');
    step(kernel, 'replay-lag-flow', 3_000);
    const checksum = kernel.checksum();
    const eventOrder = kernel.getState().events.map((event) => event.type);
    expect(kernel.replay().checksum).toBe(checksum);
    expect(kernel.replay().state.events.map((event) => event.type)).toEqual(eventOrder);
    kernel.restoreSnapshot(baseline, 'restore-baseline');
    kernel.reset('canonical-reset');
    expect(kernel.getState()).toMatchObject({
      controller: { leadPumpId: 'CHWP-1', leadChillerId: 'CHILLER-1' },
      condenser: { basinLevelPercent: 100, makeupAvailable: true, lowLowBasinTrip: false },
      failures: {},
    });
  });

  it('models isolation valves with separate commanded, physical, indicated, and observed positions plus protected close interlocks', () => {
    const kernel = createMvp02MechanicalKernel();
    expect(
      kernel.dispatch({
        id: 'blocked-live-close',
        type: 'mvp02.mechanical.command',
        action: 'ISOLATION_VALVE_CLOSE',
        equipmentId: 'CHILLER-1-EVAP-ISO-IN',
      }).rejection?.code,
    ).toBe('INTERLOCK_ACTIVE');
    kernel.dispatch({
      id: 'stop-ch1-for-valve',
      type: 'mvp02.mechanical.command',
      action: 'CHILLER_STOP',
      equipmentId: 'CHILLER-1',
    });
    expect(
      kernel.dispatch({
        id: 'blocked-post-flow-close',
        type: 'mvp02.mechanical.command',
        action: 'ISOLATION_VALVE_CLOSE',
        equipmentId: 'CHILLER-1-EVAP-ISO-IN',
      }).rejection?.code,
    ).toBe('INTERLOCK_ACTIVE');
    step(kernel, 'complete-ch1-post-flow', 30_000);
    expect(
      kernel.dispatch({
        id: 'close-evap-in',
        type: 'mvp02.mechanical.command',
        action: 'ISOLATION_VALVE_CLOSE',
        equipmentId: 'CHILLER-1-EVAP-ISO-IN',
      }).accepted,
    ).toBe(true);
    expect(kernel.getState().isolationValves['CHILLER-1-EVAP-ISO-IN']).toMatchObject({
      commandedPosition: 'CLOSED',
      physicalPosition: 'CLOSING',
    });
    step(kernel, 'complete-evap-in-close-motion', 1);
    expect(kernel.getState().isolationValves['CHILLER-1-EVAP-ISO-IN']).toMatchObject({
      commandedPosition: 'CLOSED',
      physicalPosition: 'CLOSED',
      indicatedPosition: 'CLOSED',
      controllerObservedPosition: 'CLOSED',
    });
    expect(
      kernel.dispatch({
        id: 'blocked-isolation-start',
        type: 'mvp02.mechanical.command',
        action: 'CHILLER_START',
        equipmentId: 'CHILLER-1',
      }).rejection?.code,
    ).toBe('VALVE_NOT_OPEN');
    failure(kernel, 'false-isolation-indication', 'valve:CHILLER-1-EVAP-ISO-IN:false-indication');
    expect(kernel.getState().isolationValves['CHILLER-1-EVAP-ISO-IN']).toMatchObject({
      physicalPosition: 'CLOSED',
      indicatedPosition: 'OPEN',
      controllerObservedPosition: 'OPEN',
      positionDisagreement: true,
    });
    expect(kernel.getState().alarms['mechanical-isolation-valve-disagreement']?.active).toBe(true);
    failure(
      kernel,
      'clear-false-isolation-indication',
      'valve:CHILLER-1-EVAP-ISO-IN:false-indication',
      false,
    );
    failure(kernel, 'isolation-control-power', 'valve:CHILLER-1-EVAP-ISO-IN:control-power-loss');
    expect(
      kernel.dispatch({
        id: 'control-power-rejected',
        type: 'mvp02.mechanical.command',
        action: 'ISOLATION_VALVE_OPEN',
        equipmentId: 'CHILLER-1-EVAP-ISO-IN',
      }).rejection?.code,
    ).toBe('CONTROL_POWER_UNAVAILABLE');
    expect(
      kernel.dispatch({
        id: 'blocked-running-crah-isolation',
        type: 'mvp02.mechanical.command',
        action: 'ISOLATION_VALVE_CLOSE',
        equipmentId: 'CRAH-1-ISOLATION',
      }).rejection?.code,
    ).toBe('INTERLOCK_ACTIVE');

    const valveFailureKernel = createMvp02MechanicalKernel();
    expect(
      (
        [
          'CHILLER-1-EVAP-ISO-IN',
          'CHILLER-1-EVAP-ISO-OUT',
          'CHILLER-2-EVAP-ISO-IN',
          'CHILLER-2-EVAP-ISO-OUT',
          'CHILLER-1-COND-ISO-IN',
          'CHILLER-1-COND-ISO-OUT',
          'CRAH-1-ISOLATION',
          'CRAH-2-ISOLATION',
        ] as const
      ).every(
        (id) => valveFailureKernel.getState().isolationValves[id].physicalPosition === 'OPEN',
      ),
    ).toBe(true);
    failure(valveFailureKernel, 'stuck-closed-valve', 'valve:CHILLER-2-EVAP-ISO-IN:stuck-closed');
    expect(
      valveFailureKernel.getState().isolationValves['CHILLER-2-EVAP-ISO-IN'].physicalPosition,
    ).toBe('CLOSED');
    failure(
      valveFailureKernel,
      'clear-stuck-closed-valve',
      'valve:CHILLER-2-EVAP-ISO-IN:stuck-closed',
      false,
    );
    failure(valveFailureKernel, 'stuck-open-valve', 'valve:CHILLER-2-EVAP-ISO-IN:stuck-open');
    valveFailureKernel.dispatch({
      id: 'close-stuck-open-valve',
      type: 'mvp02.mechanical.command',
      action: 'ISOLATION_VALVE_CLOSE',
      equipmentId: 'CHILLER-2-EVAP-ISO-IN',
    });
    step(valveFailureKernel, 'stuck-open-motion', 1);
    expect(
      valveFailureKernel.getState().isolationValves['CHILLER-2-EVAP-ISO-IN'].physicalPosition,
    ).toBe('OPEN');
    failure(
      valveFailureKernel,
      'clear-stuck-open-valve',
      'valve:CHILLER-2-EVAP-ISO-IN:stuck-open',
      false,
    );
    failure(valveFailureKernel, 'failed-motion-valve', 'valve:CHILLER-2-EVAP-ISO-IN:failed-motion');
    valveFailureKernel.dispatch({
      id: 'close-failed-motion-valve',
      type: 'mvp02.mechanical.command',
      action: 'ISOLATION_VALVE_CLOSE',
      equipmentId: 'CHILLER-2-EVAP-ISO-IN',
    });
    step(valveFailureKernel, 'failed-motion-elapsed', 1);
    expect(
      valveFailureKernel.getState().isolationValves['CHILLER-2-EVAP-ISO-IN'].physicalPosition,
    ).toBe('CLOSING');
  });

  it('applies every configured deterministic sensor observation form without random normal noise', () => {
    const kernel = createMvp02MechanicalKernel();
    const configure = (
      id: string,
      value: { mode: Mvp02MechanicalSensorMode; value?: number; bias?: number },
    ) =>
      kernel.dispatch({
        id,
        type: 'mvp02.mechanical.command',
        action: 'SET_SENSOR_MODE',
        equipmentId: 'remote-dp',
        value,
      });
    expect(configure('forced', { mode: 'FORCED', value: 18 }).accepted).toBe(true);
    expect(kernel.getState().sensorValues['remote-dp']).toMatchObject({
      observed: 18,
      configuredValue: 18,
      activeFailureMode: 'FORCED',
    });
    configure('stuck-high', { mode: 'STUCK_HIGH', value: 25 });
    expect(kernel.getState().sensorValues['remote-dp']).toMatchObject({
      observed: 25,
      activeFailureMode: 'STUCK_HIGH',
    });
    configure('stuck-low', { mode: 'STUCK_LOW', value: 0 });
    expect(kernel.getState().sensorValues['remote-dp']).toMatchObject({
      observed: 0,
      activeFailureMode: 'STUCK_LOW',
    });
    configure('bias', { mode: 'BIAS', bias: 2 });
    expect(kernel.getState().sensorValues['remote-dp']).toMatchObject({
      truth: 12,
      observed: 14,
      configuredBias: 2,
      activeFailureMode: 'BIAS',
    });
    configure('stale', { mode: 'STALE' });
    expect(kernel.getState().sensorValues['remote-dp']?.activeFailureMode).toBe('STALE');
    configure('dropout', { mode: 'DROPOUT' });
    expect(kernel.getState().sensorValues['remote-dp']).toMatchObject({
      observed: 0,
      quality: 'FAILED',
      activeFailureMode: 'DROPOUT',
    });
  });

  it('uses the frozen airflow-proof interval before protecting a running CRAH and starts peer takeover without inventing a physical fan loss', () => {
    const kernel = createMvp02MechanicalKernel();
    failure(kernel, 'airflow-proof-loss', 'sensor:crah-airflow:failed', true, 'airflow-proof-root');
    step(kernel, 'before-airflow-protection', 2_999);
    expect(kernel.getState().crahs['CRAH-1']).toMatchObject({
      state: 'RUNNING',
      actualAirflowCfm: 47_400,
      deliveredCoolingKw: 300,
    });
    step(kernel, 'at-airflow-protection', 1);
    expect(kernel.getState().crahs['CRAH-1']).toMatchObject({
      state: 'AIRFLOW_FAILED',
      actualAirflowCfm: 47_400,
      deliveredCoolingKw: 0,
    });
    expect(kernel.getState().crahs['CRAH-2']).toMatchObject({
      actualAirflowCfm: 94_800,
      deliveredCoolingKw: 600,
    });
  });

  it('destages Chiller-2 Circuit 2B only after the frozen 60-second sub-250 kW interval and resets the timer on demand recovery', () => {
    const kernel = createMvp02MechanicalKernel();
    kernel.dispatch({
      id: 'circuit-start-p2',
      type: 'mvp02.mechanical.command',
      action: 'PUMP_START',
      equipmentId: 'CHWP-2',
    });
    step(kernel, 'circuit-p2-proof', 3_000);
    kernel.dispatch({
      id: 'circuit-start-ch2',
      type: 'mvp02.mechanical.command',
      action: 'CHILLER_START',
      equipmentId: 'CHILLER-2',
    });
    step(kernel, 'circuit-ch2-running', 15_000);
    expect(kernel.getState().chillers['CHILLER-2'].circuit2B).toBe('RUNNING');
    kernel.dispatch({
      id: 'below-destage',
      type: 'mvp02.mechanical.command',
      action: 'SET_DEMAND',
      value: 249,
    });
    step(kernel, 'circuit-before-destage', 59_999);
    expect(kernel.getState().chillers['CHILLER-2'].circuit2B).toBe('RUNNING');
    step(kernel, 'circuit-at-destage', 1);
    expect(kernel.getState().chillers['CHILLER-2']).toMatchObject({
      circuit2A: 'RUNNING',
      circuit2B: 'STOPPED',
      capacityKw: 325,
    });
    kernel.dispatch({
      id: 'demand-recover',
      type: 'mvp02.mechanical.command',
      action: 'SET_DEMAND',
      value: 301,
    });
    step(kernel, 'circuit-restage', 10_000);
    kernel.dispatch({
      id: 'below-reset',
      type: 'mvp02.mechanical.command',
      action: 'SET_DEMAND',
      value: 249,
    });
    step(kernel, 'circuit-half-timer', 30_000);
    kernel.dispatch({
      id: 'timer-reset-demand',
      type: 'mvp02.mechanical.command',
      action: 'SET_DEMAND',
      value: 250,
    });
    step(kernel, 'circuit-reset-elapsed', 30_000);
    expect(kernel.getState().chillers['CHILLER-2'].circuit2B).toBe('RUNNING');
  });

  it('records recovery classes separately from acknowledgement and drives auto-clear, condition recovery, and manual-reset alarm behavior', () => {
    expect(mvp02MechanicalAlarmRecovery).toMatchObject({
      'mechanical-ambient-warning': 'AUTO_CLEAR',
      'mechanical-crah-airflow': 'CONDITION_RECOVERY',
      'mechanical-chiller-trip': 'LATCHED_MANUAL_RESET',
    });
    const kernel = createMvp02MechanicalKernel();
    kernel.dispatch({
      id: 'ambient-rise',
      type: 'mvp02.mechanical.command',
      action: 'SET_AMBIENT',
      value: 115,
    });
    expect(kernel.getState().alarms['mechanical-ambient-warning']?.active).toBe(true);
    kernel.dispatch({
      id: 'ambient-clear',
      type: 'mvp02.mechanical.command',
      action: 'SET_AMBIENT',
      value: 95,
    });
    expect(kernel.getState().alarms['mechanical-ambient-warning']?.active).toBe(false);
    failure(kernel, 'crah-condition', 'crah:CRAH-1:fan-failed');
    expect(kernel.getState().alarms['mechanical-crah-airflow']?.active).toBe(true);
    failure(kernel, 'crah-condition-clear', 'crah:CRAH-1:fan-failed', false);
    expect(kernel.getState().alarms['mechanical-crah-airflow']?.active).toBe(false);
    failure(kernel, 'internal-trip', 'chiller:CHILLER-1:internal-trip');
    expect(kernel.getState().alarms['mechanical-chiller-trip']?.active).toBe(true);
    expect(kernel.getState().chillers['CHILLER-1'].tripLatched).toBe(true);
    failure(kernel, 'internal-trip-clear', 'chiller:CHILLER-1:internal-trip', false);
    expect(kernel.getState().alarms['mechanical-chiller-trip']?.active).toBe(true);
    expect(
      kernel.dispatch({
        id: 'manual-reset-trip',
        type: 'mvp02.mechanical.command',
        action: 'CHILLER_RESET',
        equipmentId: 'CHILLER-1',
      }).accepted,
    ).toBe(true);
    expect(kernel.getState().alarms['mechanical-chiller-trip']?.active).toBe(false);
  });

  it('retains initiating correlation through timed CWP consequences while preserving an independent concurrent failure correlation', () => {
    const kernel = createMvp02MechanicalKernel();
    failure(kernel, 'timed-cwp-root', 'cwp:trip', true, 'MECH-X');
    failure(kernel, 'timed-independent-root', 'crah:CRAH-2:fan-failed', true, 'MECH-Y');
    step(kernel, 'timed-cwp-consequences', 5_000);
    const cwpTripEvents = kernel
      .getState()
      .events.filter(
        (event) =>
          event.type === 'domain.mvp02-mechanical.control' &&
          String(event.data.kind) === 'chiller-tripped',
      );
    expect(cwpTripEvents.map((event) => event.correlationId)).toEqual(['MECH-X']);
    step(kernel, 'lag-pump-proves-for-scheduled-chiller', 3_000);
    const events = kernel.getState().events;
    expect(
      events
        .filter(
          (event) =>
            event.type === 'domain.mvp02-mechanical.control' &&
            String(event.data.kind) === 'chiller-start-requested',
        )
        .map((event) => event.correlationId),
    ).toEqual(expect.arrayContaining(['MECH-X']));
    expect(
      events.find(
        (event) =>
          event.type === 'scheduler.scheduled' &&
          String((event.data.item as { id?: string }).id).startsWith(
            'mvp02-mech:auto-chiller:CHILLER-2:',
          ),
      )?.correlationId,
    ).toBe('MECH-X');
    step(kernel, 'scheduled-lag-chiller-start', 15_000);
    expect(
      kernel
        .getState()
        .events.find(
          (event) =>
            event.type === 'scheduler.executed' &&
            String(event.data.scheduleId).startsWith('mvp02-mech:auto-chiller:CHILLER-2:'),
        )?.correlationId,
    ).toBe('MECH-X');
    expect(
      events.find(
        (event) =>
          event.type === 'alarm.activated' && event.data.alarmId === 'mechanical-crah-airflow',
      )?.correlationId,
    ).toBe('MECH-Y');
  });

  it('validates every registered 0.2D initiating cause and gives each representative asset or sensor a deterministic consequence', () => {
    for (const failureId of mvp02MechanicalFailureIds) {
      const catalogKernel = createMvp02MechanicalKernel();
      expect(
        catalogKernel.dispatch({
          id: `catalog-${failureId}`,
          type: 'failure.activate',
          failureId,
        }).accepted,
      ).toBe(true);
      expect(catalogKernel.getState().failures[failureId]?.active).toBe(true);
    }

    const cwpFailedStart = createMvp02MechanicalKernel();
    failure(cwpFailedStart, 'cwp-failed-start', 'cwp:failed-start');
    expect(cwpFailedStart.getState().condenser.cwpState).toBe('FAILED_TO_START');

    const ctFan = createMvp02MechanicalKernel();
    failure(ctFan, 'ct-fan-cause', 'ct-fan:failed');
    step(ctFan, 'ct-fan-temperature-rise', 5_000);
    expect(ctFan.getState()).toMatchObject({
      condenser: { ctFanAvailable: false, ecwtF: 90 },
      chillers: { 'CHILLER-1': { capacityKw: 650 } },
    });

    const circuitA = createMvp02MechanicalKernel();
    failure(circuitA, 'fan-group-2a', 'chiller2:fan-group-2a:failed');
    expect(circuitA.getState().chillers['CHILLER-2']).toMatchObject({
      circuit2A: 'FAILED',
      circuit2B: 'RUNNING',
      capacityKw: 325,
    });

    const circuitB = createMvp02MechanicalKernel();
    failure(circuitB, 'fan-group-2b', 'chiller2:fan-group-2b:failed');
    expect(circuitB.getState().chillers['CHILLER-2']).toMatchObject({
      circuit2A: 'RUNNING',
      circuit2B: 'FAILED',
      capacityKw: 325,
    });

    const sensorKernel = createMvp02MechanicalKernel();
    failure(sensorKernel, 'remote-dp-cause', 'sensor:remote-dp:failed');
    failure(sensorKernel, 'supply-air-cause', 'sensor:crah-sat:failed');
    failure(sensorKernel, 'condenser-flow-cause', 'sensor:condenser-flow:failed');
    failure(sensorKernel, 'oadb-cause', 'sensor:oadb:failed');
    expect(sensorKernel.getState()).toMatchObject({
      controller: { supervisoryDegraded: true },
      instruments: {
        'remote-dp': 'FAILED',
        'crah-sat': 'FAILED',
        'condenser-flow': 'FAILED',
        oadb: 'FAILED',
      },
      condenser: { flowGpm: 550 },
    });
  });

  it('enforces chiller isolation and condenser permissives, then stages only for frozen CHWS or capacity conditions', () => {
    const isolationKernel = createMvp02MechanicalKernel();
    isolationKernel.dispatch({
      id: 'stop-ch1-for-permissives',
      type: 'mvp02.mechanical.command',
      action: 'CHILLER_STOP',
      equipmentId: 'CHILLER-1',
    });
    step(isolationKernel, 'post-flow-for-permissives', 30_000);
    isolationKernel.dispatch({
      id: 'close-ch1-cond-in',
      type: 'mvp02.mechanical.command',
      action: 'ISOLATION_VALVE_CLOSE',
      equipmentId: 'CHILLER-1-COND-ISO-IN',
    });
    step(isolationKernel, 'close-ch1-cond-in-motion', 1);
    expect(
      isolationKernel.dispatch({
        id: 'blocked-cond-isolation-start',
        type: 'mvp02.mechanical.command',
        action: 'CHILLER_START',
        equipmentId: 'CHILLER-1',
      }).rejection?.code,
    ).toBe('VALVE_NOT_OPEN');
    const condenserKernel = createMvp02MechanicalKernel();
    failure(condenserKernel, 'condenser-proof-lost', 'sensor:condenser-flow:failed');
    expect(
      condenserKernel.dispatch({
        id: 'blocked-condenser-start',
        type: 'mvp02.mechanical.command',
        action: 'CHILLER_START',
        equipmentId: 'CHILLER-1',
      }).rejection?.code,
    ).toBe('CONDENSER_FLOW_NOT_PROVEN');

    const highChwsKernel = createMvp02MechanicalKernel();
    highChwsKernel.dispatch({
      id: 'high-chws-stage',
      type: 'mvp02.mechanical.command',
      action: 'SET_CHWS',
      value: 48,
    });
    step(highChwsKernel, 'high-chws-stage-delay', 10_000);
    expect(highChwsKernel.getState().pumps['CHWP-2'].state).toBe('STARTING');
    step(highChwsKernel, 'high-chws-pump-proof', 3_000);
    expect(highChwsKernel.getState().chillers['CHILLER-2'].state).toBe('STARTING');

    const capacityKernel = createMvp02MechanicalKernel();
    failure(capacityKernel, 'ch1-capacity-loss', 'chiller:CHILLER-1:capacity-degraded');
    step(capacityKernel, 'capacity-stage-delay', 10_000);
    expect(capacityKernel.getState().pumps['CHWP-2'].state).toBe('STARTING');

    const crahKernel = createMvp02MechanicalKernel();
    failure(crahKernel, 'crah-failure-without-chiller-stage', 'crah:CRAH-1:fan-failed');
    step(crahKernel, 'no-crah-induced-stage', 20_000);
    expect(crahKernel.getState().chillers['CHILLER-2'].state).toBe('DISABLED');
  });
});
