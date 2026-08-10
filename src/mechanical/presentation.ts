import type {
  DiagramConnection,
  MockAlarm,
  MockEquipment,
  MockStudio,
  MockTimelineEvent,
} from '@/app/mockStudio';
import { getFailurePresentationLabel } from '@/app/hmiPresentation';
import { mechanicalAlarmDefinitions } from '@/mechanical/definitions';
import type { MechanicalEvent } from '@/mechanical/types';
import type { ElectricalRuntimeState } from '@/electrical/types';

const positions: Readonly<Record<string, { readonly x: number; readonly y: number }>> = {
  'MECH-DIST': { x: 52, y: 86 },
  'CHWP-1': { x: 234, y: 86 },
  'CHILLER-1': { x: 416, y: 86 },
  'CHW-SUPPLY': { x: 598, y: 86 },
  'CHW-VALVE-1': { x: 780, y: 86 },
  'CRAH-1': { x: 780, y: 246 },
  'CHW-RETURN': { x: 598, y: 246 },
};

function titleCase(value: string): string {
  return value.replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function timerLabel(dueAtMs: number | undefined, currentTimeMs: number): string {
  if (dueAtMs === undefined) return 'None';
  const remainingSeconds = Math.max(0, Math.ceil((dueAtMs - currentTimeMs) / 1_000));
  return `${remainingSeconds} s remaining · due at ${Math.ceil(dueAtMs / 1_000)} s simulation time`;
}

function fourStateEquipment(
  state: ElectricalRuntimeState,
  id: keyof typeof positions,
  name: string,
  kind: string,
  status: string,
  tone: MockEquipment['tone'],
  mode: string,
  controller: string,
  readings: MockEquipment['readings'],
  activeTimer = 'None',
): MockEquipment {
  const mechanical = state.mechanical;
  const source =
    id === 'MECH-DIST'
      ? mechanical.distribution
      : id === 'CHWP-1'
        ? mechanical.pump
        : id === 'CHILLER-1'
          ? mechanical.chiller
          : id === 'CHW-VALVE-1'
            ? mechanical.valve
            : id === 'CRAH-1'
              ? mechanical.crah
              : id === 'CHW-SUPPLY'
                ? mechanical.supplyHeader
                : mechanical.returnHeader;
  return {
    id,
    name,
    kind,
    status,
    tone,
    mode,
    controller,
    readings,
    diagram: positions[id]!,
    commandedState: source.commandedState,
    physicalState: source.physicalState,
    indicatedState: source.indicatedState,
    controllerObservedState: source.controllerObservedState,
    activeTimer,
    permissives: mechanical.derived.blockingDependency,
    interlocks: mechanical.derived.electricalPowerAvailable
      ? 'No active blocking mechanical interlock.'
      : 'Mechanical Distribution electrical power is unavailable.',
  };
}

/** Projects the fixed Mechanical Studio from the same immutable shared-kernel snapshot. */
export function presentMechanicalStudio(state: ElectricalRuntimeState): MockStudio {
  const { mechanical } = state;
  const flow = mechanical.derived.flowAvailable;
  const connection = (
    id: string,
    from: string,
    to: string,
    active: boolean,
  ): DiagramConnection => ({
    id,
    from,
    to,
    display: { medium: 'fluid', state: active ? 'flowing' : 'inactive', direction: 'forward' },
  });
  return {
    id: 'mechanical',
    name: 'Mechanical Studio',
    eyebrow: 'Live deterministic P&ID',
    description: 'Phase 4 mechanical snapshot hosted by the shared facility simulation kernel.',
    initialEquipmentId: 'MECH-DIST',
    equipment: [
      fourStateEquipment(
        state,
        'MECH-DIST',
        'Mechanical Distribution',
        'Electrical distribution dependency',
        mechanical.derived.electricalPowerAvailable ? 'Energized' : 'De-energized',
        mechanical.derived.electricalPowerAvailable ? 'energized' : 'de-energized',
        'Electrical dependency',
        'Distribution monitor · evaluated',
        [
          {
            label: 'Electrical power',
            value: mechanical.derived.electricalPowerAvailable ? 'Available' : 'Unavailable',
          },
          { label: 'Restart controller', value: titleCase(mechanical.controller.state) },
          { label: 'Controller step', value: mechanical.controller.activeStep },
          {
            label: 'Last transition',
            value: mechanical.controller.lastTransition
              ? `${mechanical.controller.lastTransition.from} → ${mechanical.controller.lastTransition.to}`
              : 'None',
          },
          { label: 'Timeout condition', value: mechanical.controller.timeoutCondition ?? 'None' },
          {
            label: 'Cooling output',
            value: `${mechanical.derived.availableCoolingCapacityKw} kW`,
          },
          { label: 'Blocking dependency', value: mechanical.derived.blockingDependency },
        ],
        timerLabel(mechanical.controller.dueAtMs, state.clock.currentTimeMs),
      ),
      fourStateEquipment(
        state,
        'CHWP-1',
        'Chilled-Water Pump 1',
        'Chilled-water pump',
        titleCase(mechanical.pump.state),
        ['FAILED_TO_START', 'TRIPPED'].includes(mechanical.pump.state)
          ? 'alarm'
          : mechanical.pump.indicatedState !== mechanical.pump.physicalState
            ? 'warning'
            : mechanical.derived.pumpRunning
              ? 'energized'
              : 'de-energized',
        'Automatic restart',
        'Pump controller · evaluated',
        [
          { label: 'Power', value: mechanical.derived.pumpAvailable ? 'Available' : 'Unavailable' },
          {
            label: 'Flow confirmation',
            value: mechanical.pump.flowConfirmed ? 'Confirmed' : 'Not confirmed',
          },
          { label: 'Control mode', value: mechanical.pump.controlMode },
          { label: 'Flow', value: `${mechanical.derived.flowLps} L/s` },
        ],
        timerLabel(mechanical.pump.phaseDueAtMs, state.clock.currentTimeMs),
      ),
      fourStateEquipment(
        state,
        'CHILLER-1',
        'Chiller 1',
        'Chiller',
        titleCase(mechanical.chiller.state),
        ['FAILED_TO_ENABLE', 'TRIPPED'].includes(mechanical.chiller.state)
          ? 'alarm'
          : mechanical.chiller.state === 'LIMITED'
            ? 'warning'
            : mechanical.derived.chillerAvailable
              ? 'normal'
              : 'unavailable',
        'Flow-dependent enable',
        'Chiller controller · evaluated',
        [
          {
            label: 'Power',
            value: mechanical.derived.electricalPowerAvailable ? 'Available' : 'Unavailable',
          },
          {
            label: 'Flow permissive',
            value: mechanical.derived.flowAvailable ? 'Pass' : 'Blocked',
          },
          {
            label: 'Cooling capacity',
            value: `${mechanical.derived.availableCoolingCapacityKw} kW`,
          },
        ],
        timerLabel(mechanical.chiller.phaseDueAtMs, state.clock.currentTimeMs),
      ),
      fourStateEquipment(
        state,
        'CHW-SUPPLY',
        'Chilled-Water Supply',
        'Supply header',
        mechanical.derived.supplyHeaderAvailable ? 'Flow available' : 'Static',
        mechanical.derived.supplyHeaderAvailable ? 'energized' : 'de-energized',
        'Fixed header',
        'Header monitor · evaluated',
        [
          { label: 'Flow', value: `${mechanical.derived.flowLps} L/s` },
          {
            label: 'Path status',
            value: mechanical.derived.validChilledWaterPath ? 'Valid' : 'Blocked',
          },
          {
            label: 'Cooling source',
            value: mechanical.derived.chillerAvailable ? 'Available' : 'Unavailable',
          },
        ],
      ),
      fourStateEquipment(
        state,
        'CHW-VALVE-1',
        'Control Valve',
        'Chilled-water control valve',
        `${mechanical.valve.indicatedPositionPercent}% open`,
        mechanical.valve.physicalPositionPercent !== mechanical.valve.indicatedPositionPercent
          ? 'warning'
          : mechanical.derived.valvePathOpen
            ? 'normal'
            : 'unavailable',
        'Path control',
        'Valve controller · evaluated',
        [
          { label: 'Commanded position', value: `${mechanical.valve.commandedPositionPercent}%` },
          { label: 'Physical position', value: `${mechanical.valve.physicalPositionPercent}%` },
          { label: 'Indicated position', value: `${mechanical.valve.indicatedPositionPercent}%` },
        ],
        timerLabel(mechanical.valve.phaseDueAtMs, state.clock.currentTimeMs),
      ),
      fourStateEquipment(
        state,
        'CRAH-1',
        'CRAH 1',
        'Computer room air handler',
        titleCase(mechanical.crah.state),
        mechanical.crah.state === 'AIRFLOW_FAILED'
          ? 'alarm'
          : mechanical.crah.state === 'COOLING_LIMITED'
            ? 'warning'
            : mechanical.derived.crahCoolingAvailable
              ? 'normal'
              : mechanical.derived.crahAirflowAvailable
                ? 'warning'
                : 'unavailable',
        'Airflow and cooling independently evaluated',
        'CRAH controller · evaluated',
        [
          { label: 'Fan state', value: mechanical.crah.fanRunning ? 'Running' : 'Stopped' },
          {
            label: 'Airflow',
            value: mechanical.derived.crahAirflowAvailable ? 'Available' : 'Unavailable',
          },
          {
            label: 'Cooling',
            value: mechanical.derived.crahCoolingAvailable
              ? `${mechanical.derived.availableCoolingCapacityKw} kW`
              : 'Unavailable',
          },
        ],
        timerLabel(mechanical.crah.phaseDueAtMs, state.clock.currentTimeMs),
      ),
      fourStateEquipment(
        state,
        'CHW-RETURN',
        'Chilled-Water Return',
        'Return header',
        mechanical.derived.returnHeaderAvailable ? 'Flow available' : 'Static',
        mechanical.derived.returnHeaderAvailable ? 'energized' : 'de-energized',
        'Fixed header',
        'Header monitor · evaluated',
        [
          { label: 'Return flow', value: `${mechanical.derived.flowLps} L/s` },
          {
            label: 'Path status',
            value: mechanical.derived.validChilledWaterPath ? 'Valid' : 'Blocked',
          },
          { label: 'Operating status', value: titleCase(mechanical.derived.operatingStatus) },
        ],
      ),
    ],
    connections: [
      {
        id: 'mechanical-power-feed',
        from: 'MECH-DIST',
        to: 'CHWP-1',
        display: {
          medium: 'control',
          state: mechanical.derived.electricalPowerAvailable ? 'energized' : 'inactive',
          direction: 'forward',
        },
      },
      connection('pump-chiller', 'CHWP-1', 'CHILLER-1', flow),
      connection('chiller-supply', 'CHILLER-1', 'CHW-SUPPLY', flow),
      connection('supply-valve', 'CHW-SUPPLY', 'CHW-VALVE-1', flow),
      connection('valve-crah', 'CHW-VALVE-1', 'CRAH-1', flow),
      connection('crah-return', 'CRAH-1', 'CHW-RETURN', flow),
      connection('return-pump', 'CHW-RETURN', 'CHWP-1', flow),
    ],
  };
}

export function presentMechanicalAlarms(state: ElectricalRuntimeState): readonly MockAlarm[] {
  const mechanicalIds = new Set<string>(mechanicalAlarmDefinitions.map(([id]) => id));
  return Object.values(state.alarms)
    .filter((alarm) => alarm.active && mechanicalIds.has(alarm.id))
    .map((alarm) => ({
      id: alarm.id,
      severity: alarm.severity,
      title: alarm.title,
      detail: alarm.acknowledged
        ? 'Acknowledged; mechanical condition remains active.'
        : 'Active shared-kernel mechanical condition.',
      acknowledged: alarm.acknowledged,
      source: 'Mechanical',
    }));
}

function time(atMs: number): string {
  const seconds = Math.floor(atMs / 1_000);
  return `${String(Math.floor(seconds / 3_600)).padStart(2, '0')}:${String(Math.floor((seconds % 3_600) / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
}

function eventDataString(event: MechanicalEvent, key: string): string | undefined {
  const value = event.data[key];
  return typeof value === 'string' ? value : undefined;
}

function eventTag(event: MechanicalEvent): string | undefined {
  if (event.type === 'domain.mechanical.pump.transitioned') return 'CHWP-1';
  if (event.type === 'domain.mechanical.chiller.transitioned') return 'CH-1';
  if (event.type === 'domain.mechanical.crah.transitioned') return 'CRAH-1';
  if (event.type === 'domain.mechanical.controller.transitioned') return 'MECH';
  if (event.type.startsWith('domain.scenario.')) return 'SCENARIO';
  if (event.type.startsWith('alarm.')) return 'ALARM';
  if (event.type.startsWith('failure.')) return 'FAILURE';
  return 'MECH';
}

function eventSource(event: MechanicalEvent): string {
  return event.type.startsWith('domain.scenario.') ? 'Scenario' : 'Mechanical';
}

function eventTitle(event: MechanicalEvent, state: ElectricalRuntimeState): string {
  if (event.type === 'domain.mechanical.controller.transitioned')
    return `Mechanical restart: ${String(event.data.to)}`;
  if (event.type === 'domain.mechanical.pump.transitioned') return `Pump: ${String(event.data.to)}`;
  if (event.type === 'domain.mechanical.chiller.transitioned')
    return `Chiller: ${String(event.data.to)}`;
  if (event.type === 'domain.mechanical.crah.transitioned') return `CRAH: ${String(event.data.to)}`;
  if (event.type === 'domain.scenario.failed') return 'Integrated scenario failed';
  if (event.type === 'domain.scenario.timed-out') return 'Integrated scenario timed out';
  if (event.type === 'domain.scenario.milestone.completed')
    return `Scenario milestone: ${String(event.data.milestone)}`;
  if (event.type === 'failure.activated') {
    const failureId = eventDataString(event, 'failureId');
    return `Failure activated: ${
      failureId === undefined
        ? 'Unknown failure'
        : (getFailurePresentationLabel(failureId) ?? failureId)
    }`;
  }
  if (event.type.startsWith('alarm.')) {
    const alarmId = eventDataString(event, 'alarmId');
    const alarmTitle = alarmId === undefined ? undefined : state.alarms[alarmId]?.title;
    return `${event.type.replaceAll('.', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase())}${
      alarmTitle === undefined ? '' : `: ${alarmTitle}`
    }`;
  }
  return event.type.replaceAll('.', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export function presentMechanicalTimeline(
  state: ElectricalRuntimeState,
): readonly MockTimelineEvent[] {
  const events = state.events.filter(
    (event) =>
      event.type.startsWith('domain.mechanical.') ||
      event.type.startsWith('domain.scenario.') ||
      event.type.startsWith('alarm.') ||
      event.type.startsWith('failure.'),
  );
  return events.length === 0
    ? [
        {
          time: '00:00:00',
          tag: 'MECH',
          title: 'Mechanical simulation initialized',
          source: 'Mechanical',
          detail: 'Live shared-kernel mechanical state is paused at simulation time zero.',
        },
      ]
    : events.map((event) => ({
        id: String(event.sequence),
        time: time(event.atMs),
        tag: eventTag(event),
        title: eventTitle(event, state),
        source: eventSource(event),
        detail: `Causation ${event.causationId} · correlation ${event.correlationId}`,
      }));
}
