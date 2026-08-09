import {
  colorwayDefinitions,
  formatAppearanceStatus,
  type AppearancePreference,
  type ColorwayId,
  type ResolvedAppearance,
} from '@/app/theme';

import { PreferenceControl } from './PreferenceControl';

interface ThemeSelectorProps {
  readonly colorway: ColorwayId;
  readonly appearancePreference: AppearancePreference;
  readonly resolvedAppearance: ResolvedAppearance;
  readonly onColorwayChange: (colorway: ColorwayId) => void;
  readonly onAppearanceChange: (appearance: AppearancePreference) => void;
}

export function ThemeSelector({
  colorway,
  appearancePreference,
  resolvedAppearance,
  onColorwayChange,
  onAppearanceChange,
}: ThemeSelectorProps): React.JSX.Element {
  const selectedColorway = colorwayDefinitions.find((definition) => definition.id === colorway);
  const colorwayLabel = selectedColorway?.label ?? colorway;
  const appearanceStatus = formatAppearanceStatus(appearancePreference, resolvedAppearance);

  return (
    <>
      <PreferenceControl
        className="theme-selector"
        htmlFor="colorway-preference"
        label="Colorway"
        status={`${colorwayLabel} · ${appearanceStatus}`}
        statusId="colorway-preference-result"
      >
        <span className="theme-selector__swatch" aria-hidden="true" />
        <select
          id="colorway-preference"
          value={colorway}
          data-primary-target
          data-testid="colorway-selector"
          aria-describedby="colorway-preference-result"
          onChange={(event) => onColorwayChange(event.target.value as ColorwayId)}
        >
          {colorwayDefinitions.map((definition) => (
            <option key={definition.id} value={definition.id}>
              {definition.label}
            </option>
          ))}
        </select>
      </PreferenceControl>
      <PreferenceControl
        htmlFor="appearance-preference"
        label="Appearance"
        status={`Resolved: ${resolvedAppearance}`}
        statusId="appearance-preference-result"
      >
        <select
          id="appearance-preference"
          value={appearancePreference}
          data-primary-target
          data-testid="appearance-selector"
          aria-describedby="appearance-preference-result"
          onChange={(event) => onAppearanceChange(event.target.value as AppearancePreference)}
        >
          <option value="light">Light</option>
          <option value="dark">Dark</option>
          <option value="system">System</option>
        </select>
      </PreferenceControl>
    </>
  );
}
