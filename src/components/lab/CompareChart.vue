<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { CompareChartData } from '@/core/compare/types'

/**
 * 下面两个类型只是“可选扩展”的读取方式，公共 props 仍然是 CompareChartData：
 * - series[].x / guide.x / xValues：显式横坐标（时间戳、预算、代数）
 * - history：训练段历史，与真值同为墨色实线
 * 未提供时按记录点序号定位，绝不把不同长度的数组拉伸成同一步数。
 */
interface ExtraSeries {
  x?: number[]
}
interface ExtraData {
  xValues?: number[]
  xUnit?: string
  history?: { name: string; points: number[]; x?: number[] }
}

const props = defineProps<{ data: CompareChartData }>()

const MOBILE_WIDTH = 520
const DASHES = ['none', '6 3', '2 3', '9 3 2 3', '4 3', '1 4']

interface PlotPoint {
  x: number
  y: number
}

interface Drawable {
  paths: string[]
  dots: PlotPoint[]
}

interface Entry {
  name: string
  colorVar: string
  dash: string
  value: number | null
  y: number | null
}

function isFiniteNumber(value: number | null | undefined): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

function resolveX(
  count: number,
  own: number[] | undefined,
  shared: number[] | undefined,
): (number | null)[] {
  const source = own && own.length === count ? own : shared && shared.length === count ? shared : null
  const result: (number | null)[] = []
  for (let index = 0; index < count; index++) {
    const value = source ? source[index] : index
    result.push(isFiniteNumber(value) ? value : null)
  }
  return result
}

function formatTick(value: number, span: number): string {
  if (!Number.isFinite(value)) return '—'
  if (span >= 100) return value.toFixed(0)
  if (span >= 10) return value.toFixed(1)
  if (span >= 1) return value.toFixed(2)
  return value.toFixed(3)
}

function formatDiff(value: number, digits: number): string {
  if (!Number.isFinite(value)) return '—'
  if (value === 0) return '参照'
  const floor = 0.5 * 10 ** -digits
  if (Math.abs(value) < floor) {
    return `${value > 0 ? '+' : '−'}<${(10 ** -digits).toFixed(digits)}`
  }
  return `${value > 0 ? '+' : '−'}${Math.abs(value).toFixed(digits)}`
}

function formatRelative(value: number): string {
  if (!Number.isFinite(value) || value === 0) return ''
  return `${value > 0 ? '+' : '−'}${(Math.abs(value) * 100).toFixed(1)}%`
}

function signed(value: number): string {
  if (!Number.isFinite(value)) return '—'
  if (value === 0) return '0.00'
  return `${value > 0 ? '+' : '−'}${Math.abs(value).toFixed(2)}`
}

function signedPercent(value: number): string {
  if (!Number.isFinite(value)) return ''
  return `${value > 0 ? '+' : '−'}${(Math.abs(value) * 100).toFixed(1)}%`
}

const root = ref<HTMLElement | null>(null)
const measured = ref(0)
const selectedX = ref<number | null>(null)
const expanded = ref<string[]>([])
const fullPrecision = ref(false)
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
  () => props.data,
  () => {
    selectedX.value = null
    expanded.value = []
  },
)

const layout = computed(() => {
  const width = Math.round(Math.min(1180, Math.max(264, measured.value || 520)))
  const compact = width < MOBILE_WIDTH
  const height = compact ? 228 : 272
  const pad = compact
    ? { left: 42, right: 14, top: 38, bottom: 42 }
    : { left: 56, right: 20, top: 34, bottom: 46 }
  return {
    width,
    height,
    compact,
    pad,
    plotW: width - pad.left - pad.right,
    plotH: height - pad.top - pad.bottom,
  }
})

const unit = computed(() => {
  const match = /[（(]([^（）()]+)[）)]\s*$/.exec(props.data.yLabel)
  return match?.[1]?.trim() ?? ''
})

const unevenSeries = computed(
  () => props.data.series.some((serie) => serie.points.length !== props.data.series[0]?.points.length),
)

const axisCaption = computed(() => {
  const extra = props.data as CompareChartData & ExtraData
  return extra.xUnit ? `${props.data.xLabel}（${extra.xUnit}）` : props.data.xLabel
})

const chartTitle = computed(
  () => `${props.data.xLabel} · ${props.data.series.length} 条预测曲线${props.data.guide ? ' + 真值' : ''}`,
)

const geometry = computed(() => {
  const data = props.data
  const extra = data as CompareChartData & ExtraData
  const lay = layout.value
  if (data.series.length === 0) return null

  const series = data.series.map((serie, index) => {
    const own = (serie as typeof serie & ExtraSeries).x
    return {
      name: serie.name,
      colorVar: serie.colorVar,
      dash: DASHES[index % DASHES.length] ?? 'none',
      values: serie.points,
      xs: resolveX(serie.points.length, own, extra.xValues),
    }
  })

  const guide = data.guide
    ? {
        name: data.guide.name,
        values: data.guide.points,
        xs: resolveX(
          data.guide.points.length,
          (data.guide as typeof data.guide & ExtraSeries).x,
          extra.xValues,
        ),
      }
    : null
  const history = extra.history
    ? {
        name: extra.history.name,
        values: extra.history.points,
        xs: resolveX(extra.history.points.length, extra.history.x, extra.xValues),
      }
    : null

  const allX = [
    ...series.flatMap((item) => item.xs),
    ...(guide?.xs ?? []),
    ...(history?.xs ?? []),
  ].filter(isFiniteNumber)
  const allY = [
    ...series.flatMap((item) => item.values),
    ...(guide?.values ?? []),
    ...(history?.values ?? []),
  ].filter(isFiniteNumber)
  if (allY.length === 0) return null

  let xMin = allX.length > 0 ? Math.min(...allX) : 0
  let xMax = allX.length > 0 ? Math.max(...allX) : 1
  if (xMax - xMin < 1e-12) xMax = xMin + 1
  let yMin = Math.min(...allY)
  let yMax = Math.max(...allY)
  const yPad = (yMax - yMin) * 0.08 || Math.abs(yMax) * 0.08 || 1
  yMin -= yPad
  yMax += yPad

  const sx = (x: number): number => lay.pad.left + ((x - xMin) / (xMax - xMin)) * lay.plotW
  const sy = (value: number): number =>
    lay.pad.top + (1 - (value - yMin) / (yMax - yMin)) * lay.plotH

  const pathOf = (group: PlotPoint[]): string =>
    group
      .map((point, index) => `${index === 0 ? 'M' : 'L'}${point.x.toFixed(1)},${point.y.toFixed(1)}`)
      .join(' ')

  /** 缺测处直接断开：一个段内的相邻点才连线 */
  const drawableOf = (xs: (number | null)[], values: number[]): Drawable => {
    const groups: PlotPoint[][] = []
    let current: PlotPoint[] = []
    for (let index = 0; index < values.length; index++) {
      const x = xs[index]
      const value = values[index]
      if (!isFiniteNumber(x) || !isFiniteNumber(value)) {
        if (current.length > 0) groups.push(current)
        current = []
        continue
      }
      current.push({ x: sx(x), y: sy(value) })
    }
    if (current.length > 0) groups.push(current)
    return {
      paths: groups.filter((group) => group.length > 1).map(pathOf),
      dots: groups.filter((group) => group.length === 1).flat(),
    }
  }

  const guideMap = new Map<number, number>()
  if (guide) {
    guide.xs.forEach((x, index) => {
      const value = guide.values[index]
      if (isFiniteNumber(x) && isFiniteNumber(value)) guideMap.set(x, value)
    })
  }

  const valueAt = (item: { xs: (number | null)[]; values: number[] }, x: number): number | null => {
    const index = item.xs.findIndex((value) => value === x)
    if (index < 0) return null
    const value = item.values[index]
    return isFiniteNumber(value) ? value : null
  }

  const metricOf = (item: { xs: (number | null)[]; values: number[] }): number => {
    if (guideMap.size > 0) {
      let squared = 0
      let count = 0
      item.xs.forEach((x, index) => {
        if (!isFiniteNumber(x)) return
        const value = item.values[index]
        const truth = guideMap.get(x)
        if (!isFiniteNumber(value) || truth === undefined) return
        squared += (value - truth) ** 2
        count++
      })
      if (count > 0) return Math.sqrt(squared / count)
    }
    const finite = item.values.filter(isFiniteNumber)
    return finite.length > 0 ? Math.min(...finite) : Number.POSITIVE_INFINITY
  }

  const metrics = series.map(metricOf)
  const ranks = new Array<number>(series.length).fill(0)
  const tied = new Array<boolean>(series.length).fill(false)
  const order = metrics.map((value, index) => ({ value, index })).sort((a, b) => a.value - b.value)
  let cursor = 0
  while (cursor < order.length) {
    const head = order[cursor]
    if (!head) break
    const tolerance = Math.max(1e-12, Math.abs(head.value) * 1e-9)
    let end = cursor + 1
    while (end < order.length) {
      const next = order[end]
      if (!next || !(Math.abs(next.value - head.value) <= tolerance)) break
      end++
    }
    for (let index = cursor; index < end; index++) {
      const entry = order[index]
      if (!entry) continue
      ranks[entry.index] = cursor + 1
      tied[entry.index] = end - cursor > 1
    }
    cursor = end
  }

  const finiteMetrics = metrics.filter(isFiniteNumber)
  const distinctMetrics = [...new Set(finiteMetrics)]
  let digits = 3
  while (
    digits < 6 &&
    new Set(distinctMetrics.map((value) => value.toFixed(digits))).size < distinctMetrics.length
  ) {
    digits++
  }
  const reference = finiteMetrics.length > 0 ? Math.min(...finiteMetrics) : Number.POSITIVE_INFINITY
  const metricLabel = guideMap.size > 0 ? 'RMSE' : '最小记录值'

  const summaries = series.map((item, index) => {
    const metric = metrics[index] ?? Number.POSITIVE_INFINITY
    const diff = metric - reference
    const relative = Number.isFinite(diff) && reference !== 0 ? diff / Math.abs(reference) : Number.NaN
    const finite = item.values.filter(isFiniteNumber)
    return {
      name: item.name,
      colorVar: item.colorVar,
      dash: item.dash,
      rank: ranks[index] ?? 0,
      tied: tied[index] ?? false,
      metricText: Number.isFinite(metric) ? metric.toFixed(digits) : '—',
      metricFull: Number.isFinite(metric) ? metric.toFixed(6) : '—',
      diffText: formatDiff(diff, digits),
      diffFullText: formatDiff(diff, 6),
      relativeText: formatRelative(relative),
      count: finite.length,
      last: finite.length > 0 ? (finite[finite.length - 1] ?? null) : null,
      best: finite.length > 0 ? Math.min(...finite) : null,
    }
  })

  const axisXs = [...new Set(allX)].sort((a, b) => a - b)
  const periodStyle = /期|月|日/.test(data.xLabel)
  const formatX = (x: number): string => {
    if (xMax - xMin > 1e10) {
      const date = new Date(x)
      const month = String(date.getMonth() + 1).padStart(2, '0')
      return `${date.getFullYear()}-${month}`
    }
    if (periodStyle && Number.isInteger(x) && x >= 0) return `第${x + 1}期`
    return Number.isInteger(x) ? String(x) : x.toFixed(1)
  }

  let keyX = axisXs[0] ?? xMin
  let bestSpread = -1
  for (const x of axisXs) {
    const values = series.map((item) => valueAt(item, x)).filter(isFiniteNumber)
    const truth = guideMap.get(x)
    const spread =
      values.length > 1
        ? Math.max(...values) - Math.min(...values)
        : values.length === 1 && truth !== undefined
          ? Math.abs((values[0] ?? 0) - truth)
          : 0
    if (spread > bestSpread) {
      bestSpread = spread
      keyX = x
    }
  }

  const gapPx = lay.compact ? 54 : 58
  const middleIndex = Math.floor(axisXs.length / 2)
  /** 桌面与手机都只保留「分歧峰 + 中点」两个候选，加上首末两端共 3–4 个刻度 */
  const middleCandidates = [keyX, axisXs[middleIndex] ?? keyX]
  const middleTicks: number[] = []
  for (const candidate of middleCandidates) {
    if (candidate <= xMin || candidate >= xMax) continue
    if (middleTicks.every((value) => Math.abs(sx(value) - sx(candidate)) >= gapPx)) {
      middleTicks.push(candidate)
    }
  }
  const xTicks = [xMin, ...middleTicks, xMax]
    .sort((a, b) => a - b)
    .map((x) => ({
      x,
      label: formatX(x),
      anchor: x === xMin ? 'start' : x === xMax ? 'end' : 'middle',
    }))

  const yTickCount = lay.compact ? 3 : 4
  const yTicks = Array.from({ length: yTickCount }, (_, index) => {
    const value = yMin + ((yMax - yMin) * index) / (yTickCount - 1)
    return { value, y: sy(value), label: formatTick(value, yMax - yMin) }
  })

  return {
    series: series.map((item) => ({ ...item, ...drawableOf(item.xs, item.values) })),
    guide: guide ? { ...guide, ...drawableOf(guide.xs, guide.values) } : null,
    history: history ? { ...history, ...drawableOf(history.xs, history.values) } : null,
    xMin,
    xMax,
    sx,
    sy,
    valueAt,
    axisXs,
    keyX,
    xTicks,
    yTicks,
    metricLabel,
    summaries,
    formatX,
    hasGuide: guideMap.size > 0,
    guideName: guide?.name ?? '',
    historyName: history?.name ?? '',
  }
})

const activeX = computed(() => {
  const current = geometry.value
  if (!current) return null
  const chosen = selectedX.value
  if (chosen !== null && current.axisXs.includes(chosen)) return chosen
  return current.keyX
})

const active = computed(() => {
  const current = geometry.value
  const x = activeX.value
  if (!current || x === null) return null
  return { x, px: current.sx(x) }
})

const entries = computed<Entry[]>(() => {
  const current = geometry.value
  const x = activeX.value
  if (!current || x === null) return []
  return current.series.map((item) => {
    const value = current.valueAt(item, x)
    return {
      name: item.name,
      colorVar: item.colorVar,
      dash: item.dash,
      value,
      y: value === null ? null : current.sy(value),
    }
  })
})

const drawnEntries = computed(() =>
  entries.value.filter((entry): entry is Entry & { y: number } => entry.y !== null),
)

const actualPoint = computed(() => {
  const current = geometry.value
  const x = activeX.value
  if (!current || x === null || !current.guide) return null
  const value = current.valueAt(current.guide, x)
  return value === null ? null : { value, y: current.sy(value) }
})

const brackets = computed(() => {
  const current = geometry.value
  const point = actualPoint.value
  if (!current || !point) return []
  const drawn = drawnEntries.value
  return drawn
    .filter((entry) => Math.abs(entry.y - point.y) >= 2)
    .map((entry, index, list) => ({
      name: entry.name,
      color: `var(${entry.colorVar})`,
      x: (active.value?.px ?? 0) + (index - (list.length - 1) / 2) * 3,
      y1: point.y,
      y2: entry.y,
    }))
})

const showInlineLabels = computed(() => {
  const current = geometry.value
  const point = active.value
  if (!current || !point) return false
  if (point.px > current.sx(current.xMax) - 72) return false
  const ys = drawnEntries.value.map((entry) => entry.y)
  if (ys.length === 0 || ys.length > 3) return false
  const sorted = [...ys].sort((a, b) => a - b)
  return sorted.every((y, index) => index === 0 || y - (sorted[index - 1] ?? y) >= 14)
})

const readout = computed(() => {
  const current = geometry.value
  const x = activeX.value
  if (!current || x === null) return null
  const truth = current.hasGuide && current.guide ? current.valueAt(current.guide, x) : null
  return {
    label: current.formatX(x),
    truth,
    rows: entries.value.map((entry) => ({
      ...entry,
      error: truth !== null && entry.value !== null ? truth - entry.value : null,
      rate:
        truth !== null && entry.value !== null && truth !== 0
          ? (truth - entry.value) / Math.abs(truth)
          : null,
    })),
  }
})

const ariaLabel = computed(() => {
  const current = geometry.value
  if (!current) return '折线对比图'
  return `${props.data.xLabel}折线对比图，${current.summaries.length} 条曲线；真值为墨色实线并最后绘制，预测为较细虚线；用左右方向键可逐点查看读数。`
})

function selectAt(clientX: number, target: SVGSVGElement): void {
  const current = geometry.value
  if (!current) return
  const rect = target.getBoundingClientRect()
  if (rect.width <= 0) return
  const pointer = ((clientX - rect.left) / rect.width) * layout.value.width
  const ratio = (pointer - layout.value.pad.left) / layout.value.plotW
  const value = current.xMin + Math.min(1, Math.max(0, ratio)) * (current.xMax - current.xMin)
  let nearest = current.axisXs[0] ?? current.xMin
  for (const x of current.axisXs) {
    if (Math.abs(x - value) < Math.abs(nearest - value)) nearest = x
  }
  selectedX.value = nearest
}

function onChartClick(event: MouseEvent): void {
  selectAt(event.clientX, event.currentTarget as SVGSVGElement)
}

function stepSelection(direction: number): void {
  const current = geometry.value
  if (!current) return
  const index = activeX.value === null ? -1 : current.axisXs.indexOf(activeX.value)
  const next = Math.min(current.axisXs.length - 1, Math.max(0, index + direction))
  selectedX.value = current.axisXs[next] ?? null
}

function toggleRow(name: string): void {
  expanded.value = expanded.value.includes(name)
    ? expanded.value.filter((item) => item !== name)
    : [...expanded.value, name]
}
</script>

<template>
  <div ref="root" class="compare-chart">
    <div class="chart-head">
      <p class="chart-title">{{ chartTitle }}</p>
      <p class="chart-hint">点按图中位置或按 ← → 查看任一期读数</p>
    </div>

    <p v-if="!geometry" class="chart-empty">暂无可绘制的数据。</p>

    <svg
      v-if="geometry"
      class="chart-svg"
      :viewBox="`0 0 ${layout.width} ${layout.height}`"
      :style="{ height: `${layout.height}px` }"
      role="img"
      :aria-label="ariaLabel"
      tabindex="0"
      @click="onChartClick"
      @keydown.left.prevent="stepSelection(-1)"
      @keydown.right.prevent="stepSelection(1)"
    >
      <g aria-hidden="true">
        <g v-for="tick in geometry.yTicks" :key="`y-${tick.value}`">
          <line
            :x1="layout.pad.left"
            :x2="layout.width - layout.pad.right"
            :y1="tick.y"
            :y2="tick.y"
            class="grid-line"
          />
          <text :x="layout.pad.left - 8" :y="tick.y + 4" text-anchor="end" class="axis-text">
            {{ tick.label }}
          </text>
        </g>

        <line
          :x1="layout.pad.left"
          :x2="layout.width - layout.pad.right"
          :y1="layout.height - layout.pad.bottom"
          :y2="layout.height - layout.pad.bottom"
          class="axis-line"
        />
        <g v-for="tick in geometry.xTicks" :key="`x-${tick.x}`">
          <line
            :x1="geometry.sx(tick.x)"
            :x2="geometry.sx(tick.x)"
            :y1="layout.height - layout.pad.bottom"
            :y2="layout.height - layout.pad.bottom + 4"
            class="axis-line"
          />
          <text
            :x="geometry.sx(tick.x)"
            :y="layout.height - layout.pad.bottom + 18"
            :text-anchor="tick.anchor"
            class="axis-text"
          >
            {{ tick.label }}
          </text>
        </g>

        <text :x="layout.pad.left" :y="14" class="axis-label">{{ data.yLabel }}</text>
        <template v-if="geometry.hasGuide">
          <line
            :x1="geometry.sx(geometry.xMin)"
            :x2="geometry.sx(geometry.xMin)"
            :y1="layout.pad.top"
            :y2="layout.height - layout.pad.bottom"
            class="cutoff-line"
          />
          <text :x="layout.pad.left + 4" :y="layout.pad.top - 8" class="axis-text">训练截止</text>
        </template>
      </g>

      <g aria-hidden="true">
        <template v-if="geometry.history">
          <path
            v-for="(path, index) in geometry.history.paths"
            :key="`history-${index}`"
            :d="path"
            class="line-history"
          />
          <circle
            v-for="(dot, index) in geometry.history.dots"
            :key="`history-dot-${index}`"
            :cx="dot.x"
            :cy="dot.y"
            r="2"
            class="dot-history"
          />
        </template>

        <g v-for="serie in geometry.series" :key="serie.name">
          <path
            v-for="(path, index) in serie.paths"
            :key="`${serie.name}-${index}`"
            :d="path"
            class="line-prediction"
            :stroke="`var(${serie.colorVar})`"
            :stroke-dasharray="serie.dash"
          />
          <circle
            v-for="(dot, index) in serie.dots"
            :key="`${serie.name}-dot-${index}`"
            :cx="dot.x"
            :cy="dot.y"
            r="2.2"
            :stroke="`var(${serie.colorVar})`"
            class="dot-prediction"
          />
        </g>

        <template v-if="geometry.guide">
          <path
            v-for="(path, index) in geometry.guide.paths"
            :key="`guide-${index}`"
            :d="path"
            class="line-truth"
          />
          <circle
            v-for="(dot, index) in geometry.guide.dots"
            :key="`guide-dot-${index}`"
            :cx="dot.x"
            :cy="dot.y"
            r="2.4"
            class="dot-truth"
          />
        </template>
      </g>

      <g v-if="active" aria-hidden="true">
        <line
          :x1="active.px"
          :x2="active.px"
          :y1="layout.pad.top"
          :y2="layout.height - layout.pad.bottom"
          class="cursor-line"
        />
        <template v-for="bracket in brackets" :key="`bracket-${bracket.name}`">
          <line
            :x1="bracket.x"
            :x2="bracket.x"
            :y1="bracket.y1"
            :y2="bracket.y2"
            :stroke="bracket.color"
            class="bracket"
          />
          <line
            :x1="bracket.x - 3.5"
            :x2="bracket.x + 3.5"
            :y1="bracket.y1"
            :y2="bracket.y1"
            :stroke="bracket.color"
            class="bracket"
          />
          <line
            :x1="bracket.x - 3.5"
            :x2="bracket.x + 3.5"
            :y1="bracket.y2"
            :y2="bracket.y2"
            :stroke="bracket.color"
            class="bracket"
          />
        </template>

        <circle v-if="actualPoint" :cx="active.px" :cy="actualPoint.y" r="4" class="dot-actual" />
        <circle
          v-for="entry in drawnEntries"
          :key="`select-${entry.name}`"
          :cx="active.px"
          :cy="entry.y"
          r="3.4"
          :stroke="`var(${entry.colorVar})`"
          class="dot-prediction"
        />

        <template v-if="showInlineLabels">
          <text
            v-for="entry in drawnEntries"
            :key="`label-${entry.name}`"
            :x="active.px + 7"
            :y="entry.y - 6"
            class="inline-label"
          >
            {{ entry.value === null ? '—' : entry.value.toFixed(2) }}
          </text>
        </template>
      </g>

      <text
        :x="layout.pad.left"
        :y="layout.height - 6"
        class="axis-label axis-caption"
      >
        {{ axisCaption }}
      </text>
    </svg>

    <ul v-if="geometry" class="legend">
      <li v-if="geometry.history">
        <span class="swatch swatch-history" aria-hidden="true" />
        {{ geometry.historyName }}
      </li>
      <li v-for="item in geometry.summaries" :key="item.name">
        <span
          class="swatch"
          :style="{
            borderTopColor: `var(${item.colorVar})`,
            borderTopStyle: item.dash === 'none' ? 'solid' : 'dashed',
          }"
          aria-hidden="true"
        />
        <span class="legend-rank num">#{{ item.rank }}</span>
        {{ item.name }}
      </li>
      <li v-if="geometry.hasGuide">
        <span class="swatch swatch-truth" aria-hidden="true" />
        {{ geometry.guideName }}
      </li>
    </ul>

    <p v-if="geometry && unevenSeries" class="foot-note">
      各曲线按自身记录点定位；长度不同说明记录的步数或预算不同，不能逐点对齐比较。
    </p>

    <section v-if="geometry" class="summary">
      <div class="summary-head">
        <p class="summary-title">
          方法与主指标
          <span class="muted">（按未舍入值排名，相对容差 1e-9 内视为并列）</span>
        </p>
        <button type="button" class="link-button" @click="fullPrecision = !fullPrecision">
          {{ fullPrecision ? '收起完整精度' : '完整精度' }}
        </button>
      </div>

      <table v-if="!layout.compact" class="summary-table">
        <caption class="sr-only">
          各方法的主指标、单位与相对参照差
        </caption>
        <thead>
          <tr>
            <th scope="col">排名</th>
            <th scope="col">方法</th>
            <th scope="col">{{ geometry.metricLabel }}</th>
            <th scope="col">单位</th>
            <th scope="col">相对参照差</th>
            <th scope="col">记录点</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="item in geometry.summaries" :key="item.name">
            <td class="num">
              {{ item.rank }}
              <span v-if="item.tied" class="tie">并列</span>
            </td>
            <th scope="row">
              <span class="dot" :style="{ background: `var(${item.colorVar})` }" aria-hidden="true" />
              {{ item.name }}
            </th>
            <td class="num">{{ fullPrecision ? item.metricFull : item.metricText }}</td>
            <td>{{ unit || '—' }}</td>
            <td class="num">
              {{ fullPrecision ? item.diffFullText : item.diffText }}
              <span v-if="item.relativeText" class="muted">{{ item.relativeText }}</span>
            </td>
            <td class="num">{{ item.count }}</td>
          </tr>
        </tbody>
      </table>

      <template v-else>
        <div class="summary-columns" aria-hidden="true">
          <span />
          <span>方法</span>
          <span class="right">主指标 · 单位</span>
          <span class="right">相对参照差</span>
        </div>
        <ul class="summary-list">
          <li v-for="item in geometry.summaries" :key="item.name">
            <button
              type="button"
              class="summary-row"
              :aria-expanded="expanded.includes(item.name)"
              @click="toggleRow(item.name)"
            >
              <span class="summary-rank num">#{{ item.rank }}</span>
              <span class="summary-name">
                {{ item.name }}
                <span v-if="item.tied" class="tie">并列</span>
              </span>
              <span class="summary-metric num">
                <span class="sr-only">主指标</span>
                {{ fullPrecision ? item.metricFull : item.metricText }}
                <span class="muted"><span class="sr-only">单位</span>{{ unit }}</span>
              </span>
              <span class="summary-diff num">
                <span class="sr-only">相对参照差</span>
                {{ fullPrecision ? item.diffFullText : item.diffText }}
                <span v-if="item.relativeText" class="muted">{{ item.relativeText }}</span>
              </span>
            </button>
            <dl v-if="expanded.includes(item.name)" class="summary-detail">
              <div>
                <dt>主指标 · {{ geometry.metricLabel }}</dt>
                <dd class="num">{{ fullPrecision ? item.metricFull : item.metricText }}</dd>
              </div>
              <div>
                <dt>相对参照差</dt>
                <dd class="num">
                  {{ fullPrecision ? item.diffFullText : item.diffText }}
                  {{ item.relativeText }}
                </dd>
              </div>
              <div>
                <dt>最小记录值</dt>
                <dd class="num">{{ item.best === null ? '—' : item.best.toFixed(4) }}</dd>
              </div>
              <div>
                <dt>末值</dt>
                <dd class="num">{{ item.last === null ? '—' : item.last.toFixed(4) }}</dd>
              </div>
              <div>
                <dt>记录点</dt>
                <dd class="num">{{ item.count }}</dd>
              </div>
            </dl>
          </li>
        </ul>
      </template>
    </section>

    <section v-if="readout" class="readout">
      <div class="readout-head">
        <p class="readout-title">
          选中位置读数 · <span class="num">{{ readout.label }}</span>
        </p>
        <p v-if="readout.truth !== null" class="muted">
          真值 <span class="num">{{ readout.truth.toFixed(2) }}</span>
          {{ unit }}
        </p>
        <p v-else-if="geometry && !showInlineLabels" class="muted">标签会重叠，数值见表</p>
      </div>
      <table class="readout-table">
        <caption class="sr-only">
          {{ readout.label }}各方法预测与误差
        </caption>
        <thead>
          <tr>
            <th scope="col">方法</th>
            <th scope="col">预测</th>
            <th scope="col">误差（实际 − 预测）</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in readout.rows" :key="row.name">
            <th scope="row">
              <span class="dot" :style="{ background: `var(${row.colorVar})` }" aria-hidden="true" />
              {{ row.name }}
            </th>
            <td class="num">{{ row.value === null ? '—' : row.value.toFixed(2) }}</td>
            <td class="num">
              {{ row.error === null ? '—' : signed(row.error) }}
              <span v-if="row.rate !== null" class="muted">{{ signedPercent(row.rate) }}</span>
            </td>
          </tr>
        </tbody>
      </table>
    </section>
  </div>
</template>

<style scoped>
.compare-chart {
  min-width: 0;
}

.chart-head {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 2px 12px;
}

.chart-title {
  font-size: 12px;
  font-weight: 600;
  color: var(--color-ink);
}

.chart-hint {
  font-size: 11px;
  color: var(--color-ink-subtle);
}

.chart-empty {
  margin-top: 12px;
  font-size: 13px;
  color: var(--color-ink-subtle);
}

.chart-svg {
  display: block;
  width: 100%;
  height: auto;
  margin-top: 4px;
  touch-action: manipulation;
}

.grid-line {
  stroke: var(--color-line);
  stroke-width: 1;
}

.axis-line {
  stroke: var(--color-line-strong);
  stroke-width: 1;
}

.axis-text,
.axis-label {
  fill: var(--color-ink-subtle);
  font-family: var(--font-mono);
  font-size: 12px;
}

.axis-label {
  font-size: 11px;
}

.axis-caption {
  font-family: var(--font-sans);
}

.cutoff-line {
  stroke: var(--color-line-strong);
  stroke-width: 1;
  stroke-dasharray: 3 3;
}

.line-truth {
  fill: none;
  stroke: var(--color-ink);
  stroke-width: 2.2;
  stroke-linejoin: round;
  stroke-linecap: round;
}

.line-history {
  fill: none;
  stroke: var(--color-ink);
  stroke-width: 1.8;
  stroke-linejoin: round;
  stroke-linecap: round;
  opacity: 0.55;
}

.line-prediction {
  fill: none;
  stroke-width: 1.4;
  stroke-linejoin: round;
  stroke-linecap: round;
}

.dot-truth {
  fill: var(--color-ink);
}

.dot-history {
  fill: var(--color-ink);
  opacity: 0.55;
}

.cursor-line {
  stroke: var(--color-brand);
  stroke-width: 1.2;
  stroke-dasharray: 3 3;
}

.bracket {
  stroke-width: 1;
}

.dot-actual {
  fill: var(--color-ink);
  stroke: var(--color-paper);
  stroke-width: 1.5;
}

.dot-prediction {
  fill: var(--color-paper);
  stroke-width: 1.5;
}

.inline-label {
  fill: var(--color-ink-muted);
  font-family: var(--font-mono);
  font-size: 11px;
  paint-order: stroke;
  stroke: var(--color-paper);
  stroke-width: 3px;
}

.legend {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 14px;
  margin: 8px 0 0;
  padding: 0;
  list-style: none;
  font-size: 11px;
  color: var(--color-ink-muted);
}

.legend li {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  min-width: 0;
}

.legend-rank {
  color: var(--color-ink-subtle);
}

.swatch {
  width: 16px;
  height: 0;
  border-top-width: 2px;
  border-top-style: solid;
  border-top-color: var(--color-ink);
}

.swatch-history,
.swatch-truth {
  border-top-color: var(--color-ink);
}

.swatch-history {
  opacity: 0.55;
}

.swatch-truth {
  border-top-width: 2.4px;
}

.muted {
  color: var(--color-ink-subtle);
}

.foot-note {
  margin-top: 6px;
  font-size: 11px;
  line-height: 1.6;
  color: var(--color-ink-subtle);
}

.summary {
  margin-top: 12px;
  border-top: 1px solid var(--color-line);
  padding-top: 10px;
}

.summary-head {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 4px 12px;
}

.summary-title {
  font-size: 12px;
  font-weight: 600;
  color: var(--color-ink);
}

.summary-title .muted {
  font-weight: 400;
}

.link-button {
  min-height: 32px;
  padding: 0 8px;
  border: 1px solid var(--color-line-strong);
  border-radius: 3px;
  background: var(--color-paper);
  font-size: 11px;
  color: var(--color-ink-muted);
  transition: background-color 150ms ease;
}

.link-button:hover {
  background: var(--color-paper-3);
}

.summary-table {
  width: 100%;
  margin-top: 8px;
  border-collapse: collapse;
  font-size: 12px;
}

.summary-table th,
.summary-table td {
  padding: 6px 8px;
  border-bottom: 1px solid var(--color-line);
  text-align: left;
  white-space: nowrap;
}

.summary-table thead th {
  font-weight: 500;
  color: var(--color-ink-subtle);
}

.summary-table tbody th {
  font-weight: 500;
  color: var(--color-ink);
}

.summary-table tbody td {
  color: var(--color-ink-muted);
}

.dot {
  display: inline-block;
  width: 7px;
  height: 7px;
  margin-right: 6px;
  border-radius: 999px;
  vertical-align: baseline;
}

.tie {
  margin-left: 4px;
  font-size: 10px;
  color: var(--color-ink-subtle);
}

.summary-list {
  margin: 8px 0 0;
  padding: 0;
  list-style: none;
}

.summary-columns {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto auto;
  gap: 4px 8px;
  margin-top: 8px;
  padding-bottom: 4px;
  border-bottom: 1px solid var(--color-line);
  font-size: 10px;
  letter-spacing: 0.04em;
  color: var(--color-ink-subtle);
}

.summary-columns .right {
  text-align: right;
}

.summary-list > li + li {
  border-top: 1px solid var(--color-line);
}

.summary-row {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto auto;
  align-items: baseline;
  gap: 4px 8px;
  width: 100%;
  min-height: 44px;
  padding: 8px 0;
  border: 0;
  background: none;
  text-align: left;
  font-size: 12px;
  color: var(--color-ink);
}

.summary-rank {
  color: var(--color-ink-subtle);
}

.summary-name {
  min-width: 0;
  overflow-wrap: anywhere;
}

.summary-metric,
.summary-diff {
  text-align: right;
  font-size: 12px;
  color: var(--color-ink-muted);
}

.summary-detail {
  display: grid;
  gap: 2px;
  margin: 0 0 10px;
  padding: 8px 10px;
  border: 1px solid var(--color-line);
  background: var(--color-paper-2);
  font-size: 11px;
}

.summary-detail > div {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 2px 10px;
}

.summary-detail dt {
  color: var(--color-ink-subtle);
}

.summary-detail dd {
  margin: 0;
  color: var(--color-ink-muted);
}

.readout {
  margin-top: 12px;
  border-top: 1px solid var(--color-line);
  padding-top: 10px;
}

.readout-head {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 2px 12px;
  font-size: 12px;
}

.readout-title {
  font-weight: 600;
  color: var(--color-ink);
}

.readout-table {
  width: 100%;
  margin-top: 6px;
  border-collapse: collapse;
  table-layout: fixed;
  font-size: 12px;
}

.readout-table th,
.readout-table td {
  padding: 5px 6px;
  border-bottom: 1px solid var(--color-line);
  text-align: left;
  overflow-wrap: anywhere;
}

.readout-table thead th {
  font-weight: 500;
  color: var(--color-ink-subtle);
}

.readout-table tbody th {
  font-weight: 400;
  color: var(--color-ink);
}

.readout-table tbody td {
  color: var(--color-ink-muted);
}

.readout-table th:first-child {
  width: 46%;
}

.readout-table th:last-child,
.readout-table td:last-child {
  text-align: right;
}

@media (prefers-reduced-motion: reduce) {
  .link-button {
    transition: none;
  }
}
</style>
