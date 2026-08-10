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
/** The HMI is intentionally dark-only while the approved colorways remain selectable. */
export type AppearancePreference = 'dark';
export type ResolvedAppearance = AppearancePreference;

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
  return value === 'dark';
}

export function getColorwayDefinition(colorwayId: ColorwayId): ColorwayDefinition {
  const colorway = colorwaysById.get(colorwayId);

  if (colorway === undefined) {
    throw new Error(`Colorway ${colorwayId} is not defined.`);
  }

  return colorway;
}

export function resolveTheme(colorwayId: ColorwayId): ResolvedTheme {
  return {
    colorway: getColorwayDefinition(colorwayId),
    appearance: defaultAppearancePreference,
  };
}
