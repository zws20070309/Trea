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
  runKmeans,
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
/** 两套初始化种子：k=4 时 B 会停在明显更差的局部最优，用来对照 */
const INIT_SEEDS = [1, 20261204] as const
const initSeed = ref<number>(INIT_SEEDS[0])
const centroids = ref<Point[]>([])
/** 搬家前的中心：画成空心环，并用虚线连到新中心显示位移 */
const previousCentroids = ref<Point[]>([])
const labels = ref<number[]>([])
const inertia = ref<number | null>(null)
const moved = ref(0)
const phase = ref<'assign' | 'update'>('assign')
const stepCount = ref(0)
const counts = ref<number[]>([])
const inertiaHistory = ref<number[]>([])
/** 手动选中的样本：显示它到每个中心的距离 */
const inspect = ref<number | null>(null)
const narration = ref(
  '四个各 42 个点的团。首帧只有四个种子中心，所有点都是灰的：K-means 还不知道任何归属。第一次单步只画「归队」，第二次单步才画「搬家」。点任意样本可比较它到各中心的距离。',
)
const codeLine = ref(0)

/** 用当前标签与当前中心重算簇内平方和：改标签或改中心都会立刻反映 */
function sseOf(centers: Point[], assigned: number[]): number {
  let total = 0
  points.forEach((point, index) => {
    const label = assigned[index] ?? -1
    const center = centers[label]
    if (!center) return
    total += (point.x - center.x) ** 2 + (point.y - center.y) ** 2
  })
  return total
}

function initialise(): void {
  // 固定种子让 K-means++ 在 4 个团上选初始中心，首帧更易读；
  // 算法本身仍是真实的 K-means++，不是把中心直接放在真实分组上。
  const next = kmeansPlusPlus(points, k.value, initSeed.value)
  centroids.value = next
  previousCentroids.value = []
  labels.value = new Array<number>(points.length).fill(-1)
  counts.value = []
  inertia.value = null
  moved.value = 0
  phase.value = 'assign'
  stepCount.value = 0
  inertiaHistory.value = []
  inspect.value = null
  codeLine.value = 0
  narration.value =
    `四个各 42 个点的团。首帧只有 ${k.value} 个种子中心（初始化 ${initSeed.value === INIT_SEEDS[0] ? 'A' : 'B'}），所有点都是灰的：K-means 还不知道任何归属。第一次单步只画「归队」，第二次单步才画「搬家」。点任意样本可比较它到各中心的距离。`
}

initialise()

/** 遍历两套初始化各自收敛后的结果：同一个 k 也可能停在不同局部最优 */
const localRuns = computed(() =>
  INIT_SEEDS.map((seed) => ({ seed, ...runKmeans(points, k.value, seed) })),
)

/** 当前帧的边界点：最近中心与次近中心的距离差最小 */
const boundary = computed(() => {
  if (centroids.value.length < 2) return null
  let bestIndex = -1
  let bestMargin = Infinity
  points.forEach((point, index) => {
    const distances = centroids.value
      .map((centroid) => Math.hypot(point.x - centroid.x, point.y - centroid.y))
      .sort((a, b) => a - b)
    const margin = distances[1]! - distances[0]!
    if (margin < bestMargin) {
      bestMargin = margin
      bestIndex = index
    }
  })
  return bestIndex >= 0 ? { index: bestIndex, margin: bestMargin } : null
})

/** 选中样本到各中心的距离，按远近排序后同时给出最近/次近 */
const inspected = computed(() => {
  const index = inspect.value
  if (index === null) return null
  const point = points[index]!
  const rows = centroids.value.map((centroid, center) => ({
    center,
    distance: Math.hypot(point.x - centroid.x, point.y - centroid.y),
  }))
  const sorted = [...rows].sort((a, b) => a.distance - b.distance)
  return {
    index,
    rows,
    label: labels.value[index] ?? -1,
    nearest: sorted[0] ?? null,
    second: sorted[1] ?? null,
    margin: sorted.length > 1 ? sorted[1]!.distance - sorted[0]!.distance : null,
  }
})

const frame = useSimLoop({ step, draw, interval: 520 })
const { playing, speed, done } = frame

const metrics = computed<MetricItem[]>(() => [
  { label: '簇数 k', value: String(k.value) },
  { label: '步', value: String(stepCount.value) },
  { label: '簇内平方和', value: inertia.value === null ? '未分配' : inertia.value.toFixed(4) },
  { label: '中心移动', value: moved.value.toFixed(4) },
  { label: '各簇大小', value: counts.value.length > 0 ? counts.value.join(' / ') : '—' },
  { label: '初始化', value: `${initSeed.value === INIT_SEEDS[0] ? 'A' : 'B'}（seed ${initSeed.value}）` },
  {
    label: '收敛对照 A / B',
    value: `${localRuns.value[0]!.inertia.toFixed(3)} / ${localRuns.value[1]!.inertia.toFixed(3)} ${
      Math.abs(localRuns.value[0]!.inertia - localRuns.value[1]!.inertia) < 1e-6
        ? '（同一局部解）'
        : '（不同局部解）'
    }`,
  },
  {
    label: '边界点间隔',
    value: boundary.value
      ? `#${boundary.value.index + 1} · ${boundary.value.margin.toFixed(4)}`
      : '—',
  },
])

function step(): boolean {
  if (phase.value === 'assign') {
    const assigned = assignPoints(points, centroids.value)
    labels.value = assigned.labels
    counts.value = assigned.counts
    const nextInertia = sseOf(centroids.value, assigned.labels)
    inertia.value = nextInertia
    previousCentroids.value = []
    moved.value = 0
    phase.value = 'update'
    stepCount.value++
    codeLine.value = 3
    inertiaHistory.value = [...inertiaHistory.value.slice(-59), nextInertia]
    narration.value = `第 ${stepCount.value} 步 · 归队：按最近距离把 ${points.length} 个点归给 ${k.value} 个种子中心，各簇大小 ${assigned.counts.join(' / ')}。中心还没动，簇内平方和 ${nextInertia.toFixed(4)}。`
    return true
  }

  const previous = centroids.value.map((centroid) => ({ ...centroid }))
  const movedResult = moveCentroids(points, labels.value, centroids.value)
  centroids.value = movedResult.centroids
  previousCentroids.value = previous
  moved.value = movedResult.moved
  // 标签仍是上一步的：按「旧标签 + 新中心」重算平方和，而不是沿用搬家前的值
  const nextInertia = sseOf(movedResult.centroids, labels.value)
  inertia.value = nextInertia
  phase.value = 'assign'
  stepCount.value++
  codeLine.value = 5
  inertiaHistory.value = [...inertiaHistory.value.slice(-59), nextInertia]
  narration.value = `第 ${stepCount.value} 步 · 搬家：每个中心移到簇内均值，中心总位移 ${movedResult.moved.toFixed(4)}；标签未重新分配，按旧标签与新中心重算簇内平方和 ${nextInertia.toFixed(4)}。`
  if (movedResult.moved < 0.0008) {
    narration.value = `中心几乎不再移动（总位移 ${movedResult.moved.toFixed(5)}），K-means 收敛。注意：收敛的是当前初始化的局部最优，不保证全局最优。`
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

watch([k, initSeed], () => {
  reset()
})

function toggle(): void {
  if (done.value) reset()
  frame.toggle()
}

function setSpeed(value: number): void {
  speed.value = value
}

const { bindCanvas, context, size } = useCanvasStage(draw)

const pad = { top: 20, right: 20, bottom: 64, left: 20 }

/** 点选样本：固定查看它到每个中心的距离，用来解释「边界点」的判定 */
function pickPoint(event: PointerEvent): void {
  const stage = size()
  if (stage.width === 0) return
  const area = plotArea(stage, pad)
  const dataX = (event.offsetX - pad.left) / area.width
  const dataY = 1 - (event.offsetY - pad.top) / area.height
  let best = -1
  let bestDistance = 18
  points.forEach((point, index) => {
    const distance = Math.hypot(
      (point.x - dataX) * area.width,
      (point.y - dataY) * area.height,
    )
    if (distance < bestDistance) {
      bestDistance = distance
      best = index
    }
  })
  if (best >= 0) {
    inspect.value = best
    const info = inspected.value
    if (info?.nearest && info.second) {
      narration.value = `点 #${best + 1}：到最近中心 C${info.nearest.center + 1} 的距离 ${info.nearest.distance.toFixed(4)}，到次近 C${info.second.center + 1} 为 ${info.second.distance.toFixed(4)}，间隔 ${info.margin!.toFixed(4)}。间隔越小越靠近两簇边界，归队时最容易因中心微动而换簇。`
    }
    frame.drawNow()
  }
}

function selectBoundary(): void {
  if (!boundary.value) return
  inspect.value = boundary.value.index
  frame.pause()
  const info = inspected.value
  if (info?.nearest && info.second) {
    narration.value = `当前帧的边界点 #${boundary.value.index + 1}：到最近中心 C${info.nearest.center + 1} 与次近 C${info.second.center + 1} 的距离只差 ${boundary.value.margin.toFixed(4)}，是归队时最摇摆的样本。`
  }
  frame.drawNow()
}

function draw(_alpha: number): void {
  const ctx = context()
  const stage = size()
  if (!ctx || stage.width === 0) return

  ctx.clearRect(0, 0, stage.width, stage.height)
  ctx.fillStyle = palette.paper
  ctx.fillRect(0, 0, stage.width, stage.height)

  const area = plotArea(stage, pad)
  const px = (x: number): number => area.x(x)
  const py = (y: number): number => area.y(y)

  points.forEach((point, index) => {
    const label = labels.value[index] ?? -1
    ctx.beginPath()
    ctx.arc(px(point.x), py(point.y), 2.6, 0, Math.PI * 2)
    ctx.fillStyle = label >= 0 ? palette.series[label % palette.series.length]! : palette.ink
    ctx.globalAlpha = label >= 0 ? 0.62 : 0.3
    ctx.fill()
  })
  ctx.globalAlpha = 1

  // 选中样本：到每个中心的距离
  const chosen = inspected.value
  if (chosen) {
    const point = points[chosen.index]!
    ctx.beginPath()
    ctx.arc(px(point.x), py(point.y), 5.5, 0, Math.PI * 2)
    ctx.strokeStyle = palette.ink
    ctx.lineWidth = 2
    ctx.stroke()
    chosen.rows.forEach((row) => {
      const centroid = centroids.value[row.center]
      if (!centroid) return
      const color = palette.series[row.center % palette.series.length]!
      ctx.beginPath()
      ctx.moveTo(px(point.x), py(point.y))
      ctx.lineTo(px(centroid.x), py(centroid.y))
      ctx.strokeStyle = color
      ctx.globalAlpha = 0.55
      ctx.lineWidth = 1
      ctx.setLineDash([3, 3])
      ctx.stroke()
      ctx.setLineDash([])
      ctx.globalAlpha = 1
      const mx = (px(point.x) + px(centroid.x)) / 2
      const my = (py(point.y) + py(centroid.y)) / 2
      ctx.fillStyle = palette.paper2
      ctx.fillRect(mx - 16, my - 7, 32, 11)
      ctx.fillStyle = color
      ctx.font = '9px system-ui, sans-serif'
      ctx.textAlign = 'center'
      ctx.fillText(row.distance.toFixed(3), mx, my + 1)
      ctx.textAlign = 'left'
    })
  }

  // 当前帧的边界点：最近与次近中心几乎等距，归队时最容易摇摆
  if (boundary.value) {
    const point = points[boundary.value.index]!
    ctx.beginPath()
    ctx.arc(px(point.x), py(point.y), 7, 0, Math.PI * 2)
    ctx.strokeStyle = palette.danger
    ctx.setLineDash([2, 3])
    ctx.lineWidth = 1.4
    ctx.stroke()
    ctx.setLineDash([])
  }

  // 搬家前中心：空心环 + 虚线位移，指向当前中心
  previousCentroids.value.forEach((centroid, index) => {
    const color = palette.series[index % palette.series.length]!
    const current = centroids.value[index]
    if (current) {
      ctx.beginPath()
      ctx.moveTo(px(centroid.x), py(centroid.y))
      ctx.lineTo(px(current.x), py(current.y))
      ctx.strokeStyle = color
      ctx.lineWidth = 1.1
      ctx.setLineDash([3, 3])
      ctx.stroke()
      ctx.setLineDash([])
      ctx.beginPath()
      ctx.arc(px(current.x), py(current.y), 6.5, 0, Math.PI * 2)
      ctx.strokeStyle = color
      ctx.globalAlpha = 0.55
      ctx.stroke()
      ctx.globalAlpha = 1
    }
    ctx.beginPath()
    ctx.arc(px(centroid.x), py(centroid.y), 7.5, 0, Math.PI * 2)
    ctx.strokeStyle = color
    ctx.lineWidth = 1.8
    ctx.stroke()
  })

  // 当前中心：实心点
  centroids.value.forEach((centroid, index) => {
    const color = palette.series[index % palette.series.length]!
    ctx.beginPath()
    ctx.arc(px(centroid.x), py(centroid.y), 4.4, 0, Math.PI * 2)
    ctx.fillStyle = color
    ctx.fill()
    ctx.strokeStyle = palette.paper
    ctx.lineWidth = 1.4
    ctx.stroke()
    ctx.fillStyle = palette.muted
    ctx.font = '10px system-ui, sans-serif'
    ctx.fillText(`C${index + 1}`, px(centroid.x) + 9, py(centroid.y) - 7)
  })

  ctx.fillStyle = palette.muted
  ctx.font = '11px system-ui, sans-serif'
  ctx.fillText(
    `k = ${k.value} · ${
      stepCount.value === 0
        ? `${k.value} 个种子中心，点尚未归队`
        : phase.value === 'assign'
          ? '等待归队（当前标签来自上一步）'
          : '已归队，等待搬家（中心仍是旧位置）'
    }`,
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
  ctx.fillText('点击样本比较到各中心的距离；红色虚线圈是当前帧的边界点', 12, 30)
}
</script>

<template>
  <VizFrame
    title="K-means · 归队与搬家"
    subtitle="首帧只有灰色样本与种子中心；第一步归队，第二步搬家（空心环是旧中心，实心点是新中心）。点样本比较到各中心距离，可换初始化观察不同局部解"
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
        class="h-[330px] w-full touch-none sm:h-[420px] lg:h-[460px]"
        role="img"
        aria-label="K-means 聚类动画：灰色样本与种子中心，第一次单步画出归队颜色，第二次单步画出旧中心空心环、新中心实心点与位移；点击样本可看到它到每个中心的距离，红色虚线圈标出当前帧的边界点；底部曲线为按当前标签与中心重算的簇内平方和。"
        @pointerdown="pickPoint"
      />
    </template>

    <template #legend>
      <span class="flex items-center gap-1.5">
        <span class="inline-flex items-center gap-0.5">
          <span class="inline-block h-2 w-2 rounded-full bg-s1" />
          <span class="inline-block h-2 w-2 rounded-full bg-s2" />
          <span class="inline-block h-2 w-2 rounded-full bg-s3" />
        </span>
        颜色表示簇归属（共 k 个）；灰点表示尚未归队
      </span>
      <span class="flex items-center gap-1.5"><span class="inline-block h-2.5 w-2.5 rounded-full" :style="{ background: 'var(--color-ink-muted)' }" /> 实心点：当前中心</span>
      <span class="flex items-center gap-1.5"><span class="inline-block h-3 w-3 rounded-full border-2" :style="{ borderColor: 'var(--color-ink-muted)' }" /> 空心环：搬家前中心，虚线是位移</span>
    </template>

    <template #params>
      <label class="block text-xs">
        <span class="flex justify-between text-ink-muted">
          <span>簇数 k</span><span class="num">{{ k }}</span>
        </span>
        <input v-model.number="k" type="range" min="2" max="6" step="1" class="mt-1 w-full accent-brand" />
      </label>
      <label class="block text-xs">
        <span class="text-ink-muted">初始化种子</span>
        <select v-model.number="initSeed" class="mt-1 min-h-11 w-full rounded border border-line-strong bg-paper px-2 text-xs">
          <option :value="INIT_SEEDS[0]">方案 A · seed {{ INIT_SEEDS[0] }}</option>
          <option :value="INIT_SEEDS[1]">方案 B · seed {{ INIT_SEEDS[1] }}</option>
        </select>
      </label>
      <button
        type="button"
        class="inline-flex min-h-11 w-full items-center justify-center rounded border border-line-strong px-3 text-xs text-ink transition-colors duration-150 hover:bg-paper-3"
        @click="selectBoundary"
      >
        选中当前帧的边界点
      </button>
      <div v-if="inspected" class="rounded border border-line bg-paper px-2 py-2 text-[11px] leading-relaxed text-ink-muted">
        <p class="font-medium text-ink">样本 #{{ inspected.index + 1 }} · {{ inspected.label >= 0 ? `当前归簇 C${inspected.label + 1}` : '尚未归队' }}</p>
        <ul class="mt-1 space-y-0.5">
          <li v-for="row in inspected.rows" :key="row.center" class="flex justify-between gap-2">
            <span>C{{ row.center + 1 }}</span>
            <span class="num">{{ row.distance.toFixed(4) }}</span>
          </li>
        </ul>
        <p v-if="inspected.nearest && inspected.second" class="mt-1">
          最近 C{{ inspected.nearest.center + 1 }}，次近 C{{ inspected.second.center + 1 }}，间隔 {{ inspected.margin!.toFixed(4) }}。
        </p>
      </div>
      <div class="rounded border border-line bg-paper px-2 py-2 text-[11px] leading-relaxed text-ink-muted">
        <p class="flex justify-between"><span>方案 A 收敛 SSE</span><span class="num">{{ localRuns[0]!.inertia.toFixed(4) }}</span></p>
        <p class="flex justify-between"><span>方案 B 收敛 SSE</span><span class="num">{{ localRuns[1]!.inertia.toFixed(4) }}</span></p>
        <p class="mt-1">
          {{ Math.abs(localRuns[0]!.inertia - localRuns[1]!.inertia) < 1e-6
            ? '两套初始化收敛到同一个局部解。'
            : '两套初始化停在不同的局部解：K-means 只保证局部最优，换初始化（或换 k）要重新核对结果。' }}
        </p>
      </div>
      <p class="text-[11px] leading-relaxed text-ink-subtle">
        边界点按「最近中心与次近中心的距离差最小」判定，红圈只是当前帧的提示。
        簇内平方和每次都按「当前标签 + 当前中心」重算，搬家后标签还没更新，会先看到旧标签下的平方和。
        改 k 或初始化会重新开始并清空曲线。
      </p>
    </template>
  </VizFrame>
</template>
