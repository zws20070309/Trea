<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import VizFrame from './VizFrame.vue'
import { readPalette } from './palette'
import { plotArea, useCanvasStage } from './useCanvasStage'
import { useSimLoop } from './useSimLoop'
import { AcoSolver, type AcoChoice, type AcoIteration } from '@/algorithms/aco'
import { makeCities, tourLength } from '@/algorithms/tsp'
import type { MetricItem } from './types'

const MAX_ITERATIONS = 40
const QUICK_GENERATIONS = [0, 1, 5, 7, 40]
const cities = makeCities(14, 20261201)

const params = reactive({
  ants: 12,
  alpha: 1,
  beta: 3,
  rho: 0.25,
})

function createSolver(): AcoSolver {
  return new AcoSolver(cities, {
    ants: params.ants,
    alpha: params.alpha,
    beta: params.beta,
    rho: params.rho,
    q: 120,
    seed: 20261201,
  })
}

let solver = createSolver()

const baseline = ref(solver.bestLength)
/** 每一代的完整记录：路线、抽样、信息素快照都在里面，回放时不再重算 */
const history = ref<AcoIteration[]>([])
/** 当前查看的代数；0 表示还没运行的第 0 代（最近邻基准） */
const generation = ref(0)
const selectedAnt = ref(0)
/** 当前查看的选边序号（0 开始）；等于 maxMicro 时显示整代 */
const microStep = ref(0)
const narration = ref(
  `14 个城市、${params.ants} 只蚂蚁。第 0 代只有最近邻基准 ${solver.bestLength.toFixed(3)}；点「播放」或「快进到第 40 代」，再回放第 0/1/5/7/40 代。`,
)
const codeLine = ref(0)

const palette = readPalette()
const frame = useSimLoop({
  step,
  draw,
  interval: 620,
})
const { playing, speed, done } = frame

const record = computed<AcoIteration | null>(() =>
  generation.value > 0 ? (history.value[generation.value - 1] ?? null) : null,
)
const tours = computed(() => record.value?.tours ?? [])
const starts = computed(() => record.value?.starts ?? [])
const choices = computed(() => record.value?.choices ?? [])
const currentBest = computed(() =>
  record.value ? Math.min(...record.value.lengths) : null,
)
const bestLength = computed(() => record.value?.bestLength ?? baseline.value)
const antTour = computed(() => tours.value[selectedAnt.value] ?? [])
const antChoices = computed(() =>
  choices.value.filter((choice) => choice.ant === selectedAnt.value),
)
const maxMicro = computed(() => Math.max(0, antChoices.value.length - 1))
const currentChoice = computed<AcoChoice | null>(() => {
  const list = antChoices.value
  if (!list.length) return null
  return list[Math.min(microStep.value, list.length - 1)] ?? null
})
const firstChoices = computed(() => antChoices.value.slice(0, 2))
/** 微步时只画已经选过的前缀；整代时把末城回到起点的那一段也画上 */
const visibleTour = computed(() => {
  const tour = antTour.value
  if (!tour.length) return []
  if (microStep.value >= maxMicro.value) return tour
  return tour.slice(0, Math.min(tour.length, microStep.value + 2))
})
const generationOptions = computed(() => [0, ...history.value.map((item) => item.iteration)])

const metrics = computed<MetricItem[]>(() => [
  { label: '迭代', value: `${generation.value} / ${MAX_ITERATIONS}` },
  { label: '历史最优', value: bestLength.value.toFixed(3) },
  { label: '本代最短', value: currentBest.value === null ? '未运行' : currentBest.value.toFixed(3) },
  { label: '最近邻基准', value: baseline.value.toFixed(3) },
  { label: '蚂蚁 / 城市', value: `${params.ants} / ${cities.length}` },
  {
    label: '微步',
    value: record.value ? `${Math.min(microStep.value + 1, Math.max(1, antChoices.value.length))} / ${antChoices.value.length}` : '—',
  },
])

function intervalText(choice: AcoChoice, index: number): string {
  const low = index > 0 ? (choice.cumulative[index - 1] ?? 0) : 0
  const high = choice.cumulative[index] ?? 0
  return `(${low.toFixed(3)}, ${high.toFixed(3)}]`
}

function choiceWeight(choice: AcoChoice, index: number): number {
  return choice.weights[index] ?? 0
}

function antLength(tour: number[]): number {
  return tour.length > 1 ? tourLength(tour, solver.dist) : 0
}

/** 查看某一代：0 代清空路线与抽样，其余代直接读历史快照 */
function viewGeneration(value: number): void {
  frame.pause()
  generation.value = Math.max(0, Math.min(Math.round(value), history.value.length))
  selectedAnt.value = Math.min(selectedAnt.value, Math.max(0, params.ants - 1))
  microStep.value = maxMicro.value
  done.value = generation.value >= MAX_ITERATIONS && history.value.length >= MAX_ITERATIONS
  const item = record.value
  codeLine.value = generation.value === 0 ? 0 : 3
  narration.value =
    generation.value === 0
      ? `第 0 代：信息素均匀，还没有抽样；基准是最近邻 ${baseline.value.toFixed(3)}。第 1 代起才有概率带。`
      : `回放第 ${generation.value} 代：${params.ants} 只蚂蚁从各自真实起点出发；本代最短 ${currentBest.value?.toFixed(3)}，历史最优 ${bestLength.value.toFixed(3)}${item?.improved ? '，刷新了最优路径' : ''}。用「微步」逐次核对选中蚂蚁的抽样值、累积区间与命中项。`
  frame.drawNow()
}

function step(): boolean {
  if (generation.value < history.value.length) {
    viewGeneration(generation.value + 1)
    return generation.value < MAX_ITERATIONS
  }
  if (history.value.length >= MAX_ITERATIONS) {
    narration.value = `已达到 ${MAX_ITERATIONS} 代上限。当前最优路径长度 ${bestLength.value.toFixed(3)}；可用「代」下拉回放第 0/1/5/7/40 代。`
    codeLine.value = 8
    return false
  }
  const item = solver.step()
  history.value.push(item)
  generation.value = item.iteration
  selectedAnt.value = Math.min(selectedAnt.value, Math.max(0, params.ants - 1))
  microStep.value = maxMicro.value
  codeLine.value = item.improved ? 7 : 6
  narration.value = `第 ${item.iteration} 代：${params.ants} 只蚂蚁按 τ^α·η^β 选边；本代最短 ${Math.min(...item.lengths).toFixed(3)}，历史最优 ${item.bestLength.toFixed(3)}${item.improved ? '，刷新了最优路径' : ''}。选中蚂蚁的路线闭合回起点，微步可查看每一次抽样的 u 与累积区间。`
  return item.iteration < MAX_ITERATIONS
}

/** 一次性算到第 40 代，保证 0/1/5/7/40 都能从历史记录回放 */
function fastForward(): void {
  frame.pause()
  if (history.value.length < MAX_ITERATIONS) {
    const produced: AcoIteration[] = []
    while (solver.iteration < MAX_ITERATIONS) produced.push(solver.step())
    history.value = [...history.value, ...produced]
  }
  generation.value = Math.min(MAX_ITERATIONS, history.value.length)
  selectedAnt.value = Math.min(selectedAnt.value, Math.max(0, params.ants - 1))
  microStep.value = maxMicro.value
  codeLine.value = 8
  done.value = generation.value >= MAX_ITERATIONS
  narration.value = `已快进到第 ${generation.value} 代，历史最优 ${bestLength.value.toFixed(3)}。现在从「代」下拉选 0/1/5/7/40，再用「微步」逐次核对选定蚂蚁的抽样；整代与微步读的是同一份记录。`
  frame.drawNow()
}

function reset(): void {
  frame.pause()
  solver = createSolver()
  baseline.value = solver.bestLength
  history.value = []
  generation.value = 0
  selectedAnt.value = 0
  microStep.value = 0
  codeLine.value = 0
  done.value = false
  narration.value = `14 个城市、${params.ants} 只蚂蚁。第 0 代只有最近邻基准 ${solver.bestLength.toFixed(3)}；点「播放」或「快进到第 40 代」，再回放第 0/1/5/7/40 代。`
  frame.drawNow()
}

watch(
  params,
  () => {
    reset()
  },
  { deep: true },
)

watch(selectedAnt, () => {
  microStep.value = maxMicro.value
  frame.drawNow()
})

watch(microStep, () => frame.drawNow())

function toggle(): void {
  if (done.value) reset()
  frame.toggle()
}

function setSpeed(value: number): void {
  speed.value = value
}

const { bindCanvas, context, size } = useCanvasStage(draw)

function strokeTour(
  ctx: CanvasRenderingContext2D,
  tour: number[],
  px: (index: number) => number,
  py: (index: number) => number,
  color: string,
  width: number,
  alpha: number,
  closed: boolean,
): void {
  if (tour.length < 2) return
  ctx.beginPath()
  tour.forEach((city, index) => {
    if (index === 0) ctx.moveTo(px(city), py(city))
    else ctx.lineTo(px(city), py(city))
  })
  if (closed) ctx.closePath()
  ctx.globalAlpha = alpha
  ctx.strokeStyle = color
  ctx.lineWidth = width
  ctx.stroke()
  ctx.globalAlpha = 1
}

/** 底部两条概率带：段宽 ∝ 权重，竖线是真实抽样 u，命中段单独高亮 */
function drawBands(
  ctx: CanvasRenderingContext2D,
  stage: { width: number; height: number },
  item: AcoIteration | null,
): void {
  if (!item) return
  const left = 14
  const barWidth = stage.width - 28
  ctx.textAlign = 'left'
  firstChoices.value.forEach((choice, index) => {
    const top = stage.height - 104 + index * 48
    ctx.fillStyle = palette.subtle
    ctx.font = '9px system-ui, sans-serif'
    const picked = choice.picked >= 0 ? choice.picked + 1 : '—'
    ctx.fillText(
      `第 ${choice.step + 1} 次选边 @城市 ${choice.from + 1} · u=${choice.u.toFixed(2)} · Σw=${choice.total.toFixed(2)} · 命中 ${picked}`,
      left,
      top + 9,
    )
    const barTop = top + 14
    const barHeight = 14
    if (choice.total <= 0) {
      ctx.fillStyle = palette.paper3
      ctx.fillRect(left, barTop, barWidth, barHeight)
      ctx.strokeStyle = palette.line
      ctx.strokeRect(left, barTop, barWidth, barHeight)
      return
    }
    let cursor = left
    choice.candidates.forEach((candidate, position) => {
      const width = (choiceWeight(choice, position) / choice.total) * barWidth
      const hit = candidate === choice.picked
      ctx.fillStyle = hit ? palette.brand : palette.series[position % palette.series.length]!
      ctx.globalAlpha = hit ? 0.9 : 0.32
      ctx.fillRect(cursor, barTop, Math.max(0, width), barHeight)
      ctx.globalAlpha = 1
      ctx.strokeStyle = palette.paper
      ctx.lineWidth = 1
      ctx.strokeRect(cursor, barTop, Math.max(0, width), barHeight)
      if (width > 20) {
        ctx.fillStyle = hit ? palette.paper : palette.ink
        ctx.font = '9px system-ui, sans-serif'
        ctx.textAlign = 'center'
        ctx.fillText(String(candidate + 1), cursor + width / 2, barTop + 10)
        ctx.textAlign = 'left'
      }
      cursor += width
    })
    const markerX = left + (choice.u / Math.max(1e-9, choice.total)) * barWidth
    ctx.beginPath()
    ctx.moveTo(markerX, barTop - 2)
    ctx.lineTo(markerX, barTop + barHeight + 2)
    ctx.strokeStyle = palette.danger
    ctx.lineWidth = 1.6
    ctx.stroke()
    ctx.fillStyle = palette.danger
    ctx.font = '9px system-ui, sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText('u', markerX, barTop + barHeight + 10)
    ctx.textAlign = 'left'
  })
}

function draw(alpha: number): void {
  const ctx = context()
  const stage = size()
  if (!ctx || stage.width === 0) return

  ctx.clearRect(0, 0, stage.width, stage.height)
  ctx.fillStyle = palette.paper
  ctx.fillRect(0, 0, stage.width, stage.height)

  const item = record.value
  const area = plotArea(stage, { top: 18, right: 18, bottom: item ? 118 : 18, left: 18 })
  const px = (index: number): number => area.x(cities[index]!.x)
  const py = (index: number): number => area.y(cities[index]!.y)

  // 回放历史代时必须用该代自己的信息素快照，而不是最新一代的浓度
  const pheromone = item?.pheromone ?? solver.initialPheromone
  let maxPheromone = 0
  for (let i = 0; i < cities.length; i++) {
    for (let j = i + 1; j < cities.length; j++) {
      maxPheromone = Math.max(maxPheromone, pheromone[i]![j]!)
    }
  }

  ctx.lineCap = 'round'
  for (let i = 0; i < cities.length; i++) {
    for (let j = i + 1; j < cities.length; j++) {
      const strength = maxPheromone > 0 ? (pheromone[i]![j]! / maxPheromone) ** 0.55 : 0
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
  ctx.globalAlpha = 1

  for (const tour of tours.value) {
    strokeTour(ctx, tour, px, py, palette.subtle, 1, 0.14, true)
  }

  if (antTour.value.length > 1) {
    strokeTour(ctx, antTour.value, px, py, palette.category.optimization, 1.2, 0.3, true)
  }

  // 本次分岔：从当前城市出发的所有候选边，权重越大越粗；命中边单独高亮
  const choice = currentChoice.value
  if (choice) {
    for (let index = 0; index < choice.candidates.length; index++) {
      const candidate = choice.candidates[index]!
      const ratio = choice.total > 0 ? choiceWeight(choice, index) / choice.total : 0
      const hit = candidate === choice.picked
      ctx.beginPath()
      ctx.moveTo(px(choice.from), py(choice.from))
      ctx.lineTo(px(candidate), py(candidate))
      ctx.strokeStyle = hit ? palette.brand : palette.category.optimization
      ctx.globalAlpha = hit ? 0.95 : 0.16 + ratio * 0.4
      ctx.lineWidth = hit ? 2.8 : 0.8 + ratio * 2
      ctx.stroke()
    }
    ctx.globalAlpha = 1
    ctx.beginPath()
    ctx.arc(px(choice.from), py(choice.from), 6, 0, Math.PI * 2)
    ctx.strokeStyle = palette.brand
    ctx.lineWidth = 1.8
    ctx.stroke()
  }

  // 微步时只画已选前缀；整代时画出闭合回程
  const closed = microStep.value >= maxMicro.value
  strokeTour(ctx, visibleTour.value, px, py, palette.brand, 2.4, 0.95, closed)

  if (antTour.value.length > 1) {
    strokeTour(ctx, solver.bestTour, px, py, palette.ink, 2.2, 1, true)
  }

  const moving = visibleTour.value
  if (moving.length > 1) {
    const drawAnt = (tour: number[], position: number): void => {
      const fromIndex = Math.floor(position) % tour.length
      const toIndex = (fromIndex + 1) % tour.length
      const ratio = position - Math.floor(position)
      const a = cities[tour[fromIndex]!]!
      const b = cities[tour[toIndex]!]!
      ctx.beginPath()
      ctx.arc(
        area.x(a.x + (b.x - a.x) * ratio),
        area.y(a.y + (b.y - a.y) * ratio),
        3.2,
        0,
        Math.PI * 2,
      )
      ctx.fillStyle = palette.category.optimization
      ctx.fill()
    }
    if (microStep.value < maxMicro.value) {
      // 微步：只让选中蚂蚁沿已走前缀前进，不按点序号匀速
      drawAnt(moving, Math.min(1, Math.max(0, alpha)) * (moving.length - 1))
    } else {
      for (const tour of tours.value) {
        drawAnt(tour, Math.min(1, Math.max(0, alpha)) * tour.length)
      }
    }
  }

  for (let i = 0; i < cities.length; i++) {
    ctx.beginPath()
    ctx.arc(px(i), py(i), 4, 0, Math.PI * 2)
    ctx.fillStyle = palette.ink
    ctx.fill()
    ctx.lineWidth = 1.5
    ctx.strokeStyle = palette.paper
    ctx.stroke()
  }

  const start = starts.value[selectedAnt.value]
  if (start !== undefined) {
    ctx.beginPath()
    ctx.arc(px(start), py(start), 8, 0, Math.PI * 2)
    ctx.strokeStyle = palette.brand
    ctx.lineWidth = 2
    ctx.stroke()
    ctx.fillStyle = palette.brand
    ctx.font = '11px system-ui, sans-serif'
    ctx.fillText(`蚂蚁 ${selectedAnt.value + 1} 起点`, px(start) + 10, py(start) - 8)
  }

  ctx.fillStyle = palette.muted
  ctx.font = '11px system-ui, sans-serif'
  ctx.fillText(
    generation.value === 0
      ? `第 0 代 · 最近邻基准 ${baseline.value.toFixed(3)} · 尚未抽样`
      : `第 ${generation.value} 代 · 选中蚂蚁 ${selectedAnt.value + 1} · 路线长度 ${antLength(antTour.value).toFixed(3)}`,
    12,
    16,
  )

  drawBands(ctx, stage, item)
}
</script>

<template>
  <VizFrame
    title="蚁群算法 · 信息素如何找到短路径"
    subtitle="首帧是最近邻基准；每代所有蚂蚁各构造一圈，路线闭合回起点。选中蚂蚁后可微步查看每次选边的概率带、累积区间与命中项"
    stage-label="蚁群算法路径动画"
    :narration="narration"
    :pseudocode="[
      '$\\tau \\leftarrow \\mathrm{const}$，$\\mathrm{best} \\leftarrow \\mathrm{NN}$（最近邻基准）',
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
        aria-label="蚁群算法在 14 个城市上的路径动画：细线表示信息素强度，深色折线是当前最优路径，橙色小点表示沿闭合路线移动的蚂蚁，蓝色圆圈是选中蚂蚁的真实起点；底部两条概率带显示抽样 u、累积区间和命中项。"
      />

      <div class="mt-3 rounded border border-line bg-paper-2 px-3 py-2 text-[11px] leading-relaxed text-ink-muted">
        <p class="text-xs font-medium text-ink">
          第 {{ generation }} 代 · 蚂蚁 {{ selectedAnt + 1 }} 的抽样记录
        </p>
        <template v-if="record">
          <p class="num mt-1">
            起点城市 {{ (starts[selectedAnt] ?? 0) + 1 }}；当前查看第
            {{ Math.min(microStep + 1, Math.max(1, antChoices.length)) }} / {{ antChoices.length }} 次选边；
            路线长度 {{ antLength(antTour).toFixed(3) }}
          </p>
          <p v-if="currentChoice" class="num mt-1">
            当前城市 {{ currentChoice.from + 1 }}：u = {{ currentChoice.u.toFixed(3) }}，
            Σw = {{ currentChoice.total.toFixed(3) }}，命中城市
            {{ currentChoice.picked >= 0 ? currentChoice.picked + 1 : '—' }}
          </p>
          <div v-if="currentChoice" class="num mt-1 grid gap-x-4 gap-y-0.5 sm:grid-cols-2">
            <p
              v-for="(candidate, index) in currentChoice.candidates"
              :key="candidate"
              :class="candidate === currentChoice.picked ? 'text-brand' : ''"
            >
              城市 {{ candidate + 1 }}：w = {{ choiceWeight(currentChoice, index).toFixed(3) }}，
              区间 {{ intervalText(currentChoice, index) }}
              {{ candidate === currentChoice.picked ? '← 命中' : '' }}
            </p>
          </div>
          <p class="mt-1">
            前两次选边的真实抽样：
            <span v-for="(choice, index) in firstChoices" :key="choice.step">
              {{ index ? '；' : '' }}第 {{ choice.step + 1 }} 次 u = {{ choice.u.toFixed(3) }}，Σw =
              {{ choice.total.toFixed(3) }}，命中 {{ choice.picked + 1 }}
            </span>
          </p>
          <p class="mt-1">
            整代回放与微步共用这一份记录；路线末城还要回到起点，所以闭合回程会多走一段。
          </p>
        </template>
        <p v-else class="mt-1 text-ink-subtle">
          第 0 代只有最近邻基准，还没有概率抽样。先播放一代或点「快进到第 40 代」，再用「代」下拉回放。
        </p>
      </div>
    </template>

    <template #legend>
      <span class="flex items-center gap-1.5">
        <span class="inline-block h-0.5 w-4 bg-ink" /> 当前最优路径
      </span>
      <span class="flex items-center gap-1.5">
        <span class="inline-block h-0.5 w-4" :style="{ background: 'var(--color-cat-opt)' }" /> 信息素 / 候选边
      </span>
      <span class="flex items-center gap-1.5">
        <span class="inline-block h-2 w-2 rounded-full bg-brand" /> 选中蚂蚁的起点与命中边
      </span>
      <span class="flex items-center gap-1.5">
        <span class="inline-block h-2.5 w-0.5 bg-danger" /> 抽样值 u
      </span>
      <span>概率带段宽与权重成正比，蓝色命中段就是 u 落进的累积区间</span>
    </template>

    <template #params>
      <label class="block text-xs">
        <span class="text-ink-muted">代（回放）</span>
        <select
          class="mt-1 min-h-11 w-full rounded border border-line-strong bg-paper px-2 text-xs"
          :value="generation"
          @change="viewGeneration(Number(($event.target as HTMLSelectElement).value))"
        >
          <option v-for="option in generationOptions" :key="option" :value="option">
            第 {{ option }} 代{{ option === 0 ? '（最近邻基准）' : '' }}
          </option>
        </select>
      </label>
      <button
        type="button"
        class="inline-flex min-h-9 w-full items-center justify-center rounded border border-line-strong px-3 text-xs text-ink transition-colors duration-150 hover:bg-paper-3"
        @click="fastForward"
      >
        快进到第 40 代
      </button>
      <div class="grid grid-cols-5 gap-1">
        <button
          v-for="target in QUICK_GENERATIONS"
          :key="target"
          type="button"
          class="inline-flex min-h-9 items-center justify-center rounded border border-line-strong px-1 text-[11px] transition-colors duration-150 hover:bg-paper-3 disabled:cursor-not-allowed disabled:opacity-40"
          :disabled="target > history.length"
          @click="viewGeneration(target)"
        >
          {{ target }} 代
        </button>
      </div>
      <label class="block text-xs">
        <span class="text-ink-muted">查看蚂蚁</span>
        <select
          v-model.number="selectedAnt"
          class="mt-1 min-h-11 w-full rounded border border-line-strong bg-paper px-2 text-xs"
        >
          <option v-for="index in params.ants" :key="index" :value="index - 1">蚂蚁 {{ index }}</option>
        </select>
      </label>
      <label v-if="record" class="block text-xs">
        <span class="flex justify-between text-ink-muted">
          <span>微步：第几次选边</span>
          <span class="num">{{ Math.min(microStep + 1, Math.max(1, antChoices.length)) }} / {{ antChoices.length }}</span>
        </span>
        <input
          v-model.number="microStep"
          type="range"
          min="0"
          :max="maxMicro"
          step="1"
          class="mt-1 w-full accent-brand"
        />
        <button
          type="button"
          class="mt-1 inline-flex min-h-9 w-full items-center justify-center rounded border border-line-strong px-3 text-xs text-ink transition-colors duration-150 hover:bg-paper-3"
          @click="microStep = maxMicro"
        >
          显示整代路线
        </button>
      </label>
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
      <p class="text-[11px] leading-relaxed text-ink-subtle">
        第 0 代的浓度是均匀初值；每一代先用 (1−ρ) 挥发，再按 Q/L 沉积。历史代回放使用该代自己的信息素快照，
        不会串到最新一代。
      </p>
    </template>
  </VizFrame>
</template>
