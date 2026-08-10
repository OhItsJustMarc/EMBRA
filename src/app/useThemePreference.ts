import { useCallback, useEffect, useState } from 'react';

import {
  defaultAppearancePreference,
  defaultColorway,
  isColorwayId,
  resolveTheme,
  type ColorwayId,
} from '@/app/theme';
import { migrateRetiredThemePreference } from '@/app/themeMigration';
import { PreferencesAdapter } from '@/platform/persistence/preferencesAdapter';

const appearancePreferenceKey = 'phase-3.appearance-preference';
const colorwayPreferenceKey = 'phase-3.colorway-preference';
const retiredThemePreferenceKey = 'phase-1.theme-preference';

function applyTheme(colorway: ColorwayId): void {
  if (typeof document === 'undefined') {
    return;
  }

  const theme = resolveTheme(colorway);
  const root = document.documentElement;
  root.dataset.themeFamily = theme.colorway.id;
  root.dataset.appearancePreference = defaultAppearancePreference;
  root.dataset.resolvedAppearance = theme.appearance;
}

export interface ThemePreferenceState {
  readonly colorway: ColorwayId;
  readonly setColorway: (colorway: ColorwayId) => void;
}

export function useThemePreference(): ThemePreferenceState {
  const [colorway, setStoredColorway] = useState<ColorwayId>(defaultColorway);
  const [preferencesLoaded, setPreferencesLoaded] = useState(false);

  useEffect(() => {
    let mounted = true;
    const preferences = new PreferencesAdapter();

    void Promise.all([
      preferences.get<string>(colorwayPreferenceKey),
      preferences.get<string>(appearancePreferenceKey),
      preferences.get<string>(retiredThemePreferenceKey),
    ])
      .then(([storedColorway, , retiredPreference]) => {
        if (!mounted) {
          return;
        }

        if (isColorwayId(storedColorway)) {
          if (isColorwayId(storedColorway)) setStoredColorway(storedColorway);
          return;
        }

        const migratedPreferences = migrateRetiredThemePreference(retiredPreference);
        if (migratedPreferences === undefined) {
          return;
        }

        setStoredColorway(migratedPreferences.colorway);
        return Promise.all([
          preferences.set(colorwayPreferenceKey, migratedPreferences.colorway),
          preferences.set(appearancePreferenceKey, defaultAppearancePreference),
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
    applyTheme(colorway);
  }, [colorway]);

  useEffect(() => {
    if (!preferencesLoaded) {
      return;
    }

    const preferences = new PreferencesAdapter();
    void Promise.all([
      preferences.set(colorwayPreferenceKey, colorway),
      preferences.set(appearancePreferenceKey, defaultAppearancePreference),
    ]).catch(() => undefined);
  }, [colorway, preferencesLoaded]);

  const setColorway = useCallback((nextColorway: ColorwayId) => {
    setStoredColorway(nextColorway);
  }, []);

  return {
    colorway,
    setColorway,
  };
}
