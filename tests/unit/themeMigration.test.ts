import { migrateRetiredThemePreference } from '@/app/themeMigration';

describe('retired theme-preference migration', () => {
  it('migrates retired combined presets to Command Gold without retaining a selectable value', () => {
    expect(migrateRetiredThemePreference('matrix-dark')).toEqual({
      colorway: 'command-gold',
      appearance: 'dark',
    });
    expect(migrateRetiredThemePreference('paper-light')).toEqual({
      colorway: 'command-gold',
      appearance: 'light',
    });
    expect(migrateRetiredThemePreference('system')).toEqual({
      colorway: 'command-gold',
      appearance: 'system',
    });
    expect(migrateRetiredThemePreference('not-a-theme')).toBeUndefined();
  });
});
