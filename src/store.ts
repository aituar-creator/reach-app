/** The only place that knows where records live. Screens never touch IndexedDB themselves. */
const DB = 'reach';
const TABLE = 'records';

let opened: Promise<IDBDatabase> | undefined;

function open(): Promise<IDBDatabase> {
  opened ??= new Promise<IDBDatabase>((ok, fail) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(TABLE);
    r.onsuccess = () => {
      // iOS can close the connection while the app sleeps: open a new one next time.
      r.result.onclose = () => (opened = undefined);
      r.result.onversionchange = () => {
        r.result.close();
        opened = undefined;
      };
      ok(r.result);
    };
    r.onerror = () => fail(r.error);
    r.onblocked = () => fail(new Error('blocked'));
  }).catch((e) => {
    opened = undefined;
    throw e;
  });
  return opened;
}

async function once<T>(mode: IDBTransactionMode, run: (t: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  return new Promise<T>((ok, fail) => {
    const tx = db.transaction(TABLE, mode);
    const r = run(tx.objectStore(TABLE));
    // Saved only when the whole transaction is finished, not when the request succeeds.
    tx.oncomplete = () => ok(r.result);
    tx.onabort = () => fail(tx.error ?? new Error('aborted'));
    tx.onerror = () => fail(tx.error);
  });
}

async function withRetry<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (e) {
    if (!(e instanceof DOMException) || e.name !== 'InvalidStateError') throw e;
    opened = undefined;
    return run();
  }
}

export const read = <T>(key: string): Promise<T | undefined> =>
  withRetry(() => once('readonly', (t) => t.get(key) as IDBRequest<T | undefined>));

export const write = (key: string, value: unknown): Promise<unknown> =>
  withRetry(() => once('readwrite', (t) => t.put(value, key)));

/** Asks the browser not to clear the records by itself. It may refuse. */
export async function keepForever(): Promise<boolean> {
  try {
    return (await navigator.storage.persisted()) || (await navigator.storage.persist());
  } catch {
    return false;
  }
}
