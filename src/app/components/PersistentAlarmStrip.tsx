import type { MockAlarm } from '@/app/mockStudio';

interface PersistentAlarmStripProps {
  readonly activeAlarm?: MockAlarm;
  readonly activeAlarmCount: number;
  readonly onAcknowledge: (alarmId: string) => void;
}

/**
 * A compact projection of the existing, ordered active-alarm list.
 *
 * It does not evaluate, sort, mutate, or acknowledge alarms itself. The App
 * supplies the current first alarm and routes acknowledgement through the
 * existing typed shared-kernel command path.
 */
export function PersistentAlarmStrip({
  activeAlarm,
  activeAlarmCount,
  onAcknowledge,
}: PersistentAlarmStripProps): React.JSX.Element {
  const severity = activeAlarm?.severity.toLowerCase();

  return (
    <section
      className={`persistent-alarm-strip${activeAlarm === undefined ? ' is-clear' : ''}`}
      data-severity={severity}
      data-testid="persistent-alarm-strip"
      aria-label="Persistent alarm status"
      aria-live="polite"
    >
      {activeAlarm === undefined ? (
        <>
          <span className="persistent-alarm-strip__severity">Clear</span>
          <strong>No active alarms</strong>
          <span className="persistent-alarm-strip__detail">
            All evaluated conditions are clear.
          </span>
        </>
      ) : (
        <>
          <span className="persistent-alarm-strip__severity">{activeAlarm.severity}</span>
          <strong data-testid="persistent-alarm-strip-title">{activeAlarm.title}</strong>
          {activeAlarm.source !== undefined && (
            <span className="persistent-alarm-strip__source">{activeAlarm.source}</span>
          )}
          <span className="persistent-alarm-strip__count">
            {activeAlarmCount} active{activeAlarmCount === 1 ? ' alarm' : ' alarms'}
          </span>
          {!activeAlarm.acknowledged && (
            <button
              className="persistent-alarm-strip__ack"
              type="button"
              data-primary-target
              data-testid="persistent-alarm-strip-ack"
              onClick={() => onAcknowledge(activeAlarm.id)}
            >
              Acknowledge
            </button>
          )}
        </>
      )}
    </section>
  );
}
