<script setup lang="ts">
import { computed, ref, useId } from 'vue'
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

interface Point {
  x: number
  low: number
  high: number
  gap: number
  sample: SamplePrediction
}

const summaryId = useId()
const selected = ref<number | null>(null)

const chart = computed(() => {
  const usable = props.samples.filter((sample) =>
    Object.values(sample.predictions).some((value) => Number.isFinite(value)),
  )
  if (usable.length === 0) return null

  const stride = Math.max(1, Math.ceil(usable.length / 240))
  const sampled = usable.filter((_, index) => index % stride === 0)

  const values: number[] = []
  for (const sample of sampled) {
    values.push(sample.yTrue)
    for (const value of Object.values(sample.predictions)) {
      if (Number.isFinite(value)) values.push(value)
    }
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

  const width = 760
  const height = 280
  const left = 54
  const right = 14
  const top = 16
  const bottom = 42

  const x = (index: number): number =>
    left + (index / Math.max(1, sampled.length - 1)) * (width - left - right)
  const y = (value: number): number =>
    top + (1 - (value - min) / (max - min)) * (height - top - bottom)

  const actualPath = sampled
    .map((sample, index) => `${index === 0 ? 'M' : 'L'}${x(index).toFixed(1)},${y(sample.yTrue).toFixed(1)}`)
    .join(' ')

  const modelPaths = props.models.map((model) => {
    let started = false
    let path = ''
    sampled.forEach((sample, index) => {
      const value = sample.predictions[model.id]
      if (value === undefined || !Number.isFinite(value)) {
        started = false
        return
      }
      path += `${started ? 'L' : 'M'}${x(index).toFixed(1)},${y(value).toFixed(1)}`
      started = true
    })
    return path
  })

  const points: Point[] = sampled.map((sample, index) => {
    const numbers = props.models
      .map((model) => sample.predictions[model.id])
      .filter((value): value is number => value !== undefined && Number.isFinite(value))
    if (numbers.length < 2) {
      return { x: x(index), low: sample.yTrue, high: sample.yTrue, gap: 0, sample }
    }
    const low = Math.min(...numbers)
    const high = Math.max(...numbers)
    return { x: x(index), low, high, gap: high - low, sample }
  })

  const bands = points
    .filter((point) => point.gap > 0)
    .map((point) => ({
      x: point.x,
      top: y(point.high),
      height: Math.max(0.5, y(point.low) - y(point.high)),
    }))

  const peak = points.reduce(
    (best, point) => (point.gap > best.gap ? point : best),
    points[0]!,
  )

  const ticks = Array.from({ length: 5 }, (_, index) => {
    const value = min + ((max - min) * index) / 4
    return { value, y: y(value) }
  })

  return {
    actualPath,
    modelPaths,
    bands,
    ticks,
    points,
    peak,
    width,
    height,
    left,
    right,
    top,
    bottom,
    count: sampled.length,
    total: usable.length,
    maxGap: peak.gap,
    yScale: y,
  }
})

const activePoint = computed<Point | null>(() => {
  const current = chart.value
  if (!current) return null
  if (selected.value === null) return current.peak
  return current.points.find((point) => point.sample.index === selected.value) ?? current.peak
})

const activeModels = computed(() => {
  const point = activePoint.value
  if (!point) return []
  return props.models.map((model) => {
    const raw = point.sample.predictions[model.id]
    const value = raw !== undefined && Number.isFinite(raw) ? raw : null
    return {
      ...model,
      value,
      residual: value === null ? null : point.sample.yTrue - value,
    }
  })
})

const activeFeatures = computed(() => {
  const point = activePoint.value
  const names = props.featureNames ?? []
  const rows = props.featureRows ?? []
  if (!point || names.length === 0) return []
  const row = rows[point.sample.index]
  if (!row) return []
  return names.map((name, index) => ({ name, value: row[index] }))
})

const position = computed(() => {
  const current = chart.value
  const point = activePoint.value
  if (!current || !point) return -1
  return current.points.findIndex((item) => item.sample.index === point.sample.index)
})

const canPrev = computed(() => position.value > 0)
const canNext = computed(() => {
  const current = chart.value
  return Boolean(current && position.value >= 0 && position.value < current.points.length - 1)
})

const summary = computed(() => {
  if (!chart.value) return '暂无可绘制的预测数据。'
  return `实际值与 ${props.models.length} 条模型预测线的对比，共 ${chart.value.total} 个样本（图中抽样 ${chart.value.count} 个）。模型间最大分歧为 ${chart.value.maxGap.toFixed(3)}。可用上一行/下一行按钮逐行查看。`
})

function format(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—'
  return value.toFixed(3)
}

function move(step: number): void {
  const current = chart.value
  if (!current || position.value < 0) return
  const next = Math.min(current.points.length - 1, Math.max(0, position.value + step))
  selected.value = current.points[next]!.sample.index
}

function pick(event: MouseEvent): void {
  const current = chart.value
  if (!current) return
  const svg = event.currentTarget as SVGSVGElement
  const rect = svg.getBoundingClientRect()
  if (rect.width <= 0) return
  const pointer = ((event.clientX - rect.left) / rect.width) * current.width
  const ratio = (pointer - current.left) / (current.width - current.left - current.right)
  const index = Math.round(Math.min(1, Math.max(0, ratio)) * (current.count - 1))
  const point = current.points[index]
  if (point) selected.value = point.sample.index
}
</script>

<template>
  <div>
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
        模型间分歧
      </span>
      <span class="ml-auto text-[11px] text-ink-subtle">点击图中任意位置查看该行</span>
    </div>

    <div
      v-if="chart"
      class="mt-2 overflow-x-auto pb-1"
      tabindex="0"
      role="region"
      aria-label="分歧地图折线图（窄屏可横向滚动）"
    >
      <svg
        :viewBox="`0 0 ${chart.width} ${chart.height}`"
        class="w-full min-w-[640px] cursor-crosshair sm:min-w-0"
        role="img"
        :aria-describedby="summaryId"
        @click="pick"
      >
      <g aria-hidden="true">
        <g v-for="tick in chart.ticks" :key="tick.value">
          <line
            :x1="chart.left"
            :x2="chart.width - chart.right"
            :y1="tick.y"
            :y2="tick.y"
            stroke="var(--color-line)"
            stroke-width="1"
          />
          <text
            :x="chart.left - 8"
            :y="tick.y + 4"
            text-anchor="end"
            class="num"
            font-size="10"
            fill="var(--color-ink-subtle)"
          >
            {{ tick.value.toFixed(1) }}
          </text>
        </g>

        <rect
          v-for="(band, index) in chart.bands"
          :key="index"
          :x="band.x - 1"
          :y="band.top"
          width="2"
          :height="band.height"
          fill="var(--color-line-strong)"
          opacity="0.55"
        />

        <path :d="chart.actualPath" fill="none" stroke="var(--color-ink)" stroke-width="1.4" />
        <path
          v-for="(path, index) in chart.modelPaths"
          :key="index"
          :d="path"
          fill="none"
          :stroke="SERIES[index % SERIES.length]!.color"
          stroke-width="2"
          :stroke-dasharray="SERIES[index % SERIES.length]!.dash"
          stroke-linejoin="round"
        />

        <template v-if="activePoint">
          <line
            :x1="activePoint.x"
            :x2="activePoint.x"
            :y1="chart.top"
            :y2="chart.height - chart.bottom"
            stroke="var(--color-brand)"
            stroke-width="1"
            stroke-dasharray="3 3"
            opacity="0.65"
          />
          <circle
            :cx="activePoint.x"
            :cy="chart.yScale(activePoint.sample.yTrue)"
            r="3"
            fill="var(--color-ink)"
            stroke="var(--color-paper)"
            stroke-width="1"
          />
          <circle
            v-for="(model, index) in activeModels"
            v-show="model.value !== null"
            :key="model.id"
            :cx="activePoint.x"
            :cy="chart.yScale(model.value ?? activePoint.sample.yTrue)"
            r="3"
            :fill="SERIES[index % SERIES.length]!.color"
            stroke="var(--color-paper)"
            stroke-width="1"
          />
        </template>

        <line
          :x1="chart.left"
          :x2="chart.width - chart.right"
          :y1="chart.height - chart.bottom"
          :y2="chart.height - chart.bottom"
          stroke="var(--color-line-strong)"
        />
        <text
          :x="(chart.left + chart.width - chart.right) / 2"
          :y="chart.height - 12"
          text-anchor="middle"
          font-size="11"
          fill="var(--color-ink-subtle)"
        >
          样本序号（按 {{ chart.total }} 个样本等距抽样）
        </text>
      </g>
      </svg>
    </div>

    <p v-if="chart" class="mt-1 text-[11px] text-ink-subtle sm:hidden">
      左右滑动查看完整图表
    </p>

    <p v-if="!chart" class="mt-3 text-sm text-ink-subtle">暂无可绘制的预测数据。</p>

    <div
      v-if="activePoint"
      class="mt-4 rounded border border-line bg-paper-2 p-4"
      aria-live="polite"
    >
      <div class="flex flex-wrap items-center justify-between gap-2">
        <p class="text-sm font-medium">
          第 <span class="num">{{ activePoint.sample.index + 1 }}</span> 行
          <span class="ml-1 text-xs font-normal text-ink-subtle">（清洗后序号）</span>
          <span class="num ml-2 text-xs font-normal text-ink-subtle">
            模型间分歧 {{ format(activePoint.gap) }}
          </span>
        </p>
        <div class="flex gap-2">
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
        </div>
      </div>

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
                <td class="num py-1.5 pr-2 text-right">{{ format(activePoint.sample.yTrue) }}</td>
                <td class="num py-1.5 text-right text-ink-subtle">—</td>
              </tr>
              <tr v-for="model in activeModels" :key="model.id" class="border-b border-line last:border-0">
                <th scope="row" class="py-1.5 pr-2 text-left font-normal">{{ model.label }}</th>
                <td class="num py-1.5 pr-2 text-right">{{ format(model.value) }}</td>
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
