<template>
  <div class="reader q-pa-md">
    <div class="reader-actions">
      <q-btn round size="sm" icon="arrow_back" @click="goBack">
        <q-tooltip>Назад</q-tooltip>
      </q-btn>
      <span v-if="bookName" class="reader-doc-name">{{ bookName }}</span>
    </div>
    <template v-if="pdfSource">
      <div class="reader-toolbar">
        <q-btn
          dense
          flat
          round
          size="sm"
          icon="chevron_left"
          :disable="currentPage <= 1"
          @click="goToPage(currentPage - 1)"
        >
          <q-tooltip>Предыдущая страница</q-tooltip>
        </q-btn>
        <q-input
          v-model.number="pageInput"
          dense
          borderless
          hide-bottom-space
          type="number"
          min="1"
          :max="numPages"
          class="page-input"
          @keydown.enter.prevent="submitPageInput"
          @blur="submitPageInput"
        />
        <span class="page-total">/ {{ numPages }}</span>
        <q-btn
          dense
          flat
          round
          size="sm"
          icon="chevron_right"
          :disable="numPages === 0 || currentPage >= numPages"
          @click="goToPage(currentPage + 1)"
        >
          <q-tooltip>Следующая страница</q-tooltip>
        </q-btn>
        <q-separator vertical inset class="toolbar-separator" />
        <q-btn
          dense
          flat
          round
          size="sm"
          icon="zoom_out"
          :disable="zoom <= MIN_ZOOM"
          @click="zoomOut"
        >
          <q-tooltip>Уменьшить</q-tooltip>
        </q-btn>
        <span class="zoom-indicator">{{ zoomPercent }}%</span>
        <q-btn
          dense
          flat
          round
          size="sm"
          icon="zoom_in"
          :disable="zoom >= MAX_ZOOM"
          @click="zoomIn"
        >
          <q-tooltip>Увеличить</q-tooltip>
        </q-btn>
        <q-btn
          dense
          flat
          round
          size="sm"
          icon="fit_screen"
          :disable="zoom === 1"
          @click="resetZoom"
        >
          <q-tooltip>Сбросить масштаб</q-tooltip>
        </q-btn>
      </div>
      <div ref="contentEl" class="reader-content">
        <div ref="viewerEl" class="document-viewer">
          <VuePdfEmbed
            :source="pdfSourceObject"
            :page="currentPage"
            :width="pageWidth"
            @loaded="onPdfLoaded"
            @rendered="onPdfRendered"
            @loading-failed="onLoadFailed"
            @rendering-failed="onRenderFailed"
          />
        </div>
        <div
          class="reader-splitter"
          :class="{ 'reader-splitter--active': splitterActive }"
          @mousedown.prevent="onSplitterDown"
        />
        <div class="reader-dictionary" :style="{ width: `${dictionaryWidth}px` }">
          <div class="dictionary-scope">
            <q-btn-toggle
              v-model="pageScope"
              dense
              no-caps
              unelevated
              toggle-color="primary"
              color="grey-3"
              text-color="grey-8"
              :options="scopeOptions"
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
          <DictionaryTable
            :rows="visibleRows"
            :highlight-id="highlightId"
            :search-matches="searchMatches"
            class="reader-dictionary-table"
            @save-text="saveTextEdit"
            @save-translation="saveTranslationEdit"
            @remove="removeWord"
            @retry-field="retryField"
            @retry-all="retryAllFields"
          >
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
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import VuePdfEmbed from 'vue-pdf-embed';
import DictionaryTable from '@/components/DictionaryTable.vue';
import { useDocumentDb } from '@/composables/useDocumentDb';
import { useDictionary, type TDictionaryPageScope } from '@/composables/useDictionary';

const MIN_ZOOM = 0.5;
const MAX_ZOOM = 3;
const ZOOM_STEP = 0.25;

const route = useRoute('/reader/[bookId]');
const router = useRouter();

const bookId = computed(() => String(route.params.bookId));

const { get } = useDocumentDb();

const viewerEl = ref<HTMLElement | null>(null);
const contentEl = ref<HTMLElement | null>(null);
const pdfSource = ref<string | null>(null);
const bookName = ref<string | null>(null);

const numPages = ref(0);
const currentPage = ref(1);
const pageInput = ref(1);
const zoom = ref(1);
const baseWidth = ref(600);
const pendingScrollRatio = ref<number | null>(null);

const {
  visibleRows,
  pageScope,
  draft,
  submitNow,
  queueSubmit,
  highlightId,
  searchQuery,
  searchMatches,
  runSearch,
  queueSearch,
  retryField,
  retryAllFields,
  saveTextEdit,
  saveTranslationEdit,
  removeWord,
} = useDictionary(bookId, { page: () => currentPage.value });

const scopeOptions = computed<{ label: string; value: TDictionaryPageScope }[]>(() => [
  { label: 'Все', value: 'all' },
  { label: `Стр. ${currentPage.value}`, value: 'page' },
]);

const MIN_DICTIONARY_WIDTH = 240;
const MIN_VIEWER_WIDTH = 320;

const dictionaryWidth = ref(400);
const splitterActive = ref(false);
let containerRect: DOMRect | null = null;
let dragRaf = 0;

let resizeObserver: ResizeObserver | null = null;

function readerStateKey(part: string): string {
  return `kkstranslator:reader:${part}:${bookId.value}`;
}

function readStoredNumber(key: string): number | null {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) {
      return null;
    }
    const value = Number(raw);
    return Number.isFinite(value) ? value : null;
  } catch (e) {
    console.error(e);
    return null;
  }
}

function storeNumber(key: string, value: number): void {
  try {
    localStorage.setItem(key, String(value));
  } catch (e) {
    console.error(e);
  }
}

const zoomPercent = computed(() => Math.round(zoom.value * 100));
const pageWidth = computed(() => Math.max(1, Math.round(baseWidth.value * zoom.value)));
const WASM_URL = `${import.meta.env.BASE_URL}pdfjs/wasm/`;
const pdfSourceObject = computed(() =>
  pdfSource.value ? { url: pdfSource.value, wasmUrl: WASM_URL } : null,
);

function goBack(): void {
  void router.push('/');
}

function setPdf(blob: Blob, name: string): void {
  revokePdf();
  pdfSource.value = URL.createObjectURL(blob);
  bookName.value = name;
}

function revokePdf(): void {
  if (pdfSource.value) {
    URL.revokeObjectURL(pdfSource.value);
    pdfSource.value = null;
  }
}

function onPdfLoaded(doc: { numPages: number }): void {
  numPages.value = doc.numPages;
  const stored = readStoredNumber(readerStateKey('page'));
  if (stored !== null) {
    const clamped = Math.min(Math.max(Math.round(stored), 1), doc.numPages);
    currentPage.value = clamped;
    pageInput.value = clamped;
  }
}

function onLoadFailed(e: Error): void {
  console.error('PDF loading failed:', e);
}

function onRenderFailed(e: Error): void {
  console.error('PDF rendering failed:', e);
}

function onPdfRendered(): void {
  if (pendingScrollRatio.value !== null) {
    const ratio = pendingScrollRatio.value;
    pendingScrollRatio.value = null;
    void nextTick(() => {
      const viewer = viewerEl.value;
      if (viewer) {
        viewer.scrollTop = (viewer.scrollHeight - viewer.clientHeight) * ratio;
      }
    });
  }
}

function goToPage(page: number): void {
  const clamped = Math.min(Math.max(page, 1), Math.max(numPages.value, 1));
  currentPage.value = clamped;
  pageInput.value = clamped;
  storeNumber(readerStateKey('page'), clamped);
}

function submitPageInput(): void {
  goToPage(pageInput.value);
}

function zoomIn(): void {
  zoom.value = Math.min(zoom.value + ZOOM_STEP, MAX_ZOOM);
  storeNumber(readerStateKey('zoom'), zoom.value);
}

function zoomOut(): void {
  zoom.value = Math.max(zoom.value - ZOOM_STEP, MIN_ZOOM);
  storeNumber(readerStateKey('zoom'), zoom.value);
}

function resetZoom(): void {
  zoom.value = 1;
  storeNumber(readerStateKey('zoom'), zoom.value);
}

function onSplitterDown(event: MouseEvent): void {
  const content = contentEl.value;
  if (!content) {
    return;
  }
  containerRect = content.getBoundingClientRect();
  splitterActive.value = true;
  document.body.style.userSelect = 'none';
  window.addEventListener('mousemove', onSplitterMove);
  window.addEventListener('mouseup', onSplitterUp);
  onSplitterMove(event);
}

function onSplitterMove(event: MouseEvent): void {
  if (containerRect === null || dragRaf) {
    return;
  }
  const clientX = event.clientX;
  dragRaf = requestAnimationFrame(() => {
    dragRaf = 0;
    if (containerRect === null) {
      return;
    }
    const maxWidth = containerRect.width - MIN_VIEWER_WIDTH;
    dictionaryWidth.value = Math.min(
      Math.max(containerRect.right - clientX, MIN_DICTIONARY_WIDTH),
      maxWidth,
    );
  });
}

function onSplitterUp(): void {
  splitterActive.value = false;
  document.body.style.userSelect = '';
  window.removeEventListener('mousemove', onSplitterMove);
  window.removeEventListener('mouseup', onSplitterUp);
  if (dragRaf) {
    cancelAnimationFrame(dragRaf);
    dragRaf = 0;
  }
  containerRect = null;
  storeNumber(readerStateKey('split'), dictionaryWidth.value);
}

watch(pdfSource, (value) => {
  if (value) {
    numPages.value = 0;
    currentPage.value = 1;
    pageInput.value = 1;
    void nextTick(() => {
      if (viewerEl.value) {
        resizeObserver?.observe(viewerEl.value);
      }
    });
  }
});

watch(zoom, () => {
  const viewer = viewerEl.value;
  pendingScrollRatio.value = viewer
    ? viewer.scrollTop / Math.max(1, viewer.scrollHeight - viewer.clientHeight)
    : null;
});

async function loadBook(): Promise<void> {
  try {
    const book = await get(bookId.value);
    if (!book) {
      void router.replace('/');
      return;
    }
    setPdf(book.data, book.displayName);
  } catch (e) {
    console.error(e);
  }
}

onMounted(() => {
  const storedSplit = readStoredNumber(readerStateKey('split'));
  if (storedSplit !== null) {
    dictionaryWidth.value = Math.max(storedSplit, MIN_DICTIONARY_WIDTH);
  }
  const storedZoom = readStoredNumber(readerStateKey('zoom'));
  if (storedZoom !== null) {
    zoom.value = Math.min(Math.max(storedZoom, MIN_ZOOM), MAX_ZOOM);
  }
  resizeObserver = new ResizeObserver((entries) => {
    const entry = entries[0];
    if (entry) {
      baseWidth.value = entry.contentRect.width;
    }
  });
  if (viewerEl.value) {
    resizeObserver.observe(viewerEl.value);
  }
  void loadBook();
});

onUnmounted(() => {
  onSplitterUp();
  resizeObserver?.disconnect();
  resizeObserver = null;
  revokePdf();
});
</script>

<style scoped>
.reader {
  display: flex;
  flex-direction: column;
  height: 100vh;
  height: 100dvh;
}

.reader-actions {
  flex-shrink: 0;
  max-width: fit-content;
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 8px 16px;
  margin-bottom: 16px;
  background: #fff;
  border-radius: 16px;
  box-shadow:
    0 8px 32px rgba(25, 35, 60, 0.12),
    0 2px 6px rgba(25, 35, 60, 0.08);
}

.reader-doc-name {
  color: rgba(0, 0, 0, 0.7);
  font-size: 14px;
}

.reader-toolbar {
  flex-shrink: 0;
  max-width: fit-content;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  margin-bottom: 16px;
  background: #fff;
  border-radius: 16px;
  box-shadow:
    0 8px 32px rgba(25, 35, 60, 0.12),
    0 2px 6px rgba(25, 35, 60, 0.08);
}

.page-input {
  width: 56px;
}

.page-input :deep(input) {
  text-align: center;
}

.page-input :deep(input::-webkit-outer-spin-button),
.page-input :deep(input::-webkit-inner-spin-button) {
  appearance: none;
  margin: 0;
}

.page-total {
  color: rgba(0, 0, 0, 0.6);
  font-size: 14px;
  white-space: nowrap;
}

.toolbar-separator {
  height: 20px;
  margin: 0 4px;
}

.zoom-indicator {
  min-width: 44px;
  text-align: center;
  color: rgba(0, 0, 0, 0.7);
  font-size: 14px;
  user-select: none;
}

.reader-content {
  display: flex;
  gap: 15px;
  align-items: stretch;
  flex: 1 1 auto;
  min-height: 0;
}

.reader-splitter {
  flex: 0 0 6px;
  align-self: stretch;
  cursor: col-resize;
  border-radius: 3px;
  transition: background-color 0.15s ease;
}

.reader-splitter:hover,
.reader-splitter--active {
  background-color: rgba(25, 118, 210, 0.25);
}

.document-viewer {
  flex: 1;
  min-width: 0;
  overflow: auto;
  padding: 16px;
  background: #fff;
  border-radius: 16px;
  box-shadow:
    0 8px 32px rgba(25, 35, 60, 0.12),
    0 2px 6px rgba(25, 35, 60, 0.08);
}

.reader-dictionary {
  border-radius: 16px;
  box-shadow: 0 8px 32px rgba(25, 35, 60, 0.12), 0 2px 6px rgba(25, 35, 60, 0.08);
  flex-shrink: 0;
  overflow-y: auto;
  padding: 16px;
}

.dictionary-scope {
  margin-bottom: 8px;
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

.reader-dictionary-table {
  margin-bottom: 8px;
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

  &:last-child {
    border-bottom: none;
  }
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
</style>
