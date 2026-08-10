import { colorwayDefinitions, type ColorwayId } from '@/app/theme';

import { PreferenceControl } from './PreferenceControl';

interface ThemeSelectorProps {
  readonly colorway: ColorwayId;
  readonly onColorwayChange: (colorway: ColorwayId) => void;
}

export function ThemeSelector({
  colorway,
  onColorwayChange,
}: ThemeSelectorProps): React.JSX.Element {
  return (
    <PreferenceControl className="theme-selector" htmlFor="colorway-preference" label="Colorway">
      <span className="theme-selector__swatch" aria-hidden="true" />
      <select
        id="colorway-preference"
        value={colorway}
        data-primary-target
        data-testid="colorway-selector"
        onChange={(event) => onColorwayChange(event.target.value as ColorwayId)}
      >
        {colorwayDefinitions.map((definition) => (
          <option key={definition.id} value={definition.id}>
            {definition.label}
          </option>
        ))}
      </select>
    </PreferenceControl>
  );
}
