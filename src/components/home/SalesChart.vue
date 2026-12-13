<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'

interface SalesLineSeries {
  id: string
  short: string
  color: string
  dash: string
  points: number[]
}

const props = defineProps<{
  /** 第 1–48 月训练段 */
  train: number[]
  /** 评测月份，默认第 49–60 月 */
  months: number[]
  /** 揭晓前必须是 null：真值不得进入坐标域、路径或读屏文本 */
  actual: number[] | null
  lines: SalesLineSeries[]
  /** 第 37–48 月的真实值副本，用于平移到第 49–60 月 */
  copy: number[] | null
  /** 平均同比增量 Δ；0 表示尚未叠加 */
  increment: number
  selectedMonth: number | null
  revealed: boolean
}>()

const emit = defineEmits<{ (event: 'select-month', month: number): void }>()

const root = ref<HTMLElement | null>(null)
const measured = ref(0)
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

const layout = computed(() => {
  const width = Math.max(280, Math.round(measured.value || 640))
  const compact = width < 560
  // 手机首屏图高 240px；桌面按列宽收在 420px 内
  const height = compact ? 240 : Math.round(Math.min(420, Math.max(320, width * 0.56)))
  const left = compact ? 30 : 40
  const right = compact ? 44 : 54
  const top = compact ? 24 : 28
  const bottom = compact ? 26 : 30
  return {
    width,
    height,
    compact,
    left,
    right,
    top,
    bottom,
    plotW: width - left - right,
    plotH: height - top - bottom,
  }
})

/** 坐标域只由训练段、三条预测与平移副本决定；揭晓前不引入真值 */
const domain = computed(() => {
  const values = [...props.train, ...props.lines.flatMap((line) => line.points)]
  if (props.copy) values.push(...props.copy.map((value) => value + props.increment))
  if (values.length === 0) return { min: 0, max: 1 }
  const rawMin = Math.min(...values)
  const rawMax = Math.max(...values)
  const pad = Math.max(4, (rawMax - rawMin) * 0.08)
  return {
    min: Math.floor((rawMin - pad) / 10) * 10,
    max: Math.ceil((rawMax + pad) / 10) * 10,
  }
})

interface EndLabel {
  id: string
  short: string
  color: string
  lineY: number
  labelY: number
}

const geom = computed(() => {
  const { width, height, compact, left, top, plotW, plotH } = layout.value
  const lastMonth = props.months[props.months.length - 1] ?? 60
  const step = plotW / Math.max(1, lastMonth - 1)
  const x = (month: number): number => left + (month - 1) * step
  const { min, max } = domain.value
  const span = max - min || 1
  const y = (value: number): number => top + (1 - (value - min) / span) * plotH
  const path = (values: number[], startMonth: number): string =>
    values
      .map(
        (value, index) =>
          `${index === 0 ? 'M' : 'L'}${x(startMonth + index).toFixed(2)} ${y(value).toFixed(2)}`,
      )
      .join(' ')

  const trainStart = 1
  const trainEnd = props.train.length
  const historyPath = path(props.train, trainStart)
  const lastTrain = props.train[trainEnd - 1] ?? 0
  const forecasts = props.lines.map((line) => ({
    id: line.id,
    short: line.short,
    color: line.color,
    dash: line.dash,
    d: path([lastTrain, ...line.points], trainEnd),
  }))
  const actualPath = props.actual ? path([lastTrain, ...props.actual], trainEnd) : ''
  const copyPoints = props.copy
    ? props.copy
        .map((value, index) => `${x(props.months[index] ?? 49 + index).toFixed(2)},${y(value).toFixed(2)}`)
        .join(' ')
    : ''
  const leaderLines = props.copy
    ? props.copy.map((value, index) => {
        const month = props.months[index] ?? 49 + index
        return {
          month,
          x: x(month),
          y1: y(value),
          y2: y(value - props.increment),
        }
      })
    : []

  const yTicks = Array.from({ length: 4 }, (_, index) => min + (span * index) / 3)
  const xTicks = compact ? [1, 24, 48, 60] : [1, 12, 24, 36, 48, 60]

  const labels: EndLabel[] = props.lines.map((line) => {
    const last = line.points[line.points.length - 1] ?? 0
    return {
      id: line.id,
      short: line.short,
      color: line.color,
      lineY: y(last),
      labelY: y(last),
    }
  })
  if (props.actual) {
    const last = props.actual[props.actual.length - 1] ?? 0
    labels.push({
      id: 'actual',
      short: '实测',
      color: 'var(--color-ink)',
      lineY: y(last),
      labelY: y(last),
    })
  }
  labels.sort((a, b) => a.labelY - b.labelY)
  const gap = compact ? 11 : 13
  let cursor = top + 6
  for (const label of labels) {
    label.labelY = Math.max(label.labelY, cursor)
    cursor = label.labelY + gap
  }
  const overflow = (labels[labels.length - 1]?.labelY ?? top) - (top + plotH - 2)
  if (overflow > 0) {
    for (const label of labels) label.labelY -= overflow
  }

  return {
    width,
    height,
    compact,
    left,
    top,
    plotW,
    plotH,
    step,
    x,
    y,
    min,
    max,
    historyPath,
    forecasts,
    actualPath,
    copyPoints,
    leaderLines,
    yTicks,
    xTicks,
    labels,
    lastMonth,
  }
})

const selectedPoint = computed(() => {
  if (!props.revealed || props.selectedMonth === null || !props.actual) return null
  const index = props.months.indexOf(props.selectedMonth)
  const value = props.actual[index]
  if (index < 0 || value === undefined) return null
  return {
    index,
    month: props.selectedMonth,
    x: geom.value.x(props.selectedMonth),
    y: geom.value.y(value),
    value,
  }
})

const selectedForecasts = computed(() => {
  const point = selectedPoint.value
  if (!point) return []
  return props.lines.map((line) => ({
    id: line.id,
    short: line.short,
    color: line.color,
    y: geom.value.y(line.points[point.index] ?? 0),
  }))
})

const month52 = computed(() => {
  if (!props.revealed || !props.actual) return null
  const index = props.months.indexOf(52)
  const value = props.actual[index]
  if (index < 0 || value === undefined) return null
  return { x: geom.value.x(52), y: geom.value.y(value) }
})

const copyDx = ref(0)
let copyArmed = false

function armCopy(): void {
  if (!props.copy || copyArmed || measured.value <= 0) return
  copyArmed = true
  copyDx.value = -12 * geom.value.step
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      copyDx.value = 0
    })
  })
}

watch([() => props.copy, () => measured.value], armCopy, { immediate: true })

const copyDy = computed(() => {
  const span = geom.value.max - geom.value.min || 1
  return -props.increment * (geom.value.plotH / span)
})

const copyStrip = computed(() => props.copy ?? [])

const ariaLabel = computed(() => {
  const methods = props.lines.map((line) => line.short).join('、')
  if (!props.revealed) {
    return `销量折线图：第 1–48 月历史销量（墨色实线），第 48 月标为今天；右侧是 ${methods} 三条预测线，第 49–60 月真值尚未揭晓。`
  }
  return `销量折线图：第 1–48 月历史销量、${methods} 三条预测与第 49–60 月实测线；实测线最后绘制，可点月份查看该月读数与带符号误差。`
})

function selectMonth(month: number): void {
  emit('select-month', month)
}
</script>

<template>
  <div ref="root" class="sales-chart">
    <svg
      class="block h-auto w-full"
      :viewBox="`0 0 ${geom.width} ${geom.height}`"
      :width="geom.width"
      :height="geom.height"
      role="group"
      :aria-label="ariaLabel"
    >
      <!-- 预测区：只遮真值，不借用真值决定范围 -->
      <rect
        :x="geom.x(48)"
        :y="geom.top"
        :width="Math.max(0, geom.x(geom.lastMonth) - geom.x(48))"
        :height="geom.plotH"
        fill="var(--color-paper-2)"
      />

      <!-- 网格与刻度 -->
      <g>
        <line
          v-for="tick in geom.yTicks"
          :key="`grid-${tick}`"
          :x1="geom.left"
          :x2="geom.left + geom.plotW"
          :y1="geom.y(tick)"
          :y2="geom.y(tick)"
          stroke="var(--color-line)"
          stroke-width="1"
        />
        <text
          v-for="tick in geom.yTicks"
          :key="`ytick-${tick}`"
          :x="geom.left - 6"
          :y="geom.y(tick) + 4"
          text-anchor="end"
          font-size="11"
          fill="var(--color-ink-subtle)"
          class="num"
        >
          {{ tick.toFixed(0) }}
        </text>
      </g>
      <g>
        <line
          :x1="geom.left"
          :x2="geom.left"
          :y1="geom.top"
          :y2="geom.top + geom.plotH"
          stroke="var(--color-line-strong)"
          stroke-width="1"
        />
        <line
          :x1="geom.left"
          :x2="geom.left + geom.plotW"
          :y1="geom.top + geom.plotH"
          :y2="geom.top + geom.plotH"
          stroke="var(--color-line-strong)"
          stroke-width="1"
        />
        <text
          v-for="tick in geom.xTicks"
          :key="`xtick-${tick}`"
          :x="geom.x(tick)"
          :y="geom.top + geom.plotH + 16"
          text-anchor="middle"
          font-size="11"
          fill="var(--color-ink-subtle)"
          class="num"
        >
          {{ tick }}
        </text>
      </g>

      <text :x="geom.left" :y="geom.top - 9" font-size="11" fill="var(--color-ink-subtle)">
        销量 / 件
      </text>
      <text
        :x="geom.left + geom.plotW"
        :y="geom.top - 9"
        text-anchor="end"
        font-size="11"
        fill="var(--color-ink-subtle)"
      >
        {{ revealed ? '未来 12 月' : '前 48 期已知 · 未来未揭晓' }}
      </text>

      <!-- 历史：墨色实线 -->
      <path
        :d="geom.historyPath"
        fill="none"
        stroke="var(--color-ink)"
        stroke-width="1.7"
        stroke-linejoin="round"
        stroke-linecap="round"
      />
      <circle
        :cx="geom.x(48)"
        :cy="geom.y(train[train.length - 1] ?? 0)"
        r="2.8"
        fill="var(--color-ink)"
      />

      <!-- 今天：第 48 月竖线 -->
      <line
        :x1="geom.x(48)"
        :x2="geom.x(48)"
        :y1="geom.top"
        :y2="geom.top + geom.plotH"
        stroke="var(--color-brand)"
        stroke-width="1.4"
      />
      <g :transform="`translate(${geom.x(48)}, ${geom.top + 2})`">
        <rect
          x="-16"
          y="0"
          width="32"
          height="16"
          rx="2"
          fill="var(--color-paper)"
          stroke="var(--color-brand)"
          stroke-width="1"
        />
        <text x="0" y="11.5" text-anchor="middle" font-size="10" fill="var(--color-brand)">
          今天
        </text>
      </g>

      <!-- 三条预测，伸入留白 -->
      <path
        v-for="line in geom.forecasts"
        :key="`forecast-${line.id}`"
        :d="line.d"
        fill="none"
        :stroke="line.color"
        stroke-width="1.8"
        :stroke-dasharray="line.dash === 'none' ? undefined : line.dash"
        stroke-linejoin="round"
        stroke-linecap="round"
      />

      <!-- 去年同月平移副本：移动的是同一组真实数据 -->
      <g
        v-if="copy"
        class="copy-group"
        :style="{ transform: `translate(${copyDx}px, ${copyDy}px)` }"
      >
        <polyline
          :points="geom.copyPoints"
          fill="none"
          stroke="var(--color-s4)"
          stroke-width="1.6"
          stroke-dasharray="5 3"
          stroke-linejoin="round"
        />
        <circle
          v-for="(value, index) in copyStrip"
          :key="`copy-${index}`"
          :cx="geom.x(months[index] ?? 49 + index)"
          :cy="geom.y(value)"
          r="1.8"
          fill="var(--color-s4)"
        />
      </g>
      <g v-if="increment > 0">
        <line
          v-for="leader in geom.leaderLines"
          :key="`leader-${leader.month}`"
          :x1="leader.x"
          :x2="leader.x"
          :y1="leader.y1"
          :y2="leader.y2"
          stroke="var(--color-s4)"
          stroke-width="1"
          stroke-dasharray="2 3"
          opacity="0.75"
        />
        <text
          :x="geom.x(geom.lastMonth) + 6"
          :y="geom.y((copy?.[copy.length - 1] ?? 0) - increment)"
          font-size="10"
          fill="var(--color-s4)"
        >
          +Δ
        </text>
      </g>

      <!-- 揭晓后：观测序列最后绘制 -->
      <g v-if="revealed && actual">
        <path
          :d="geom.actualPath"
          fill="none"
          stroke="var(--color-ink)"
          stroke-width="2.4"
          stroke-linejoin="round"
          stroke-linecap="round"
        />
        <circle
          v-for="(value, index) in actual"
          :key="`actual-${index}`"
          :cx="geom.x(months[index] ?? 49 + index)"
          :cy="geom.y(value)"
          r="2.6"
          fill="var(--color-ink)"
        />
      </g>

      <!-- 锚点月份的标注，只在揭晓后出现 -->
      <g v-if="month52">
        <line
          :x1="month52.x"
          :x2="month52.x"
          :y1="geom.top"
          :y2="geom.top + geom.plotH"
          stroke="var(--color-ink-subtle)"
          stroke-width="1"
          stroke-dasharray="3 4"
          opacity="0.6"
        />
        <circle
          :cx="month52.x"
          :cy="month52.y"
          r="4.4"
          fill="var(--color-paper)"
          stroke="var(--color-ink)"
          stroke-width="1.6"
        />
        <text :x="month52.x + 6" :y="month52.y + 4" font-size="10" fill="var(--color-ink)">
          52
        </text>
      </g>

      <!-- 当前选中月份 -->
      <g v-if="selectedPoint">
        <line
          :x1="selectedPoint.x"
          :x2="selectedPoint.x"
          :y1="geom.top"
          :y2="geom.top + geom.plotH"
          stroke="var(--color-brand)"
          stroke-width="1"
          opacity="0.55"
        />
        <circle
          v-for="marker in selectedForecasts"
          :key="`sel-${marker.id}`"
          :cx="selectedPoint.x"
          :cy="marker.y"
          r="3"
          fill="var(--color-paper)"
          :stroke="marker.color"
          stroke-width="1.6"
        />
        <circle
          :cx="selectedPoint.x"
          :cy="selectedPoint.y"
          r="4"
          fill="var(--color-ink)"
          stroke="var(--color-paper)"
          stroke-width="1.4"
        />
      </g>

      <!-- 线端直接标方法简称，按避让后的位置绘制引线 -->
      <g v-for="label in geom.labels" :key="`label-${label.id}`">
        <line
          :x1="geom.x(geom.lastMonth) + 2"
          :y1="label.lineY"
          :x2="geom.x(geom.lastMonth) + 5"
          :y2="label.labelY"
          :stroke="label.color"
          stroke-width="1"
        />
        <text
          :x="geom.x(geom.lastMonth) + 7"
          :y="label.labelY + 3.5"
          font-size="10"
          :fill="label.color"
        >
          {{ label.short }}
        </text>
      </g>

      <!-- 点月份：透明命中区，键盘可用 -->
      <g v-if="revealed && actual">
        <circle
          v-for="(value, index) in actual"
          :key="`hit-${index}`"
          :cx="geom.x(months[index] ?? 49 + index)"
          :cy="geom.y(value)"
          r="11"
          fill="transparent"
          pointer-events="all"
          role="button"
          tabindex="0"
          :aria-label="`查看第 ${months[index] ?? 49 + index} 月读数`"
          class="month-hit"
          @click="selectMonth(months[index] ?? 49 + index)"
          @keydown.enter.prevent="selectMonth(months[index] ?? 49 + index)"
          @keydown.space.prevent="selectMonth(months[index] ?? 49 + index)"
        />
      </g>
    </svg>
  </div>
</template>

<style scoped>
.sales-chart {
  width: 100%;
  overflow: hidden;
}

.copy-group {
  transition: transform 620ms cubic-bezier(0.16, 1, 0.3, 1);
}

.month-hit {
  cursor: pointer;
}

.month-hit:focus-visible {
  outline: 2px solid var(--color-brand);
  outline-offset: 1px;
}
</style>
