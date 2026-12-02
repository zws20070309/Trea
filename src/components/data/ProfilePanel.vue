<script setup lang="ts">
import { computed } from 'vue'
import type { Dataset } from '@/core/types'

const props = defineProps<{ dataset: Dataset }>()

const encodingLabel = computed(() => {
  switch (props.dataset.encoding) {
    case 'utf-8-bom':
      return 'UTF-8（含 BOM）'
    case 'gbk':
      return 'GBK'
    default:
      return 'UTF-8'
  }
})

const delimiterLabel = computed(() => {
  switch (props.dataset.delimiter) {
    case ';':
      return '分号'
    case '\t':
      return '制表符'
    default:
      return '逗号'
  }
})

const kindLabel: Record<string, string> = { number: '数值', date: '日期', text: '文本' }

function range(column: Dataset['columns'][number]): string {
  if (column.numeric) {
    return `${column.numeric.min} ~ ${column.numeric.max}`
  }
  return `${column.unique} 个取值`
}
</script>

<template>
  <section aria-labelledby="profile-title">
    <div class="flex flex-wrap items-baseline justify-between gap-3">
      <h2 id="profile-title" class="text-base font-semibold tracking-tight">数据画像</h2>
      <p class="num text-xs text-ink-subtle">
        {{ dataset.rowCount }} 行 · {{ dataset.headers.length }} 列 ·
        {{ encodingLabel }} · {{ delimiterLabel }}
      </p>
    </div>

    <p class="mt-1 text-[11px] text-ink-subtle sm:hidden">表格可左右滑动查看全部列</p>

    <p
      v-if="dataset.droppedRows > 0 || dataset.duplicateRows > 0 || dataset.emptyRows > 0"
      class="mt-2 text-xs text-equiv"
    >
      <span v-if="dataset.droppedRows > 0">已丢弃 {{ dataset.droppedRows }} 行列数与表头不一致；</span>
      <span v-if="dataset.duplicateRows > 0">已去除 {{ dataset.duplicateRows }} 行完全重复（保留首次出现）；</span>
      <span v-if="dataset.emptyRows > 0">已忽略 {{ dataset.emptyRows }} 行空行（表头之后内容全空白）。</span>
    </p>

    <div
      class="mt-3 overflow-x-auto rounded border border-line"
      tabindex="0"
      role="region"
      aria-label="数据画像表（可横向滚动）"
    >
      <table class="w-full min-w-[560px] border-collapse text-sm">
        <caption class="sr-only">列类型、缺失与取值范围</caption>
        <thead class="bg-paper-3">
          <tr>
            <th scope="col" class="px-3 py-2 text-left font-medium whitespace-nowrap">列名</th>
            <th scope="col" class="px-3 py-2 text-left font-medium whitespace-nowrap">类型</th>
            <th scope="col" class="px-3 py-2 text-right font-medium whitespace-nowrap">缺失</th>
            <th scope="col" class="px-3 py-2 text-right font-medium whitespace-nowrap">唯一</th>
            <th scope="col" class="px-3 py-2 text-left font-medium whitespace-nowrap">范围 / 取值</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="column in dataset.columns" :key="column.name" class="border-t border-line">
            <th scope="row" class="px-3 py-2 text-left font-normal whitespace-nowrap">{{ column.name }}</th>
            <td class="px-3 py-2 whitespace-nowrap">
              <span class="rounded border border-line px-1.5 py-0.5 text-xs text-ink-muted">
                {{ kindLabel[column.kind] }}
              </span>
            </td>
            <td class="num px-3 py-2 text-right">{{ column.missing }}</td>
            <td class="num px-3 py-2 text-right">{{ column.unique }}</td>
            <td class="num px-3 py-2 text-left text-ink-muted whitespace-nowrap">
              {{ range(column) }}
              <span v-if="column.numeric && column.numeric.invalid > 0" class="text-equiv">
                · {{ column.numeric.invalid }} 个无法解析
              </span>
              <span v-if="column.numeric && column.numeric.outliers > 0" class="text-equiv">
                · {{ column.numeric.outliers }} 个 |z|&gt;3
              </span>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </section>
</template>
