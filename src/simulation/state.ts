import { cloneAndFreeze, cloneValue } from '@/simulation/immutable';
import type {
  AlarmRuntimeState,
  ControllerDefinition,
  ControllerRuntimeState,
  EquipmentDefinition,
  EquipmentRuntimeState,
  FailureRuntimeState,
  RuntimeState,
  SimulationDefinitions,
  JsonValue,
} from '@/simulation/types';

function assertUniqueIds(
  kind: string,
  values: readonly { readonly id: string }[] | undefined,
): void {
  const ids = new Set<string>();

  for (const value of values ?? []) {
    if (value.id.length === 0) {
      throw new Error(`${kind} definitions require a non-empty id.`);
    }

    if (ids.has(value.id)) {
      throw new Error(`Duplicate ${kind} definition id: ${value.id}.`);
    }

    ids.add(value.id);
  }
}

function sortedRecord<T extends { readonly id: string }, TResult>(
  values: readonly T[] | undefined,
  create: (value: T) => TResult,
): Readonly<Record<string, TResult>> {
  return Object.fromEntries(
    [...(values ?? [])]
      .sort((left, right) => left.id.localeCompare(right.id))
      .map((value) => [value.id, create(value)]),
  ) as Readonly<Record<string, TResult>>;
}

function createEquipmentState(definition: EquipmentDefinition): EquipmentRuntimeState {
  return { ...definition.initialState };
}

function createControllerState(definition: ControllerDefinition): ControllerRuntimeState {
  return {
    state: definition.initialState,
    activeStep: definition.initialState,
  };
}

function createAlarmState(): AlarmRuntimeState {
  return { active: false, acknowledged: false };
}

function createFailureState(): FailureRuntimeState {
  return { active: false };
}

export function validateDefinitions(definitions: SimulationDefinitions): void {
  if (definitions.id.length === 0) {
    throw new Error('Simulation definitions require a non-empty id.');
  }

  assertUniqueIds('equipment', definitions.equipment);
  assertUniqueIds('controller', definitions.controllers);
  assertUniqueIds('requirement', definitions.requirements);
  assertUniqueIds('alarm', definitions.alarms);
  assertUniqueIds('failure', definitions.failures);
  assertUniqueIds('stabilization rule', definitions.stabilizationRules);

  for (const equipment of definitions.equipment) {
    if (equipment.allowedCommandedStates.length === 0) {
      throw new Error(`Equipment ${equipment.id} requires at least one allowed commanded state.`);
    }
  }

  if (
    definitions.maxStabilizationIterations !== undefined &&
    (!Number.isInteger(definitions.maxStabilizationIterations) ||
      definitions.maxStabilizationIterations < 1)
  ) {
    throw new Error('maxStabilizationIterations must be a positive integer.');
  }
}

export function createInitialRuntimeState(
  definitions: SimulationDefinitions,
  domainInitialState: JsonValue = null,
): RuntimeState {
  validateDefinitions(definitions);

  return cloneAndFreeze({
    definitionsId: definitions.id,
    clock: {
      status: 'paused',
      currentTimeMs: 0,
      speed: 1,
    },
    equipment: sortedRecord(definitions.equipment, createEquipmentState),
    controllers: sortedRecord(definitions.controllers, createControllerState),
    alarms: sortedRecord(definitions.alarms, createAlarmState),
    failures: sortedRecord(definitions.failures, createFailureState),
    timers: {},
    scheduler: {
      nextOrder: 0,
      items: [],
    },
    stabilization: {
      status: 'idle',
      iterations: 0,
    },
    domain: domainInitialState,
    events: [],
    commandLog: [],
    nextEventSequence: 1,
  });
}

export function getDefinitionById<T extends { readonly id: string }>(
  values: readonly T[] | undefined,
  id: string,
): T | undefined {
  return values?.find((value) => value.id === id);
}

function splitRuntimePath(path: string): readonly string[] {
  if (!path.startsWith('/')) {
    throw new Error(`Invalid state path "${path}": paths must start with '/'.`);
  }

  const tokens = path.slice(1).split('/');
  if (
    tokens.some((token) => token.length === 0 || token === '__proto__' || token === 'constructor')
  ) {
    throw new Error(`Invalid state path "${path}".`);
  }

  return tokens;
}

function getObjectProperty(value: unknown, token: string, path: string): unknown {
  if (value === null || typeof value !== 'object' || !Object.hasOwn(value, token)) {
    throw new Error(`Invalid state path "${path}": "${token}" does not exist.`);
  }

  return (value as Readonly<Record<string, unknown>>)[token];
}

/** Resolves only data held in runtime state; expressions cannot read definitions or executable code. */
export function readRuntimePath(state: RuntimeState, path: string): unknown {
  const tokens = splitRuntimePath(path);
  let current: unknown = state;

  for (const token of tokens) {
    current = getObjectProperty(current, token, path);
  }

  if (current !== null && typeof current === 'object') {
    throw new Error(`Invalid state path "${path}": expressions must resolve to a scalar value.`);
  }

  return current;
}

/**
 * Stabilization rules deliberately have a narrow write surface. Equipment controllers in
 * later phases can add explicit reducer events instead of granting arbitrary state access.
 */
export function writeStabilizedValue(
  state: RuntimeState,
  path: string,
  value: string | number | boolean | null,
): RuntimeState {
  const tokens = splitRuntimePath(path);
  const [root, equipmentId, property] = tokens;
  const permittedProperties = new Set<keyof EquipmentRuntimeState>([
    'commandedState',
    'physicalState',
    'indicatedState',
    'controllerObservedState',
  ]);

  if (
    root !== 'equipment' ||
    equipmentId === undefined ||
    property === undefined ||
    tokens.length !== 3 ||
    !permittedProperties.has(property as keyof EquipmentRuntimeState) ||
    typeof value !== 'string'
  ) {
    throw new Error(`Invalid writable state path "${path}".`);
  }

  const equipment = state.equipment[equipmentId];
  if (equipment === undefined) {
    throw new Error(`Invalid writable state path "${path}": equipment does not exist.`);
  }

  const nextState = cloneValue(state);
  const nextEquipment = nextState.equipment[equipmentId];
  if (nextEquipment === undefined) {
    throw new Error(`Invalid writable state path "${path}": equipment does not exist.`);
  }

  (nextEquipment as Record<keyof EquipmentRuntimeState, string>)[
    property as keyof EquipmentRuntimeState
  ] = value;

  return nextState;
}
