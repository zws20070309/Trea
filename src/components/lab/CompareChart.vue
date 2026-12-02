<script setup lang="ts">
import { computed } from 'vue'
import type { CompareChartData } from '@/core/compare/types'

const props = defineProps<{ data: CompareChartData }>()

const WIDTH = 720
const HEIGHT = 260
const PAD = { left: 52, right: 16, top: 18, bottom: 34 }
const plotW = WIDTH - PAD.left - PAD.right
const plotH = HEIGHT - PAD.top - PAD.bottom

const bounds = computed(() => {
  const values = [
    ...props.data.series.flatMap((serie) => serie.points),
    ...(props.data.guide?.points ?? []),
  ].filter((value) => Number.isFinite(value))
  if (!values.length) return { min: 0, max: 1 }
  const min = Math.min(...values)
  const max = Math.max(...values)
  const pad = (max - min) * 0.08 || Math.abs(max) * 0.08 || 1
  return { min: min - pad, max: max + pad }
})

function toPath(points: number[]): string {
  if (points.length < 2) return ''
  const span = bounds.value.max - bounds.value.min || 1
  return points
    .map((value, index) => {
      const x = PAD.left + (index / (points.length - 1)) * plotW
      const y = PAD.top + (1 - (value - bounds.value.min) / span) * plotH
      return `${x.toFixed(1)},${y.toFixed(1)}`
    })
    .join(' ')
}

const ticks = computed(() => {
  const span = bounds.value.max - bounds.value.min
  return Array.from({ length: 4 }, (_, index) => {
    const value = bounds.value.min + (span * index) / 3
    return {
      y: PAD.top + plotH - (plotH * index) / 3,
      label: Math.abs(span) >= 100 ? value.toFixed(0) : value.toFixed(1),
    }
  })
})

const ariaLabel = computed(
  () => `折线对比图，${props.data.series.map((serie) => serie.name).join('、')}`,
)
</script>

<template>
  <div class="compare-chart">
    <svg :viewBox="`0 0 ${WIDTH} ${HEIGHT}`" role="img" :aria-label="ariaLabel">
      <g class="grid">
        <g v-for="tick in ticks" :key="tick.y">
          <line :x1="PAD.left" :x2="WIDTH - PAD.right" :y1="tick.y" :y2="tick.y" />
          <text :x="PAD.left - 10" :y="tick.y + 4" text-anchor="end">{{ tick.label }}</text>
        </g>
      </g>
      <text class="axis-label" :x="PAD.left" :y="HEIGHT - 6">{{ data.xLabel }}</text>
      <text class="axis-label" :x="PAD.left" :y="12">{{ data.yLabel }}</text>
      <polyline
        v-if="data.guide"
        class="guide"
        :points="toPath(data.guide.points)"
      />
      <polyline
        v-for="serie in data.series"
        :key="serie.name"
        class="serie"
        :points="toPath(serie.points)"
        :stroke="`var(${serie.colorVar})`"
      />
    </svg>
    <ul class="legend">
      <li v-if="data.guide">
        <span class="dot dot-guide" aria-hidden="true" />
        {{ data.guide.name }}
      </li>
      <li v-for="serie in data.series" :key="serie.name">
        <span class="dot" :style="{ background: `var(${serie.colorVar})` }" aria-hidden="true" />
        {{ serie.name }}
      </li>
    </ul>
  </div>
</template>

<style scoped>
.compare-chart svg {
  display: block;
  width: 100%;
  height: auto;
}

.grid line {
  stroke: var(--color-line);
  stroke-width: 1;
}

.grid text,
.axis-label {
  fill: var(--color-ink-subtle);
  font-family: var(--font-mono);
  font-size: 10px;
}

.serie {
  fill: none;
  stroke-width: 2;
  stroke-linejoin: round;
  stroke-linecap: round;
  vector-effect: non-scaling-stroke;
}

.guide {
  fill: none;
  stroke: var(--color-ink-subtle);
  stroke-width: 1.5;
  stroke-dasharray: 4 4;
  opacity: 0.75;
}

.legend {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 16px;
  margin-top: 10px;
  padding: 0;
  list-style: none;
  font-size: 11px;
  color: var(--color-ink-muted);
}

.legend li {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.dot {
  width: 8px;
  height: 8px;
  border-radius: 999px;
}

.dot-guide {
  background: var(--color-ink-subtle);
  opacity: 0.6;
}
</style>
