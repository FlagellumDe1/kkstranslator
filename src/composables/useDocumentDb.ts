import { openDB, type DBSchema, type IDBPDatabase, type IDBPTransaction } from 'idb';

export type TBook = {
  id: string;
  displayName: string;
  fileName: string;
  data: Blob;
  savedAt: number;
};

export const LEGACY_BOOK_ID = 'legacy';

interface TDocumentDb extends DBSchema {
  books: {
    key: string;
    value: TBook;
  };
}

interface TLegacyDocumentDb extends DBSchema {
  documents: {
    key: string;
    value: { id: 'current'; name: string; data: Blob; savedAt: number };
  };
}

let dbPromise: Promise<IDBPDatabase<TDocumentDb>> | undefined;

function getDb(): Promise<IDBPDatabase<TDocumentDb>> {
  dbPromise ??= openDB<TDocumentDb>('kkstranslator-docs', 2, {
    // eslint-disable-next-line @typescript-eslint/no-misused-promises -- idb keeps the transaction open for async upgrades
    async upgrade(db, oldVersion, _newVersion, transaction) {
      db.createObjectStore('books', { keyPath: 'id' });
      if (oldVersion < 1) {
        return;
      }
      const legacyTransaction = transaction as unknown as IDBPTransaction<
        TLegacyDocumentDb,
        ['documents'],
        'versionchange'
      >;
      const legacyStore = legacyTransaction.objectStore('documents');
      const doc = await legacyStore.get('current');
      if (doc) {
        const booksStore = transaction.objectStore('books');
        const existing = await booksStore.get(LEGACY_BOOK_ID);
        if (!existing) {
          await booksStore.put({
            id: LEGACY_BOOK_ID,
            displayName: doc.name,
            fileName: doc.name,
            data: doc.data,
            savedAt: doc.savedAt,
          });
        }
      }
      (db as unknown as { deleteObjectStore(name: string): void }).deleteObjectStore('documents');
    },
  });
  return dbPromise;
}

export function useDocumentDb() {
  const getAll = async (): Promise<TBook[]> => {
    const db = await getDb();
    const books = await db.getAll('books');
    return books.sort((a, b) => a.savedAt - b.savedAt);
  };

  const get = async (id: string): Promise<TBook | null> => {
    const db = await getDb();
    return (await db.get('books', id)) ?? null;
  };

  const add = async (fileName: string, data: Blob): Promise<TBook> => {
    const db = await getDb();
    const book: TBook = {
      id: crypto.randomUUID(),
      displayName: fileName,
      fileName,
      data,
      savedAt: Date.now(),
    };
    await db.put('books', book);
    return book;
  };

  const rename = async (id: string, displayName: string): Promise<void> => {
    const db = await getDb();
    const book = await db.get('books', id);
    if (!book) {
      return;
    }
    await db.put('books', { ...book, displayName });
  };

  const remove = async (id: string): Promise<void> => {
    const db = await getDb();
    await db.delete('books', id);
  };

  return {
    getAll,
    get,
    add,
    rename,
    remove,
  };
}
