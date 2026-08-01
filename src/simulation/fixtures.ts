import type { SimulationDefinitions } from '@/simulation/types';

/** Generic-only fixtures used by the Phase 2 kernel tests. */
export function createGenericDefinitions(): SimulationDefinitions {
  return {
    id: 'generic-phase-2-fixture',
    equipment: [
      {
        id: 'SOURCE-1',
        kind: 'generic-source',
        allowedCommandedStates: ['available', 'unavailable'],
        initialState: {
          commandedState: 'available',
          physicalState: 'available',
          indicatedState: 'available',
          controllerObservedState: 'available',
        },
      },
      {
        id: 'SWITCH-1',
        kind: 'generic-switch',
        allowedCommandedStates: ['open', 'closed'],
        permissiveIds: ['source-available'],
        interlockIds: ['maintenance-lockout'],
        initialState: {
          commandedState: 'open',
          physicalState: 'open',
          indicatedState: 'open',
          controllerObservedState: 'unknown',
        },
      },
      {
        id: 'LOAD-1',
        kind: 'generic-load',
        allowedCommandedStates: ['enabled', 'disabled'],
        initialState: {
          commandedState: 'enabled',
          physicalState: 'idle',
          indicatedState: 'idle',
          controllerObservedState: 'not-evaluated',
        },
      },
    ],
    requirements: [
      {
        id: 'source-available',
        kind: 'permissive',
        expression: {
          kind: 'equals',
          left: { kind: 'path', path: '/equipment/SOURCE-1/physicalState' },
          right: { kind: 'literal', value: 'available' },
        },
        message: 'The generic source must be available.',
      },
      {
        id: 'maintenance-lockout',
        kind: 'interlock',
        expression: {
          kind: 'equals',
          left: { kind: 'path', path: '/equipment/SWITCH-1/controllerObservedState' },
          right: { kind: 'literal', value: 'locked' },
        },
        message: 'The generic switch is maintenance locked.',
      },
    ],
    controllers: [
      {
        id: 'CONTROLLER-1',
        initialState: 'idle',
        transitions: [
          { from: 'idle', signal: 'start', to: 'starting' },
          {
            from: 'starting',
            signal: 'complete',
            to: 'complete',
            guard: {
              kind: 'equals',
              left: { kind: 'path', path: '/equipment/SOURCE-1/physicalState' },
              right: { kind: 'literal', value: 'available' },
            },
          },
        ],
      },
    ],
    alarms: [
      {
        id: 'switch-commanded-closed',
        severity: 'warning',
        when: {
          kind: 'equals',
          left: { kind: 'path', path: '/equipment/SWITCH-1/commandedState' },
          right: { kind: 'literal', value: 'closed' },
        },
      },
    ],
    failures: [{ id: 'GENERIC-FAILURE', clearable: true }],
  };
}

export function createStableDefinitions(): SimulationDefinitions {
  return {
    ...createGenericDefinitions(),
    id: 'stable-generic-phase-2-fixture',
    stabilizationRules: [
      {
        id: 'hold-switch-open',
        targetPath: '/equipment/SWITCH-1/physicalState',
        value: { kind: 'literal', value: 'open' },
      },
    ],
  };
}

export function createOscillatingDefinitions(): SimulationDefinitions {
  return {
    ...createGenericDefinitions(),
    id: 'oscillating-generic-phase-2-fixture',
    maxStabilizationIterations: 8,
    stabilizationRules: [
      {
        id: 'close-when-open',
        targetPath: '/equipment/SWITCH-1/physicalState',
        when: {
          kind: 'equals',
          left: { kind: 'path', path: '/equipment/SWITCH-1/physicalState' },
          right: { kind: 'literal', value: 'open' },
        },
        value: { kind: 'literal', value: 'closed' },
      },
      {
        id: 'open-when-closed',
        targetPath: '/equipment/SWITCH-1/physicalState',
        when: {
          kind: 'equals',
          left: { kind: 'path', path: '/equipment/SWITCH-1/physicalState' },
          right: { kind: 'literal', value: 'closed' },
        },
        value: { kind: 'literal', value: 'open' },
      },
    ],
  };
}
