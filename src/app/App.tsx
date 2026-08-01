import { useState } from 'react';

import { EquipmentFaceplate } from '@/app/components/EquipmentFaceplate';
import { StudioDiagram } from '@/app/components/StudioDiagram';
import { ThemeSelector } from '@/app/components/ThemeSelector';
import { getEquipmentToneLabel } from '@/app/hmiPresentation';
import {
  getEquipment,
  mockAlarms,
  mockStudios,
  mockTimeline,
  type StudioId,
} from '@/app/mockStudio';
import { useStudioPreferences } from '@/app/useStudioPreferences';
import { useThemePreference } from '@/app/useThemePreference';

const runControls = ['Run', 'Pause', 'Step', 'Reset'] as const;
const failureControls = ['Utility loss', 'Generator start fail', 'Pump start fail'] as const;

export function App(): React.JSX.Element {
  const { activeStudio, selectedEquipmentId, selectEquipment, selectStudio } =
    useStudioPreferences();
  const { themePreference, setThemePreference } = useThemePreference();
  const [inspectorCollapsed, setInspectorCollapsed] = useState(false);
  const studio = mockStudios[activeStudio];
  const selectedEquipment = getEquipment(studio, selectedEquipmentId);
  const relatedAlarmTitle = mockAlarms[0]?.title ?? 'No related mock alarm';
  const recentEventTitle = mockTimeline[0]?.title ?? 'No recent mock event';

  return (
    <div className="hmi-shell">
      <a className="skip-link" href="#workspace">
        Skip to schematic workspace
      </a>

      <header className="hmi-header" aria-label="Facility header">
        <div className="hmi-header__identity">
          <p className="technical-label">Critical Facilities Lab</p>
          <h1>Critical Facilities Lab</h1>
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
            <strong>Paused · read-only</strong>
          </div>
          <div>
            <span>Simulation time</span>
            <strong>Day 1 · 09:41:23</strong>
          </div>
          <div className="alarm-summary-readout">
            <span>Alarm summary</span>
            <strong>0 alarm · {mockAlarms.length} notice</strong>
          </div>
        </div>
        <ThemeSelector value={themePreference} onChange={setThemePreference} />
        <div className="run-controls" aria-label="Simulation run controls">
          {runControls.map((control) => (
            <button
              key={control}
              className="run-control"
              type="button"
              disabled
              data-primary-target
              aria-describedby="future-controls-note"
              title="Simulation controls will be available with the Phase 2 kernel."
            >
              {control}
            </button>
          ))}
        </div>
        <span id="future-controls-note" className="visually-hidden">
          Simulation controls are unavailable until the Phase 2 simulation kernel.
        </span>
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
          <p className="studio-navigation__note">Read-only mocked facility model</p>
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
            />
            <EquipmentFaceplate
              equipment={selectedEquipment}
              relatedAlarmTitle={relatedAlarmTitle}
              recentEventTitle={recentEventTitle}
              studio={studio}
              collapsed={inspectorCollapsed}
              onToggleCollapsed={() => setInspectorCollapsed((collapsed) => !collapsed)}
            />
          </div>

          <section className="workspace-panels" aria-label="Operations panels">
            <section className="operations-panel" aria-labelledby="automation-heading">
              <div className="panel-heading">
                <div>
                  <p className="technical-label">Automation</p>
                  <h2 id="automation-heading">Logic panel</h2>
                </div>
                <span className="panel-status">Read only</span>
              </div>
              <dl className="compact-data-list">
                <div>
                  <dt>Controller</dt>
                  <dd>{selectedEquipment.controller}</dd>
                </div>
                <div>
                  <dt>Active step</dt>
                  <dd>Read-only snapshot</dd>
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
                <span className="alarm-count">{mockAlarms.length}</span>
              </div>
              <ul className="alarm-list">
                {mockAlarms.map((alarm) => (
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
                ))}
              </ul>
            </section>

            <section className="operations-panel" aria-labelledby="timeline-heading">
              <div className="panel-heading">
                <div>
                  <p className="technical-label">Event log</p>
                  <h2 id="timeline-heading">Event timeline</h2>
                </div>
                <span className="panel-status">Mocked</span>
              </div>
              <ol className="timeline-list">
                {mockTimeline.map((event) => (
                  <li key={event.time}>
                    <time>{event.time}</time>
                    <div>
                      <strong>{event.title}</strong>
                      <p>{event.detail}</p>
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
                <span className="panel-status">Unavailable</span>
              </div>
              <p className="failure-panel__description">
                Failure behavior is deliberately inactive until the deterministic runtime is added.
              </p>
              <div className="failure-controls" aria-label="Failure injection controls">
                {failureControls.map((control) => (
                  <button key={control} type="button" disabled data-primary-target>
                    {control}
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
