import { useCallback, useEffect, useState } from 'react';

import {
  defaultAppearancePreference,
  defaultColorway,
  isAppearancePreference,
  isColorwayId,
  resolveTheme,
  type AppearancePreference,
  type ColorwayId,
} from '@/app/theme';
import { migrateRetiredThemePreference } from '@/app/themeMigration';
import { getMediaQueryList, mediaQueryMatches } from '@/app/browserCapabilities';
import { PreferencesAdapter } from '@/platform/persistence/preferencesAdapter';

const appearancePreferenceKey = 'phase-3.appearance-preference';
const colorwayPreferenceKey = 'phase-3.colorway-preference';
const retiredThemePreferenceKey = 'phase-1.theme-preference';

function getSystemPrefersLight(): boolean {
  return mediaQueryMatches('(prefers-color-scheme: light)');
}

function applyTheme(
  colorway: ColorwayId,
  appearancePreference: AppearancePreference,
  systemPrefersLight: boolean,
): void {
  if (typeof document === 'undefined') {
    return;
  }

  const theme = resolveTheme(colorway, appearancePreference, systemPrefersLight);
  const root = document.documentElement;
  root.dataset.themeFamily = theme.colorway.id;
  root.dataset.appearancePreference = appearancePreference;
  root.dataset.resolvedAppearance = theme.appearance;
}

export interface ThemePreferenceState {
  readonly colorway: ColorwayId;
  readonly setColorway: (colorway: ColorwayId) => void;
  readonly appearancePreference: AppearancePreference;
  readonly setAppearancePreference: (appearance: AppearancePreference) => void;
}

export function useThemePreference(): ThemePreferenceState {
  const [colorway, setStoredColorway] = useState<ColorwayId>(defaultColorway);
  const [appearancePreference, setStoredAppearancePreference] = useState<AppearancePreference>(
    defaultAppearancePreference,
  );
  const [systemPrefersLight, setSystemPrefersLight] = useState(getSystemPrefersLight);
  const [preferencesLoaded, setPreferencesLoaded] = useState(false);

  useEffect(() => {
    const mediaQuery = getMediaQueryList('(prefers-color-scheme: light)');
    if (mediaQuery === undefined) {
      return undefined;
    }
    const handleChange = (): void => setSystemPrefersLight(mediaQuery.matches);

    handleChange();
    mediaQuery.addEventListener('change', handleChange);

    return () => mediaQuery.removeEventListener('change', handleChange);
  }, []);

  useEffect(() => {
    let mounted = true;
    const preferences = new PreferencesAdapter();

    void Promise.all([
      preferences.get<string>(colorwayPreferenceKey),
      preferences.get<string>(appearancePreferenceKey),
      preferences.get<string>(retiredThemePreferenceKey),
    ])
      .then(([storedColorway, storedAppearance, retiredPreference]) => {
        if (!mounted) {
          return;
        }

        if (isColorwayId(storedColorway) || isAppearancePreference(storedAppearance)) {
          if (isColorwayId(storedColorway)) setStoredColorway(storedColorway);
          if (isAppearancePreference(storedAppearance))
            setStoredAppearancePreference(storedAppearance);
          return;
        }

        const migratedPreferences = migrateRetiredThemePreference(retiredPreference);
        if (migratedPreferences === undefined) {
          return;
        }

        setStoredColorway(migratedPreferences.colorway);
        setStoredAppearancePreference(migratedPreferences.appearance);
        return Promise.all([
          preferences.set(colorwayPreferenceKey, migratedPreferences.colorway),
          preferences.set(appearancePreferenceKey, migratedPreferences.appearance),
          preferences.remove(retiredThemePreferenceKey),
        ]).then(() => undefined);
      })
      .catch(() => {
        // The visual default remains available if IndexedDB is unavailable.
      })
      .finally(() => {
        if (mounted) {
          setPreferencesLoaded(true);
        }
      });

    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    applyTheme(colorway, appearancePreference, systemPrefersLight);
  }, [appearancePreference, colorway, systemPrefersLight]);

  useEffect(() => {
    if (!preferencesLoaded) {
      return;
    }

    const preferences = new PreferencesAdapter();
    void Promise.all([
      preferences.set(colorwayPreferenceKey, colorway),
      preferences.set(appearancePreferenceKey, appearancePreference),
    ]).catch(() => undefined);
  }, [appearancePreference, colorway, preferencesLoaded]);

  const setColorway = useCallback((nextColorway: ColorwayId) => {
    setStoredColorway(nextColorway);
  }, []);

  const setAppearancePreference = useCallback((nextAppearance: AppearancePreference) => {
    setStoredAppearancePreference(nextAppearance);
  }, []);

  return {
    colorway,
    setColorway,
    appearancePreference,
    setAppearancePreference,
  };
}
