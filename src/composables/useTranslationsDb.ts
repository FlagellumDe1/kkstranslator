import { openDB, type DBSchema, type IDBPDatabase } from 'idb';

export type TTranslationStatus = 'pending' | 'done' | 'error';

export type TTranslation = {
  id?: number;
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
    indexes: { 'by-createdAt': number };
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
  dbPromise ??= openDB<TTranslatorDb>('kkstranslator', 1, {
    upgrade(db) {
      const store = db.createObjectStore('translations', {
        keyPath: 'id',
        autoIncrement: true,
      });
      store.createIndex('by-createdAt', 'createdAt');
    },
  });
  return dbPromise;
}

export function useTranslationsDb() {
  const getAll = async (): Promise<TTranslation[]> => {
    const db = await getDb();
    const records = await db.getAllFromIndex('translations', 'by-createdAt');
    return records.map(normalizeRow);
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

  const clearAll = async (): Promise<void> => {
    const db = await getDb();
    await db.clear('translations');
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
    clearAll,
    addMany,
  };
}
