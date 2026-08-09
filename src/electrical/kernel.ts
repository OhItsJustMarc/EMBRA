import {
  electricalAlarmDefinitions,
  electricalEngineering,
  electricalFailureIds,
} from '@/electrical/definitions';
import {
  createInitialMechanicalState,
  handleMechanicalCommand,
  mechanicalAlarmDefinitions,
  mechanicalAlarmConditions,
  mechanicalFailureIds,
  mechanicalFailures,
  stabilizeMechanicalDomain,
  validateMechanicalCommand,
} from '@/mechanical';
import { solveElectricalTopology, type ElectricalFailureStates } from '@/electrical/solver';
import type {
  BreakerId,
  BreakerPosition,
  ElectricalCommand,
  ElectricalDomainState,
  ElectricalFailureId,
  ElectricalKernel,
  ElectricalRuntimeState,
  FourStateEquipment,
  GeneratorState,
  TransferState,
  UpsState,
} from '@/electrical/types';
import {
  createSimulationKernel,
  evaluateBooleanRule,
  type DomainAction,
  type DomainAdapter,
  type DomainCommand,
  type DomainValidation,
  type JsonValue,
  type RuntimeState,
  type SimulationCommand,
  type SimulationDefinitions,
} from '@/simulation';
import {
  createInitialScenarioState,
  handleScenarioCommand,
  scenarioDomainId,
  scenarioStateEvent,
  stabilizeScenarioDomain,
  validateScenarioCommand,
} from '@/scenario';

const electricalDefinitionId = 'mvp-0.1-electrical-a' as const;
const domainId = 'facility';
const electricalDomainId = 'electrical';
const mechanicalDomainId = 'mechanical';
const stateEvent = 'domain.electrical.state';
const mechanicalStateEvent = 'domain.mechanical.state';
const transferEvent = 'domain.electrical.transfer.transitioned';

function fourState(value: string): FourStateEquipment {
  return {
    commandedState: value,
    physicalState: value,
    indicatedState: value,
    controllerObservedState: value,
  };
}

function initialDomainState(): ElectricalDomainState {
  const base = {
    utility: fourState('available'),
    transformer: fourState('energized'),
    breakers: {
      'MAIN-A': {
        id: 'MAIN-A' as const,
        ...fourState('closed'),
        controlPowerAvailable: true,
        mechanismReady: true,
        tripLatched: false,
        lockout: false,
      },
      'GEN-BREAKER-A': {
        id: 'GEN-BREAKER-A' as const,
        ...fourState('open'),
        controlPowerAvailable: true,
        mechanismReady: true,
        tripLatched: false,
        lockout: false,
      },
    },
    generator: { ...fourState('STOPPED'), state: 'STOPPED' as GeneratorState, startAttempts: 0 },
    ups: {
      ...fourState('ONLINE'),
      state: 'ONLINE' as UpsState,
      batteryPercent: 100,
      outputAvailable: true,
    },
    bus: fourState('energized'),
    criticalLoad: fourState('energized'),
    mechanicalDistribution: fourState('energized'),
    transfer: { state: 'NORMAL' as TransferState },
    parallelCloseAttempted: false,
    mechanical: createInitialMechanicalState(),
    scenario: createInitialScenarioState(),
  };
  const state = { ...base, derived: {} as ElectricalDomainState['derived'] };
  return { ...state, derived: solveElectricalTopology(state, inactiveFailures()) };
}

function inactiveFailures(): ElectricalFailureStates {
  return Object.fromEntries(
    electricalFailureIds.map((id) => [id, false]),
  ) as ElectricalFailureStates;
}

function domainState(runtime: RuntimeState): ElectricalDomainState {
  return runtime.domain as unknown as ElectricalDomainState;
}

function failures(runtime: RuntimeState): ElectricalFailureStates {
  return Object.fromEntries(
    electricalFailureIds.map((id) => [id, runtime.failures[id]?.active ?? false]),
  ) as ElectricalFailureStates;
}

function same(left: unknown, right: unknown): boolean {
  return JSON.stringify(left) === JSON.stringify(right);
}

function stateAction(state: ElectricalDomainState): DomainAction {
  return {
    kind: 'event',
    event: { type: stateEvent, data: { state: state as unknown as JsonValue } },
  };
}

function domainCommand(
  id: string,
  action: string,
  payload: JsonValue,
  correlationId?: string,
): DomainCommand {
  return correlationId === undefined
    ? { id, type: 'domain.command', domainId: electricalDomainId, action, payload }
    : { id, correlationId, type: 'domain.command', domainId: electricalDomainId, action, payload };
}

function scheduled(
  id: string,
  dueAtMs: number,
  action: string,
  payload: JsonValue,
  correlationId?: string,
): DomainAction {
  return {
    kind: 'schedule',
    schedule: {
      scheduleId: id,
      dueAtMs,
      command: domainCommand(`${id}:command`, action, payload, correlationId),
      correlationId,
    },
  };
}

function displayPosition(
  actual: BreakerPosition,
  falseOpen: boolean,
  falseClosed: boolean,
): BreakerPosition {
  return falseOpen ? 'open' : falseClosed ? 'closed' : actual;
}

function failureIdFor(breakerId: BreakerId, direction: 'open' | 'closed'): ElectricalFailureId {
  return breakerId === 'MAIN-A'
    ? direction === 'open'
      ? 'main-breaker-failed-to-open'
      : 'main-breaker-failed-to-close'
    : direction === 'open'
      ? 'generator-breaker-failed-to-open'
      : 'generator-breaker-failed-to-close';
}

function indicationFailures(
  breakerId: BreakerId,
): readonly [ElectricalFailureId, ElectricalFailureId] {
  return breakerId === 'MAIN-A'
    ? ['main-breaker-false-open', 'main-breaker-false-closed']
    : ['generator-breaker-false-open', 'generator-breaker-false-closed'];
}

function updateBreakerIndications(
  state: ElectricalDomainState,
  activeFailures: ElectricalFailureStates,
): ElectricalDomainState {
  const controlPowerAvailable = !activeFailures['breaker-control-power-loss'];
  const breakers = Object.fromEntries(
    (Object.keys(state.breakers) as BreakerId[]).map((id) => {
      const breaker = state.breakers[id];
      const [falseOpen, falseClosed] = indicationFailures(id);
      const physical = breaker.physicalState as BreakerPosition;
      return [
        id,
        {
          ...breaker,
          controlPowerAvailable,
          indicatedState: displayPosition(
            physical,
            activeFailures[falseOpen],
            activeFailures[falseClosed],
          ),
          controllerObservedState: physical,
        },
      ];
    }),
  ) as ElectricalDomainState['breakers'];
  return { ...state, breakers };
}

function setGenerator(
  state: ElectricalDomainState,
  nextState: GeneratorState,
  dueAtMs?: number,
): ElectricalDomainState {
  if (state.generator.state === nextState && state.generator.phaseDueAtMs === dueAtMs) return state;
  return {
    ...state,
    generator: {
      ...state.generator,
      ...fourState(nextState),
      state: nextState,
      phaseDueAtMs: dueAtMs,
    },
  };
}

function setUps(
  state: ElectricalDomainState,
  nextState: UpsState,
  outputAvailable: boolean,
  dueAtMs?: number,
): ElectricalDomainState {
  if (
    state.ups.state === nextState &&
    state.ups.outputAvailable === outputAvailable &&
    state.ups.phaseDueAtMs === dueAtMs
  )
    return state;
  return {
    ...state,
    ups: {
      ...state.ups,
      ...fourState(nextState),
      state: nextState,
      outputAvailable,
      phaseDueAtMs: dueAtMs,
    },
  };
}

function desiredUps(
  state: ElectricalDomainState,
  activeFailures: ElectricalFailureStates,
): readonly [UpsState, boolean] {
  if (state.ups.state === 'OFF') return ['OFF', false];
  if (state.ups.state === 'STARTING') return ['STARTING', false];
  if (activeFailures['ups-failed']) return ['FAILED', false];
  if (state.ups.state === 'STATIC_BYPASS' || state.ups.state === 'MAINTENANCE_BYPASS')
    return [state.ups.state, state.derived.upsInputAvailable];
  if (activeFailures['ups-battery-depleted'] || state.ups.batteryPercent <= 0)
    return ['BATTERY_DEPLETED', false];
  if (
    activeFailures['ups-overload'] ||
    electricalEngineering.criticalLoadKw > electricalEngineering.upsCapacityKw
  )
    return ['OVERLOAD', true];
  if (state.derived.upsInputAvailable) return ['ONLINE', true];
  if (
    activeFailures['ups-battery-low'] ||
    state.ups.batteryPercent <= electricalEngineering.upsBatteryLowPercent
  )
    return ['BATTERY_LOW', true];
  return ['ON_BATTERY', true];
}

function reconcile(
  state: ElectricalDomainState,
  activeFailures: ElectricalFailureStates,
): ElectricalDomainState {
  let next = updateBreakerIndications(state, activeFailures);
  if (activeFailures['breaker-trip-lockout']) {
    const breakers = Object.fromEntries(
      (Object.keys(next.breakers) as BreakerId[]).map((id) => [
        id,
        {
          ...next.breakers[id],
          ...fourState('open'),
          tripLatched: true,
          lockout: true,
          pendingPosition: undefined,
        },
      ]),
    ) as ElectricalDomainState['breakers'];
    next = { ...next, breakers };
  }
  let derived = solveElectricalTopology(next, activeFailures);
  const generatorState =
    next.generator.state === 'AVAILABLE' && derived.generatorConducting
      ? ('LOADED' as const)
      : next.generator.state === 'LOADED' && !derived.generatorConducting
        ? ('AVAILABLE' as const)
        : next.generator.state;
  next = setGenerator(next, generatorState, next.generator.phaseDueAtMs);
  derived = solveElectricalTopology(next, activeFailures);
  const [upsState, outputAvailable] = desiredUps({ ...next, derived }, activeFailures);
  next = setUps({ ...next, derived }, upsState, outputAvailable, next.ups.phaseDueAtMs);
  derived = solveElectricalTopology(next, activeFailures);
  const update = (value: FourStateEquipment, physicalState: string): FourStateEquipment => ({
    ...value,
    physicalState,
    indicatedState: physicalState,
    controllerObservedState: physicalState,
  });
  next = {
    ...next,
    utility: {
      ...update(next.utility, derived.utilityAvailable ? 'available' : 'unavailable'),
      commandedState: next.utility.commandedState,
    },
    transformer: update(next.transformer, derived.utilityConducting ? 'energized' : 'de-energized'),
    bus: update(next.bus, derived.criticalBusEnergized ? 'energized' : 'de-energized'),
    criticalLoad: update(
      next.criticalLoad,
      derived.criticalLoadEnergized ? 'energized' : 'de-energized',
    ),
    mechanicalDistribution: update(
      next.mechanicalDistribution,
      derived.mechanicalDistributionEnergized ? 'energized' : 'de-energized',
    ),
    derived,
  };
  return { ...next, derived: solveElectricalTopology(next, activeFailures) };
}

function transition(
  state: ElectricalDomainState,
  to: TransferState,
  atMs: number,
  reason: string,
  correlationId?: string,
  activeTimer?: string,
  dueAtMs?: number,
  timeoutCondition?: string,
): ElectricalDomainState {
  if (state.transfer.state === to && state.transfer.dueAtMs === dueAtMs) return state;
  return {
    ...state,
    transfer: {
      state: to,
      activeTimer,
      dueAtMs,
      correlationId: correlationId ?? state.transfer.correlationId,
      timeoutDueAtMs:
        to === 'NORMAL' || to === 'COMPLETE' || to === 'TIMEOUT'
          ? undefined
          : state.transfer.timeoutDueAtMs,
      timeoutCondition,
      lastTransition: { from: state.transfer.state, to, atMs, reason },
    },
  };
}

function transitionActions(
  state: ElectricalDomainState,
  to: TransferState,
  atMs: number,
  reason: string,
  correlationId?: string,
  activeTimer?: string,
  dueAtMs?: number,
  timeoutCondition?: string,
): readonly DomainAction[] {
  const next = transition(
    state,
    to,
    atMs,
    reason,
    correlationId,
    activeTimer,
    dueAtMs,
    timeoutCondition,
  );
  if (next === state) return [];
  return [
    {
      kind: 'event',
      event: { type: transferEvent, data: { from: state.transfer.state, to, reason } },
    },
    stateAction(next),
  ];
}

function eventAction(
  type: `domain.${string}`,
  data: Readonly<Record<string, JsonValue>> = {},
): DomainAction {
  return { kind: 'event', event: { type, data } };
}

function asRecord(payload: JsonValue | undefined): Readonly<Record<string, JsonValue>> {
  return payload !== null && typeof payload === 'object' && !Array.isArray(payload)
    ? (payload as Readonly<Record<string, JsonValue>>)
    : {};
}

function stringValue(record: Readonly<Record<string, JsonValue>>, key: string): string | undefined {
  const value = record[key];
  return typeof value === 'string' ? value : undefined;
}

function commandEvidence(
  id: string,
  passed: boolean,
  message: string,
  kind: 'permissive' | 'interlock' = 'permissive',
) {
  return { id, kind, passed, message } as const;
}

function stateEquals(runtime: RuntimeState, path: string, value: string): boolean {
  return evaluateBooleanRule(
    {
      kind: 'equals',
      left: { kind: 'path', path },
      right: { kind: 'literal', value },
    },
    runtime,
  );
}

function rejection(code: string, message: string, requiredCondition: string): DomainValidation {
  return { accepted: false, rejection: { code, message, requiredCondition } };
}

function commandValidation(command: DomainCommand, runtime: RuntimeState): DomainValidation {
  const state = domainState(runtime);
  const activeFailures = failures(runtime);
  const payload = asRecord(command.payload);
  if (command.action === 'breaker') {
    const breakerId = stringValue(payload, 'breakerId') as BreakerId | undefined;
    const action = stringValue(payload, 'action');
    const breaker = breakerId === undefined ? undefined : state.breakers[breakerId];
    if (breaker === undefined || !['open', 'close', 'trip', 'reset'].includes(action ?? ''))
      return rejection(
        'invalid-command',
        'Breaker command is invalid.',
        'Choose a defined breaker action.',
      );
    const evidence = [
      commandEvidence(
        `${breakerId}-control-power`,
        breaker.controlPowerAvailable,
        'Remote breaker operation requires control power.',
      ),
      commandEvidence(
        `${breakerId}-mechanism-ready`,
        breaker.mechanismReady,
        'Breaker mechanism must be ready.',
      ),
    ];
    if (action === 'reset' && activeFailures['breaker-trip-lockout'])
      return {
        ...rejection(
          'breaker-lockout',
          `${breakerId} cannot reset while lockout is active.`,
          'Clear the lockout failure first.',
        ),
        evidence,
      };
    if (action === 'open' || action === 'close') {
      if (!breaker.controlPowerAvailable)
        return {
          ...rejection(
            'control-power-unavailable',
            `${breakerId} has no control power.`,
            'Restore breaker control power.',
          ),
          evidence,
        };
      if (!breaker.mechanismReady)
        return {
          ...rejection(
            'mechanism-not-ready',
            `${breakerId} mechanism is not ready.`,
            'Restore mechanism readiness.',
          ),
          evidence,
        };
      if (action === 'close' && breaker.tripLatched)
        return {
          ...rejection(
            breaker.lockout ? 'breaker-lockout' : 'trip-latched',
            `${breakerId} trip latch blocks closing.`,
            'Reset the breaker after clearing its cause.',
          ),
          evidence,
        };
      if (action === 'close' && breakerId === 'GEN-BREAKER-A') {
        const available =
          stateEquals(runtime, '/domain/generator/state', 'AVAILABLE') ||
          stateEquals(runtime, '/domain/generator/state', 'LOADED');
        const mainOpen = stateEquals(runtime, '/domain/breakers/MAIN-A/physicalState', 'open');
        evidence.push(
          commandEvidence('generator-available', available, 'Generator A must be available.'),
        );
        evidence.push(
          commandEvidence(
            'main-breaker-confirmed-open',
            mainOpen,
            'Main Breaker A must be physically open.',
            'interlock',
          ),
        );
        if (!available)
          return {
            ...rejection(
              'generator-unavailable',
              'Generator Breaker A cannot close until Generator A is available.',
              'Start and stabilize Generator A.',
            ),
            evidence,
          };
        if (!mainOpen)
          return {
            ...rejection(
              'main-breaker-not-open',
              'Generator Breaker A close would parallel sources.',
              'Open and validate Main Breaker A.',
            ),
            evidence,
          };
      }
      if (
        action === 'close' &&
        breakerId === 'MAIN-A' &&
        stateEquals(runtime, '/domain/breakers/GEN-BREAKER-A/physicalState', 'closed')
      )
        return {
          ...rejection(
            'generator-breaker-closed',
            'Main Breaker A close would parallel sources.',
            'Open Generator Breaker A first.',
          ),
          evidence,
        };
    }
    return { accepted: true, evidence };
  }
  if (command.action === 'generator') {
    const action = stringValue(payload, 'action');
    if (!['start', 'stop', 'reset'].includes(action ?? ''))
      return rejection(
        'invalid-command',
        'Generator command is invalid.',
        'Choose a defined generator action.',
      );
    if (
      action === 'start' &&
      (state.generator.state === 'LOCKED_OUT' ||
        state.generator.startAttempts >= electricalEngineering.generatorMaximumStartAttempts)
    )
      return rejection(
        'generator-locked-out',
        'Generator A reached maximum start attempts.',
        'Reset Generator A after clearing the failed-start condition.',
      );
    if (action === 'stop' && state.breakers['GEN-BREAKER-A'].physicalState === 'closed')
      return rejection(
        'generator-loaded',
        'Generator A cannot stop while connected.',
        'Open Generator Breaker A first.',
      );
    if (action === 'reset' && activeFailures['generator-failed-to-start'])
      return rejection(
        'generator-locked-out',
        'Generator failed-start condition remains active.',
        'Clear the failed-start failure first.',
      );
    return { accepted: true, evidence: [] };
  }
  if (command.action === 'ups') {
    const action = stringValue(payload, 'action');
    if (
      !['start', 'stop', 'static-bypass', 'maintenance-bypass', 'return-online', 'reset'].includes(
        action ?? '',
      )
    )
      return rejection(
        'invalid-command',
        'UPS command is invalid.',
        'Choose a defined UPS action.',
      );
    if (action === 'start' && state.ups.state !== 'OFF')
      return rejection('invalid-command', 'UPS A is not off.', 'Stop UPS A before starting it.');
    if (action === 'return-online' && !state.derived.upsInputAvailable)
      return rejection(
        'invalid-command',
        'UPS A has no input.',
        'Restore an energized Critical Bus A source.',
      );
    return { accepted: true, evidence: [] };
  }
  return { accepted: true, evidence: [] };
}

function handleDomainCommand(
  command: DomainCommand,
  runtime: RuntimeState,
): readonly DomainAction[] {
  const state = domainState(runtime);
  const now = runtime.clock.currentTimeMs;
  const payload = asRecord(command.payload);
  const correlationId = command.correlationId ?? command.id;
  if (command.action === 'breaker') {
    const breakerId = stringValue(payload, 'breakerId') as BreakerId;
    const action = stringValue(payload, 'action') as 'open' | 'close' | 'trip' | 'reset';
    const breaker = state.breakers[breakerId];
    if (action === 'trip') {
      const next = {
        ...state,
        breakers: {
          ...state.breakers,
          [breakerId]: {
            ...breaker,
            ...fourState('open'),
            tripLatched: true,
            lockout: failures(runtime)['breaker-trip-lockout'],
            pendingPosition: undefined,
          },
        },
      };
      return [
        eventAction('domain.electrical.breaker.tripped', {
          breakerId,
          lockout: next.breakers[breakerId].lockout,
        }),
        stateAction(next),
      ];
    }
    if (action === 'reset') {
      return [
        eventAction('domain.electrical.breaker.reset', { breakerId }),
        stateAction({
          ...state,
          breakers: {
            ...state.breakers,
            [breakerId]: { ...breaker, tripLatched: false, lockout: false },
          },
        }),
      ];
    }
    const position = action === 'open' ? ('open' as const) : ('closed' as const);
    const dueAtMs =
      now +
      (position === 'open'
        ? electricalEngineering.breakerOpeningDelayMs
        : electricalEngineering.breakerClosingDelayMs);
    const next = {
      ...state,
      breakers: {
        ...state.breakers,
        [breakerId]: {
          ...breaker,
          commandedState: position,
          pendingPosition: { position, dueAtMs },
        },
      },
    };
    return [
      eventAction('domain.electrical.breaker.commanded', { breakerId, action }),
      eventAction('domain.electrical.breaker.motion.started', { breakerId, action, dueAtMs }),
      stateAction(next),
      scheduled(
        `electrical:${breakerId}:${position}:${dueAtMs}`,
        dueAtMs,
        'due',
        { kind: 'breaker-motion', breakerId, position },
        correlationId,
      ),
    ];
  }
  if (command.action === 'generator') {
    const action = stringValue(payload, 'action');
    if (action === 'start') {
      const next = setGenerator(
        {
          ...state,
          generator: { ...state.generator, startAttempts: state.generator.startAttempts + 1 },
        },
        'START_REQUESTED',
        now + electricalEngineering.generatorStartRequestDelayMs,
      );
      return [
        eventAction('domain.electrical.generator.transitioned', {
          from: state.generator.state,
          to: 'START_REQUESTED',
        }),
        stateAction(next),
        scheduled(
          `electrical:generator:start:${now}`,
          next.generator.phaseDueAtMs!,
          'due',
          { kind: 'generator-phase' },
          correlationId,
        ),
      ];
    }
    if (action === 'stop') {
      const next = setGenerator(
        state,
        'COOLING_DOWN',
        now + electricalEngineering.generatorCooldownMs,
      );
      return [
        eventAction('domain.electrical.generator.transitioned', {
          from: state.generator.state,
          to: 'COOLING_DOWN',
        }),
        stateAction(next),
        scheduled(
          `electrical:generator:cooldown:${now}`,
          next.generator.phaseDueAtMs!,
          'due',
          { kind: 'generator-phase' },
          correlationId,
        ),
      ];
    }
    const next = setGenerator(
      {
        ...state,
        generator: {
          ...state.generator,
          startAttempts: state.generator.state === 'LOCKED_OUT' ? 0 : state.generator.startAttempts,
        },
      },
      'STOPPED',
    );
    return [
      eventAction('domain.electrical.generator.transitioned', {
        from: state.generator.state,
        to: 'STOPPED',
      }),
      stateAction(next),
    ];
  }
  if (command.action === 'ups') {
    const action = stringValue(payload, 'action');
    if (action === 'stop') return [stateAction(setUps(state, 'OFF', false))];
    if (action === 'start') {
      const next = setUps(state, 'STARTING', false, now + 1_000);
      return [
        stateAction(next),
        scheduled(
          `electrical:ups:start:${now}`,
          next.ups.phaseDueAtMs!,
          'due',
          { kind: 'ups-start' },
          correlationId,
        ),
      ];
    }
    if (action === 'static-bypass')
      return [stateAction(setUps(state, 'STATIC_BYPASS', state.derived.upsInputAvailable))];
    if (action === 'maintenance-bypass')
      return [stateAction(setUps(state, 'MAINTENANCE_BYPASS', state.derived.upsInputAvailable))];
    if (action === 'return-online') return [stateAction(setUps(state, 'ONLINE', true))];
    return [
      stateAction(
        setUps(
          state,
          state.derived.upsInputAvailable ? 'ONLINE' : 'OFF',
          state.derived.upsInputAvailable,
        ),
      ),
    ];
  }
  if (command.action !== 'due') return [];
  const kind = stringValue(payload, 'kind');
  if (kind === 'breaker-motion') {
    const breakerId = stringValue(payload, 'breakerId') as BreakerId;
    const position = stringValue(payload, 'position') as BreakerPosition;
    const breaker = state.breakers[breakerId];
    if (breaker.pendingPosition?.position !== position) return [];
    if (failures(runtime)[failureIdFor(breakerId, position)]) {
      const next = {
        ...state,
        breakers: { ...state.breakers, [breakerId]: { ...breaker, pendingPosition: undefined } },
      };
      return [
        eventAction('domain.electrical.breaker.motion.timeout', { breakerId, position }),
        stateAction(next),
      ];
    }
    const next = {
      ...state,
      breakers: {
        ...state.breakers,
        [breakerId]: {
          ...breaker,
          physicalState: position,
          controllerObservedState: position,
          pendingPosition: undefined,
        },
      },
    };
    return [
      eventAction('domain.electrical.breaker.motion.completed', { breakerId, position }),
      stateAction(next),
    ];
  }
  if (kind === 'generator-phase') {
    let next = state;
    const current = state.generator.state;
    if (current === 'START_REQUESTED')
      next = setGenerator(state, 'CRANKING', now + electricalEngineering.generatorCrankMs);
    else if (current === 'CRANKING')
      next = failures(runtime)['generator-failed-to-start']
        ? setGenerator(
            state,
            state.generator.startAttempts >= electricalEngineering.generatorMaximumStartAttempts
              ? 'LOCKED_OUT'
              : 'FAILED_TO_START',
          )
        : setGenerator(state, 'STABILIZING', now + electricalEngineering.generatorStabilizationMs);
    else if (current === 'STABILIZING') next = setGenerator(state, 'AVAILABLE');
    else if (current === 'COOLING_DOWN') next = setGenerator(state, 'STOPPED');
    if (next === state) return [];
    const actions: DomainAction[] = [
      eventAction('domain.electrical.generator.transitioned', {
        from: current,
        to: next.generator.state,
      }),
      stateAction(next),
    ];
    if (next.generator.phaseDueAtMs !== undefined)
      actions.push(
        scheduled(
          `electrical:generator:phase:${now}`,
          next.generator.phaseDueAtMs,
          'due',
          { kind: 'generator-phase' },
          correlationId,
        ),
      );
    return actions;
  }
  if (kind === 'ups-start' && state.ups.state === 'STARTING')
    return [stateAction(setUps(state, 'ONLINE', state.derived.upsInputAvailable))];
  if (kind === 'utility-validation' && state.transfer.state === 'VALIDATING_UTILITY_LOSS') {
    const started = setGenerator(
      state,
      'START_REQUESTED',
      now + electricalEngineering.generatorStartRequestDelayMs,
    );
    const transfer = transition(
      started,
      'STARTING_GENERATOR',
      now,
      'utility loss validated',
      correlationId,
    );
    return [
      eventAction(transferEvent, {
        from: 'VALIDATING_UTILITY_LOSS',
        to: 'STARTING_GENERATOR',
        reason: 'utility loss validated',
      }),
      eventAction('domain.electrical.generator.transitioned', {
        from: state.generator.state,
        to: 'START_REQUESTED',
      }),
      stateAction(transfer),
      scheduled(
        `electrical:generator:auto:${now}`,
        started.generator.phaseDueAtMs!,
        'due',
        { kind: 'generator-phase' },
        correlationId,
      ),
    ];
  }
  if (kind === 'main-validation' && state.transfer.state === 'VALIDATING_MAIN_OPEN') {
    const valid =
      state.breakers['MAIN-A'].physicalState === 'open' &&
      state.breakers['MAIN-A'].indicatedState === 'open' &&
      state.breakers['MAIN-A'].controllerObservedState === 'open';
    if (!valid)
      return transitionActions(
        state,
        'TIMEOUT',
        now,
        'main breaker open validation failed',
        correlationId,
        undefined,
        undefined,
        'Main Breaker A open validation failed.',
      );
    const closing = transition(
      state,
      'CLOSING_GENERATOR',
      now,
      'main breaker open validated',
      correlationId,
      'generator-breaker-confirmation',
      now + 5_000,
    );
    const gen = closing.breakers['GEN-BREAKER-A'];
    const dueAtMs = now + electricalEngineering.breakerClosingDelayMs;
    const next: ElectricalDomainState = {
      ...closing,
      breakers: {
        ...closing.breakers,
        'GEN-BREAKER-A': {
          ...gen,
          commandedState: 'closed',
          pendingPosition: { position: 'closed' as const, dueAtMs },
        },
      },
    };
    return [
      eventAction(transferEvent, {
        from: 'VALIDATING_MAIN_OPEN',
        to: 'CLOSING_GENERATOR',
        reason: 'main breaker open validated',
      }),
      eventAction('domain.electrical.breaker.commanded', {
        breakerId: 'GEN-BREAKER-A',
        action: 'close',
      }),
      stateAction(next),
      scheduled(
        `electrical:GEN-BREAKER-A:close:${dueAtMs}`,
        dueAtMs,
        'due',
        { kind: 'breaker-motion', breakerId: 'GEN-BREAKER-A', position: 'closed' },
        correlationId,
      ),
      scheduled(
        `electrical:transfer:gen-timeout:${now}`,
        now + 5_000,
        'due',
        { kind: 'transfer-timeout', expected: 'CLOSING_GENERATOR' },
        correlationId,
      ),
    ];
  }
  if (kind === 'transfer-timeout' && state.transfer.state === stringValue(payload, 'expected'))
    return transitionActions(
      state,
      'TIMEOUT',
      now,
      'transfer confirmation timed out',
      correlationId,
      undefined,
      undefined,
      'Required confirmation did not arrive.',
    );
  return [];
}

function stabilizeDomain(runtime: RuntimeState): readonly DomainAction[] {
  const state = domainState(runtime);
  const activeFailures = failures(runtime);
  const reconciled = reconcile(state, activeFailures);
  if (!same(state, reconciled)) {
    const actions: DomainAction[] = [];
    if (state.generator.state !== reconciled.generator.state)
      actions.push(
        eventAction('domain.electrical.generator.transitioned', {
          from: state.generator.state,
          to: reconciled.generator.state,
        }),
      );
    if (state.ups.state !== reconciled.ups.state)
      actions.push(
        eventAction('domain.electrical.ups.transitioned', {
          from: state.ups.state,
          to: reconciled.ups.state,
        }),
      );
    return [...actions, stateAction(reconciled)];
  }
  const now = runtime.clock.currentTimeMs;
  const correlationId = state.transfer.correlationId ?? runtime.events.at(-1)?.correlationId;
  if (state.transfer.state === 'NORMAL' && !state.derived.utilityAvailable) {
    const transferring = {
      ...transition(
        state,
        'VALIDATING_UTILITY_LOSS',
        now,
        'utility loss detected',
        correlationId,
        'utility-loss-validation',
        now + electricalEngineering.utilityLossValidationMs,
      ),
      transfer: {
        ...transition(
          state,
          'VALIDATING_UTILITY_LOSS',
          now,
          'utility loss detected',
          correlationId,
          'utility-loss-validation',
          now + electricalEngineering.utilityLossValidationMs,
        ).transfer,
        timeoutDueAtMs: now + electricalEngineering.transferTimeoutMs,
      },
    };
    return [
      eventAction(transferEvent, {
        from: 'NORMAL',
        to: 'VALIDATING_UTILITY_LOSS',
        reason: 'utility loss detected',
      }),
      stateAction(transferring),
      scheduled(
        `electrical:transfer:utility-validation:${now}`,
        now + electricalEngineering.utilityLossValidationMs,
        'due',
        { kind: 'utility-validation' },
        correlationId,
      ),
      scheduled(
        `electrical:transfer:overall-timeout:${now}`,
        now + electricalEngineering.transferTimeoutMs,
        'due',
        { kind: 'transfer-timeout', expected: 'VALIDATING_UTILITY_LOSS' },
        correlationId,
      ),
    ];
  }
  if (
    activeFailures['transfer-automation-timeout'] &&
    !['NORMAL', 'COMPLETE', 'TIMEOUT'].includes(state.transfer.state)
  )
    return transitionActions(
      state,
      'TIMEOUT',
      now,
      'injected transfer timeout',
      correlationId,
      undefined,
      undefined,
      'Injected transfer timeout',
    );
  if (state.transfer.state === 'STARTING_GENERATOR' && state.derived.generatorAvailable) {
    const opening = transition(
      state,
      'OPENING_MAIN',
      now,
      'generator available',
      correlationId,
      'main-open-confirmation',
      now + 5_000,
    );
    const main = opening.breakers['MAIN-A'];
    const dueAtMs = now + electricalEngineering.breakerOpeningDelayMs;
    const next: ElectricalDomainState = {
      ...opening,
      breakers: {
        ...opening.breakers,
        'MAIN-A': {
          ...main,
          commandedState: 'open',
          pendingPosition: { position: 'open' as const, dueAtMs },
        },
      },
    };
    return [
      eventAction(transferEvent, {
        from: 'STARTING_GENERATOR',
        to: 'OPENING_MAIN',
        reason: 'generator available',
      }),
      eventAction('domain.electrical.breaker.commanded', { breakerId: 'MAIN-A', action: 'open' }),
      stateAction(next),
      scheduled(
        `electrical:MAIN-A:open:${dueAtMs}`,
        dueAtMs,
        'due',
        { kind: 'breaker-motion', breakerId: 'MAIN-A', position: 'open' },
        correlationId,
      ),
      scheduled(
        `electrical:transfer:main-timeout:${now}`,
        now + 5_000,
        'due',
        { kind: 'transfer-timeout', expected: 'OPENING_MAIN' },
        correlationId,
      ),
    ];
  }
  if (
    state.transfer.state === 'OPENING_MAIN' &&
    state.breakers['MAIN-A'].physicalState === 'open'
  ) {
    const validating = transition(
      state,
      'VALIDATING_MAIN_OPEN',
      now,
      'main breaker physical open',
      correlationId,
      'main-open-validation',
      now + electricalEngineering.mainOpenValidationMs,
    );
    return [
      eventAction(transferEvent, {
        from: 'OPENING_MAIN',
        to: 'VALIDATING_MAIN_OPEN',
        reason: 'main breaker physical open',
      }),
      stateAction(validating),
      scheduled(
        `electrical:transfer:main-validation:${now}`,
        now + electricalEngineering.mainOpenValidationMs,
        'due',
        { kind: 'main-validation' },
        correlationId,
      ),
    ];
  }
  if (state.transfer.state === 'CLOSING_GENERATOR' && state.derived.generatorConducting)
    return transitionActions(state, 'COMPLETE', now, 'generator source restored', correlationId);
  return [];
}

function onClockAdvanced(runtime: RuntimeState, from: number, to: number): readonly DomainAction[] {
  if (to <= from) return [];
  const state = domainState(runtime);
  const rate = 100 / electricalEngineering.upsBatteryRuntimeAtCriticalLoadMs;
  const delta = state.derived.upsInputAvailable ? (to - from) * rate * 0.5 : -(to - from) * rate;
  const candidate = Math.max(0, Math.min(100, state.ups.batteryPercent + delta));
  const batteryPercent = candidate < 0.000_001 ? 0 : candidate;
  if (batteryPercent === state.ups.batteryPercent) return [];
  return [stateAction({ ...state, ups: { ...state.ups, batteryPercent } })];
}

function alarmConditions(runtime: RuntimeState): Readonly<Record<string, boolean>> {
  const state = domainState(runtime);
  const activeFailures = failures(runtime);
  const disagreement = (Object.keys(state.breakers) as BreakerId[]).some(
    (id) =>
      state.breakers[id].physicalState !== state.breakers[id].indicatedState ||
      state.breakers[id].physicalState !== state.breakers[id].controllerObservedState,
  );
  const tripped = (Object.keys(state.breakers) as BreakerId[]).some(
    (id) => state.breakers[id].tripLatched || state.breakers[id].lockout,
  );
  return {
    'utility-source-unavailable': !state.derived.utilityAvailable,
    'critical-bus-deenergized': !state.derived.criticalBusEnergized,
    'generator-failed-to-start': ['FAILED_TO_START', 'LOCKED_OUT'].includes(state.generator.state),
    'generator-unavailable-during-transfer':
      ['STARTING_GENERATOR', 'OPENING_MAIN', 'VALIDATING_MAIN_OPEN', 'CLOSING_GENERATOR'].includes(
        state.transfer.state,
      ) && !state.derived.generatorAvailable,
    'main-breaker-failed-to-open': activeFailures['main-breaker-failed-to-open'],
    'generator-breaker-failed-to-close': activeFailures['generator-breaker-failed-to-close'],
    'breaker-position-disagreement': disagreement,
    'breaker-control-power-unavailable':
      !state.breakers['MAIN-A'].controlPowerAvailable ||
      !state.breakers['GEN-BREAKER-A'].controlPowerAvailable,
    'breaker-trip-lockout': tripped,
    'prohibited-parallel-close-attempt':
      state.parallelCloseAttempted || state.derived.prohibitedParallel,
    'ups-on-battery': state.ups.state === 'ON_BATTERY' || state.ups.state === 'BATTERY_LOW',
    'ups-battery-low': state.ups.state === 'BATTERY_LOW',
    'ups-battery-depleted': state.ups.state === 'BATTERY_DEPLETED',
    'ups-overload': state.ups.state === 'OVERLOAD',
    'electrical-overload': state.derived.sourceOverload,
    'transfer-sequence-timeout':
      state.transfer.state === 'TIMEOUT' || activeFailures['transfer-automation-timeout'],
  };
}

const electricalAdapter: DomainAdapter = {
  id: domainId,
  initialState: initialDomainState() as unknown as JsonValue,
  isCommand: (command): command is DomainCommand =>
    command.type === 'domain.command' &&
    (command.domainId === electricalDomainId ||
      command.domainId === mechanicalDomainId ||
      command.domainId === scenarioDomainId),
  validateCommand: (command, runtime) => {
    if (command.domainId === scenarioDomainId) {
      const state = domainState(runtime);
      return validateScenarioCommand(command, state.scenario, runtime);
    }
    if (command.domainId === mechanicalDomainId) {
      const state = domainState(runtime);
      return validateMechanicalCommand(
        command,
        state.mechanical,
        state.derived.mechanicalDistributionEnergized,
        mechanicalFailures(runtime),
      );
    }
    return commandValidation(command, runtime);
  },
  handleCommand: (command, runtime) => {
    if (command.domainId === scenarioDomainId) {
      const state = domainState(runtime);
      return handleScenarioCommand(command, state.scenario, runtime.clock.currentTimeMs);
    }
    if (command.domainId === mechanicalDomainId) {
      const state = domainState(runtime);
      return handleMechanicalCommand(
        command,
        state.mechanical,
        state.derived.mechanicalDistributionEnergized,
        mechanicalFailures(runtime),
        runtime.clock.currentTimeMs,
      );
    }
    return handleDomainCommand(command, runtime);
  },
  reduceEvent: (runtime, event) => {
    if (event.type === scenarioStateEvent) {
      const value = event.data.state;
      if (value === null || typeof value !== 'object' || Array.isArray(value))
        throw new Error('Scenario state event is invalid.');
      return {
        ...runtime,
        domain: { ...domainState(runtime), scenario: value as JsonValue } as unknown as JsonValue,
      };
    }
    if (event.type === mechanicalStateEvent) {
      const value = event.data.state;
      if (value === null || typeof value !== 'object' || Array.isArray(value))
        throw new Error('Mechanical state event is invalid.');
      return {
        ...runtime,
        domain: { ...domainState(runtime), mechanical: value as JsonValue } as unknown as JsonValue,
      };
    }
    if (event.type !== stateEvent) {
      return event.type.startsWith('domain.electrical.') ||
        event.type.startsWith('domain.mechanical.') ||
        event.type.startsWith('domain.scenario.')
        ? runtime
        : undefined;
    }
    const value = event.data.state;
    if (value === null || typeof value !== 'object' || Array.isArray(value))
      throw new Error('Electrical state event is invalid.');
    return { ...runtime, domain: value as JsonValue };
  },
  onClockAdvanced,
  stabilize: (runtime) => {
    const electricalActions = stabilizeDomain(runtime);
    if (electricalActions.length > 0) return electricalActions;
    const state = domainState(runtime);
    // A scenario start is followed immediately by its existing typed utility-loss command.
    // Keep the Phase 4 restart controller at its reset baseline during that atomic facade path.
    if (
      state.scenario.state === 'ELECTRICAL_TRANSFER' &&
      state.derived.utilityAvailable &&
      !(runtime.failures['utility-unavailable']?.active ?? false)
    )
      return stabilizeScenarioDomain(state, state.scenario, runtime.clock.currentTimeMs);
    const mechanicalActions = stabilizeMechanicalDomain(
      state.mechanical,
      state.derived.mechanicalDistributionEnergized,
      mechanicalFailures(runtime),
      runtime.clock.currentTimeMs,
      state.transfer.correlationId ??
        state.scenario.correlationId ??
        runtime.events.at(-1)?.correlationId ??
        `mechanical-${runtime.clock.currentTimeMs}`,
    );
    if (mechanicalActions.length > 0) return mechanicalActions;
    const scenarioActions = stabilizeScenarioDomain(
      state,
      state.scenario,
      runtime.clock.currentTimeMs,
    );
    return scenarioActions;
  },
  stabilizationSignature: (runtime) => JSON.stringify(runtime.domain),
  alarmConditions: (runtime) => ({
    ...alarmConditions(runtime),
    ...mechanicalAlarmConditions(domainState(runtime).mechanical, mechanicalFailures(runtime)),
  }),
};

const sharedDefinitions: SimulationDefinitions = {
  id: electricalDefinitionId,
  equipment: [],
  failures: [...electricalFailureIds, ...mechanicalFailureIds].map((id) => ({
    id,
    clearable: true,
  })),
  alarms: [...electricalAlarmDefinitions, ...mechanicalAlarmDefinitions].map(([id, severity]) => ({
    id,
    severity:
      severity === 'CRITICAL'
        ? ('alarm' as const)
        : severity === 'WARNING'
          ? ('warning' as const)
          : ('advisory' as const),
  })),
  maxStabilizationIterations: 32,
};

function project(runtime: RuntimeState): ElectricalRuntimeState {
  const domain = domainState(runtime);
  const failureState = Object.fromEntries(
    [...electricalFailureIds, ...mechanicalFailureIds].map((id) => [
      id,
      {
        id,
        active: runtime.failures[id]?.active ?? false,
        activatedAtMs: runtime.failures[id]?.activatedAtMs,
      },
    ]),
  ) as ElectricalRuntimeState['failures'];
  const alarms = Object.fromEntries(
    [...electricalAlarmDefinitions, ...mechanicalAlarmDefinitions].map(([id, severity, title]) => {
      const alarm = runtime.alarms[id];
      return [
        id,
        {
          id,
          severity,
          title,
          active: alarm?.active ?? false,
          acknowledged: alarm?.acknowledged ?? false,
          lastChangedAtMs: alarm?.lastChangedAtMs,
        },
      ];
    }),
  ) as ElectricalRuntimeState['alarms'];
  return {
    definitionId: electricalDefinitionId,
    ...domain,
    clock: runtime.clock,
    failures: failureState,
    alarms,
    events: runtime.events,
    commandLog: runtime.commandLog,
    nextEventSequence: runtime.nextEventSequence,
    stabilization: runtime.stabilization,
  };
}

function mapCommand(command: ElectricalCommand): SimulationCommand {
  if (
    command.type.startsWith('clock.') ||
    command.type === 'simulation.reset' ||
    command.type === 'alarm.acknowledge'
  )
    return command as SimulationCommand;
  if (command.type === 'failure.set')
    return command.active
      ? {
          id: command.id,
          correlationId: command.correlationId,
          type: 'failure.activate',
          failureId: command.failureId,
        }
      : {
          id: command.id,
          correlationId: command.correlationId,
          type: 'failure.clear',
          failureId: command.failureId,
        };
  if (command.type === 'mechanical.failure.set')
    return command.active
      ? {
          id: command.id,
          correlationId: command.correlationId,
          type: 'failure.activate',
          failureId: command.failureId,
        }
      : {
          id: command.id,
          correlationId: command.correlationId,
          type: 'failure.clear',
          failureId: command.failureId,
        };
  if (command.type === 'scenario.command')
    return {
      id: command.id,
      correlationId: command.correlationId,
      type: 'domain.command',
      domainId: scenarioDomainId,
      action: command.action,
    };
  if (command.type === 'breaker.command')
    return domainCommand(
      command.id,
      'breaker',
      { breakerId: command.breakerId, action: command.action },
      command.correlationId,
    );
  if (command.type === 'generator.command')
    return domainCommand(
      command.id,
      'generator',
      { action: command.action },
      command.correlationId,
    );
  if (command.type === 'pump.command')
    return {
      id: command.id,
      correlationId: command.correlationId,
      type: 'domain.command',
      domainId: mechanicalDomainId,
      action: 'pump',
      payload: { action: command.action },
    };
  if (command.type === 'valve.command')
    return {
      id: command.id,
      correlationId: command.correlationId,
      type: 'domain.command',
      domainId: mechanicalDomainId,
      action: 'valve',
      payload:
        command.positionPercent === undefined
          ? { action: command.action }
          : { action: command.action, positionPercent: command.positionPercent },
    };
  if (command.type === 'chiller.command')
    return {
      id: command.id,
      correlationId: command.correlationId,
      type: 'domain.command',
      domainId: mechanicalDomainId,
      action: 'chiller',
      payload: { action: command.action },
    };
  if (command.type === 'crah.command')
    return {
      id: command.id,
      correlationId: command.correlationId,
      type: 'domain.command',
      domainId: mechanicalDomainId,
      action: 'crah',
      payload: { action: command.action },
    };
  const ups = command as Extract<ElectricalCommand, { readonly type: 'ups.command' }>;
  return domainCommand(ups.id, 'ups', { action: ups.action }, ups.correlationId);
}

/**
 * Creates the only facility runtime. The historic electrical name remains as a compatibility
 * alias for Phase 3 callers; no parallel electrical or mechanical kernel is created.
 */
export function createFacilityKernel(): ElectricalKernel {
  const sharedKernel = createSimulationKernel(sharedDefinitions, {
    domainAdapter: electricalAdapter,
  });
  return {
    sharedKernel,
    getState: () => project(sharedKernel.getState()),
    dispatch: (command) => {
      const result = sharedKernel.dispatch(mapCommand(command));
      if (command.type !== 'scenario.command' || command.action !== 'start' || !result.accepted)
        return result;

      // The scenario is a controller on the shared runtime. Its initiating utility failure is
      // still the existing typed shared-failure command, recorded independently for replay.
      const utilityFailure = sharedKernel.dispatch({
        id: `${command.id}:utility-failure`,
        correlationId: command.correlationId ?? command.id,
        type: 'failure.activate',
        failureId: 'utility-unavailable',
      });
      return {
        accepted: utilityFailure.accepted,
        commandId: command.id,
        events: [...result.events, ...utilityFailure.events],
        evidence: [...result.evidence, ...utilityFailure.evidence],
        ...(utilityFailure.rejection === undefined ? {} : { rejection: utilityFailure.rejection }),
        ...(utilityFailure.stabilization === undefined
          ? { stabilization: result.stabilization }
          : { stabilization: utilityFailure.stabilization }),
      };
    },
    createSnapshot: () => sharedKernel.createSnapshot(),
    restoreSnapshot: (snapshot, commandId) => sharedKernel.restoreSnapshot(snapshot, commandId),
    reset: (commandId) => sharedKernel.reset(commandId),
    replay: (commands) => {
      const replay = sharedKernel.replay(commands);
      return { state: project(replay.state), events: replay.events, checksum: replay.checksum };
    },
    checksum: () => sharedKernel.checksum(),
  };
}

export const createElectricalKernel = createFacilityKernel;

/** Test-only electrical fixture proving the shared kernel reports a domain oscillation. */
export function createElectricalOscillationFixture() {
  const oscillatingAdapter: DomainAdapter = {
    ...electricalAdapter,
    stabilize: (runtime) => {
      const state = domainState(runtime);
      const commandedState =
        state.utility.commandedState === 'available' ? 'unavailable' : 'available';
      return [stateAction({ ...state, utility: { ...state.utility, commandedState } })];
    },
  };
  return createSimulationKernel(
    { ...sharedDefinitions, id: 'mvp-0.1-electrical-oscillation' },
    { domainAdapter: oscillatingAdapter },
  );
}

/** Test-only Phase 4 fixture proving mechanical stabilization uses the shared oscillation guard. */
export function createMechanicalOscillationFixture() {
  const oscillatingAdapter: DomainAdapter = {
    ...electricalAdapter,
    stabilize: (runtime) => {
      const state = domainState(runtime);
      const nextPosition = state.mechanical.valve.commandedPositionPercent === 0 ? 100 : 0;
      return [
        {
          kind: 'event',
          event: {
            type: mechanicalStateEvent,
            data: {
              state: {
                ...state.mechanical,
                valve: {
                  ...state.mechanical.valve,
                  commandedPositionPercent: nextPosition,
                  commandedState: `${nextPosition}% open`,
                },
              } as unknown as JsonValue,
            },
          },
        },
      ];
    },
  };
  return createSimulationKernel(
    { ...sharedDefinitions, id: 'mvp-0.1-mechanical-oscillation' },
    { domainAdapter: oscillatingAdapter },
  );
}
