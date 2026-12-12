import { Notify } from 'quasar';

export default async () => {
  const storage = navigator.storage;
  if (!storage?.persisted || !storage.persist) {
    return;
  }
  try {
    if (await storage.persisted()) {
      return;
    }
    const granted = await storage.persist();
    console.info(`[persistent-storage] persist() -> ${granted}`);
    if (!granted) {
      Notify.create({
        type: 'warning',
        message:
          'Браузер не выдал постоянное хранилище: данные могут быть удалены при нехватке места',
        timeout: 6000,
      });
    }
  } catch (error) {
    console.warn('[persistent-storage] failed', error);
  }
};
