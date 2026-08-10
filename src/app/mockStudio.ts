export type StudioId = 'electrical' | 'mechanical';

export type EquipmentTone =
  'normal' | 'warning' | 'alarm' | 'unavailable' | 'energized' | 'de-energized';

export interface EquipmentReading {
  readonly label: string;
  readonly value: string;
}

export interface MockEquipment {
  readonly id: string;
  readonly name: string;
  readonly kind: string;
  readonly status: string;
  readonly tone: EquipmentTone;
  readonly mode: string;
  readonly controller: string;
  readonly readings: readonly EquipmentReading[];
  readonly diagram: {
    readonly x: number;
    readonly y: number;
  };
  readonly commandedState?: string;
  readonly physicalState?: string;
  readonly indicatedState?: string;
  readonly controllerObservedState?: string;
  readonly activeTimer?: string;
  readonly permissives?: string;
  readonly interlocks?: string;
}

export interface DiagramConnection {
  readonly id: string;
  readonly from: string;
  readonly to: string;
  /** Presentation-only state supplied by a live shared-kernel snapshot or a static fixture. */
  readonly display: {
    readonly medium: 'electrical' | 'fluid' | 'control';
    readonly state: 'energized' | 'flowing' | 'inactive' | 'bad-data';
    readonly direction: 'forward' | 'reverse';
  };
}

export interface MockStudio {
  readonly id: StudioId;
  readonly name: string;
  readonly eyebrow: string;
  readonly description: string;
  readonly initialEquipmentId: string;
  readonly equipment: readonly MockEquipment[];
  readonly connections: readonly DiagramConnection[];
}

export interface MockAlarm {
  readonly id: string;
  readonly severity: 'Advisory' | 'Notice' | 'CRITICAL' | 'WARNING' | 'ADVISORY' | 'INFO';
  readonly title: string;
  readonly detail: string;
  readonly acknowledged: boolean;
  /** Existing domain context supplied by the live presentation adapter. */
  readonly source?: string;
}

export interface MockTimelineEvent {
  readonly id?: string;
  readonly time: string;
  /** Existing equipment or domain tag supplied by a live presentation adapter when available. */
  readonly tag?: string;
  readonly title: string;
  /** Existing domain/source context supplied by a live presentation adapter when available. */
  readonly source?: string;
  /** Secondary technical context; immutable causation and correlation values remain intact here. */
  readonly detail: string;
}

export const facilityName = 'MVP 0.1 Electrical and Mechanical Training Facility';

export const mockStudios: Readonly<Record<StudioId, MockStudio>> = {
  electrical: {
    id: 'electrical',
    name: 'Electrical Studio',
    eyebrow: 'One-line overview',
    description: 'Mocked, read-only electrical topology for the Phase 1 workspace.',
    initialEquipmentId: 'UTILITY-A',
    equipment: [
      {
        id: 'UTILITY-A',
        name: 'Utility A',
        kind: 'Utility source',
        status: 'Available',
        tone: 'energized',
        mode: 'Normal source',
        controller: 'Source monitor · Ready',
        readings: [
          { label: 'Observed voltage', value: '13.8 kV' },
          { label: 'Available capacity', value: '2.5 MVA' },
          { label: 'Command state', value: 'Read-only' },
        ],
        diagram: { x: 52, y: 86 },
      },
      {
        id: 'MAIN-A',
        name: 'Main Breaker A',
        kind: 'Breaker',
        status: 'Closed',
        tone: 'energized',
        mode: 'Normal lineup',
        controller: 'Breaker control · Mocked',
        readings: [
          { label: 'Commanded position', value: 'Closed' },
          { label: 'Indicated position', value: 'Closed' },
          { label: 'Control power', value: 'Available' },
        ],
        diagram: { x: 234, y: 86 },
      },
      {
        id: 'TRANSFORMER-A',
        name: 'Transformer A',
        kind: 'Transformer',
        status: 'Energized',
        tone: 'energized',
        mode: 'Step-down service',
        controller: 'Protection relay · Healthy',
        readings: [
          { label: 'Primary', value: '13.8 kV' },
          { label: 'Secondary', value: '480 V' },
          { label: 'Rating', value: '2,500 kVA' },
        ],
        diagram: { x: 416, y: 86 },
      },
      {
        id: 'CRITICAL-BUS-A',
        name: 'Critical Bus A',
        kind: 'Critical bus',
        status: 'Energized',
        tone: 'energized',
        mode: 'Normal distribution',
        controller: 'Bus monitor · Healthy',
        readings: [
          { label: 'Bus voltage', value: '480 V' },
          { label: 'Active source', value: 'Utility A' },
          { label: 'Loading', value: '36%' },
        ],
        diagram: { x: 598, y: 86 },
      },
      {
        id: 'UPS-A',
        name: 'UPS A',
        kind: 'Uninterruptible power supply',
        status: 'Online',
        tone: 'normal',
        mode: 'Double conversion',
        controller: 'UPS controller · Online',
        readings: [
          { label: 'Load', value: '600 kW' },
          { label: 'Battery reserve', value: '10 min' },
          { label: 'Output', value: '480 V' },
        ],
        diagram: { x: 598, y: 246 },
      },
      {
        id: 'CRITICAL-LOAD',
        name: 'Critical Load',
        kind: 'Electrical load',
        status: 'Supported',
        tone: 'normal',
        mode: 'Training load',
        controller: 'Load monitor · Stable',
        readings: [
          { label: 'Demand', value: '600 kW' },
          { label: 'Supply status', value: 'Supported' },
          { label: 'Priority', value: 'Critical' },
        ],
        diagram: { x: 780, y: 246 },
      },
      {
        id: 'GENERATOR-A',
        name: 'Generator A',
        kind: 'Generator',
        status: 'Standby',
        tone: 'de-energized',
        mode: 'Automatic standby',
        controller: 'Generator controller · Ready',
        readings: [
          { label: 'Generator state', value: 'Stopped' },
          { label: 'Available capacity', value: '2,000 kW' },
          { label: 'Start sequence', value: 'Not active' },
        ],
        diagram: { x: 234, y: 246 },
      },
      {
        id: 'GEN-BREAKER-A',
        name: 'Generator Breaker A',
        kind: 'Breaker',
        status: 'Open',
        tone: 'de-energized',
        mode: 'Transfer standby',
        controller: 'Breaker control · Mocked',
        readings: [
          { label: 'Commanded position', value: 'Open' },
          { label: 'Indicated position', value: 'Open' },
          { label: 'Interlock state', value: 'Not evaluated' },
        ],
        diagram: { x: 416, y: 246 },
      },
      {
        id: 'MECHANICAL-DISTRIBUTION',
        name: 'Mechanical Distribution',
        kind: 'Mechanical distribution load',
        status: 'Energized',
        tone: 'energized',
        mode: 'Normal distribution',
        controller: 'Distribution monitor · Healthy',
        readings: [
          { label: 'Commanded state', value: 'Read-only' },
          { label: 'Physical state', value: 'Energized' },
          { label: 'Demand', value: '300 kW' },
        ],
        diagram: { x: 780, y: 86 },
      },
    ],
    connections: [
      {
        id: 'utility-main',
        from: 'UTILITY-A',
        to: 'MAIN-A',
        display: { medium: 'electrical', state: 'energized', direction: 'forward' },
      },
      {
        id: 'main-transformer',
        from: 'MAIN-A',
        to: 'TRANSFORMER-A',
        display: { medium: 'electrical', state: 'energized', direction: 'forward' },
      },
      {
        id: 'transformer-bus',
        from: 'TRANSFORMER-A',
        to: 'CRITICAL-BUS-A',
        display: { medium: 'electrical', state: 'energized', direction: 'forward' },
      },
      {
        id: 'bus-mechanical-distribution',
        from: 'CRITICAL-BUS-A',
        to: 'MECHANICAL-DISTRIBUTION',
        display: { medium: 'electrical', state: 'energized', direction: 'forward' },
      },
      {
        id: 'bus-ups',
        from: 'CRITICAL-BUS-A',
        to: 'UPS-A',
        display: { medium: 'electrical', state: 'energized', direction: 'forward' },
      },
      {
        id: 'ups-critical-load',
        from: 'UPS-A',
        to: 'CRITICAL-LOAD',
        display: { medium: 'electrical', state: 'energized', direction: 'forward' },
      },
      {
        id: 'generator-generator-breaker',
        from: 'GENERATOR-A',
        to: 'GEN-BREAKER-A',
        display: { medium: 'electrical', state: 'inactive', direction: 'forward' },
      },
      {
        id: 'generator-breaker-bus',
        from: 'GEN-BREAKER-A',
        to: 'CRITICAL-BUS-A',
        display: { medium: 'electrical', state: 'inactive', direction: 'forward' },
      },
    ],
  },
  mechanical: {
    id: 'mechanical',
    name: 'Mechanical Studio',
    eyebrow: 'Chilled-water overview',
    description: 'Mocked, read-only mechanical topology for the Phase 1 workspace.',
    initialEquipmentId: 'MECH-DIST',
    equipment: [
      {
        id: 'MECH-DIST',
        name: 'Mechanical Distribution',
        kind: 'Electrical distribution load',
        status: 'Available',
        tone: 'energized',
        mode: 'Normal feed',
        controller: 'Distribution monitor · Healthy',
        readings: [
          { label: 'Supply status', value: 'Available' },
          { label: 'Demand', value: '300 kW' },
          { label: 'Source', value: 'Critical Bus A' },
        ],
        diagram: { x: 52, y: 86 },
      },
      {
        id: 'CHWP-1',
        name: 'Chilled-Water Pump 1',
        kind: 'Chilled-water pump',
        status: 'Ready',
        tone: 'de-energized',
        mode: 'Automatic standby',
        controller: 'Pump controller · Ready',
        readings: [
          { label: 'Power', value: 'Available' },
          { label: 'Flow', value: '0 L/s' },
          { label: 'Start permissive', value: 'Not evaluated' },
        ],
        diagram: { x: 234, y: 86 },
      },
      {
        id: 'CHILLER-1',
        name: 'Chiller 1',
        kind: 'Chiller',
        status: 'Idle',
        tone: 'unavailable',
        mode: 'Available capacity',
        controller: 'Chiller controller · Ready',
        readings: [
          { label: 'Power', value: 'Available' },
          { label: 'Cooling capacity', value: '900 kW' },
          { label: 'Flow permissive', value: 'Not evaluated' },
        ],
        diagram: { x: 416, y: 86 },
      },
      {
        id: 'CHW-SUPPLY',
        name: 'Chilled-Water Supply',
        kind: 'Supply header',
        status: 'Static',
        tone: 'de-energized',
        mode: 'Mocked hydraulic path',
        controller: 'Header monitor · Read-only',
        readings: [
          { label: 'Flow', value: '0 L/s' },
          { label: 'Supply temperature', value: '—' },
          { label: 'Path status', value: 'Not evaluated' },
        ],
        diagram: { x: 598, y: 86 },
      },
      {
        id: 'CHW-VALVE-1',
        name: 'Control Valve',
        kind: 'Control valve',
        status: '70% open',
        tone: 'normal',
        mode: 'Normal position',
        controller: 'Valve controller · Mocked',
        readings: [
          { label: 'Commanded position', value: '70%' },
          { label: 'Physical position', value: '70%' },
          { label: 'Indicated position', value: '70%' },
        ],
        diagram: { x: 780, y: 86 },
      },
      {
        id: 'CRAH-1',
        name: 'CRAH 1',
        kind: 'Computer room air handler',
        status: 'Ready',
        tone: 'warning',
        mode: 'Automatic standby',
        controller: 'CRAH controller · Ready',
        readings: [
          { label: 'Fan status', value: 'Ready' },
          { label: 'Cooling capacity', value: '800 kW' },
          { label: 'Airflow', value: 'Not available' },
        ],
        diagram: { x: 780, y: 246 },
      },
      {
        id: 'CHW-RETURN',
        name: 'Chilled-Water Return',
        kind: 'Return header',
        status: 'Static',
        tone: 'de-energized',
        mode: 'Mocked hydraulic path',
        controller: 'Header monitor · Read-only',
        readings: [
          { label: 'Return flow', value: '0 L/s' },
          { label: 'Return temperature', value: '—' },
          { label: 'Path status', value: 'Not evaluated' },
        ],
        diagram: { x: 598, y: 246 },
      },
    ],
    connections: [
      {
        id: 'mechanical-power-feed',
        from: 'MECH-DIST',
        to: 'CHWP-1',
        display: { medium: 'control', state: 'inactive', direction: 'forward' },
      },
      {
        id: 'pump-chiller',
        from: 'CHWP-1',
        to: 'CHILLER-1',
        display: { medium: 'fluid', state: 'inactive', direction: 'forward' },
      },
      {
        id: 'chiller-supply',
        from: 'CHILLER-1',
        to: 'CHW-SUPPLY',
        display: { medium: 'fluid', state: 'inactive', direction: 'forward' },
      },
      {
        id: 'supply-valve',
        from: 'CHW-SUPPLY',
        to: 'CHW-VALVE-1',
        display: { medium: 'fluid', state: 'inactive', direction: 'forward' },
      },
      {
        id: 'valve-crah',
        from: 'CHW-VALVE-1',
        to: 'CRAH-1',
        display: { medium: 'fluid', state: 'inactive', direction: 'forward' },
      },
      {
        id: 'crah-return',
        from: 'CRAH-1',
        to: 'CHW-RETURN',
        display: { medium: 'fluid', state: 'inactive', direction: 'forward' },
      },
      {
        id: 'return-pump',
        from: 'CHW-RETURN',
        to: 'CHWP-1',
        display: { medium: 'fluid', state: 'inactive', direction: 'forward' },
      },
    ],
  },
};

export const mockAlarms: readonly MockAlarm[] = [
  {
    id: 'mock-workspace-state',
    severity: 'Advisory',
    title: 'Training workspace uses mocked state',
    detail: 'No alarm engine or failure behavior is active in Phase 1.',
    acknowledged: false,
    source: 'Training',
  },
  {
    id: 'mock-generator-transfer',
    severity: 'Notice',
    title: 'Generator transfer automation unavailable',
    detail: 'Controller panels show read-only placeholder inputs until a later phase.',
    acknowledged: false,
    source: 'Training',
  },
];

export const mockTimeline: readonly MockTimelineEvent[] = [
  {
    time: '09:41:23',
    title: 'Training session opened',
    detail: 'Mock facility state loaded into the UI shell.',
  },
  {
    time: '09:41:20',
    title: 'Utility A normal source confirmed',
    detail: 'Presentation-only event; no simulation evaluation occurred.',
  },
  {
    time: '09:40:00',
    title: 'Scenario fixture selected',
    detail: 'Utility Failure and Mechanical Recovery is shown as a future run context.',
  },
];

export function getEquipment(studio: MockStudio, equipmentId: string): MockEquipment {
  const equipment = studio.equipment.find((item) => item.id === equipmentId);

  if (equipment === undefined) {
    throw new Error(`Mock equipment ${equipmentId} is not defined for ${studio.id}.`);
  }

  return equipment;
}
