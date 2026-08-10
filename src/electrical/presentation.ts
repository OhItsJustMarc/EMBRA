import type {
  ElectricalAlarmRuntime,
  ElectricalEvent,
  ElectricalRuntimeState,
} from '@/electrical/types';
import type {
  DiagramConnection,
  MockAlarm,
  MockEquipment,
  MockStudio,
  MockTimelineEvent,
} from '@/app/mockStudio';
import { getFailurePresentationLabel } from '@/app/hmiPresentation';

const electricalPositions: Readonly<Record<string, { readonly x: number; readonly y: number }>> = {
  'UTILITY-A': { x: 52, y: 86 },
  'MAIN-A': { x: 234, y: 86 },
  'TRANSFORMER-A': { x: 416, y: 86 },
  'CRITICAL-BUS-A': { x: 598, y: 86 },
  'UPS-A': { x: 598, y: 246 },
  'CRITICAL-LOAD': { x: 780, y: 246 },
  'GENERATOR-A': { x: 234, y: 246 },
  'GEN-BREAKER-A': { x: 416, y: 246 },
  'MECHANICAL-DISTRIBUTION': { x: 780, y: 86 },
};

function titleCase(value: string): string {
  return value.replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function toneForState(state: ElectricalRuntimeState, equipmentId: string): MockEquipment['tone'] {
  if (equipmentId === 'UTILITY-A' && !state.derived.utilityAvailable) return 'unavailable';
  if (equipmentId === 'CRITICAL-BUS-A' && !state.derived.criticalBusEnergized) return 'alarm';
  if (equipmentId === 'CRITICAL-LOAD' && !state.derived.criticalLoadEnergized) return 'alarm';
  if (equipmentId === 'MECHANICAL-DISTRIBUTION' && !state.derived.mechanicalDistributionEnergized)
    return 'de-energized';
  if (equipmentId === 'UPS-A' && ['BATTERY_DEPLETED', 'FAILED'].includes(state.ups.state))
    return 'alarm';
  if (
    equipmentId === 'UPS-A' &&
    ['ON_BATTERY', 'BATTERY_LOW', 'OVERLOAD'].includes(state.ups.state)
  )
    return 'warning';
  if (equipmentId === 'GENERATOR-A' && !state.derived.generatorAvailable) return 'de-energized';
  if (equipmentId === 'MAIN-A' || equipmentId === 'GEN-BREAKER-A') {
    const breaker = state.breakers[equipmentId];
    if (breaker.tripLatched || breaker.lockout) return 'alarm';
    if (breaker.physicalState !== breaker.indicatedState) return 'warning';
    return breaker.physicalState === 'closed' ? 'energized' : 'de-energized';
  }
  return equipmentId === 'CRITICAL-BUS-A' || equipmentId === 'TRANSFORMER-A'
    ? 'energized'
    : 'normal';
}

function readings(state: ElectricalRuntimeState, equipmentId: string): MockEquipment['readings'] {
  if (equipmentId === 'UTILITY-A') {
    return [
      { label: 'Observed voltage', value: state.derived.utilityAvailable ? '13.8 kV' : '0 kV' },
      {
        label: 'Available capacity',
        value: `${state.derived.availableCapacityKw.toLocaleString()} kW`,
      },
      { label: 'Physical state', value: state.utility.physicalState },
    ];
  }
  if (equipmentId === 'MAIN-A' || equipmentId === 'GEN-BREAKER-A') {
    const breaker = state.breakers[equipmentId];
    return [
      { label: 'Commanded position', value: titleCase(breaker.commandedState) },
      { label: 'Physical position', value: titleCase(breaker.physicalState) },
      { label: 'Indicated position', value: titleCase(breaker.indicatedState) },
      {
        label: 'Control power',
        value: breaker.controlPowerAvailable ? 'Available' : 'Unavailable',
      },
      { label: 'Trip latch', value: breaker.tripLatched ? 'Latched' : 'Clear' },
    ];
  }
  if (equipmentId === 'GENERATOR-A') {
    return [
      { label: 'Generator state', value: titleCase(state.generator.state) },
      { label: 'Available capacity', value: '2,000 kW' },
      { label: 'Start attempts', value: String(state.generator.startAttempts) },
    ];
  }
  if (equipmentId === 'UPS-A') {
    return [
      { label: 'UPS state', value: titleCase(state.ups.state) },
      { label: 'Battery reserve', value: `${Math.round(state.ups.batteryPercent)}%` },
      { label: 'Input available', value: state.derived.upsInputAvailable ? 'Yes' : 'No' },
    ];
  }
  if (equipmentId === 'CRITICAL-BUS-A') {
    return [
      { label: 'Active source', value: state.derived.activeSource },
      { label: 'Loading', value: `${state.derived.loadingPercent}%` },
      {
        label: 'Available capacity',
        value: `${state.derived.availableCapacityKw.toLocaleString()} kW`,
      },
    ];
  }
  if (equipmentId === 'CRITICAL-LOAD') {
    return [
      { label: 'Demand', value: '600 kW' },
      {
        label: 'Supply status',
        value: state.derived.criticalLoadEnergized ? 'Supported' : 'Interrupted',
      },
      { label: 'UPS output', value: state.ups.outputAvailable ? 'Available' : 'Unavailable' },
    ];
  }
  if (equipmentId === 'MECHANICAL-DISTRIBUTION') {
    return [
      { label: 'Demand', value: '300 kW' },
      {
        label: 'Electrical availability',
        value: state.derived.mechanicalDistributionEnergized ? 'Energized' : 'De-energized',
      },
      { label: 'Mechanical behavior', value: 'Shared-kernel Phase 4 domain' },
    ];
  }
  return [
    { label: 'Primary', value: state.derived.utilityConducting ? '13.8 kV' : '0 kV' },
    { label: 'Secondary', value: state.derived.criticalBusEnergized ? '480 V' : '0 V' },
    { label: 'Rating', value: '2,500 kVA' },
  ];
}

function equipmentState(
  state: ElectricalRuntimeState,
  equipmentId: string,
): {
  readonly commandedState: string;
  readonly physicalState: string;
  readonly indicatedState: string;
  readonly controllerObservedState: string;
} {
  if (equipmentId === 'MAIN-A' || equipmentId === 'GEN-BREAKER-A')
    return state.breakers[equipmentId];
  if (equipmentId === 'UTILITY-A') return state.utility;
  if (equipmentId === 'TRANSFORMER-A') return state.transformer;
  if (equipmentId === 'GENERATOR-A') return state.generator;
  if (equipmentId === 'UPS-A') return state.ups;
  if (equipmentId === 'CRITICAL-BUS-A') return state.bus;
  if (equipmentId === 'CRITICAL-LOAD') return state.criticalLoad;
  return state.mechanicalDistribution;
}

function equipment(
  state: ElectricalRuntimeState,
  id: keyof typeof electricalPositions,
  name: string,
  kind: string,
  status: string,
  mode: string,
  controller: string,
): MockEquipment {
  const stateValues = equipmentState(state, id);
  const diagram = electricalPositions[id];
  if (diagram === undefined) {
    throw new Error(`Electrical presentation position is missing for ${id}.`);
  }
  const activeTimer =
    id === 'GENERATOR-A'
      ? state.generator.phaseDueAtMs
      : id === 'MAIN-A' || id === 'GEN-BREAKER-A'
        ? state.breakers[id].pendingPosition?.dueAtMs
        : state.transfer.dueAtMs;
  return {
    id,
    name,
    kind,
    status,
    tone: toneForState(state, id),
    mode,
    controller,
    readings: readings(state, id),
    diagram,
    ...stateValues,
    activeTimer:
      activeTimer === undefined
        ? 'None'
        : `Due at ${Math.ceil(activeTimer / 1_000)} s simulation time`,
    permissives:
      id === 'GEN-BREAKER-A'
        ? `Generator available: ${state.derived.generatorAvailable ? 'pass' : 'blocked'}`
        : 'Evaluated by electrical kernel',
    interlocks:
      id === 'MAIN-A' || id === 'GEN-BREAKER-A'
        ? 'Utility-generator parallel prevention active'
        : 'No blocking electrical interlock',
  };
}

/** Translates a read-only electrical runtime snapshot into the accepted fixed-SVG presentation model. */
export function presentElectricalStudio(state: ElectricalRuntimeState): MockStudio {
  const mainClosed = state.breakers['MAIN-A'].physicalState === 'closed';
  const generatorBreakerClosed = state.breakers['GEN-BREAKER-A'].physicalState === 'closed';
  const electricalConnection = (
    id: string,
    from: string,
    to: string,
    energized: boolean,
  ): DiagramConnection => ({
    id,
    from,
    to,
    display: {
      medium: 'electrical',
      state: energized ? 'energized' : 'inactive',
      direction: 'forward',
    },
  });

  return {
    id: 'electrical',
    name: 'Electrical Studio',
    eyebrow: 'Live deterministic one-line',
    description: 'Phase 3 electrical snapshot in the shared facility kernel.',
    initialEquipmentId: 'UTILITY-A',
    equipment: [
      equipment(
        state,
        'UTILITY-A',
        'Utility A',
        'Utility source',
        state.derived.utilityAvailable ? 'Available' : 'Unavailable',
        'Normal source',
        'Source monitor · evaluated',
      ),
      equipment(
        state,
        'MAIN-A',
        'Main Breaker A',
        'Breaker',
        titleCase(state.breakers['MAIN-A'].indicatedState),
        'Transfer lineup',
        'Breaker controller · evaluated',
      ),
      equipment(
        state,
        'TRANSFORMER-A',
        'Transformer A',
        'Transformer',
        titleCase(state.transformer.physicalState),
        'Step-down service',
        'Protection monitor · evaluated',
      ),
      equipment(
        state,
        'CRITICAL-BUS-A',
        'Critical Bus A',
        'Critical bus',
        titleCase(state.bus.physicalState),
        'Electrical distribution',
        `Active source · ${state.derived.activeSource}`,
      ),
      equipment(
        state,
        'UPS-A',
        'UPS A',
        'Uninterruptible power supply',
        titleCase(state.ups.state),
        'Double conversion',
        'UPS controller · evaluated',
      ),
      equipment(
        state,
        'CRITICAL-LOAD',
        'Critical Load',
        'Electrical load',
        titleCase(state.criticalLoad.physicalState),
        'Training load',
        'Load monitor · evaluated',
      ),
      equipment(
        state,
        'GENERATOR-A',
        'Generator A',
        'Generator',
        titleCase(state.generator.state),
        'Automatic standby',
        'Generator controller · evaluated',
      ),
      equipment(
        state,
        'GEN-BREAKER-A',
        'Generator Breaker A',
        'Breaker',
        titleCase(state.breakers['GEN-BREAKER-A'].indicatedState),
        'Transfer standby',
        'Breaker controller · evaluated',
      ),
      equipment(
        state,
        'MECHANICAL-DISTRIBUTION',
        'Mechanical Distribution',
        'Mechanical distribution electrical load',
        titleCase(state.mechanicalDistribution.physicalState),
        'Electrical feed to Mechanical Studio',
        'Shared facility dependency · evaluated',
      ),
    ],
    connections: [
      electricalConnection('utility-main', 'UTILITY-A', 'MAIN-A', state.derived.utilityAvailable),
      electricalConnection(
        'main-transformer',
        'MAIN-A',
        'TRANSFORMER-A',
        state.derived.utilityAvailable && mainClosed,
      ),
      electricalConnection(
        'transformer-bus',
        'TRANSFORMER-A',
        'CRITICAL-BUS-A',
        state.derived.utilityConducting,
      ),
      electricalConnection(
        'bus-mechanical-distribution',
        'CRITICAL-BUS-A',
        'MECHANICAL-DISTRIBUTION',
        state.derived.mechanicalDistributionEnergized,
      ),
      electricalConnection('bus-ups', 'CRITICAL-BUS-A', 'UPS-A', state.derived.upsInputAvailable),
      electricalConnection(
        'ups-critical-load',
        'UPS-A',
        'CRITICAL-LOAD',
        state.derived.criticalLoadEnergized,
      ),
      electricalConnection(
        'generator-generator-breaker',
        'GENERATOR-A',
        'GEN-BREAKER-A',
        state.derived.generatorAvailable,
      ),
      electricalConnection(
        'generator-breaker-bus',
        'GEN-BREAKER-A',
        'CRITICAL-BUS-A',
        state.derived.generatorConducting && generatorBreakerClosed,
      ),
    ],
  };
}

function alarmPresentation(alarm: ElectricalAlarmRuntime): MockAlarm {
  return {
    id: alarm.id,
    severity: alarm.severity,
    title: alarm.title,
    detail: alarm.acknowledged
      ? 'Acknowledged; condition remains active.'
      : 'Active electrical kernel condition.',
    acknowledged: alarm.acknowledged,
    source: 'Electrical',
  };
}

export function presentElectricalAlarms(state: ElectricalRuntimeState): readonly MockAlarm[] {
  return Object.values(state.alarms)
    .filter((alarm) => alarm.active)
    .map(alarmPresentation);
}

function time(atMs: number): string {
  const seconds = Math.floor(atMs / 1_000);
  return `${String(Math.floor(seconds / 3_600)).padStart(2, '0')}:${String(Math.floor((seconds % 3_600) / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
}

function eventDataString(item: ElectricalEvent, key: string): string | undefined {
  const value = item.data[key];
  return typeof value === 'string' ? value : undefined;
}

function eventTag(item: ElectricalEvent): string | undefined {
  const breakerId = eventDataString(item, 'breakerId');
  if (breakerId !== undefined) return breakerId;
  if (item.type === 'domain.electrical.generator.transitioned') return 'GEN-A';
  if (item.type === 'domain.electrical.ups.transitioned') return 'UPS-A';
  if (item.type === 'domain.electrical.transfer.transitioned') return 'TRANSFER';
  if (item.type.startsWith('domain.mechanical.')) return 'MECH';
  if (item.type.startsWith('domain.scenario.')) return 'SCENARIO';
  if (item.type.startsWith('alarm.')) return 'ALARM';
  if (item.type.startsWith('failure.')) return 'FAILURE';
  if (item.type.startsWith('stabilization.')) return 'KERNEL';
  return 'ELEC';
}

function eventSource(item: ElectricalEvent): string {
  if (item.type.startsWith('domain.mechanical.')) return 'Mechanical';
  if (item.type.startsWith('domain.scenario.')) return 'Scenario';
  return 'Electrical';
}

function eventTitle(item: ElectricalEvent, state: ElectricalRuntimeState): string {
  if (item.type === 'domain.electrical.breaker.motion.completed')
    return `${String(item.data.breakerId)} motion complete`;
  if (item.type === 'domain.electrical.generator.transitioned')
    return `Generator ${String(item.data.to)}`;
  if (item.type === 'domain.electrical.ups.transitioned') return `UPS ${String(item.data.to)}`;
  if (item.type === 'domain.electrical.transfer.transitioned')
    return `Transfer ${String(item.data.to)}`;
  if (item.type === 'failure.activated') {
    const failureId = eventDataString(item, 'failureId');
    return `Failure activated: ${
      failureId === undefined
        ? 'Unknown failure'
        : (getFailurePresentationLabel(failureId) ?? failureId)
    }`;
  }
  if (item.type.startsWith('alarm.')) {
    const alarmId = eventDataString(item, 'alarmId');
    const alarmTitle = alarmId === undefined ? undefined : state.alarms[alarmId]?.title;
    return `${titleCase(item.type.replaceAll('.', ' '))}${
      alarmTitle === undefined ? '' : `: ${alarmTitle}`
    }`;
  }
  return titleCase(item.type.replaceAll('.', ' '));
}

export function presentElectricalTimeline(
  state: ElectricalRuntimeState,
): readonly MockTimelineEvent[] {
  const timeline = state.events.map((item) => ({
    id: String(item.sequence),
    time: time(item.atMs),
    tag: eventTag(item),
    title: eventTitle(item, state),
    source: eventSource(item),
    detail: `Causation ${item.causationId} · correlation ${item.correlationId}`,
  }));
  return timeline.length === 0
    ? [
        {
          time: '00:00:00',
          tag: 'Electrical',
          title: 'Electrical simulation initialized',
          source: 'Electrical',
          detail: 'Live deterministic kernel is paused at simulation time zero.',
        },
      ]
    : timeline;
}
