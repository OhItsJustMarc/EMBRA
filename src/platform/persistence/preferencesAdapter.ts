import { getFoundationDatabase } from './database';

export type PreferenceValue = boolean | number | string | null;

export class PreferencesAdapter {
  async get<Value extends PreferenceValue>(key: string): Promise<Value | undefined> {
    return (await getFoundationDatabase()).get('preferences', key) as Promise<Value | undefined>;
  }

  async set<Value extends PreferenceValue>(key: string, value: Value): Promise<void> {
    await (await getFoundationDatabase()).put('preferences', value, key);
  }

  async remove(key: string): Promise<void> {
    await (await getFoundationDatabase()).delete('preferences', key);
  }
}
