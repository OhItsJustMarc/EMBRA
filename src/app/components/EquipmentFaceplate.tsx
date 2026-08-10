import { useEffect, useRef, useState, type KeyboardEvent } from 'react';

import {
  getEquipmentTag,
  getEquipmentToneLabel,
  getFaceplateStateDivergences,
  type FaceplateStateField,
} from '@/app/hmiPresentation';
import type { MockEquipment, MockStudio } from '@/app/mockStudio';

type FaceplateTab = 'overview' | 'commands' | 'interlocks' | 'alarms';

const selectableTabs: readonly FaceplateTab[] = ['overview', 'commands', 'interlocks', 'alarms'];

const tabLabels: Readonly<Record<FaceplateTab, string>> = {
  overview: 'Overview',
  commands: 'Commands',
  interlocks: 'Interlocks',
  alarms: 'Alarms',
};

interface EquipmentFaceplateProps {
  readonly equipment: MockEquipment;
  readonly relatedAlarmTitle: string;
  readonly recentEventTitle: string;
  readonly studio: MockStudio;
  readonly collapsed: boolean;
  readonly onToggleCollapsed: () => void;
  readonly commands?: React.ReactNode;
  readonly commandStatus?: string | null;
}

export function EquipmentFaceplate({
  equipment,
  relatedAlarmTitle,
  recentEventTitle,
  studio,
  collapsed,
  onToggleCollapsed,
  commands,
  commandStatus,
}: EquipmentFaceplateProps): React.JSX.Element {
  const toneLabel = getEquipmentToneLabel(equipment);
  const primaryState = equipment.status.toLocaleUpperCase();
  const stateDivergences = getFaceplateStateDivergences(equipment);
  const divergentFields = new Set<FaceplateStateField>(
    stateDivergences.flatMap((divergence) => divergence.fields),
  );
  const stateMatrix = [
    {
      field: 'commanded' as const,
      label: 'Commanded',
      value: equipment.commandedState ?? 'Not applicable',
    },
    {
      field: 'physical' as const,
      label: 'Physical',
      value: equipment.physicalState ?? equipment.status,
    },
    {
      field: 'indicated' as const,
      label: 'Indicated',
      value: equipment.indicatedState ?? equipment.status,
    },
    {
      field: 'controller-observed' as const,
      label: 'Controller observed',
      value: equipment.controllerObservedState ?? 'Mock display',
    },
  ];
  const [activeTab, setActiveTab] = useState<FaceplateTab>('overview');
  const toggleReference = useRef<HTMLButtonElement>(null);
  const tabReferences = useRef<Partial<Record<FaceplateTab, HTMLButtonElement | null>>>({});

  useEffect(() => {
    if (collapsed) toggleReference.current?.focus();
  }, [collapsed]);

  function selectTab(tab: FaceplateTab): void {
    setActiveTab(tab);
  }

  function handleTabKeyDown(event: KeyboardEvent<HTMLButtonElement>, tab: FaceplateTab): void {
    const currentIndex = selectableTabs.indexOf(tab);
    let nextIndex: number | null = null;

    if (event.key === 'ArrowRight') {
      nextIndex = (currentIndex + 1) % selectableTabs.length;
    } else if (event.key === 'ArrowLeft') {
      nextIndex = (currentIndex - 1 + selectableTabs.length) % selectableTabs.length;
    } else if (event.key === 'Home') {
      nextIndex = 0;
    } else if (event.key === 'End') {
      nextIndex = selectableTabs.length - 1;
    }

    if (nextIndex === null) {
      return;
    }

    event.preventDefault();
    const nextTab = selectableTabs[nextIndex];
    if (nextTab === undefined) {
      return;
    }
    selectTab(nextTab);
    tabReferences.current[nextTab]?.focus();
  }

  return (
    <aside
      className={`equipment-faceplate${collapsed ? ' is-collapsed' : ''}`}
      aria-label={collapsed ? 'Equipment inspector, collapsed' : undefined}
      aria-labelledby={collapsed ? undefined : 'inspector-heading'}
      data-collapsed={collapsed}
      data-state={collapsed ? 'collapsed' : 'expanded'}
      data-testid="inspector-panel"
    >
      {collapsed ? (
        <div className="faceplate-rail">
          <button
            ref={toggleReference}
            className="faceplate-toggle"
            type="button"
            aria-expanded="false"
            aria-label="Expand equipment inspector"
            title="Expand equipment inspector"
            data-primary-target
            onClick={onToggleCollapsed}
          >
            <span aria-hidden="true">&#8249;</span>
          </button>
        </div>
      ) : (
        <>
          <div className="faceplate-header">
            <div className="faceplate-identity faceplate-identity--header">
              <span className="equipment-tag" data-testid="inspector-equipment-tag">
                {getEquipmentTag(equipment)}
              </span>
              <h2 data-testid="inspector-equipment-name" id="inspector-heading" aria-live="polite">
                {equipment.name}
              </h2>
              <p data-testid="inspector-equipment-type">{equipment.kind}</p>
            </div>
            <span
              className={`faceplate-primary-state faceplate-primary-state--${equipment.tone}`}
              data-testid="inspector-primary-state"
            >
              <span aria-hidden="true" />
              {primaryState}
            </span>
            <button
              ref={toggleReference}
              className="faceplate-toggle"
              type="button"
              aria-expanded="true"
              aria-label="Collapse equipment inspector"
              title="Collapse equipment inspector"
              data-primary-target
              onClick={onToggleCollapsed}
            >
              <span aria-hidden="true">{collapsed ? '‹' : '›'}</span>
            </button>
          </div>

          <div className="faceplate-operating-state" data-testid="faceplate-operating-state">
            <span className="technical-label">Operating state</span>
            <strong className={`state-readout state-readout--${equipment.tone}`}>
              {toneLabel} · {primaryState}
            </strong>
          </div>

          <div className="faceplate-summary">
            <div
              className="faceplate-tabs"
              role="tablist"
              aria-label="Equipment views"
              data-testid="faceplate-tabs"
            >
              {selectableTabs.map((tab) => (
                <button
                  key={tab}
                  ref={(element) => {
                    tabReferences.current[tab] = element;
                  }}
                  type="button"
                  role="tab"
                  id={`faceplate-tab-${tab}`}
                  aria-selected={activeTab === tab}
                  aria-controls={`faceplate-${tab}`}
                  tabIndex={activeTab === tab ? 0 : -1}
                  onClick={() => selectTab(tab)}
                  onKeyDown={(event) => handleTabKeyDown(event, tab)}
                >
                  {tabLabels[tab]}
                </button>
              ))}
              <button
                type="button"
                role="tab"
                aria-selected="false"
                aria-label="Trends, available in Phase 6"
                disabled
                title="Phase 6 trend history"
              >
                Trends
              </button>
            </div>
          </div>

          <div
            className="faceplate-content"
            data-active-tab={activeTab}
            data-testid="faceplate-content"
          >
            <div
              id="faceplate-overview"
              className="faceplate-tab-panel faceplate-tab-panel--overview"
              role="tabpanel"
              aria-labelledby="faceplate-tab-overview"
              hidden={activeTab !== 'overview'}
              data-testid="faceplate-overview"
            >
              <section className="faceplate-section" aria-labelledby="faceplate-status-heading">
                <h3 id="faceplate-status-heading">Status</h3>
                <dl
                  className="faceplate-state-matrix"
                  data-testid="faceplate-state-matrix"
                  aria-describedby={
                    stateDivergences.length === 0 ? undefined : 'faceplate-divergence-summary'
                  }
                >
                  {stateMatrix.map((state) => {
                    const diverges = divergentFields.has(state.field);

                    return (
                      <div
                        key={state.field}
                        className={`faceplate-state-matrix__cell${diverges ? ' is-divergent' : ''}`}
                        data-divergent={diverges}
                        data-testid={`faceplate-state-${state.field}`}
                      >
                        <dt>{state.label}</dt>
                        <dd
                          className={`faceplate-state-value faceplate-state-value--${equipment.tone}`}
                        >
                          {state.value}
                        </dd>
                      </div>
                    );
                  })}
                </dl>
                {stateDivergences.length === 0 ? null : (
                  <div
                    id="faceplate-divergence-summary"
                    className="faceplate-divergence-summary"
                    data-testid="faceplate-divergence-summary"
                    role="status"
                  >
                    <span className="technical-label">Divergence</span>
                    <ul>
                      {stateDivergences.map((divergence) => (
                        <li key={divergence.id}>{divergence.label}</li>
                      ))}
                    </ul>
                  </div>
                )}
                <dl
                  className="faceplate-status-details key-value-list key-value-list--prose"
                  data-testid="faceplate-status-details"
                >
                  <div>
                    <dt>Control mode</dt>
                    <dd>{equipment.mode}</dd>
                  </div>
                  <div>
                    <dt>Location / type</dt>
                    <dd>
                      {studio.name.replace(' Studio', '')} · {equipment.kind}
                    </dd>
                  </div>
                  <div>
                    <dt>Data quality</dt>
                    <dd>
                      {equipment.commandedState === undefined
                        ? 'Mocked session snapshot'
                        : 'Live kernel snapshot'}
                    </dd>
                  </div>
                </dl>
              </section>

              <section
                className="faceplate-section"
                aria-labelledby="faceplate-measurements-heading"
              >
                <h3 id="faceplate-measurements-heading">Measurements</h3>
                <dl className="faceplate-measurements key-value-list key-value-list--numeric">
                  {equipment.readings.map((reading) => (
                    <div key={reading.label}>
                      <dt>{reading.label}</dt>
                      <dd>{reading.value}</dd>
                    </div>
                  ))}
                </dl>
              </section>
            </div>

            <section
              id="faceplate-interlocks"
              className="faceplate-tab-panel faceplate-section"
              role="tabpanel"
              aria-labelledby="faceplate-tab-interlocks"
              hidden={activeTab !== 'interlocks'}
            >
              <h3>Controller context</h3>
              <dl className="faceplate-context-list key-value-list key-value-list--prose">
                <div>
                  <dt>Controller</dt>
                  <dd>{equipment.controller}</dd>
                </div>
                <div>
                  <dt>Permissives</dt>
                  <dd>{equipment.permissives ?? 'Mock display only'}</dd>
                </div>
                <div>
                  <dt>Interlocks</dt>
                  <dd>{equipment.interlocks ?? 'Not evaluated'}</dd>
                </div>
                <div>
                  <dt>Active timer</dt>
                  <dd>{equipment.activeTimer ?? 'Not evaluated'}</dd>
                </div>
              </dl>
            </section>

            <section
              id="faceplate-alarms"
              className="faceplate-tab-panel faceplate-section"
              role="tabpanel"
              aria-labelledby="faceplate-tab-alarms"
              hidden={activeTab !== 'alarms'}
            >
              <h3>Alarm and event context</h3>
              <dl className="faceplate-context-list key-value-list key-value-list--prose">
                <div>
                  <dt>Active alarms</dt>
                  <dd>{relatedAlarmTitle}</dd>
                </div>
                <div>
                  <dt>Last event</dt>
                  <dd>{recentEventTitle}</dd>
                </div>
              </dl>
            </section>

            <section
              id="faceplate-commands"
              className="faceplate-tab-panel faceplate-section"
              role="tabpanel"
              aria-labelledby="faceplate-tab-commands"
              hidden={activeTab !== 'commands'}
            >
              {commands === undefined ? (
                <p className="commands-unavailable">
                  No supported controls are available for this fixed passive component.
                </p>
              ) : (
                <>
                  <h3>Equipment commands</h3>
                  {commands}
                  {commandStatus === null || commandStatus === undefined ? null : (
                    <p className="commands-unavailable" role="status">
                      Command rejected: {commandStatus}
                    </p>
                  )}
                </>
              )}
            </section>
          </div>
        </>
      )}
    </aside>
  );
}
