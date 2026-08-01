export type ThemeId =
  | 'matrix-dark'
  | 'equinix-dark'
  | 'cobalt-dark'
  | 'reactor-dark'
  | 'graphite-dark'
  | 'matrix-light'
  | 'equinix-light'
  | 'blueprint-light'
  | 'cleanroom-light'
  | 'paper-light';

export type ThemePreference = ThemeId | 'system';
export type ThemeMode = 'dark' | 'light';

export interface ThemeDefinition {
  readonly id: ThemeId;
  readonly label: string;
  readonly mode: ThemeMode;
}

export interface ThemeGroup {
  readonly label: string;
  readonly mode: ThemeMode;
  readonly themes: readonly ThemeDefinition[];
}

export const themeGroups: readonly ThemeGroup[] = [
  {
    label: 'Dark',
    mode: 'dark',
    themes: [
      { id: 'matrix-dark', label: 'Matrix Green', mode: 'dark' },
      { id: 'equinix-dark', label: 'Equinix Inspired', mode: 'dark' },
      { id: 'cobalt-dark', label: 'Cobalt Control', mode: 'dark' },
      { id: 'reactor-dark', label: 'Reactor Teal', mode: 'dark' },
      { id: 'graphite-dark', label: 'Graphite Mono', mode: 'dark' },
    ],
  },
  {
    label: 'Light',
    mode: 'light',
    themes: [
      { id: 'matrix-light', label: 'Matrix Green', mode: 'light' },
      { id: 'equinix-light', label: 'Equinix Inspired', mode: 'light' },
      { id: 'blueprint-light', label: 'Blueprint', mode: 'light' },
      { id: 'cleanroom-light', label: 'Cleanroom', mode: 'light' },
      { id: 'paper-light', label: 'Technical Paper', mode: 'light' },
    ],
  },
] as const;

export const themeDefinitions = themeGroups.flatMap((group) => group.themes);

const themesById = new Map(themeDefinitions.map((theme) => [theme.id, theme]));

export const defaultThemePreference: ThemePreference = 'system';

export function isThemePreference(value: string | undefined): value is ThemePreference {
  return value === 'system' || (value !== undefined && themesById.has(value as ThemeId));
}

export function getThemeDefinition(themeId: ThemeId): ThemeDefinition {
  const theme = themesById.get(themeId);

  if (theme === undefined) {
    throw new Error(`Theme ${themeId} is not defined.`);
  }

  return theme;
}

export function resolveTheme(
  preference: ThemePreference,
  systemPrefersLight: boolean,
): ThemeDefinition {
  if (preference === 'system') {
    return getThemeDefinition(systemPrefersLight ? 'matrix-light' : 'matrix-dark');
  }

  return getThemeDefinition(preference);
}
