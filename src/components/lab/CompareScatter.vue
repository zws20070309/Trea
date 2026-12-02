<script setup lang="ts">
import { computed } from 'vue'
import type { CompareScatterData } from '@/core/compare/types'

const props = defineProps<{ data: CompareScatterData }>()

const SIZE = 220
const PAD = 10
const spread = SIZE - PAD * 2
const CLUSTER_COLORS = ['--color-s1', '--color-s2', '--color-s3', '--color-s4', '--color-s5']

const panels = computed(() =>
  props.data.panels.map((panel) => ({
    ...panel,
    dots: props.data.points.map((point, index) => ({
      x: PAD + point.x * spread,
      y: PAD + (1 - point.y) * spread,
      color:
        (panel.labels[index] ?? -1) < 0
          ? 'var(--color-ink-subtle)'
          : `var(${CLUSTER_COLORS[(panel.labels[index] ?? 0) % CLUSTER_COLORS.length]})`,
      noise: (panel.labels[index] ?? -1) < 0,
    })),
    clusters: new Set(panel.labels.filter((label) => label >= 0)).size,
  })),
)
</script>

<template>
  <div class="scatter-grid">
    <figure v-for="panel in panels" :key="panel.name" class="scatter-panel">
      <svg :viewBox="`0 0 ${SIZE} ${SIZE}`" role="img" :aria-label="`${panel.name} 聚类结果`">
        <rect :x="PAD" :y="PAD" :width="spread" :height="spread" class="scatter-bg" />
        <circle
          v-for="(dot, index) in panel.dots"
          :key="index"
          :cx="dot.x"
          :cy="dot.y"
          :r="dot.noise ? 2.4 : 3"
          :fill="dot.color"
          :opacity="dot.noise ? 0.55 : 0.9"
        />
      </svg>
      <figcaption>
        <span class="panel-name">{{ panel.name }}</span>
        <span class="panel-meta num">{{ panel.clusters }} 簇</span>
      </figcaption>
    </figure>
  </div>
</template>

<style scoped>
.scatter-grid {
  display: grid;
  gap: 12px;
  grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
}

.scatter-panel {
  margin: 0;
  border: 1px solid var(--color-line);
  background: var(--color-paper-2);
  padding: 8px;
}

svg {
  display: block;
  width: 100%;
  height: auto;
}

.scatter-bg {
  fill: var(--color-paper);
  stroke: var(--color-line);
  stroke-width: 1;
}

figcaption {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
  margin-top: 6px;
  font-size: 11px;
  color: var(--color-ink-muted);
}

.panel-name {
  font-weight: 500;
}

.panel-meta {
  color: var(--color-ink-subtle);
}
</style>
