import {
  colorwayDefinitions,
  defaultAppearancePreference,
  defaultColorway,
  getColorwayDefinition,
  isAppearancePreference,
  isColorwayId,
  resolveTheme,
} from '@/app/theme';

describe('neutral theme catalog', () => {
  it('contains the ten ordered production colorways', () => {
    expect(colorwayDefinitions.map((colorway) => colorway.id)).toEqual([
      'verdant-alloy',
      'command-gold',
      'emerald-signal',
      'polar-crystal',
      'tungsten-gold',
      'azure-lab',
      'arc-violet',
      'crimson-steel',
      'neon-pulse',
      'indigo-command',
    ]);
  });

  it('defaults a new installation to the Command Gold dark colorway', () => {
    expect(defaultColorway).toBe('command-gold');
    expect(defaultAppearancePreference).toBe('dark');
  });

  it('resolves every selectable colorway to the dark appearance', () => {
    for (const colorway of colorwayDefinitions) {
      expect(isColorwayId(colorway.id)).toBe(true);
      expect(resolveTheme(colorway.id)).toEqual({
        colorway: getColorwayDefinition(colorway.id),
        appearance: 'dark',
      });
    }

    expect(isAppearancePreference('dark')).toBe(true);
    expect(isAppearancePreference('light')).toBe(false);
    expect(isAppearancePreference('system')).toBe(false);
    expect(isAppearancePreference('not-an-appearance')).toBe(false);
  });
});
