<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import VizFrame from './VizFrame.vue'
import { readPalette } from './palette'
import { plotArea, useCanvasStage } from './useCanvasStage'
import { useSimLoop } from './useSimLoop'
import { GeneticTsp } from '@/algorithms/ga'
import { makeCities } from '@/algorithms/tsp'
import type { MetricItem } from './types'

const MAX_GENERATIONS = 60
const cities = makeCities(13, 20261203)
const palette = readPalette()
const params = reactive({ population: 24, mutation: 0.28 })

function createSolver(): GeneticTsp {
  return new GeneticTsp(cities, {
    population: params.population,
    mutation: params.mutation,
    seed: 20261203,
  })
}

let solver = createSolver()
const generation = ref(0)
const bestLength = ref(solver.bestLength)
const averageLength = ref(solver.bestLength)
const deviation = ref(0)
const parentA = ref<number[]>([])
const parentB = ref<number[]>([])
const child = ref<number[]>([])
const bestHistory = ref<number[]>([solver.bestLength])
const averageHistory = ref<number[]>([solver.bestLength])
const narration = ref(
  '初始种群是一群随机路线。每一代用锦标赛选出父母，做顺序交叉与小概率变异，再保留最优秀的个体。',
)
const codeLine = ref(0)

const frame = useSimLoop({ step, draw, interval: 300 })
const { playing, speed, done } = frame

const metrics = computed<MetricItem[]>(() => [
  { label: '代', value: `${generation.value} / ${MAX_GENERATIONS}` },
  { label: '最优长度', value: bestLength.value.toFixed(3) },
  { label: '平均长度', value: averageLength.value.toFixed(3) },
  { label: '种群标准差', value: deviation.value.toFixed(3) },
])

function step(): boolean {
  if (generation.value >= MAX_GENERATIONS) {
    narration.value = `达到 ${MAX_GENERATIONS} 代上限。最优路线长度 ${bestLength.value.toFixed(3)}；继续迭代可能只剩很小的改进。`
    codeLine.value = 7
    return false
  }
  const result = solver.step()
  generation.value = result.generation
  bestLength.value = result.bestLength
  averageLength.value = result.averageLength
  deviation.value = result.deviation
  parentA.value = result.parentA
  parentB.value = result.parentB
  child.value = result.child
  bestHistory.value = [...bestHistory.value.slice(-179), result.bestLength]
  averageHistory.value = [...averageHistory.value.slice(-179), result.averageLength]
  // 一代内依次完成选择、交叉、变异与替换；未刷新最优时停在交叉产生子代一步，刷新时停在精英替换
  codeLine.value = result.improved ? 6 : 4
  narration.value = `第 ${result.generation} 代：两位父代长度 ${tourText(result.parentA)}、${tourText(result.parentB)}；顺序交叉并以概率 ${params.mutation.toFixed(2)} 变异得到子代 ${tourText(result.child)}。本代最优 ${result.bestLength.toFixed(3)}${result.improved ? '，刷新历史最优' : ''}；种群标准差 ${result.deviation.toFixed(3)}。`
  return result.generation < MAX_GENERATIONS
}

function tourText(tour: number[]): string {
  // 只用于旁白中的长度，不打印整条路径
  let total = 0
  for (let index = 0; index < tour.length; index++) {
    const from = tour[index]!
    const to = tour[(index + 1) % tour.length]!
    total += solver.dist[from]![to]!
  }
  return total.toFixed(2)
}

function reset(): void {
  frame.pause()
  solver = createSolver()
  generation.value = 0
  bestLength.value = solver.bestLength
  averageLength.value = solver.bestLength
  deviation.value = 0
  parentA.value = []
  parentB.value = []
  child.value = []
  bestHistory.value = [solver.bestLength]
  averageHistory.value = [solver.bestLength]
  codeLine.value = 0
  done.value = false
  narration.value =
    '初始种群是一群随机路线。每一代用锦标赛选出父母，做顺序交叉与小概率变异，再保留最优秀的个体。'
  frame.drawNow()
}

watch(params, reset, { deep: true })

function toggle(): void {
  if (done.value) reset()
  frame.toggle()
}

function setSpeed(value: number): void {
  speed.value = value
}

const { bindCanvas, context, size } = useCanvasStage(draw)

function drawTour(
  ctx: CanvasRenderingContext2D,
  tour: number[],
  px: (index: number) => number,
  py: (index: number) => number,
  color: string,
  width: number,
  alpha: number,
  dash: number[] = [],
): void {
  if (tour.length < 2) return
  ctx.beginPath()
  tour.forEach((city, index) => {
    if (index === 0) ctx.moveTo(px(city), py(city))
    else ctx.lineTo(px(city), py(city))
  })
  ctx.closePath()
  ctx.globalAlpha = alpha
  ctx.strokeStyle = color
  ctx.lineWidth = width
  ctx.setLineDash(dash)
  ctx.stroke()
  ctx.setLineDash([])
  ctx.globalAlpha = 1
}

function draw(alpha: number): void {
  const ctx = context()
  const stage = size()
  if (!ctx || stage.width === 0) return

  ctx.clearRect(0, 0, stage.width, stage.height)
  ctx.fillStyle = palette.paper
  ctx.fillRect(0, 0, stage.width, stage.height)

  const area = plotArea(stage, { top: 20, right: 20, bottom: 66, left: 20 })
  const px = (index: number): number => area.x(cities[index]!.x)
  const py = (index: number): number => area.y(cities[index]!.y)

  drawTour(ctx, parentA.value, px, py, palette.series[0]!, 1.2, 0.35)
  drawTour(ctx, parentB.value, px, py, palette.series[1]!, 1.2, 0.35)
  drawTour(ctx, child.value, px, py, palette.series[2]!, 1.4, 0.45, [4, 3])
  drawTour(ctx, solver.bestTour, px, py, palette.ink, 2.4, 1)

  const best = solver.bestTour
  if (best.length > 1) {
    const position = Math.min(1, Math.max(0, alpha)) * (best.length - 1)
    const from = Math.floor(position)
    const to = Math.min(best.length - 1, from + 1)
    const ratio = position - from
    const a = cities[best[from]!]!
    const b = cities[best[to]!]!
    ctx.beginPath()
    ctx.arc(area.x(a.x + (b.x - a.x) * ratio), area.y(a.y + (b.y - a.y) * ratio), 3.4, 0, Math.PI * 2)
    ctx.fillStyle = palette.category.optimization
    ctx.fill()
  }

  for (let index = 0; index < cities.length; index++) {
    ctx.beginPath()
    ctx.arc(px(index), py(index), index === 0 ? 4.6 : 3.6, 0, Math.PI * 2)
    ctx.fillStyle = index === 0 ? palette.brand : palette.ink
    ctx.fill()
    ctx.strokeStyle = palette.paper
    ctx.lineWidth = 1.4
    ctx.stroke()
  }

  ctx.fillStyle = palette.muted
  ctx.font = '11px system-ui, sans-serif'
  ctx.fillText(`第 ${generation.value} 代`, 12, 16)

  const sparkX = 20
  const sparkY = stage.height - 46
  const sparkWidth = stage.width - 40
  const sparkHeight = 28
  ctx.strokeStyle = palette.line
  ctx.lineWidth = 1
  ctx.strokeRect(sparkX, sparkY, sparkWidth, sparkHeight)

  const all = [...bestHistory.value, ...averageHistory.value]
  if (all.length > 1) {
    let low = Math.min(...all)
    let high = Math.max(...all)
    if (high - low < 1e-9) {
      high += 1
      low -= 1
    }
    const drawLine = (values: number[], color: string): void => {
      ctx.beginPath()
      values.forEach((value, index) => {
        const x = sparkX + (index / Math.max(1, values.length - 1)) * sparkWidth
        const y = sparkY + sparkHeight - ((value - low) / (high - low)) * sparkHeight
        if (index === 0) ctx.moveTo(x, y)
        else ctx.lineTo(x, y)
      })
      ctx.strokeStyle = color
      ctx.lineWidth = 1.4
      ctx.stroke()
    }
    drawLine(averageHistory.value, palette.lineStrong)
    drawLine(bestHistory.value, palette.category.optimization)
  }
  ctx.fillStyle = palette.subtle
  ctx.font = '10px system-ui, sans-serif'
  ctx.fillText('最优 / 平均长度', sparkX + 4, sparkY - 4)
}
</script>

<template>
  <VizFrame
    title="遗传算法 · 一群路线怎么越变越短"
    subtitle="深色是历史最优，蓝/橙是两位父代，绿虚线是交叉变异后的子代"
    stage-label="遗传算法路径动画"
    :narration="narration"
    :pseudocode="[
      '$P \\leftarrow$ 随机初始化 $N$ 个个体',
      'for generation in $1 \\dots G$:',
      '  $F \\leftarrow$ 计算每个个体的适应度',
      '  $parents \\leftarrow$ 轮盘赌或锦标赛选择',
      '  $children \\leftarrow \\operatorname{crossover}(parents)$',
      '  $children \\leftarrow \\operatorname{mutate}(children)$',
      '  $P \\leftarrow$ 精英保留 $+$ $children$',
      '返回历史最优个体',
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
        aria-label="遗传算法在 13 个城市上的路径动画：随机路线经过选择、交叉和变异逐代变短，底部是最优与平均长度曲线。"
      />
    </template>

    <template #legend>
      <span class="flex items-center gap-1.5"><span class="inline-block h-0.5 w-4 bg-ink" /> 历史最优</span>
      <span class="flex items-center gap-1.5"><span class="inline-block h-0.5 w-4" :style="{ background: 'var(--color-s1)' }" /> 父代 A</span>
      <span class="flex items-center gap-1.5"><span class="inline-block h-0.5 w-4" :style="{ background: 'var(--color-s2)' }" /> 父代 B</span>
      <span class="flex items-center gap-1.5"><span class="inline-block h-0.5 w-4 border-t border-dashed" :style="{ borderColor: 'var(--color-s3)' }" /> 子代</span>
    </template>

    <template #params>
      <label class="block text-xs">
        <span class="flex justify-between text-ink-muted">
          <span>种群规模 N</span><span class="num">{{ params.population }}</span>
        </span>
        <input v-model.number="params.population" type="range" min="12" max="40" step="4" class="mt-1 w-full accent-brand" />
      </label>
      <label class="block text-xs">
        <span class="flex justify-between text-ink-muted">
          <span>变异概率</span><span class="num">{{ params.mutation.toFixed(2) }}</span>
        </span>
        <input v-model.number="params.mutation" type="range" min="0.05" max="0.6" step="0.05" class="mt-1 w-full accent-brand" />
      </label>
      <p class="text-[11px] leading-relaxed text-ink-subtle">
        交叉用顺序交叉（OX），变异交换两个城市；每代保留最优的 10% 作为精英。
      </p>
    </template>
  </VizFrame>
</template>
