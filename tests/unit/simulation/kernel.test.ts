import { createSimulationKernel, evaluateBooleanRule } from '@/simulation';
import {
  createGenericDefinitions,
  createOscillatingDefinitions,
  createStableDefinitions,
} from '@/simulation/fixtures';
import type { SimulationDefinitions } from '@/simulation/types';

function withEquipmentState(
  definitions: SimulationDefinitions,
  equipmentId: string,
  update: Partial<SimulationDefinitions['equipment'][number]['initialState']>,
): SimulationDefinitions {
  return {
    ...definitions,
    equipment: definitions.equipment.map((equipment) =>
      equipment.id === equipmentId
        ? { ...equipment, initialState: { ...equipment.initialState, ...update } }
        : equipment,
    ),
  };
}

describe('Phase 2 shared simulation kernel', () => {
  it('runs in the Node test environment without React or browser APIs', () => {
    const kernel = createSimulationKernel(createGenericDefinitions());

    expect(globalThis.document).toBeUndefined();
    expect(kernel.getState().definitionsId).toBe('generic-phase-2-fixture');
    expect(kernel.getState().clock.status).toBe('paused');
  });

  it('starts paused, steps exact simulation time, and never advances while paused', () => {
    const kernel = createSimulationKernel(createGenericDefinitions());

    expect(kernel.step('step-1', 125).accepted).toBe(true);
    expect(kernel.getState().clock).toEqual({ status: 'paused', currentTimeMs: 125, speed: 1 });

    const beforeRejectedAdvance = kernel.checksum();
    const rejected = kernel.advance('advance-while-paused', 10);
    expect(rejected).toMatchObject({
      accepted: false,
      rejection: { code: 'invalid-clock-state' },
    });
    expect(kernel.checksum()).toBe(beforeRejectedAdvance);
  });

  it('supports explicit start, pause, and speed APIs without wall-clock authority', () => {
    const kernel = createSimulationKernel(createGenericDefinitions());

    expect(kernel.setSpeed('speed-1', 4).accepted).toBe(true);
    expect(kernel.start('start-1').accepted).toBe(true);
    expect(kernel.advance('advance-1', 50).accepted).toBe(true);
    expect(kernel.pause('pause-1').accepted).toBe(true);

    expect(kernel.getState().clock).toEqual({ status: 'paused', currentTimeMs: 50, speed: 4 });
  });

  it('executes scheduled same-time work by due time then insertion order', () => {
    const kernel = createSimulationKernel(createGenericDefinitions());
    kernel.start('start-1');
    kernel.dispatch({
      id: 'schedule-close',
      type: 'scheduler.schedule',
      scheduleId: 'scheduled-close',
      dueAtMs: 20,
      command: {
        id: 'scheduled-command-close',
        type: 'equipment.command',
        equipmentId: 'SWITCH-1',
        commandedState: 'closed',
      },
    });
    kernel.dispatch({
      id: 'schedule-open',
      type: 'scheduler.schedule',
      scheduleId: 'scheduled-open',
      dueAtMs: 20,
      command: {
        id: 'scheduled-command-open',
        type: 'equipment.command',
        equipmentId: 'SWITCH-1',
        commandedState: 'open',
      },
    });

    const result = kernel.advance('advance-20', 20);
    const scheduledCommands = result.events.filter((event) => event.type === 'equipment.commanded');

    expect(scheduledCommands.map((event) => event.data.commandedState)).toEqual(['closed', 'open']);
    expect(kernel.getState().equipment['SWITCH-1']?.commandedState).toBe('open');
  });

  it('produces accepted and rejected command results without mutating state on rejection', () => {
    const kernel = createSimulationKernel(createGenericDefinitions());

    const accepted = kernel.dispatch({
      id: 'command-switch',
      type: 'equipment.command',
      equipmentId: 'SWITCH-1',
      commandedState: 'closed',
      correlationId: 'operator-action-7',
    });
    expect(accepted.accepted).toBe(true);
    expect(accepted.events.some((event) => event.type === 'equipment.commanded')).toBe(true);
    expect(accepted.events.every((event) => Object.isFrozen(event))).toBe(true);
    expect(accepted.events.find((event) => event.type === 'equipment.commanded')).toMatchObject({
      causationId: 'command-switch',
      correlationId: 'operator-action-7',
    });

    const checksumBeforeRejection = kernel.checksum();
    const rejected = kernel.dispatch({
      id: 'invalid-state',
      type: 'equipment.command',
      equipmentId: 'SWITCH-1',
      commandedState: 'not-a-switch-state',
    });
    expect(rejected).toMatchObject({ accepted: false, rejection: { code: 'invalid-command' } });
    expect(rejected.events[0]?.type).toBe('command.rejected');
    expect(kernel.checksum()).toBe(checksumBeforeRejection);
  });

  it('keeps commanded, physical, indicated, and observed state distinct', () => {
    const kernel = createSimulationKernel(createGenericDefinitions());

    kernel.dispatch({
      id: 'command-switch-closed',
      type: 'equipment.command',
      equipmentId: 'SWITCH-1',
      commandedState: 'closed',
    });

    expect(kernel.getState().equipment['SWITCH-1']).toEqual({
      commandedState: 'closed',
      physicalState: 'open',
      indicatedState: 'open',
      controllerObservedState: 'unknown',
    });
  });

  it('returns permissive and interlock evidence for blocked commands', () => {
    const unavailableSource = withEquipmentState(createGenericDefinitions(), 'SOURCE-1', {
      physicalState: 'unavailable',
    });
    const permissiveKernel = createSimulationKernel(unavailableSource);
    const permissiveResult = permissiveKernel.dispatch({
      id: 'blocked-permissive',
      type: 'equipment.command',
      equipmentId: 'SWITCH-1',
      commandedState: 'closed',
    });
    expect(permissiveResult).toMatchObject({
      accepted: false,
      rejection: { code: 'permissive-unsatisfied' },
    });
    expect(permissiveResult.evidence).toContainEqual(
      expect.objectContaining({ id: 'source-available', passed: false }),
    );

    const lockedSwitch = withEquipmentState(createGenericDefinitions(), 'SWITCH-1', {
      controllerObservedState: 'locked',
    });
    const interlockKernel = createSimulationKernel(lockedSwitch);
    const interlockResult = interlockKernel.dispatch({
      id: 'blocked-interlock',
      type: 'equipment.command',
      equipmentId: 'SWITCH-1',
      commandedState: 'closed',
    });
    expect(interlockResult).toMatchObject({
      accepted: false,
      rejection: { code: 'interlock-active' },
    });
    expect(interlockResult.evidence).toContainEqual(
      expect.objectContaining({ id: 'maintenance-lockout', passed: false }),
    );
  });

  it('fails invalid state paths clearly without evaluating executable code', () => {
    const kernel = createSimulationKernel(createGenericDefinitions());

    expect(() =>
      evaluateBooleanRule(
        { kind: 'path', path: '/equipment/NOT-DEFINED/physicalState' },
        kernel.getState(),
      ),
    ).toThrow(/Invalid state path/);
    expect(() => evaluateBooleanRule({ kind: 'unsupported' } as never, kernel.getState())).toThrow(
      /Unsupported rule operator/,
    );
  });

  it('expires timers from authoritative simulation time', () => {
    const kernel = createSimulationKernel(createGenericDefinitions());
    kernel.start('start-1');
    expect(
      kernel.dispatch({
        id: 'start-timer',
        type: 'timer.start',
        timerId: 'validation',
        durationMs: 100,
      }).accepted,
    ).toBe(true);

    kernel.advance('advance-99', 99);
    expect(kernel.getState().timers.validation?.active).toBe(true);
    const expiry = kernel.advance('advance-1', 1);

    expect(kernel.getState().clock.currentTimeMs).toBe(100);
    expect(kernel.getState().timers.validation?.active).toBe(false);
    expect(expiry.events.find((event) => event.type === 'timer.expired')).toMatchObject({
      atMs: 100,
    });
  });

  it('applies deterministic controller transitions and emits their domain events', () => {
    const kernel = createSimulationKernel(createGenericDefinitions());

    const start = kernel.dispatch({
      id: 'controller-start',
      type: 'controller.signal',
      controllerId: 'CONTROLLER-1',
      signal: 'start',
    });
    const complete = kernel.dispatch({
      id: 'controller-complete',
      type: 'controller.signal',
      controllerId: 'CONTROLLER-1',
      signal: 'complete',
    });

    expect(start.events.some((event) => event.type === 'controller.transitioned')).toBe(true);
    expect(complete.events.some((event) => event.type === 'controller.transitioned')).toBe(true);
    expect(kernel.getState().controllers['CONTROLLER-1']?.state).toBe('complete');
  });

  it('evaluates alarms and supports clearable generic failure injection', () => {
    const kernel = createSimulationKernel(createGenericDefinitions());
    const activated = kernel.dispatch({
      id: 'close-for-alarm',
      type: 'equipment.command',
      equipmentId: 'SWITCH-1',
      commandedState: 'closed',
    });
    expect(activated.events.some((event) => event.type === 'alarm.activated')).toBe(true);
    expect(kernel.getState().alarms['switch-commanded-closed']?.active).toBe(true);

    const cleared = kernel.dispatch({
      id: 'open-to-clear',
      type: 'equipment.command',
      equipmentId: 'SWITCH-1',
      commandedState: 'open',
    });
    expect(cleared.events.some((event) => event.type === 'alarm.cleared')).toBe(true);

    kernel.dispatch({
      id: 'activate-failure',
      type: 'failure.activate',
      failureId: 'GENERIC-FAILURE',
    });
    expect(kernel.getState().failures['GENERIC-FAILURE']?.active).toBe(true);
    kernel.dispatch({ id: 'clear-failure', type: 'failure.clear', failureId: 'GENERIC-FAILURE' });
    expect(kernel.getState().failures['GENERIC-FAILURE']?.active).toBe(false);
  });

  it('restores an exact snapshot and replays the same command order and checksum', () => {
    const kernel = createSimulationKernel(createGenericDefinitions());
    kernel.start('start-1');
    kernel.dispatch({ id: 'timer-1', type: 'timer.start', timerId: 'timer-a', durationMs: 20 });
    kernel.advance('advance-20', 20);
    const snapshot = kernel.createSnapshot();
    const snapshotChecksum = kernel.checksum();
    const commandLog = kernel.getState().commandLog;
    const eventTypes = kernel.getState().events.map((event) => event.type);

    kernel.dispatch({
      id: 'post-snapshot-command',
      type: 'equipment.command',
      equipmentId: 'SWITCH-1',
      commandedState: 'closed',
    });
    expect(kernel.checksum()).not.toBe(snapshotChecksum);

    const restored = kernel.restoreSnapshot(snapshot, 'restore-1');
    expect(restored.accepted).toBe(true);
    expect(kernel.checksum()).toBe(snapshotChecksum);
    expect(kernel.getState()).toEqual(snapshot.state);

    const replay = kernel.replay(commandLog);
    expect(replay.events.map((event) => event.type)).toEqual(eventTypes);
    expect(replay.checksum).toBe(snapshotChecksum);
  });

  it('resets runtime state through a reset domain event', () => {
    const kernel = createSimulationKernel(createGenericDefinitions());
    kernel.start('start-before-reset');
    kernel.advance('advance-before-reset', 40);

    const reset = kernel.reset('reset-1');

    expect(reset.accepted).toBe(true);
    expect(reset.events.some((event) => event.type === 'simulation.reset')).toBe(true);
    expect(kernel.getState().clock).toEqual({ status: 'paused', currentTimeMs: 0, speed: 1 });
  });

  it('terminates stable models and reports oscillation explicitly', () => {
    const stableKernel = createSimulationKernel(createStableDefinitions());
    const stable = stableKernel.dispatch({ id: 'stabilize-stable', type: 'runtime.stabilize' });
    expect(stable.stabilization).toMatchObject({ status: 'stable' });

    const oscillatingKernel = createSimulationKernel(createOscillatingDefinitions());
    const oscillating = oscillatingKernel.dispatch({
      id: 'stabilize-oscillating',
      type: 'runtime.stabilize',
    });
    expect(oscillating.stabilization).toMatchObject({ status: 'oscillation' });
    expect(oscillating.events.some((event) => event.type === 'stabilization.failed')).toBe(true);
  });
});
