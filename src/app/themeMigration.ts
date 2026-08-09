import {
  defaultAppearancePreference,
  defaultColorway,
  type AppearancePreference,
  type ColorwayId,
} from '@/app/theme';

export interface ThemePreferences {
  readonly colorway: ColorwayId;
  readonly appearance: AppearancePreference;
}

/**
 * The first SCADA catalog stored one combined preset under this key. Keep its
 * retired values isolated here so no obsolete preset is rendered or selectable.
 */
const retiredPresetPreferences: Readonly<Record<string, ThemePreferences>> = {
  'matrix-dark': { colorway: 'command-gold', appearance: 'dark' },
  'equinix-dark': { colorway: 'command-gold', appearance: 'dark' },
  'cobalt-dark': { colorway: 'command-gold', appearance: 'dark' },
  'reactor-dark': { colorway: 'command-gold', appearance: 'dark' },
  'graphite-dark': { colorway: 'command-gold', appearance: 'dark' },
  'matrix-light': { colorway: 'command-gold', appearance: 'light' },
  'equinix-light': { colorway: 'command-gold', appearance: 'light' },
  'blueprint-light': { colorway: 'command-gold', appearance: 'light' },
  'cleanroom-light': { colorway: 'command-gold', appearance: 'light' },
  'paper-light': { colorway: 'command-gold', appearance: 'light' },
  system: { colorway: 'command-gold', appearance: 'system' },
};

export function migrateRetiredThemePreference(
  value: string | undefined,
): ThemePreferences | undefined {
  return value === undefined ? undefined : retiredPresetPreferences[value];
}

export function defaultThemePreferences(): ThemePreferences {
  return {
    colorway: defaultColorway,
    appearance: defaultAppearancePreference,
  };
}
