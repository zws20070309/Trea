<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import VizFrame from './VizFrame.vue'
import { readPalette } from './palette'
import { useCanvasStage } from './useCanvasStage'
import { useSimLoop } from './useSimLoop'
import {
  markovStates,
  sampleTransition,
  simulateMarkov,
  stationaryDistribution,
} from '@/algorithms/markov'
import type { MetricItem } from './types'

const palette = readPalette()
/** 确定性的 A→B→C→A 轮换：每步分布都在动，永远不会停下来 */
const periodicMatrix = [
  [0, 1, 0],
  [0, 0, 1],
  [1, 0, 0],
]
const preset = ref<'stable' | 'periodic'>('stable')
const initial = ref(0)
const source = ref(0)
const stepIndex = ref(0)
const codeLine = ref(0)
const narration = ref(
  '三种品牌的市场占有率按转移矩阵变化。点品牌按钮：既把初始顾客全放在该品牌，也查看它的份额流向。',
)

const matrix = computed(() => (preset.value === 'stable' ? sampleTransition : periodicMatrix))
const periodic = computed(() => preset.value === 'periodic')
const trace = computed(() => {
  const start = [0, 0, 0]
  start[initial.value] = 1
  return simulateMarkov(matrix.value, start, 8)
})
const stationary = computed(() =>
  periodic.value ? null : stationaryDistribution(matrix.value),
)
const current = computed(
  () => trace.value[Math.min(stepIndex.value, trace.value.length - 1)]!,
)
const stepTotal = computed(() => current.value.reduce((sum, value) => sum + value, 0))
const totalAlwaysOne = computed(() =>
  trace.value.every((distribution) => Math.abs(distribution.reduce((sum, value) => sum + value, 0) - 1) < 1e-9),
)
const rowSums = computed(() =>
  matrix.value.map((row) => row.reduce((sum, value) => sum + value, 0)),
)
const rowsAlwaysOne = computed(() => rowSums.value.every((value) => Math.abs(value - 1) < 1e-9))
const deviation = computed(() => {
  if (!stationary.value) return null
  return Math.max(
    ...current.value.map((value, index) => Math.abs(value - stationary.value![index]!)),
  )
})
/** 稳定链：从 A/B/C 任一品牌出发，第 8 步与平稳分布的最大偏差都应很小 */
const convergenceByStart = computed(() => {
  if (!stationary.value) return null
  return markovStates.map((_, startIndex) => {
    const start = [0, 0, 0]
    start[startIndex] = 1
    const path = simulateMarkov(matrix.value, start, 8)
    const last = path[path.length - 1]!
    return Math.max(...last.map((value, index) => Math.abs(value - stationary.value![index]!)))
  })
})
const irreducible = computed(() =>
  matrix.value.every((row) => row.every((value) => value > 0)),
)

const frame = useSimLoop({ step, draw, interval: 1000 })
const { playing, speed, done } = frame

function percent(value: number): string {
  return `${(value * 100).toFixed(1)}%`
}

const metrics = computed<MetricItem[]>(() => [
  {
    label: '当前步数',
    value: `${Math.min(stepIndex.value, trace.value.length - 1)} / ${trace.value.length - 1}`,
  },
  { label: '总份额 Σπ', value: stepTotal.value.toFixed(3) },
  {
    label: periodic.value ? '长期行为' : '平稳分布',
    value: periodic.value
      ? '周期 3 · 不收敛'
      : stationary.value!.map((value) => `${(value * 100).toFixed(0)}%`).join(' / '),
  },
  {
    label: '与平稳偏差',
    value: deviation.value === null ? '—' : deviation.value.toFixed(3),
  },
  {
    label: '收敛条件',
    value: periodic.value ? '不满足（周期 3）' : irreducible.value ? '不可约 · 非周期' : '需逐项检查',
  },
])

function step(): boolean {
  if (stepIndex.value >= trace.value.length - 1) {
    narration.value = periodic.value
      ? `第 ${trace.value.length - 1} 步：分布是 ${markovStates.map((label, index) => `${label} ${percent(current.value[index]!)}`).join('，')}，总和仍为 ${stepTotal.value.toFixed(3)}。A→B→C→A 一直轮换，π 不会停在某个分布上——这是周期链，不是收敛慢。`
      : `迭代到第 ${stepIndex.value} 步，分布接近平稳：${markovStates.map((label, index) => `${label} ${percent(current.value[index]!)}`).join('，')}。与平稳分布的最大偏差 ${deviation.value!.toFixed(4)}；每一步的总份额都核对为 1。`
    codeLine.value = 5
    return false
  }
  stepIndex.value++
  codeLine.value = 2
  narration.value = `第 ${stepIndex.value} 步：π⁽ᵏ⁾ = π⁽ᵏ⁻¹⁾P，得到 ${markovStates.map((label, index) => `${label} ${percent(current.value[index]!)}`).join('，')}；三段相加 ${stepTotal.value.toFixed(3)}。${periodic.value ? '注意它只是把 A、B、C 轮换了一遍，并没有稳定下来。' : ''}`
  return stepIndex.value < trace.value.length - 1
}

function reset(): void {
  frame.pause()
  stepIndex.value = 0
  codeLine.value = 0
  done.value = false
  narration.value =
    '三种品牌的市场占有率按转移矩阵变化。点品牌按钮：既把初始顾客全放在该品牌，也查看它的份额流向。'
  frame.drawNow()
}

function setBrand(index: number): void {
  initial.value = index
  source.value = index
  reset()
}

watch(preset, reset)
watch(source, () => frame.drawNow())

function toggle(): void {
  if (done.value) reset()
  frame.toggle()
}

function setSpeed(value: number): void {
  speed.value = value
}

const { bindCanvas, context, size } = useCanvasStage(draw)

function geometry(): { left: number; top: number; cell: number } {
  const stage = size()
  const compact = stage.width < 560
  const cell = compact
    ? Math.max(26, Math.min(40, (stage.width * 0.34) / 3))
    : Math.min(56, stage.width * 0.09)
  return { left: compact ? 40 : 44, top: compact ? 42 : 46, cell }
}

function pickRow(event: PointerEvent): void {
  const element = event.currentTarget as HTMLCanvasElement | null
  if (!element) return
  const rect = element.getBoundingClientRect()
  const { left, top, cell } = geometry()
  const row = Math.floor((event.clientY - rect.top - top) / cell)
  const column = Math.floor((event.clientX - rect.left - left) / cell)
  if (row < 0 || row >= 3 || column < 0 || column >= 3) return
  source.value = row
  narration.value = `查看 ${markovStates[row]!} 的流出：${matrix.value[row]!.map((value, index) => `→ ${markovStates[index]!} ${percent(value)}`).join('，')}。这一行概率和 ${rowSums.value[row]!.toFixed(2)}。`
  frame.drawNow()
}

function draw(_alpha: number): void {
  const ctx = context()
  const stage = size()
  if (!ctx || stage.width === 0) return
  ctx.clearRect(0, 0, stage.width, stage.height)
  ctx.fillStyle = palette.paper
  ctx.fillRect(0, 0, stage.width, stage.height)

  const { left, top, cell } = geometry()
  const matrixWidth = cell * 3
  const rowSumX = left + matrixWidth + 6
  const flowX = rowSumX + 34
  const flowWidth = Math.max(70, stage.width - flowX - 10)

  ctx.fillStyle = palette.muted
  ctx.font = '10px system-ui, sans-serif'
  ctx.fillText('转移矩阵 P（行 = 从，列 = 到）', left, top - 24)
  markovStates.forEach((label, column) => {
    ctx.fillStyle = column === source.value ? palette.brand : palette.subtle
    ctx.font = `${column === source.value ? '600 ' : ''}9px system-ui, sans-serif`
    ctx.textAlign = 'center'
    ctx.fillText(label.replace(' 型', ''), left + column * cell + cell / 2, top - 10)
  })
  ctx.textAlign = 'right'
  ctx.fillStyle = palette.subtle
  ctx.font = '8px system-ui, sans-serif'
  ctx.fillText('Σ行', rowSumX + 26, top - 10)
  ctx.textAlign = 'left'

  for (let row = 0; row < 3; row++) {
    ctx.fillStyle = palette.subtle
    ctx.font = `${row === source.value ? '600 ' : ''}10px system-ui, sans-serif`
    ctx.textAlign = 'right'
    ctx.fillStyle = row === source.value ? palette.brand : palette.subtle
    ctx.fillText(`${markovStates[row]!.replace(' 型', '')} 型`, left - 5, top + row * cell + cell / 2 + 3)
    ctx.textAlign = 'left'
    for (let column = 0; column < 3; column++) {
      const value = matrix.value[row]![column]!
      const x = left + column * cell
      const y = top + row * cell
      ctx.fillStyle = palette.paper3
      ctx.globalAlpha = 0.25 + value * 0.75
      ctx.fillRect(x, y, cell - 1, cell - 1)
      ctx.globalAlpha = 1
      ctx.strokeStyle = row === source.value ? palette.brand : palette.line
      ctx.lineWidth = row === source.value ? 1.6 : 1
      ctx.strokeRect(x, y, cell - 1, cell - 1)
      ctx.lineWidth = 1
      ctx.fillStyle = palette.ink
      ctx.font = '10px system-ui, sans-serif'
      ctx.textAlign = 'center'
      ctx.fillText(value.toFixed(2), x + cell / 2, y + cell / 2 + 3)
      ctx.textAlign = 'left'
    }
    const sum = rowSums.value[row]!
    ctx.fillStyle = Math.abs(sum - 1) < 1e-9 ? palette.win : palette.danger
    ctx.font = '9px system-ui, sans-serif'
    ctx.fillText(sum.toFixed(2), rowSumX + 8, top + row * cell + cell / 2 + 3)
  }

  // 选中品牌的份额流向：一行概率直接摊开成三条
  ctx.fillStyle = palette.brand
  ctx.font = '10px system-ui, sans-serif'
  ctx.fillText(`${markovStates[source.value]!} 的流向`, flowX, top - 24)
  matrix.value[source.value]!.forEach((value, index) => {
    const y = top - 8 + index * 22
    ctx.fillStyle = palette.series[index % palette.series.length]!
    ctx.font = '9px system-ui, sans-serif'
    ctx.fillText(`→ ${markovStates[index]!.replace(' 型', '')}`, flowX, y + 8)
    const trackX = flowX + 24
    const trackWidth = Math.max(16, Math.min(110, flowWidth - 64))
    ctx.fillStyle = palette.paper3
    ctx.fillRect(trackX, y, trackWidth, 8)
    ctx.fillStyle = palette.series[index % palette.series.length]!
    ctx.fillRect(trackX, y, trackWidth * Math.min(1, value), 8)
    ctx.fillStyle = palette.ink
    ctx.font = '9px system-ui, sans-serif'
    ctx.fillText(percent(value), trackX + trackWidth + 3, y + 8)
  })

  const chartLeft = 40
  const chartTop = top + cell * 3 + 34
  const chartWidth = Math.max(80, stage.width - chartLeft - 16)
  const chartHeight = Math.max(60, stage.height - chartTop - 36)

  ctx.fillStyle = palette.muted
  ctx.font = '9px system-ui, sans-serif'
  ctx.fillText('各步状态分布（每根柱子的三段合计 = 1）', chartLeft, chartTop - 8)

  ctx.strokeStyle = palette.line
  ctx.lineWidth = 1
  ctx.strokeRect(chartLeft, chartTop, chartWidth, chartHeight)

  const barWidth = chartWidth / Math.max(1, trace.value.length)
  trace.value.forEach((distribution, stepIndexValue) => {
    const x = chartLeft + stepIndexValue * barWidth
    let bottom = chartTop + chartHeight
    distribution.forEach((value, index) => {
      const barHeight = value * chartHeight
      ctx.fillStyle = palette.series[index % palette.series.length]!
      ctx.globalAlpha = stepIndexValue <= stepIndex.value ? 0.9 : 0.18
      ctx.fillRect(x + 1, bottom - barHeight, Math.max(1, barWidth - 2), barHeight)
      bottom -= barHeight
      ctx.globalAlpha = 1
    })
    if (stepIndexValue === Math.min(stepIndex.value, trace.value.length - 1)) {
      ctx.fillStyle = palette.brand
      ctx.fillRect(x + 1, chartTop + chartHeight + 2, Math.max(1, barWidth - 2), 2)
    }
  })

  ctx.fillStyle = palette.subtle
  ctx.font = '8px system-ui, sans-serif'
  ctx.textAlign = 'center'
  for (let stepIndexValue = 0; stepIndexValue < trace.value.length; stepIndexValue += 2) {
    ctx.fillText(
      String(stepIndexValue),
      chartLeft + stepIndexValue * barWidth + barWidth / 2,
      chartTop + chartHeight + 14,
    )
  }
  ctx.textAlign = 'left'
  ctx.fillStyle = palette.win
  ctx.fillText('1.000', chartLeft + chartWidth - 30, chartTop + 10)

  if (periodic.value) {
    ctx.fillStyle = palette.danger
    ctx.font = '9px system-ui, sans-serif'
    ctx.fillText('周期 3：A→B→C→A，始终轮换', chartLeft + 4, chartTop + 12)
    ctx.fillText('不会收敛到平稳分布', chartLeft + 4, chartTop + 24)
  } else if (deviation.value !== null) {
    ctx.fillStyle = palette.subtle
    ctx.font = '9px system-ui, sans-serif'
    ctx.fillText(`与平稳分布偏差 ${deviation.value.toFixed(4)}`, chartLeft + 4, chartTop + 12)
  }
}
</script>

<template>
  <VizFrame
    title="马尔可夫预测 · 一步转移与长期分布"
    subtitle="点品牌查看份额流向；每行概率与每步总份额都为 1；周期链只轮换不收敛"
    stage-label="马尔可夫链状态转移动画"
    :narration="narration"
    :pseudocode="[
      '确定状态集合 S 与初始分布 $\\pi^{0}$',
      '统计转移频率并逐行归一化得到 $P$（每行和为 1）',
      '$\\pi^{(k)} \\leftarrow \\pi^{(k-1)}P$；核对 $\\sum_i \\pi^{(k)}_i = 1$',
      '解 $\\pi = \\pi P$ 与 $\\sum_i \\pi_i = 1$ 得平稳分布',
      '检查 $\\pi^{(k)}$ 是否收敛到 $\\pi$',
      '周期链只在状态间轮换，不收敛到平稳分布',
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
        aria-label="马尔可夫预测动画：转移矩阵带行和核对，右侧是选中品牌的份额流向；下方是各步状态分布柱状图，并可切换周期链观察不收敛。"
        @pointerdown="pickRow"
      />

      <div class="mt-2 rounded border border-line bg-paper-2 px-3 py-2 text-[11px] leading-relaxed">
        <div class="flex flex-wrap gap-x-3 gap-y-1 text-ink-muted">
          <span>{{ markovStates[source] }} 流出：</span>
          <span v-for="(label, index) in markovStates" :key="label">
            → {{ label.replace(' 型', '') }}
            <span class="num text-ink">{{ percent(matrix[source]![index]!) }}</span>
          </span>
        </div>
        <p class="mt-1 text-ink-subtle">
          每行概率和：{{ rowSums.map((value) => value.toFixed(2)).join(' / ') }}
          （{{ rowsAlwaysOne ? '均为 1' : '存在偏离' }}）；逐步总份额
          {{ totalAlwaysOne ? '每一步都 = 1.000' : '出现偏离' }}，当前 {{ stepTotal.toFixed(3) }}。
          {{ stationary ? `与平稳分布最大偏差 ${deviation!.toFixed(3)}。` : '周期链不会收敛到平稳分布：分布只在 A、B、C 之间轮换。' }}
        </p>
      </div>
    </template>

    <template #legend>
      <span class="flex items-center gap-1.5"><span class="inline-block h-2.5 w-2.5 bg-s1" /> A 型</span>
      <span class="flex items-center gap-1.5"><span class="inline-block h-2.5 w-2.5 bg-s2" /> B 型</span>
      <span class="flex items-center gap-1.5"><span class="inline-block h-2.5 w-2.5 bg-s3" /> C 型</span>
      <span>颜色越深转移概率越高；点击矩阵行查看流出</span>
    </template>

    <template #params>
      <div class="grid grid-cols-2 gap-2">
        <button
          type="button"
          class="min-h-9 rounded border px-2 text-[11px] transition-colors"
          :class="preset === 'stable' ? 'border-brand-solid bg-brand-solid text-white' : 'border-line-strong bg-paper text-ink-muted'"
          @click="preset = 'stable'"
        >
          稳定链
        </button>
        <button
          type="button"
          class="min-h-9 rounded border px-2 text-[11px] transition-colors"
          :class="preset === 'periodic' ? 'border-brand-solid bg-brand-solid text-white' : 'border-line-strong bg-paper text-ink-muted'"
          @click="preset = 'periodic'"
        >
          周期链
        </button>
      </div>
      <div>
        <p class="text-[11px] text-ink-subtle">点品牌：设为初始分布 + 查看流出</p>
        <div class="mt-1 grid grid-cols-3 gap-1.5">
          <button
            v-for="(label, index) in markovStates"
            :key="label"
            type="button"
            class="min-h-9 rounded border px-1 text-[11px] transition-colors"
            :class="initial === index ? 'border-brand-solid bg-brand-solid text-white' : 'border-line-strong bg-paper text-ink-muted'"
            @click="setBrand(index)"
          >
            {{ label }}
          </button>
        </div>
      </div>
      <p class="text-[11px] leading-relaxed text-ink-subtle">
        稳定链的转移矩阵每项都大于 0（不可约 + 非周期），从任一品牌出发都会靠近同一个平稳分布：
        从 A / B / C 出发，第 8 步与 π 的最大偏差分别为
        {{ convergenceByStart ? convergenceByStart.map((value) => value.toFixed(3)).join(' / ') : '—' }}。
        周期链 A→B→C→A 每一步只是把分布整体挪一格，永远不会停；它不满足非周期条件，所以不能拿「收敛」来解释。
      </p>
    </template>
  </VizFrame>
</template>
