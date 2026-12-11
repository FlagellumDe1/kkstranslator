<template>
  <q-btn-dropdown flat dense round unelevated icon="menu" class="nav-menu" :menu-offset="[4, 4]">
    <q-list dense padding style="min-width: 150px">
      <q-item
        v-for="item in items"
        :key="item.to"
        clickable
        v-close-popup
        :active="route.path === item.to"
        active-class="nav-menu__item--active"
        @click="navigate(item.to)"
      >
        <q-item-section>{{ item.label }}</q-item-section>
      </q-item>
    </q-list>
  </q-btn-dropdown>
</template>

<script setup lang="ts">
import { useRoute, useRouter } from 'vue-router';

const route = useRoute();
const router = useRouter();

const items = [
  { label: 'Словарь', to: '/' },
  { label: 'Чтение', to: '/reader' },
];

function navigate(to: string) {
  void router.push(to);
}
</script>

<style scoped>
.nav-menu {
  top: 8px;
  left: 8px;
}

.nav-menu__item--active {
  color: var(--q-primary);
  font-weight: 600;
}
</style>
