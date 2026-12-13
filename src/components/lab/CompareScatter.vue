<script setup lang="ts">
import { computed, ref } from 'vue'
import {
  groupOverlappingPoints,
  matchClusterIdentities,
  referenceIdentities,
} from '@/core/compare/clustering'
import type { CompareScatterData } from '@/core/compare/types'

const props = defineProps<{ data: CompareScatterData }>()

const VIEW = { width: 300, height: 250 }
const PAD = { top: 12, right: 12, bottom: 38, left: 46 }
const plotW = VIEW.width - PAD.left - PAD.right
const plotH = VIEW.height - PAD.top - PAD.bottom

/** 本图固定画 UCI Iris 的花瓣两维：原始单位是厘米，绘图前分别除以 7 与 2.6 */
const AXIS_X = { title: '花瓣长（cm）', divisor: 7, ticks: [0, 1, 2, 3, 4, 5, 6, 7] }
const AXIS_Y = { title: '花瓣宽（cm）', divisor: 2.6, ticks: [0, 0.5, 1, 1.5, 2, 2.6] }
const xTicks = AXIS_X.ticks.map((value) => ({
  value,
  label: String(value),
  x: PAD.left + (value / AXIS_X.divisor) * plotW,
}))
const yTicks = AXIS_Y.ticks.map((value) => ({
  value,
  label: value.toFixed(value % 1 === 0 ? 0 : 1),
  y: PAD.top + (1 - value / AXIS_Y.divisor) * plotH,
}))

const CLUSTER_COLORS = ['--color-s1', '--color-s2', '--color-s3', '--color-s4', '--color-s5']
/** 身份编号同时决定颜色与标记形状：对齐到同一身份的簇在三个面板里长得一样 */
const SHAPES = [
  { shape: 'circle', path: '' },
  { shape: 'square', path: 'M-2.9,-2.9H2.9V2.9H-2.9Z' },
  { shape: 'triangle', path: 'M0,-3.5L3.4,2.4H-3.4Z' },
  { shape: 'diamond', path: 'M0,-3.7L3.7,0L0,3.7L-3.7,0Z' },
]
const CROSS_PATH = 'M-2.8,-2.8L2.8,2.8M2.8,-2.8L-2.8,2.8'
/** 抖动只改显示位置：半径很小，且不参与任何坐标或指标计算 */
const JITTER_RADIUS = 1.5
const GOLDEN_ANGLE = 2.399963229728653

function identityName(identity: number): string {
  return identity < 0 ? '噪声' : `簇 ${String.fromCharCode(65 + (identity % 26))}`
}

const selectedKey = ref<string | null>(null)
const jitter = ref(false)

function toggle(key: string): void {
  selectedKey.value = selectedKey.value === key ? null : key
}

const model = computed(() => {
  const points = props.data.points
  const groups = groupOverlappingPoints(points)
  // 参考算法取面板里的第一个：它的簇编号作为对齐基准
  const reference = props.data.panels[0] ?? null
  const referenceCount = reference ? referenceIdentities(reference.labels).size : 0
  const selection = selectedKey.value
  const used = new Set<number>()

  const panels = props.data.panels.map((panel, panelIndex) => {
    const match = reference
      ? matchClusterIdentities(reference.labels, panel.labels)
      : {
          identityByLabel: new Map<number, number>(),
          identities: panel.labels.map(() => -1),
          matched: 0,
          unaligned: 0,
        }

    const glyphs = groups.map((group, groupIndex) => {
      const identityCounts = new Map<number, number>()
      for (const index of group.members) {
        const identity = match.identities[index] ?? -1
        identityCounts.set(identity, (identityCounts.get(identity) ?? 0) + 1)
        if (identity >= 0) used.add(identity)
      }
      const ranked = [...identityCounts.entries()].sort((a, b) => {
        if (b[1] !== a[1]) return b[1] - a[1]
        // 计数并列时真实簇优先于噪声，再按身份编号
        if ((a[0] < 0) !== (b[0] < 0)) return a[0] < 0 ? 1 : -1
        return a[0] - b[0]
      })
      const identity = ranked[0]?.[0] ?? -1
      const style =
        identity < 0
          ? { color: 'var(--color-ink-subtle)', shape: 'cross', path: CROSS_PATH }
          : {
              color: `var(${CLUSTER_COLORS[identity % CLUSTER_COLORS.length]})`,
              shape: SHAPES[identity % SHAPES.length]!.shape,
              path: SHAPES[identity % SHAPES.length]!.path,
            }

      const x = PAD.left + group.x * plotW
      const y = PAD.top + (1 - group.y) * plotH
      const angle = groupIndex * GOLDEN_ANGLE
      const ids = group.members.map((index) => `#${index + 1}`)
      const labels = [...identityCounts.entries()]
        .sort((a, b) => b[1] - a[1])
        .map(([value, count]) =>
          identityCounts.size > 1 ? `${identityName(value)} ${count} 个` : identityName(value),
        )
      const cmX = (group.x * AXIS_X.divisor).toFixed(1)
      const cmY = (group.y * AXIS_Y.divisor).toFixed(1)

      return {
        key: `${panelIndex}:${group.key}`,
        raw: { x: group.x, y: group.y },
        x,
        y,
        // 抖动只作用于 transform，不改 data-x / data-y，也不进任何指标
        dx: jitter.value ? Math.cos(angle) * JITTER_RADIUS : 0,
        dy: jitter.value ? Math.sin(angle) * JITTER_RADIUS : 0,
        count: group.members.length,
        identity,
        color: style.color,
        shape: style.shape,
        path: style.path,
        labelX: Math.min(x + 6, PAD.left + plotW - 12),
        labelY: Math.max(y - 5, PAD.top + 9),
        title: `样本 ${ids.join('、')}（${labels.join(' · ')}）· 花瓣长 ${cmX} cm × 花瓣宽 ${cmY} cm`,
        detail: `花瓣长 ${cmX} cm × 花瓣宽 ${cmY} cm · 样本 ${ids.join('、')} · ${labels.join(' · ')}`,
        selected: selection === `${panelIndex}:${group.key}`,
      }
    })

    const clusterCount = new Set(panel.labels.filter((label) => label >= 0)).size
    const noiseCount = panel.labels.filter((label) => label < 0).length
    return {
      name: panel.name,
      isReference: panelIndex === 0,
      clusterCount,
      noiseCount,
      glyphs,
      selectedGlyph: glyphs.find((glyph) => glyph.selected) ?? null,
      aria: `${panel.name} 聚类结果：${clusterCount} 个簇、${noiseCount} 个噪声点；${points.length} 个样本落在 ${groups.length} 个不同坐标上。`,
    }
  })

  const legend = [...used].sort((a, b) => a - b).map((identity) => ({
    identity,
    label: identityName(identity),
    color: `var(${CLUSTER_COLORS[identity % CLUSTER_COLORS.length]})`,
    shape: SHAPES[identity % SHAPES.length]!.shape,
    // 参考算法里没有对应簇：分到参考算法之外的新身份
    isNew: identity >= referenceCount,
  }))

  return {
    panels,
    legend,
    referenceName: reference?.name ?? '参考算法',
    pointCount: points.length,
    coordinateCount: groups.length,
  }
})

const panels = computed(() => model.value.panels)
const legend = computed(() => model.value.legend)
</script>

<template>
  <div class="scatter">
    <div class="scatter-grid">
      <figure v-for="panel in panels" :key="panel.name" class="scatter-panel">
        <svg
          :viewBox="`0 0 ${VIEW.width} ${VIEW.height}`"
          role="img"
          :aria-label="panel.aria"
          class="scatter-svg"
        >
          <rect
            :x="PAD.left"
            :y="PAD.top"
            :width="plotW"
            :height="plotH"
            class="scatter-bg"
          />

          <g class="scatter-axis" aria-hidden="true">
            <template v-for="tick in xTicks" :key="`x-${tick.value}`">
              <line
                :x1="tick.x"
                :x2="tick.x"
                :y1="PAD.top + plotH"
                :y2="PAD.top + plotH + 3"
                class="tick-mark"
              />
              <text :x="tick.x" :y="PAD.top + plotH + 13" text-anchor="middle" class="tick-label">
                {{ tick.label }}
              </text>
            </template>
            <template v-for="tick in yTicks" :key="`y-${tick.value}`">
              <line
                :x1="PAD.left - 3"
                :x2="PAD.left"
                :y1="tick.y"
                :y2="tick.y"
                class="tick-mark"
              />
              <text :x="PAD.left - 5" :y="tick.y + 3" text-anchor="end" class="tick-label">
                {{ tick.label }}
              </text>
            </template>
            <text
              :x="PAD.left + plotW / 2"
              :y="VIEW.height - 6"
              text-anchor="middle"
              class="axis-title"
            >
              {{ AXIS_X.title }}
            </text>
            <text
              :x="13"
              :y="PAD.top + plotH / 2"
              text-anchor="middle"
              :transform="`rotate(-90 13 ${PAD.top + plotH / 2})`"
              class="axis-title"
            >
              {{ AXIS_Y.title }}
            </text>
          </g>

          <g
            v-for="glyph in panel.glyphs"
            :key="glyph.key"
            class="glyph"
            :class="{
              'glyph-noise': glyph.identity < 0,
              'glyph-multi': glyph.count > 1,
              'glyph-selected': glyph.selected,
            }"
            :transform="`translate(${glyph.dx} ${glyph.dy})`"
            :data-x="glyph.raw.x"
            :data-y="glyph.raw.y"
            :data-count="glyph.count"
            :data-identity="glyph.identity"
            @click="toggle(glyph.key)"
          >
            <title>{{ glyph.title }}</title>
            <circle
              v-if="glyph.count > 1"
              class="overlap-ring"
              :cx="glyph.x"
              :cy="glyph.y"
              r="6.4"
              fill="none"
              :stroke="glyph.color"
            />
            <circle
              v-if="glyph.shape === 'circle'"
              class="glyph-mark"
              :cx="glyph.x"
              :cy="glyph.y"
              :r="glyph.identity < 0 ? 2.6 : 3.2"
              :fill="glyph.color"
              :opacity="glyph.identity < 0 ? 0.7 : 0.92"
            />
            <path
              v-else-if="glyph.shape === 'cross'"
              class="glyph-mark glyph-cross"
              :d="glyph.path"
              :transform="`translate(${glyph.x} ${glyph.y})`"
              :stroke="glyph.color"
              fill="none"
            />
            <path
              v-else
              class="glyph-mark"
              :d="glyph.path"
              :transform="`translate(${glyph.x} ${glyph.y})`"
              :fill="glyph.color"
              opacity="0.92"
            />
            <text
              v-if="glyph.count > 1"
              class="count-label"
              :x="glyph.labelX"
              :y="glyph.labelY"
            >
              ×{{ glyph.count }}
            </text>
          </g>
        </svg>

        <figcaption>
          <span class="panel-name">
            {{ panel.name }}
            <span v-if="panel.isReference" class="panel-badge">参考</span>
          </span>
          <span class="panel-meta num">{{ panel.clusterCount }} 簇 · {{ panel.noiseCount }} 噪声</span>
        </figcaption>

        <p v-if="panel.selectedGlyph" class="glyph-detail" role="status">
          点开：{{ panel.selectedGlyph.detail }}
        </p>
      </figure>
    </div>

    <div class="scatter-legend">
      <span v-for="item in legend" :key="item.identity" class="legend-item">
        <span
          class="legend-glyph"
          :class="`shape-${item.shape}`"
          :style="{ background: item.color }"
          aria-hidden="true"
        />
        {{ item.label }}
        <span v-if="item.isNew" class="legend-tag">新标识</span>
      </span>
      <span class="legend-item">
        <span class="legend-cross" aria-hidden="true">✕</span>
        噪声
      </span>
      <label class="legend-jitter">
        <input v-model="jitter" type="checkbox" />
        抖动（仅显示）
      </label>
    </div>

    <p class="scatter-note">
      颜色仅为便于阅读，跨算法簇编号无固定含义：每个算法按「与参考算法（{{ model.referenceName }}）的最大重叠」把簇对齐到同一颜色与标记，
      参考算法里没有对应簇的用新标识，噪声画成叉号。
    </p>
    <p class="scatter-note">
      外圈 + ×n 表示同一坐标上有 n 个样本叠在一起（{{ model.pointCount }} 个样本落在
      {{ model.coordinateCount }} 个不同坐标上）；悬停或点开列出样本编号。抖动开关只改显示位置，坐标与轮廓系数仍按原始数值计算。
    </p>
    <p class="scatter-note">
      横轴花瓣长 0–7 cm、纵轴花瓣宽 0–2.6 cm，刻度为原始厘米；绘图时分别除以 7 与 2.6 映射到 0–1，
      两轴像素比例不等，聚类距离在归一化坐标上计算。
    </p>
  </div>
</template>

<style scoped>
.scatter {
  display: grid;
  gap: 10px;
}

.scatter-grid {
  display: grid;
  gap: 12px;
  grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
}

.scatter-panel {
  margin: 0;
  border: 1px solid var(--color-line);
  background: var(--color-paper-2);
  padding: 8px;
}

.scatter-svg {
  display: block;
  width: 100%;
  height: auto;
}

.scatter-bg {
  fill: var(--color-paper);
  stroke: var(--color-line);
  stroke-width: 1;
}

.tick-mark {
  stroke: var(--color-line-strong);
  stroke-width: 0.8;
}

.tick-label {
  font-family: var(--font-mono);
  font-size: 9.5px;
  fill: var(--color-ink-subtle);
}

.axis-title {
  font-family: var(--font-mono);
  font-size: 10px;
  fill: var(--color-ink-muted);
}

.glyph {
  cursor: pointer;
}

.glyph:hover :is(circle, path),
.glyph-selected :is(circle, path) {
  filter: brightness(1.1);
}

.glyph-cross {
  stroke-width: 1.6;
  stroke-linecap: round;
}

.overlap-ring {
  stroke-width: 1;
  opacity: 0.55;
}

.glyph-selected .overlap-ring {
  stroke-width: 1.8;
  opacity: 1;
}

.count-label {
  font-family: var(--font-mono);
  font-size: 9px;
  fill: var(--color-ink-muted);
  pointer-events: none;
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

.panel-badge {
  margin-left: 4px;
  padding: 0 4px;
  border: 1px solid var(--color-line-strong);
  border-radius: 2px;
  font-size: 9px;
  color: var(--color-ink-subtle);
}

.panel-meta {
  color: var(--color-ink-subtle);
}

.glyph-detail {
  margin-top: 6px;
  border-top: 1px dashed var(--color-line);
  padding-top: 5px;
  font-size: 10.5px;
  line-height: 1.5;
  color: var(--color-ink-muted);
}

.scatter-legend {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 14px;
  border-top: 1px solid var(--color-line);
  padding-top: 8px;
  font-size: 11px;
  color: var(--color-ink-muted);
}

.legend-item {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.legend-glyph {
  display: inline-block;
  width: 8px;
  height: 8px;
}

.shape-circle {
  border-radius: 50%;
}

.shape-triangle {
  clip-path: polygon(50% 0, 100% 100%, 0 100%);
}

.shape-diamond {
  clip-path: polygon(50% 0, 100% 50%, 50% 100%, 0 50%);
}

.legend-cross {
  font-size: 11px;
  line-height: 1;
}

.legend-tag {
  padding: 0 4px;
  border: 1px solid var(--color-line-strong);
  border-radius: 2px;
  font-size: 9.5px;
  color: var(--color-ink-subtle);
}

.legend-jitter {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  margin-left: auto;
  font-size: 11px;
  color: var(--color-ink-subtle);
}

.scatter-note {
  font-size: 11px;
  line-height: 1.65;
  color: var(--color-ink-subtle);
}
</style>
