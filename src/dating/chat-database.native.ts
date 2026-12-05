import { openDatabaseAsync, type SQLiteDatabase } from 'expo-sqlite';

import type { ChatTransaction } from './chat-database.types';

let database: Promise<SQLiteDatabase> | undefined;
let pending: Promise<unknown> = Promise.resolve();

async function openDatabase() {
  const db = await openDatabaseAsync('dating-chat.db');
  await db.execAsync(`
    PRAGMA journal_mode = WAL;
    PRAGMA synchronous = FULL;
    CREATE TABLE IF NOT EXISTS chat_records (key TEXT PRIMARY KEY, value TEXT NOT NULL);
  `);
  return db;
}

export function chatTransaction<T>(write: boolean, run: (store: ChatTransaction) => Promise<T>) {
  const operation = pending.then(async () => {
    database ??= openDatabase();
    const db = await database.catch((error) => {
      database = undefined;
      throw error;
    });
    const store: ChatTransaction = {
      async get<V>(key: string) {
        const row = await db.getFirstAsync<{ value: string }>('SELECT value FROM chat_records WHERE key = ?', key);
        return row ? JSON.parse(row.value) as V : undefined;
      },
      async list<V>(prefix: string) {
        const rows = await db.getAllAsync<{ value: string }>(
          'SELECT value FROM chat_records WHERE key >= ? AND key < ? ORDER BY key', prefix, prefix + '\uffff',
        );
        return rows.map((row) => JSON.parse(row.value) as V);
      },
      async put(key, value) {
        await db.runAsync('INSERT OR REPLACE INTO chat_records (key, value) VALUES (?, ?)', key, JSON.stringify(value));
      },
      async remove(key) {
        await db.runAsync('DELETE FROM chat_records WHERE key = ?', key);
      },
    };
    if (!write) return run(store);
    let value: T;
    await db.withTransactionAsync(async () => { value = await run(store); });
    return value!;
  });
  pending = operation.catch(() => {});
  return operation;
}
