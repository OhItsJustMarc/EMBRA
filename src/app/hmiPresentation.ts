import type { MockEquipment } from '@/app/mockStudio';

export type FaceplateStateField = 'commanded' | 'physical' | 'indicated' | 'controller-observed';

export interface FaceplateStateDivergence {
  readonly id: 'commanded-physical' | 'physical-indicated' | 'controller-observed-physical';
  readonly fields: readonly [FaceplateStateField, FaceplateStateField];
  readonly label: string;
}

const controllableEquipmentIds = new Set([
  'MAIN-A',
  'GEN-BREAKER-A',
  'GENERATOR-A',
  'UPS-A',
  'CHWP-1',
  'CHILLER-1',
  'CHW-VALVE-1',
  'CRAH-1',
]);

const nonComparableStateValues = new Set([
  'NOT APPLICABLE',
  'MOCK DISPLAY',
  'READ ONLY',
  'UNKNOWN',
]);

function normalizedState(value: string | undefined): string | undefined {
  if (value === undefined) return undefined;

  const normalized = value
    .trim()
    .toLocaleUpperCase()
    .replace(/[_\s-]+/g, ' ');
  if (normalized.length === 0 || nonComparableStateValues.has(normalized)) return undefined;

  const valvePosition = /^(\d+(?:\.\d+)?)%\s*(?:OPEN)?$/.exec(normalized);
  return valvePosition?.[1] === undefined ? normalized : `VALVE POSITION ${valvePosition[1]}`;
}

function differs(left: string | undefined, right: string | undefined): boolean {
  const normalizedLeft = normalizedState(left);
  const normalizedRight = normalizedState(right);
  return (
    normalizedLeft !== undefined &&
    normalizedRight !== undefined &&
    normalizedLeft !== normalizedRight
  );
}

/**
 * Identifies meaningful disagreements among the four displayed state sources.
 *
 * The fixed list intentionally excludes passive sources, buses, loads, and headers:
 * their commanded fields are derived or read-only rather than operator intent.
 */
export function getFaceplateStateDivergences(
  equipment: Pick<
    MockEquipment,
    'id' | 'commandedState' | 'physicalState' | 'indicatedState' | 'controllerObservedState'
  >,
): readonly FaceplateStateDivergence[] {
  if (!controllableEquipmentIds.has(equipment.id)) return [];

  const divergences: FaceplateStateDivergence[] = [];

  if (differs(equipment.commandedState, equipment.physicalState)) {
    divergences.push({
      id: 'commanded-physical',
      fields: ['commanded', 'physical'],
      label: 'Commanded differs from Physical',
    });
  }

  if (differs(equipment.physicalState, equipment.indicatedState)) {
    divergences.push({
      id: 'physical-indicated',
      fields: ['physical', 'indicated'],
      label: 'Physical differs from Indicated',
    });
  }

  if (differs(equipment.controllerObservedState, equipment.physicalState)) {
    divergences.push({
      id: 'controller-observed-physical',
      fields: ['controller-observed', 'physical'],
      label: 'Controller observed differs from Physical',
    });
  }

  return divergences;
}

const equipmentTags: Readonly<Record<string, string>> = {
  'CHILLER-1': 'CH-1',
  'CHW-RETURN': 'CHW-R',
  'CHW-SUPPLY': 'CHW-S',
  'CHW-VALVE-1': 'CV-1',
  'CRAH-1': 'CRAH-1',
  'CRITICAL-BUS-A': 'BUS-A',
  'CRITICAL-LOAD': 'LOAD-CRIT',
  'GEN-BREAKER-A': 'GCB-A',
  'GENERATOR-A': 'GEN-A',
  'MAIN-A': 'CB-MAIN-A',
  'MECHANICAL-DISTRIBUTION': 'MECH-DIST',
  'MECH-DIST': 'MECH-DIST',
  'TRANSFORMER-A': 'XFMR-A',
  'UPS-A': 'UPS-A',
  'UTILITY-A': 'UTIL-A',
};

const nameLines: Readonly<Record<string, readonly [string, string?]>> = {
  'CHILLER-1': ['Chiller 1'],
  'CHW-RETURN': ['Chilled-Water', 'Return'],
  'CHW-SUPPLY': ['Chilled-Water', 'Supply'],
  'CHW-VALVE-1': ['Control Valve'],
  'CRAH-1': ['CRAH 1'],
  'CRITICAL-BUS-A': ['Critical Bus A'],
  'CRITICAL-LOAD': ['Critical Load'],
  'GEN-BREAKER-A': ['Generator', 'Breaker A'],
  'GENERATOR-A': ['Generator A'],
  'MAIN-A': ['Main Breaker A'],
  'MECHANICAL-DISTRIBUTION': ['Mechanical', 'Distribution'],
  'MECH-DIST': ['Mechanical', 'Distribution'],
  'TRANSFORMER-A': ['Transformer A'],
  'UPS-A': ['UPS A'],
  'UTILITY-A': ['Utility A'],
};

/**
 * Human-readable wording already used by the operator failure controls.
 * Event payloads, exports, and correlations retain the original typed IDs.
 */
const failurePresentationLabels: Readonly<Record<string, string>> = {
  'breaker-control-power-loss': 'Control power loss',
  'chiller-capacity-limited': 'Cooling capacity limit',
  'chiller-failed-to-enable': 'Chiller enable fail',
  'crah-fan-failed': 'CRAH fan fail',
  'flow-switch-failed': 'Flow switch fail',
  'generator-breaker-failed-to-close': 'Generator breaker fail close',
  'generator-failed-to-start': 'Generator start fail',
  'main-breaker-failed-to-open': 'Main breaker fail open',
  'pump-failed-to-start': 'Pump start fail',
  'pump-false-running-indication': 'Pump false running',
  'ups-overload': 'UPS overload',
  'utility-unavailable': 'Utility loss',
  'valve-false-indication': 'Valve false indication',
  'valve-stuck': 'Valve stuck',
};

export function getFailurePresentationLabel(failureId: string): string | undefined {
  return failurePresentationLabels[failureId];
}

export function getEquipmentTag(equipment: MockEquipment): string {
  return equipmentTags[equipment.id] ?? equipment.id;
}

export function getEquipmentNameLines(equipment: MockEquipment): readonly [string, string?] {
  return nameLines[equipment.id] ?? [equipment.name];
}

export function getEquipmentMeasurement(equipment: MockEquipment): string {
  const normalizedStatus = equipment.status.trim().toLocaleLowerCase();
  return (
    equipment.readings.find(
      (reading) => reading.value.trim().toLocaleLowerCase() !== normalizedStatus,
    )?.value ??
    equipment.readings[0]?.value ??
    'Mocked'
  );
}

export function getEquipmentStateLines(equipment: MockEquipment): readonly [string, string?] {
  const words = equipment.status.toLocaleUpperCase().split(/\s+/).filter(Boolean);

  if (words.length < 2) {
    return [words[0] ?? 'UNKNOWN'];
  }

  const breakIndex = words.length === 2 ? 1 : Math.ceil(words.length / 2);
  return [words.slice(0, breakIndex).join(' '), words.slice(breakIndex).join(' ')];
}

export function getEquipmentToneLabel(equipment: MockEquipment): string {
  return equipment.tone.replace('-', ' ').toUpperCase();
}
