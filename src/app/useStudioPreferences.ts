import { useCallback, useEffect, useState } from 'react';

import { mockStudios, type StudioId } from '@/app/mockStudio';
import { PreferencesAdapter } from '@/platform/persistence/preferencesAdapter';

const activeStudioPreferenceKey = 'phase-1.active-studio';

function initialSelection(): Record<StudioId, string> {
  return {
    electrical: mockStudios.electrical.initialEquipmentId,
    mechanical: mockStudios.mechanical.initialEquipmentId,
  };
}

function isKnownEquipment(
  studioId: StudioId,
  equipmentId: string | undefined,
): equipmentId is string {
  return (
    equipmentId !== undefined &&
    mockStudios[studioId].equipment.some((item) => item.id === equipmentId)
  );
}

export interface StudioPreferences {
  readonly activeStudio: StudioId;
  readonly selectedEquipmentId: string;
  readonly selectStudio: (studioId: StudioId) => void;
  readonly selectEquipment: (equipmentId: string) => void;
}

export function useStudioPreferences(): StudioPreferences {
  const [activeStudio, setActiveStudio] = useState<StudioId>('electrical');
  const [selectionByStudio, setSelectionByStudio] =
    useState<Record<StudioId, string>>(initialSelection);
  const [preferencesLoaded, setPreferencesLoaded] = useState(false);

  useEffect(() => {
    let mounted = true;
    const preferences = new PreferencesAdapter();

    void Promise.all([
      preferences.get<StudioId>(activeStudioPreferenceKey),
      preferences.get<string>('phase-1.selected-equipment.electrical'),
      preferences.get<string>('phase-1.selected-equipment.mechanical'),
    ])
      .then(([storedStudio, electricalEquipment, mechanicalEquipment]) => {
        if (!mounted) {
          return;
        }

        if (storedStudio === 'electrical' || storedStudio === 'mechanical') {
          setActiveStudio(storedStudio);
        }

        setSelectionByStudio((selection) => ({
          electrical: isKnownEquipment('electrical', electricalEquipment)
            ? electricalEquipment
            : selection.electrical,
          mechanical: isKnownEquipment('mechanical', mechanicalEquipment)
            ? mechanicalEquipment
            : selection.mechanical,
        }));
      })
      .catch(() => {
        // Preference persistence is optional presentation enhancement; retain the static defaults.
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
    if (!preferencesLoaded) {
      return;
    }

    const preferences = new PreferencesAdapter();
    void preferences.set(activeStudioPreferenceKey, activeStudio).catch(() => undefined);
    void preferences
      .set(`phase-1.selected-equipment.${activeStudio}`, selectionByStudio[activeStudio])
      .catch(() => undefined);
  }, [activeStudio, preferencesLoaded, selectionByStudio]);

  const selectStudio = useCallback((studioId: StudioId) => {
    setActiveStudio(studioId);
  }, []);

  const selectEquipment = useCallback(
    (equipmentId: string) => {
      if (!isKnownEquipment(activeStudio, equipmentId)) {
        return;
      }

      setSelectionByStudio((selection) => ({ ...selection, [activeStudio]: equipmentId }));
    },
    [activeStudio],
  );

  return {
    activeStudio,
    selectedEquipmentId: selectionByStudio[activeStudio],
    selectStudio,
    selectEquipment,
  };
}
