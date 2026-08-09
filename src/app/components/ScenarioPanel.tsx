import { scenarioMilestoneIds, type ScenarioRuntimeState } from '@/scenario';

interface ScenarioPanelProps {
  readonly scenario: ScenarioRuntimeState;
  readonly currentTimeMs: number;
  readonly onStart: () => void;
  readonly onAbort: () => void;
  readonly onReset: () => void;
  readonly onExport: () => void;
}

function seconds(timeMs: number | undefined, currentTimeMs: number): string {
  if (timeMs === undefined) return 'None';
  return `${Math.max(0, Math.ceil((timeMs - currentTimeMs) / 1_000))} s remaining`;
}

function title(value: string): string {
  return value
    .toLocaleLowerCase()
    .replaceAll('-', ' ')
    .replaceAll('_', ' ')
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export function ScenarioPanel({
  scenario,
  currentTimeMs,
  onStart,
  onAbort,
  onReset,
  onExport,
}: ScenarioPanelProps): React.JSX.Element {
  const canStart = scenario.state === 'IDLE';
  const canAbort = !['IDLE', 'COMPLETE', 'FAILED', 'TIMED_OUT', 'ABORTED'].includes(scenario.state);
  return (
    <section className="operations-panel scenario-panel" aria-labelledby="scenario-heading">
      <div className="panel-heading">
        <div>
          <p className="technical-label">Integrated training scenario</p>
          <h2 id="scenario-heading">Integrated Utility Failure</h2>
        </div>
        <span className="panel-status" data-testid="scenario-state">
          {title(scenario.state)}
        </span>
      </div>
      <p className="scenario-panel__description">
        Coordinates the existing shared electrical transfer and mechanical restart controllers.
      </p>
      <dl className="compact-data-list scenario-panel__readouts">
        <div>
          <dt>Active step</dt>
          <dd data-testid="scenario-active-step">{scenario.activeStep}</dd>
        </div>
        <div>
          <dt>Watchdog</dt>
          <dd>{seconds(scenario.timeoutDueAtMs, currentTimeMs)}</dd>
        </div>
        <div>
          <dt>Critical Load interruption</dt>
          <dd data-testid="scenario-critical-interruption">
            {scenario.criticalLoadInterruptionMs} ms
          </dd>
        </div>
        <div>
          <dt>Blocking reason</dt>
          <dd data-testid="scenario-blocking-reason">{scenario.blockingReason ?? 'None'}</dd>
        </div>
      </dl>
      <ol className="scenario-milestones" aria-label="Integrated scenario milestones">
        {scenarioMilestoneIds.map((id, index) => {
          const milestone = scenario.milestones[id];
          return (
            <li key={id} data-complete={milestone.complete ? 'true' : 'false'}>
              <span aria-hidden="true">{milestone.complete ? '✓' : index + 1}</span>
              <div>
                <strong>{title(id)}</strong>
                <p>{milestone.detail}</p>
              </div>
            </li>
          );
        })}
      </ol>
      <div className="failure-controls" aria-label="Integrated scenario controls">
        <button type="button" data-primary-target onClick={onStart} disabled={!canStart}>
          Start scenario
        </button>
        <button type="button" data-primary-target onClick={onAbort} disabled={!canAbort}>
          Abort scenario
        </button>
        <button type="button" data-primary-target onClick={onReset}>
          Reset scenario
        </button>
        <button type="button" data-primary-target onClick={onExport}>
          Export scenario log
        </button>
      </div>
    </section>
  );
}
