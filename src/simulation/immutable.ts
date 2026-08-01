export function cloneValue<T>(value: T): T {
  return structuredClone(value);
}

export function freezeValue<T>(value: T): T {
  if (value === null || typeof value !== 'object' || Object.isFrozen(value)) {
    return value;
  }

  for (const child of Object.values(value)) {
    freezeValue(child);
  }

  return Object.freeze(value);
}

export function cloneAndFreeze<T>(value: T): T {
  return freezeValue(cloneValue(value));
}
