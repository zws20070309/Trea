<script setup lang="ts">
import { computed } from 'vue'
import type { Dataset } from '@/core/types'

const props = defineProps<{ dataset: Dataset; limit?: number }>()

const rows = computed(() => props.dataset.rows.slice(0, props.limit ?? 100))
const truncated = computed(() => props.dataset.rows.length > rows.value.length)
</script>

<template>
  <section aria-labelledby="preview-title">
    <div class="flex items-baseline justify-between gap-3">
      <h2 id="preview-title" class="text-base font-semibold tracking-tight">数据预览</h2>
      <p v-if="truncated" class="num text-xs text-ink-subtle">
        仅显示前 {{ rows.length }} 行，共 {{ dataset.rows.length }} 行
      </p>
    </div>

    <div
      class="mt-3 max-h-96 overflow-auto rounded border border-line"
      tabindex="0"
      role="region"
      aria-label="数据预览表（可横向与纵向滚动）"
    >
      <table class="w-full border-collapse text-[13px]">
        <caption class="sr-only">数据前 {{ rows.length }} 行预览</caption>
        <thead class="sticky top-0 bg-paper-3">
          <tr>
            <th
              v-for="header in dataset.headers"
              :key="header"
              scope="col"
              class="border-b border-line px-3 py-2 text-left font-medium whitespace-nowrap"
            >
              {{ header }}
            </th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(row, index) in rows" :key="index" class="border-b border-line last:border-0">
            <td
              v-for="(cell, cellIndex) in row"
              :key="cellIndex"
              class="px-3 py-1.5 whitespace-nowrap text-ink-muted"
            >
              {{ cell === '' ? '·' : cell }}
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </section>
</template>
