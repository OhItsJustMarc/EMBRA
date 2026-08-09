import { useCallback, useEffect, useRef, useState } from 'react';

import { EquipmentFaceplate } from '@/app/components/EquipmentFaceplate';
import { DisplayPreferences } from '@/app/components/DisplayPreferences';
import { EmmaBrand } from '@/app/components/EmmaBrand';
import { StudioDiagram } from '@/app/components/StudioDiagram';
import { ThemeSelector } from '@/app/components/ThemeSelector';
import { useDisplayPreferences } from '@/app/displayPreferences';
import { getEquipmentToneLabel } from '@/app/hmiPresentation';
import {
  getEquipment,
  mockAlarms,
  mockStudios,
  mockTimeline,
  type StudioId,
} from '@/app/mockStudio';
import { useStudioPreferences } from '@/app/useStudioPreferences';
import { useSimulationRunner } from '@/app/useSimulationRunner';
import { resolveTheme } from '@/app/theme';
import { useThemePreference } from '@/app/useThemePreference';
import {
  createElectricalKernel,
  type ElectricalCommand,
  type ElectricalFailureId,
} from '@/electrical';
import {
  presentElectricalAlarms,
  presentElectricalStudio,
  presentElectricalTimeline,
} from '@/electrical/presentation';

const runControls = ['Run', 'Pause', 'Step', 'Reset'] as const;
const failureControls: readonly {
  readonly label: string;
  readonly failureId: ElectricalFailureId;
}[] = [
  { label: 'Utility loss', failureId: 'utility-unavailable' },
  { label: 'Generator start fail', failureId: 'generator-failed-to-start' },
  { label: 'Main breaker fail open', failureId: 'main-breaker-failed-to-open' },
  { label: 'Generator breaker fail close', failureId: 'generator-breaker-failed-to-close' },
  { label: 'Control power loss', failureId: 'breaker-control-power-loss' },
  { label: 'UPS overload', failureId: 'ups-overload' },
];

function simulationTime(timeMs: number): string {
  const seconds = Math.floor(timeMs / 1_000);
  return `${String(Math.floor(seconds / 3_600)).padStart(2, '0')}:${String(
    Math.floor((seconds % 3_600) / 60),
  ).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
}

export function App(): React.JSX.Element {
  const { activeStudio, selectedEquipmentId, selectEquipment, selectStudio } =
    useStudioPreferences();
  const { colorway, setColorway, appearancePreference, setAppearancePreference } =
    useThemePreference();
  const {
    motionPreference,
    motionMode,
    setMotionPreference,
    interactionPreference,
    interactionMode,
    setInteractionPreference,
  } = useDisplayPreferences();
  const [inspectorCollapsed, setInspectorCollapsed] = useState(false);
  const electricalKernelRef = useRef<ReturnType<typeof createElectricalKernel> | null>(null);
  if (electricalKernelRef.current === null) {
    electricalKernelRef.current = createElectricalKernel();
  }
  const electricalKernel = electricalKernelRef.current;
  const [electricalState, setElectricalState] = useState(() => electricalKernel.getState());
  const [lastRejection, setLastRejection] = useState<string | null>(null);
  const commandSequenceRef = useRef(1);

  const submitElectrical = useCallback(
    (command: Readonly<Record<string, unknown>>): void => {
      const sequence = commandSequenceRef.current++;
      const result = electricalKernel.dispatch({
        ...command,
        id: `hmi-command-${sequence}`,
        correlationId: `hmi-session-${sequence}`,
      } as ElectricalCommand);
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
  const studio = isElectrical ? electricalStudio : mockStudios.mechanical;
  const selectedEquipment = getEquipment(studio, selectedEquipmentId);
  const activeAlarms = isElectrical ? presentElectricalAlarms(electricalState) : mockAlarms;
  const timeline = isElectrical ? presentElectricalTimeline(electricalState) : mockTimeline;
  const relatedAlarmTitle = activeAlarms[0]?.title ?? 'No active electrical alarm';
  const recentEventTitle = timeline.at(-1)?.title ?? 'No electrical event yet';
  const timelineScrollRef = useRef<HTMLOListElement | null>(null);
  const timelineAtLatestRef = useRef(true);
  const resolvedTheme = resolveTheme(
    colorway,
    appearancePreference,
    typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: light)').matches,
  );

  useSimulationRunner({
    active: isElectrical && electricalState.clock.status === 'running',
    speed: electricalState.clock.speed,
    onAdvance: (durationMs) => submitElectrical({ type: 'clock.advance', durationMs }),
  });

  useEffect(() => {
    if (!isElectrical || !timelineAtLatestRef.current) return;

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

  const selectedEquipmentControls = !isElectrical ? undefined : (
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
              submitElectrical({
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
              submitElectrical({
                type: 'breaker.command',
                breakerId: selectedEquipment.id,
                action: 'close',
              })
            }
          >
            Close
          </button>
          <button
            type="button"
            data-primary-target
            onClick={() =>
              submitElectrical({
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
              submitElectrical({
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
            onClick={() => submitElectrical({ type: 'generator.command', action: 'start' })}
          >
            Start Generator A
          </button>
          <button
            type="button"
            data-primary-target
            onClick={() => submitElectrical({ type: 'generator.command', action: 'stop' })}
          >
            Stop Generator A
          </button>
          <button
            type="button"
            data-primary-target
            onClick={() => submitElectrical({ type: 'generator.command', action: 'reset' })}
          >
            Reset Generator A
          </button>
        </>
      )}
    </div>
  );

  return (
    <div
      className="hmi-shell"
      data-build-marker="phase-3-shared-electrical-kernel"
      data-motion-mode={motionMode}
      data-interaction-mode={interactionMode}
    >
      <a className="skip-link" href="#workspace">
        Skip to schematic workspace
      </a>

      <header className="hmi-header" aria-label="Facility header">
        <div className="hmi-header__identity">
          <EmmaBrand appearance={resolvedTheme.appearance} />
          <div className="hmi-header__identity-context">
            <h1>Critical Facilities Lab</h1>
          </div>
        </div>
        <div className="hmi-header__readouts" aria-label="Training session status">
          <div>
            <span>View</span>
            <strong data-testid="header-studio">{studio.name}</strong>
          </div>
          <div>
            <span>Mode</span>
            <strong>Training</strong>
          </div>
          <div className="simulation-state-readout">
            <span>Simulation</span>
            <strong
              className={isElectrical ? undefined : 'simulation-state-readout__readonly'}
              aria-label={
                isElectrical ? 'Electrical kernel simulation status' : 'Read-only mechanical mock'
              }
              aria-describedby="simulation-status-guidance"
            >
              {isElectrical
                ? electricalState.clock.status === 'running'
                  ? 'Running'
                  : 'Paused'
                : 'Paused · read-only'}
            </strong>
            <p id="simulation-status-guidance" className="visually-hidden">
              {isElectrical
                ? electricalState.clock.status === 'running'
                  ? `Advancing shared simulation time in exact ${electricalState.clock.speed}s ticks.`
                  : `Timers are paused. Run advances time; Step advances exactly ${electricalState.clock.speed}s.`
                : 'Mechanical state is a read-only Phase 1 mock.'}
            </p>
          </div>
          <div>
            <span>Time</span>
            <strong data-testid="simulation-time">
              {simulationTime(electricalState.clock.currentTimeMs)}
            </strong>
          </div>
          <div className="alarm-summary-readout">
            <span>Alarms</span>
            <strong>{presentElectricalAlarms(electricalState).length} Active</strong>
          </div>
        </div>
        <div className="hmi-header__display-controls">
          <ThemeSelector
            colorway={colorway}
            appearancePreference={appearancePreference}
            resolvedAppearance={resolvedTheme.appearance}
            onColorwayChange={setColorway}
            onAppearanceChange={setAppearancePreference}
          />
          <DisplayPreferences
            motionPreference={motionPreference}
            motionMode={motionMode}
            onMotionChange={setMotionPreference}
            interactionPreference={interactionPreference}
            interactionMode={interactionMode}
            onInteractionChange={setInteractionPreference}
          />
        </div>
        <div className="run-controls" aria-label="Simulation run controls">
          {runControls.map((control) => (
            <button
              key={control}
              className="run-control"
              type="button"
              disabled={!isElectrical}
              data-primary-target
              onClick={() => {
                if (control === 'Run') submitElectrical({ type: 'clock.start' });
                if (control === 'Pause') submitElectrical({ type: 'clock.pause' });
                if (control === 'Step') {
                  if (electricalState.clock.status === 'running') {
                    submitElectrical({ type: 'clock.pause' });
                  }
                  submitElectrical({
                    type: 'clock.step',
                    durationMs: 1_000 * electricalState.clock.speed,
                  });
                }
                if (control === 'Reset') submitElectrical({ type: 'simulation.reset' });
              }}
            >
              {control}
            </button>
          ))}
          <button
            className="run-control"
            type="button"
            disabled={!isElectrical}
            data-primary-target
            aria-label={`Simulation speed ${electricalState.clock.speed}×`}
            onClick={() =>
              submitElectrical({
                type: 'clock.set-speed',
                speed:
                  electricalState.clock.speed === 1 ? 2 : electricalState.clock.speed === 2 ? 4 : 1,
              })
            }
          >
            {electricalState.clock.speed}×
          </button>
        </div>
      </header>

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
          <p className="studio-navigation__note">
            Electrical: live kernel. Mechanical: read-only mock.
          </p>
        </nav>

        <main id="workspace" className="hmi-workspace" tabIndex={-1}>
          <div
            className={`workspace-grid${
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
            <section className="operations-panel" aria-labelledby="automation-heading">
              <div className="panel-heading">
                <div>
                  <p className="technical-label">Automation</p>
                  <h2 id="automation-heading">Logic panel</h2>
                </div>
                <span className="panel-status">{isElectrical ? 'Live' : 'Read only'}</span>
              </div>
              <dl className="compact-data-list">
                <div>
                  <dt>Controller</dt>
                  <dd>{selectedEquipment.controller}</dd>
                </div>
                <div>
                  <dt>Active step</dt>
                  <dd>{isElectrical ? electricalState.transfer.state : 'Read-only snapshot'}</dd>
                </div>
                <div>
                  <dt>State</dt>
                  <dd>{getEquipmentToneLabel(selectedEquipment)}</dd>
                </div>
              </dl>
            </section>

            <section className="operations-panel" aria-labelledby="alarms-heading">
              <div className="panel-heading">
                <div>
                  <p className="technical-label">Alarm summary</p>
                  <h2 id="alarms-heading">Active alarms</h2>
                </div>
                <span className="alarm-count">{activeAlarms.length}</span>
              </div>
              <ul className="alarm-list" aria-live="polite">
                {activeAlarms.length === 0 ? (
                  <li>
                    <div>
                      <strong>No active electrical alarms</strong>
                      <p>All evaluated electrical alarm conditions are clear.</p>
                    </div>
                  </li>
                ) : (
                  activeAlarms.map((alarm) => (
                    <li key={alarm.title}>
                      <span
                        className={`alarm-severity alarm-severity--${alarm.severity.toLowerCase()}`}
                      >
                        {alarm.severity}
                      </span>
                      <div>
                        <strong>{alarm.title}</strong>
                        <p>{alarm.detail}</p>
                      </div>
                    </li>
                  ))
                )}
              </ul>
              {isElectrical && activeAlarms.length > 0 && (
                <div
                  className="equipment-command-controls"
                  aria-label="Alarm acknowledgement controls"
                >
                  {Object.values(electricalState.alarms)
                    .filter((alarm) => alarm.active && !alarm.acknowledged)
                    .map((alarm) => (
                      <button
                        key={alarm.id}
                        type="button"
                        data-primary-target
                        onClick={() =>
                          submitElectrical({ type: 'alarm.acknowledge', alarmId: alarm.id })
                        }
                      >
                        Acknowledge {alarm.title}
                      </button>
                    ))}
                </div>
              )}
            </section>

            <section className="operations-panel" aria-labelledby="timeline-heading">
              <div className="panel-heading">
                <div>
                  <p className="technical-label">Event log</p>
                  <h2 id="timeline-heading">Event timeline</h2>
                </div>
                <span className="panel-status">{isElectrical ? 'Live' : 'Mocked'}</span>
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
                    <div>
                      <strong>{item.title}</strong>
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
                <span className="panel-status">{isElectrical ? 'Available' : 'Unavailable'}</span>
              </div>
              <p className="failure-panel__description">
                {isElectrical
                  ? 'Activate or clear a deterministic electrical failure. Mechanical failures remain out of scope until Phase 4.'
                  : 'Mechanical failure behavior is deliberately inactive until Phase 4.'}
              </p>
              <div className="failure-controls" aria-label="Failure injection controls">
                {failureControls.map((control) => (
                  <button
                    key={control.failureId}
                    type="button"
                    disabled={!isElectrical}
                    data-primary-target
                    onClick={() =>
                      submitElectrical({
                        type: 'failure.set',
                        failureId: control.failureId,
                        active: !electricalState.failures[control.failureId].active,
                      })
                    }
                  >
                    {electricalState.failures[control.failureId].active
                      ? `Clear ${control.label}`
                      : control.label}
                  </button>
                ))}
              </div>
            </section>
          </section>
        </main>
      </div>
    </div>
  );
}
