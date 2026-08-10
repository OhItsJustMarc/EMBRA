import { migrateRetiredThemePreference } from '@/app/themeMigration';

describe('retired theme-preference migration', () => {
  it('migrates retired combined presets to Command Gold and the fixed dark appearance', () => {
    expect(migrateRetiredThemePreference('matrix-dark')).toEqual({
      colorway: 'command-gold',
    });
    expect(migrateRetiredThemePreference('paper-light')).toEqual({
      colorway: 'command-gold',
    });
    expect(migrateRetiredThemePreference('system')).toEqual({
      colorway: 'command-gold',
    });
    expect(migrateRetiredThemePreference('not-a-theme')).toBeUndefined();
  });
});
