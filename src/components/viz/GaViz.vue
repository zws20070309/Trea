<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import VizFrame from './VizFrame.vue'
import { readPalette } from './palette'
import { plotArea, useCanvasStage } from './useCanvasStage'
import { useSimLoop } from './useSimLoop'
import { GeneticTsp, type GaChildRecord } from '@/algorithms/ga'
import { makeCities, tourLength } from '@/algorithms/tsp'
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

/** 第 0 代也要用真实种群统计：最优、均值、标准差都从当前个体长度算出 */
function statsOf(target: GeneticTsp): { best: number; average: number; deviation: number } {
  const lengths = target.population.map((tour) => tourLength(tour, target.dist))
  const average = lengths.reduce((sum, value) => sum + value, 0) / Math.max(1, lengths.length)
  const variance =
    lengths.reduce((sum, value) => sum + (value - average) ** 2, 0) / Math.max(1, lengths.length)
  return { best: Math.min(...lengths), average, deviation: Math.sqrt(variance) }
}

const initialStats = statsOf(solver)
const generation = ref(0)
const bestLength = ref(initialStats.best)
const averageLength = ref(initialStats.average)
const deviation = ref(initialStats.deviation)
const initialBest = ref(initialStats.best)
/** 本代所有交叉子代的来源记录；选择其中一个，就能逐项核对交叉与变异 */
const records = ref<GaChildRecord[]>([])
const selectedChild = ref(0)
const eliteCount = ref(0)
const shown = computed(() => records.value[selectedChild.value] ?? null)
const bestHistory = ref<number[]>([initialStats.best])
const averageHistory = ref<number[]>([initialStats.average])
const narration = ref(
  '初始种群是一群随机路线。第 0 代的最优、均值与标准差都按这些真实个体计算，曲线从真实均值开始。每一代用锦标赛选出父母，做顺序交叉与小概率变异，再保留最优秀的个体。',
)
const codeLine = ref(0)

const frame = useSimLoop({ step, draw, interval: 300 })
const { playing, speed, done } = frame

const metrics = computed<MetricItem[]>(() => [
  { label: '代', value: `${generation.value} / ${MAX_GENERATIONS}` },
  { label: '最优长度', value: bestLength.value.toFixed(3) },
  { label: '平均长度', value: averageLength.value.toFixed(3) },
  { label: '种群标准差', value: deviation.value.toFixed(3) },
  { label: '第 0 代最优（固定种子）', value: initialBest.value.toFixed(3) },
  {
    label: '所看子代名次',
    value: shown.value ? `${shown.value.rank} / ${params.population}` : '—',
  },
])

/** 选择子代后重画画布；画布与面板都读同一条记录 */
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
  records.value = result.children
  eliteCount.value = result.eliteCount
  selectedChild.value = Math.min(selectedChild.value, Math.max(0, records.value.length - 1))
  bestHistory.value = [...bestHistory.value.slice(-179), result.bestLength]
  averageHistory.value = [...averageHistory.value.slice(-179), result.averageLength]
  // 一代内依次完成选择、交叉、变异与替换；未刷新最优时停在交叉产生子代一步，刷新时停在精英替换
  codeLine.value = result.improved ? 6 : 4
  const record = records.value[selectedChild.value] ?? result.children[0]
  const detail = record
    ? `查看的子代在本代排第 ${record.rank}：保留父代 A 的第 ${record.keptStart + 1}～${record.keptEnd + 1} 位，其余按 B 的顺序补 ${record.fillOrder.length} 个城市${record.mutation ? `，并交换第 ${record.mutation.first + 1}、${record.mutation.second + 1} 位` : '，本子代未变异'}。`
    : '本代没有交叉子代记录（种群全部由精英复制）。'
  narration.value = `第 ${result.generation} 代：${result.eliteCount} 个精英直接保留，${result.children.length} 个交叉子代由锦标赛双亲产生。${detail} 本代最优 ${result.bestLength.toFixed(3)}${result.improved ? '，刷新历史最优' : ''}；种群标准差 ${result.deviation.toFixed(3)}。`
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
  const stats = statsOf(solver)
  generation.value = 0
  bestLength.value = stats.best
  averageLength.value = stats.average
  deviation.value = stats.deviation
  initialBest.value = stats.best
  records.value = []
  selectedChild.value = 0
  eliteCount.value = 0
  bestHistory.value = [stats.best]
  averageHistory.value = [stats.average]
  codeLine.value = 0
  done.value = false
  narration.value =
    '初始种群是一群随机路线。第 0 代的最优、均值与标准差都按这些真实个体计算，曲线从真实均值开始。每一代用锦标赛选出父母，做顺序交叉与小概率变异，再保留最优秀的个体。'
  frame.drawNow()
}

watch(params, reset, { deep: true })
watch(selectedChild, () => frame.drawNow())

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

function lengthText(tour: number[]): string {
  return tour.length >= 2 ? tourText(tour) : '—'
}

/** 画布与面板统一用 1 开始的编号，避免读者在「下标 0」和「第 1 位」之间换算 */
function cityAt(tour: number[], index: number): number {
  return (tour[index] ?? 0) + 1
}

function cityList(tour: number[]): string {
  return tour.map((city) => city + 1).join(' → ')
}

function drawTourSegment(
  ctx: CanvasRenderingContext2D,
  tour: number[],
  start: number,
  end: number,
  px: (index: number) => number,
  py: (index: number) => number,
  color: string,
  width: number,
  alpha: number,
): void {
  if (tour.length < 2 || start > end) return
  ctx.beginPath()
  for (let index = start; index <= end; index++) {
    const city = tour[index]!
    if (index === start) ctx.moveTo(px(city), py(city))
    else ctx.lineTo(px(city), py(city))
  }
  ctx.globalAlpha = alpha
  ctx.strokeStyle = color
  ctx.lineWidth = width
  ctx.stroke()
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
  const record = shown.value

  drawTour(ctx, record?.parentA ?? [], px, py, palette.series[0]!, 1.2, 0.35)
  drawTour(ctx, record?.parentB ?? [], px, py, palette.series[1]!, 1.2, 0.35)
  if (record) {
    drawTour(ctx, record.child, px, py, palette.series[2]!, 1.4, 0.45, [4, 3])
    // 保留片段单独加粗；其余位置是父代 B 的补全结果
    drawTourSegment(
      ctx,
      record.child,
      record.keptStart,
      record.keptEnd,
      px,
      py,
      palette.win,
      3.8,
      0.95,
    )
    if (record.mutation) {
      const firstCity = record.child[record.mutation.first]!
      const secondCity = record.child[record.mutation.second]!
      ctx.beginPath()
      ctx.moveTo(px(firstCity), py(firstCity))
      ctx.lineTo(px(secondCity), py(secondCity))
      ctx.strokeStyle = palette.danger
      ctx.lineWidth = 1.4
      ctx.setLineDash([2, 2])
      ctx.stroke()
      ctx.setLineDash([])
      for (const city of [firstCity, secondCity]) {
        ctx.beginPath()
        ctx.arc(px(city), py(city), 7, 0, Math.PI * 2)
        ctx.strokeStyle = palette.danger
        ctx.lineWidth = 1.6
        ctx.stroke()
      }
      ctx.fillStyle = palette.danger
      ctx.font = '10px system-ui, sans-serif'
      ctx.fillText(
        `变异交换 ${firstCity + 1} ↔ ${secondCity + 1}`,
        px(firstCity) + 9,
        py(firstCity) + 13,
      )
    }
  }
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
  ctx.fillText(
    record
      ? `第 ${generation.value} 代 · 子代排名 ${record.rank}/${params.population} · 长度 ${record.childLength.toFixed(2)}`
      : `第 ${generation.value} 代 · 初始种群（固定种子）`,
    12,
    16,
  )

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
    subtitle="深色是历史最优，蓝/橙是两位父代，绿虚线是选中的子代；粗绿段是保留自父代 A 的片段，红圈是变异交换的两个位置"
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
        aria-label="遗传算法在 13 个城市上的路径动画：随机路线经过选择、交叉和变异逐代变短，底部是最优与平均长度曲线；当前选中子代的保留片段加粗，变异交换位置用红色圆圈标出。"
      />

      <div class="mt-3 rounded border border-line bg-paper-2 px-3 py-2 text-[11px] leading-relaxed text-ink-muted">
        <p class="text-xs font-medium text-ink">单个子代的来源（第 {{ generation }} 代）</p>
        <template v-if="shown">
          <p class="num mt-1">
            子代 #{{ shown.rank }} / {{ params.population }}，长度 {{ shown.childLength.toFixed(3) }}；
            双亲：父代 #{{ shown.parentAIndex + 1 }}（{{ lengthText(shown.parentA) }}）×
            父代 #{{ shown.parentBIndex + 1 }}（{{ lengthText(shown.parentB) }}）
          </p>
          <p class="mt-1">
            保留片段：A 的第 {{ shown.keptStart + 1 }}～{{ shown.keptEnd + 1 }} 位（下标 {{ shown.keptStart }}…{{ shown.keptEnd }}）＝
            <span class="num">{{ cityList(shown.child.slice(shown.keptStart, shown.keptEnd + 1)) }}</span>
          </p>
          <p class="mt-1">
            补全顺序：从 B 的第 {{ (shown.keptEnd + 1) % cities.length + 1 }} 位起扫描，依次补入
            <span class="num">{{ shown.fillOrder.length ? cityList(shown.fillOrder) : '（A 的片段已覆盖全部城市）' }}</span>
          </p>
          <p class="mt-1" :class="shown.mutation ? 'text-danger' : 'text-ink-subtle'">
            变异：{{ shown.mutation
              ? `交换第 ${shown.mutation.first + 1}、${shown.mutation.second + 1} 位（城市 ${cityAt(shown.child, shown.mutation.first)} ↔ ${cityAt(shown.child, shown.mutation.second)}）`
              : '本子代未发生变异' }}
          </p>
          <p class="num mt-1 break-all">
            子代序列：{{ cityList(shown.child) }} → 回到 {{ cityAt(shown.child, 0) }}
          </p>
          <p class="mt-1">
            本代 {{ eliteCount }} 个精英直接复制，{{ records.length }} 个交叉子代；名次按本代实际长度升序排列。
          </p>
        </template>
        <p v-else class="mt-1 text-ink-subtle">
          第 0 代还没有交叉记录。先单步一次，再从右侧「查看子代」里任选一个，核对它的双亲、片段与名次。
        </p>
      </div>
    </template>

    <template #legend>
      <span class="flex items-center gap-1.5"><span class="inline-block h-0.5 w-4 bg-ink" /> 历史最优</span>
      <span class="flex items-center gap-1.5"><span class="inline-block h-0.5 w-4" :style="{ background: 'var(--color-s1)' }" /> 父代 A</span>
      <span class="flex items-center gap-1.5"><span class="inline-block h-0.5 w-4" :style="{ background: 'var(--color-s2)' }" /> 父代 B</span>
      <span class="flex items-center gap-1.5"><span class="inline-block h-0.5 w-4 border-t border-dashed" :style="{ borderColor: 'var(--color-s3)' }" /> 子代</span>
      <span class="flex items-center gap-1.5"><span class="inline-block h-0.5 w-4 bg-win" /> 保留片段</span>
      <span class="flex items-center gap-1.5"><span class="inline-block h-2.5 w-2.5 rounded-full border-2 border-danger" /> 变异交换</span>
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
      <label v-if="records.length" class="block text-xs">
        <span class="text-ink-muted">查看子代</span>
        <select
          v-model.number="selectedChild"
          class="mt-1 min-h-11 w-full rounded border border-line-strong bg-paper px-2 text-xs"
        >
          <option v-for="(record, index) in records" :key="record.index" :value="index">
            第 {{ record.rank }} 名（长度 {{ record.childLength.toFixed(2) }}）
          </option>
        </select>
      </label>
      <p class="text-[11px] leading-relaxed text-ink-subtle">
        交叉用顺序交叉（OX），变异交换两个城市；每代保留最优的 10% 作为精英。
        改变变异率会重置到同一随机种子的第 0 代（初始种群与「第 0 代最优」不变），差异从第 1 代开始出现。
      </p>
    </template>
  </VizFrame>
</template>
