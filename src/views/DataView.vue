<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import StageHeader from '@/components/layout/StageHeader.vue'
import CsvDropzone from '@/components/data/CsvDropzone.vue'
import ProfilePanel from '@/components/data/ProfilePanel.vue'
import ColumnPicker from '@/components/data/ColumnPicker.vue'
import { isMissingToken, toNumber } from '@/core/io/profile'
import { MERGE_LABELS, prepareReport, type MergeStrategy } from '@/core/prepare'
import { samples } from '@/data/samples'
import { useDataStore } from '@/stores/data'

const store = useDataStore()
const dataset = computed(() => store.dataset)

const timeIndex = computed(() => {
  const name = store.timeColumn
  if (!dataset.value || !name) return -1
  return dataset.value.headers.indexOf(name)
})

/** 载入前有多少行：有效行 + 列数不一致被丢弃 + 完全重复被去重 + 空行 */
const rawRows = computed(() => {
  const current = dataset.value
  if (!current) return 0
  return current.rowCount + current.droppedRows + current.duplicateRows + current.emptyRows
})

function useOf(name: string): string {
  if (name === store.target) return '目标'
  if (name === store.timeColumn) return '时间'
  if (store.features.includes(name)) return '特征'
  return '未使用'
}

const kindLabel: Record<string, string> = { number: '数值', date: '日期', text: '文本' }

/** 界面上正在预览的合并策略；只有点「确认」后才写入 store */
const pendingStrategy = ref<MergeStrategy>(store.merge)

watch(
  () => store.merge,
  (next) => {
    // 草稿恢复或在别处切换后，界面跟随已应用的口径
    if (next !== pendingStrategy.value) pendingStrategy.value = next
  },
)

/** 与 core/prepare 同源：台账、合并分组与失败原因都由它给出，界面不另算一套 */
const report = computed(() => {
  const current = dataset.value
  if (!current) return null
  return prepareReport(
    current,
    store.target ?? '',
    store.selectedFeatures,
    store.timeColumn,
    pendingStrategy.value,
  )
})

const groups = computed(() => report.value?.ledger.groups ?? [])
const cadence = computed(() => report.value?.cadence ?? null)
const affectedRows = computed(() =>
  groups.value.reduce((sum, group) => sum + group.rowIds.length, 0),
)
const mergeRemoved = computed(() => report.value?.ledger.mergedRows ?? 0)
const previewRows = computed(() => groups.value.slice(0, 6))

const mergeOptions: { value: MergeStrategy; label: string; detail: string }[] = [
  {
    value: 'mean',
    label: '均值（默认）',
    detail: '同一时间点的目标值取算术平均，适合同一个量被重复测量多次。',
  },
  {
    value: 'sum',
    label: '求和',
    detail: '同一时间点的目标值相加，适合一个月内多渠道、多门店各占一行；月销量可能更适合求和。',
  },
]

const mergeDescription = computed(() =>
  pendingStrategy.value === 'sum'
    ? '同一时间点的目标值相加：每一行都当作该时间点的独立计数；若这些行只是重复录入，求和会把量放大。'
    : '同一时间点的目标值取算术平均：先删掉无法解析的值，再对剩余值求和除以个数。',
)

function formatValue(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(3)
}

function timeLabel(value: string): string {
  return /^\d{4}[-/]\d{1,2}$/.test(value.trim()) ? `月份 ${value}` : `时间点「${value}」`
}

type IssueKind =
  | '重复月份'
  | '时间频率'
  | '非数字'
  | '缺失'
  | '整行重复'
  | '列数不一致'
  | '离群点'

interface PendingIssue {
  id: string
  kind: IssueKind
  title: string
  detail: string
  row?: number
  column?: number
}

function firstRow(predicate: (rowIndex: number) => boolean): number {
  const current = dataset.value
  if (!current) return -1
  for (let rowIndex = 0; rowIndex < current.rows.length; rowIndex++) {
    if (predicate(rowIndex)) return rowIndex
  }
  return -1
}

function countRows(predicate: (rowIndex: number) => boolean): number {
  const current = dataset.value
  if (!current) return 0
  let count = 0
  for (let rowIndex = 0; rowIndex < current.rows.length; rowIndex++) {
    if (predicate(rowIndex)) count++
  }
  return count
}

/** 载入后要人确认的问题：重复月份、非数字、缺失、引号错误各自成条 */
const issues = computed<PendingIssue[]>(() => {
  const current = dataset.value
  if (!current) return []
  const list: PendingIssue[] = []

  for (const group of groups.value.slice(0, 4)) {
    list.push({
      id: `time-${group.time}`,
      kind: '重复月份',
      title: `${timeLabel(group.label)}出现 ${group.rowIds.length} 次`,
      detail: `原始第 ${group.rowIds.join('、')} 行落在同一时间点；预测模式会按${MERGE_LABELS[pendingStrategy.value]}合成 1 个点（合并前 ${group.values.map(formatValue).join('、')} → 合并后 ${formatValue(group.value)}），训练点因此减少 ${group.rowIds.length - 1} 个。`,
      row: group.rowIds[0]! - 2,
      column: timeIndex.value,
    })
  }

  if (cadence.value && (!cadence.value.regular || cadence.value.label === null)) {
    list.push({
      id: 'time-cadence',
      kind: '时间频率',
      title: `「${store.timeColumn}」的相邻间隔不固定`,
      detail: cadence.value.note,
      column: timeIndex.value,
    })
  }

  current.columns.forEach((column, columnIndex) => {
    if (column.missing > 0) {
      const row = firstRow((rowIndex) => isMissingToken(current.rows[rowIndex]?.[columnIndex] ?? ''))
      list.push({
        id: `missing-${column.name}`,
        kind: '缺失',
        title: `「${column.name}」缺 ${column.missing} 个值`,
        detail:
          row >= 0
            ? `例如原始第 ${row + 2} 行是空值或 NA 标记。工具不补齐：进入模型的行会被整行丢弃，行数会减少。`
            : '工具不补齐缺失值，进入模型时会整行丢弃。',
        row,
        column: columnIndex,
      })
    }

    if (column.kind !== 'number') return

    const invalidTotal = countRows((rowIndex) => {
      const raw = current.rows[rowIndex]?.[columnIndex] ?? ''
      return !isMissingToken(raw) && toNumber(raw) === null
    })
    if (invalidTotal > 0) {
      const row = firstRow((rowIndex) => {
        const raw = current.rows[rowIndex]?.[columnIndex] ?? ''
        return !isMissingToken(raw) && toNumber(raw) === null
      })
      const sample = row >= 0 ? current.rows[row]?.[columnIndex] ?? '' : ''
      list.push({
        id: `invalid-${column.name}`,
        kind: '非数字',
        title: `「${column.name}」有 ${invalidTotal} 个非数字单元格`,
        detail:
          row >= 0
            ? `第一个在原始第 ${row + 2} 行，内容是「${sample}」。全角数字可以解析；字母、单位或多余符号不行，需要先在源文件里改掉。`
            : '这些单元格无法解析为数字，需要先在源文件里改掉。',
        row,
        column: columnIndex,
      })
    }

    if (column.numeric && column.numeric.outliers > 0 && column.numeric.sd > 0) {
      const mean = column.numeric.mean
      const sd = column.numeric.sd
      const row = firstRow((rowIndex) => {
        const value = toNumber(current.rows[rowIndex]?.[columnIndex] ?? '')
        return value !== null && Math.abs((value - mean) / sd) > 3
      })
      list.push({
        id: `outlier-${column.name}`,
        kind: '离群点',
        title: `「${column.name}」有 ${column.numeric.outliers} 个 |z| > 3 的值`,
        detail: `这些值没有删除，只做标记；结论页的灵敏度分析会对比「保留」与「剔除」两格。${row >= 0 ? `第一个在原始第 ${row + 2} 行。` : ''}`,
        row,
        column: columnIndex,
      })
    }
  })

  if (current.droppedRows > 0) {
    list.push({
      id: 'dropped-rows',
      kind: '列数不一致',
      title: `${current.droppedRows} 行列数与表头不一致，已丢弃`,
      detail: '这些行没有进入预览：整行删除后，行号会整体前移，原文件里的物理行号可能比这里显示的更大。',
    })
  }
  if (current.duplicateRows > 0) {
    list.push({
      id: 'duplicate-rows',
      kind: '整行重复',
      title: `${current.duplicateRows} 行完全重复，已去重`,
      detail: '保留第一次出现的行；被去掉的重复行不占行号，原始行号同样可能前移。',
    })
  }

  return list
})

/** 引号错误发生在解析阶段，数据不会载入；单独提示，并给出重新导入入口 */
const quoteError = computed(() =>
  store.error && store.error.includes('未闭合引号') ? store.error : null,
)

const mergeConfirmed = ref(false)
const needsMergeConfirm = computed(() => groups.value.length > 0)

watch([groups, () => store.target, () => store.timeColumn, pendingStrategy], () => {
  // 数据、时间列或预览口径一变，之前那次确认就作废，必须重新确认
  mergeConfirmed.value = false
})

watch(pendingStrategy, (next) => {
  if (groups.value.length === 0) {
    // 没有重复时间点时策略不影响任何行，可以直接应用；有重复点时必须先确认
    if (store.merge !== next) store.setMergeStrategy(next)
    return
  }
  // 切回已经应用的口径时无需再确认；换成另一种口径则要重新确认
  mergeConfirmed.value = store.merge === next
})

/** 确认后才把预览口径写入 store；清洗指纹变化会让旧运行结果失效 */
function applyMergeStrategy(): void {
  store.setMergeStrategy(pendingStrategy.value)
  mergeConfirmed.value = true
}

const canProceed = computed(
  () => store.ready && (!needsMergeConfirm.value || mergeConfirmed.value),
)

const WINDOW = 100
const windowStart = ref(0)
const windowRows = computed(() =>
  (dataset.value?.rows ?? []).slice(windowStart.value, windowStart.value + WINDOW),
)
const windowEnd = computed(() =>
  Math.min(dataset.value?.rowCount ?? 0, windowStart.value + WINDOW),
)
const canPrevWindow = computed(() => windowStart.value > 0)
const canNextWindow = computed(() => windowStart.value + WINDOW < (dataset.value?.rowCount ?? 0))

const focusCell = ref<{ row: number; column: number } | null>(null)

function cellId(rowIndex: number, columnIndex: number): string {
  return `data-cell-${rowIndex}-${columnIndex}`
}

async function jumpTo(rowIndex?: number, columnIndex?: number): Promise<void> {
  const current = dataset.value
  if (!current || rowIndex === undefined || rowIndex < 0) return
  const column = columnIndex !== undefined && columnIndex >= 0 ? columnIndex : 0
  windowStart.value = Math.max(
    0,
    Math.min(
      Math.max(0, rowIndex - Math.floor(WINDOW / 2)),
      Math.max(0, current.rowCount - WINDOW),
    ),
  )
  focusCell.value = { row: rowIndex, column }
  await nextTick()
  const element = document.getElementById(cellId(rowIndex, column))
  element?.scrollIntoView({ block: 'center', behavior: 'smooth' })
  if (element instanceof HTMLElement) element.focus({ preventScroll: true })
}

function moveWindow(step: number): void {
  const max = Math.max(0, (dataset.value?.rowCount ?? 0) - WINDOW)
  windowStart.value = Math.min(max, Math.max(0, windowStart.value + step))
}

function scrollToImport(): void {
  document.getElementById('csv-import')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}
</script>

<template>
  <section class="stage-flow">
    <StageHeader
      :step="1"
      title="数据"
      description="导入 CSV 或载入内置示例，先看清每一列拿来做什么、哪些行被删掉、哪些问题要人确认。工具不会补齐缺失，也不会静默抽样。"
    />

    <div
      v-if="store.error"
      role="alert"
      class="mt-5 rounded border border-danger/40 bg-danger-soft px-4 py-3 text-sm text-danger"
    >
      <p class="font-medium">{{ store.error }}</p>
      <p v-if="quoteError" class="mt-1.5 text-xs leading-relaxed">
        这是引号错误：请检查提示行附近的引号是否成对；字段内部的引号要写成两个双引号（""），不要把整行截断。
      </p>
      <button
        type="button"
        class="mt-2 inline-flex min-h-9 items-center text-xs underline"
        @click="scrollToImport"
      >
        去重新导入
      </button>
    </div>

    <div v-if="dataset" class="mt-5">
      <div
        class="flex flex-wrap items-center justify-between gap-3 rounded border border-line bg-paper-2 px-4 py-3"
      >
        <p class="text-sm">
          <span class="font-medium">{{ dataset.name }}</span>
          <span class="num ml-2 text-xs text-ink-subtle">
            {{ dataset.rowCount }} 行 × {{ dataset.headers.length }} 列
          </span>
          <span class="ml-2 hidden text-[11px] text-ink-subtle sm:inline">草稿自动保存在本机</span>
        </p>
        <button
          type="button"
          class="inline-flex min-h-11 items-center px-1 text-sm text-brand hover:underline"
          @click="store.clear()"
        >
          换一份数据
        </button>
      </div>

      <div class="mt-8 space-y-9">
        <section aria-labelledby="rows-change-title">
          <div class="flex flex-wrap items-baseline justify-between gap-3">
            <h2 id="rows-change-title" class="text-base font-semibold tracking-tight">行数变化</h2>
            <p class="num text-xs text-ink-subtle">
              原始记录 {{ rawRows }} 行 → 有效 {{ dataset.rowCount }} 行
            </p>
          </div>
          <dl class="mt-3 grid gap-x-6 gap-y-1.5 rounded border border-line bg-paper px-4 py-3 text-xs sm:grid-cols-2">
            <div class="flex justify-between gap-3">
              <dt class="text-ink-muted">表头</dt>
              <dd class="text-ink">1 行（不计入数据行）</dd>
            </div>
            <div class="flex justify-between gap-3">
              <dt class="text-ink-muted">列数不一致 · 已丢弃</dt>
              <dd class="num" :class="dataset.droppedRows > 0 ? 'text-equiv' : 'text-ink'">{{ dataset.droppedRows }} 行</dd>
            </div>
            <div class="flex justify-between gap-3">
              <dt class="text-ink-muted">完全重复 · 已去重</dt>
              <dd class="num" :class="dataset.duplicateRows > 0 ? 'text-equiv' : 'text-ink'">{{ dataset.duplicateRows }} 行</dd>
            </div>
            <div class="flex justify-between gap-3">
              <dt class="text-ink-muted">空行 · 已忽略</dt>
              <dd class="num" :class="dataset.emptyRows > 0 ? 'text-equiv' : 'text-ink'">{{ dataset.emptyRows }} 行</dd>
            </div>
            <div class="flex justify-between gap-3">
              <dt class="text-ink-muted">重复时间合并 · 已合并</dt>
              <dd class="num" :class="mergeRemoved > 0 ? 'text-equiv' : 'text-ink'">{{ mergeRemoved }} 行</dd>
            </div>
          </dl>
          <p class="mt-2 text-[11px] leading-relaxed text-ink-subtle">
            预览里的「原始行号」以表头为第 1 行起算；被丢弃或去重的行不占行号，所以发生过删行时，数字会比原文件里的物理行号小。
          </p>
        </section>

        <section v-if="report && report.problems.length > 0" aria-labelledby="prepare-problems-title">
          <div class="flex flex-wrap items-baseline justify-between gap-3">
            <h2 id="prepare-problems-title" class="text-base font-semibold tracking-tight">准备检查</h2>
            <p class="text-xs text-equiv">{{ report.problems.length }} 条会挡住下一步</p>
          </div>
          <ul class="mt-3 space-y-2">
            <li
              v-for="problem in report.problems"
              :key="problem.code"
              class="rounded border border-line bg-paper px-4 py-3"
            >
              <p class="text-sm font-medium text-ink">{{ problem.message }}</p>
              <p class="mt-1 text-[13px] leading-relaxed text-ink-muted">怎么改：{{ problem.fix }}</p>
            </li>
          </ul>
        </section>

        <section aria-labelledby="column-use-title">
          <div class="flex flex-wrap items-baseline justify-between gap-3">
            <h2 id="column-use-title" class="text-base font-semibold tracking-tight">列用途</h2>
            <p class="text-xs text-ink-subtle">目标、时间与特征都来自下面的「选择列」，这里只做对照</p>
          </div>
          <div class="mt-3 overflow-x-auto rounded border border-line">
            <table class="w-full min-w-[520px] border-collapse text-sm">
              <caption class="sr-only">每一列的用途、类型与缺失</caption>
              <thead class="bg-paper-3">
                <tr>
                  <th scope="col" class="px-3 py-2 text-left font-medium">列名</th>
                  <th scope="col" class="px-3 py-2 text-left font-medium">用途</th>
                  <th scope="col" class="px-3 py-2 text-left font-medium">类型</th>
                  <th scope="col" class="px-3 py-2 text-right font-medium">缺失</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="column in dataset.columns" :key="column.name" class="border-t border-line">
                  <th scope="row" class="px-3 py-2 text-left font-normal">{{ column.name }}</th>
                  <td class="px-3 py-2">
                    <span
                      class="rounded border px-1.5 py-0.5 text-xs"
                      :class="useOf(column.name) === '未使用' ? 'border-line text-ink-subtle' : 'border-brand/40 bg-brand-soft text-brand'"
                    >
                      {{ useOf(column.name) }}
                    </span>
                  </td>
                  <td class="px-3 py-2 text-xs text-ink-muted">{{ kindLabel[column.kind] }}</td>
                  <td class="num px-3 py-2 text-right" :class="column.missing > 0 ? 'text-equiv' : ''">
                    {{ column.missing }}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        <section aria-labelledby="issues-title">
          <div class="flex flex-wrap items-baseline justify-between gap-3">
            <h2 id="issues-title" class="text-base font-semibold tracking-tight">待确认问题</h2>
            <p class="text-xs" :class="issues.length > 0 ? 'text-equiv' : 'text-ink-subtle'">
              {{ issues.length > 0 ? `${issues.length} 条需要人确认` : '没有发现需要确认的问题' }}
            </p>
          </div>

          <ul v-if="issues.length > 0" class="mt-3 space-y-2">
            <li
              v-for="issue in issues"
              :key="issue.id"
              class="rounded border border-line bg-paper px-4 py-3"
            >
              <div class="flex flex-wrap items-center gap-2">
                <span class="rounded-full border border-equiv/40 bg-equiv-soft px-2 py-0.5 text-[11px] text-equiv">
                  {{ issue.kind }}
                </span>
                <p class="text-sm font-medium text-ink">{{ issue.title }}</p>
                <button
                  v-if="issue.row !== undefined && issue.row >= 0"
                  type="button"
                  class="ml-auto inline-flex min-h-9 items-center rounded border border-line-strong px-2.5 text-xs text-brand hover:bg-paper-2"
                  @click="jumpTo(issue.row, issue.column)"
                >
                  跳到原单元
                </button>
              </div>
              <p class="mt-1.5 text-[13px] leading-relaxed text-ink-muted">{{ issue.detail }}</p>
            </li>
          </ul>
          <p v-else class="mt-3 text-[13px] leading-relaxed text-ink-muted">
            没有缺失、非数字、重复时间点或整行重复；仍然建议看一遍下面的数据画像，确认类型判断符合预期。
          </p>
        </section>

        <section aria-labelledby="merge-title">
          <div class="flex flex-wrap items-baseline justify-between gap-3">
            <h2 id="merge-title" class="text-base font-semibold tracking-tight">重复时间与合并策略</h2>
            <p class="text-xs text-ink-subtle">先看预览，再确认</p>
          </div>

          <p v-if="!store.timeColumn" class="mt-3 text-[13px] leading-relaxed text-ink-muted">
            还没有指定时间列：数据按行进入解释模式，同一时间点的合并策略不参与本次清洗。
          </p>

          <template v-else>
            <fieldset class="mt-3 rounded border border-line bg-paper px-4 py-3">
              <legend class="px-1 text-sm font-medium">同一时间点多行时怎么合并</legend>
              <div class="mt-2 grid gap-2 sm:grid-cols-2">
                <label
                  v-for="option in mergeOptions"
                  :key="option.value"
                  class="flex cursor-pointer items-start gap-2 rounded border px-3 py-2"
                  :class="pendingStrategy === option.value ? 'border-brand bg-brand-soft' : 'border-line'"
                >
                  <input
                    v-model="pendingStrategy"
                    type="radio"
                    name="merge-strategy"
                    class="mt-1"
                    :value="option.value"
                  />
                  <span>
                    <span class="block text-sm font-medium text-ink">{{ option.label }}</span>
                    <span class="mt-0.5 block text-xs leading-relaxed text-ink-muted">{{ option.detail }}</span>
                  </span>
                </label>
              </div>
              <p class="mt-2 text-[11px] leading-relaxed text-ink-subtle">
                默认保持均值，不改变旧结果；求和会把同一时间点的多行相加，只在确认后写入清洗规则。
              </p>
            </fieldset>

            <p v-if="cadence" class="num mt-3 text-xs leading-relaxed" :class="cadence.regular && cadence.label ? 'text-ink-subtle' : 'text-equiv'">
              {{ cadence.note }}
            </p>

            <p v-if="groups.length === 0" class="mt-3 text-[13px] leading-relaxed text-ink-muted">
              按「{{ store.timeColumn }}」检查：没有重复时间点，合并策略不参与本次清洗，行数不会因时间合并而减少。
            </p>

            <template v-else>
              <div class="mt-3 overflow-x-auto rounded border border-line">
                <table class="w-full min-w-[620px] border-collapse text-sm">
                  <caption class="sr-only">重复时间点按{{ MERGE_LABELS[pendingStrategy] }}合并的预览</caption>
                  <thead class="bg-paper-3">
                    <tr>
                      <th scope="col" class="px-3 py-2 text-left font-medium">时间点</th>
                      <th scope="col" class="px-3 py-2 text-left font-medium">原始行号</th>
                      <th scope="col" class="px-3 py-2 text-left font-medium">合并前</th>
                      <th scope="col" class="px-3 py-2 text-right font-medium">合并后（{{ MERGE_LABELS[pendingStrategy] }}）</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr v-for="row in previewRows" :key="row.time" class="border-t border-line">
                      <th scope="row" class="px-3 py-2 text-left font-normal">{{ row.label }}</th>
                      <td class="num px-3 py-2 text-left text-xs text-ink-subtle">{{ row.rowIds.join('、') }}</td>
                      <td class="num px-3 py-2 text-left text-xs text-ink-muted">{{ row.values.map(formatValue).join('、') }}</td>
                      <td class="num px-3 py-2 text-right">{{ formatValue(row.value) }}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <p v-if="groups.length > previewRows.length" class="mt-1 text-[11px] text-ink-subtle">
                还有 {{ groups.length - previewRows.length }} 个重复时间点未展开。
              </p>
              <p class="num mt-2 text-xs text-ink-subtle">
                受影响 {{ affectedRows }} 行 → {{ groups.length }} 个时间点（净减少 {{ mergeRemoved }} 行）
              </p>

              <div class="mt-3 rounded border border-line bg-paper-2 px-4 py-3">
                <p class="text-sm font-medium">{{ MERGE_LABELS[pendingStrategy] }}合并 · {{ groups.length }} 组重复时间点</p>
                <p class="mt-1 text-[13px] leading-relaxed text-ink-muted">{{ mergeDescription }}</p>
                <ul v-if="report && report.ledger.notes.length > 0" class="mt-2 space-y-1 text-xs leading-relaxed text-ink-subtle">
                  <li v-for="note in report.ledger.notes" :key="note">{{ note }}</li>
                </ul>
                <button
                  v-if="!mergeConfirmed"
                  type="button"
                  class="mt-3 inline-flex min-h-10 items-center justify-center rounded bg-brand-solid px-4 text-xs font-medium text-white transition-colors duration-150 hover:bg-brand-solid-hover"
                  @click="applyMergeStrategy"
                >
                  确认按{{ MERGE_LABELS[pendingStrategy] }}合并 {{ affectedRows }} 行（{{ groups.length }} 个时间点）
                </button>
                <p v-else role="status" class="mt-3 text-xs font-medium text-win">
                  已确认：运行时会按{{ MERGE_LABELS[store.merge] }}把 {{ groups.length }} 组重复时间点各自合成 1 个点。
                </p>
              </div>
            </template>
          </template>
        </section>

        <ProfilePanel :dataset="dataset" />
        <ColumnPicker />

        <section aria-labelledby="preview-title">
          <div class="flex flex-wrap items-baseline justify-between gap-3">
            <h2 id="preview-title" class="text-base font-semibold tracking-tight">数据预览</h2>
            <p class="num text-xs text-ink-subtle">
              第 {{ windowStart + 1 }}–{{ windowEnd }} 行 / 共 {{ dataset.rowCount }} 行
            </p>
          </div>
          <p class="mt-1 text-[11px] text-ink-subtle sm:hidden">表格可左右滑动；「原始行号」以表头为第 1 行。</p>

          <div class="mt-2 flex flex-wrap items-center gap-2">
            <button
              type="button"
              class="inline-flex min-h-9 items-center rounded border border-line-strong px-2.5 text-xs text-ink-muted transition-colors duration-150 hover:bg-paper-3 disabled:cursor-not-allowed disabled:opacity-40"
              :disabled="!canPrevWindow"
              @click="moveWindow(-WINDOW)"
            >
              上一百行
            </button>
            <button
              type="button"
              class="inline-flex min-h-9 items-center rounded border border-line-strong px-2.5 text-xs text-ink-muted transition-colors duration-150 hover:bg-paper-3 disabled:cursor-not-allowed disabled:opacity-40"
              :disabled="!canNextWindow"
              @click="moveWindow(WINDOW)"
            >
              下一百行
            </button>
            <span class="text-[11px] text-ink-subtle">原始行号 = 表头第 1 行之后的顺序号</span>
          </div>

          <div
            class="mt-2 max-h-[26rem] overflow-auto rounded border border-line"
            tabindex="0"
            role="region"
            aria-label="数据预览表（可横向与纵向滚动）"
          >
            <table class="w-full border-collapse text-[13px]">
              <caption class="sr-only">数据第 {{ windowStart + 1 }}–{{ windowEnd }} 行预览，含原始行号</caption>
              <thead class="sticky top-0 bg-paper-3">
                <tr>
                  <th scope="col" class="border-b border-line px-3 py-2 text-right font-medium whitespace-nowrap">
                    原始行号
                  </th>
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
                <tr
                  v-for="(row, rowOffset) in windowRows"
                  :key="windowStart + rowOffset"
                  class="border-b border-line last:border-0"
                >
                  <th
                    scope="row"
                    class="num px-3 py-1.5 text-right font-normal whitespace-nowrap text-ink-subtle"
                  >
                    {{ windowStart + rowOffset + 2 }}
                  </th>
                  <td
                    v-for="(cell, columnIndex) in row"
                    :id="cellId(windowStart + rowOffset, columnIndex)"
                    :key="columnIndex"
                    tabindex="-1"
                    class="px-3 py-1.5 whitespace-nowrap text-ink-muted"
                    :class="
                      focusCell &&
                      focusCell.row === windowStart + rowOffset &&
                      focusCell.column === columnIndex
                        ? 'is-focus'
                        : ''
                    "
                  >
                    {{ cell === '' ? '·' : cell }}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      </div>

      <div class="mt-9 flex flex-wrap items-center gap-3 border-t border-line pt-5">
        <RouterLink
          v-if="canProceed"
          to="/lab/goal"
          class="inline-flex min-h-11 items-center justify-center rounded bg-brand-solid px-5 py-2.5 text-sm font-medium text-white transition-colors duration-150 hover:bg-brand-solid-hover"
        >
          下一步：选目标
        </RouterLink>
        <button
          v-else
          type="button"
          disabled
          class="inline-flex min-h-11 cursor-not-allowed items-center justify-center rounded bg-brand-solid px-5 py-2.5 text-sm font-medium text-white opacity-40"
        >
          下一步：选目标
        </button>
        <p v-if="!store.ready" class="text-xs text-ink-subtle">
          请先选定目标列与至少一个特征列。
        </p>
        <p v-else-if="needsMergeConfirm && !mergeConfirmed" class="text-xs text-equiv">
          还有 {{ affectedRows }} 行落在 {{ groups.length }} 个重复时间点上，确认合并口径后才能继续。
        </p>
      </div>
    </div>

    <div v-if="!dataset || store.error" id="csv-import" class="mt-8 scroll-mt-24">
      <h2 class="text-base font-semibold tracking-tight">
        {{ dataset ? '重新导入一份数据' : '先用内置示例试一次' }}
      </h2>
      <div v-if="!dataset" class="mt-3 grid gap-3 sm:grid-cols-3">
        <button
          v-for="sample in samples"
          :key="sample.id"
          type="button"
          class="card-lift cursor-pointer rounded border border-line bg-paper p-4 text-left hover:border-brand hover:bg-brand-soft"
          @click="store.loadSample(sample.id)"
        >
          <span class="block text-sm font-medium text-ink">{{ sample.name }}</span>
          <span class="mt-1 block text-xs leading-relaxed text-ink-muted">
            {{ sample.description }}
          </span>
        </button>
      </div>

      <div class="mt-6">
        <CsvDropzone @use-builtin="store.loadSample('regression')" />
        <p class="mt-3 text-[11px] leading-relaxed text-ink-subtle">
          数据与运行结果只保存在本机浏览器（IndexedDB），不会上传；点「换一份数据」会清除本地草稿。
        </p>
      </div>
    </div>

    <div class="mt-8 rounded border border-line bg-paper-2 p-5">
      <p class="text-sm font-medium">想直接比较同族算法？</p>
      <p class="mt-1 max-w-[72ch] text-xs leading-relaxed text-ink-muted">
        优化、评价、聚类、预测四类各内置了一份可复现数据集：选两个以上同族算法，就能在同一份输入上
        直接对比指标、排序与曲线，不用自己准备 CSV。那条线是独立实验，不读取你的草稿，也不产生可导出结论。
      </p>
      <RouterLink
        to="/lab/compare"
        class="mt-3 inline-flex min-h-9 items-center gap-1 text-sm text-brand hover:underline"
      >
        去算法对比
        <span aria-hidden="true">→</span>
      </RouterLink>
    </div>
  </section>
</template>

<style scoped>
.is-focus {
  outline: 2px solid var(--color-brand);
  outline-offset: -2px;
  background: var(--color-brand-soft);
  color: var(--color-ink);
}
</style>
