import { useCallback, useEffect, useState } from 'react';

import {
  defaultThemePreference,
  isThemePreference,
  resolveTheme,
  type ThemePreference,
} from '@/app/theme';
import { PreferencesAdapter } from '@/platform/persistence/preferencesAdapter';

const themePreferenceKey = 'phase-1.theme-preference';

function getSystemPrefersLight(): boolean {
  return (
    typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: light)').matches
  );
}

function applyTheme(preference: ThemePreference, systemPrefersLight: boolean): void {
  if (typeof document === 'undefined') {
    return;
  }

  const theme = resolveTheme(preference, systemPrefersLight);
  const root = document.documentElement;
  root.dataset.theme = theme.id;
  root.dataset.themeMode = theme.mode;
  root.dataset.themePreference = preference;
}

export interface ThemePreferenceState {
  readonly themePreference: ThemePreference;
  readonly setThemePreference: (preference: ThemePreference) => void;
}

export function useThemePreference(): ThemePreferenceState {
  const [themePreference, setStoredThemePreference] =
    useState<ThemePreference>(defaultThemePreference);
  const [systemPrefersLight, setSystemPrefersLight] = useState(getSystemPrefersLight);
  const [preferencesLoaded, setPreferencesLoaded] = useState(false);

  useEffect(() => {
    const mediaQuery = window.matchMedia('(prefers-color-scheme: light)');
    const handleChange = (): void => setSystemPrefersLight(mediaQuery.matches);

    handleChange();
    mediaQuery.addEventListener('change', handleChange);

    return () => mediaQuery.removeEventListener('change', handleChange);
  }, []);

  useEffect(() => {
    let mounted = true;
    const preferences = new PreferencesAdapter();

    void preferences
      .get<string>(themePreferenceKey)
      .then((storedTheme) => {
        if (mounted && isThemePreference(storedTheme)) {
          setStoredThemePreference(storedTheme);
        }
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
    applyTheme(themePreference, systemPrefersLight);
  }, [systemPrefersLight, themePreference]);

  useEffect(() => {
    if (!preferencesLoaded) {
      return;
    }

    void new PreferencesAdapter().set(themePreferenceKey, themePreference).catch(() => undefined);
  }, [preferencesLoaded, themePreference]);

  const setThemePreference = useCallback((preference: ThemePreference) => {
    setStoredThemePreference(preference);
  }, []);

  return { themePreference, setThemePreference };
}
