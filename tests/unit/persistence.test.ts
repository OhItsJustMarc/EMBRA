import 'fake-indexeddb/auto';

import { resetFoundationDatabaseForTesting } from '@/platform/persistence/database';
import { PreferencesAdapter } from '@/platform/persistence/preferencesAdapter';
import { IndexedDbRecordAdapter } from '@/platform/persistence/recordAdapter';

describe('Phase 0 persistence adapters', () => {
  afterEach(async () => {
    await resetFoundationDatabaseForTesting();
  });

  it('persists and removes records through IndexedDB', async () => {
    const records = new IndexedDbRecordAdapter();
    const value = { source: 'phase-0', version: 1 };

    await records.set('foundation', value);

    await expect(records.get<typeof value>('foundation')).resolves.toEqual(value);

    await records.remove('foundation');

    await expect(records.get<typeof value>('foundation')).resolves.toBeUndefined();
  });

  it('persists typed user preferences separately from records', async () => {
    const preferences = new PreferencesAdapter();

    await preferences.set('reduced-motion', true);

    await expect(preferences.get<boolean>('reduced-motion')).resolves.toBe(true);
  });
});
