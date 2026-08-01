import { getThemeDefinition, isThemePreference, resolveTheme, themeDefinitions } from '@/app/theme';

describe('theme catalog', () => {
  it('includes the complete Phase 1 dark and light preset set', () => {
    expect(themeDefinitions.map((theme) => theme.id)).toEqual([
      'matrix-dark',
      'equinix-dark',
      'cobalt-dark',
      'reactor-dark',
      'graphite-dark',
      'matrix-light',
      'equinix-light',
      'blueprint-light',
      'cleanroom-light',
      'paper-light',
    ]);
  });

  it('accepts persisted preset IDs and resolves Follow system predictably', () => {
    expect(isThemePreference('cobalt-dark')).toBe(true);
    expect(isThemePreference('paper-light')).toBe(true);
    expect(isThemePreference('not-a-theme')).toBe(false);
    expect(resolveTheme('system', false)).toEqual(getThemeDefinition('matrix-dark'));
    expect(resolveTheme('system', true)).toEqual(getThemeDefinition('matrix-light'));
  });
});
