<template>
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
        @keydown.enter.prevent="onSaveText(row)"
        @keydown.esc="cancelEdit"
        @blur="cancelEdit"
      />
      <template v-else>
        {{ row.text }}
        <q-btn
          v-if="!readonly && row.status !== 'pending' && row.id !== undefined"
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
          v-if="!readonly && canDelete(row)"
          flat
          dense
          round
          size="sm"
          icon="delete"
          class="edit-btn delete-btn"
          @click="emitRemove(row)"
        >
          <q-tooltip>Удалить слово</q-tooltip>
        </q-btn>
        <q-btn
          v-if="!readonly && row.status !== 'pending' && row.id !== undefined"
          flat
          dense
          round
          size="sm"
          icon="refresh"
          class="edit-btn delete-btn"
          @click="emitRetryAll(row)"
        >
          <q-tooltip>Запросить перевод и транскрипцию заново</q-tooltip>
        </q-btn>
      </template>
    </div>
    <div class="translator-col translator-col--transcription">
      <q-spinner-dots v-if="row.transcriptionStatus === 'pending'" size="20px" color="grey-6" />
      <q-btn
        v-else-if="!readonly && row.transcriptionStatus === 'error'"
        flat
        dense
        round
        size="sm"
        icon="error_outline"
        color="negative"
        class="delete-btn"
        @click="emitRetryField(row, 'transcription')"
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
        @keydown.enter.prevent="onSaveTranslation(row)"
        @keydown.esc="cancelEdit"
        @blur="cancelEdit"
      />
      <q-spinner-dots v-else-if="row.translationStatus === 'pending'" size="20px" color="grey-6" />
      <q-btn
        v-else-if="!readonly && row.translationStatus === 'error'"
        flat
        dense
        round
        size="sm"
        icon="error_outline"
        color="negative"
        class="delete-btn"
        @click="emitRetryField(row, 'translation')"
      >
        <q-tooltip>Не удалось выполнить перевод — нажмите, чтобы повторить</q-tooltip>
      </q-btn>
      <template v-else>
        {{ row.translation || (readonly ? '-' : '') }}
        <q-btn
          v-if="!readonly && row.id !== undefined"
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
          v-if="!readonly && canDelete(row)"
          flat
          dense
          round
          size="sm"
          icon="delete"
          class="edit-btn delete-btn"
          @click="emitRemove(row)"
        >
          <q-tooltip>Удалить слово</q-tooltip>
        </q-btn>
      </template>
    </div>
  </div>
</template>

<script setup lang="ts">
import { nextTick, ref } from 'vue';
import { type TTranslation } from '@/composables/useTranslationsDb';

type TTranslationField = 'transcription' | 'translation';

defineProps<{
  rows: TTranslation[];
  highlightId: number | null;
  searchMatches: Set<number>;
  readonly?: boolean;
}>();

const emit = defineEmits<{
  (e: 'save-text', row: TTranslation, text: string): void;
  (e: 'save-translation', row: TTranslation, text: string): void;
  (e: 'remove', row: TTranslation): void;
  (e: 'retry-field', row: TTranslation, field: TTranslationField): void;
  (e: 'retry-all', row: TTranslation): void;
}>();

const editing = ref<{ id: number; field: 'text' | 'translation' } | null>(null);
const editDraft = ref('');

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

function onSaveText(row: TTranslation): void {
  const text = editDraft.value.trim();
  editing.value = null;
  emit('save-text', row, text);
}

function onSaveTranslation(row: TTranslation): void {
  const text = editDraft.value.trim();
  editing.value = null;
  emit('save-translation', row, text);
}

function emitRemove(row: TTranslation): void {
  emit('remove', row);
}

function emitRetryField(row: TTranslation, field: TTranslationField): void {
  emit('retry-field', row, field);
}

function emitRetryAll(row: TTranslation): void {
  emit('retry-all', row);
}

function canDelete(row: TTranslation): boolean {
  return row.id !== undefined && row.status !== 'pending';
}
</script>

<style scoped lang="scss">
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
}

.translator-row--highlight {
  background-color: rgba(255, 196, 0, 0.35);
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
</style>
