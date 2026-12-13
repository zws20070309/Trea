<script setup lang="ts">
/**
 * ReportTable — 结构化结果表的 HTML 呈现。
 *
 * 数据、列名、单位、舍入与脚注都来自 ReportTableData；
 * LaTeX 源码由同一份数据生成（reportTableToLatex），两处不会各写一遍。
 */
import { computed } from 'vue'
import {
  formatReportValue,
  reportAlignOf,
  type ReportTableData,
} from '@/components/latex/report-table'

const props = withDefaults(
  defineProps<{
    data: ReportTableData
    /** 只展示前 N 行（首屏缩略），0 表示全部 */
    maxRows?: number
    /** 只展示前 N 个指标列（首屏缩略），0 表示全部 */
    maxColumns?: number
    dense?: boolean
    showMeta?: boolean
  }>(),
  { maxRows: 0, maxColumns: 0, dense: false, showMeta: true },
)

const rows = computed(() =>
  props.maxRows > 0 ? props.data.rows.slice(0, props.maxRows) : props.data.rows,
)
const columns = computed(() =>
  props.maxColumns > 0 ? props.data.columns.slice(0, props.maxColumns) : props.data.columns,
)
const truncated = computed(
  () => rows.value.length < props.data.rows.length || columns.value.length < props.data.columns.length,
)

function alignClass(column: (typeof props.data.columns)[number]): string {
  return `is-${reportAlignOf(column)}`
}
</script>

<template>
  <figure class="rt" :class="{ 'is-dense': dense }">
    <figcaption class="rt-head">
      <p class="rt-title">{{ data.title }}</p>
      <p class="rt-caption">{{ data.caption }}</p>
    </figcaption>

    <div class="rt-scroll">
      <table class="rt-table">
        <thead>
          <tr>
            <th scope="col" class="is-l">{{ data.stubLabel }}</th>
            <th
              v-for="column in columns"
              :key="column.key"
              scope="col"
              :class="alignClass(column)"
            >
              <span class="rt-label">{{ column.label }}</span>
              <span v-if="column.unit" class="rt-unit">（{{ column.unit }}）</span>
            </th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in rows" :key="row.key">
            <th scope="row" class="is-l">{{ row.label }}</th>
            <td
              v-for="column in columns"
              :key="column.key"
              :class="alignClass(column)"
            >
              {{ formatReportValue(row.values[column.key], column) }}
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <p v-if="truncated" class="rt-more">
      首屏只列 {{ rows.length }} / {{ data.rows.length }} 行、{{ columns.length }} /
      {{ data.columns.length }} 个指标；完整表在第 04 章。
    </p>

    <ul v-if="!dense && data.footnotes.length" class="rt-notes">
      <li v-for="(footnote, index) in data.footnotes" :key="index">
        <span class="rt-note-no num">注 {{ index + 1 }}</span>
        <span>{{ footnote }}</span>
      </li>
    </ul>

    <p v-if="showMeta" class="rt-meta">
      <span class="rt-meta-item">运行 <code>{{ data.runId }}</code></span>
      <span v-if="data.controlRunId" class="rt-meta-item">
        对照 <code>{{ data.controlRunId }}</code>
      </span>
      <span class="rt-meta-item">{{ data.sourceLabel }}</span>
      <span class="rt-meta-item">{{ data.version }}</span>
    </p>
    <slot />
  </figure>
</template>

<style scoped>
.rt {
  margin: 0;
  min-width: 0;
}

.rt-head {
  display: grid;
  gap: 4px;
  margin-bottom: 10px;
}

.rt-title {
  margin: 0;
  font-size: 13px;
  font-weight: 600;
  letter-spacing: -0.01em;
  color: var(--color-ink);
}

.rt-caption {
  margin: 0;
  font-size: 11.5px;
  line-height: 1.65;
  color: var(--color-ink-muted);
  text-wrap: pretty;
}

.rt-scroll {
  width: 100%;
  overflow-x: auto;
}

/* 三线表：顶线 / 底线粗，栏目线细，不用竖线 */
.rt-table {
  width: 100%;
  border-collapse: collapse;
  border-top: 1.5pt solid var(--color-ink);
  border-bottom: 1.5pt solid var(--color-ink);
  font-size: 12.5px;
  line-height: 1.6;
}

.rt-table th,
.rt-table td {
  padding: 6px 8px;
  white-space: nowrap;
}

.rt-table thead th {
  border-bottom: 0.5pt solid var(--color-ink-subtle);
  padding-top: 8px;
  padding-bottom: 7px;
  font-weight: 500;
  color: var(--color-ink-muted);
}

.rt-table tbody th {
  font-weight: 500;
  color: var(--color-ink);
}

.rt-table tbody td {
  color: var(--color-ink-muted);
  font-variant-numeric: tabular-nums;
}

.rt-table .is-l {
  text-align: left;
}

.rt-table .is-c {
  text-align: center;
}

.rt-table .is-r {
  text-align: right;
}

.rt-label {
  letter-spacing: 0.01em;
}

.rt-unit {
  font-size: 10.5px;
  color: var(--color-ink-subtle);
}

.rt-more {
  margin: 8px 0 0;
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.04em;
  color: var(--color-ink-subtle);
}

.rt-notes {
  margin: 10px 0 0;
  padding: 8px 0 0;
  border-top: 1px dashed var(--color-line);
  list-style: none;
  display: grid;
  gap: 4px;
}

.rt-notes li {
  display: flex;
  gap: 8px;
  font-size: 10.5px;
  line-height: 1.7;
  color: var(--color-ink-subtle);
}

.rt-note-no {
  flex: 0 0 auto;
  color: var(--color-proof);
}

.rt-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 14px;
  margin: 9px 0 0;
  font-family: var(--font-mono);
  font-size: 10px;
  line-height: 1.7;
  color: var(--color-ink-subtle);
}

.rt-meta code {
  font-size: 10px;
  color: var(--color-ink-muted);
  overflow-wrap: anywhere;
}

.rt.is-dense .rt-table {
  font-size: 11.5px;
}

.rt.is-dense .rt-table th,
.rt.is-dense .rt-table td {
  padding: 4px 6px;
}

.rt.is-dense .rt-head {
  margin-bottom: 7px;
}
</style>
