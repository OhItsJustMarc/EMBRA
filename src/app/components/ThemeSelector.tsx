import { themeGroups, type ThemePreference } from '@/app/theme';

interface ThemeSelectorProps {
  readonly value: ThemePreference;
  readonly onChange: (preference: ThemePreference) => void;
}

export function ThemeSelector({ value, onChange }: ThemeSelectorProps): React.JSX.Element {
  return (
    <div className="theme-selector">
      <label className="technical-label" htmlFor="theme-preference">
        Appearance
      </label>
      <div className="theme-selector__control">
        <span className="theme-selector__swatch" aria-hidden="true" />
        <select
          id="theme-preference"
          value={value}
          aria-label="Theme preference"
          data-primary-target
          data-testid="theme-selector"
          onChange={(event) => onChange(event.target.value as ThemePreference)}
        >
          <option value="system">Follow system</option>
          {themeGroups.map((group) => (
            <optgroup key={group.mode} label={group.label.toUpperCase()}>
              {group.themes.map((theme) => (
                <option key={theme.id} value={theme.id}>
                  {theme.label}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      </div>
    </div>
  );
}
