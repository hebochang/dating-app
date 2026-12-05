import type { ChatTransaction } from './chat-database.types';

let database: Promise<IDBDatabase> | undefined;

function openDatabase() {
  database ??= new Promise((resolve, reject) => {
    const request = indexedDB.open('dating-chat', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('records');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  return database;
}

function result<T>(request: IDBRequest<T>) {
  return new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function chatTransaction<T>(write: boolean, run: (store: ChatTransaction) => Promise<T>) {
  const db = await openDatabase().catch((error) => {
    database = undefined;
    throw error;
  });
  const transaction = db.transaction('records', write ? 'readwrite' : 'readonly', { durability: 'strict' });
  const complete = new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onabort = () => reject(transaction.error ?? new Error('Chat storage transaction aborted'));
  });
  const records = transaction.objectStore('records');
  try {
    const value = await run({
      get: <V>(key: string) => result(records.get(key)) as Promise<V | undefined>,
      list: <V>(prefix: string) => result(records.getAll(IDBKeyRange.bound(prefix, prefix + '\uffff'))) as Promise<V[]>,
      put: async (key, value) => { await result(records.put(value, key)); },
      remove: async (key) => { await result(records.delete(key)); },
    });
    await complete;
    return value;
  } catch (error) {
    try { transaction.abort(); } catch { /* Transaction already finished. */ }
    await complete.catch(() => {});
    throw error;
  }
}
