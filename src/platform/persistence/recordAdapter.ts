import { getFoundationDatabase } from './database';

export class IndexedDbRecordAdapter {
  async get<Value>(key: string): Promise<Value | undefined> {
    return (await getFoundationDatabase()).get('records', key) as Promise<Value | undefined>;
  }

  async set<Value>(key: string, value: Value): Promise<void> {
    await (await getFoundationDatabase()).put('records', value, key);
  }

  async remove(key: string): Promise<void> {
    await (await getFoundationDatabase()).delete('records', key);
  }
}
