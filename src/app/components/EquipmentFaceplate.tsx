import { getEquipmentTag, getEquipmentToneLabel } from '@/app/hmiPresentation';
import type { MockEquipment, MockStudio } from '@/app/mockStudio';

interface EquipmentFaceplateProps {
  readonly equipment: MockEquipment;
  readonly relatedAlarmTitle: string;
  readonly recentEventTitle: string;
  readonly studio: MockStudio;
  readonly collapsed: boolean;
  readonly onToggleCollapsed: () => void;
}

export function EquipmentFaceplate({
  equipment,
  relatedAlarmTitle,
  recentEventTitle,
  studio,
  collapsed,
  onToggleCollapsed,
}: EquipmentFaceplateProps): React.JSX.Element {
  const toneLabel = getEquipmentToneLabel(equipment);

  return (
    <aside
      className={`equipment-faceplate${collapsed ? ' is-collapsed' : ''}`}
      aria-labelledby="inspector-heading"
      data-collapsed={collapsed}
      data-testid="inspector-panel"
    >
      <div className="faceplate-header">
        <div>
          <p className="technical-label">Equipment faceplate</p>
          <h2 id="inspector-heading">Inspection detail</h2>
        </div>
        <button
          className="faceplate-toggle"
          type="button"
          aria-expanded={!collapsed}
          aria-label={collapsed ? 'Expand equipment inspector' : 'Collapse equipment inspector'}
          data-primary-target
          onClick={onToggleCollapsed}
        >
          <span aria-hidden="true">{collapsed ? '‹' : '›'}</span>
        </button>
      </div>

      {collapsed ? (
        <div className="faceplate-collapsed-summary">
          <span>{getEquipmentTag(equipment)}</span>
          <strong>{toneLabel}</strong>
        </div>
      ) : (
        <div className="faceplate-content">
          <div className="faceplate-identity">
            <span className="equipment-tag">{getEquipmentTag(equipment)}</span>
            <p>{equipment.kind}</p>
            <h3 data-testid="inspector-equipment-name" aria-live="polite" title={equipment.name}>
              {equipment.name}
            </h3>
            <span className={`state-readout state-readout--${equipment.tone}`}>
              {toneLabel} · {equipment.status}
            </span>
          </div>

          <div className="faceplate-tabs" role="tablist" aria-label="Future equipment views">
            <span role="tab" aria-selected="true">
              Overview
            </span>
            <span role="tab" aria-selected="false">
              Commands
            </span>
            <span role="tab" aria-selected="false">
              Interlocks
            </span>
            <span role="tab" aria-selected="false">
              Alarms
            </span>
            <span role="tab" aria-selected="false">
              Trends
            </span>
          </div>

          <section className="faceplate-section" aria-labelledby="faceplate-status-heading">
            <h3 id="faceplate-status-heading">Status</h3>
            <dl className="faceplate-data-grid">
              <div>
                <dt>Commanded</dt>
                <dd>Read-only mock</dd>
              </div>
              <div>
                <dt>Indicated</dt>
                <dd>{equipment.status}</dd>
              </div>
              <div>
                <dt>Availability</dt>
                <dd>{toneLabel}</dd>
              </div>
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
                <dd>Mocked · session snapshot</dd>
              </div>
            </dl>
          </section>

          <section className="faceplate-section" aria-labelledby="faceplate-measurements-heading">
            <h3 id="faceplate-measurements-heading">Measurements</h3>
            <dl className="faceplate-measurements">
              {equipment.readings.map((reading) => (
                <div key={reading.label}>
                  <dt>{reading.label}</dt>
                  <dd>{reading.value}</dd>
                </div>
              ))}
            </dl>
          </section>

          <section
            className="faceplate-section faceplate-section--logic"
            aria-labelledby="faceplate-logic-heading"
          >
            <h3 id="faceplate-logic-heading">Read-only controller context</h3>
            <dl className="faceplate-context-list">
              <div>
                <dt>Controller</dt>
                <dd>{equipment.controller}</dd>
              </div>
              <div>
                <dt>Permissives</dt>
                <dd>Mock display only</dd>
              </div>
              <div>
                <dt>Interlocks</dt>
                <dd>Not evaluated</dd>
              </div>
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

          <p className="commands-unavailable">
            Commands unavailable: this Phase 1 faceplate displays read-only mocked state.
          </p>
        </div>
      )}
    </aside>
  );
}
