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

  it('defaults a new installation to Command Gold Dark', () => {
    expect(defaultColorway).toBe('command-gold');
    expect(defaultAppearancePreference).toBe('dark');
  });

  it('resolves every colorway with light, dark, and system appearance preferences', () => {
    for (const colorway of colorwayDefinitions) {
      expect(isColorwayId(colorway.id)).toBe(true);
      expect(resolveTheme(colorway.id, 'light', false)).toEqual({
        colorway: getColorwayDefinition(colorway.id),
        appearance: 'light',
      });
      expect(resolveTheme(colorway.id, 'dark', true)).toEqual({
        colorway: getColorwayDefinition(colorway.id),
        appearance: 'dark',
      });
      expect(resolveTheme(colorway.id, 'system', true).appearance).toBe('light');
      expect(resolveTheme(colorway.id, 'system', false).appearance).toBe('dark');
    }

    expect(isAppearancePreference('system')).toBe(true);
    expect(isAppearancePreference('not-an-appearance')).toBe(false);
  });
});
