<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import type { SamplePrediction } from '@/core/validation/run'

const props = defineProps<{
  samples: SamplePrediction[]
  models: { id: string; label: string }[]
  featureNames?: string[]
  featureRows?: number[][]
}>()

const SERIES = [
  { color: 'var(--color-s1)', dash: 'none' },
  { color: 'var(--color-s2)', dash: '7 4' },
  { color: 'var(--color-s3)', dash: '2 3' },
  { color: 'var(--color-s4)', dash: '8 3 2 3' },
  { color: 'var(--color-s5)', dash: '4 3' },
  { color: 'var(--color-s6)', dash: '1 3' },
]

interface Row {
  /** 在完整索引里的位置（0 起） */
  ordinal: number
  /** 原行号（清洗后序号，0 起） */
  index: number
  yTrue: number | null
  predictions: Record<string, number>
  low: number | null
  high: number | null
  gap: number | null
  /** 给出有限预测的模型数 */
  modelCount: number
}

type ComparableRow = Row & { low: number; high: number; gap: number }

function isFiniteNumber(value: number | null | undefined): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

function format(value: number | null | undefined, digits = 3): string {
  if (!isFiniteNumber(value)) return '—'
  return value.toFixed(digits)
}

function formatTick(value: number, span: number): string {
  if (!Number.isFinite(value)) return '—'
  if (span >= 100) return value.toFixed(0)
  if (span >= 10) return value.toFixed(1)
  if (span >= 1) return value.toFixed(2)
  return value.toFixed(3)
}

const summaryId = useId()
const root = ref<HTMLElement | null>(null)
const measured = ref(0)
const selected = ref<number | null>(null)
const query = ref('')
const queryError = ref('')
const viewChoice = ref<'line' | 'interval' | null>(null)
let observer: ResizeObserver | null = null

onMounted(() => {
  const element = root.value
  if (!element) return
  measured.value = element.clientWidth
  if (typeof ResizeObserver === 'undefined') return
  observer = new ResizeObserver((entries) => {
    const width = entries[0]?.contentRect.width ?? 0
    if (width > 0 && Math.abs(width - measured.value) > 0.5) measured.value = width
  })
  observer.observe(element)
})

onBeforeUnmount(() => {
  observer?.disconnect()
})

watch(
  () => props.samples,
  () => {
    selected.value = null
    query.value = ''
    queryError.value = ''
  },
)

/** 计算层：在全部行上求「最大预测 − 最小预测」，不抽样、不填零 */
const full = computed<Row[]>(() => {
  const ordered = [...props.samples].sort((a, b) => a.index - b.index)
  return ordered.map((sample, ordinal) => {
    const predictions: Record<string, number> = {}
    for (const model of props.models) {
      const value = sample.predictions[model.id]
      if (isFiniteNumber(value)) predictions[model.id] = value
    }
    const known = Object.values(predictions)
    const yTrue = isFiniteNumber(sample.yTrue) ? sample.yTrue : null
    if (known.length < 2) {
      return {
        ordinal,
        index: sample.index,
        yTrue,
        predictions,
        low: null,
        high: null,
        gap: null,
        modelCount: known.length,
      }
    }
    const low = Math.min(...known)
    const high = Math.max(...known)
    return {
      ordinal,
      index: sample.index,
      yTrue,
      predictions,
      low,
      high,
      gap: high - low,
      modelCount: known.length,
    }
  })
})

const comparable = computed<ComparableRow[]>(() =>
  full.value.filter(
    (row): row is ComparableRow => row.gap !== null && row.low !== null && row.high !== null,
  ),
)

const peak = computed<ComparableRow | null>(() => {
  let best: ComparableRow | null = null
  for (const row of comparable.value) {
    if (!best || row.gap > best.gap) best = row
  }
  return best
})

const focused = computed<Row | null>(() => {
  const rows = full.value
  if (rows.length === 0) return null
  return rows.find((row) => row.index === selected.value) ?? peak.value ?? rows[0] ?? null
})

const layout = computed(() => {
  const width = Math.round(Math.min(1080, Math.max(272, measured.value || 640)))
  const compact = width < 520
  const height = compact ? 240 : 300
  const left = compact ? 40 : 50
  const right = compact ? 12 : 16
  const top = compact ? 24 : 28
  const bottom = compact ? 42 : 46
  return { width, height, compact, left, right, top, bottom }
})

const maxPoints = computed(() => {
  const width = layout.value.width
  if (width < 480) return 46
  if (width < 768) return 80
  return 140
})

/** 显示层：按屏宽分桶，保留桶首末、分歧峰、真值/曲线极值与当前选择，按原顺序去重 */
const drawn = computed<ComparableRow[]>(() => {
  const rows = comparable.value
  if (rows.length === 0) return []
  const keep = new Set<number>()
  const budget = Math.max(8, maxPoints.value)
  /** 每个桶保留首末两点，因此桶数按预算的一半计算 */
  const stride = Math.max(1, Math.ceil(rows.length / Math.max(2, Math.floor(budget / 2))))

  for (let start = 0; start < rows.length; start += stride) {
    keep.add(rows[start]!.ordinal)
    keep.add(rows[Math.min(rows.length - 1, start + stride - 1)]!.ordinal)
  }

  const peakRow = peak.value
  if (peakRow) keep.add(peakRow.ordinal)

  let lowestTruth: ComparableRow | null = null
  let highestTruth: ComparableRow | null = null
  let lowestLow: ComparableRow | null = null
  let highestHigh: ComparableRow | null = null
  for (const row of rows) {
    if (row.yTrue !== null) {
      if (!lowestTruth || row.yTrue < (lowestTruth.yTrue ?? Number.POSITIVE_INFINITY)) lowestTruth = row
      if (!highestTruth || row.yTrue > (highestTruth.yTrue ?? Number.NEGATIVE_INFINITY)) highestTruth = row
    }
    if (!lowestLow || row.low < lowestLow.low) lowestLow = row
    if (!highestHigh || row.high > highestHigh.high) highestHigh = row
  }
  if (lowestTruth) keep.add(lowestTruth.ordinal)
  if (highestTruth) keep.add(highestTruth.ordinal)
  if (lowestLow) keep.add(lowestLow.ordinal)
  if (highestHigh) keep.add(highestHigh.ordinal)

  const focusRow = focused.value
  if (focusRow) {
    const row = rows.find((item) => item.index === focusRow.index)
    if (row) keep.add(row.ordinal)
  }

  return rows.filter((row) => keep.has(row.ordinal))
})

const caption = computed(() => {
  const focusRow = focused.value
  const base = `完整 ${full.value.length} 行 · 绘制 ${drawn.value.length} 个代表点`
  return focusRow ? `${base} · 选中原第 ${focusRow.index + 1} 行` : base
})

const incomparableCount = computed(() => full.value.length - comparable.value.length)

const view = computed<'line' | 'interval'>(
  () => viewChoice.value ?? ((props.featureNames?.length ?? 0) > 0 ? 'interval' : 'line'),
)

const chart = computed(() => {
  const rows = drawn.value
  if (rows.length === 0) return null

  const values: number[] = []
  for (const row of comparable.value) {
    values.push(row.low, row.high)
    if (row.yTrue !== null) values.push(row.yTrue)
  }
  if (values.length === 0) return null

  let min = Math.min(...values)
  let max = Math.max(...values)
  if (!Number.isFinite(min) || !Number.isFinite(max)) return null
  if (max - min < 1e-9) {
    max += 1
    min -= 1
  }
  const padding = (max - min) * 0.06
  min -= padding
  max += padding

  const lay = layout.value
  const first = full.value[0]?.index ?? 0
  const last = full.value[full.value.length - 1]?.index ?? first + 1
  const span = Math.max(1, last - first)
  const x = (index: number): number =>
    lay.left + ((index - first) / span) * (lay.width - lay.left - lay.right)
  const y = (value: number): number =>
    lay.top + (1 - (value - min) / (max - min)) * (lay.height - lay.top - lay.bottom)
  const bottom = lay.height - lay.bottom

  let actualPath = ''
  let open = false
  for (const row of rows) {
    if (row.yTrue === null) {
      open = false
      continue
    }
    actualPath += `${open ? 'L' : 'M'}${x(row.index).toFixed(1)},${y(row.yTrue).toFixed(1)}`
    open = true
  }

  const seriesPaths = props.models.map((model, index) => {
    const style = SERIES[index % SERIES.length] ?? SERIES[0]!
    let path = ''
    let drawing = false
    for (const row of rows) {
      const value = row.predictions[model.id]
      if (!isFiniteNumber(value)) {
        drawing = false
        continue
      }
      path += `${drawing ? 'L' : 'M'}${x(row.index).toFixed(1)},${y(value).toFixed(1)}`
      drawing = true
    }
    return { id: model.id, label: model.label, color: style.color, dash: style.dash, path }
  })

  const tops = rows.map((row) => `${x(row.index).toFixed(1)},${y(row.high).toFixed(1)}`)
  const bottoms = [...rows]
    .reverse()
    .map((row) => `${x(row.index).toFixed(1)},${y(row.low).toFixed(1)}`)
  const bandPath = rows.length > 1 ? `M${tops.join('L')}L${bottoms.join('L')}Z` : ''

  const peakRow = peak.value
  const peakPoint = peakRow
    ? {
        x: x(peakRow.index),
        top: y(peakRow.high),
        label: `最大分歧 · 原第 ${peakRow.index + 1} 行`,
        anchor: x(peakRow.index) > lay.width * 0.62 ? 'end' : 'start',
        labelX: x(peakRow.index) + (x(peakRow.index) > lay.width * 0.62 ? -6 : 6),
      }
    : null

  const focusRow = focused.value
  const focusX = focusRow ? x(focusRow.index) : null
  const focusActual =
    focusRow && focusRow.yTrue !== null ? { x: focusX ?? 0, y: y(focusRow.yTrue) } : null
  const focusPredictions = focusRow
    ? props.models.flatMap((model, index) => {
        const value = focusRow.predictions[model.id]
        if (!isFiniteNumber(value)) return []
        return [
          {
            id: model.id,
            x: x(focusRow.index),
            y: y(value),
            color: (SERIES[index % SERIES.length] ?? SERIES[0]!).color,
          },
        ]
      })
    : []

  const yTickCount = lay.compact ? 3 : 5
  const ticks = Array.from({ length: yTickCount }, (_, index) => {
    const value = min + ((max - min) * index) / Math.max(1, yTickCount - 1)
    return { value, y: y(value), label: formatTick(value, max - min) }
  })

  const xTickIndexes = [
    ...new Set(
      lay.compact
        ? [first, last]
        : [first, first + Math.round(span / 3), first + Math.round((span * 2) / 3), last],
    ),
  ]

  return {
    width: lay.width,
    height: lay.height,
    left: lay.left,
    right: lay.right,
    top: lay.top,
    bottom,
    actualPath,
    seriesPaths,
    bandPath,
    peakPoint,
    focusX,
    focusActual,
    focusPredictions,
    ticks,
    xTicks: xTickIndexes.map((index) => ({
      index,
      x: x(index),
      anchor: index === first ? 'start' : index === last ? 'end' : 'middle',
    })),
    xOf: x,
    yOf: y,
    min,
    max,
  }
})

/** 无自然顺序的数据：按预测极差排序的水平区间点图 */
const interval = computed(() => {
  if (view.value !== 'interval') return null
  const rows = [...comparable.value]
    .sort((a, b) => b.gap - a.gap)
    .slice(0, layout.value.compact ? 10 : 16)
  if (rows.length === 0) return null

  const values: number[] = []
  for (const row of rows) {
    values.push(row.low, row.high)
    if (row.yTrue !== null) values.push(row.yTrue)
  }
  let min = Math.min(...values)
  let max = Math.max(...values)
  if (!Number.isFinite(min) || !Number.isFinite(max)) return null
  if (max - min < 1e-9) {
    max += 1
    min -= 1
  }
  const padding = (max - min) * 0.08
  min -= padding
  max += padding

  const rowHeight = 24
  const left = layout.value.compact ? 58 : 70
  const right = 18
  const top = 24
  const bottom = 38
  const width = layout.value.width
  const height = top + bottom + rows.length * rowHeight
  const x = (value: number): number => left + ((value - min) / (max - min)) * (width - left - right)

  const tickCount = layout.value.compact ? 3 : 4
  const ticks = Array.from({ length: tickCount }, (_, index) => {
    const value = min + ((max - min) * index) / Math.max(1, tickCount - 1)
    return { value, x: x(value), label: formatTick(value, max - min) }
  })

  return {
    width,
    height,
    left,
    right,
    top,
    rowHeight,
    ticks,
    rows: rows.map((row, position) => ({
      index: row.index,
      label: `第${row.index + 1}行`,
      gap: row.gap,
      y: top + position * rowHeight + rowHeight / 2,
      left: x(row.low),
      right: x(row.high),
      yTrue: row.yTrue === null ? null : x(row.yTrue),
      dots: props.models.flatMap((model, modelIndex) => {
        const value = row.predictions[model.id]
        if (!isFiniteNumber(value)) return []
        return [
          {
            id: model.id,
            x: x(value),
            color: (SERIES[modelIndex % SERIES.length] ?? SERIES[0]!).color,
          },
        ]
      }),
    })),
    axisLabel: '预测值：左端最小，右端最大；实心点为实际值',
  }
})

const position = computed(() => {
  const focusRow = focused.value
  if (!focusRow) return -1
  return full.value.findIndex((row) => row.index === focusRow.index)
})

const canPrev = computed(() => position.value > 0)
const canNext = computed(() => position.value >= 0 && position.value < full.value.length - 1)

const activeModels = computed(() => {
  const row = focused.value
  if (!row) return []
  return props.models.map((model) => {
    const value = row.predictions[model.id]
    const known = isFiniteNumber(value) ? value : null
    return {
      ...model,
      value: known,
      residual: known === null || row.yTrue === null ? null : row.yTrue - known,
    }
  })
})

const activeFeatures = computed(() => {
  const row = focused.value
  const names = props.featureNames ?? []
  const rows = props.featureRows ?? []
  if (!row || names.length === 0) return []
  const values = rows[row.index]
  if (!values) return []
  return names.map((name, index) => ({ name, value: values[index] }))
})

const summary = computed(() => {
  const peakRow = peak.value
  if (!peakRow) {
    return `共 ${full.value.length} 行，其中没有任何一行有至少两个模型给出有限预测，无法比较。`
  }
  return `实际值与 ${props.models.length} 条模型预测线的对比。完整 ${full.value.length} 行，图中绘制 ${drawn.value.length} 个代表点。模型间最大分歧 ${peakRow.gap.toFixed(3)}，出现在原第 ${peakRow.index + 1} 行，涉及 ${peakRow.modelCount} 个模型。可用上一行/下一行或查找行号逐行查看。`
})

function move(step: number): void {
  const index = position.value + step
  const row = full.value[index]
  if (row) selected.value = row.index
}

function selectRow(index: number): void {
  selected.value = index
}

function locate(): void {
  const target = Math.round(Number(query.value))
  if (!Number.isFinite(target) || target < 1) {
    queryError.value = '请输入不小于 1 的原行号'
    return
  }
  const row = full.value.find((item) => item.index + 1 === target)
  if (!row) {
    queryError.value = `完整索引里没有第 ${target} 行`
    return
  }
  queryError.value = ''
  selected.value = row.index
}

function pickLine(event: MouseEvent): void {
  const current = chart.value
  if (!current) return
  const svg = event.currentTarget as SVGSVGElement
  const rect = svg.getBoundingClientRect()
  if (rect.width <= 0) return
  const first = full.value[0]?.index ?? 0
  const last = full.value[full.value.length - 1]?.index ?? first
  const pointer = ((event.clientX - rect.left) / rect.width) * current.width
  const ratio = (pointer - current.left) / Math.max(1, current.width - current.left - current.right)
  const target = first + Math.min(1, Math.max(0, ratio)) * Math.max(1, last - first)
  let best: Row | null = null
  for (const row of full.value) {
    if (!best || Math.abs(row.index - target) < Math.abs(best.index - target)) best = row
  }
  if (best) selected.value = best.index
}
</script>

<template>
  <div ref="root">
    <div class="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-ink-muted">
      <span class="flex items-center gap-1.5">
        <svg width="18" height="6" aria-hidden="true">
          <line x1="0" y1="3" x2="18" y2="3" stroke="currentColor" stroke-width="1.6" />
        </svg>
        实际值
      </span>
      <span v-for="(model, index) in models" :key="model.id" class="flex items-center gap-1.5">
        <svg width="18" height="6" aria-hidden="true">
          <line
            x1="0"
            y1="3"
            x2="18"
            y2="3"
            :stroke="SERIES[index % SERIES.length]!.color"
            stroke-width="2"
            :stroke-dasharray="SERIES[index % SERIES.length]!.dash"
          />
        </svg>
        {{ model.label }}
      </span>
      <span class="flex items-center gap-1.5">
        <span class="inline-block h-3 w-1.5 bg-line-strong" />
        模型间预测范围（不是置信区间）
      </span>
      <span class="ml-auto text-[11px] text-ink-subtle">点按图中任意位置查看该行</span>
    </div>

    <div class="mt-2 flex flex-wrap items-center gap-2 text-[11px]">
      <div class="inline-flex overflow-hidden rounded border border-line-strong" role="group" aria-label="分歧图显示方式">
        <button
          type="button"
          class="min-h-9 px-2.5 text-xs transition-colors duration-150"
          :class="view === 'line' ? 'bg-brand-solid text-white' : 'bg-paper text-ink-muted hover:bg-paper-3'"
          :aria-pressed="view === 'line'"
          @click="viewChoice = 'line'"
        >
          按行序折线
        </button>
        <button
          type="button"
          class="min-h-9 px-2.5 text-xs transition-colors duration-150"
          :class="view === 'interval' ? 'bg-brand-solid text-white' : 'bg-paper text-ink-muted hover:bg-paper-3'"
          :aria-pressed="view === 'interval'"
          @click="viewChoice = 'interval'"
        >
          按极差区间点图
        </button>
      </div>
      <p class="text-ink-subtle">{{ caption }}</p>
      <p v-if="incomparableCount > 0" class="text-ink-subtle">· {{ incomparableCount }} 行不可比较</p>
    </div>

    <div v-if="!chart && !interval" class="mt-3 text-sm text-ink-subtle">暂无可绘制的预测数据。</div>

    <svg
      v-if="view === 'line' && chart"
      :viewBox="`0 0 ${chart.width} ${chart.height}`"
      :style="{ height: `${chart.height}px` }"
      class="mt-2 block w-full cursor-crosshair"
      role="img"
      :aria-describedby="summaryId"
      @click="pickLine"
    >
      <g aria-hidden="true">
        <g v-for="tick in chart.ticks" :key="`y-${tick.value}`">
          <line
            :x1="chart.left"
            :x2="chart.width - chart.right"
            :y1="tick.y"
            :y2="tick.y"
            class="map-grid"
          />
          <text :x="chart.left - 8" :y="tick.y + 4" text-anchor="end" class="map-text">
            {{ tick.label }}
          </text>
        </g>

        <path v-if="chart.bandPath" :d="chart.bandPath" class="map-band" />

        <path :d="chart.actualPath" fill="none" stroke="var(--color-ink)" stroke-width="1.6" />

        <path
          v-for="serie in chart.seriesPaths"
          :key="serie.id"
          :d="serie.path"
          fill="none"
          :stroke="serie.color"
          stroke-width="2"
          :stroke-dasharray="serie.dash"
          stroke-linejoin="round"
        />

        <template v-if="chart.peakPoint">
          <line
            :x1="chart.peakPoint.x"
            :x2="chart.peakPoint.x"
            :y1="chart.top"
            :y2="chart.bottom"
            stroke="var(--color-ink-subtle)"
            stroke-width="1"
            stroke-dasharray="2 3"
          />
          <text
            :x="chart.peakPoint.labelX"
            :y="chart.peakPoint.top - 6"
            :text-anchor="chart.peakPoint.anchor"
            class="map-label"
          >
            {{ chart.peakPoint.label }}
          </text>
          <text
            :x="chart.peakPoint.labelX"
            :y="chart.top + 12"
            :text-anchor="chart.peakPoint.anchor"
            class="map-label"
          >
            模型间预测范围
          </text>
        </template>

        <template v-if="chart.focusX !== null">
          <line
            :x1="chart.focusX"
            :x2="chart.focusX"
            :y1="chart.top"
            :y2="chart.bottom"
            stroke="var(--color-brand)"
            stroke-width="1"
            stroke-dasharray="3 3"
            opacity="0.7"
          />
          <circle
            v-if="chart.focusActual"
            :cx="chart.focusActual.x"
            :cy="chart.focusActual.y"
            r="3.4"
            fill="var(--color-ink)"
            stroke="var(--color-paper)"
            stroke-width="1"
          />
          <circle
            v-for="point in chart.focusPredictions"
            :key="`focus-${point.id}`"
            :cx="point.x"
            :cy="point.y"
            r="3"
            fill="var(--color-paper)"
            :stroke="point.color"
            stroke-width="1.6"
          />
        </template>

        <line
          :x1="chart.left"
          :x2="chart.width - chart.right"
          :y1="chart.bottom"
          :y2="chart.bottom"
          stroke="var(--color-line-strong)"
        />
        <text
          v-for="tick in chart.xTicks"
          :key="`x-${tick.index}`"
          :x="tick.x"
          :y="chart.bottom + 16"
          :text-anchor="tick.anchor"
          class="map-text"
        >
          第{{ tick.index + 1 }}行
        </text>
        <text :x="chart.left" :y="chart.height - 6" class="map-text map-axis-label">
          原行号（完整 {{ full.length }} 行）
        </text>
      </g>
    </svg>

    <svg
      v-else-if="view === 'interval' && interval"
      :viewBox="`0 0 ${interval.width} ${interval.height}`"
      :style="{ height: `${interval.height}px` }"
      class="mt-2 block w-full"
      role="img"
      :aria-describedby="summaryId"
    >
      <g aria-hidden="true">
        <g v-for="tick in interval.ticks" :key="`ix-${tick.value}`">
          <line :x1="tick.x" :x2="tick.x" :y1="interval.top" :y2="interval.height - 30" class="map-grid" />
          <text :x="tick.x" :y="interval.height - 14" text-anchor="middle" class="map-text">
            {{ tick.label }}
          </text>
        </g>

        <g
          v-for="row in interval.rows"
          :key="row.index"
          role="button"
          tabindex="0"
          :aria-label="`${row.label}，预测极差 ${format(row.gap)}`"
          class="cursor-pointer"
          @click="selectRow(row.index)"
          @keydown.enter.prevent="selectRow(row.index)"
        >
          <rect
            :x="interval.left - 4"
            :y="row.y - interval.rowHeight / 2"
            :width="interval.width - interval.left - interval.right + 8"
            :height="interval.rowHeight"
            :fill="row.index === focused?.index ? 'var(--color-brand-soft)' : 'transparent'"
          />
          <line
            :x1="row.left"
            :x2="row.right"
            :y1="row.y"
            :y2="row.y"
            stroke="var(--color-line-strong)"
            stroke-width="2"
          />
          <text :x="interval.left - 10" :y="row.y + 4" text-anchor="end" class="map-text">
            {{ row.label }}
          </text>
          <circle
            v-if="row.yTrue !== null"
            :cx="row.yTrue"
            :cy="row.y"
            r="3.2"
            fill="var(--color-ink)"
            stroke="var(--color-paper)"
            stroke-width="1"
          />
          <circle
            v-for="dot in row.dots"
            :key="`${row.index}-${dot.id}`"
            :cx="dot.x"
            :cy="row.y"
            r="2.4"
            fill="var(--color-paper)"
            :stroke="dot.color"
            stroke-width="1.4"
          />
        </g>

        <text :x="interval.left" :y="interval.height - 1" class="map-text map-axis-label">
          {{ interval.axisLabel }}
        </text>
      </g>
    </svg>

    <div v-if="focused" class="mt-4 rounded border border-line bg-paper-2 p-4" aria-live="polite">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <p class="text-sm font-medium">
          原第 <span class="num">{{ focused.index + 1 }}</span> 行
          <span class="ml-1 text-xs font-normal text-ink-subtle">（清洗后序号，完整索引 {{ full.length }} 行）</span>
          <span class="num ml-2 text-xs font-normal text-ink-subtle">
            模型间分歧
            {{ focused.gap === null ? '不可比较（少于两个有效预测）' : format(focused.gap) }}
          </span>
        </p>
        <div class="flex flex-wrap items-center gap-2">
          <button
            type="button"
            class="inline-flex min-h-11 items-center rounded border border-line-strong px-2.5 py-1 text-xs transition-colors duration-150 hover:bg-paper-3 disabled:cursor-not-allowed disabled:opacity-40"
            :disabled="!canPrev"
            @click="move(-1)"
          >
            上一行
          </button>
          <button
            type="button"
            class="inline-flex min-h-11 items-center rounded border border-line-strong px-2.5 py-1 text-xs transition-colors duration-150 hover:bg-paper-3 disabled:cursor-not-allowed disabled:opacity-40"
            :disabled="!canNext"
            @click="move(1)"
          >
            下一行
          </button>
          <form class="flex items-center gap-1.5" @submit.prevent="locate">
            <label class="sr-only" for="divergence-find">查找原行号</label>
            <input
              id="divergence-find"
              v-model="query"
              type="number"
              min="1"
              inputmode="numeric"
              placeholder="行号"
              class="h-11 w-20 rounded border border-line-strong bg-paper px-2 text-xs"
            />
            <button
              type="submit"
              class="inline-flex min-h-11 items-center rounded border border-line-strong px-2.5 py-1 text-xs transition-colors duration-150 hover:bg-paper-3"
            >
              查找
            </button>
          </form>
        </div>
      </div>
      <p v-if="queryError" class="mt-1 text-xs text-danger" role="alert">{{ queryError }}</p>

      <div class="mt-3 grid gap-5 sm:grid-cols-2">
        <div>
          <p class="text-xs text-ink-subtle">实际值、预测与残差（实际 − 预测）</p>
          <table class="mt-2 w-full border-collapse text-xs">
            <thead>
              <tr class="border-b border-line text-ink-subtle">
                <th scope="col" class="py-1.5 pr-2 text-left font-normal">模型</th>
                <th scope="col" class="py-1.5 pr-2 text-right font-normal">预测</th>
                <th scope="col" class="py-1.5 text-right font-normal">残差</th>
              </tr>
            </thead>
            <tbody>
              <tr class="border-b border-line">
                <th scope="row" class="py-1.5 pr-2 text-left font-normal">实际值</th>
                <td class="num py-1.5 pr-2 text-right">{{ format(focused.yTrue) }}</td>
                <td class="num py-1.5 text-right text-ink-subtle">—</td>
              </tr>
              <tr v-for="model in activeModels" :key="model.id" class="border-b border-line last:border-0">
                <th scope="row" class="py-1.5 pr-2 text-left font-normal">{{ model.label }}</th>
                <td class="num py-1.5 pr-2 text-right">
                  {{ model.value === null ? '不可比较' : format(model.value) }}
                </td>
                <td class="num py-1.5 text-right text-ink-muted">{{ format(model.residual) }}</td>
              </tr>
            </tbody>
          </table>
        </div>

        <div>
          <p class="text-xs text-ink-subtle">该行特征（清洗后数值）</p>
          <dl v-if="activeFeatures.length > 0" class="mt-2 space-y-1.5 text-xs">
            <div
              v-for="feature in activeFeatures"
              :key="feature.name"
              class="flex items-baseline justify-between gap-3 border-b border-line pb-1.5 last:border-0"
            >
              <dt class="text-ink-muted">{{ feature.name }}</dt>
              <dd class="num text-ink">{{ format(feature.value) }}</dd>
            </div>
          </dl>
          <p v-else class="mt-2 text-xs leading-relaxed text-ink-subtle">
            预测模式只使用单变量序列，没有特征行；上方表格已列出该时间点的实际值与各模型预测。
          </p>
        </div>
      </div>
    </div>

    <p :id="summaryId" class="sr-only">{{ summary }}</p>
  </div>
</template>

<style scoped>
.map-grid {
  stroke: var(--color-line);
  stroke-width: 1;
}

.map-text {
  fill: var(--color-ink-subtle);
  font-family: var(--font-mono);
  font-size: 12px;
}

.map-axis-label {
  font-family: var(--font-sans);
  font-size: 11px;
}

.map-band {
  fill: var(--color-line-strong);
  opacity: 0.28;
}

.map-label {
  fill: var(--color-ink-subtle);
  font-family: var(--font-sans);
  font-size: 11px;
  paint-order: stroke;
  stroke: var(--color-paper);
  stroke-width: 3px;
}
</style>
