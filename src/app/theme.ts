export const colorwayIds = [
  'verdant-alloy',
  'command-gold',
  'emerald-signal',
  'polar-crystal',
  'tungsten-gold',
  'azure-lab',
  'arc-violet',
  'crimson-steel',
  'neon-pulse',
  'indigo-command',
] as const;

export type ColorwayId = (typeof colorwayIds)[number];
export type AppearancePreference = 'light' | 'dark' | 'system';
export type ResolvedAppearance = Exclude<AppearancePreference, 'system'>;

export interface ColorwayDefinition {
  readonly id: ColorwayId;
  readonly label: string;
}

export interface ResolvedTheme {
  readonly colorway: ColorwayDefinition;
  readonly appearance: ResolvedAppearance;
}

export const colorwayDefinitions: readonly ColorwayDefinition[] = [
  { id: 'verdant-alloy', label: 'Verdant Alloy' },
  { id: 'command-gold', label: 'Command Gold' },
  { id: 'emerald-signal', label: 'Emerald Signal' },
  { id: 'polar-crystal', label: 'Polar Crystal' },
  { id: 'tungsten-gold', label: 'Tungsten Gold' },
  { id: 'azure-lab', label: 'Azure Lab' },
  { id: 'arc-violet', label: 'Arc Violet' },
  { id: 'crimson-steel', label: 'Crimson Steel' },
  { id: 'neon-pulse', label: 'Neon Pulse' },
  { id: 'indigo-command', label: 'Indigo Command' },
] as const;

const colorwaysById = new Map(colorwayDefinitions.map((colorway) => [colorway.id, colorway]));

export const defaultColorway: ColorwayId = 'command-gold';
export const defaultAppearancePreference: AppearancePreference = 'dark';

export function isColorwayId(value: string | undefined): value is ColorwayId {
  return value !== undefined && colorwaysById.has(value as ColorwayId);
}

export function isAppearancePreference(value: string | undefined): value is AppearancePreference {
  return value === 'light' || value === 'dark' || value === 'system';
}

export function getColorwayDefinition(colorwayId: ColorwayId): ColorwayDefinition {
  const colorway = colorwaysById.get(colorwayId);

  if (colorway === undefined) {
    throw new Error(`Colorway ${colorwayId} is not defined.`);
  }

  return colorway;
}

export function resolveTheme(
  colorwayId: ColorwayId,
  appearancePreference: AppearancePreference,
  systemPrefersLight: boolean,
): ResolvedTheme {
  return {
    colorway: getColorwayDefinition(colorwayId),
    appearance:
      appearancePreference === 'system'
        ? systemPrefersLight
          ? 'light'
          : 'dark'
        : appearancePreference,
  };
}

export function formatAppearanceStatus(
  appearancePreference: AppearancePreference,
  resolvedAppearance: ResolvedAppearance,
): string {
  return appearancePreference === 'system' ? `System ${resolvedAppearance}` : resolvedAppearance;
}
