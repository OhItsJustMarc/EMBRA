import { defaultColorway, type ColorwayId } from '@/app/theme';

export interface ThemePreferences {
  readonly colorway: ColorwayId;
}

/**
 * The first SCADA catalog stored one combined preset under this key. Keep its
 * retired values isolated here so no obsolete preset is rendered or selectable.
 */
const retiredPresetPreferences: Readonly<Record<string, ThemePreferences>> = {
  'matrix-dark': { colorway: 'command-gold' },
  'equinix-dark': { colorway: 'command-gold' },
  'cobalt-dark': { colorway: 'command-gold' },
  'reactor-dark': { colorway: 'command-gold' },
  'graphite-dark': { colorway: 'command-gold' },
  'matrix-light': { colorway: 'command-gold' },
  'equinix-light': { colorway: 'command-gold' },
  'blueprint-light': { colorway: 'command-gold' },
  'cleanroom-light': { colorway: 'command-gold' },
  'paper-light': { colorway: 'command-gold' },
  system: { colorway: 'command-gold' },
};

export function migrateRetiredThemePreference(
  value: string | undefined,
): ThemePreferences | undefined {
  return value === undefined ? undefined : retiredPresetPreferences[value];
}

export function defaultThemePreferences(): ThemePreferences {
  return {
    colorway: defaultColorway,
  };
}
