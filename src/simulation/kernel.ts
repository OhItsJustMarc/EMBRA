import { checksumRuntimeState } from '@/simulation/checksum';
import { cloneAndFreeze } from '@/simulation/immutable';
import { evaluateBooleanRule, evaluateRequirements, evaluateRule } from '@/simulation/rules';
import {
  createInitialRuntimeState,
  getDefinitionById,
  validateDefinitions,
  writeStabilizedValue,
} from '@/simulation/state';
import type {
  CommandRejection,
  CommandResult,
  ControllerDefinition,
  DomainAction,
  DomainAdapter,
  DomainEvent,
  DomainEventType,
  KernelOptions,
  RequirementEvidence,
  RuntimeState,
  ScheduledItem,
  SimulationCommand,
  SimulationDefinitions,
  SimulationKernel,
  StabilizationReport,
} from '@/simulation/types';

interface ValidationSuccess {
  readonly accepted: true;
  readonly evidence: readonly RequirementEvidence[];
}

interface ValidationFailure {
  readonly accepted: false;
  readonly evidence: readonly RequirementEvidence[];
  readonly rejection: CommandRejection;
}

type ValidationResult = ValidationSuccess | ValidationFailure;

interface DispatchOrigin {
  readonly causationId: string;
  readonly correlationId: string;
}

function sortScheduledItems(items: readonly ScheduledItem[]): readonly ScheduledItem[] {
  return [...items].sort(
    (left, right) =>
      left.dueAtMs - right.dueAtMs || left.order - right.order || left.id.localeCompare(right.id),
  );
}

function getString(data: Readonly<Record<string, unknown>>, key: string): string {
  const value = data[key];
  if (typeof value !== 'string') {
    throw new Error(`Kernel event data "${key}" must be a string.`);
  }

  return value;
}

function getNumber(data: Readonly<Record<string, unknown>>, key: string): number {
  const value = data[key];
  if (typeof value !== 'number') {
    throw new Error(`Kernel event data "${key}" must be a number.`);
  }

  return value;
}

function getBoolean(data: Readonly<Record<string, unknown>>, key: string): boolean {
  const value = data[key];
  if (typeof value !== 'boolean') {
    throw new Error(`Kernel event data "${key}" must be a boolean.`);
  }

  return value;
}

function asScheduledItem(value: unknown): ScheduledItem {
  if (value === null || typeof value !== 'object') {
    throw new Error('Kernel event data "item" must be a scheduled item.');
  }

  return value as ScheduledItem;
}

function asSimulationCommand(value: unknown): SimulationCommand {
  if (value === null || typeof value !== 'object') {
    throw new Error('Kernel event data "command" must be a simulation command.');
  }

  return value as SimulationCommand;
}

function asRuntimeState(value: unknown): RuntimeState {
  if (value === null || typeof value !== 'object') {
    throw new Error('Kernel event data "snapshot" must be runtime state.');
  }

  return value as RuntimeState;
}

function createRejection(code: CommandRejection['code'], message: string): CommandRejection {
  return { code, message };
}

function isPositiveInteger(value: number): boolean {
  return Number.isInteger(value) && value > 0;
}

function isFiniteNonNegativeInteger(value: number): boolean {
  return Number.isFinite(value) && Number.isInteger(value) && value >= 0;
}

function stateWithRecord<T>(
  state: RuntimeState,
  key: 'equipment' | 'controllers' | 'alarms' | 'failures' | 'timers',
  id: string,
  value: T,
): RuntimeState {
  const record = state[key] as Readonly<Record<string, unknown>>;

  return {
    ...state,
    [key]: {
      ...record,
      [id]: value,
    },
  } as RuntimeState;
}

function reduceEvent(
  state: RuntimeState,
  event: DomainEvent,
  definitions: SimulationDefinitions,
  domainAdapter: DomainAdapter | undefined,
): RuntimeState {
  switch (event.type) {
    case 'command.accepted': {
      const shouldRecord = getBoolean(event.data, 'recordCommand');
      if (!shouldRecord) {
        return state;
      }

      return {
        ...state,
        commandLog: [...state.commandLog, asSimulationCommand(event.data.command)],
      };
    }
    case 'clock.started':
      return { ...state, clock: { ...state.clock, status: 'running' } };
    case 'clock.paused':
      return { ...state, clock: { ...state.clock, status: 'paused' } };
    case 'clock.speed-set':
      return { ...state, clock: { ...state.clock, speed: getNumber(event.data, 'speed') } };
    case 'clock.advanced':
      return {
        ...state,
        clock: { ...state.clock, currentTimeMs: getNumber(event.data, 'toTimeMs') },
      };
    case 'equipment.commanded': {
      const equipmentId = getString(event.data, 'equipmentId');
      const equipment = state.equipment[equipmentId];
      if (equipment === undefined) {
        throw new Error(`Cannot command unknown equipment "${equipmentId}".`);
      }

      return stateWithRecord(state, 'equipment', equipmentId, {
        ...equipment,
        commandedState: getString(event.data, 'commandedState'),
      });
    }
    case 'timer.started': {
      const timer = event.data.timer;
      if (timer === null || typeof timer !== 'object') {
        throw new Error('Kernel event data "timer" must be a timer state.');
      }

      const timerId = getString(event.data, 'timerId');
      const item = asScheduledItem(event.data.item);
      return {
        ...state,
        timers: {
          ...state.timers,
          [timerId]: timer,
        },
        scheduler: {
          nextOrder: state.scheduler.nextOrder + 1,
          items: sortScheduledItems([...state.scheduler.items, item]),
        },
      } as RuntimeState;
    }
    case 'timer.expired': {
      const timerId = getString(event.data, 'timerId');
      const timer = state.timers[timerId];
      if (timer === undefined) {
        throw new Error(`Cannot expire unknown timer "${timerId}".`);
      }

      return stateWithRecord(state, 'timers', timerId, { ...timer, active: false });
    }
    case 'scheduler.scheduled': {
      const item = asScheduledItem(event.data.item);
      return {
        ...state,
        scheduler: {
          nextOrder: state.scheduler.nextOrder + 1,
          items: sortScheduledItems([...state.scheduler.items, item]),
        },
      };
    }
    case 'scheduler.executed': {
      const scheduleId = getString(event.data, 'scheduleId');
      return {
        ...state,
        scheduler: {
          ...state.scheduler,
          items: state.scheduler.items.filter((item) => item.id !== scheduleId),
        },
      };
    }
    case 'controller.transitioned': {
      const controllerId = getString(event.data, 'controllerId');
      const controller = state.controllers[controllerId];
      if (controller === undefined) {
        throw new Error(`Cannot transition unknown controller "${controllerId}".`);
      }

      const to = getString(event.data, 'to');
      return stateWithRecord(state, 'controllers', controllerId, {
        state: to,
        activeStep: to,
        lastTransition: {
          from: getString(event.data, 'from'),
          to,
          signal: getString(event.data, 'signal'),
          atMs: event.atMs,
        },
      });
    }
    case 'alarm.activated':
    case 'alarm.cleared': {
      const alarmId = getString(event.data, 'alarmId');
      const alarm = state.alarms[alarmId];
      if (alarm === undefined) {
        throw new Error(`Cannot update unknown alarm "${alarmId}".`);
      }

      return stateWithRecord(state, 'alarms', alarmId, {
        active: event.type === 'alarm.activated',
        acknowledged: event.type === 'alarm.activated' ? false : alarm.acknowledged,
        lastChangedAtMs: event.atMs,
      });
    }
    case 'alarm.acknowledged': {
      const alarmId = getString(event.data, 'alarmId');
      const alarm = state.alarms[alarmId];
      if (alarm === undefined) {
        throw new Error(`Cannot acknowledge unknown alarm "${alarmId}".`);
      }
      return stateWithRecord(state, 'alarms', alarmId, { ...alarm, acknowledged: true });
    }
    case 'failure.activated':
    case 'failure.cleared': {
      const failureId = getString(event.data, 'failureId');
      const failure = state.failures[failureId];
      if (failure === undefined) {
        throw new Error(`Cannot update unknown failure "${failureId}".`);
      }

      return stateWithRecord(state, 'failures', failureId, {
        active: event.type === 'failure.activated',
        ...(event.type === 'failure.activated' ? { activatedAtMs: event.atMs } : {}),
      });
    }
    case 'state.stabilized':
      return writeStabilizedValue(
        state,
        getString(event.data, 'targetPath'),
        getString(event.data, 'value'),
      );
    case 'stabilization.completed':
      return {
        ...state,
        stabilization: {
          status: 'stable',
          iterations: getNumber(event.data, 'iterations'),
        },
      };
    case 'stabilization.failed':
      return {
        ...state,
        stabilization: {
          status: getString(event.data, 'status') as 'iteration-limit' | 'oscillation',
          iterations: getNumber(event.data, 'iterations'),
          detail: getString(event.data, 'detail'),
        },
      };
    case 'simulation.reset':
      return createInitialRuntimeState(definitions, domainAdapter?.initialState);
    case 'command.rejected':
      return state;
    case 'snapshot.restored':
      return asRuntimeState(event.data.snapshot);
    default: {
      const reduced = domainAdapter?.reduceEvent(state, event);
      if (reduced !== undefined) return reduced;
      throw new Error(`Unhandled event type "${event.type}".`);
    }
  }
}

function getStabilizationSignature(state: RuntimeState, targetPaths: readonly string[]): string {
  return targetPaths
    .map((path) => {
      const [, root, equipmentId, property] = path.split('/');
      const equipment = equipmentId === undefined ? undefined : state.equipment[equipmentId];
      if (root !== 'equipment' || equipment === undefined || property === undefined) {
        return `${path}=invalid`;
      }

      return `${path}=${equipment[property as keyof typeof equipment]}`;
    })
    .join('|');
}

function createClockCommand(
  id: string,
  correlationId: string | undefined,
  type:
    | 'clock.start'
    | 'clock.pause'
    | 'clock.set-speed'
    | 'clock.step'
    | 'clock.advance'
    | 'simulation.reset',
  data: Readonly<Record<string, number>> = {},
): SimulationCommand {
  return correlationId === undefined
    ? ({ id, type, ...data } as SimulationCommand)
    : ({ id, correlationId, type, ...data } as SimulationCommand);
}

export function createSimulationKernel(
  inputDefinitions: SimulationDefinitions,
  options: KernelOptions = {},
): SimulationKernel {
  validateDefinitions(inputDefinitions);
  const definitions = cloneAndFreeze(inputDefinitions);
  const domainAdapter = options.domainAdapter;
  let runtime =
    options.initialState === undefined
      ? createInitialRuntimeState(definitions, options.domainAdapter?.initialState)
      : cloneAndFreeze(options.initialState);

  if (runtime.definitionsId !== definitions.id) {
    throw new Error('Initial runtime state belongs to different simulation definitions.');
  }

  function makeEvent(
    type: DomainEventType,
    causationId: string,
    correlationId: string,
    data: Readonly<Record<string, unknown>> = {},
  ): DomainEvent {
    return cloneAndFreeze({
      id: `event-${runtime.nextEventSequence}`,
      sequence: runtime.nextEventSequence,
      type,
      atMs: runtime.clock.currentTimeMs,
      causationId,
      correlationId,
      data,
    });
  }

  function emit(
    events: DomainEvent[],
    type: DomainEventType,
    origin: DispatchOrigin,
    data: Readonly<Record<string, unknown>> = {},
  ): DomainEvent {
    const event = makeEvent(type, origin.causationId, origin.correlationId, data);
    const reduced = reduceEvent(runtime, event, definitions, domainAdapter);
    runtime = cloneAndFreeze({
      ...reduced,
      events: [...reduced.events, event],
      nextEventSequence: event.sequence + 1,
    });
    events.push(event);
    return event;
  }

  function reject(
    command: SimulationCommand,
    evidence: readonly RequirementEvidence[],
    rejection: CommandRejection,
  ): CommandResult {
    const correlationId = command.correlationId ?? command.id;
    const event = cloneAndFreeze({
      ...makeEvent('command.rejected', command.id, correlationId, { rejection }),
      id: `rejection-${command.id}`,
    });

    return {
      accepted: false,
      commandId: command.id,
      events: [event],
      evidence,
      rejection,
    };
  }

  function emitDomainActions(
    events: DomainEvent[],
    origin: DispatchOrigin,
    actions: readonly DomainAction[],
  ): void {
    for (const action of actions) {
      if (action.kind === 'event') {
        emit(
          events,
          action.event.type,
          action.event.correlationId === undefined
            ? origin
            : { ...origin, correlationId: action.event.correlationId },
          action.event.data ?? {},
        );
        continue;
      }

      const schedule = action.schedule;
      const item: ScheduledItem = {
        id: schedule.scheduleId,
        dueAtMs: schedule.dueAtMs,
        order: runtime.scheduler.nextOrder,
        work: { kind: 'command', command: schedule.command },
        causationId: origin.causationId,
        correlationId: schedule.correlationId ?? origin.correlationId,
      };
      emit(
        events,
        'scheduler.scheduled',
        schedule.correlationId === undefined
          ? origin
          : { ...origin, correlationId: schedule.correlationId },
        { item },
      );
    }
  }

  function runDomainClockAdvance(
    events: DomainEvent[],
    origin: DispatchOrigin,
    fromTimeMs: number,
    toTimeMs: number,
  ): void {
    const actions = domainAdapter?.onClockAdvanced?.(runtime, fromTimeMs, toTimeMs) ?? [];
    emitDomainActions(events, origin, actions);
  }

  function validate(command: SimulationCommand): ValidationResult {
    if (command.id.trim().length === 0) {
      return {
        accepted: false,
        evidence: [],
        rejection: createRejection('invalid-command', 'Commands require a non-empty id.'),
      };
    }

    if (runtime.commandLog.some((existing) => existing.id === command.id)) {
      return {
        accepted: false,
        evidence: [],
        rejection: createRejection(
          'duplicate-command',
          `Command "${command.id}" was already applied.`,
        ),
      };
    }

    switch (command.type) {
      case 'clock.start':
        return runtime.clock.status === 'paused'
          ? { accepted: true, evidence: [] }
          : {
              accepted: false,
              evidence: [],
              rejection: createRejection(
                'invalid-clock-state',
                'The simulation clock is already running.',
              ),
            };
      case 'clock.pause':
        return runtime.clock.status === 'running'
          ? { accepted: true, evidence: [] }
          : {
              accepted: false,
              evidence: [],
              rejection: createRejection(
                'invalid-clock-state',
                'The simulation clock is already paused.',
              ),
            };
      case 'clock.set-speed':
        return Number.isFinite(command.speed) && command.speed > 0
          ? { accepted: true, evidence: [] }
          : {
              accepted: false,
              evidence: [],
              rejection: createRejection(
                'invalid-speed',
                'Simulation speed must be a positive finite number.',
              ),
            };
      case 'clock.step':
        return isPositiveInteger(command.durationMs)
          ? { accepted: true, evidence: [] }
          : {
              accepted: false,
              evidence: [],
              rejection: createRejection(
                'invalid-duration',
                'Step duration must be a positive integer number of milliseconds.',
              ),
            };
      case 'clock.advance':
        if (!isPositiveInteger(command.durationMs)) {
          return {
            accepted: false,
            evidence: [],
            rejection: createRejection(
              'invalid-duration',
              'Advance duration must be a positive integer number of milliseconds.',
            ),
          };
        }

        return runtime.clock.status === 'running'
          ? { accepted: true, evidence: [] }
          : {
              accepted: false,
              evidence: [],
              rejection: createRejection(
                'invalid-clock-state',
                'The simulation clock must be running to advance.',
              ),
            };
      case 'equipment.command': {
        const definition = getDefinitionById(definitions.equipment, command.equipmentId);
        if (definition === undefined) {
          return {
            accepted: false,
            evidence: [],
            rejection: createRejection(
              'unknown-equipment',
              `Equipment "${command.equipmentId}" is not defined.`,
            ),
          };
        }

        if (!definition.allowedCommandedStates.includes(command.commandedState)) {
          return {
            accepted: false,
            evidence: [],
            rejection: createRejection(
              'invalid-command',
              `Equipment "${command.equipmentId}" does not allow commanded state "${command.commandedState}".`,
            ),
          };
        }

        const evidence = evaluateRequirements(
          definitions.requirements,
          [...(definition.permissiveIds ?? []), ...(definition.interlockIds ?? [])],
          runtime,
        );
        const activeInterlock = evidence.find((item) => item.kind === 'interlock' && !item.passed);
        if (activeInterlock !== undefined) {
          return {
            accepted: false,
            evidence,
            rejection: createRejection('interlock-active', activeInterlock.message),
          };
        }

        const failedPermissive = evidence.find(
          (item) => item.kind === 'permissive' && !item.passed,
        );
        if (failedPermissive !== undefined) {
          return {
            accepted: false,
            evidence,
            rejection: createRejection('permissive-unsatisfied', failedPermissive.message),
          };
        }

        return { accepted: true, evidence };
      }
      case 'timer.start': {
        const timer = runtime.timers[command.timerId];
        return command.timerId.length > 0 && isPositiveInteger(command.durationMs) && !timer?.active
          ? { accepted: true, evidence: [] }
          : {
              accepted: false,
              evidence: [],
              rejection: createRejection(
                'invalid-duration',
                `Timer "${command.timerId}" must be inactive and have a positive integer duration.`,
              ),
            };
      }
      case 'controller.signal': {
        const definition = getDefinitionById(definitions.controllers, command.controllerId);
        const controller = runtime.controllers[command.controllerId];
        if (definition === undefined || controller === undefined) {
          return {
            accepted: false,
            evidence: [],
            rejection: createRejection(
              'unknown-controller',
              `Controller "${command.controllerId}" is not defined.`,
            ),
          };
        }

        const transition = getTransition(definition, controller.state, command.signal, runtime);
        return transition === undefined
          ? {
              accepted: false,
              evidence: [],
              rejection: createRejection(
                'invalid-transition',
                `Controller "${command.controllerId}" cannot accept signal "${command.signal}" from "${controller.state}".`,
              ),
            }
          : { accepted: true, evidence: [] };
      }
      case 'failure.activate':
      case 'failure.clear': {
        const definition = getDefinitionById(definitions.failures, command.failureId);
        if (definition === undefined) {
          return {
            accepted: false,
            evidence: [],
            rejection: createRejection(
              'unknown-failure',
              `Failure "${command.failureId}" is not defined.`,
            ),
          };
        }

        if (command.type === 'failure.clear' && !definition.clearable) {
          return {
            accepted: false,
            evidence: [],
            rejection: createRejection(
              'failure-not-clearable',
              `Failure "${command.failureId}" cannot be cleared by command.`,
            ),
          };
        }

        return { accepted: true, evidence: [] };
      }
      case 'alarm.acknowledge':
        return runtime.alarms[command.alarmId] === undefined
          ? {
              accepted: false,
              evidence: [],
              rejection: createRejection(
                'invalid-command',
                `Alarm "${command.alarmId}" is not defined.`,
              ),
            }
          : { accepted: true, evidence: [] };
      case 'domain.command': {
        const adapter = domainAdapter;
        if (adapter === undefined || !adapter.isCommand(command)) {
          return {
            accepted: false,
            evidence: [],
            rejection: createRejection(
              'invalid-command',
              `Domain command "${command.domainId}" is unavailable.`,
            ),
          };
        }
        const result = adapter.validateCommand(command, runtime);
        return result.accepted
          ? { accepted: true, evidence: result.evidence ?? [] }
          : {
              accepted: false,
              evidence: result.evidence ?? [],
              rejection:
                result.rejection ??
                createRejection(
                  'invalid-command',
                  `Domain command "${command.action}" was rejected.`,
                ),
            };
      }
      case 'scheduler.schedule':
        return isFiniteNonNegativeInteger(command.dueAtMs) &&
          command.dueAtMs >= runtime.clock.currentTimeMs &&
          command.scheduleId.length > 0 &&
          !runtime.scheduler.items.some((item) => item.id === command.scheduleId)
          ? { accepted: true, evidence: [] }
          : {
              accepted: false,
              evidence: [],
              rejection: createRejection(
                'invalid-schedule',
                'Scheduled work requires a unique id and a due time at or after simulation time.',
              ),
            };
      case 'runtime.stabilize':
      case 'simulation.reset':
        return { accepted: true, evidence: [] };
      default: {
        const unhandled: never = command;
        throw new Error(`Unhandled command ${(unhandled as { readonly type: string }).type}.`);
      }
    }
  }

  function getTransition(
    definition: ControllerDefinition,
    state: string,
    signal: string,
    currentRuntime: RuntimeState,
  ) {
    const candidates = definition.transitions.filter(
      (transition) => transition.from === state && transition.signal === signal,
    );
    if (candidates.length > 1) {
      throw new Error(
        `Controller "${definition.id}" has ambiguous transitions for "${state}" and "${signal}".`,
      );
    }

    const transition = candidates[0];
    if (transition?.guard !== undefined && !evaluateBooleanRule(transition.guard, currentRuntime)) {
      return undefined;
    }

    return transition;
  }

  function reconcileAlarms(events: DomainEvent[], origin: DispatchOrigin): void {
    const alarmDefinitions = [...(definitions.alarms ?? [])].sort((left, right) =>
      left.id.localeCompare(right.id),
    );
    const maximumRounds = definitions.maxStabilizationIterations ?? 16;

    for (let round = 0; round < maximumRounds; round += 1) {
      let changed = false;
      for (const definition of alarmDefinitions) {
        const alarm = runtime.alarms[definition.id];
        if (alarm === undefined) {
          throw new Error(`Alarm "${definition.id}" has no runtime state.`);
        }

        const shouldBeActive =
          definition.when === undefined
            ? (domainAdapter?.alarmConditions?.(runtime)[definition.id] ?? false)
            : evaluateBooleanRule(definition.when, runtime);
        if (alarm.active !== shouldBeActive) {
          const correlationId = domainAdapter?.alarmCorrelationId?.(runtime, definition.id);
          emit(
            events,
            shouldBeActive ? 'alarm.activated' : 'alarm.cleared',
            correlationId === undefined ? origin : { ...origin, correlationId },
            {
              alarmId: definition.id,
            },
          );
          changed = true;
        }
      }

      if (!changed) {
        return;
      }
    }

    throw new Error('Alarm evaluation did not stabilize within the configured iteration limit.');
  }

  function runStabilization(events: DomainEvent[], origin: DispatchOrigin): StabilizationReport {
    const rules = [...(definitions.stabilizationRules ?? [])].sort((left, right) =>
      left.id.localeCompare(right.id),
    );
    const maximumIterations = definitions.maxStabilizationIterations ?? 16;
    const signatures = new Set<string>();
    const targetPaths = rules.map((rule) => rule.targetPath);

    for (let iteration = 0; iteration < maximumIterations; iteration += 1) {
      const signature = [
        getStabilizationSignature(runtime, targetPaths),
        domainAdapter?.stabilizationSignature?.(runtime) ?? '',
      ].join('||');
      if (signatures.has(signature)) {
        const detail = 'Repeated stabilization state detected.';
        emit(events, 'stabilization.failed', origin, {
          status: 'oscillation',
          iterations: iteration,
          detail,
        });
        return { status: 'oscillation', iterations: iteration, detail };
      }
      signatures.add(signature);

      let changed = false;
      for (const rule of rules) {
        if (rule.when !== undefined && !evaluateBooleanRule(rule.when, runtime)) {
          continue;
        }

        const [, root, equipmentId, property] = rule.targetPath.split('/');
        const equipment = equipmentId === undefined ? undefined : runtime.equipment[equipmentId];
        const currentValue =
          root !== 'equipment' || equipment === undefined || property === undefined
            ? undefined
            : equipment[property as keyof typeof equipment];
        const value = evaluateRule(rule.value, runtime);

        if (currentValue !== value) {
          if (typeof value !== 'string') {
            throw new Error(
              `Stabilization rule "${rule.id}" must resolve to a string equipment state in Phase 2.`,
            );
          }
          emit(events, 'state.stabilized', origin, {
            ruleId: rule.id,
            targetPath: rule.targetPath,
            value,
          });
          changed = true;
        }
      }

      const domainActions = domainAdapter?.stabilize?.(runtime) ?? [];
      if (domainActions.length > 0) {
        emitDomainActions(events, origin, domainActions);
        changed = true;
      }

      if (!changed) {
        emit(events, 'stabilization.completed', origin, { iterations: iteration });
        return { status: 'stable', iterations: iteration };
      }
    }

    const detail = 'Maximum stabilization iterations reached.';
    emit(events, 'stabilization.failed', origin, {
      status: 'iteration-limit',
      iterations: maximumIterations,
      detail,
    });
    return { status: 'iteration-limit', iterations: maximumIterations, detail };
  }

  function processScheduledItem(events: DomainEvent[], item: ScheduledItem): void {
    const origin: DispatchOrigin = {
      causationId: item.id,
      correlationId: item.correlationId,
    };
    emit(events, 'scheduler.executed', origin, { scheduleId: item.id });

    if (item.work.kind === 'timer-expiry') {
      const timer = runtime.timers[item.work.timerId];
      if (timer?.active) {
        emit(events, 'timer.expired', origin, { timerId: item.work.timerId });
        reconcileAlarms(events, origin);
      }
      return;
    }

    const result = dispatchInternal(item.work.command, false, origin, events);
    if (!result.accepted) {
      events.push(...result.events);
    }
  }

  function advanceClock(
    events: DomainEvent[],
    command: Extract<SimulationCommand, { readonly type: 'clock.step' | 'clock.advance' }>,
    origin: DispatchOrigin,
  ): void {
    const targetTimeMs = runtime.clock.currentTimeMs + command.durationMs;

    while (true) {
      const nextItem = runtime.scheduler.items[0];
      if (nextItem === undefined || nextItem.dueAtMs > targetTimeMs) {
        break;
      }

      if (runtime.clock.currentTimeMs < nextItem.dueAtMs) {
        const fromTimeMs = runtime.clock.currentTimeMs;
        emit(events, 'clock.advanced', origin, { toTimeMs: nextItem.dueAtMs });
        runDomainClockAdvance(events, origin, fromTimeMs, nextItem.dueAtMs);
      }
      processScheduledItem(events, nextItem);
    }

    if (runtime.clock.currentTimeMs < targetTimeMs) {
      const fromTimeMs = runtime.clock.currentTimeMs;
      emit(events, 'clock.advanced', origin, { toTimeMs: targetTimeMs });
      runDomainClockAdvance(events, origin, fromTimeMs, targetTimeMs);
      reconcileAlarms(events, origin);
    }
  }

  function dispatchInternal(
    command: SimulationCommand,
    recordCommand: boolean,
    inheritedOrigin?: DispatchOrigin,
    sharedEvents?: DomainEvent[],
  ): CommandResult {
    const validation = validate(command);
    if (!validation.accepted) {
      return reject(command, validation.evidence, validation.rejection);
    }

    const events = sharedEvents ?? [];
    const origin = inheritedOrigin ?? {
      causationId: command.id,
      correlationId: command.correlationId ?? command.id,
    };
    emit(events, 'command.accepted', origin, { command, recordCommand });

    let stabilization: StabilizationReport | undefined;
    switch (command.type) {
      case 'clock.start':
        emit(events, 'clock.started', origin);
        break;
      case 'clock.pause':
        emit(events, 'clock.paused', origin);
        break;
      case 'clock.set-speed':
        emit(events, 'clock.speed-set', origin, { speed: command.speed });
        break;
      case 'clock.step':
      case 'clock.advance':
        advanceClock(events, command, origin);
        break;
      case 'equipment.command':
        emit(events, 'equipment.commanded', origin, {
          equipmentId: command.equipmentId,
          commandedState: command.commandedState,
        });
        break;
      case 'timer.start': {
        const item: ScheduledItem = {
          id: `timer:${command.timerId}`,
          dueAtMs: runtime.clock.currentTimeMs + command.durationMs,
          order: runtime.scheduler.nextOrder,
          work: { kind: 'timer-expiry', timerId: command.timerId },
          causationId: command.id,
          correlationId: origin.correlationId,
        };
        emit(events, 'timer.started', origin, {
          timerId: command.timerId,
          timer: {
            id: command.timerId,
            dueAtMs: item.dueAtMs,
            active: true,
            causationId: command.id,
            correlationId: origin.correlationId,
          },
          item,
        });
        break;
      }
      case 'controller.signal': {
        const definition = getDefinitionById(definitions.controllers, command.controllerId);
        const controller = runtime.controllers[command.controllerId];
        if (definition === undefined || controller === undefined) {
          throw new Error(`Controller "${command.controllerId}" was validated but is unavailable.`);
        }
        const transition = getTransition(definition, controller.state, command.signal, runtime);
        if (transition === undefined) {
          throw new Error(
            `Controller "${command.controllerId}" transition changed during dispatch.`,
          );
        }
        emit(events, 'controller.transitioned', origin, {
          controllerId: command.controllerId,
          from: transition.from,
          to: transition.to,
          signal: transition.signal,
        });
        break;
      }
      case 'failure.activate':
        emit(events, 'failure.activated', origin, { failureId: command.failureId });
        break;
      case 'failure.clear':
        emit(events, 'failure.cleared', origin, { failureId: command.failureId });
        break;
      case 'alarm.acknowledge':
        emit(events, 'alarm.acknowledged', origin, { alarmId: command.alarmId });
        break;
      case 'domain.command': {
        const adapter = domainAdapter;
        if (adapter === undefined || !adapter.isCommand(command)) {
          throw new Error(`Validated domain command "${command.domainId}" has no adapter.`);
        }
        emitDomainActions(events, origin, adapter.handleCommand(command, runtime));
        break;
      }
      case 'scheduler.schedule': {
        const item: ScheduledItem = {
          id: command.scheduleId,
          dueAtMs: command.dueAtMs,
          order: runtime.scheduler.nextOrder,
          work: { kind: 'command', command: command.command },
          causationId: command.id,
          correlationId: origin.correlationId,
        };
        emit(events, 'scheduler.scheduled', origin, { item });
        break;
      }
      case 'runtime.stabilize':
        stabilization = runStabilization(events, origin);
        break;
      case 'simulation.reset':
        emit(events, 'simulation.reset', origin);
        break;
      default: {
        const unhandled: never = command;
        throw new Error(`Unhandled command ${(unhandled as { readonly type: string }).type}.`);
      }
    }

    if (command.type !== 'simulation.reset' && command.type !== 'runtime.stabilize') {
      stabilization = runStabilization(events, origin);
    }
    reconcileAlarms(events, origin);

    return {
      accepted: true,
      commandId: command.id,
      events,
      evidence: validation.evidence,
      ...(stabilization === undefined ? {} : { stabilization }),
    };
  }

  return {
    definitions,
    getState: () => runtime,
    dispatch: (command) => dispatchInternal(command, true),
    start: (commandId, correlationId) =>
      dispatchInternal(createClockCommand(commandId, correlationId, 'clock.start'), true),
    pause: (commandId, correlationId) =>
      dispatchInternal(createClockCommand(commandId, correlationId, 'clock.pause'), true),
    setSpeed: (commandId, speed, correlationId) =>
      dispatchInternal(
        createClockCommand(commandId, correlationId, 'clock.set-speed', { speed }),
        true,
      ),
    step: (commandId, durationMs, correlationId) =>
      dispatchInternal(
        createClockCommand(commandId, correlationId, 'clock.step', { durationMs }),
        true,
      ),
    advance: (commandId, durationMs, correlationId) =>
      dispatchInternal(
        createClockCommand(commandId, correlationId, 'clock.advance', { durationMs }),
        true,
      ),
    createSnapshot: () =>
      cloneAndFreeze({
        schemaVersion: 1 as const,
        definitionsId: definitions.id,
        state: runtime,
        checksum: checksumRuntimeState(runtime),
      }),
    restoreSnapshot: (snapshot, commandId, correlationId) => {
      const correlation = correlationId ?? commandId;
      if (
        snapshot.schemaVersion !== 1 ||
        snapshot.definitionsId !== definitions.id ||
        snapshot.checksum !== checksumRuntimeState(snapshot.state)
      ) {
        return reject(
          createClockCommand(commandId, correlationId, 'simulation.reset'),
          [],
          createRejection(
            'invalid-command',
            'Snapshot is invalid or belongs to different definitions.',
          ),
        );
      }

      const event = cloneAndFreeze({
        ...makeEvent('snapshot.restored', commandId, correlation, {
          checksum: snapshot.checksum,
          snapshot: snapshot.state,
        }),
        id: `snapshot-restored-${commandId}`,
      });
      // Snapshot restoration intentionally does not append the event: the restored runtime must
      // be byte-for-byte equivalent to the captured snapshot for deterministic checksum checks.
      runtime = cloneAndFreeze(reduceEvent(runtime, event, definitions, domainAdapter));
      return {
        accepted: true,
        commandId,
        events: [event],
        evidence: [],
      };
    },
    reset: (commandId, correlationId) =>
      dispatchInternal(createClockCommand(commandId, correlationId, 'simulation.reset'), true),
    replay: (commands = runtime.commandLog) => {
      const replayKernel = createSimulationKernel(definitions, { domainAdapter });
      for (const command of commands) {
        const result = replayKernel.dispatch(command);
        if (!result.accepted) {
          throw new Error(
            `Replay rejected command "${command.id}": ${result.rejection?.message ?? 'unknown rejection'}.`,
          );
        }
      }

      const state = replayKernel.getState();
      return {
        state,
        events: state.events,
        checksum: replayKernel.checksum(),
      };
    },
    checksum: () => checksumRuntimeState(runtime),
  };
}
