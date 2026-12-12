<template>
  <q-layout view="lHh Lpr lFf">
    <q-page-container>
      <q-page class="q-pa-md">
        <div class="dictionary-header">
          <q-btn
            round
            size="sm"
            icon="arrow_back"
            color="grey-4"
            text-color="grey-10"
            @click="goBack"
          >
            <q-tooltip>Назад</q-tooltip>
          </q-btn>
        </div>
        <div class="translator-wrap">
          <div class="translator-actions">
            <q-btn outline no-caps color="primary" class="action-btn" @click="triggerImport">
              Импорт
            </q-btn>
            <q-btn outline no-caps color="primary" class="action-btn" @click="exportJson">
              Экспорт
            </q-btn>
            <q-btn
              outline
              no-caps
              color="primary"
              class="action-btn"
              :disable="refetchAllPending"
              @click="refetchAllEmpty"
            >
              Повторно найти все слова
              <q-spinner-dots v-if="refetchAllPending" size="14px" class="q-ml-sm" />
            </q-btn>
            <q-btn
              outline
              no-caps
              color="negative"
              class="action-btn"
              @click="confirmClearDictionary"
            >
              Удалить словарь
            </q-btn>
            <input
              ref="fileInput"
              type="file"
              accept=".json,application/json"
              class="import-input"
              @change="onImportFileChange"
            />
          </div>
          <div class="translator-search">
            <q-input
              v-model="searchQuery"
              borderless
              dense
              clearable
              hide-bottom-space
              placeholder="Поиск слова…"
              @update:model-value="queueSearch"
              @keydown.enter.prevent="runSearch"
              @clear="runSearch"
            >
              <template #prepend>
                <q-icon name="search" size="18px" color="grey-6" />
              </template>
            </q-input>
          </div>
          <DictionaryTable :rows="rows" :highlight-id="highlightId" :search-matches="searchMatches">
            <template #header>
              <div class="translator-row translator-row--languages">
                <div class="translator-col">
                  <q-btn
                    v-if="!languagesExpanded"
                    flat
                    dense
                    no-caps
                    class="lang-toggle"
                    @click="languagesExpanded = true"
                  >
                    <q-icon name="translate" size="18px" class="q-mr-sm" />
                    <span>{{ sourceLangName }} → {{ targetLangName }}</span>
                    <q-icon name="expand_more" size="18px" />
                  </q-btn>
                  <div v-else class="lang-selects">
                    <q-select
                      v-model="sourceLang"
                      :options="languages"
                      option-value="language"
                      option-label="name"
                      emit-value
                      map-options
                      dense
                      borderless
                      hide-bottom-space
                      label="Источник"
                    />
                    <q-icon name="arrow_forward" size="18px" color="grey-6" />
                    <q-select
                      v-model="targetLang"
                      :options="languages"
                      option-value="language"
                      option-label="name"
                      emit-value
                      map-options
                      dense
                      borderless
                      hide-bottom-space
                      label="Перевод"
                    />
                    <q-btn
                      flat
                      dense
                      round
                      size="sm"
                      icon="close"
                      @click="languagesExpanded = false"
                    />
                  </div>
                </div>
                <div class="translator-col" />
                <div class="translator-col" />
              </div>
            </template>
            <DictionaryRows
              :rows="rows"
              :highlight-id="highlightId"
              :search-matches="searchMatches"
              @save-text="saveTextEdit"
              @save-translation="saveTranslationEdit"
              @remove="removeWord"
              @retry-field="retryField"
              @retry-all="retryAllFields"
            />
            <template #footer>
              <div class="translator-row">
                <div class="translator-col">
                  <q-input
                    v-model="draft"
                    borderless
                    dense
                    hide-bottom-space
                    maxlength="20"
                    placeholder="Введите слово…"
                    @keydown.enter.prevent="submitNow"
                    @blur="submitNow"
                    @update:model-value="queueSubmit"
                  />
                </div>
                <div class="translator-col" />
                <div class="translator-col" />
              </div>
            </template>
          </DictionaryTable>
        </div>
        <div class="sign">made by kks :)</div>
        <div class="word-counter">Слов: {{ wordCount }}</div>
        <div class="list-nav">
          <q-btn round size="sm" icon="arrow_upward" @click="scrollToStart">
            <q-tooltip>В начало списка</q-tooltip>
          </q-btn>
          <q-btn round size="sm" icon="arrow_downward" @click="scrollToEnd">
            <q-tooltip>В конец списка</q-tooltip>
          </q-btn>
        </div>
        <q-dialog v-model="importDialogVisible" @hide="onDialogHide">
          <q-card class="import-dialog">
            <q-card-section class="text-subtitle1">Импорт словаря</q-card-section>
            <q-card-actions align="around">
              <q-btn
                flat
                no-caps
                label="Объединить"
                color="primary"
                @click="confirmImport('merge')"
              />
              <q-btn
                flat
                no-caps
                label="Заменить"
                color="negative"
                @click="confirmImport('replace')"
              />
            </q-card-actions>
          </q-card>
        </q-dialog>
        <q-dialog v-model="clearDialogVisible">
          <q-card class="import-dialog">
            <q-card-section class="text-subtitle1">Удалить весь словарь?</q-card-section>
            <q-card-actions align="around">
              <q-btn flat no-caps label="Отмена" color="primary" v-close-popup />
              <q-btn
                flat
                no-caps
                label="Удалить"
                color="negative"
                v-close-popup
                @click="doClearDictionary"
              />
            </q-card-actions>
          </q-card>
        </q-dialog>
      </q-page>
    </q-page-container>
  </q-layout>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { useRouter } from 'vue-router';
import DictionaryTable from '@/components/DictionaryTable.vue';
import { useTranslationsDb, type TTranslation } from '@/composables/useTranslationsDb';
import { useDictionary } from '@/composables/useDictionary';

const props = defineProps<{ bookId: string }>();

const router = useRouter();

function goBack(): void {
  void router.push('/');
}

const { getAll, removeByBook, addMany } = useTranslationsDb();
const {
  rows,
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
  retryField,
  retryAllFields,
  saveTextEdit,
  saveTranslationEdit,
  removeWord,
} = useDictionary(props.bookId);

const languagesExpanded = ref(false);
const fileInput = ref<HTMLInputElement | null>(null);
const importDialogVisible = ref(false);
const clearDialogVisible = ref(false);
const pendingImport = ref<TDictionaryImportEntry[] | null>(null);

type TDictionaryImportEntry = {
  word: string;
  transcription: string;
  translation: string;
  page?: unknown;
};

const sourceLangName = computed(
  () =>
    languages.value.find((item) => item.language === sourceLang.value)?.name ?? sourceLang.value,
);
const targetLangName = computed(
  () =>
    languages.value.find((item) => item.language === targetLang.value)?.name ?? targetLang.value,
);
const wordCount = computed(() => rows.value.length);

function exportJson(): void {
  const data = rows.value
    .filter((row) => row.status !== 'pending')
    .map((row) => ({
      word: row.text,
      transcription: row.transcription,
      translation: row.translation,
      page: row.page,
    }));
  const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'dictionary.json';
  link.click();
  URL.revokeObjectURL(url);
}

function triggerImport(): void {
  fileInput.value?.click();
}

function isValidImportData(data: unknown): data is TDictionaryImportEntry[] {
  return (
    Array.isArray(data) &&
    data.length > 0 &&
    data.every(
      (entry) =>
        typeof entry === 'object' &&
        entry !== null &&
        typeof (entry as Record<string, unknown>).word === 'string' &&
        typeof (entry as Record<string, unknown>).transcription === 'string' &&
        typeof (entry as Record<string, unknown>).translation === 'string',
    )
  );
}

async function onImportFileChange(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file) {
    return;
  }
  try {
    const data: unknown = JSON.parse(await file.text());
    if (!isValidImportData(data)) {
      throw new Error('Invalid dictionary file');
    }
    pendingImport.value = data;
    importDialogVisible.value = true;
  } catch (e) {
    console.error(e);
  }
}

function onDialogHide(): void {
  pendingImport.value = null;
}

function confirmImport(mode: 'merge' | 'replace'): void {
  const entries = pendingImport.value;
  pendingImport.value = null;
  importDialogVisible.value = false;
  if (entries === null) {
    return;
  }
  void doImport(entries, mode);
}

async function doImport(
  entries: TDictionaryImportEntry[],
  mode: 'merge' | 'replace',
): Promise<void> {
  try {
    if (mode === 'replace') {
      await removeByBook(props.bookId);
    }
    const base = Date.now();
    const records: TTranslation[] = entries.map((entry, index) => ({
      bookId: props.bookId,
      page: typeof entry.page === 'number' ? entry.page : null,
      text: entry.word,
      sourceLang: sourceLang.value,
      targetLang: targetLang.value,
      transcription: entry.transcription,
      translation: entry.translation,
      status: 'done',
      transcriptionStatus: 'done',
      translationStatus: 'done',
      createdAt: base + index,
    }));
    await addMany(records);
    rows.value = await getAll(props.bookId);
    if (searchQuery.value.trim()) {
      runSearch();
    }
  } catch (e) {
    console.error(e);
  }
}

function confirmClearDictionary(): void {
  clearDialogVisible.value = true;
}

async function doClearDictionary(): Promise<void> {
  clearDialogVisible.value = false;
  try {
    await removeByBook(props.bookId);
    rows.value = [];
  } catch (e) {
    console.error(e);
  }
}
</script>

<style scoped lang="scss">
.dictionary-header {
  max-width: 760px;
  margin: 0 auto;
  display: flex;
  justify-content: flex-start;
}

.translator-wrap {
  max-width: 760px;
  margin: 24px auto 0;
}

.translator-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-bottom: 10px;
}

.action-btn {
  border-radius: 8px;
}

.translator-row {
  display: grid;
  grid-template-columns: minmax(0, 2fr) minmax(0, 1fr) minmax(0, 2fr);
  gap: 0;
  align-items: center;
  min-height: 44px;
  padding: 6px 12px;
  margin: 0 -12px;
  border-radius: 10px;
  border-bottom: 1px solid rgba(0, 0, 0, 0.05);
  transition: background-color 0.15s ease;

  &:hover {
    background-color: rgba(25, 118, 210, 0.03);
  }

  &:last-child {
    border-bottom: none;
  }
}

.translator-search {
  position: sticky;
  top: 8px;
  z-index: 10;
  padding: 4px 12px;
  margin-bottom: 10px;
  background: #fff;
  border: 1px solid rgba(25, 118, 210, 0.25);
  border-radius: 16px;
}

.translator-col {
  min-width: 0;
  overflow-wrap: break-word;
  font-size: 16px;
  line-height: 1.5;
  padding: 4px 16px;
  height: 100%;

  &:first-child {
    padding-left: 0;
  }

  &:last-child {
    padding-right: 0;
  }
}

.translator-col + .translator-col {
  border-left: 1px solid rgba(0, 0, 0, 0.08);
}

.lang-toggle {
  color: rgba(0, 0, 0, 0.6);
  border-radius: 20px;
  padding: 4px 12px;
  transition:
    background-color 0.15s ease,
    color 0.15s ease;

  &:hover {
    background-color: rgba(25, 118, 210, 0.08);
    color: var(--q-primary);
  }
}

.lang-selects {
  display: flex;
  align-items: center;
  gap: 8px;

  .q-select {
    flex: 1;
    min-width: 0;
  }
}

.import-input {
  display: none;
}

.import-dialog {
  min-width: 280px;
}
</style>
