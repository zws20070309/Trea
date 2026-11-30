<script setup lang="ts">
import { computed, useId } from 'vue'
import type { SamplePrediction } from '@/core/validation/run'

const props = defineProps<{
  samples: SamplePrediction[]
  models: { id: string; label: string }[]
}>()

const SERIES = [
  { color: 'var(--color-s1)', dash: 'none' },
  { color: 'var(--color-s2)', dash: '7 4' },
  { color: 'var(--color-s3)', dash: '2 3' },
  { color: 'var(--color-s4)', dash: '8 3 2 3' },
  { color: 'var(--color-s5)', dash: '4 3' },
  { color: 'var(--color-s6)', dash: '1 3' },
]

const summaryId = useId()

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

  let maxGap = 0
  const bands = sampled
    .map((sample, index) => {
      const numbers = props.models
        .map((model) => sample.predictions[model.id])
        .filter((value): value is number => value !== undefined && Number.isFinite(value))
      if (numbers.length < 2) return null
      const low = Math.min(...numbers)
      const high = Math.max(...numbers)
      maxGap = Math.max(maxGap, high - low)
      return { x: x(index), top: y(high), height: Math.max(0.5, y(low) - y(high)) }
    })
    .filter((item): item is { x: number; top: number; height: number } => item !== null)

  const ticks = Array.from({ length: 5 }, (_, index) => {
    const value = min + ((max - min) * index) / 4
    return { value, y: y(value) }
  })

  return {
    actualPath,
    modelPaths,
    bands,
    ticks,
    width,
    height,
    left,
    right,
    top,
    bottom,
    count: sampled.length,
    total: usable.length,
    maxGap,
  }
})

const summary = computed(() => {
  if (!chart.value) return '暂无可绘制的预测数据。'
  return `实际值与 ${props.models.length} 条模型预测线的对比，共 ${chart.value.total} 个样本（图中抽样 ${chart.value.count} 个）。模型间最大分歧为 ${chart.value.maxGap.toFixed(3)}。`
})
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
    </div>

    <svg
      v-if="chart"
      :viewBox="`0 0 ${chart.width} ${chart.height}`"
      class="mt-2 w-full"
      role="img"
      :aria-describedby="summaryId"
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

    <p v-else class="mt-3 text-sm text-ink-subtle">暂无可绘制的预测数据。</p>

    <p :id="summaryId" class="sr-only">{{ summary }}</p>
  </div>
</template>
