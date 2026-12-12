<template>
  <Dictionary :book-id="bookId" />
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { useRoute } from 'vue-router';
import Dictionary from '@/components/Dictionary.vue';

const route = useRoute('/dictionary/[bookId]');
const bookId = computed(() => String(route.params.bookId));
</script>
