import type { ElectricalRuntimeState } from '@/electrical/types';
import type { ScenarioExport } from '@/scenario/types';

/** Creates a portable, immutable audit record without performing a browser download itself. */
export function createScenarioExport(
  state: ElectricalRuntimeState,
  checksum: string,
): ScenarioExport {
  return {
    schemaVersion: 1,
    scenario: state.scenario,
    checksum,
    events: state.events.map((event) => ({
      sequence: event.sequence,
      type: event.type,
      atMs: event.atMs,
      causationId: event.causationId,
      correlationId: event.correlationId,
      data: event.data,
    })),
  };
}
