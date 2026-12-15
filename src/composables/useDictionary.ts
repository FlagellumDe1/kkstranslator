import { computed, nextTick, onMounted, onUnmounted, ref, watch, type Ref } from 'vue';
import { useQuasar } from 'quasar';
import { getLanguages, getPhonetics, translate, type TLanguage } from '@/api/translator';
import {
  useTranslationsDb,
  type TTranslation,
  type TTranslationStatus,
} from '@/composables/useTranslationsDb';

export type TTranslationField = 'transcription' | 'translation';

export type TDictionaryPageScope = 'all' | 'page';

type TUseDictionaryOptions = {
  onExistingWord?: (id: number) => void;
  page?: () => number | null;
};

export function useDictionary(bookId: string | Ref<string>, options: TUseDictionaryOptions = {}) {
  const currentBookId = computed(() => (typeof bookId === 'string' ? bookId : bookId.value));
  const currentPage = computed(() => options.page?.() ?? null);
  const $q = useQuasar();
  const { getAll, add, update, remove } = useTranslationsDb();

  const rows = ref<TTranslation[]>([]);
  const pageScope = ref<TDictionaryPageScope>('all');
  const visibleRows = computed(() => {
    if (pageScope.value !== 'page' || currentPage.value === null) {
      return rows.value;
    }
    return rows.value.filter((row) => row.page === currentPage.value);
  });
  const languages = ref<TLanguage[]>([]);
  const sourceLang = ref('EN');
  const targetLang = ref('RU');
  const draft = ref('');
  const highlightId = ref<number | null>(null);
  let highlightTimer: ReturnType<typeof setTimeout> | null = null;
  const searchQuery = ref('');
  const searchMatches = ref<Set<number>>(new Set());
  let searchTimer: ReturnType<typeof setTimeout> | null = null;

  function deriveRowStatus(row: TTranslation): TTranslationStatus {
    if (row.transcriptionStatus === 'pending' || row.translationStatus === 'pending') {
      return 'pending';
    }
    if (row.transcriptionStatus === 'error' || row.translationStatus === 'error') {
      return 'error';
    }
    return 'done';
  }

  async function persistRow(row: TTranslation): Promise<void> {
    if (!rows.value.includes(row)) {
      return;
    }
    row.status = deriveRowStatus(row);
    await update({ ...row });
  }

  const requestGeneration = new WeakMap<TTranslation, Record<TTranslationField, number>>();

  function nextGeneration(row: TTranslation, field: TTranslationField): number {
    const current = requestGeneration.get(row) ?? { transcription: 0, translation: 0 };
    const next = { ...current, [field]: current[field] + 1 };
    requestGeneration.set(row, next);
    return next[field];
  }

  function isRequestCurrent(
    row: TTranslation,
    field: TTranslationField,
    generation: number,
  ): boolean {
    return rows.value.includes(row) && requestGeneration.get(row)?.[field] === generation;
  }

  async function runTranslation(row: TTranslation): Promise<void> {
    const generation = nextGeneration(row, 'translation');
    try {
      const translation = await translate(row.text, row.sourceLang, row.targetLang);
      if (!isRequestCurrent(row, 'translation', generation)) {
        return;
      }
      row.translation = translation;
      row.translationStatus = 'done';
    } catch (e) {
      if (!isRequestCurrent(row, 'translation', generation)) {
        return;
      }
      console.error(e);
      row.translationStatus = 'error';
      $q.notify({
        type: 'negative',
        message:
          'Не получилось перевести слово. Для работы переводчика необходимо подключение к впн, проверьте его',
      });
    }
    await persistRow(row);
  }

  async function runTranscription(row: TTranslation): Promise<void> {
    const generation = nextGeneration(row, 'transcription');
    try {
      const phonetics = await getPhonetics(row.text);
      if (!isRequestCurrent(row, 'transcription', generation)) {
        return;
      }
      row.transcription = phonetics;
      row.transcriptionStatus = 'done';
    } catch (e) {
      if (!isRequestCurrent(row, 'transcription', generation)) {
        return;
      }
      console.error(e);
      row.transcriptionStatus = 'error';
      $q.notify({
        type: 'negative',
        message: 'Не удалось получить транскрипцию. Проверьте подключение к интернету',
      });
    }
    await persistRow(row);
  }

  function requestTranslation(row: TTranslation): void {
    void runTranslation(row);
    if (row.sourceLang.toUpperCase() === 'EN') {
      void runTranscription(row);
    } else {
      row.transcription = '';
      row.transcriptionStatus = 'done';
      void persistRow(row);
    }
  }

  function retryField(row: TTranslation, field: TTranslationField): void {
    if (field === 'transcription') {
      row.transcriptionStatus = 'pending';
      void runTranscription(row);
    } else {
      row.translationStatus = 'pending';
      void runTranslation(row);
    }
  }

  function retryAllFields(row: TTranslation): void {
    row.translationStatus = 'pending';
    if (row.sourceLang.toUpperCase() === 'EN') {
      row.transcriptionStatus = 'pending';
    }
    requestTranslation(row);
  }

  const refetchAllPending = ref(false);

  async function refetchAllEmpty(): Promise<void> {
    if (refetchAllPending.value) {
      return;
    }
    const targets = rows.value.filter((row) => {
      if (row.status === 'pending') {
        return false;
      }
      const missingTranslation = row.translation.length === 0;
      const missingTranscription =
        row.sourceLang.toUpperCase() === 'EN' && row.transcription.length === 0;
      return missingTranslation || missingTranscription;
    });
    if (targets.length === 0) {
      return;
    }
    refetchAllPending.value = true;
    await Promise.all(
      targets.map(async (row) => {
        const requests: Promise<void>[] = [];
        if (row.translation.length === 0) {
          row.translationStatus = 'pending';
          requests.push(runTranslation(row));
        }
        if (row.sourceLang.toUpperCase() === 'EN' && row.transcription.length === 0) {
          row.transcriptionStatus = 'pending';
          requests.push(runTranscription(row));
        }
        await Promise.all(requests);
      }),
    );
    refetchAllPending.value = false;
  }

  async function saveTextEdit(row: TTranslation, draftText: string): Promise<void> {
    const text = draftText.trim();
    if (!text || text === row.text) {
      return;
    }
    row.text = text;
    row.transcription = '';
    row.translation = '';
    row.transcriptionStatus = 'pending';
    row.translationStatus = 'pending';
    row.status = 'pending';
    await update({ ...row });
    requestTranslation(row);
  }

  async function saveTranslationEdit(row: TTranslation, draftText: string): Promise<void> {
    row.translation = draftText.trim();
    await update({ ...row });
  }

  async function removeWord(row: TTranslation): Promise<void> {
    if (row.id === undefined) {
      return;
    }
    try {
      await remove(row.id);
      rows.value = rows.value.filter((item) => item.id !== row.id);
    } catch (e) {
      console.error(e);
    }
  }

  async function submit(): Promise<void> {
    const text = draft.value.trim();
    if (!text) {
      return;
    }
    draft.value = '';

    const page = currentPage.value;
    const existing = rows.value.find(
      (row) => row.page === page && row.text.toLowerCase() === text.toLowerCase(),
    );
    if (existing !== undefined && existing.id !== undefined) {
      (options.onExistingWord ?? revealRow)(existing.id);
      return;
    }

    const created = await add({
      bookId: currentBookId.value,
      page,
      text,
      sourceLang: sourceLang.value,
      targetLang: targetLang.value,
      transcription: '',
      translation: '',
      status: 'pending',
      transcriptionStatus: 'pending',
      translationStatus: 'pending',
      createdAt: Date.now(),
    });
    rows.value.push(created);
    const row = rows.value[rows.value.length - 1] as TTranslation;
    requestTranslation(row);
  }

  let debounceTimer: ReturnType<typeof setTimeout> | null = null;

  function submitNow(): void {
    if (debounceTimer !== null) {
      clearTimeout(debounceTimer);
      debounceTimer = null;
    }
    void submit();
  }

  function queueSubmit(): void {
    if (debounceTimer !== null) {
      clearTimeout(debounceTimer);
    }
    debounceTimer = setTimeout(submitNow, 4000);
  }

  function scrollToRow(id: number): void {
    void nextTick(() => {
      document
        .querySelector(`[data-row-id="${id}"]`)
        ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  }

  function scrollToStart(): void {
    const first = visibleRows.value[0];
    if (first?.id !== undefined) {
      scrollToRow(first.id);
    }
  }

  function scrollToEnd(): void {
    const last = visibleRows.value[visibleRows.value.length - 1];
    if (last?.id !== undefined) {
      scrollToRow(last.id);
    }
  }

  function revealRow(id: number): void {
    if (highlightTimer !== null) {
      clearTimeout(highlightTimer);
    }
    highlightId.value = id;
    scrollToRow(id);
    highlightTimer = setTimeout(() => {
      highlightId.value = null;
      highlightTimer = null;
    }, 1000);
  }

  function runSearch(): void {
    if (searchTimer !== null) {
      clearTimeout(searchTimer);
      searchTimer = null;
    }
    const query = searchQuery.value.trim().toLowerCase();
    if (!query) {
      searchMatches.value = new Set();
      return;
    }
    const matches = visibleRows.value
      .filter((row) => row.text.toLowerCase().includes(query))
      .map((row) => row.id)
      .filter((id): id is number => id !== undefined);
    searchMatches.value = new Set(matches);
    if (matches.length > 0) {
      scrollToRow(matches[0] as number);
    }
  }

  function queueSearch(): void {
    if (searchTimer !== null) {
      clearTimeout(searchTimer);
    }
    searchTimer = setTimeout(runSearch, 300);
  }

  async function reloadRows(): Promise<void> {
    try {
      rows.value = await getAll(currentBookId.value);
    } catch (e) {
      console.error(e);
    }
  }

  onMounted(async () => {
    await reloadRows();
    try {
      languages.value = await getLanguages();
    } catch (e) {
      console.error(e);
    }
  });

  watch(currentBookId, () => {
    void reloadRows();
  });

  onUnmounted(() => {
    if (debounceTimer !== null) {
      clearTimeout(debounceTimer);
      debounceTimer = null;
    }
    if (highlightTimer !== null) {
      clearTimeout(highlightTimer);
      highlightTimer = null;
    }
    if (searchTimer !== null) {
      clearTimeout(searchTimer);
      searchTimer = null;
    }
  });

  return {
    rows,
    visibleRows,
    pageScope,
    languages,
    sourceLang,
    targetLang,
    draft,
    submitNow,
    queueSubmit,
    highlightId,
    searchQuery,
    searchMatches,
    runSearch,
    queueSearch,
    scrollToStart,
    scrollToEnd,
    refetchAllPending,
    refetchAllEmpty,
    requestTranslation,
    retryField,
    retryAllFields,
    saveTextEdit,
    saveTranslationEdit,
    removeWord,
  };
}
