<template>
  <q-layout view="lHh Lpr lFf">
    <q-page-container>
      <q-page class="q-pa-md">
        <NavMenu />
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
          <div class="translator">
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

            <div
              v-for="row in rows"
              :key="row.id"
              class="translator-row"
              :class="{
                'translator-row--highlight':
                  row.id === highlightId || (row.id !== undefined && searchMatches.has(row.id)),
              }"
              :data-row-id="row.id"
            >
              <div class="translator-col">
                <q-input
                  v-if="isEditing(row, 'text')"
                  v-model="editDraft"
                  data-editing="true"
                  borderless
                  dense
                  hide-bottom-space
                  @keydown.enter.prevent="saveTextEdit(row)"
                  @keydown.esc="cancelEdit"
                  @blur="cancelEdit"
                />
                <template v-else>
                  {{ row.text }}
                  <q-btn
                    v-if="row.status !== 'pending' && row.id !== undefined"
                    flat
                    dense
                    round
                    size="sm"
                    icon="edit"
                    class="edit-btn delete-btn"
                    @click="startEdit(row, 'text')"
                  >
                    <q-tooltip>Изменить слово</q-tooltip>
                  </q-btn>
                  <q-btn
                    v-if="canDelete(row)"
                    flat
                    dense
                    round
                    size="sm"
                    icon="delete"
                    class="edit-btn delete-btn"
                    @click="removeWord(row)"
                  >
                    <q-tooltip>Удалить слово</q-tooltip>
                  </q-btn>
                  <q-btn
                    v-if="row.status !== 'pending' && row.id !== undefined"
                    flat
                    dense
                    round
                    size="sm"
                    icon="refresh"
                    class="edit-btn delete-btn"
                    @click="retryAllFields(row)"
                  >
                    <q-tooltip>Запросить перевод и транскрипцию заново</q-tooltip>
                  </q-btn>
                </template>
              </div>
              <div class="translator-col translator-col--transcription">
                <q-spinner-dots
                  v-if="row.transcriptionStatus === 'pending'"
                  size="20px"
                  color="grey-6"
                />
                <q-btn
                  v-else-if="row.transcriptionStatus === 'error'"
                  flat
                  dense
                  round
                  size="sm"
                  icon="error_outline"
                  color="negative"
                  class="delete-btn"
                  @click="retryField(row, 'transcription')"
                >
                  <q-tooltip>Не удалось получить транскрипцию — нажмите, чтобы повторить</q-tooltip>
                </q-btn>
                <template v-else>{{ row.transcription.length ? row.transcription : '-' }}</template>
              </div>
              <div class="translator-col translator-col--translation">
                <q-input
                  v-if="isEditing(row, 'translation')"
                  v-model="editDraft"
                  data-editing="true"
                  borderless
                  dense
                  hide-bottom-space
                  @keydown.enter.prevent="saveTranslationEdit(row)"
                  @keydown.esc="cancelEdit"
                  @blur="cancelEdit"
                />
                <q-spinner-dots
                  v-else-if="row.translationStatus === 'pending'"
                  size="20px"
                  color="grey-6"
                />
                <q-btn
                  v-else-if="row.translationStatus === 'error'"
                  flat
                  dense
                  round
                  size="sm"
                  icon="error_outline"
                  color="negative"
                  class="delete-btn"
                  @click="retryField(row, 'translation')"
                >
                  <q-tooltip>Не удалось выполнить перевод — нажмите, чтобы повторить</q-tooltip>
                </q-btn>
                <template v-else>
                  {{ row.translation }}
                  <q-btn
                    v-if="row.id !== undefined"
                    flat
                    dense
                    round
                    size="sm"
                    icon="edit"
                    class="edit-btn delete-btn"
                    @click="startEdit(row, 'translation')"
                  >
                    <q-tooltip>Изменить перевод</q-tooltip>
                  </q-btn>
                  <q-btn
                    v-if="canDelete(row)"
                    flat
                    dense
                    round
                    size="sm"
                    icon="delete"
                    class="edit-btn delete-btn"
                    @click="removeWord(row)"
                  >
                    <q-tooltip>Удалить слово</q-tooltip>
                  </q-btn>
                </template>
              </div>
            </div>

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
          </div>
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
import { computed, nextTick, onMounted, onUnmounted, ref } from 'vue';
import { useQuasar } from 'quasar';
import NavMenu from '@/components/NavMenu.vue';
import { getLanguages, getPhonetics, translate, type TLanguage } from '@/api/translator';
import {
  useTranslationsDb,
  type TTranslation,
  type TTranslationStatus,
} from '@/composables/useTranslationsDb';

const $q = useQuasar();
const { getAll, add, update, remove, clearAll, addMany } = useTranslationsDb();

const languages = ref<TLanguage[]>([]);
const sourceLang = ref('EN');
const targetLang = ref('RU');
const languagesExpanded = ref(false);
const draft = ref('');
const rows = ref<TTranslation[]>([]);
const editing = ref<{ id: number; field: 'text' | 'translation' } | null>(null);
const editDraft = ref('');
const highlightId = ref<number | null>(null);
let highlightTimer: ReturnType<typeof setTimeout> | null = null;
const searchQuery = ref('');
const searchMatches = ref<Set<number>>(new Set());
let searchTimer: ReturnType<typeof setTimeout> | null = null;
const fileInput = ref<HTMLInputElement | null>(null);
const importDialogVisible = ref(false);
const clearDialogVisible = ref(false);
const pendingImport = ref<TDictionaryImportEntry[] | null>(null);

type TDictionaryImportEntry = {
  word: string;
  transcription: string;
  translation: string;
};

type TTranslationField = 'transcription' | 'translation';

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
      await clearAll();
    }
    const base = Date.now();
    const records: TTranslation[] = entries.map((entry, index) => ({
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
    rows.value = await getAll();
    if (searchQuery.value.trim()) {
      runSearch();
    }
  } catch (e) {
    console.error(e);
  }
}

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
  row.status = deriveRowStatus(row);
  await update({ ...row });
}

async function runTranslation(row: TTranslation): Promise<void> {
  try {
    row.translation = await translate(row.text, row.sourceLang, row.targetLang);
    row.translationStatus = 'done';
  } catch (e) {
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
  try {
    row.transcription = await getPhonetics(row.text);
    row.transcriptionStatus = 'done';
  } catch (e) {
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

async function submit(): Promise<void> {
  const text = draft.value.trim();
  if (!text) {
    return;
  }
  draft.value = '';

  const existing = rows.value.find((row) => row.text.toLowerCase() === text.toLowerCase());
  if (existing !== undefined && existing.id !== undefined) {
    revealRow(existing.id);
    return;
  }

  const created = await add({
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

function scrollToRow(id: number): void {
  void nextTick(() => {
    document
      .querySelector(`[data-row-id="${id}"]`)
      ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  });
}

function scrollToStart(): void {
  const first = rows.value[0];
  if (first?.id !== undefined) {
    scrollToRow(first.id);
  }
}

function scrollToEnd(): void {
  const last = rows.value[rows.value.length - 1];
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
  const matches = rows.value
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

function isEditing(row: TTranslation, field: 'text' | 'translation'): boolean {
  const current = editing.value;
  if (current === null || current.id !== row.id) {
    return false;
  }
  return current.field === field;
}

function startEdit(row: TTranslation, field: 'text' | 'translation'): void {
  if (row.id === undefined || row.status === 'pending') {
    return;
  }
  editing.value = { id: row.id, field };
  editDraft.value = field === 'text' ? row.text : row.translation;
  void nextTick(() => {
    const input = document.querySelector<HTMLInputElement>('[data-editing="true"] input');
    input?.focus();
  });
}

function cancelEdit(): void {
  editing.value = null;
}

async function saveTextEdit(row: TTranslation): Promise<void> {
  if (editing.value?.field !== 'text') {
    return;
  }
  const text = editDraft.value.trim();
  editing.value = null;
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

async function saveTranslationEdit(row: TTranslation): Promise<void> {
  if (editing.value?.field !== 'translation') {
    return;
  }
  editing.value = null;
  row.translation = editDraft.value.trim();
  await update({ ...row });
}

function canDelete(row: TTranslation): boolean {
  return row.id !== undefined && row.status !== 'pending';
}

async function removeWord(row: TTranslation): Promise<void> {
  if (!canDelete(row)) {
    return;
  }
  try {
    await remove(row.id as number);
    rows.value = rows.value.filter((item) => item.id !== row.id);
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
    await clearAll();
    rows.value = [];
  } catch (e) {
    console.error(e);
  }
}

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

onMounted(async () => {
  try {
    rows.value = await getAll();
  } catch (e) {
    console.error(e);
  }
  try {
    languages.value = await getLanguages();
  } catch (e) {
    console.error(e);
  }
});
</script>

<style scoped lang="scss">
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

.translator {
  padding: 20px 28px;
  background: #fff;
  border-radius: 16px;
  box-shadow:
    0 8px 32px rgba(25, 35, 60, 0.06),
    0 1px 2px rgba(25, 35, 60, 0.04);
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

.translator-row--highlight {
  background-color: rgba(255, 196, 0, 0.35);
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
  box-shadow:
    0 8px 32px rgba(25, 35, 60, 0.12),
    0 2px 6px rgba(25, 35, 60, 0.08);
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

.edit-btn {
  opacity: 0;
  transition:
    opacity 0.15s ease,
    color 0.15s ease;

  &:hover {
    color: var(--q-primary);
  }
}

.delete-btn:hover {
  color: var(--q-negative);
}

.translator-row:hover .edit-btn {
  opacity: 1;
}

.translator-col--transcription {
  color: rgba(0, 0, 0, 0.45);
  font-style: italic;
  font-size: 15px;
  text-align: center;
}

.translator-col--translation {
  font-weight: 500;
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
