import type {
  InteractionMode,
  InteractionPreference,
  MotionPreference,
} from '@/app/displayPreferences';

import { PreferenceControl } from './PreferenceControl';

interface DisplayPreferencesProps {
  readonly motionPreference: MotionPreference;
  readonly onMotionChange: (preference: MotionPreference) => void;
  readonly interactionPreference: InteractionPreference;
  readonly interactionMode: InteractionMode;
  readonly onInteractionChange: (preference: InteractionPreference) => void;
}

export function DisplayPreferences({
  motionPreference,
  onMotionChange,
  interactionPreference,
  interactionMode,
  onInteractionChange,
}: DisplayPreferencesProps): React.JSX.Element {
  const interactionLabel =
    interactionPreference === 'auto'
      ? `Interaction Mode · Auto → ${interactionMode === 'desktop' ? 'Desktop' : 'Touch'}`
      : `Interaction Mode · ${interactionMode === 'desktop' ? 'Desktop' : 'Touch'}`;

  return (
    <div className="display-preferences" aria-label="Display preferences">
      <PreferenceControl htmlFor="motion-preference" label="Motion">
        <select
          id="motion-preference"
          value={motionPreference}
          data-primary-target
          data-testid="motion-selector"
          onChange={(event) => onMotionChange(event.target.value as MotionPreference)}
        >
          <option value="full">Full</option>
          <option value="reduced">Reduced</option>
          <option value="off">Off</option>
        </select>
      </PreferenceControl>
      <PreferenceControl htmlFor="interaction-preference" label={interactionLabel}>
        <select
          id="interaction-preference"
          value={interactionPreference}
          data-primary-target
          data-testid="interaction-selector"
          onChange={(event) => onInteractionChange(event.target.value as InteractionPreference)}
        >
          <option value="auto">Auto</option>
          <option value="touch">Touch</option>
          <option value="desktop">Desktop</option>
        </select>
      </PreferenceControl>
    </div>
  );
}
