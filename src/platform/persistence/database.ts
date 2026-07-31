import { openDB, type DBSchema, type IDBPDatabase } from 'idb';

const DATABASE_NAME = 'critical-facilities-lab';
const DATABASE_VERSION = 1;

interface FoundationDatabaseSchema extends DBSchema {
  records: {
    key: string;
    value: unknown;
  };
  preferences: {
    key: string;
    value: unknown;
  };
}

let databasePromise: Promise<IDBPDatabase<FoundationDatabaseSchema>> | undefined;

export function getFoundationDatabase(): Promise<IDBPDatabase<FoundationDatabaseSchema>> {
  databasePromise ??= openDB<FoundationDatabaseSchema>(DATABASE_NAME, DATABASE_VERSION, {
    upgrade(database) {
      database.createObjectStore('records');
      database.createObjectStore('preferences');
    },
  });

  return databasePromise;
}

export async function resetFoundationDatabaseForTesting(): Promise<void> {
  const database = await getFoundationDatabase();
  database.close();
  databasePromise = undefined;

  await new Promise<void>((resolve, reject) => {
    const request = indexedDB.deleteDatabase(DATABASE_NAME);
    request.addEventListener('success', () => resolve());
    request.addEventListener('error', () => reject(request.error));
    request.addEventListener('blocked', () =>
      reject(new Error('The foundation database is blocked.')),
    );
  });
}
