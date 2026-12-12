import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import { LEGACY_BOOK_ID } from '@/composables/useDocumentDb';

export type TTranslationStatus = 'pending' | 'done' | 'error';

export type TTranslation = {
  id?: number;
  bookId: string;
  page: number | null;
  text: string;
  sourceLang: string;
  targetLang: string;
  transcription: string;
  translation: string;
  status: TTranslationStatus;
  transcriptionStatus: TTranslationStatus;
  translationStatus: TTranslationStatus;
  createdAt: number;
};

interface TTranslatorDb extends DBSchema {
  translations: {
    key: number;
    value: TTranslation;
    indexes: { 'by-createdAt': number; 'by-book': string };
  };
}

let dbPromise: Promise<IDBPDatabase<TTranslatorDb>> | undefined;

function normalizeRow(record: TTranslation): TTranslation {
  if (record.transcriptionStatus !== undefined && record.translationStatus !== undefined) {
    return record;
  }
  const legacyStatus = record.status;
  return {
    ...record,
    transcriptionStatus:
      record.transcriptionStatus ?? (legacyStatus === 'error' ? 'done' : legacyStatus),
    translationStatus:
      record.translationStatus ?? (legacyStatus === 'error' ? 'error' : legacyStatus),
  };
}

function getDb(): Promise<IDBPDatabase<TTranslatorDb>> {
  dbPromise ??= openDB<TTranslatorDb>('kkstranslator', 3, {
    // eslint-disable-next-line @typescript-eslint/no-misused-promises -- idb keeps the transaction open for async upgrades
    async upgrade(db, oldVersion, _newVersion, transaction) {
      if (oldVersion < 1) {
        const store = db.createObjectStore('translations', {
          keyPath: 'id',
          autoIncrement: true,
        });
        store.createIndex('by-createdAt', 'createdAt');
        store.createIndex('by-book', 'bookId');
        return;
      }
      if (oldVersion < 2) {
        const store = transaction.objectStore('translations');
        store.createIndex('by-book', 'bookId');
        let cursor = await store.openCursor();
        while (cursor) {
          const record = cursor.value as TTranslation & { bookId?: string };
          if (record.bookId === undefined) {
            await cursor.update({ ...record, bookId: LEGACY_BOOK_ID });
          }
          cursor = await cursor.continue();
        }
      }
      const store = transaction.objectStore('translations');
      let cursor = await store.openCursor();
      while (cursor) {
        const record = cursor.value as TTranslation & { page?: number | null };
        if (record.page === undefined) {
          await cursor.update({ ...record, page: null });
        }
        cursor = await cursor.continue();
      }
    },
  });
  return dbPromise;
}

export function useTranslationsDb() {
  const getAll = async (bookId: string): Promise<TTranslation[]> => {
    const db = await getDb();
    const records = await db.getAllFromIndex('translations', 'by-book', bookId);
    return records.sort((a, b) => a.createdAt - b.createdAt).map(normalizeRow);
  };

  const add = async (record: TTranslation): Promise<TTranslation> => {
    const db = await getDb();
    const id = await db.add('translations', record);
    return { ...record, id };
  };

  const update = async (record: TTranslation): Promise<void> => {
    const db = await getDb();
    await db.put('translations', record);
  };

  const remove = async (id: number): Promise<void> => {
    const db = await getDb();
    await db.delete('translations', id);
  };

  const removeByBook = async (bookId: string): Promise<void> => {
    const db = await getDb();
    const keys = await db.getAllKeysFromIndex('translations', 'by-book', bookId);
    const tx = db.transaction('translations', 'readwrite');
    const store = tx.objectStore('translations');
    await Promise.all(keys.map((key) => store.delete(key)));
    await tx.done;
  };

  const addMany = async (records: TTranslation[]): Promise<TTranslation[]> => {
    const db = await getDb();
    const tx = db.transaction('translations', 'readwrite');
    const store = tx.objectStore('translations');
    const stored: TTranslation[] = [];
    for (const record of records) {
      const id = await store.add(record);
      stored.push({ ...record, id });
    }
    await tx.done;
    return stored;
  };

  return {
    getAll,
    add,
    update,
    remove,
    removeByBook,
    addMany,
  };
}
