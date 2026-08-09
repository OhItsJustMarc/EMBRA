import { mechanicalEngineering, mechanicalFailureIds } from '@/mechanical/definitions';
import { solveMechanicalTopology, type MechanicalFailureStates } from '@/mechanical/solver';
import type {
  ChillerState,
  CrahState,
  MechanicalControllerState,
  MechanicalDomainState,
  PumpState,
} from '@/mechanical/types';
import type {
  DomainAction,
  DomainCommand,
  DomainValidation,
  JsonValue,
  RuntimeState,
} from '@/simulation';

const mechanicalStateEvent = 'domain.mechanical.state';
const mechanicalControllerEvent = 'domain.mechanical.controller.transitioned';

function fourState(value: string) {
  return {
    commandedState: value,
    physicalState: value,
    indicatedState: value,
    controllerObservedState: value,
  } as const;
}

export function inactiveMechanicalFailures(): MechanicalFailureStates {
  return Object.fromEntries(
    mechanicalFailureIds.map((id) => [id, false]),
  ) as MechanicalFailureStates;
}

export function mechanicalFailures(runtime: RuntimeState): MechanicalFailureStates {
  return Object.fromEntries(
    mechanicalFailureIds.map((id) => [id, runtime.failures[id]?.active ?? false]),
  ) as MechanicalFailureStates;
}

export function createInitialMechanicalState(): MechanicalDomainState {
  const state: MechanicalDomainState = {
    distribution: fourState('energized'),
    pump: { ...fourState('STOPPED'), state: 'STOPPED', controlMode: 'AUTO', flowConfirmed: false },
    valve: {
      ...fourState('100% open'),
      commandedPositionPercent: 100,
      physicalPositionPercent: 100,
      indicatedPositionPercent: 100,
      controllerObservedPositionPercent: 100,
    },
    chiller: { ...fourState('DISABLED'), state: 'DISABLED' },
    crah: {
      ...fourState('OFF'),
      state: 'OFF',
      fanRunning: false,
      airflowAvailable: false,
    },
    supplyHeader: fourState('static'),
    returnHeader: fourState('static'),
    controller: { state: 'WAITING_FOR_POWER', activeStep: 'Await Mechanical Distribution power' },
    derived: {} as MechanicalDomainState['derived'],
  };
  return reconcileMechanical(state, true, inactiveMechanicalFailures());
}

function eventAction(
  type: `domain.${string}`,
  data: Readonly<Record<string, JsonValue>> = {},
): DomainAction {
  return { kind: 'event', event: { type, data } };
}

function stateAction(state: MechanicalDomainState): DomainAction {
  return eventAction(mechanicalStateEvent, { state: state as unknown as JsonValue });
}

function dueSchedule(
  id: string,
  dueAtMs: number,
  payload: JsonValue,
  correlationId: string,
): DomainAction {
  return {
    kind: 'schedule',
    schedule: {
      scheduleId: id,
      dueAtMs,
      correlationId,
      command: {
        id: `${id}:command`,
        correlationId,
        type: 'domain.command',
        domainId: 'mechanical',
        action: 'due',
        payload,
      },
    },
  };
}

function payloadRecord(payload: JsonValue | undefined): Readonly<Record<string, JsonValue>> {
  return payload !== null && typeof payload === 'object' && !Array.isArray(payload)
    ? (payload as Readonly<Record<string, JsonValue>>)
    : {};
}

function stringValue(
  payload: Readonly<Record<string, JsonValue>>,
  key: string,
): string | undefined {
  const value = payload[key];
  return typeof value === 'string' ? value : undefined;
}

function numberValue(
  payload: Readonly<Record<string, JsonValue>>,
  key: string,
): number | undefined {
  const value = payload[key];
  return typeof value === 'number' ? value : undefined;
}

function evidence(
  id: string,
  passed: boolean,
  message: string,
  kind: 'permissive' | 'interlock' = 'permissive',
) {
  return { id, passed, message, kind } as const;
}

function reject(code: string, message: string, requiredCondition: string): DomainValidation {
  return { accepted: false, rejection: { code, message, requiredCondition } };
}

function setPump(
  state: MechanicalDomainState,
  nextState: PumpState,
  dueAtMs?: number,
  activeTimer?: string,
): MechanicalDomainState {
  if (
    state.pump.state === nextState &&
    state.pump.phaseDueAtMs === dueAtMs &&
    state.pump.activeTimer === activeTimer
  )
    return state;
  return {
    ...state,
    pump: {
      ...state.pump,
      ...fourState(nextState),
      state: nextState,
      phaseDueAtMs: dueAtMs,
      activeTimer,
      flowConfirmed: nextState === 'RUNNING' ? state.pump.flowConfirmed : false,
    },
  };
}

function setChiller(
  state: MechanicalDomainState,
  nextState: ChillerState,
  dueAtMs?: number,
  activeTimer?: string,
): MechanicalDomainState {
  if (
    state.chiller.state === nextState &&
    state.chiller.phaseDueAtMs === dueAtMs &&
    state.chiller.activeTimer === activeTimer
  )
    return state;
  return {
    ...state,
    chiller: {
      ...state.chiller,
      ...fourState(nextState),
      state: nextState,
      phaseDueAtMs: dueAtMs,
      activeTimer,
    },
  };
}

function setCrah(
  state: MechanicalDomainState,
  nextState: CrahState,
  fanRunning: boolean,
  dueAtMs?: number,
): MechanicalDomainState {
  if (
    state.crah.state === nextState &&
    state.crah.fanRunning === fanRunning &&
    state.crah.phaseDueAtMs === dueAtMs
  )
    return state;
  return {
    ...state,
    crah: {
      ...state.crah,
      ...fourState(nextState),
      state: nextState,
      fanRunning,
      airflowAvailable: fanRunning,
      phaseDueAtMs: dueAtMs,
    },
  };
}

function transitionController(
  state: MechanicalDomainState,
  to: MechanicalControllerState,
  atMs: number,
  reason: string,
  correlationId?: string,
  activeTimer?: string,
  dueAtMs?: number,
  timeoutCondition?: string,
): MechanicalDomainState {
  if (state.controller.state === to && state.controller.dueAtMs === dueAtMs) return state;
  return {
    ...state,
    controller: {
      state: to,
      activeStep: reason,
      activeTimer,
      dueAtMs,
      correlationId: correlationId ?? state.controller.correlationId,
      timeoutDueAtMs:
        to === 'WAITING_FOR_POWER' || to === 'COMPLETE' || to === 'TIMEOUT'
          ? undefined
          : state.controller.timeoutDueAtMs,
      timeoutCondition,
      lastTransition: { from: state.controller.state, to, atMs, reason },
    },
  };
}

function controllerActions(
  state: MechanicalDomainState,
  to: MechanicalControllerState,
  now: number,
  reason: string,
  correlationId?: string,
  activeTimer?: string,
  dueAtMs?: number,
  timeoutCondition?: string,
): readonly DomainAction[] {
  const next = transitionController(
    state,
    to,
    now,
    reason,
    correlationId,
    activeTimer,
    dueAtMs,
    timeoutCondition,
  );
  return next === state
    ? []
    : [
        eventAction(mechanicalControllerEvent, { from: state.controller.state, to, reason }),
        stateAction(next),
      ];
}

/** Reconcile sensors and derived path state without owning time or scheduling. */
export function reconcileMechanical(
  state: MechanicalDomainState,
  electricalPowerAvailable: boolean,
  failures: MechanicalFailureStates,
): MechanicalDomainState {
  let next = state;
  const controlPower = electricalPowerAvailable && !failures['mechanical-control-power-loss'];

  if (!electricalPowerAvailable) {
    next = {
      ...next,
      distribution: fourState('de-energized'),
      pump: {
        ...next.pump,
        ...fourState('UNAVAILABLE'),
        state: 'UNAVAILABLE',
        flowConfirmed: false,
      },
      chiller: { ...next.chiller, ...fourState('UNAVAILABLE'), state: 'UNAVAILABLE' },
      crah: {
        ...next.crah,
        ...fourState('UNAVAILABLE'),
        state: 'UNAVAILABLE',
        fanRunning: false,
        airflowAvailable: false,
      },
    };
  } else {
    next = { ...next, distribution: fourState('energized') };
    if (next.pump.state === 'UNAVAILABLE') next = setPump(next, 'STOPPED');
    if (next.chiller.state === 'UNAVAILABLE') next = setChiller(next, 'DISABLED');
    if (next.crah.state === 'UNAVAILABLE') next = setCrah(next, 'OFF', false);
  }

  if (failures['pump-electrical-power-loss']) next = setPump(next, 'UNAVAILABLE');
  if (failures['pump-trip']) next = setPump(next, 'TRIPPED');
  if (failures['chiller-trip']) next = setChiller(next, 'TRIPPED');
  if (failures['crah-fan-failed']) next = setCrah(next, 'AIRFLOW_FAILED', false);

  const pumpIndicatedState = failures['pump-false-running-indication']
    ? next.pump.physicalState === 'RUNNING'
      ? 'STOPPED'
      : 'RUNNING'
    : next.pump.physicalState;
  next = {
    ...next,
    pump: {
      ...next.pump,
      indicatedState: pumpIndicatedState,
    },
  };

  const forcedValvePosition = failures['valve-failed-open']
    ? 100
    : failures['valve-failed-closed']
      ? 0
      : next.valve.physicalPositionPercent;
  const indicatedPosition = failures['valve-false-indication']
    ? forcedValvePosition >= 50
      ? 0
      : 100
    : forcedValvePosition;
  const valve = {
    ...next.valve,
    physicalPositionPercent: forcedValvePosition,
    physicalState: `${forcedValvePosition}% open`,
    indicatedPositionPercent: indicatedPosition,
    indicatedState: `${indicatedPosition}% open`,
    controllerObservedPositionPercent: controlPower
      ? forcedValvePosition
      : next.valve.controllerObservedPositionPercent,
    controllerObservedState: `${controlPower ? forcedValvePosition : next.valve.controllerObservedPositionPercent}% open`,
  };
  next = { ...next, valve };

  const derived = solveMechanicalTopology(next, electricalPowerAvailable, failures);
  const headers = (available: boolean) => fourState(available ? 'flow available' : 'static');
  next = {
    ...next,
    supplyHeader: headers(derived.supplyHeaderAvailable),
    returnHeader: headers(derived.returnHeaderAvailable),
    derived,
  };

  if (next.crah.state === 'AIRFLOW_AVAILABLE' && derived.crahCoolingAvailable)
    next = setCrah(
      next,
      failures['chiller-capacity-limited'] ? 'COOLING_LIMITED' : 'COOLING_AVAILABLE',
      true,
    );
  if (
    ['COOLING_AVAILABLE', 'COOLING_LIMITED'].includes(next.crah.state) &&
    !derived.crahCoolingAvailable
  )
    next = setCrah(
      next,
      derived.crahAirflowAvailable ? 'AIRFLOW_AVAILABLE' : 'OFF',
      derived.crahAirflowAvailable,
    );
  if (next.crah.state === 'COOLING_AVAILABLE' && failures['chiller-capacity-limited'])
    next = setCrah(next, 'COOLING_LIMITED', true);
  if (next.crah.state === 'COOLING_LIMITED' && !failures['chiller-capacity-limited'])
    next = setCrah(next, 'COOLING_AVAILABLE', true);
  if (next.chiller.state === 'AVAILABLE' && derived.crahCoolingAvailable)
    next = setChiller(next, failures['chiller-capacity-limited'] ? 'LIMITED' : 'LOADED');
  if (next.chiller.state === 'LOADED' && failures['chiller-capacity-limited'])
    next = setChiller(next, 'LIMITED');
  if (next.chiller.state === 'LIMITED' && !failures['chiller-capacity-limited'])
    next = setChiller(next, derived.crahCoolingAvailable ? 'LOADED' : 'AVAILABLE');
  if (['LOADED', 'LIMITED'].includes(next.chiller.state) && !derived.flowAvailable)
    next = setChiller(next, 'AVAILABLE');

  return { ...next, derived: solveMechanicalTopology(next, electricalPowerAvailable, failures) };
}

export function validateMechanicalCommand(
  command: DomainCommand,
  state: MechanicalDomainState,
  electricalPowerAvailable: boolean,
  failures: MechanicalFailureStates,
): DomainValidation {
  const payload = payloadRecord(command.payload);
  const controlPower = electricalPowerAvailable && !failures['mechanical-control-power-loss'];
  const powerEvidence = evidence(
    'mechanical-distribution-power',
    electricalPowerAvailable,
    'Mechanical Distribution power must be available.',
  );
  const controlEvidence = evidence(
    'mechanical-control-power',
    controlPower,
    'Mechanical control power must be available.',
  );
  const pumpModeEvidence = evidence(
    'pump-auto-control-mode',
    state.pump.controlMode === 'AUTO',
    'Chilled-Water Pump 1 must remain in the fixed AUTO control mode.',
  );
  if (command.action === 'pump') {
    const action = stringValue(payload, 'action');
    if (!['start', 'stop', 'trip', 'reset'].includes(action ?? ''))
      return reject(
        'invalid-command',
        'Pump command is invalid.',
        'Choose a supported pump action.',
      );
    if (action === 'start' && !electricalPowerAvailable)
      return {
        ...reject(
          'power-unavailable',
          'Pump cannot start without electrical power.',
          'Restore Mechanical Distribution power.',
        ),
        evidence: [powerEvidence],
      };
    if (action === 'start' && failures['pump-electrical-power-loss'])
      return {
        ...reject(
          'power-unavailable',
          'Pump electrical power is unavailable.',
          'Restore the pump electrical feed.',
        ),
        evidence: [powerEvidence],
      };
    if (action === 'start' && !controlPower)
      return {
        ...reject(
          'control-power-unavailable',
          'Pump control power is unavailable.',
          'Restore mechanical control power.',
        ),
        evidence: [powerEvidence, controlEvidence],
      };
    if (action === 'reset' && failures['pump-trip'])
      return reject(
        'trip-active',
        'Pump trip condition remains active.',
        'Clear the pump-trip failure before reset.',
      );
    return { accepted: true, evidence: [powerEvidence, controlEvidence, pumpModeEvidence] };
  }
  if (command.action === 'valve') {
    const action = stringValue(payload, 'action');
    const requested = numberValue(payload, 'positionPercent');
    if (
      !['open', 'close', 'set-position'].includes(action ?? '') ||
      (action === 'set-position' && (requested === undefined || requested < 0 || requested > 100))
    )
      return reject(
        'invalid-command',
        'Valve command is invalid.',
        'Choose open, close, or a position from 0 to 100%.',
      );
    if (!controlPower)
      return {
        ...reject(
          'control-power-unavailable',
          'Valve control power is unavailable.',
          'Restore mechanical control power.',
        ),
        evidence: [powerEvidence, controlEvidence],
      };
    return { accepted: true, evidence: [powerEvidence, controlEvidence] };
  }
  if (command.action === 'chiller') {
    const action = stringValue(payload, 'action');
    if (!['enable', 'disable', 'trip', 'reset'].includes(action ?? ''))
      return reject(
        'invalid-command',
        'Chiller command is invalid.',
        'Choose a supported chiller action.',
      );
    if (action === 'enable' && !electricalPowerAvailable)
      return {
        ...reject(
          'power-unavailable',
          'Chiller cannot enable without electrical power.',
          'Restore Mechanical Distribution power.',
        ),
        evidence: [powerEvidence],
      };
    if (action === 'enable' && !controlPower)
      return {
        ...reject(
          'control-power-unavailable',
          'Chiller control power is unavailable.',
          'Restore mechanical control power.',
        ),
        evidence: [powerEvidence, controlEvidence],
      };
    if (action === 'reset' && failures['chiller-trip'])
      return reject(
        'trip-active',
        'Chiller trip condition remains active.',
        'Clear the chiller-trip failure before reset.',
      );
    return { accepted: true, evidence: [powerEvidence, controlEvidence] };
  }
  if (command.action === 'crah') {
    const action = stringValue(payload, 'action');
    if (!['start', 'stop', 'reset'].includes(action ?? ''))
      return reject(
        'invalid-command',
        'CRAH command is invalid.',
        'Choose a supported CRAH action.',
      );
    if (action === 'start' && !electricalPowerAvailable)
      return {
        ...reject(
          'power-unavailable',
          'CRAH fan cannot start without electrical power.',
          'Restore Mechanical Distribution power.',
        ),
        evidence: [powerEvidence],
      };
    return { accepted: true, evidence: [powerEvidence, controlEvidence] };
  }
  return { accepted: true, evidence: [] };
}

export function handleMechanicalCommand(
  command: DomainCommand,
  state: MechanicalDomainState,
  electricalPowerAvailable: boolean,
  failures: MechanicalFailureStates,
  now: number,
): readonly DomainAction[] {
  const payload = payloadRecord(command.payload);
  const correlationId = command.correlationId ?? command.id;
  if (command.action === 'pump') {
    const action = stringValue(payload, 'action');
    if (action === 'stop')
      return [
        eventAction('domain.mechanical.pump.commanded', { action }),
        stateAction(setPump(state, 'STOPPED')),
      ];
    if (action === 'trip')
      return [
        eventAction('domain.mechanical.pump.tripped'),
        stateAction(setPump(state, 'TRIPPED')),
      ];
    if (action === 'reset')
      return [eventAction('domain.mechanical.pump.reset'), stateAction(setPump(state, 'STOPPED'))];
    const requested = setPump(
      state,
      'START_REQUESTED',
      now + mechanicalEngineering.pumpStartDelayMs,
      'pump-start-delay',
    );
    return [
      eventAction('domain.mechanical.pump.commanded', { action: 'start' }),
      stateAction(requested),
      dueSchedule(
        `mechanical:pump:starting:${now}`,
        now + 1_000,
        { kind: 'pump-starting' },
        correlationId,
      ),
      dueSchedule(
        `mechanical:pump:running:${now}`,
        now + mechanicalEngineering.pumpStartDelayMs,
        { kind: 'pump-running' },
        correlationId,
      ),
      dueSchedule(
        `mechanical:pump:start-timeout:${now}`,
        now + mechanicalEngineering.pumpStartTimeoutMs,
        { kind: 'pump-start-timeout' },
        correlationId,
      ),
    ];
  }
  if (command.action === 'valve') {
    const action = stringValue(payload, 'action');
    const position =
      action === 'open' ? 100 : action === 'close' ? 0 : numberValue(payload, 'positionPercent')!;
    const delay =
      position >= state.valve.physicalPositionPercent
        ? mechanicalEngineering.valveOpeningDelayMs
        : mechanicalEngineering.valveClosingDelayMs;
    const next: MechanicalDomainState = {
      ...state,
      valve: {
        ...state.valve,
        commandedPositionPercent: position,
        commandedState: `${position}% open`,
        pendingPositionPercent: position,
        phaseDueAtMs: now + delay,
      },
    };
    return [
      eventAction('domain.mechanical.valve.commanded', {
        action: action!,
        positionPercent: position,
      }),
      stateAction(next),
      dueSchedule(
        `mechanical:valve:motion:${now}`,
        now + delay,
        { kind: 'valve-motion', positionPercent: position },
        correlationId,
      ),
    ];
  }
  if (command.action === 'chiller') {
    const action = stringValue(payload, 'action');
    if (action === 'disable')
      return [
        eventAction('domain.mechanical.chiller.commanded', { action }),
        stateAction(setChiller(state, 'DISABLED')),
      ];
    if (action === 'trip')
      return [
        eventAction('domain.mechanical.chiller.tripped'),
        stateAction(setChiller(state, 'TRIPPED')),
      ];
    if (action === 'reset')
      return [
        eventAction('domain.mechanical.chiller.reset'),
        stateAction(setChiller(state, 'DISABLED')),
      ];
    const requested = setChiller(
      state,
      state.derived.flowAvailable ? 'ENABLE_REQUESTED' : 'WAITING_FOR_FLOW',
    );
    const actions: DomainAction[] = [
      eventAction('domain.mechanical.chiller.commanded', { action: 'enable' }),
      stateAction(requested),
    ];
    if (state.derived.flowAvailable)
      actions.push(
        dueSchedule(
          `mechanical:chiller:start:${now}`,
          now,
          { kind: 'chiller-start' },
          correlationId,
        ),
      );
    return actions;
  }
  if (command.action === 'crah') {
    const action = stringValue(payload, 'action');
    if (action === 'stop')
      return [
        eventAction('domain.mechanical.crah.commanded', { action }),
        stateAction(setCrah(state, 'OFF', false)),
      ];
    if (action === 'reset')
      return [
        eventAction('domain.mechanical.crah.reset'),
        stateAction(setCrah(state, 'OFF', false)),
      ];
    const starting = setCrah(
      state,
      'FAN_STARTING',
      false,
      now + mechanicalEngineering.crahFanStartDelayMs,
    );
    return [
      eventAction('domain.mechanical.crah.commanded', { action: 'start' }),
      stateAction(starting),
      dueSchedule(
        `mechanical:crah:fan:${now}`,
        starting.crah.phaseDueAtMs!,
        { kind: 'crah-fan-running' },
        correlationId,
      ),
    ];
  }
  if (command.action !== 'due') return [];
  const kind = stringValue(payload, 'kind');
  if (kind === 'pump-starting' && state.pump.state === 'START_REQUESTED')
    return [
      eventAction('domain.mechanical.pump.transitioned', { to: 'STARTING' }),
      stateAction(setPump(state, 'STARTING', state.pump.phaseDueAtMs, 'pump-start-delay')),
    ];
  if (kind === 'pump-running' && ['START_REQUESTED', 'STARTING'].includes(state.pump.state)) {
    if (failures['pump-failed-to-start'])
      return [eventAction('domain.mechanical.pump.running-confirmation-missed')];
    const running = setPump(
      state,
      'RUNNING',
      now + mechanicalEngineering.pumpFlowConfirmationMs,
      'flow-confirmation',
    );
    return [
      eventAction('domain.mechanical.pump.transitioned', { to: 'RUNNING' }),
      stateAction(running),
      dueSchedule(
        `mechanical:pump:flow:${now}`,
        running.pump.phaseDueAtMs!,
        { kind: 'pump-flow-confirmed' },
        correlationId,
      ),
    ];
  }
  if (kind === 'pump-start-timeout' && ['START_REQUESTED', 'STARTING'].includes(state.pump.state))
    return [
      eventAction('domain.mechanical.pump.failed-to-start'),
      stateAction(setPump(state, 'FAILED_TO_START')),
    ];
  if (kind === 'pump-flow-confirmed' && state.pump.state === 'RUNNING') {
    const confirmed = {
      ...state,
      pump: {
        ...state.pump,
        flowConfirmed: !failures['flow-switch-failed'],
        phaseDueAtMs: undefined,
        activeTimer: undefined,
      },
    };
    return [
      eventAction('domain.mechanical.pump.flow-confirmed', {
        confirmed: confirmed.pump.flowConfirmed,
      }),
      stateAction(confirmed),
    ];
  }
  if (kind === 'valve-motion') {
    const position = numberValue(payload, 'positionPercent');
    if (position === undefined || state.valve.pendingPositionPercent !== position) return [];
    if (failures['valve-stuck'])
      return [
        eventAction('domain.mechanical.valve.motion.timeout', { positionPercent: position }),
        stateAction({
          ...state,
          valve: { ...state.valve, pendingPositionPercent: undefined, phaseDueAtMs: undefined },
        }),
      ];
    const physicalPosition = failures['valve-failed-open']
      ? 100
      : failures['valve-failed-closed']
        ? 0
        : position;
    const next = {
      ...state,
      valve: {
        ...state.valve,
        physicalPositionPercent: physicalPosition,
        physicalState: `${physicalPosition}% open`,
        controllerObservedPositionPercent: physicalPosition,
        controllerObservedState: `${physicalPosition}% open`,
        pendingPositionPercent: undefined,
        phaseDueAtMs: undefined,
      },
    };
    return [
      eventAction('domain.mechanical.valve.motion.completed', {
        positionPercent: physicalPosition,
      }),
      stateAction(next),
    ];
  }
  if (
    kind === 'chiller-start' &&
    ['ENABLE_REQUESTED', 'WAITING_FOR_FLOW'].includes(state.chiller.state)
  ) {
    if (!state.derived.flowAvailable) return [stateAction(setChiller(state, 'WAITING_FOR_FLOW'))];
    const starting = setChiller(
      state,
      'STARTING',
      now + mechanicalEngineering.chillerStartDelayMs,
      'chiller-start-delay',
    );
    return [
      eventAction('domain.mechanical.chiller.transitioned', { to: 'STARTING' }),
      stateAction(starting),
      dueSchedule(
        `mechanical:chiller:available:${now}`,
        starting.chiller.phaseDueAtMs!,
        { kind: 'chiller-available' },
        correlationId,
      ),
      dueSchedule(
        `mechanical:chiller:enable-timeout:${now}`,
        now + mechanicalEngineering.chillerEnableTimeoutMs,
        { kind: 'chiller-enable-timeout' },
        correlationId,
      ),
    ];
  }
  if (kind === 'chiller-available' && state.chiller.state === 'STARTING') {
    if (failures['chiller-failed-to-enable'])
      return [eventAction('domain.mechanical.chiller.availability-confirmation-missed')];
    if (!state.derived.flowAvailable) return [stateAction(setChiller(state, 'WAITING_FOR_FLOW'))];
    return [
      eventAction('domain.mechanical.chiller.transitioned', { to: 'AVAILABLE' }),
      stateAction(setChiller(state, 'AVAILABLE')),
    ];
  }
  if (kind === 'chiller-enable-timeout' && state.chiller.state === 'STARTING')
    return [
      eventAction('domain.mechanical.chiller.failed-to-enable'),
      stateAction(setChiller(state, 'FAILED_TO_ENABLE')),
    ];
  if (kind === 'crah-fan-running' && state.crah.state === 'FAN_STARTING') {
    if (failures['crah-fan-failed'])
      return [
        eventAction('domain.mechanical.crah.airflow-failed'),
        stateAction(setCrah(state, 'AIRFLOW_FAILED', false)),
      ];
    return [
      eventAction('domain.mechanical.crah.transitioned', { to: 'AIRFLOW_AVAILABLE' }),
      stateAction(setCrah(state, 'AIRFLOW_AVAILABLE', true)),
    ];
  }
  if (kind === 'restart-validation' && state.controller.state === 'VALIDATING_RESTORATION') {
    const requested = setPump(
      state,
      'START_REQUESTED',
      now + mechanicalEngineering.pumpStartDelayMs,
      'pump-start-delay',
    );
    const next = transitionController(
      requested,
      'STARTING_PUMP',
      now,
      'Pump start requested',
      correlationId,
    );
    return [
      eventAction(mechanicalControllerEvent, {
        from: 'VALIDATING_RESTORATION',
        to: 'STARTING_PUMP',
        reason: 'power validated',
      }),
      eventAction('domain.mechanical.pump.commanded', { action: 'start' }),
      stateAction(next),
      dueSchedule(
        `mechanical:pump:starting:${now}`,
        now + 1_000,
        { kind: 'pump-starting' },
        correlationId,
      ),
      dueSchedule(
        `mechanical:pump:running:${now}`,
        now + mechanicalEngineering.pumpStartDelayMs,
        { kind: 'pump-running' },
        correlationId,
      ),
      dueSchedule(
        `mechanical:pump:start-timeout:${now}`,
        now + mechanicalEngineering.pumpStartTimeoutMs,
        { kind: 'pump-start-timeout' },
        correlationId,
      ),
    ];
  }
  if (kind === 'restart-timeout' && state.controller.state !== 'COMPLETE')
    return controllerActions(
      state,
      'TIMEOUT',
      now,
      'Mechanical restart timed out',
      correlationId,
      undefined,
      undefined,
      'Required mechanical confirmation did not arrive.',
    );
  return [];
}

export function stabilizeMechanicalDomain(
  state: MechanicalDomainState,
  electricalPowerAvailable: boolean,
  failures: MechanicalFailureStates,
  now: number,
  fallbackCorrelationId: string,
): readonly DomainAction[] {
  const reconciled = reconcileMechanical(state, electricalPowerAvailable, failures);
  if (JSON.stringify(reconciled) !== JSON.stringify(state)) return [stateAction(reconciled)];
  const correlationId = state.controller.correlationId ?? fallbackCorrelationId;
  if (
    failures['mechanical-restart-timeout'] &&
    !['WAITING_FOR_POWER', 'COMPLETE', 'TIMEOUT'].includes(state.controller.state)
  )
    return controllerActions(
      state,
      'TIMEOUT',
      now,
      'Injected mechanical restart timeout',
      correlationId,
      undefined,
      undefined,
      'Injected timeout.',
    );
  if (!electricalPowerAvailable && state.controller.state !== 'WAITING_FOR_POWER')
    return controllerActions(
      state,
      'WAITING_FOR_POWER',
      now,
      'Mechanical Distribution power lost',
      correlationId,
    );
  if (electricalPowerAvailable && state.controller.state === 'WAITING_FOR_POWER') {
    // Phase 5 supplies its scenario correlation through the existing shared-kernel
    // adapter. Standalone Phase 4 operation keeps its prior fallback correlation.
    const restartCorrelation = fallbackCorrelationId;
    const dueAtMs = now + mechanicalEngineering.restartValidationMs;
    const validating = transitionController(
      state,
      'VALIDATING_RESTORATION',
      now,
      'Mechanical Distribution restored',
      restartCorrelation,
      'restoration-validation',
      dueAtMs,
    );
    const withTimeout = {
      ...validating,
      controller: {
        ...validating.controller,
        timeoutDueAtMs: now + mechanicalEngineering.restartTimeoutMs,
      },
    };
    return [
      eventAction(mechanicalControllerEvent, {
        from: 'WAITING_FOR_POWER',
        to: 'VALIDATING_RESTORATION',
        reason: 'power restored',
      }),
      stateAction(withTimeout),
      dueSchedule(
        `mechanical:restart:validation:${now}`,
        dueAtMs,
        { kind: 'restart-validation' },
        restartCorrelation,
      ),
      dueSchedule(
        `mechanical:restart:timeout:${now}`,
        now + mechanicalEngineering.restartTimeoutMs,
        { kind: 'restart-timeout' },
        restartCorrelation,
      ),
    ];
  }
  if (state.controller.state === 'STARTING_PUMP' && state.pump.state === 'RUNNING')
    return controllerActions(
      state,
      'WAITING_FOR_FLOW',
      now,
      'Pump running; waiting for confirmed flow',
      correlationId,
    );
  if (state.controller.state === 'WAITING_FOR_FLOW' && state.derived.flowAvailable) {
    const enabling = transitionController(
      state,
      'ENABLING_CHILLER',
      now,
      'Flow confirmed; chiller enable requested',
      correlationId,
    );
    const requested = setChiller(enabling, 'ENABLE_REQUESTED');
    return [
      eventAction(mechanicalControllerEvent, {
        from: 'WAITING_FOR_FLOW',
        to: 'ENABLING_CHILLER',
        reason: 'flow confirmed',
      }),
      eventAction('domain.mechanical.chiller.commanded', { action: 'enable' }),
      stateAction(requested),
      dueSchedule(`mechanical:chiller:start:${now}`, now, { kind: 'chiller-start' }, correlationId),
    ];
  }
  if (
    state.controller.state === 'ENABLING_CHILLER' &&
    ['STARTING', 'WAITING_FOR_FLOW'].includes(state.chiller.state)
  )
    return controllerActions(
      state,
      'WAITING_FOR_CHILLER',
      now,
      'Waiting for Chiller 1 availability',
      correlationId,
    );
  if (state.controller.state === 'WAITING_FOR_CHILLER' && state.derived.chillerAvailable) {
    const starting = setCrah(
      state,
      'FAN_STARTING',
      false,
      now + mechanicalEngineering.crahFanStartDelayMs,
    );
    const next = transitionController(
      starting,
      'STARTING_CRAH',
      now,
      'Chiller available; CRAH fan start requested',
      correlationId,
    );
    return [
      eventAction(mechanicalControllerEvent, {
        from: 'WAITING_FOR_CHILLER',
        to: 'STARTING_CRAH',
        reason: 'chiller available',
      }),
      eventAction('domain.mechanical.crah.commanded', { action: 'start' }),
      stateAction(next),
      dueSchedule(
        `mechanical:crah:fan:${now}`,
        now + mechanicalEngineering.crahFanStartDelayMs,
        { kind: 'crah-fan-running' },
        correlationId,
      ),
    ];
  }
  if (state.controller.state === 'STARTING_CRAH' && state.derived.crahCoolingAvailable)
    return controllerActions(
      state,
      'COMPLETE',
      now,
      'Stable mechanical cooling operation',
      correlationId,
    );
  return [];
}

export function mechanicalAlarmConditions(
  state: MechanicalDomainState,
  failures: MechanicalFailureStates,
): Readonly<Record<string, boolean>> {
  const operating = !['WAITING_FOR_POWER', 'VALIDATING_RESTORATION'].includes(
    state.controller.state,
  );
  return {
    'pump-failed-to-start': state.pump.state === 'FAILED_TO_START',
    'pump-tripped': state.pump.state === 'TRIPPED' || failures['pump-trip'],
    'pump-state-disagreement': state.pump.indicatedState !== state.pump.physicalState,
    'mechanical-power-unavailable': !state.derived.electricalPowerAvailable,
    'loss-of-flow': operating && !state.derived.flowAvailable,
    'flow-indication-disagreement':
      state.pump.state === 'RUNNING' &&
      (!state.pump.flowConfirmed || failures['flow-switch-failed']),
    'valve-failure':
      failures['valve-failed-open'] || failures['valve-failed-closed'] || failures['valve-stuck'],
    'valve-position-disagreement':
      state.valve.physicalPositionPercent !== state.valve.indicatedPositionPercent,
    'chiller-failed-to-enable': state.chiller.state === 'FAILED_TO_ENABLE',
    'chiller-tripped': state.chiller.state === 'TRIPPED' || failures['chiller-trip'],
    'cooling-capacity-limited': failures['chiller-capacity-limited'],
    'crah-airflow-failure': state.crah.state === 'AIRFLOW_FAILED',
    'cooling-unavailable':
      operating && state.crah.airflowAvailable && !state.derived.crahCoolingAvailable,
    'mechanical-automation-timeout':
      state.controller.state === 'TIMEOUT' || failures['mechanical-restart-timeout'],
  };
}
