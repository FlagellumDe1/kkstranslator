<template>
  <q-layout>
    <q-page-container>
      <q-page class="q-pa-md">
        <div class="books-layout">
          <div class="books-list-col">
            <q-list class="books-list no-padding" bordered separator padding>
              <q-item
                v-for="book in books"
                :key="book.id"
                clickable
                v-ripple
                :active="selectedId === book.id"
                active-class="books-list-item--active"
                @click="selectBook(book.id)"
              >
                <q-item-section>
                  <q-item-label class="books-list-item-label">
                    {{ book.displayName }}
                  </q-item-label>
                </q-item-section>
              </q-item>
            </q-list>
            <q-btn
              outline
              no-caps
              color="primary"
              class="books-add-btn"
              icon="add"
              label="Добавить книгу"
              @click="triggerAdd"
            />
            <input
              ref="fileInput"
              type="file"
              accept="application/pdf,.pdf"
              class="import-input"
              @change="onFileChange"
            />
          </div>
          <div class="books-info-col">
            <template v-if="selectedBook">
              <div class="books-file-name">{{ selectedBook.fileName }}</div>
              <div class="books-display-name">{{ selectedBook.displayName }}</div>
              <div class="books-info-actions">
                <q-btn outline no-caps color="primary" class="action-btn" @click="openDictionary">
                  Словарь
                </q-btn>
                <q-btn outline no-caps color="primary" class="action-btn" @click="openReader">
                  Читать
                </q-btn>
                <q-btn outline no-caps color="primary" class="action-btn" @click="openRename">
                  Переименовать
                </q-btn>
                <q-btn outline no-caps color="negative" class="action-btn" @click="openDelete">
                  Удалить
                </q-btn>
              </div>
            </template>
            <template v-else>
              <div class="books-empty">Добавьте книгу чтобы начать работу</div>
            </template>
          </div>
        </div>
        <q-dialog v-model="renameDialogVisible">
          <q-card class="books-dialog">
            <q-card-section class="text-subtitle1">Переименовать книгу</q-card-section>
            <q-card-section>
              <q-input
                v-model="renameDraft"
                dense
                outlined
                autofocus
                maxlength="200"
                label="Название"
                @keydown.enter.prevent="confirmRename"
              />
            </q-card-section>
            <q-card-actions align="around">
              <q-btn flat no-caps label="Отмена" color="primary" v-close-popup />
              <q-btn
                flat
                no-caps
                label="Сохранить"
                color="primary"
                v-close-popup
                @click="confirmRename"
              />
            </q-card-actions>
          </q-card>
        </q-dialog>
        <q-dialog v-model="deleteDialogVisible">
          <q-card class="books-dialog">
            <q-card-section class="text-subtitle1"> Удалить книгу и её словарь? </q-card-section>
            <q-card-actions align="around">
              <q-btn flat no-caps label="Отмена" color="primary" v-close-popup />
              <q-btn
                flat
                no-caps
                label="Удалить"
                color="negative"
                v-close-popup
                @click="confirmDelete"
              />
            </q-card-actions>
          </q-card>
        </q-dialog>
      </q-page>
    </q-page-container>
  </q-layout>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { useDocumentDb, type TBook } from '@/composables/useDocumentDb';
import { useTranslationsDb } from '@/composables/useTranslationsDb';

const router = useRouter();

const { getAll, add, rename, remove } = useDocumentDb();
const { removeByBook } = useTranslationsDb();

const books = ref<TBook[]>([]);
const selectedId = ref<string | null>(null);
const fileInput = ref<HTMLInputElement | null>(null);
const renameDialogVisible = ref(false);
const renameDraft = ref('');
const deleteDialogVisible = ref(false);

const selectedBook = computed(
  () => books.value.find((book) => book.id === selectedId.value) ?? null,
);

async function refresh(): Promise<void> {
  try {
    books.value = await getAll();
    const firstBook = books.value[0];
    if (selectedBook.value === null && firstBook) {
      selectedId.value = firstBook.id;
    }
  } catch (e) {
    console.error(e);
  }
}

function selectBook(id: string): void {
  selectedId.value = id;
}

function triggerAdd(): void {
  fileInput.value?.click();
}

async function onFileChange(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file) {
    return;
  }
  try {
    const created = await add(file.name, file);
    await refresh();
    selectedId.value = created.id;
  } catch (e) {
    console.error(e);
  }
}

function openDictionary(): void {
  if (selectedId.value) {
    void router.push(`/dictionary/${selectedId.value}`);
  }
}

function openReader(): void {
  if (selectedId.value) {
    void router.push(`/reader/${selectedId.value}`);
  }
}

function openRename(): void {
  if (!selectedBook.value) {
    return;
  }
  renameDraft.value = selectedBook.value.displayName;
  renameDialogVisible.value = true;
}

async function confirmRename(): Promise<void> {
  const book = selectedBook.value;
  const name = renameDraft.value.trim();
  if (!book || !name || name === book.displayName) {
    return;
  }
  try {
    await rename(book.id, name);
    await refresh();
  } catch (e) {
    console.error(e);
  }
}

function openDelete(): void {
  if (!selectedBook.value) {
    return;
  }
  deleteDialogVisible.value = true;
}

async function confirmDelete(): Promise<void> {
  const book = selectedBook.value;
  if (!book) {
    return;
  }
  try {
    await remove(book.id);
    await removeByBook(book.id);
    await refresh();
  } catch (e) {
    console.error(e);
  }
}

onMounted(() => {
  void refresh();
});
</script>

<style scoped lang="scss">
.books-layout {
  display: flex;
  gap: 24px;
  align-items: flex-start;
  max-width: 1024px;
  margin: 24px auto 0;
}

.books-list-col {
  flex: 0 0 20%;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.books-list {
  background: #fff;
  border-radius: 12px;
  overflow: hidden;
}

.books-info-col {
  flex: 1 1 80%;
  min-width: 0;
  padding: 16px;
  background: #fff;
  border: 1px solid rgba(0, 0, 0, 0.08);
  border-radius: 12px;
}

.books-empty {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 200px;
  font-size: 16px;
  color: rgba(0, 0, 0, 0.54);
  text-align: center;
}

.books-list :deep(.q-item__section) {
  min-width: 0;
}

.books-list-item-label {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.books-file-name {
  overflow-wrap: anywhere;
  font-size: 15px;
  color: rgba(0, 0, 0, 0.72);
  margin-bottom: 4px;
}

.books-display-name {
  overflow-wrap: anywhere;
  font-size: 20px;
  font-weight: 600;
  margin-bottom: 16px;
}

.books-info-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.action-btn {
  border-radius: 8px;
}

.books-add-btn {
  align-self: stretch;
  border-radius: 8px;
}

.import-input {
  display: none;
}

.books-dialog {
  min-width: 280px;
}
</style>
