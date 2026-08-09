import type { ResolvedAppearance } from '@/app/theme';

export type EmmaBrandVariant = 'badge' | 'header' | 'horizontal' | 'icon' | 'wordmark';

interface EmmaBrandProps {
  readonly appearance: ResolvedAppearance;
  readonly variant?: EmmaBrandVariant;
  readonly decorative?: boolean;
  readonly className?: string;
}

const assetDimensions = {
  badge: { width: 315, height: 330 },
  horizontal: { width: 830, height: 405 },
  icon: { width: 300, height: 360 },
  wordmark: { width: 510, height: 112 },
} as const;

function assetPath(
  variant: Exclude<EmmaBrandVariant, 'header'>,
  appearance: ResolvedAppearance,
): string {
  return `/assets/brand/emma-${variant}-${appearance}.png`;
}

function classNames(...values: readonly (string | undefined)[]): string {
  return values.filter((value): value is string => value !== undefined).join(' ');
}

/**
 * Presentation-only EMMA branding. The resolved appearance selects the asset;
 * the selected colorway never affects this component.
 */
export function EmmaBrand({
  appearance,
  variant = 'header',
  decorative = false,
  className,
}: EmmaBrandProps): React.JSX.Element {
  const alt = decorative ? '' : 'EMMA — Electrical & Mechanical Mastery Application';
  const sharedClassName = classNames('emma-brand', `emma-brand--${variant}`, className);

  if (variant === 'header') {
    const dimensions = assetDimensions.wordmark;

    return (
      <picture
        className={sharedClassName}
        data-testid="emma-brand"
        data-brand-appearance={appearance}
      >
        <source media="(max-width: 1740px)" srcSet={assetPath('icon', appearance)} />
        <img
          src={assetPath('wordmark', appearance)}
          width={dimensions.width}
          height={dimensions.height}
          alt={alt}
          decoding="async"
        />
      </picture>
    );
  }

  const dimensions = assetDimensions[variant];

  return (
    <img
      className={sharedClassName}
      data-testid={`emma-brand-${variant}`}
      data-brand-appearance={appearance}
      src={assetPath(variant, appearance)}
      width={dimensions.width}
      height={dimensions.height}
      alt={alt}
      decoding="async"
    />
  );
}
