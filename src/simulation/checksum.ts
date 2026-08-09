import type { JsonValue, RuntimeState } from '@/simulation/types';

function canonicalize(value: unknown): string {
  if (value === undefined) {
    return 'null';
  }
  if (value === null || typeof value === 'boolean' || typeof value === 'number') {
    return JSON.stringify(value);
  }

  if (typeof value === 'string') {
    return JSON.stringify(value);
  }

  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalize(item)).join(',')}]`;
  }

  if (typeof value === 'object') {
    const entries = Object.entries(value as Readonly<Record<string, JsonValue>>).sort(
      ([left], [right]) => left.localeCompare(right),
    );
    return `{${entries.map(([key, item]) => `${JSON.stringify(key)}:${canonicalize(item)}`).join(',')}}`;
  }

  throw new Error('State checksum only supports serializable runtime state.');
}

/** A compact, deterministic FNV-1a checksum suitable for replay identity checks. */
export function checksumValue(value: JsonValue): string {
  const serialized = canonicalize(value);
  let checksum = 0x811c9dc5;

  for (let index = 0; index < serialized.length; index += 1) {
    const code = serialized.charCodeAt(index);
    checksum ^= code;
    checksum = Math.imul(checksum, 0x01000193) >>> 0;
  }

  return checksum.toString(16).padStart(8, '0');
}

/** Backwards-compatible Phase 2 runtime checksum entry point. */
export function checksumRuntimeState(state: RuntimeState): string {
  return checksumValue(state as unknown as JsonValue);
}
