<script setup lang="ts">
import type { CategoryId } from '@/data/algorithms/types'

defineProps<{ category: CategoryId }>()
</script>

<template>
  <svg
    viewBox="0 0 32 32"
    fill="none"
    stroke="currentColor"
    stroke-width="1.6"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <template v-if="category === 'optimization'">
      <path d="M5 25 11 17l5 4 10-13" />
      <circle cx="5" cy="25" r="2" />
      <circle cx="16" cy="21" r="2" />
      <circle cx="26" cy="8" r="2" />
    </template>
    <template v-else-if="category === 'evaluation'">
      <path d="M7 25V15M16 25V7M25 25V11" />
      <path d="M4 25h25" />
    </template>
    <template v-else-if="category === 'prediction'">
      <path d="M4 24 11 18l5 3 6-9 6 4" />
      <circle cx="11" cy="18" r="1.5" />
      <circle cx="22" cy="12" r="1.5" />
      <path d="M4 27h24" />
    </template>
    <template v-else-if="category === 'clustering'">
      <circle cx="9" cy="10" r="2" />
      <circle cx="13" cy="8" r="2" />
      <circle cx="11" cy="14" r="2" />
      <circle cx="23" cy="11" r="2" />
      <circle cx="26" cy="15" r="2" />
      <circle cx="21" cy="15" r="2" />
      <circle cx="17" cy="25" r="2" />
      <circle cx="21" cy="24" r="2" />
      <circle cx="14" cy="24" r="2" />
    </template>
    <template v-else-if="category === 'graph'">
      <circle cx="7" cy="9" r="2.5" />
      <circle cx="25" cy="9" r="2.5" />
      <circle cx="16" cy="25" r="2.5" />
      <path d="M9 10.5 14 22M23 10.5 18 22M9.5 9h13" />
    </template>
    <template v-else-if="category === 'simulation'">
      <rect x="6" y="6" width="20" height="20" rx="3" />
      <circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none" />
      <circle cx="20" cy="12" r="1.6" fill="currentColor" stroke="none" />
      <circle cx="16" cy="16" r="1.6" fill="currentColor" stroke="none" />
      <circle cx="12" cy="20" r="1.6" fill="currentColor" stroke="none" />
      <circle cx="20" cy="20" r="1.6" fill="currentColor" stroke="none" />
    </template>
    <template v-else>
      <rect x="5" y="5" width="22" height="22" rx="2" />
      <path d="M5 16h22M16 5v22" />
      <path d="M8 24 24 8" />
    </template>
  </svg>
</template>
