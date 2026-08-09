import type { MockEquipment } from '@/app/mockStudio';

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
