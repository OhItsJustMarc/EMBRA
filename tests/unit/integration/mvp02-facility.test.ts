import { describe, expect, it } from 'vitest';

import { createMvp02FacilityKernel } from '@/integration/mvp02';

function activate(
  kernel: ReturnType<typeof createMvp02FacilityKernel>,
  id: string,
  correlationId: string,
): void {
  expect(
    kernel.sharedKernel.dispatch({
      id: `activate:${id}:${correlationId}`,
      type: 'failure.activate',
      failureId: id,
      correlationId,
    }).accepted,
  ).toBe(true);
}

function step(
  kernel: ReturnType<typeof createMvp02FacilityKernel>,
  id: string,
  durationMs: number,
): void {
  expect(kernel.sharedKernel.step(id, durationMs).accepted).toBe(true);
}

describe('MVP 0.2E shared-kernel cross-domain integration', () => {
  it('initializes the fixed 600 kW facility as NORMAL without React', () => {
    const kernel = createMvp02FacilityKernel();
    const state = kernel.getState();

    expect(state.service.status).toBe('NORMAL');
    expect(state.service.itPower).toMatchObject({
      requiredItLoadKw: 600,
      deliveredItPowerKw: 600,
      unservedItLoadKw: 0,
      trainAllocationKw: { A: 350, B: 250 },
      redundancy: 'REDUNDANT',
    });
    expect(state.service.cooling).toMatchObject({
      requiredCoolingKw: 600,
      deliveredCoolingKw: 600,
    });
    expect(state.mechanicalPower.trains).toEqual({ A: true, B: true });
    expect(state.mechanicalDemand.trains.A).toBeGreaterThan(0);
    expect(state.mechanicalDemand.trains.B).toBeGreaterThan(0);
    expect(state.mechanical.coolingDemandKw).toBe(600);
    expect(state.mechanicalPower.service.A).toMatchObject({
      energized: true,
      voltageAcceptable: true,
      quality: 'GOOD',
      sourcePosture: 'NORMAL',
      redundancy: 'REDUNDANT',
    });
    expect(state.service.electricalLoading.A).toMatchObject({
      itLoadKw: 350,
      mechanicalSwitchboardLoadKw: state.mechanicalDemand.trains.A,
      lvBusLoadKw: 350 + state.mechanicalDemand.trains.A,
      transformerLoadKw: 350 + state.mechanicalDemand.trains.A,
      generatorLoadKw: 0,
      sourceAvailableCapacityKw: 1350,
    });
  });

  it('stabilizes cross-domain contracts at zero simulation time', () => {
    const kernel = createMvp02FacilityKernel();
    activate(kernel, 'utility:A:unavailable', 'FAC-ZERO-TIME');
    const result = kernel.sharedKernel.dispatch({
      id: 'facility-zero-time-stabilize',
      type: 'runtime.stabilize',
      correlationId: 'FAC-ZERO-TIME',
    });

    expect(result.stabilization).toMatchObject({ status: 'stable' });
    expect(kernel.getState().clock.currentTimeMs).toBe(0);
    expect(kernel.getState().mechanicalPower.trains).toEqual({ A: false, B: true });
  });

  it('uses an immutable electrical eligibility projection instead of creating a mechanical fault', () => {
    const kernel = createMvp02FacilityKernel();
    activate(kernel, 'utility:A:unavailable', 'FAC-A-LOSS');
    const state = kernel.getState();

    expect(state.mechanicalPower.trains).toEqual({ A: false, B: true });
    expect(state.mechanical.pumps['CHWP-1'].state).toBe('UNAVAILABLE');
    expect(state.failures['pump:CHWP-1:trip']?.active).toBe(false);
    expect(state.service.itPower.deliveredItPowerKw).toBe(600);
    expect(
      state.events.some(
        (event) =>
          event.type === 'domain.mvp02-facility.contract' && event.correlationId === 'FAC-A-LOSS',
      ),
    ).toBe(true);
  });

  it('reacts to CRAH-1 loss with CRAH-2 takeover demand without double-counting Chiller-2 fans', () => {
    const kernel = createMvp02FacilityKernel();
    const before = kernel.getState();
    activate(kernel, 'crah:CRAH-1:fan-failed', 'MECH-CRAH');
    const after = kernel.getState();

    expect(after.mechanical.crahs['CRAH-2'].fanSpeedPercent).toBeGreaterThan(
      before.mechanical.crahs['CRAH-2'].fanSpeedPercent,
    );
    expect(after.mechanicalDemand.trains.B).toBeGreaterThan(before.mechanicalDemand.trains.B);
    expect(after.electrical.mechanicalDemandKw).toEqual(after.mechanicalDemand.trains);
    expect(after.electrical.trainDemandKw.B).toBe(after.service.itPower.trainAllocationKw.B);
    expect(after.electrical.projection.trains.B.connectedLoadKw).toBe(
      after.service.itPower.trainAllocationKw.B + after.mechanicalDemand.trains.B,
    );
    expect(after.electrical.projection.trains.B.loadingPercent).toBeGreaterThan(
      before.electrical.projection.trains.B.loadingPercent,
    );
    expect(after.service.electricalLoading.B).toMatchObject({
      mechanicalSwitchboardLoadKw: after.mechanicalDemand.trains.B,
      lvBusLoadKw: after.service.itPower.trainAllocationKw.B + after.mechanicalDemand.trains.B,
      transformerLoadKw:
        after.service.itPower.trainAllocationKw.B + after.mechanicalDemand.trains.B,
    });
    expect(after.mechanical.crahs['CRAH-2'].deliveredCoolingKw).toBe(600);
    expect(after.mechanical.chillers['CHILLER-2'].state).toBe('DISABLED');
  });

  it('derives cooling demand from delivered IT power rather than the 600 kW design requirement', () => {
    const kernel = createMvp02FacilityKernel();
    activate(kernel, 'ups:UPS-A:inverter-failed', 'UPS-A-LOSS');
    activate(kernel, 'ups:UPS-A:bypass-source-unacceptable', 'UPS-A-LOSS');
    const state = kernel.getState();

    expect(state.service.itPower.deliveredItPowerKw).toBe(500);
    expect(state.service.itPower.unservedItLoadKw).toBe(100);
    expect(state.service.cooling.requiredCoolingKw).toBe(500);
    expect(state.mechanical.coolingDemandKw).toBe(500);
    expect(
      state.events.some(
        (event) =>
          event.type === 'domain.mvp02-facility.contract' &&
          event.data.kind === 'cooling-demand' &&
          event.correlationId === 'UPS-A-LOSS',
      ),
    ).toBe(true);
    expect(state.service.status).toBe('CRITICAL');
  });

  it('recovers mechanical service on the first eligible train and retains the recovery lead', () => {
    const kernel = createMvp02FacilityKernel();
    activate(kernel, 'utility:A:unavailable', 'FAC-A-LOSS');
    step(kernel, 'a-loss-recovery', 22_000);
    const state = kernel.getState();

    expect(state.mechanical.pumps['CHWP-2'].state).toBe('RUNNING');
    expect(state.mechanical.chillers['CHILLER-2'].state).toBe('RUNNING');
    expect(state.mechanical.controller.leadPumpId).toBe('CHWP-2');
    expect(state.mechanical.controller.leadChillerId).toBe('CHILLER-2');
    expect(state.service.status).toBe('DEGRADED');
  });

  it('classifies high ambient single-train cooling capacity as CRITICAL even when IT remains powered', () => {
    const kernel = createMvp02FacilityKernel();
    activate(kernel, 'utility:A:unavailable', 'FAC-A-LOSS');
    activate(kernel, 'ambient:high', 'MECH-AMBIENT');
    step(kernel, 'high-ambient-recovery', 22_000);
    const state = kernel.getState();

    expect(state.service.itPower.deliveredItPowerKw).toBe(600);
    expect(state.mechanical.chillers['CHILLER-2'].capacityKw).toBeLessThan(600);
    expect(state.service.cooling.deliveredCoolingKw).toBeLessThan(
      state.service.cooling.requiredCoolingKw,
    );
    expect(state.service.status).toBe('CRITICAL');
  });

  it('runs the public-utility-loss golden path through UPS ride-through, independent generators, and cooling recovery', () => {
    const kernel = createMvp02FacilityKernel();
    activate(kernel, 'utility:A:unavailable', 'FAC-UTILITY-LOSS');
    activate(kernel, 'utility:B:unavailable', 'FAC-UTILITY-LOSS');
    expect(kernel.getState().service.itPower.deliveredItPowerKw).toBe(600);
    expect(kernel.getState().electrical.ups.A.mode).toBe('ON_BATTERY');
    expect(kernel.getState().electrical.ups.B.mode).toBe('ON_BATTERY');
    expect(kernel.getState().mechanicalPower.trains).toEqual({ A: false, B: false });

    step(kernel, 'complete-golden-transfer', 20_000);
    step(kernel, 'golden-pump-proof', 4_000);
    step(kernel, 'golden-chiller-start', 16_000);
    const state = kernel.getState();
    expect(state.electrical.transfers.A.state).toBe('COMPLETE');
    expect(state.electrical.transfers.B.state).toBe('COMPLETE');
    expect(state.electrical.ups.A.mode).toBe('DOUBLE_CONVERSION');
    expect(state.electrical.ups.B.mode).toBe('DOUBLE_CONVERSION');
    expect(state.service.itPower.deliveredItPowerKw).toBe(600);
    expect(state.service.cooling.deliveredCoolingKw).toBe(600);
    expect(state.service.status).toBe('DEGRADED');
    expect(
      state.events.some(
        (event) =>
          event.type === 'domain.mvp02-facility.contract' &&
          event.correlationId === 'FAC-UTILITY-LOSS',
      ),
    ).toBe(true);
    expect(
      state.events.some(
        (event) =>
          event.type === 'scheduler.executed' && event.correlationId === 'FAC-UTILITY-LOSS',
      ),
    ).toBe(true);
  });

  it('allows B to restore and begin mechanical recovery when Generator A fails independently', () => {
    const kernel = createMvp02FacilityKernel();
    activate(kernel, 'utility:A:unavailable', 'FAC-UTILITY-LOSS');
    activate(kernel, 'utility:B:unavailable', 'FAC-UTILITY-LOSS');
    activate(kernel, 'generator:GEN-A:failed-start', 'FAC-UTILITY-LOSS');
    step(kernel, 'asymmetric-b-transfer', 20_000);
    step(kernel, 'asymmetric-b-pump-proof', 4_000);
    step(kernel, 'asymmetric-b-chiller-start', 16_000);
    const state = kernel.getState();

    expect(state.electrical.generators.A.state).toBe('FAILED_TO_START');
    expect(state.electrical.transfers.B.state).toBe('COMPLETE');
    expect(state.electrical.ups.A.mode).toBe('ON_BATTERY');
    expect(state.mechanicalPower.trains).toEqual({ A: false, B: true });
    expect(state.mechanical.controller.leadPumpId).toBe('CHWP-2');
    expect(state.service.itPower.deliveredItPowerKw).toBe(600);
    expect(state.service.status).toBe('DEGRADED');
    expect(state.service.electricalLoading.B).toMatchObject({
      generatorLoadKw: state.service.electricalLoading.B.lvBusLoadKw,
      sourceAvailableCapacityKw: 1000,
    });
  });

  it('redistributes to B after the failed A train exhausts UPS ride-through without marking available service FAILED', () => {
    const kernel = createMvp02FacilityKernel();
    activate(kernel, 'utility:A:unavailable', 'FAC-UTILITY-LOSS');
    activate(kernel, 'utility:B:unavailable', 'FAC-UTILITY-LOSS');
    activate(kernel, 'generator:GEN-A:failed-start', 'FAC-UTILITY-LOSS');
    step(kernel, 'b-train-transfer', 20_000);
    step(kernel, 'a-ups-battery-depletion', 1_300_000);
    step(kernel, 'sts-transfer-after-battery-depletion', 20);
    const state = kernel.getState();

    expect(state.electrical.ups.A.mode).toBe('OUTPUT_UNAVAILABLE');
    expect(state.electrical.sts.activeSource).toBe('B');
    expect(state.service.itPower).toMatchObject({
      deliveredItPowerKw: 600,
      unservedItLoadKw: 0,
      trainAllocationKw: { A: 0, B: 600 },
      redundancy: 'LOST',
    });
    expect(state.service.status).toBe('DEGRADED');
  });

  it('uses the existing STS command/controller path to transfer the single-cord load after UPS-A output loss', () => {
    const kernel = createMvp02FacilityKernel();
    activate(kernel, 'ups:UPS-A:inverter-failed', 'UPS-A-OUTPUT-LOSS');
    activate(kernel, 'ups:UPS-A:bypass-source-unacceptable', 'UPS-A-OUTPUT-LOSS');
    step(kernel, 'sts-auto-transfer-to-b', 20);
    const state = kernel.getState();

    expect(state.electrical.sts.activeSource).toBe('B');
    expect(state.service.itPower.trainAllocationKw).toEqual({ A: 0, B: 600 });
    expect(state.service.itPower.deliveredItPowerKw).toBe(600);
    expect(state.electrical.projection.trains.B.connectedLoadKw).toBe(
      600 + state.mechanicalDemand.trains.B,
    );
  });

  it('updates electrical demand after the existing CWP-1 causal trip without inventing a new cross-domain failure', () => {
    const kernel = createMvp02FacilityKernel();
    const before = kernel.getState();
    activate(kernel, 'cwp:failed', 'MECH-CWP');
    step(kernel, 'cwp-protection', 5_000);
    step(kernel, 'cwp-lag-pump-proof', 4_000);
    step(kernel, 'cwp-lag-chiller-start', 16_000);
    const state = kernel.getState();

    expect(state.mechanical.chillers['CHILLER-1'].state).toBe('TRIPPED');
    expect(state.mechanical.chillers['CHILLER-2'].state).toBe('RUNNING');
    expect(state.mechanicalDemand.trains.A).toBeLessThan(before.mechanicalDemand.trains.A);
    expect(state.mechanicalDemand.trains.B).toBeGreaterThan(before.mechanicalDemand.trains.B);
    expect(state.electrical.projection.trains.A.connectedLoadKw).toBeLessThan(
      before.electrical.projection.trains.A.connectedLoadKw,
    );
    expect(state.electrical.projection.trains.B.connectedLoadKw).toBeGreaterThan(
      before.electrical.projection.trains.B.connectedLoadKw,
    );
    expect(state.events.some((event) => event.correlationId === 'MECH-CWP')).toBe(true);
  });

  it('preserves independent compound-failure correlations and has deterministic reset/replay/checksum', () => {
    const first = createMvp02FacilityKernel();
    activate(first, 'utility:A:unavailable', 'FAC-A-LOSS');
    activate(first, 'cwp:failed', 'MECH-CWP');
    const snapshot = first.createSnapshot();
    step(first, 'compound-step', 10_000);
    const replay = first.replay();
    const state = first.getState();

    expect(
      state.events.some(
        (event) => event.type === 'failure.activated' && event.correlationId === 'FAC-A-LOSS',
      ),
    ).toBe(true);
    expect(
      state.events.some(
        (event) => event.type === 'failure.activated' && event.correlationId === 'MECH-CWP',
      ),
    ).toBe(true);
    expect(replay.checksum).toBe(first.checksum());
    expect(replay.events.map((event) => event.type)).toEqual(
      state.events.map((event) => event.type),
    );

    expect(first.restoreSnapshot(snapshot, 'facility-restore', 'FAC-RESTORE').accepted).toBe(true);
    expect(first.getState().clock.currentTimeMs).toBe(0);
    expect(first.getState().failures['utility:A:unavailable']?.active).toBe(true);
    expect(first.getState().failures['cwp:failed']?.active).toBe(true);

    expect(first.reset('facility-reset', 'FAC-RESET').accepted).toBe(true);
    expect(first.getState().service.status).toBe('NORMAL');
    expect(first.getState().failures['utility:A:unavailable']?.active).toBe(false);
  });
});
