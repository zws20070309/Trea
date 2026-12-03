<script setup lang="ts">
import { computed } from 'vue'
import type { BenchmarkDataset, ClusterPayload, McdmPayload, SeriesPayload, TspPayload } from '@/data/benchmarks'

const props = defineProps<{ dataset: BenchmarkDataset }>()

const tsp = computed(() =>
  props.dataset.payload.kind === 'tsp' ? (props.dataset.payload as TspPayload) : null,
)
const mcdm = computed(() =>
  props.dataset.payload.kind === 'mcdm' ? (props.dataset.payload as McdmPayload) : null,
)
const cluster = computed(() =>
  props.dataset.payload.kind === 'cluster' ? (props.dataset.payload as ClusterPayload) : null,
)
const series = computed(() =>
  props.dataset.payload.kind === 'series' ? (props.dataset.payload as SeriesPayload) : null,
)

const CLUSTER_COLORS = ['--color-s1', '--color-s2', '--color-s3']

const FRAME = { x: 10, y: 10, w: 220, h: 152 }
const DOT_PAD = 7

/** 把 0–1 的归一化坐标映射到画框内部，保证圆点不会越出边框或被 SVG 画布裁掉。 */
function project(x: number, y: number): { cx: number; cy: number } {
  return {
    cx: FRAME.x + DOT_PAD + x * (FRAME.w - DOT_PAD * 2),
    cy: FRAME.y + DOT_PAD + (1 - y) * (FRAME.h - DOT_PAD * 2),
  }
}

const tspDots = computed(() => (tsp.value?.cities ?? []).map((city) => project(city.x, city.y)))

const clusterDots = computed(() =>
  (cluster.value?.points ?? []).map((point, index) => {
    const label = cluster.value?.truth[index] ?? -1
    const { cx, cy } = project(point.x, point.y)
    return {
      cx,
      cy,
      color: label < 0 ? 'var(--color-ink-subtle)' : `var(${CLUSTER_COLORS[label % CLUSTER_COLORS.length]})`,
      noise: label < 0,
    }
  }),
)

const sparkline = computed(() => {
  const values = series.value?.values ?? []
  if (values.length < 2) return ''
  const min = Math.min(...values)
  const max = Math.max(...values)
  const span = max - min || 1
  return values
    .map((value, index) => {
      const x = 10 + (index / (values.length - 1)) * 220
      const y = 68 - ((value - min) / span) * 56
      return `${x.toFixed(1)},${y.toFixed(1)}`
    })
    .join(' ')
})
</script>

<template>
  <div class="benchmark-preview">
    <svg v-if="tspDots.length" viewBox="0 0 240 172" role="img" aria-label="配送点分布">
      <rect x="10" y="10" width="220" height="152" class="frame" />
      <circle v-for="(dot, index) in tspDots" :key="index" :cx="dot.cx" :cy="dot.cy" r="4" class="city" />
    </svg>

    <svg v-else-if="clusterDots.length" viewBox="0 0 240 172" role="img" aria-label="点云分布">
      <rect x="10" y="10" width="220" height="152" class="frame" />
      <circle
        v-for="(dot, index) in clusterDots"
        :key="index"
        :cx="dot.cx"
        :cy="dot.cy"
        :r="dot.noise ? 2.2 : 2.8"
        :fill="dot.color"
        :opacity="dot.noise ? 0.5 : 0.85"
      />
    </svg>

    <svg v-else-if="sparkline" viewBox="0 0 240 84" role="img" aria-label="月度销量走势">
      <polyline :points="sparkline" class="spark" />
    </svg>

    <div v-else-if="mcdm" class="mcdm-preview">
      <div class="mcdm-row mcdm-head">
        <span class="mcdm-cell">方案</span>
        <span v-for="(criterion, index) in mcdm.criteria" :key="criterion" class="mcdm-cell">
          {{ criterion.split('（')[0] }}
          <i class="direction" :title="mcdm.directions[index]! > 0 ? '越大越好' : '越小越好'">
            {{ mcdm.directions[index]! > 0 ? '↑' : '↓' }}
          </i>
        </span>
      </div>
      <div v-for="(alternative, rowIndex) in mcdm.alternatives" :key="alternative" class="mcdm-row">
        <span class="mcdm-cell mcdm-alt">{{ alternative.split(' ')[0] }}</span>
        <span v-for="(value, columnIndex) in mcdm.matrix[rowIndex]" :key="columnIndex" class="mcdm-cell num">
          {{ value }}
        </span>
      </div>
    </div>
  </div>
</template>

<style scoped>
.benchmark-preview {
  min-width: 0;
}

svg {
  display: block;
  width: 100%;
  max-width: 260px;
  height: auto;
}

.frame {
  fill: var(--color-paper);
  stroke: var(--color-line);
}

.city {
  fill: var(--color-s1);
}

.spark {
  fill: none;
  stroke: var(--color-s1);
  stroke-width: 2;
  stroke-linejoin: round;
  stroke-linecap: round;
}

.mcdm-preview {
  overflow-x: auto;
  border: 1px solid var(--color-line);
  background: var(--color-paper-2);
}

.mcdm-row {
  display: grid;
  grid-template-columns: 44px repeat(5, minmax(46px, 1fr));
  border-top: 1px solid var(--color-line);
}

.mcdm-row:first-child {
  border-top: 0;
}

.mcdm-head {
  background: var(--color-paper-3);
  font-size: 10px;
  color: var(--color-ink-subtle);
}

.mcdm-cell {
  padding: 5px 5px;
  font-size: 10px;
  white-space: nowrap;
}

.mcdm-alt {
  color: var(--color-ink-muted);
}

.direction {
  margin-left: 1px;
  font-style: normal;
  color: var(--color-accent);
}
</style>
