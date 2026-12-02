<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import VizFrame from './VizFrame.vue'
import { readPalette } from './palette'
import { plotArea, useCanvasStage } from './useCanvasStage'
import { useSimLoop } from './useSimLoop'
import {
  assignPoints,
  kmeansPlusPlus,
  makeBlobs,
  moveCentroids,
} from '@/algorithms/kmeans'
import type { Point } from '@/algorithms/tsp'
import type { MetricItem } from './types'

const palette = readPalette()
const points = makeBlobs(
  [
    { x: 0.24, y: 0.3 },
    { x: 0.74, y: 0.26 },
    { x: 0.46, y: 0.76 },
    { x: 0.16, y: 0.74 },
  ],
  42,
  0.105,
  20261204,
)

const k = ref(4)
const centroids = ref<Point[]>([])
const labels = ref<number[]>([])
const inertia = ref(0)
const moved = ref(0)
const phase = ref<'assign' | 'update'>('assign')
const stepCount = ref(0)
const counts = ref<number[]>([])
const inertiaHistory = ref<number[]>([])
const narration = ref(
  '四个各 42 个点的团。K-means 只知道点的坐标，不知道真实分组；它靠「归队—搬家」两步交替逼近。',
)
const codeLine = ref(0)

function initialise(): void {
  // 固定种子让 K-means++ 在 4 个团上各选一个初始中心，首帧更易读；
  // 算法本身仍是真实的 K-means++，不是把中心直接放在真实分组上。
  const next = kmeansPlusPlus(points, k.value, k.value === 4 ? 1 : 20261204)
  centroids.value = next
  const assigned = assignPoints(points, next)
  labels.value = assigned.labels
  inertia.value = assigned.inertia
  counts.value = assigned.counts
  moved.value = 0
  phase.value = 'assign'
  stepCount.value = 0
  inertiaHistory.value = [assigned.inertia]
  codeLine.value = 0
  narration.value =
    '四个各 42 个点的团。K-means 只知道点的坐标，不知道真实分组；它靠「归队—搬家」两步交替逼近。'
}

initialise()

const frame = useSimLoop({ step, draw, interval: 520 })
const { playing, speed, done } = frame

const metrics = computed<MetricItem[]>(() => [
  { label: '簇数 k', value: String(k.value) },
  { label: '步', value: String(stepCount.value) },
  { label: '簇内平方和', value: inertia.value.toFixed(4) },
  { label: '中心移动', value: moved.value.toFixed(4) },
])

function step(): boolean {
  if (phase.value === 'assign') {
    const assigned = assignPoints(points, centroids.value)
    labels.value = assigned.labels
    inertia.value = assigned.inertia
    counts.value = assigned.counts
    phase.value = 'update'
    stepCount.value++
    codeLine.value = 3
    inertiaHistory.value = [...inertiaHistory.value.slice(-59), assigned.inertia]
    narration.value = `第 ${stepCount.value} 步 · 分配：按最近距离把 ${points.length} 个点归给 ${k.value} 个中心，各簇大小 ${assigned.counts.join(' / ')}；簇内平方和 ${assigned.inertia.toFixed(4)}。`
    return true
  }

  const movedResult = moveCentroids(points, labels.value, centroids.value)
  centroids.value = movedResult.centroids
  moved.value = movedResult.moved
  phase.value = 'assign'
  stepCount.value++
  codeLine.value = 5
  narration.value = `第 ${stepCount.value} 步 · 搬家：把每个中心移到簇内均值，中心总移动 ${movedResult.moved.toFixed(4)}。接下来重新分配。`
  if (movedResult.moved < 0.0008) {
    narration.value = `中心几乎不再移动（总移动 ${movedResult.moved.toFixed(5)}），K-means 收敛。注意：收敛的是当前初始化的局部最优，不保证全局最优。`
    codeLine.value = 7
    return false
  }
  return stepCount.value < 40
}

function reset(): void {
  frame.pause()
  done.value = false
  initialise()
  frame.drawNow()
}

watch(k, reset)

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

  const area = plotArea(stage, { top: 20, right: 20, bottom: 64, left: 20 })
  const px = (x: number): number => area.x(x)
  const py = (y: number): number => area.y(y)

  points.forEach((point, index) => {
    const label = labels.value[index] ?? 0
    ctx.beginPath()
    ctx.arc(px(point.x), py(point.y), 2.6, 0, Math.PI * 2)
    ctx.fillStyle = palette.series[label % palette.series.length]!
    ctx.globalAlpha = 0.62
    ctx.fill()
  })
  ctx.globalAlpha = 1

  centroids.value.forEach((centroid, index) => {
    ctx.beginPath()
    ctx.arc(px(centroid.x), py(centroid.y), 9, 0, Math.PI * 2)
    ctx.fillStyle = palette.paper
    ctx.fill()
    ctx.lineWidth = 2.4
    ctx.strokeStyle = palette.series[index % palette.series.length]!
    ctx.stroke()
    ctx.beginPath()
    ctx.arc(px(centroid.x), py(centroid.y), 2.4, 0, Math.PI * 2)
    ctx.fillStyle = palette.series[index % palette.series.length]!
    ctx.fill()
    ctx.fillStyle = palette.muted
    ctx.font = '10px system-ui, sans-serif'
    ctx.fillText(`C${index + 1}`, px(centroid.x) + 11, py(centroid.y) + 3)
  })

  ctx.fillStyle = palette.muted
  ctx.font = '11px system-ui, sans-serif'
  ctx.fillText(
    `k = ${k.value} · ${phase.value === 'assign' ? '等待分配' : '等待搬家'}`,
    12,
    16,
  )

  const sparkX = 20
  const sparkY = stage.height - 44
  const sparkWidth = stage.width - 40
  const sparkHeight = 26
  ctx.strokeStyle = palette.line
  ctx.lineWidth = 1
  ctx.strokeRect(sparkX, sparkY, sparkWidth, sparkHeight)
  const history = inertiaHistory.value
  if (history.length > 1) {
    const low = Math.min(...history)
    const high = Math.max(...history)
    const span = Math.max(1e-9, high - low)
    ctx.beginPath()
    history.forEach((value, index) => {
      const x = sparkX + (index / (history.length - 1)) * sparkWidth
      const y = sparkY + sparkHeight - ((value - low) / span) * sparkHeight
      if (index === 0) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
    })
    ctx.strokeStyle = palette.category.clustering
    ctx.lineWidth = 1.5
    ctx.stroke()
  } else if (history.length === 1) {
    // 还没搬家时不要留一个空框：画一条基线和一个当前值圆点
    const baseY = sparkY + sparkHeight - 4
    ctx.save()
    ctx.setLineDash([2, 4])
    ctx.strokeStyle = palette.line
    ctx.beginPath()
    ctx.moveTo(sparkX + 4, baseY)
    ctx.lineTo(sparkX + sparkWidth - 4, baseY)
    ctx.stroke()
    ctx.restore()
    ctx.beginPath()
    ctx.arc(sparkX + 7, baseY, 2.4, 0, Math.PI * 2)
    ctx.fillStyle = palette.category.clustering
    ctx.fill()
  }
  ctx.fillStyle = palette.subtle
  ctx.font = '10px system-ui, sans-serif'
  ctx.fillText('簇内平方和', sparkX + 4, sparkY - 4)
}
</script>

<template>
  <VizFrame
    title="K-means · 归队与搬家"
    subtitle="点按最近的质心归队，质心再移到队内均值；两步交替直到稳定"
    stage-label="K-means 聚类动画"
    :narration="narration"
    :pseudocode="[
      '选择 $k$ 个初始中心 $\\mu_1, \\dots, \\mu_k$',
      'repeat:',
      '  for 每个点 $x$:',
      '    $\\operatorname{label}(x) \\leftarrow \\operatorname{argmin}_k \\lVert x-\\mu_k \\rVert$',
      '  for 每个簇 $k$:',
      '    $\\mu_k \\leftarrow \\operatorname{mean}\\{x : \\operatorname{label}(x)=k\\}$',
      'until 中心不再移动',
      '返回 $labels, \\mu$',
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
        aria-label="K-means 聚类动画：彩色点是样本，空心圆是质心，颜色表示当前归属，底部曲线为簇内平方和。"
      />
    </template>

    <template #legend>
      <span class="flex items-center gap-1.5">
        <span class="inline-flex items-center gap-0.5">
          <span class="inline-block h-2 w-2 rounded-full bg-s1" />
          <span class="inline-block h-2 w-2 rounded-full bg-s2" />
          <span class="inline-block h-2 w-2 rounded-full bg-s3" />
        </span>
        颜色表示簇归属（共 k 个）
      </span>
      <span class="flex items-center gap-1.5"><span class="inline-block h-3 w-3 rounded-full border-2" :style="{ borderColor: 'var(--color-ink-muted)' }" /> 空心圈是质心</span>
    </template>

    <template #params>
      <label class="block text-xs">
        <span class="flex justify-between text-ink-muted">
          <span>簇数 k</span><span class="num">{{ k }}</span>
        </span>
        <input v-model.number="k" type="range" min="2" max="6" step="1" class="mt-1 w-full accent-brand" />
      </label>
      <p class="text-[11px] leading-relaxed text-ink-subtle">
        初始中心用 K-means++ 选取，比纯随机更稳；但不同 k 仍然会得到不同的「真相」。
        改 k 会重新初始化并清空曲线。
      </p>
    </template>
  </VizFrame>
</template>
