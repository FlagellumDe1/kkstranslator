<template>
  <NavMenu />
  <div class="reader q-pa-md">
    <div class="reader-actions">
      <q-btn outline no-caps color="primary" class="action-btn" @click="triggerUpload">
        Загрузить документ
      </q-btn>
      <span v-if="documentName" class="reader-doc-name">{{ documentName }}</span>
      <q-btn
        v-if="documentName"
        round
        size="sm"
        icon="delete"
        color="negative"
        @click="removeDocument"
      />
      <input
        ref="fileInput"
        type="file"
        accept="application/pdf,.pdf"
        class="import-input"
        @change="onFileChange"
      />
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
        <q-btn dense flat round size="sm" icon="zoom_out" :disable="zoom <= MIN_ZOOM" @click="zoomOut">
          <q-tooltip>Уменьшить</q-tooltip>
        </q-btn>
        <span class="zoom-indicator">{{ zoomPercent }}%</span>
        <q-btn dense flat round size="sm" icon="zoom_in" :disable="zoom >= MAX_ZOOM" @click="zoomIn">
          <q-tooltip>Увеличить</q-tooltip>
        </q-btn>
        <q-btn dense flat round size="sm" icon="fit_screen" :disable="zoom === 1" @click="resetZoom">
          <q-tooltip>Сбросить масштаб</q-tooltip>
        </q-btn>
      </div>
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
    </template>
  </div>
</template>

<script setup lang="ts">
  import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue';
  import VuePdfEmbed from 'vue-pdf-embed';
  import NavMenu from '@/components/NavMenu.vue';
  import { useDocumentDb } from '@/composables/useDocumentDb';

  const MIN_ZOOM = 0.5;
  const MAX_ZOOM = 3;
  const ZOOM_STEP = 0.25;

  const { get, save, remove } = useDocumentDb();

  const fileInput = ref<HTMLInputElement | null>(null);
  const viewerEl = ref<HTMLElement | null>(null);
  const pdfSource = ref<string | null>(null);
  const documentName = ref<string | null>(null);

  const numPages = ref(0);
  const currentPage = ref(1);
  const pageInput = ref(1);
  const zoom = ref(1);
  const baseWidth = ref(600);
  const pendingScrollRatio = ref<number | null>(null);

  let resizeObserver: ResizeObserver | null = null;

  const zoomPercent = computed(() => Math.round(zoom.value * 100));
  const pageWidth = computed(() => Math.max(1, Math.round(baseWidth.value * zoom.value)));
  const WASM_URL = `${import.meta.env.BASE_URL}pdfjs/wasm/`;
  const pdfSourceObject = computed(() =>
    pdfSource.value ? { url: pdfSource.value, wasmUrl: WASM_URL } : null,
  );

  function triggerUpload(): void {
    fileInput.value?.click();
  }

  function setPdf(blob: Blob, name: string): void {
    revokePdf();
    pdfSource.value = URL.createObjectURL(blob);
    documentName.value = name;
  }

  function revokePdf(): void {
    if (pdfSource.value) {
      URL.revokeObjectURL(pdfSource.value);
      pdfSource.value = null;
    }
  }

  async function onFileChange(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) {
      return;
    }
    try {
      await save(file.name, file);
      setPdf(file, file.name);
    } catch (e) {
      console.error(e);
    }
  }

  async function removeDocument(): Promise<void> {
    try {
      await remove();
      revokePdf();
      documentName.value = null;
      numPages.value = 0;
      currentPage.value = 1;
      pageInput.value = 1;
      zoom.value = 1;
    } catch (e) {
      console.error(e);
    }
  }

  function onPdfLoaded(doc: { numPages: number }): void {
    numPages.value = doc.numPages;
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
  }

  function submitPageInput(): void {
    goToPage(pageInput.value);
  }

  function zoomIn(): void {
    zoom.value = Math.min(zoom.value + ZOOM_STEP, MAX_ZOOM);
  }

  function zoomOut(): void {
    zoom.value = Math.max(zoom.value - ZOOM_STEP, MIN_ZOOM);
  }

  function resetZoom(): void {
    zoom.value = 1;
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

  onMounted(async () => {
    resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (entry) {
        baseWidth.value = entry.contentRect.width;
      }
    });
    if (viewerEl.value) {
      resizeObserver.observe(viewerEl.value);
    }    try {
      const doc = await get();
      if (doc) {
        setPdf(doc.data, doc.name);
      }
    } catch (e) {
      console.error(e);
    }
  });

  onUnmounted(() => {
    resizeObserver?.disconnect();
    resizeObserver = null;
    revokePdf();
  });
</script>

<style scoped>
  .reader-actions {
    display: flex;
    align-items: center;
    gap: 12px;
    margin-bottom: 16px;
  }

  .reader-doc-name {
    color: rgba(0, 0, 0, 0.7);
    font-size: 14px;
  }

  .import-input {
    display: none;
  }

  .reader-toolbar {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-bottom: 8px;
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

  .document-viewer {
    width: 60%;
    height: calc(100vh - 175px);
    overflow: auto;
    background: #525659;
    border-radius: 4px;
  }
</style>
