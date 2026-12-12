<template>
  <div class="dictionary-table">
    <slot name="header" />
    <DictionaryRows
      :rows="rows"
      :highlight-id="highlightId ?? null"
      :search-matches="searchMatches ?? EMPTY_SEARCH_MATCHES"
      :readonly="readonly"
      @save-text="onSaveText"
      @save-translation="onSaveTranslation"
      @remove="onRemove"
      @retry-field="onRetryField"
      @retry-all="onRetryAll"
    />
    <slot name="footer" />
  </div>
</template>

<script setup lang="ts">
import DictionaryRows from '@/components/DictionaryRows.vue';
import type { TTranslation } from '@/composables/useTranslationsDb';
import type { TTranslationField } from '@/composables/useDictionary';

const EMPTY_SEARCH_MATCHES = new Set<number>();

defineProps<{
  rows: TTranslation[];
  highlightId?: number | null;
  searchMatches?: Set<number>;
  readonly?: boolean;
}>();

const emit = defineEmits<{
  (e: 'save-text', row: TTranslation, text: string): void;
  (e: 'save-translation', row: TTranslation, text: string): void;
  (e: 'remove', row: TTranslation): void;
  (e: 'retry-field', row: TTranslation, field: TTranslationField): void;
  (e: 'retry-all', row: TTranslation): void;
}>();

const onSaveText = (row: TTranslation, text: string): void => emit('save-text', row, text);
const onSaveTranslation = (row: TTranslation, text: string): void =>
  emit('save-translation', row, text);
const onRemove = (row: TTranslation): void => emit('remove', row);
const onRetryField = (row: TTranslation, field: TTranslationField): void =>
  emit('retry-field', row, field);
const onRetryAll = (row: TTranslation): void => emit('retry-all', row);
</script>

<style scoped lang="scss">
.dictionary-table {
  padding: 20px 28px;
  background: #fff;
  border-radius: 16px;
  box-shadow:
    0 8px 32px rgba(25, 35, 60, 0.06),
    0 1px 2px rgba(25, 35, 60, 0.04);
}
</style>
