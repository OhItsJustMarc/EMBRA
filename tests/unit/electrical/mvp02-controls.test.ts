import {
  createMvp02ElectricalKernel,
  mvp02ElectricalDefinition,
  mvp02FailureIds,
} from '@/electrical';
import type { Mvp02ElectricalFailureId, Mvp02ElectricalKernel } from '@/electrical';

const controls = mvp02ElectricalDefinition.engineering.controls;

function step(kernel: Mvp02ElectricalKernel, id: string, durationMs: number): void {
  expect(kernel.dispatch({ id, type: 'clock.step', durationMs }).accepted).toBe(true);
}

function failure(
  kernel: Mvp02ElectricalKernel,
  id: string,
  failureId: Mvp02ElectricalFailureId,
  active = true,
  correlationId = id,
): void {
  expect(
    kernel.dispatch({ id, correlationId, type: 'mvp02.failure.set', failureId, active }).accepted,
  ).toBe(true);
}

function startGenerator(kernel: Mvp02ElectricalKernel, train: 'A' | 'B', prefix: string): void {
  expect(
    kernel.dispatch({
      id: `${prefix}-start`,
      type: 'mvp02.generator.command',
      generatorId: `GEN-${train}`,
      action: 'START',
    }).accepted,
  ).toBe(true);
  step(kernel, `${prefix}-request`, controls.generatorStartRequestMs);
  step(kernel, `${prefix}-crank`, controls.generatorCrankMs);
  step(kernel, `${prefix}-stabilize`, controls.generatorStabilizationMs);
}

describe('MVP 0.2B electrical controls on the Phase 2 shared kernel', () => {
  it('uses the 0.2A definition as the only electrical engineering authority', () => {
    const kernel = createMvp02ElectricalKernel();

    expect(kernel.sharedKernel.getState().domain).toBeDefined();
    expect(kernel.getState().projection.definitionId).toBe(mvp02ElectricalDefinition.id);
    expect(mvp02ElectricalDefinition.engineering.upsCapacityKw).toBe(750);
    expect(mvp02FailureIds).toContain('breaker:CB-UA:failed-open');
  });

  it('rejects unsafe utility-generator and independently energized MV-tie closure with evidence', () => {
    const kernel = createMvp02ElectricalKernel();
    const generatorClose = kernel.dispatch({
      id: 'unsafe-generator-close',
      type: 'mvp02.breaker.command',
      breakerId: 'CB-GA',
      action: 'CLOSE',
    });
    const tieClose = kernel.dispatch({
      id: 'unsafe-tie-close',
      type: 'mvp02.breaker.command',
      breakerId: 'CB-TIE-MV',
      action: 'CLOSE',
    });

    expect(generatorClose).toMatchObject({
      accepted: false,
      rejection: { code: 'GENERATOR_NOT_AVAILABLE', requiredCondition: expect.any(String) },
    });
    expect(tieClose).toMatchObject({
      accepted: false,
      rejection: { code: 'SOURCE_PARALLEL_INTERLOCK', requiredCondition: expect.any(String) },
    });
    expect(generatorClose.evidence.some((item) => !item.passed)).toBe(true);
  });

  it('permits a safe MV-tie topology only after one train is de-energized', () => {
    const kernel = createMvp02ElectricalKernel();
    failure(kernel, 'lose-utility-a', 'utility:A:unavailable');

    expect(kernel.getState().projection.assets['MV-BUS-A']?.energized).toBe(false);
    expect(kernel.getState().projection.assets['MV-BUS-B']?.energized).toBe(true);
    expect(
      kernel.dispatch({
        id: 'safe-tie-close',
        type: 'mvp02.breaker.command',
        breakerId: 'CB-TIE-MV',
        action: 'CLOSE',
      }).accepted,
    ).toBe(true);
    step(kernel, 'safe-tie-motion', controls.breakerMotionMs);
    expect(kernel.getState().breakers['CB-TIE-MV']?.physical).toBe('CLOSED');
  });

  it('runs independent simulation-time utility-loss transfer controllers with correlated evidence', () => {
    const kernel = createMvp02ElectricalKernel();
    failure(kernel, 'utility-a-loss', 'utility:A:unavailable', true, 'utility-a-correlation');
    failure(kernel, 'utility-b-loss', 'utility:B:unavailable', true, 'utility-b-correlation');
    expect(kernel.getState().transfers.A.state).toBe('VALIDATING_UTILITY_LOSS');
    expect(kernel.getState().transfers.B.state).toBe('VALIDATING_UTILITY_LOSS');

    step(kernel, 'validate-loss', controls.utilityLossValidationMs);
    step(kernel, 'start-request', controls.generatorStartRequestMs);
    step(kernel, 'crank', controls.generatorCrankMs);
    step(kernel, 'stabilize', controls.generatorStabilizationMs);
    step(kernel, 'open-utility', controls.breakerMotionMs);
    step(kernel, 'validate-open', controls.transferVerificationMs);
    step(kernel, 'close-generator', controls.breakerMotionMs);

    expect(kernel.getState().transfers).toMatchObject({
      A: { state: 'COMPLETE', correlationId: 'utility-a-correlation' },
      B: { state: 'COMPLETE', correlationId: 'utility-b-correlation' },
    });
    expect(kernel.getState().breakers['CB-UA']).toMatchObject({ physical: 'OPEN' });
    expect(kernel.getState().breakers['CB-GA']).toMatchObject({ physical: 'CLOSED' });
    expect(kernel.getState().generators.A.state).toBe('LOADED');
    expect(
      kernel.getState().events.some((event) => event.correlationId === 'utility-a-correlation'),
    ).toBe(true);
  });

  it('does not let a false-open indication substitute for physical/controller-open proof', () => {
    const kernel = createMvp02ElectricalKernel();
    startGenerator(kernel, 'A', 'false-open-generator');
    failure(kernel, 'false-open', 'breaker:CB-UA:false-open');

    expect(kernel.getState().breakers['CB-UA']).toMatchObject({
      physical: 'CLOSED',
      indicated: 'OPEN',
      controllerObserved: 'CLOSED',
    });
    expect(
      kernel.dispatch({
        id: 'false-open-close-generator',
        type: 'mvp02.breaker.command',
        breakerId: 'CB-GA',
        action: 'CLOSE',
      }),
    ).toMatchObject({ accepted: false, rejection: { code: 'UTILITY_MAIN_NOT_OPEN' } });
  });

  it('uses the frozen 500 ms breaker disagreement time and suppresses normal motion disagreement', () => {
    const normal = createMvp02ElectricalKernel();
    expect(
      normal.dispatch({
        id: 'normal-open',
        type: 'mvp02.breaker.command',
        breakerId: 'CB-UA',
        action: 'OPEN',
      }).accepted,
    ).toBe(true);
    step(normal, 'normal-motion-part', controls.breakerDisagreementMs);
    expect(normal.getState().alarms['mvp02-breaker-position-disagreement']?.active).toBe(false);

    const falseIndication = createMvp02ElectricalKernel();
    failure(falseIndication, 'stable-false-open', 'breaker:CB-UA:false-open');
    step(falseIndication, 'stable-disagreement', controls.breakerDisagreementMs);
    expect(falseIndication.getState().alarms['mvp02-breaker-position-disagreement']?.active).toBe(
      true,
    );

    const controlPower = createMvp02ElectricalKernel();
    failure(controlPower, 'main-control-power-loss', 'breaker:CB-UA:control-power-loss');
    expect(
      controlPower.dispatch({
        id: 'open-without-control-power',
        type: 'mvp02.breaker.command',
        breakerId: 'CB-UA',
        action: 'OPEN',
      }).accepted,
    ).toBe(false);
    // A loss after an accepted operation is an achieved-motion failure rather
    // than a pre-command rejection.
    const inMotion = createMvp02ElectricalKernel();
    expect(
      inMotion.dispatch({
        id: 'open-before-control-power-loss',
        type: 'mvp02.breaker.command',
        breakerId: 'CB-UA',
        action: 'OPEN',
      }).accepted,
    ).toBe(true);
    failure(inMotion, 'control-power-lost-in-motion', 'breaker:CB-UA:control-power-loss');
    step(inMotion, 'motion-without-control-power', controls.breakerMotionMs);
    expect(inMotion.getState().breakers['CB-UA']?.motion).toBe('FAILED_OPEN');
    expect(inMotion.getState().alarms['mvp02-breaker-motion-failure']?.active).toBe(true);

    const failedMotions = createMvp02ElectricalKernel();
    failure(failedMotions, 'utility-main-failed-open', 'breaker:CB-UA:failed-open');
    expect(
      failedMotions.dispatch({
        id: 'accepted-main-open',
        type: 'mvp02.breaker.command',
        breakerId: 'CB-UA',
        action: 'OPEN',
      }).accepted,
    ).toBe(true);
    step(failedMotions, 'main-failed-open', controls.breakerMotionMs);
    expect(failedMotions.getState().breakers['CB-UA']).toMatchObject({
      physical: 'CLOSED',
      motion: 'FAILED_OPEN',
    });
    failure(failedMotions, 'bypass-failed-close', 'breaker:BIB-A:failed-close');
    expect(
      failedMotions.dispatch({
        id: 'accepted-bypass-close',
        type: 'mvp02.breaker.command',
        breakerId: 'BIB-A',
        action: 'CLOSE',
      }).accepted,
    ).toBe(true);
    step(failedMotions, 'bypass-failed-close-motion', controls.breakerMotionMs);
    expect(failedMotions.getState().breakers['BIB-A']).toMatchObject({
      physical: 'OPEN',
      motion: 'FAILED_CLOSE',
    });
  });

  it('latches failed generator starts through three attempts and requires clear plus reset', () => {
    const kernel = createMvp02ElectricalKernel();
    failure(kernel, 'generator-failed-start', 'generator:GEN-A:failed-start');
    for (const attempt of [1, 2, 3]) {
      expect(
        kernel.dispatch({
          id: `generator-attempt-${attempt}`,
          type: 'mvp02.generator.command',
          generatorId: 'GEN-A',
          action: 'START',
        }).accepted,
      ).toBe(true);
      step(kernel, `generator-request-${attempt}`, controls.generatorStartRequestMs);
      step(kernel, `generator-crank-${attempt}`, controls.generatorCrankMs);
    }
    expect(kernel.getState().generators.A.state).toBe('LOCKED_OUT');
    expect(
      kernel.dispatch({
        id: 'locked-out-start',
        type: 'mvp02.generator.command',
        generatorId: 'GEN-A',
        action: 'START',
      }),
    ).toMatchObject({ accepted: false, rejection: { code: 'BREAKER_LOCKED_OUT' } });
    failure(kernel, 'clear-generator-failed-start', 'generator:GEN-A:failed-start', false);
    expect(
      kernel.dispatch({
        id: 'generator-reset',
        type: 'mvp02.generator.command',
        generatorId: 'GEN-A',
        action: 'RESET',
      }).accepted,
    ).toBe(true);
    expect(kernel.getState().generators.A.state).toBe('STOPPED');
  });

  it('trips transformer boundaries into a manual lockout that failure clearing does not reset', () => {
    const kernel = createMvp02ElectricalKernel();
    failure(kernel, 'transformer-trip', 'transformer:XFMR-A:trip');
    expect(kernel.getState().transformers.A).toMatchObject({ tripped: true, lockedOut: true });
    expect(kernel.getState().breakers['CB-XA']).toMatchObject({ physical: 'OPEN', lockout: true });
    failure(kernel, 'clear-transformer-trip', 'transformer:XFMR-A:trip', false);
    expect(kernel.getState().transformers.A.lockedOut).toBe(true);
    expect(
      kernel.dispatch({
        id: 'transformer-reset',
        type: 'mvp02.transformer.command',
        transformerId: 'XFMR-A',
        action: 'RESET',
      }).accepted,
    ).toBe(true);
    expect(kernel.getState().transformers.A.lockedOut).toBe(false);
  });

  it('derives PDU phase-loss and overload consequences without changing fixed topology', () => {
    const phaseLoss = createMvp02ElectricalKernel();
    failure(phaseLoss, 'pdu-a-phase-loss', 'distribution:PDU-A:phase-loss');
    expect(phaseLoss.getState().projection.assets['PDU-A']?.energized).toBe(false);
    expect(phaseLoss.getState().alarms['mvp02-pdu-a-phase-loss']?.active).toBe(true);
    failure(phaseLoss, 'clear-pdu-a-phase-loss', 'distribution:PDU-A:phase-loss', false);
    expect(phaseLoss.getState().projection.assets['PDU-A']?.energized).toBe(true);

    const overload = createMvp02ElectricalKernel();
    overload.dispatch({
      id: 'pdu-a-overload-load',
      type: 'mvp02.load.set',
      train: 'A',
      demandKw: 563,
    });
    step(overload, 'before-pdu-overload-trip', controls.feederOverloadMs - 1);
    expect(overload.getState().distribution.A.tripped).toBe(false);
    step(overload, 'pdu-overload-trip', 1);
    expect(overload.getState().distribution.A.tripped).toBe(true);
    expect(overload.getState().projection.assets['PDU-A']?.energized).toBe(false);
    expect(overload.getState().alarms['mvp02-pdu-a-overload']?.active).toBe(true);
    overload.dispatch({
      id: 'restore-pdu-a-load',
      type: 'mvp02.load.set',
      train: 'A',
      demandKw: 350,
    });
    expect(
      overload.dispatch({
        id: 'reset-pdu-a-protection',
        type: 'mvp02.distribution.command',
        pduId: 'PDU-A',
        action: 'RESET',
      }).accepted,
    ).toBe(true);
    expect(overload.getState().projection.assets['PDU-A']?.energized).toBe(true);
  });

  it('models double conversion, battery support, requested/forced bypass, and unavailable output', () => {
    const kernel = createMvp02ElectricalKernel();
    expect(kernel.getState().ups.A.mode).toBe('DOUBLE_CONVERSION');
    const invalidBypass = createMvp02ElectricalKernel();
    failure(invalidBypass, 'invalid-bypass-source', 'ups:UPS-A:bypass-source-unacceptable');
    expect(
      invalidBypass.dispatch({
        id: 'reject-invalid-bypass',
        type: 'mvp02.ups.command',
        upsId: 'UPS-A',
        action: 'REQUEST_STATIC_BYPASS',
      }),
    ).toMatchObject({ accepted: false, rejection: { code: 'BYPASS_SOURCE_UNACCEPTABLE' } });
    failure(kernel, 'utility-a-battery', 'utility:A:unavailable');
    expect(kernel.getState().ups.A.mode).toBe('ON_BATTERY');
    failure(kernel, 'restore-utility-a', 'utility:A:unavailable', false);
    expect(kernel.getState().ups.A.mode).toBe('DOUBLE_CONVERSION');
    expect(
      kernel.dispatch({
        id: 'requested-bypass',
        type: 'mvp02.ups.command',
        upsId: 'UPS-A',
        action: 'REQUEST_STATIC_BYPASS',
      }).accepted,
    ).toBe(true);
    step(kernel, 'requested-bypass-validation', controls.stsSourceValidationMs);
    expect(kernel.getState().ups.A.mode).toBe('REQUESTED_STATIC_BYPASS');
    failure(kernel, 'inverter-failure', 'ups:UPS-A:inverter-failed');
    expect(kernel.getState().ups.A.mode).toBe('FORCED_STATIC_BYPASS');
    failure(kernel, 'bad-bypass', 'ups:UPS-A:bypass-source-unacceptable');
    expect(kernel.getState().ups.A).toMatchObject({
      mode: 'OUTPUT_UNAVAILABLE',
      outputAvailable: false,
    });
  });

  it('rejects unsafe maintenance bypass and requires the actual static-bypass/isolation sequence', () => {
    const kernel = createMvp02ElectricalKernel();
    expect(
      kernel.dispatch({
        id: 'unsafe-mbb',
        type: 'mvp02.ups.command',
        upsId: 'UPS-A',
        action: 'CLOSE_MAINTENANCE_BYPASS',
      }),
    ).toMatchObject({ accepted: false, rejection: { code: 'UPS_NOT_ON_STATIC_BYPASS' } });
    kernel.dispatch({
      id: 'safe-static-bypass',
      type: 'mvp02.ups.command',
      upsId: 'UPS-A',
      action: 'REQUEST_STATIC_BYPASS',
    });
    step(kernel, 'safe-static-bypass-validation', controls.stsSourceValidationMs);
    expect(
      kernel.dispatch({
        id: 'close-mbb',
        type: 'mvp02.ups.command',
        upsId: 'UPS-A',
        action: 'CLOSE_MAINTENANCE_BYPASS',
      }).accepted,
    ).toBe(true);
    step(kernel, 'mbb-motion', controls.breakerMotionMs);
    expect(
      kernel.dispatch({
        id: 'open-uob',
        type: 'mvp02.ups.command',
        upsId: 'UPS-A',
        action: 'OPEN_OUTPUT_ISOLATION',
      }).accepted,
    ).toBe(true);
    step(kernel, 'uob-motion', controls.breakerMotionMs);
    expect(
      kernel.dispatch({
        id: 'open-uib',
        type: 'mvp02.ups.command',
        upsId: 'UPS-A',
        action: 'OPEN_INPUT_ISOLATION',
      }).accepted,
    ).toBe(true);
    expect(kernel.getState().ups.A.mode).toBe('MAINTENANCE_BYPASS');
    step(kernel, 'uib-motion', controls.breakerMotionMs);
    expect(
      kernel.dispatch({
        id: 'unsafe-double-conversion-recovery',
        type: 'mvp02.ups.command',
        upsId: 'UPS-A',
        action: 'RESTORE_DOUBLE_CONVERSION',
      }),
    ).toMatchObject({ accepted: false, rejection: { code: 'INTERLOCK_ACTIVE' } });
    for (const [breakerId, action] of [
      ['UIB-A', 'CLOSE'],
      ['UOB-A', 'CLOSE'],
      ['MBB-A', 'OPEN'],
    ] as const) {
      expect(
        kernel.dispatch({
          id: `restore-${breakerId}`,
          type: 'mvp02.breaker.command',
          breakerId,
          action,
        }).accepted,
      ).toBe(true);
      step(kernel, `restore-${breakerId}-motion`, controls.breakerMotionMs);
    }
    expect(
      kernel.dispatch({
        id: 'safe-double-conversion-recovery',
        type: 'mvp02.ups.command',
        upsId: 'UPS-A',
        action: 'RESTORE_DOUBLE_CONVERSION',
      }).accepted,
    ).toBe(true);
    expect(kernel.getState().ups.A.mode).toBe('DOUBLE_CONVERSION');
  });

  it('performs break-before-make STS transfer, distinguishes inhibit, failure, short lockout, and 3 s retransfer', () => {
    const kernel = createMvp02ElectricalKernel();
    failure(kernel, 'sts-a-bad', 'sts:source-A:unacceptable');
    step(kernel, 'sts-auto-validate', controls.stsSourceValidationMs);
    expect(kernel.getState().sts).toMatchObject({ state: 'ON_B', activeSource: 'B' });
    failure(kernel, 'clear-sts-a-bad', 'sts:source-A:unacceptable', false);
    step(kernel, 'sts-retransfer-stable', controls.stsRetransferStableMs);
    expect(kernel.getState().sts).toMatchObject({ state: 'ON_A', activeSource: 'A' });

    const inhibited = createMvp02ElectricalKernel();
    expect(
      inhibited.dispatch({
        id: 'high-sts-current',
        type: 'mvp02.sts.command',
        action: 'SET_LOAD_CURRENT',
        loadCurrentA: controls.stsTransferInhibitA + 1,
      }).accepted,
    ).toBe(true);
    failure(inhibited, 'inhibited-source-a-loss', 'sts:source-A:unacceptable');
    expect(inhibited.getState().sts).toMatchObject({
      state: 'INHIBITED',
      activeSource: 'A',
      transferInhibited: true,
    });

    const failedTransfer = createMvp02ElectricalKernel();
    failure(failedTransfer, 'failed-transfer', 'sts:failed-transfer');
    failure(failedTransfer, 'failed-transfer-source-a', 'sts:source-A:unacceptable');
    step(failedTransfer, 'failed-transfer-validation', controls.stsSourceValidationMs);
    expect(failedTransfer.getState().sts).toMatchObject({ state: 'FAILED', activeSource: 'NONE' });

    failure(inhibited, 'short-scr', 'sts:scr:short');
    expect(inhibited.getState().sts.state).toBe('LOCKED_OUT');
    failure(inhibited, 'clear-short-scr', 'sts:scr:short', false);
    expect(
      inhibited.dispatch({ id: 'too-early-sts-reset', type: 'mvp02.sts.command', action: 'RESET' }),
    ).toMatchObject({ accepted: false, rejection: { code: 'STS_TRANSFER_INHIBITED' } });
    inhibited.dispatch({
      id: 'lower-sts-current',
      type: 'mvp02.sts.command',
      action: 'SET_LOAD_CURRENT',
      loadCurrentA: 249,
    });
    step(inhibited, 'before-sts-reset-inhibit-clears', controls.stsResetInhibitMs - 1);
    expect(
      inhibited.dispatch({
        id: 'still-too-early-sts-reset',
        type: 'mvp02.sts.command',
        action: 'RESET',
      }),
    ).toMatchObject({ accepted: false, rejection: { code: 'STS_TRANSFER_INHIBITED' } });
    step(inhibited, 'sts-reset-inhibit-clears', 1);
    expect(inhibited.getState().sts).toMatchObject({ inhibitResetReady: true });
    expect(
      inhibited.dispatch({
        id: 'sts-reset-after-delay',
        type: 'mvp02.sts.command',
        action: 'RESET',
      }).accepted,
    ).toBe(true);
  });

  it('uses frozen simulation-time transformer and UPS battery thresholds', () => {
    const transformer = createMvp02ElectricalKernel();
    expect(
      transformer.dispatch({
        id: 'set-transformer-temperature',
        type: 'mvp02.transformer.command',
        transformerId: 'XFMR-A',
        action: 'SET_TEMPERATURE',
        temperatureC: controls.transformerTripTemperatureC,
      }).accepted,
    ).toBe(true);
    step(
      transformer,
      'before-transformer-temperature-trip',
      controls.transformerTripTemperatureMs - 1,
    );
    expect(transformer.getState().transformers.A.lockedOut).toBe(false);
    step(transformer, 'transformer-temperature-trip', 1);
    expect(transformer.getState().transformers.A).toMatchObject({ tripped: true, lockedOut: true });

    const ups = createMvp02ElectricalKernel();
    expect(
      ups.dispatch({
        id: 'set-ups-battery-load',
        type: 'mvp02.load.set',
        train: 'A',
        demandKw: 600,
      }).accepted,
    ).toBe(true);
    failure(ups, 'ups-a-generator-unavailable', 'generator:GEN-A:failed-start');
    failure(ups, 'ups-a-utility-lost', 'utility:A:unavailable');
    expect(ups.getState().ups.A.mode).toBe('ON_BATTERY');
    const fullLoadRuntimeAtCurrentDemand =
      (controls.upsBatteryRuntimeAtFullLoadMs *
        mvp02ElectricalDefinition.engineering.upsCapacityKw) /
      ups.getState().trainDemandKw.A;
    step(ups, 'battery-low-threshold', fullLoadRuntimeAtCurrentDemand * 0.8);
    expect(ups.getState().ups.A).toMatchObject({ batteryCondition: 'LOW', mode: 'ON_BATTERY' });
    step(ups, 'battery-depletion', fullLoadRuntimeAtCurrentDemand * 0.2);
    expect(ups.getState().ups.A).toMatchObject({
      batteryCondition: 'DEPLETED',
      mode: 'OUTPUT_UNAVAILABLE',
    });
  });

  it('uses simulation-time overload and analog-disagreement timers, and preserves ACK/reset/failure-clear distinctions', () => {
    const kernel = createMvp02ElectricalKernel();
    expect(
      kernel.dispatch({ id: 'overload', type: 'mvp02.load.set', train: 'A', demandKw: 751 })
        .accepted,
    ).toBe(true);
    step(kernel, 'before-ups-overload', controls.upsNormalOverloadMs - 1);
    expect(kernel.getState().ups.A.mode).not.toBe('FORCED_STATIC_BYPASS');
    step(kernel, 'ups-overload-expiry', 1);
    expect(kernel.getState().ups.A.mode).toBe('FORCED_STATIC_BYPASS');
    expect(
      kernel.dispatch({
        id: 'bad-meter',
        type: 'mvp02.measurement.set',
        measurementId: 'voltage',
        observed: 98,
        quality: 'FORCED',
      }).accepted,
    ).toBe(true);
    step(kernel, 'analog-disagreement', controls.analogDisagreementMs);
    expect(kernel.getState().alarms['mvp02-instrument-disagreement']?.active).toBe(true);
    expect(
      kernel.dispatch({
        id: 'ack',
        type: 'alarm.acknowledge',
        alarmId: 'mvp02-instrument-disagreement',
      }).accepted,
    ).toBe(true);
    expect(kernel.getState().measurements.voltage!.disagreementConfirmed).toBe(true);
    failure(kernel, 'instrument-failed', 'instrument:voltage:failed');
    expect(kernel.getState().measurements.voltage!.quality).toBe('FAILED');
  });

  it('keeps independent failure correlations and deterministically resets, snapshots, and replays', () => {
    const first = createMvp02ElectricalKernel();
    failure(first, 'failure-a', 'utility:A:unavailable', true, 'corr-a');
    failure(first, 'failure-b', 'ups:UPS-B:inverter-failed', true, 'corr-b');
    expect(
      first
        .getState()
        .events.filter((event) => event.type === 'failure.activated')
        .map((event) => event.correlationId),
    ).toEqual(['corr-a', 'corr-b']);
    expect(first.getState().firstOut?.correlationId).toBe('corr-a');
    const snapshot = first.createSnapshot();
    const replay = first.replay();
    expect(replay.checksum).toBe(first.checksum());
    expect(first.restoreSnapshot(snapshot, 'restore').accepted).toBe(true);
    expect(first.reset('reset').accepted).toBe(true);
    expect(first.getState().transfers.A.state).toBe('NORMAL');
    expect(first.getState().failures['utility:A:unavailable']?.active).toBe(false);
  });
});
