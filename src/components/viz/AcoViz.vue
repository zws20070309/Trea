<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import VizFrame from './VizFrame.vue'
import { readPalette } from './palette'
import { plotArea, useCanvasStage } from './useCanvasStage'
import { useSimLoop } from './useSimLoop'
import { AcoSolver } from '@/algorithms/aco'
import { makeCities } from '@/algorithms/tsp'
import type { MetricItem } from './types'

const MAX_ITERATIONS = 40
const cities = makeCities(14, 20261201)

const params = reactive({
  ants: 12,
  alpha: 1,
  beta: 3,
  rho: 0.25,
})

let solver = new AcoSolver(cities, {
  ants: params.ants,
  alpha: params.alpha,
  beta: params.beta,
  rho: params.rho,
  q: 120,
  seed: 20261201,
})

const iteration = ref(0)
const bestLength = ref(solver.bestLength)
const currentBest = ref(solver.bestLength)
const tours = ref<number[][]>([])
const narration = ref(
  '14 个城市、12 只蚂蚁。点「播放」，看信息素如何把短路径一点点画出来。每次迭代所有蚂蚁各走完一圈。',
)
const codeLine = ref(0)
const improved = ref(false)

const palette = readPalette()
const frame = useSimLoop({
  step,
  draw,
  interval: 620,
})
const { playing, speed, done } = frame

const metrics = computed<MetricItem[]>(() => [
  { label: '迭代', value: `${iteration.value} / ${MAX_ITERATIONS}` },
  { label: '历史最优', value: bestLength.value.toFixed(3) },
  { label: '本代最短', value: currentBest.value.toFixed(3) },
  { label: '蚂蚁 / 城市', value: `${params.ants} / ${cities.length}` },
])

function step(): boolean {
  if (iteration.value >= MAX_ITERATIONS) {
    narration.value = `已达到 ${MAX_ITERATIONS} 代上限。当前最优路径长度 ${bestLength.value.toFixed(3)}；继续加代会趋于稳定。`
    codeLine.value = 8
    return false
  }
  const record = solver.step()
  iteration.value = record.iteration
  bestLength.value = record.bestLength
  currentBest.value = Math.min(...record.lengths)
  tours.value = record.tours
  improved.value = record.improved
  codeLine.value = record.improved ? 7 : 6
  narration.value = `第 ${record.iteration} 代：${params.ants} 只蚂蚁按 τ^α·η^β 选边；本代最短 ${currentBest.value.toFixed(3)}，历史最优 ${bestLength.value.toFixed(3)}${record.improved ? '，刷新了最优路径' : ''}。信息素先挥发 ${Math.round(params.rho * 100)}%，再按 Q/L 沉积。`
  return record.iteration < MAX_ITERATIONS
}

function reset(): void {
  frame.pause()
  solver = new AcoSolver(cities, {
    ants: params.ants,
    alpha: params.alpha,
    beta: params.beta,
    rho: params.rho,
    q: 120,
    seed: 20261201,
  })
  iteration.value = 0
  bestLength.value = solver.bestLength
  currentBest.value = solver.bestLength
  tours.value = []
  improved.value = false
  codeLine.value = 0
  done.value = false
  narration.value =
    '14 个城市、12 只蚂蚁。点「播放」，看信息素如何把短路径一点点画出来。每次迭代所有蚂蚁各走完一圈。'
  frame.drawNow()
}

watch(
  params,
  () => {
    reset()
  },
  { deep: true },
)

function toggle(): void {
  if (done.value) reset()
  frame.toggle()
}

function setSpeed(value: number): void {
  speed.value = value
}

const { bindCanvas, context, size } = useCanvasStage(draw)

function draw(alpha: number): void {
  const ctx = context()
  const stage = size()
  if (!ctx || stage.width === 0) return

  ctx.clearRect(0, 0, stage.width, stage.height)
  ctx.fillStyle = palette.paper
  ctx.fillRect(0, 0, stage.width, stage.height)

  const area = plotArea(stage, { top: 18, right: 18, bottom: 18, left: 18 })
  const px = (index: number): number => area.x(cities[index]!.x)
  const py = (index: number): number => area.y(cities[index]!.y)

  let maxPheromone = 0
  for (let i = 0; i < cities.length; i++) {
    for (let j = i + 1; j < cities.length; j++) {
      maxPheromone = Math.max(maxPheromone, solver.pheromone[i]![j]!)
    }
  }

  ctx.lineCap = 'round'
  if (iteration.value > 0) {
    for (let i = 0; i < cities.length; i++) {
      for (let j = i + 1; j < cities.length; j++) {
        const strength = maxPheromone > 0 ? (solver.pheromone[i]![j]! / maxPheromone) ** 0.55 : 0
        if (strength < 0.06) continue
        ctx.globalAlpha = 0.12 + strength * 0.5
        ctx.strokeStyle = palette.category.optimization
        ctx.lineWidth = 0.5 + strength * 4.5
        ctx.beginPath()
        ctx.moveTo(px(i), py(i))
        ctx.lineTo(px(j), py(j))
        ctx.stroke()
      }
    }
  }
  ctx.globalAlpha = 1

  for (const tour of tours.value) {
    ctx.beginPath()
    for (let k = 0; k < tour.length; k++) {
      const city = tour[k]!
      if (k === 0) ctx.moveTo(px(city), py(city))
      else ctx.lineTo(px(city), py(city))
    }
    ctx.closePath()
    ctx.strokeStyle = palette.subtle
    ctx.globalAlpha = 0.14
    ctx.lineWidth = 1
    ctx.stroke()
  }
  ctx.globalAlpha = 1

  const best = solver.bestTour
  if (best.length > 1) {
    ctx.beginPath()
    for (let k = 0; k < best.length; k++) {
      const city = best[k]!
      if (k === 0) ctx.moveTo(px(city), py(city))
      else ctx.lineTo(px(city), py(city))
    }
    ctx.closePath()
    ctx.strokeStyle = palette.ink
    ctx.lineWidth = 2.2
    ctx.stroke()
  }

  if (tours.value.length > 0) {
    const t = Math.min(1, Math.max(0, alpha))
    for (const tour of tours.value) {
      const position = t * (tour.length - 1)
      const from = Math.floor(position)
      const to = Math.min(tour.length - 1, from + 1)
      const ratio = position - from
      const a = cities[tour[from]!]!
      const b = cities[tour[to]!]!
      const x = area.x(a.x + (b.x - a.x) * ratio)
      const y = area.y(a.y + (b.y - a.y) * ratio)
      ctx.beginPath()
      ctx.arc(x, y, 3.2, 0, Math.PI * 2)
      ctx.fillStyle = palette.category.optimization
      ctx.fill()
    }
  }

  for (let i = 0; i < cities.length; i++) {
    ctx.beginPath()
    ctx.arc(px(i), py(i), i === 0 ? 5 : 4, 0, Math.PI * 2)
    ctx.fillStyle = i === 0 ? palette.brand : palette.ink
    ctx.fill()
    ctx.lineWidth = 1.5
    ctx.strokeStyle = palette.paper
    ctx.stroke()
  }
  ctx.fillStyle = palette.subtle
  ctx.font = '11px system-ui, sans-serif'
  ctx.fillText('起点', px(0) + 8, py(0) + 4)
  ctx.fillStyle = palette.muted
  ctx.fillText(`第 ${iteration.value} 代`, 12, 16)
}
</script>

<template>
  <VizFrame
    title="蚁群算法 · 信息素如何找到短路径"
    subtitle="14 个城市，每代所有蚂蚁各构造一圈；短路径获得更强的信息素"
    stage-label="蚁群算法路径动画"
    :narration="narration"
    :pseudocode="[
      '$\\tau \\leftarrow \\mathrm{const}$，$\\mathrm{best} \\leftarrow \\emptyset$',
      'for iteration in $1 \\dots I$:',
      '  for ant in $1 \\dots m$:',
      '    tour $\\leftarrow$ 按 $\\tau^{\\alpha} \\cdot \\eta^{\\beta}$ 的概率逐点构造',
      '    记录 tour 长度',
      '  $\\tau \\leftarrow (1-\\rho)\\tau$',
      '  在每只蚂蚁的边上加 $Q/L$',
      '  更新 best',
      '返回 best',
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
        class="h-[330px] w-full cursor-crosshair sm:h-[420px] lg:h-[460px]"
        role="img"
        aria-label="蚁群算法在 14 个城市上的路径动画：细线表示信息素强度，深色折线是当前最优路径，蓝色小点表示移动中的蚂蚁。"
      />
    </template>

    <template #legend>
      <span class="flex items-center gap-1.5">
        <span class="inline-block h-0.5 w-4 bg-ink" /> 当前最优路径
      </span>
      <span class="flex items-center gap-1.5">
        <span class="inline-block h-0.5 w-4" :style="{ background: 'var(--color-cat-opt)' }" /> 信息素
      </span>
      <span class="flex items-center gap-1.5">
        <span class="inline-block h-2 w-2 rounded-full bg-brand" /> 起点
      </span>
    </template>

    <template #params>
      <label class="block text-xs">
        <span class="flex justify-between text-ink-muted">
          <span>蚂蚁数 m</span><span class="num">{{ params.ants }}</span>
        </span>
        <input
          v-model.number="params.ants"
          type="range"
          min="6"
          max="24"
          step="2"
          class="mt-1 w-full accent-brand"
        />
      </label>
      <label class="block text-xs">
        <span class="flex justify-between text-ink-muted">
          <span>信息素权重 α</span><span class="num">{{ params.alpha.toFixed(1) }}</span>
        </span>
        <input
          v-model.number="params.alpha"
          type="range"
          min="0.4"
          max="3"
          step="0.1"
          class="mt-1 w-full accent-brand"
        />
      </label>
      <label class="block text-xs">
        <span class="flex justify-between text-ink-muted">
          <span>启发式权重 β</span><span class="num">{{ params.beta.toFixed(1) }}</span>
        </span>
        <input
          v-model.number="params.beta"
          type="range"
          min="0.5"
          max="6"
          step="0.5"
          class="mt-1 w-full accent-brand"
        />
      </label>
      <label class="block text-xs">
        <span class="flex justify-between text-ink-muted">
          <span>挥发率 ρ</span><span class="num">{{ params.rho.toFixed(2) }}</span>
        </span>
        <input
          v-model.number="params.rho"
          type="range"
          min="0.05"
          max="0.6"
          step="0.05"
          class="mt-1 w-full accent-brand"
        />
      </label>
    </template>
  </VizFrame>
</template>
