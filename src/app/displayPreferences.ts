import { useCallback, useEffect, useMemo, useState } from 'react';

import { getMediaQueryList, mediaQueryMatches } from '@/app/browserCapabilities';
import { PreferencesAdapter } from '@/platform/persistence/preferencesAdapter';

export type MotionPreference = 'full' | 'reduced' | 'off';
export type MotionMode = MotionPreference;
export type InteractionPreference = 'auto' | 'touch' | 'desktop';
export type InteractionMode = 'touch' | 'desktop';

export interface InteractionCapabilities {
  readonly primaryPointer: 'coarse' | 'fine' | 'none';
  readonly hover: boolean;
  readonly anyCoarsePointer: boolean;
  readonly maxTouchPoints: number;
  readonly viewportWidth: number;
  readonly viewportHeight: number;
}

const motionPreferenceKey = 'phase-3.motion-preference';
const interactionPreferenceKey = 'phase-3.interaction-preference';
const motionStorageKey = 'critical-facilities-lab.motion-preference';
const interactionStorageKey = 'critical-facilities-lab.interaction-preference';

export function isMotionPreference(value: string | null | undefined): value is MotionPreference {
  return value === 'full' || value === 'reduced' || value === 'off';
}

export function isInteractionPreference(
  value: string | null | undefined,
): value is InteractionPreference {
  return value === 'auto' || value === 'touch' || value === 'desktop';
}

export function resolveMotionMode(
  preference: MotionPreference,
  systemPrefersReducedMotion: boolean,
): MotionMode {
  if (preference === 'off') return 'off';
  return preference === 'reduced' || systemPrefersReducedMotion ? 'reduced' : 'full';
}

/**
 * Resolves interaction density once from primary input capabilities. A hybrid workstation with
 * touch support remains desktop-first when its primary pointer is fine and it can hover.
 */
export function resolveInteractionMode(
  preference: InteractionPreference,
  capabilities: InteractionCapabilities,
): InteractionMode {
  if (preference === 'touch' || preference === 'desktop') return preference;
  if (capabilities.primaryPointer === 'fine' && capabilities.hover) return 'desktop';
  if (
    capabilities.primaryPointer === 'coarse' &&
    !capabilities.hover &&
    capabilities.maxTouchPoints > 0
  ) {
    return 'touch';
  }
  return 'desktop';
}

export function getInteractionCapabilities(): InteractionCapabilities {
  const primaryPointer = mediaQueryMatches('(pointer: coarse)')
    ? 'coarse'
    : mediaQueryMatches('(pointer: fine)')
      ? 'fine'
      : 'none';

  return {
    primaryPointer,
    hover: mediaQueryMatches('(hover: hover)'),
    anyCoarsePointer: mediaQueryMatches('(any-pointer: coarse)'),
    maxTouchPoints: typeof navigator === 'undefined' ? 0 : (navigator.maxTouchPoints ?? 0),
    viewportWidth: typeof window === 'undefined' ? 0 : window.innerWidth,
    viewportHeight: typeof window === 'undefined' ? 0 : window.innerHeight,
  };
}

function getSystemPrefersReducedMotion(): boolean {
  return mediaQueryMatches('(prefers-reduced-motion: reduce)');
}

function readLocalPreference<Value extends string>(key: string): Value | undefined {
  try {
    return typeof window === 'undefined' ? undefined : (window.localStorage.getItem(key) as Value);
  } catch {
    return undefined;
  }
}

function writeLocalPreference(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // IndexedDB remains the durable fallback when local storage is unavailable.
  }
}

function applyDisplayAttributes(
  motionPreference: MotionPreference,
  motionMode: MotionMode,
  interactionPreference: InteractionPreference,
  interactionMode: InteractionMode,
): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.dataset.motionPreference = motionPreference;
  root.dataset.motionMode = motionMode;
  root.dataset.interactionPreference = interactionPreference;
  root.dataset.interactionMode = interactionMode;
}

export interface DisplayPreferencesState {
  readonly motionPreference: MotionPreference;
  readonly motionMode: MotionMode;
  readonly setMotionPreference: (preference: MotionPreference) => void;
  readonly interactionPreference: InteractionPreference;
  readonly interactionMode: InteractionMode;
  readonly setInteractionPreference: (preference: InteractionPreference) => void;
}

export function useDisplayPreferences(): DisplayPreferencesState {
  const [motionPreference, setStoredMotionPreference] = useState<MotionPreference>(() => {
    const stored = readLocalPreference<MotionPreference>(motionStorageKey);
    return isMotionPreference(stored) ? stored : 'full';
  });
  const [interactionPreference, setStoredInteractionPreference] = useState<InteractionPreference>(
    () => {
      const stored = readLocalPreference<InteractionPreference>(interactionStorageKey);
      return isInteractionPreference(stored) ? stored : 'auto';
    },
  );
  const [systemPrefersReducedMotion, setSystemPrefersReducedMotion] = useState(
    getSystemPrefersReducedMotion,
  );
  const [capabilities, setCapabilities] = useState(getInteractionCapabilities);
  const [preferencesLoaded, setPreferencesLoaded] = useState(false);

  useEffect(() => {
    const reducedMotionQuery = getMediaQueryList('(prefers-reduced-motion: reduce)');
    const pointerQueries = [
      getMediaQueryList('(pointer: coarse)'),
      getMediaQueryList('(pointer: fine)'),
      getMediaQueryList('(hover: hover)'),
      getMediaQueryList('(any-pointer: coarse)'),
    ].filter((query): query is MediaQueryList => query !== undefined);
    const updateEnvironment = (): void => {
      setSystemPrefersReducedMotion(reducedMotionQuery?.matches ?? false);
      setCapabilities(getInteractionCapabilities());
    };

    updateEnvironment();
    reducedMotionQuery?.addEventListener('change', updateEnvironment);
    pointerQueries.forEach((query) => query.addEventListener('change', updateEnvironment));
    window?.addEventListener?.('resize', updateEnvironment);
    return () => {
      reducedMotionQuery?.removeEventListener('change', updateEnvironment);
      pointerQueries.forEach((query) => query.removeEventListener('change', updateEnvironment));
      window?.removeEventListener?.('resize', updateEnvironment);
    };
  }, []);

  useEffect(() => {
    let mounted = true;
    const preferences = new PreferencesAdapter();
    void Promise.all([
      preferences.get<string>(motionPreferenceKey),
      preferences.get<string>(interactionPreferenceKey),
    ])
      .then(([storedMotion, storedInteraction]) => {
        if (!mounted) return;
        if (
          !isMotionPreference(readLocalPreference(motionStorageKey)) &&
          isMotionPreference(storedMotion)
        ) {
          setStoredMotionPreference(storedMotion);
        }
        if (
          !isInteractionPreference(readLocalPreference(interactionStorageKey)) &&
          isInteractionPreference(storedInteraction)
        ) {
          setStoredInteractionPreference(storedInteraction);
        }
      })
      .catch(() => {
        // Local preferences are non-operational UI state; retain the in-memory defaults.
      })
      .finally(() => {
        if (mounted) setPreferencesLoaded(true);
      });

    return () => {
      mounted = false;
    };
  }, []);

  const motionMode = resolveMotionMode(motionPreference, systemPrefersReducedMotion);
  const interactionMode = useMemo(
    () => resolveInteractionMode(interactionPreference, capabilities),
    [capabilities, interactionPreference],
  );

  useEffect(() => {
    applyDisplayAttributes(motionPreference, motionMode, interactionPreference, interactionMode);
  }, [interactionMode, interactionPreference, motionMode, motionPreference]);

  useEffect(() => {
    if (!preferencesLoaded) return;
    writeLocalPreference(motionStorageKey, motionPreference);
    void new PreferencesAdapter().set(motionPreferenceKey, motionPreference).catch(() => undefined);
  }, [motionPreference, preferencesLoaded]);

  useEffect(() => {
    if (!preferencesLoaded) return;
    writeLocalPreference(interactionStorageKey, interactionPreference);
    void new PreferencesAdapter()
      .set(interactionPreferenceKey, interactionPreference)
      .catch(() => undefined);
  }, [interactionPreference, preferencesLoaded]);

  return {
    motionPreference,
    motionMode,
    setMotionPreference: useCallback(setStoredMotionPreference, []),
    interactionPreference,
    interactionMode,
    setInteractionPreference: useCallback(setStoredInteractionPreference, []),
  };
}
