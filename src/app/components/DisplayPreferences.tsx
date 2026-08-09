import type {
  InteractionMode,
  InteractionPreference,
  MotionMode,
  MotionPreference,
} from '@/app/displayPreferences';

import { PreferenceControl } from './PreferenceControl';

interface DisplayPreferencesProps {
  readonly motionPreference: MotionPreference;
  readonly motionMode: MotionMode;
  readonly onMotionChange: (preference: MotionPreference) => void;
  readonly interactionPreference: InteractionPreference;
  readonly interactionMode: InteractionMode;
  readonly onInteractionChange: (preference: InteractionPreference) => void;
}

export function DisplayPreferences({
  motionPreference,
  motionMode,
  onMotionChange,
  interactionPreference,
  interactionMode,
  onInteractionChange,
}: DisplayPreferencesProps): React.JSX.Element {
  return (
    <div className="display-preferences" aria-label="Display preferences">
      <PreferenceControl
        htmlFor="motion-preference"
        label="Motion"
        status={`Active: ${motionMode}`}
        statusId="motion-preference-result"
      >
        <select
          id="motion-preference"
          value={motionPreference}
          data-primary-target
          data-testid="motion-selector"
          aria-describedby="motion-preference-result"
          onChange={(event) => onMotionChange(event.target.value as MotionPreference)}
        >
          <option value="full">Full</option>
          <option value="reduced">Reduced</option>
          <option value="off">Off</option>
        </select>
      </PreferenceControl>
      <PreferenceControl
        htmlFor="interaction-preference"
        label="Interaction Mode"
        status={interactionPreference === 'auto' ? `Auto (${interactionMode})` : interactionMode}
        statusId="interaction-preference-result"
      >
        <select
          id="interaction-preference"
          value={interactionPreference}
          data-primary-target
          data-testid="interaction-selector"
          aria-describedby="interaction-preference-result"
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
