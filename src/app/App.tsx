import { useCallback, useEffect, useRef, useState } from 'react';

import { EquipmentFaceplate } from '@/app/components/EquipmentFaceplate';
import { EmbraLockup } from '@/app/components/EmbraMark';
import { DisplayPreferences } from '@/app/components/DisplayPreferences';
import { PersistentAlarmStrip } from '@/app/components/PersistentAlarmStrip';
import { ScenarioPanel } from '@/app/components/ScenarioPanel';
import { SettingsPopover } from '@/app/components/SettingsPopover';
import { StudioDiagram } from '@/app/components/StudioDiagram';
import { ThemeSelector } from '@/app/components/ThemeSelector';
import { useDisplayPreferences } from '@/app/displayPreferences';
import { getEquipmentToneLabel } from '@/app/hmiPresentation';
import { getEquipment, mockStudios, type StudioId } from '@/app/mockStudio';
import { useStudioPreferences } from '@/app/useStudioPreferences';
import { useSimulationRunner } from '@/app/useSimulationRunner';
import { useThemePreference } from '@/app/useThemePreference';
import {
  createFacilityKernel,
  type ElectricalCommand,
  type ElectricalFailureId,
} from '@/electrical';
import {
  presentElectricalAlarms,
  presentElectricalStudio,
  presentElectricalTimeline,
} from '@/electrical/presentation';
import {
  presentMechanicalAlarms,
  presentMechanicalStudio,
  presentMechanicalTimeline,
  type MechanicalCommand,
  type MechanicalFailureId,
} from '@/mechanical';
import { createScenarioExport } from '@/scenario';

const runControls = ['Run', 'Pause', 'Step', 'Reset'] as const;
const failureControls: readonly {
  readonly label: string;
  readonly failureId: ElectricalFailureId | MechanicalFailureId;
  readonly studio: StudioId;
}[] = [
  { label: 'Utility loss', failureId: 'utility-unavailable', studio: 'electrical' },
  { label: 'Generator start fail', failureId: 'generator-failed-to-start', studio: 'electrical' },
  {
    label: 'Main breaker fail open',
    failureId: 'main-breaker-failed-to-open',
    studio: 'electrical',
  },
  {
    label: 'Generator breaker fail close',
    failureId: 'generator-breaker-failed-to-close',
    studio: 'electrical',
  },
  { label: 'Control power loss', failureId: 'breaker-control-power-loss', studio: 'electrical' },
  { label: 'UPS overload', failureId: 'ups-overload', studio: 'electrical' },
  { label: 'Pump start fail', failureId: 'pump-failed-to-start', studio: 'mechanical' },
  { label: 'Pump false running', failureId: 'pump-false-running-indication', studio: 'mechanical' },
  { label: 'Flow switch fail', failureId: 'flow-switch-failed', studio: 'mechanical' },
  { label: 'Valve stuck', failureId: 'valve-stuck', studio: 'mechanical' },
  { label: 'Valve false indication', failureId: 'valve-false-indication', studio: 'mechanical' },
  { label: 'Chiller enable fail', failureId: 'chiller-failed-to-enable', studio: 'mechanical' },
  { label: 'Cooling capacity limit', failureId: 'chiller-capacity-limited', studio: 'mechanical' },
  { label: 'CRAH fan fail', failureId: 'crah-fan-failed', studio: 'mechanical' },
];

function simulationTime(timeMs: number): string {
  const seconds = Math.floor(timeMs / 1_000);
  return `${String(Math.floor(seconds / 3_600)).padStart(2, '0')}:${String(
    Math.floor((seconds % 3_600) / 60),
  ).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
}

/** Preserves controller state text while allowing an underscore to become a line break opportunity. */
function renderAutomationStateValue(value: string): React.JSX.Element {
  const firstSeparator = value.indexOf('_');
  if (firstSeparator === -1) return <>{value}</>;

  const prefix = value.slice(0, firstSeparator + 1);
  const suffix = value.slice(firstSeparator + 1);

  return (
    <>
      <span className="automation-state-prefix">{prefix}</span>
      <wbr />
      <span>{suffix}</span>
    </>
  );
}

export function App(): React.JSX.Element {
  const { activeStudio, selectedEquipmentId, selectEquipment, selectStudio } =
    useStudioPreferences();
  const { colorway, setColorway } = useThemePreference();
  const {
    motionPreference,
    motionMode,
    setMotionPreference,
    interactionPreference,
    interactionMode,
    setInteractionPreference,
  } = useDisplayPreferences();
  const [inspectorCollapsed, setInspectorCollapsed] = useState(false);
  const electricalKernelRef = useRef<ReturnType<typeof createFacilityKernel> | null>(null);
  if (electricalKernelRef.current === null) {
    electricalKernelRef.current = createFacilityKernel();
  }
  const electricalKernel = electricalKernelRef.current;
  const [electricalState, setElectricalState] = useState(() => electricalKernel.getState());
  const [lastRejection, setLastRejection] = useState<string | null>(null);
  const commandSequenceRef = useRef(1);

  const submitCommand = useCallback(
    (command: Readonly<Record<string, unknown>>): void => {
      const sequence = commandSequenceRef.current++;
      const result = electricalKernel.dispatch({
        ...command,
        id: `hmi-command-${sequence}`,
        correlationId: `hmi-session-${sequence}`,
      } as ElectricalCommand | MechanicalCommand);
      setElectricalState(electricalKernel.getState());
      setLastRejection(
        result.rejection === undefined
          ? null
          : `${result.rejection.message} Required: ${result.rejection.requiredCondition}`,
      );
    },
    [electricalKernel],
  );

  const electricalStudio = presentElectricalStudio(electricalState);
  const isElectrical = activeStudio === 'electrical';
  const studio = isElectrical ? electricalStudio : presentMechanicalStudio(electricalState);
  const selectedEquipment = getEquipment(studio, selectedEquipmentId);
  const activeAlarms = isElectrical
    ? presentElectricalAlarms(electricalState)
    : presentMechanicalAlarms(electricalState);
  const timeline = isElectrical
    ? presentElectricalTimeline(electricalState)
    : presentMechanicalTimeline(electricalState);
  const studioFailureControls = failureControls.filter(
    (control) => control.studio === activeStudio,
  );
  const armedFailureCount = studioFailureControls.filter(
    (control) => electricalState.failures[control.failureId].active,
  ).length;
  const relatedAlarmTitle = activeAlarms[0]?.title ?? 'No active alarm';
  const recentEventTitle = timeline.at(-1)?.title ?? 'No event yet';
  const timelineScrollRef = useRef<HTMLOListElement | null>(null);
  const timelineAtLatestRef = useRef(true);
  useSimulationRunner({
    active: electricalState.clock.status === 'running',
    speed: electricalState.clock.speed,
    onAdvance: (durationMs) => submitCommand({ type: 'clock.advance', durationMs }),
  });

  useEffect(() => {
    if (!timelineAtLatestRef.current) return;

    const timelineRegion = timelineScrollRef.current;
    if (timelineRegion === null) return;

    const frame = window.requestAnimationFrame(() => {
      timelineRegion.scrollTop = timelineRegion.scrollHeight;
    });

    return () => window.cancelAnimationFrame(frame);
  }, [isElectrical, timeline.length]);

  const trackTimelineScroll = (): void => {
    const timelineRegion = timelineScrollRef.current;
    if (timelineRegion === null) return;

    timelineAtLatestRef.current =
      timelineRegion.scrollHeight - timelineRegion.scrollTop - timelineRegion.clientHeight <= 2;
  };

  const moveTimelineWithKeyboard = (event: React.KeyboardEvent<HTMLOListElement>): void => {
    const timelineRegion = event.currentTarget;
    const pageDistance = Math.max(1, Math.floor(timelineRegion.clientHeight * 0.8));
    const movement =
      event.key === 'Home'
        ? -timelineRegion.scrollHeight
        : event.key === 'End'
          ? timelineRegion.scrollHeight
          : event.key === 'PageUp'
            ? -pageDistance
            : event.key === 'PageDown'
              ? pageDistance
              : event.key === 'ArrowUp'
                ? -44
                : event.key === 'ArrowDown'
                  ? 44
                  : 0;
    if (movement === 0) return;

    event.preventDefault();
    timelineRegion.scrollTop += movement;
    timelineAtLatestRef.current =
      timelineRegion.scrollHeight - timelineRegion.scrollTop - timelineRegion.clientHeight <= 2;
  };

  const exportScenarioLog = (): void => {
    const exportRecord = createScenarioExport(electricalState, electricalKernel.checksum());
    const blob = new Blob([JSON.stringify(exportRecord, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'critical-facilities-lab-integrated-utility-failure.json';
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const electricalEquipmentControls = !isElectrical ? undefined : (
    <div
      className="equipment-command-controls"
      aria-label={`${selectedEquipment.name} electrical controls`}
    >
      {(selectedEquipment.id === 'MAIN-A' || selectedEquipment.id === 'GEN-BREAKER-A') && (
        <>
          <button
            type="button"
            data-primary-target
            onClick={() =>
              submitCommand({
                type: 'breaker.command',
                breakerId: selectedEquipment.id,
                action: 'open',
              })
            }
          >
            Open
          </button>
          <button
            type="button"
            data-primary-target
            onClick={() =>
              submitCommand({
                type: 'breaker.command',
                breakerId: selectedEquipment.id,
                action: 'close',
              })
            }
          >
            Close
          </button>
          <button
            className="equipment-command-controls__danger"
            type="button"
            data-primary-target
            onClick={() =>
              submitCommand({
                type: 'breaker.command',
                breakerId: selectedEquipment.id,
                action: 'trip',
              })
            }
          >
            Trip
          </button>
          <button
            type="button"
            data-primary-target
            onClick={() =>
              submitCommand({
                type: 'breaker.command',
                breakerId: selectedEquipment.id,
                action: 'reset',
              })
            }
          >
            Reset breaker
          </button>
        </>
      )}
      {selectedEquipment.id === 'GENERATOR-A' && (
        <>
          <button
            type="button"
            data-primary-target
            onClick={() => submitCommand({ type: 'generator.command', action: 'start' })}
          >
            Start Generator A
          </button>
          <button
            type="button"
            data-primary-target
            onClick={() => submitCommand({ type: 'generator.command', action: 'stop' })}
          >
            Stop Generator A
          </button>
          <button
            type="button"
            data-primary-target
            onClick={() => submitCommand({ type: 'generator.command', action: 'reset' })}
          >
            Reset Generator A
          </button>
        </>
      )}
    </div>
  );

  const mechanicalEquipmentControls = isElectrical ? undefined : (
    <div
      className="equipment-command-controls"
      aria-label={`${selectedEquipment.name} mechanical controls`}
    >
      {selectedEquipment.id === 'CHWP-1' && (
        <>
          <button
            type="button"
            data-primary-target
            onClick={() => submitCommand({ type: 'pump.command', action: 'start' })}
          >
            Start pump
          </button>
          <button
            type="button"
            data-primary-target
            onClick={() => submitCommand({ type: 'pump.command', action: 'stop' })}
          >
            Stop pump
          </button>
          <button
            className="equipment-command-controls__danger"
            type="button"
            data-primary-target
            onClick={() => submitCommand({ type: 'pump.command', action: 'trip' })}
          >
            Trip pump
          </button>
          <button
            type="button"
            data-primary-target
            onClick={() => submitCommand({ type: 'pump.command', action: 'reset' })}
          >
            Reset pump
          </button>
        </>
      )}
      {selectedEquipment.id === 'CHW-VALVE-1' && (
        <>
          <button
            type="button"
            data-primary-target
            onClick={() => submitCommand({ type: 'valve.command', action: 'open' })}
          >
            Open valve
          </button>
          <button
            type="button"
            data-primary-target
            onClick={() => submitCommand({ type: 'valve.command', action: 'close' })}
          >
            Close valve
          </button>
        </>
      )}
      {selectedEquipment.id === 'CHILLER-1' && (
        <>
          <button
            type="button"
            data-primary-target
            onClick={() => submitCommand({ type: 'chiller.command', action: 'enable' })}
          >
            Enable chiller
          </button>
          <button
            type="button"
            data-primary-target
            onClick={() => submitCommand({ type: 'chiller.command', action: 'disable' })}
          >
            Disable chiller
          </button>
          <button
            className="equipment-command-controls__danger"
            type="button"
            data-primary-target
            onClick={() => submitCommand({ type: 'chiller.command', action: 'trip' })}
          >
            Trip chiller
          </button>
          <button
            type="button"
            data-primary-target
            onClick={() => submitCommand({ type: 'chiller.command', action: 'reset' })}
          >
            Reset chiller
          </button>
        </>
      )}
      {selectedEquipment.id === 'CRAH-1' && (
        <>
          <button
            type="button"
            data-primary-target
            onClick={() => submitCommand({ type: 'crah.command', action: 'start' })}
          >
            Start CRAH fan
          </button>
          <button
            type="button"
            data-primary-target
            onClick={() => submitCommand({ type: 'crah.command', action: 'stop' })}
          >
            Stop CRAH fan
          </button>
          <button
            type="button"
            data-primary-target
            onClick={() => submitCommand({ type: 'crah.command', action: 'reset' })}
          >
            Reset CRAH
          </button>
        </>
      )}
    </div>
  );
  const selectedEquipmentControls = electricalEquipmentControls ?? mechanicalEquipmentControls;

  return (
    <div
      className="hmi-shell"
      data-build-marker="phase-5-integrated-scenario"
      data-motion-mode={motionMode}
      data-interaction-mode={interactionMode}
    >
      <a className="skip-link" href="#workspace">
        Skip to schematic workspace
      </a>

      <header className="hmi-header" aria-label="Facility header">
        <div className="hmi-header__operations" data-testid="header-operations">
          <div className="hmi-header__brand" data-testid="embra-mark">
            <EmbraLockup size={28} />
          </div>
          <div className="hmi-header__readouts" aria-label="Training session status">
            <div className="hmi-header__readout hmi-header__readout--view">
              <span>View</span>
              <strong data-testid="header-studio">{studio.name}</strong>
            </div>
            <div className="hmi-header__readout hmi-header__readout--mode">
              <span>Mode</span>
              <strong>Training</strong>
            </div>
            <div className="hmi-header__readout simulation-state-readout">
              <span>Simulation</span>
              <strong
                aria-label="Shared facility kernel simulation status"
                aria-describedby="simulation-status-guidance"
                data-testid="simulation-status"
                data-state={electricalState.clock.status}
              >
                {electricalState.clock.status === 'running' ? 'Running' : 'Paused'}
              </strong>
              <p id="simulation-status-guidance" className="visually-hidden">
                {electricalState.clock.status === 'running'
                  ? `Advancing shared simulation time in exact ${electricalState.clock.speed}s ticks.`
                  : `Timers are paused. Run advances time; Step advances exactly ${electricalState.clock.speed}s.`}
              </p>
            </div>
            <div className="hmi-header__readout hmi-header__readout--time">
              <span>Time</span>
              <strong data-testid="simulation-time">
                {simulationTime(electricalState.clock.currentTimeMs)}
              </strong>
            </div>
            <div className="hmi-header__readout alarm-summary-readout">
              <span>Alarms</span>
              <strong
                data-testid="header-alarm-count"
                data-active={activeAlarms.length > 0 ? 'true' : 'false'}
              >
                {activeAlarms.length} Active
              </strong>
            </div>
          </div>
          <div className="hmi-header__actions">
            <div className="run-controls" aria-label="Simulation run controls">
              {runControls.map((control) => (
                <button
                  key={control}
                  className="run-control"
                  type="button"
                  data-primary-target
                  onClick={() => {
                    if (control === 'Run') submitCommand({ type: 'clock.start' });
                    if (control === 'Pause') submitCommand({ type: 'clock.pause' });
                    if (control === 'Step') {
                      if (electricalState.clock.status === 'running') {
                        submitCommand({ type: 'clock.pause' });
                      }
                      submitCommand({
                        type: 'clock.step',
                        durationMs: 1_000 * electricalState.clock.speed,
                      });
                    }
                    if (control === 'Reset') submitCommand({ type: 'simulation.reset' });
                  }}
                >
                  {control}
                </button>
              ))}
              <button
                className="run-control"
                type="button"
                data-primary-target
                aria-label={`Simulation speed ${electricalState.clock.speed}×`}
                onClick={() =>
                  submitCommand({
                    type: 'clock.set-speed',
                    speed:
                      electricalState.clock.speed === 1
                        ? 2
                        : electricalState.clock.speed === 2
                          ? 4
                          : 1,
                  })
                }
              >
                {electricalState.clock.speed}×
              </button>
            </div>
            <SettingsPopover>
              <ThemeSelector colorway={colorway} onColorwayChange={setColorway} />
              <DisplayPreferences
                motionPreference={motionPreference}
                onMotionChange={setMotionPreference}
                interactionPreference={interactionPreference}
                interactionMode={interactionMode}
                onInteractionChange={setInteractionPreference}
              />
            </SettingsPopover>
          </div>
        </div>
      </header>
      <PersistentAlarmStrip
        activeAlarm={activeAlarms[0]}
        activeAlarmCount={activeAlarms.length}
        onAcknowledge={(alarmId) => submitCommand({ type: 'alarm.acknowledge', alarmId })}
      />

      <div className="hmi-layout">
        <nav className="studio-navigation" aria-label="Studio navigation">
          <p className="technical-label">Studios</p>
          {(Object.keys(mockStudios) as StudioId[]).map((studioId) => {
            const navigationStudio = mockStudios[studioId];
            const selected = studioId === activeStudio;
            return (
              <button
                key={studioId}
                className={`studio-navigation__button${selected ? ' is-selected' : ''}`}
                type="button"
                aria-label={navigationStudio.name}
                aria-pressed={selected}
                data-primary-target
                onClick={() => selectStudio(studioId)}
              >
                <span className="studio-navigation__index" aria-hidden="true">
                  {studioId === 'electrical' ? '01' : '02'}
                </span>
                <span>{navigationStudio.name.replace(' Studio', '')}</span>
              </button>
            );
          })}
          <p className="studio-navigation__note">Electrical and Mechanical: shared live kernel.</p>
        </nav>

        <main id="workspace" className="hmi-workspace" tabIndex={-1}>
          <div
            className={`workspace-grid workspace-grid--${activeStudio}${
              inspectorCollapsed ? ' workspace-grid--inspector-collapsed' : ''
            }`}
          >
            <StudioDiagram
              studio={studio}
              selectedEquipmentId={selectedEquipment.id}
              onSelectEquipment={selectEquipment}
              simulationStatus={isElectrical ? electricalState.clock.status : 'paused'}
              motionMode={motionMode}
              interactionMode={interactionMode}
              inspectorCollapsed={inspectorCollapsed}
            />
            <EquipmentFaceplate
              equipment={selectedEquipment}
              relatedAlarmTitle={relatedAlarmTitle}
              recentEventTitle={recentEventTitle}
              studio={studio}
              collapsed={inspectorCollapsed}
              onToggleCollapsed={() => setInspectorCollapsed((collapsed) => !collapsed)}
              commands={selectedEquipmentControls}
              commandStatus={lastRejection}
            />
          </div>

          <section className="workspace-panels" aria-label="Operations panels">
            <ScenarioPanel
              scenario={electricalState.scenario}
              currentTimeMs={electricalState.clock.currentTimeMs}
              onStart={() => submitCommand({ type: 'scenario.command', action: 'start' })}
              onAbort={() => submitCommand({ type: 'scenario.command', action: 'abort' })}
              onReset={() => submitCommand({ type: 'simulation.reset' })}
              onExport={exportScenarioLog}
            />
            <section
              className="operations-panel operations-panel--automation"
              aria-labelledby="automation-heading"
            >
              <div className="panel-heading">
                <div>
                  <p className="technical-label">Automation</p>
                  <h2 id="automation-heading">Logic panel</h2>
                </div>
                <span className="panel-status">Live</span>
              </div>
              <dl className="compact-data-list automation-readouts">
                <div className="automation-readouts__controller">
                  <dt>Controller</dt>
                  <dd>{selectedEquipment.controller}</dd>
                </div>
                <div className="automation-readouts__active-step">
                  <dt>Active step</dt>
                  <dd>
                    {renderAutomationStateValue(
                      isElectrical
                        ? electricalState.transfer.state
                        : electricalState.mechanical.controller.state,
                    )}
                  </dd>
                </div>
                <div>
                  <dt>State</dt>
                  <dd>{getEquipmentToneLabel(selectedEquipment)}</dd>
                </div>
              </dl>
            </section>

            <section
              className="operations-panel operations-panel--alarms"
              aria-labelledby="alarms-heading"
            >
              <div className="panel-heading">
                <div>
                  <p className="technical-label">Alarm summary</p>
                  <h2 id="alarms-heading">Active alarms</h2>
                </div>
                <span className="alarm-count">{activeAlarms.length} active</span>
              </div>
              <ul
                className={`alarm-list ${activeAlarms.length === 0 ? 'alarm-list--clear' : 'alarm-list--active'}`}
                data-testid="active-alarm-list"
                aria-live="polite"
                tabIndex={activeAlarms.length > 0 ? 0 : undefined}
              >
                {activeAlarms.length === 0 ? (
                  <li>
                    <div>
                      <strong>No active electrical alarms</strong>
                      <p>All evaluated electrical alarm conditions are clear.</p>
                    </div>
                  </li>
                ) : (
                  activeAlarms.map((alarm) => (
                    <li
                      className="alarm-row"
                      key={alarm.id}
                      data-severity={alarm.severity.toLowerCase()}
                      data-testid={`alarm-row-${alarm.id}`}
                    >
                      <div className="alarm-row__identity">
                        <span
                          className={`alarm-severity alarm-severity--${alarm.severity.toLowerCase()}`}
                        >
                          {alarm.severity}
                        </span>
                        {alarm.source !== undefined && (
                          <span className="alarm-row__source">{alarm.source}</span>
                        )}
                      </div>
                      <div className="alarm-row__content">
                        <strong>{alarm.title}</strong>
                        <p>{alarm.detail}</p>
                      </div>
                      <div className="alarm-row__state">
                        <span data-state={alarm.acknowledged ? 'acknowledged' : 'unacknowledged'}>
                          <span>Active </span>
                          <span>{alarm.acknowledged ? 'Acknowledged' : 'Unacknowledged'}</span>
                        </span>
                      </div>
                      <div className="alarm-row__action">
                        {!alarm.acknowledged && (
                          <button
                            type="button"
                            data-primary-target
                            onClick={() =>
                              submitCommand({ type: 'alarm.acknowledge', alarmId: alarm.id })
                            }
                          >
                            Acknowledge
                          </button>
                        )}
                      </div>
                    </li>
                  ))
                )}
              </ul>
            </section>

            <section
              className="operations-panel operations-panel--timeline"
              aria-labelledby="timeline-heading"
            >
              <div className="panel-heading">
                <div>
                  <p className="technical-label">Event log</p>
                  <h2 id="timeline-heading">Event timeline</h2>
                </div>
                <span className="panel-status">Live</span>
              </div>
              <div className="timeline-columns" aria-hidden="true">
                <span>Time</span>
                <span>Tag</span>
                <span>Event</span>
                <span>Source</span>
              </div>
              <ol
                ref={timelineScrollRef}
                className="timeline-list"
                data-testid="timeline-scroll-region"
                aria-label="Event timeline history"
                aria-live="polite"
                tabIndex={0}
                onScroll={trackTimelineScroll}
                onKeyDown={moveTimelineWithKeyboard}
              >
                {timeline.map((item, index) => (
                  <li key={item.id ?? `${item.time}-${item.title}-${index}`}>
                    <time>{item.time}</time>
                    <span className="timeline-event__tag">{item.tag ?? '—'}</span>
                    <strong className="timeline-event__title">{item.title}</strong>
                    <div className="timeline-event__context">
                      <span>{item.source ?? (isElectrical ? 'Electrical' : 'Mechanical')}</span>
                      <p>{item.detail}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </section>

            <section
              className="operations-panel operations-panel--failure"
              aria-labelledby="failure-heading"
            >
              <div className="panel-heading">
                <div>
                  <p className="technical-label">Training inputs</p>
                  <h2 id="failure-heading">Failure injection</h2>
                </div>
                <span
                  className="panel-status failure-panel__armed-count"
                  data-armed={armedFailureCount > 0}
                  data-testid="failure-armed-count"
                  aria-live="polite"
                >
                  {armedFailureCount === 0
                    ? 'Available'
                    : `${armedFailureCount} armed failure${armedFailureCount === 1 ? '' : 's'}`}
                </span>
              </div>
              <p className="failure-panel__description">
                Activate or clear a deterministic failure in the active shared-kernel studio.
              </p>
              <div className="failure-controls" aria-label="Failure injection controls">
                {studioFailureControls.map((control) => {
                  const armed = electricalState.failures[control.failureId].active;

                  return (
                    <button
                      key={control.failureId}
                      className="failure-control"
                      type="button"
                      data-primary-target
                      data-armed={armed}
                      aria-pressed={armed}
                      onClick={() => {
                        const active = !armed;
                        submitCommand(
                          control.studio === 'electrical'
                            ? {
                                type: 'failure.set',
                                failureId: control.failureId as ElectricalFailureId,
                                active,
                              }
                            : {
                                type: 'mechanical.failure.set',
                                failureId: control.failureId as MechanicalFailureId,
                                active,
                              },
                        );
                      }}
                    >
                      <span className="failure-control__label">{control.label}</span>
                      <span className="failure-control__state">
                        <span className="failure-control__indicator" aria-hidden="true" />
                        <span>{armed ? 'Armed' : 'Available'}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          </section>
        </main>
      </div>
      <footer className="release-footer" aria-label="Application release status">
        <span>Offline training release candidate</span>
      </footer>
    </div>
  );
}
