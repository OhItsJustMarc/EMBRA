/**
 * EMBRA mark — a broken E. Spine and three arms cut from solid rectangles,
 * with the middle arm parted and a live point standing in the break.
 *
 * Two elements, and the distinction is load-bearing:
 *   structure — spine and arms. Carries the colorway. Never carries state.
 *   break     — the small bar in the parted arm. Carries live system state.
 *
 * Colours resolve from CSS custom properties so the mark follows the active
 * colorway with no JS. Pass `state` when the mark is reporting live system
 * status; the structure desaturates and the break takes the status colour.
 *
 * Renders inline SVG — no network request, no extra asset in the service
 * worker, and it stays crisp at every size.
 */

export type EmbraMarkCut = 'auto' | 'primary' | 'small';

export type EmbraMarkState =
  | 'brand'
  | 'energized'
  | 'de-energized'
  | 'warning'
  | 'alarm'
  | 'lockout';

interface EmbraMarkProps {
  /** Rendered size in px. Drives the automatic cut switch. Default 32. */
  readonly size?: number;
  /**
   * 'auto' (default) picks the primary cut at >= 32px and the small cut below.
   * The small cut is a redraw, not a scale — the primary's 3.5-unit gaps fall
   * under a pixel at favicon sizes and the middle arm fuses solid.
   */
  readonly cut?: EmbraMarkCut;
  /** Live system state. Omit or pass 'brand' for the plain brand mark. */
  readonly state?: EmbraMarkState;
  readonly className?: string;
  /** Accessible name. Pass null for a purely decorative mark. */
  readonly title?: string | null;
}

const SMALL_CUT_BELOW_PX = 32;

/** Structure and break colours per live state. Brand reads from the colorway. */
const STATE_COLORS: Readonly<Record<EmbraMarkState, readonly [string, string]>> = {
  brand: ['var(--brand-structure, #FFC233)', 'var(--brand-terminal, #3D6DFF)'],
  energized: ['#6E8296', 'var(--state-energized, #3FE08F)'],
  'de-energized': ['#4A5867', 'var(--state-de-energized, #6E8296)'],
  warning: ['#7E6E4A', 'var(--state-warning, #FFB020)'],
  alarm: ['#8A5560', 'var(--state-alarm, #FF5C5C)'],
  lockout: ['#6E7D8D', 'var(--state-lockout, #C77DFF)'],
};

export function EmbraMark({
  size = 32,
  cut = 'auto',
  state = 'brand',
  className,
  title = 'EMBRA',
}: EmbraMarkProps): React.JSX.Element {
  const useSmallCut =
    cut === 'small' || (cut === 'auto' && size < SMALL_CUT_BELOW_PX);
  const [structure, live] = STATE_COLORS[state];

  return (
    <svg
      viewBox="0 0 100 100"
      width={size}
      height={size}
      className={className}
      role={title === null ? 'presentation' : 'img'}
      aria-hidden={title === null ? true : undefined}
      aria-label={title ?? undefined}
      focusable="false"
    >
      {title !== null ? <title>{title}</title> : null}

      {useSmallCut ? (
        <>
          <rect x="12" y="12" width="21" height="76" fill={structure} />
          <rect x="12" y="12" width="76" height="21" fill={structure} />
          <rect x="12" y="67" width="76" height="21" fill={structure} />
          <rect x="12" y="39.5" width="30" height="21" fill={structure} />
          <rect x="52" y="35" width="15" height="30" fill={live} />
        </>
      ) : (
        <>
          <rect x="13" y="15" width="17" height="70" fill={structure} />
          <rect x="13" y="15" width="74" height="17" fill={structure} />
          <rect x="13" y="68" width="74" height="17" fill={structure} />
          <rect x="13" y="41.5" width="30" height="17" fill={structure} />
          <rect x="57" y="41.5" width="20" height="17" fill={structure} />
          {/* The break. 24u tall against a 17u arm — it overhangs deliberately,
              so it reads as something standing in the gap rather than a missing
              piece of the arm. Do not trim it flush. */}
          <rect x="46.5" y="38" width="7" height="24" fill={live} />
        </>
      )}
    </svg>
  );
}

/** Mark plus wordmark, for headers and splash surfaces. */
interface EmbraLockupProps {
  readonly size?: number;
  readonly state?: EmbraMarkState;
  readonly className?: string;
  /** Show "Trained under load." beneath the wordmark. Splash only. */
  readonly showSlogan?: boolean;
}

export function EmbraLockup({
  size = 32,
  state = 'brand',
  className,
  showSlogan = false,
}: EmbraLockupProps): React.JSX.Element {
  return (
    <span
      className={className}
      style={{ display: 'inline-flex', alignItems: 'center', gap: size * 0.3 }}
    >
      <EmbraMark size={size} state={state} title={null} />
      <span>
        <span
          style={{
            display: 'block',
            fontSize: size * 0.42,
            fontWeight: 700,
            letterSpacing: '0.16em',
            lineHeight: 1,
            color: 'var(--text-primary, #EEF4FA)',
          }}
        >
          EMBRA
        </span>
        {showSlogan ? (
          <span
            style={{
              display: 'block',
              fontSize: size * 0.19,
              fontWeight: 500,
              letterSpacing: '-0.02em',
              marginTop: size * 0.12,
              color: 'var(--brand-structure, #FFC233)',
            }}
          >
            Trained under load.
          </span>
        ) : null}
      </span>
    </span>
  );
}
