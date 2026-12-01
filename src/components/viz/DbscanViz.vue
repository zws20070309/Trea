<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import VizFrame from './VizFrame.vue'
import { readPalette } from './palette'
import { plotArea, useCanvasStage } from './useCanvasStage'
import { useSimLoop } from './useSimLoop'
import { dbscan } from '@/algorithms/dbscan'
import { makeBlobs } from '@/algorithms/kmeans'
import { mulberry32 } from '@/core/math/prng'
import type { Point } from '@/algorithms/tsp'
import type { MetricItem } from './types'

const palette = readPalette()
const centers = [
  { x: 0.24, y: 0.3 },
  { x: 0.73, y: 0.3 },
  { x: 0.48, y: 0.76 },
]
const points: Point[] = makeBlobs(centers, 30, 0.075, 20261210)
const random = mulberry32(20261210)
for (let index = 0; index < 12; index++) {
  points.push({ x: 0.05 + random() * 0.9, y: 0.05 + random() * 0.9 })
}

const eps = ref(0.07)
const minPts = ref(5)
const eventIndex = ref(0)
const narration = ref(
  '三个密度团，外加 12 个散点。DBSCAN 以 eps 为半径、MinPts 为阈值定义核心点；从核心点出发把密度相连的点连成簇，稀疏点标为噪声。',
)

const result = computed(() => dbscan(points, eps.value, minPts.value))
const frame = useSimLoop({ step, draw, interval: 130 })
const { playing, speed, done } = frame

const codeLine = computed(() => {
  if (eventIndex.value === 0) return 0
  if (eventIndex.value >= result.value.events.length) return 8
  const event = result.value.events[eventIndex.value - 1]
  if (!event) return 0
  if (event.type === 'noise') return 2
  if (event.type === 'core') return 4
  return 7
})

const revealed = computed(() => {
  const labels = new Array<number>(points.length).fill(-2)
  const core = new Array<boolean>(points.length).fill(false)
  const events = result.value.events
  for (let index = 0; index < Math.min(eventIndex.value, events.length); index++) {
    const event = events[index]!
    if (event.label >= 0) labels[event.point] = event.label
    else labels[event.point] = -1
    if (event.type === 'core') core[event.point] = true
  }
  return { labels, core }
})

const metrics = computed<MetricItem[]>(() => {
  const { labels, core } = revealed.value
  const seen = labels.filter((label) => label !== -2)
  const clusters = new Set(seen.filter((label) => label >= 0)).size
  return [
    { label: '簇数', value: String(clusters) },
    { label: '核心点', value: String(core.filter(Boolean).length) },
    { label: '噪声', value: String(seen.filter((label) => label === -1).length) },
    { label: '已访问', value: `${seen.length} / ${points.length}` },
  ]
})

function step(): boolean {
  if (eventIndex.value >= result.value.events.length) {
    narration.value = `扫描结束：找到 ${result.value.clusters} 个簇。eps 与 MinPts 对结果非常敏感；改一个参数，噪声与簇数就会变化。`
    return false
  }
  const event = result.value.events[eventIndex.value]!
  eventIndex.value++
  const label = event.label >= 0 ? `簇 ${event.label + 1}` : '噪声'
  if (event.type === 'core') {
    narration.value = `点 #${event.point + 1} 的 eps 邻域至少有 ${minPts.value} 个点，是核心点；它以 ${label} 为起点扩展。`
  } else if (event.type === 'border') {
    narration.value = `点 #${event.point + 1} 邻域不足 ${minPts.value} 个点，但与核心点密度相连，作为边界点加入${label}。`
  } else if (event.type === 'noise') {
    narration.value = `点 #${event.point + 1} 邻域不足 ${minPts.value} 个点，且不在任何核心点邻域内，标为噪声。`
  } else {
    narration.value = `点 #${event.point + 1} 与已有簇密度相连，并入${label}。`
  }
  return eventIndex.value < result.value.events.length
}

function reset(): void {
  frame.pause()
  eventIndex.value = 0
  done.value = false
  narration.value =
    '三个密度团，外加 12 个散点。DBSCAN 以 eps 为半径、MinPts 为阈值定义核心点；从核心点出发把密度相连的点连成簇，稀疏点标为噪声。'
  frame.drawNow()
}

watch([eps, minPts], reset)

function toggle(): void {
  if (done.value) reset()
  frame.toggle()
}

function setSpeed(value: number): void {
  speed.value = value
}

const { bindCanvas, context, size } = useCanvasStage(draw)

function draw(_alpha: number): void {
  const ctx = context()
  const stage = size()
  if (!ctx || stage.width === 0) return
  ctx.clearRect(0, 0, stage.width, stage.height)
  ctx.fillStyle = palette.paper
  ctx.fillRect(0, 0, stage.width, stage.height)

  const area = plotArea(stage, { top: 22, right: 22, bottom: 22, left: 22 })
  const px = (x: number): number => area.x(x)
  const py = (y: number): number => area.y(y)
  const currentEvent = result.value.events[Math.max(0, eventIndex.value - 1)]
  const currentPoint = currentEvent ? points[currentEvent.point]! : null

  if (currentPoint) {
    // eps 是数据空间里的欧氏半径，画布非等比时应映射成椭圆
    ctx.beginPath()
    ctx.ellipse(
      px(currentPoint.x),
      py(currentPoint.y),
      eps.value * area.width,
      eps.value * area.height,
      0,
      0,
      Math.PI * 2,
    )
    ctx.setLineDash([4, 4])
    ctx.strokeStyle = palette.category.clustering
    ctx.lineWidth = 1.4
    ctx.stroke()
    ctx.setLineDash([])
  }

  points.forEach((point, index) => {
    const label = revealed.value.labels[index]!
    const isCore = revealed.value.core[index]!
    const isNoise = label === -1
    const isUnseen = label === -2
    if (isUnseen) {
      ctx.beginPath()
      ctx.arc(px(point.x), py(point.y), 2.4, 0, Math.PI * 2)
      ctx.fillStyle = palette.lineStrong
      ctx.fill()
      return
    }
    if (isNoise) {
      ctx.strokeStyle = palette.danger
      ctx.lineWidth = 1.6
      const x = px(point.x)
      const y = py(point.y)
      ctx.beginPath()
      ctx.moveTo(x - 3, y - 3)
      ctx.lineTo(x + 3, y + 3)
      ctx.moveTo(x + 3, y - 3)
      ctx.lineTo(x - 3, y + 3)
      ctx.stroke()
      return
    }
    ctx.beginPath()
    ctx.arc(px(point.x), py(point.y), isCore ? 4 : 3, 0, Math.PI * 2)
    ctx.fillStyle = palette.series[label % palette.series.length]!
    ctx.globalAlpha = 0.75
    ctx.fill()
    ctx.globalAlpha = 1
    if (isCore) {
      ctx.strokeStyle = palette.paper
      ctx.lineWidth = 1.6
      ctx.stroke()
    }
  })

  ctx.fillStyle = palette.muted
  ctx.font = '11px system-ui, sans-serif'
  ctx.fillText(`eps = ${eps.value.toFixed(3)} · MinPts = ${minPts.value}`, 12, 16)
}
</script>

<template>
  <VizFrame
    title="DBSCAN · 密度相连的点连成一片"
    subtitle="虚线圆是当前点的 eps 邻域；实心大点是核心点，红叉是噪声"
    stage-label="DBSCAN 密度聚类动画"
    :narration="narration"
    :pseudocode="[
      '标记所有点为未访问',
      'for 每个未访问点 p:',
      '  if |N_eps(p)| < MinPts: 标记 p 为噪声',
      '  else:',
      '    新建簇 C，加入 p',
      '    for q in N_eps(p):',
      '      若 q 未访问，扩展其邻域',
      '      若 q 不属于任何簇，加入 C',
      '返回簇与噪声',
    ]"
    :code-line="codeLine"
    :metrics="metrics"
    :playing="playing"
    :done="done"
    :speed="speed"
    @toggle="toggle"
    @step="frame.stepOnce"
    @reset="reset"
    @update:speed="setSpeed"
  >
    <template #canvas>
      <canvas
        :ref="bindCanvas"
        class="h-[330px] w-full sm:h-[420px] lg:h-[460px]"
        role="img"
        aria-label="DBSCAN 聚类动画：点按簇着色，大点是核心点，红叉是噪声，虚线圆显示当前点的 eps 邻域。"
      />
    </template>

    <template #legend>
      <span class="flex items-center gap-1.5"><span class="inline-block h-2.5 w-2.5 rounded-full bg-s1" /> 簇 1</span>
      <span class="flex items-center gap-1.5"><span class="inline-block h-2.5 w-2.5 rounded-full bg-s2" /> 簇 2</span>
      <span class="flex items-center gap-1.5"><span class="inline-block h-2.5 w-2.5 rounded-full bg-s3" /> 簇 3</span>
      <span class="flex items-center gap-1.5"><span class="inline-block h-2 w-2 text-danger">×</span> 噪声</span>
    </template>

    <template #params>
      <label class="block text-xs">
        <span class="flex justify-between text-ink-muted">
          <span>邻域半径 eps</span><span class="num">{{ eps.toFixed(3) }}</span>
        </span>
        <input v-model.number="eps" type="range" min="0.035" max="0.12" step="0.005" class="mt-1 w-full accent-brand" />
      </label>
      <label class="block text-xs">
        <span class="flex justify-between text-ink-muted">
          <span>最小邻居数 MinPts</span><span class="num">{{ minPts }}</span>
        </span>
        <input v-model.number="minPts" type="range" min="3" max="10" step="1" class="mt-1 w-full accent-brand" />
      </label>
      <p class="text-[11px] leading-relaxed text-ink-subtle">
        eps 太小会把簇拆散，太大又会把不同簇连在一起；MinPts 越大，核心点越少、噪声越多。
      </p>
    </template>
  </VizFrame>
</template>
