import { openDB, type DBSchema, type IDBPDatabase } from 'idb';

export type TDocument = {
  id: 'current';
  name: string;
  data: Blob;
  savedAt: number;
};

interface TDocumentDb extends DBSchema {
  documents: {
    key: string;
    value: TDocument;
  };
}

let dbPromise: Promise<IDBPDatabase<TDocumentDb>> | undefined;

function getDb(): Promise<IDBPDatabase<TDocumentDb>> {
  dbPromise ??= openDB<TDocumentDb>('kkstranslator-docs', 1, {
    upgrade(db) {
      db.createObjectStore('documents', {
        keyPath: 'id',
      });
    },
  });
  return dbPromise;
}

export function useDocumentDb() {
  const get = async (): Promise<TDocument | null> => {
    const db = await getDb();
    return (await db.get('documents', 'current')) ?? null;
  };

  const save = async (name: string, data: Blob): Promise<void> => {
    const db = await getDb();
    await db.put('documents', { id: 'current', name, data, savedAt: Date.now() });
  };

  const remove = async (): Promise<void> => {
    const db = await getDb();
    await db.delete('documents', 'current');
  };

  return {
    get,
    save,
    remove,
  };
}
