<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import VizFrame from './VizFrame.vue'
import { readPalette } from './palette'
import { useCanvasStage } from './useCanvasStage'
import { useSimLoop } from './useSimLoop'
import { markovStates, sampleTransition, simulateMarkov, stationaryDistribution } from '@/algorithms/markov'
import type { MetricItem } from './types'

const palette = readPalette()
const initial = ref(0)
const stepIndex = ref(0)
const codeLine = ref(0)
const narration = ref(
  '三种品牌的市场占有率按转移矩阵变化：每一步，顾客按固定概率从当前品牌转到另一个品牌。初始全在 A 型，看看分布怎样一步步变化。',
)

const trace = computed(() => {
  const start = [0, 0, 0]
  start[initial.value] = 1
  return simulateMarkov(sampleTransition, start, 8)
})
const stationary = computed(() => stationaryDistribution(sampleTransition))
const current = computed(() => trace.value[Math.min(stepIndex.value, trace.value.length - 1)]!)
const frame = useSimLoop({ step, draw, interval: 1000 })
const { playing, speed, done } = frame

const metrics = computed<MetricItem[]>(() => [
  { label: '当前步数', value: String(Math.min(stepIndex.value, trace.value.length - 1)) },
  { label: 'A 型占比', value: `${(current.value[0]! * 100).toFixed(1)}%` },
  { label: 'B 型占比', value: `${(current.value[1]! * 100).toFixed(1)}%` },
  { label: '平稳 A 占比', value: `${(stationary.value[0]! * 100).toFixed(1)}%` },
])

function step(): boolean {
  if (stepIndex.value >= trace.value.length - 1) {
    narration.value = `迭代到第 ${stepIndex.value} 步，分布已经接近平稳：${markovStates.map((label, index) => `${label} ${(current.value[index]! * 100).toFixed(1)}%`).join('，')}。`
    codeLine.value = 5
    return false
  }
  stepIndex.value++
  codeLine.value = 3
  narration.value = `第 ${stepIndex.value} 步：π(${stepIndex.value}) = π(${stepIndex.value - 1})P，得到 ${markovStates.map((label, index) => `${label} ${(current.value[index]! * 100).toFixed(1)}%`).join('，')}。`
  return stepIndex.value < trace.value.length - 1
}

function reset(): void {
  frame.pause()
  stepIndex.value = 0
  codeLine.value = 0
  done.value = false
  narration.value =
    '三种品牌的市场占有率按转移矩阵变化：每一步，顾客按固定概率从当前品牌转到另一个品牌。初始全在 A 型，看看分布怎样一步步变化。'
  frame.drawNow()
}

watch(initial, reset)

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

  const compact = stage.width < 560
  const left = 44
  const top = 36
  const matrixSize = compact ? Math.min(stage.width * 0.4, 132) : Math.min(stage.width * 0.36, 260)
  const cell = matrixSize / 3

  ctx.fillStyle = palette.muted
  ctx.font = '11px system-ui, sans-serif'
  ctx.fillText('转移矩阵 P', left, top - 14)
  markovStates.forEach((label, index) => {
    ctx.fillStyle = palette.subtle
    ctx.font = '10px system-ui, sans-serif'
    ctx.fillText(label, left + index * cell + 4, top - 28)
  })

  for (let row = 0; row < 3; row++) {
    for (let column = 0; column < 3; column++) {
      const value = sampleTransition[row]![column]!
      const x = left + column * cell
      const y = top + row * cell
      ctx.fillStyle = palette.paper3
      ctx.globalAlpha = 0.35 + value * 0.65
      ctx.fillRect(x, y, cell - 1, cell - 1)
      ctx.globalAlpha = 1
      ctx.strokeStyle = palette.line
      ctx.strokeRect(x, y, cell - 1, cell - 1)
      ctx.fillStyle = palette.ink
      ctx.font = '11px system-ui, sans-serif'
      ctx.textAlign = 'center'
      ctx.fillText(value.toFixed(2), x + cell / 2, y + cell / 2 + 4)
      ctx.textAlign = 'left'
    }
  }

  const chartLeft = compact ? left : left + matrixSize + 52
  const chartTop = compact ? top + matrixSize + 42 : top
  const chartWidth = compact ? Math.max(120, stage.width - 88) : stage.width - chartLeft - 36
  const chartHeight = compact ? Math.max(64, stage.height - chartTop - 18) : matrixSize
  const maxStep = Math.max(1, trace.value.length - 1)
  const barWidth = chartWidth / Math.max(1, trace.value.length)

  ctx.strokeStyle = palette.line
  ctx.strokeRect(chartLeft, chartTop, chartWidth, chartHeight)
  ctx.fillStyle = palette.muted
  ctx.font = '11px system-ui, sans-serif'
  ctx.fillText('各步状态分布', chartLeft, chartTop - 10)

  trace.value.forEach((distribution, step) => {
    const x = chartLeft + step * barWidth
    let bottom = chartTop + chartHeight
    distribution.forEach((value, index) => {
      const barHeight = value * chartHeight
      ctx.fillStyle = palette.series[index % palette.series.length]!
      ctx.globalAlpha = step <= stepIndex.value ? 0.9 : 0.18
      ctx.fillRect(x + 1, bottom - barHeight, Math.max(1, barWidth - 2), barHeight)
      bottom -= barHeight
      ctx.globalAlpha = 1
    })
  })

  if (!compact) {
    ctx.fillStyle = palette.subtle
    ctx.font = '10px system-ui, sans-serif'
    ctx.fillText(`第 ${Math.min(stepIndex.value, maxStep)} 步`, chartLeft, chartTop + chartHeight + 18)
    markovStates.forEach((label, index) => {
      ctx.fillStyle = palette.series[index % palette.series.length]!
      ctx.fillRect(chartLeft + index * 60, chartTop + chartHeight + 34, 8, 8)
      ctx.fillStyle = palette.subtle
      ctx.fillText(label, chartLeft + index * 60 + 12, chartTop + chartHeight + 42)
    })
  }
}
</script>

<template>
  <VizFrame
    title="马尔可夫预测 · 一步转移与长期分布"
    subtitle="左边是转移矩阵，右边是每一步的状态分布；柱高随 πP 迭代变化"
    stage-label="马尔可夫链状态转移动画"
    :narration="narration"
    :pseudocode="[
      '确定状态集合 S 与初始分布 π⁰',
      '统计从 i 转到 j 的频率，归一化得到 P',
      'π^(k) ← π⁰',
      'for step in 1…k: π^(k) ← π^(k−1) P',
      '解 π = πP 与 Σπ = 1 得平稳分布',
      '返回各步分布与平稳分布',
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
        aria-label="马尔可夫预测动画：转移矩阵与各步状态分布柱状图。"
      />
    </template>

    <template #legend>
      <span class="flex items-center gap-1.5"><span class="inline-block h-2.5 w-2.5 bg-s1" /> A 型</span>
      <span class="flex items-center gap-1.5"><span class="inline-block h-2.5 w-2.5 bg-s2" /> B 型</span>
      <span class="flex items-center gap-1.5"><span class="inline-block h-2.5 w-2.5 bg-s3" /> C 型</span>
      <span>颜色越深转移概率越高</span>
    </template>

    <template #params>
      <div class="grid grid-cols-3 gap-1.5">
        <button
          v-for="(label, index) in markovStates"
          :key="label"
          type="button"
          class="min-h-9 rounded border px-1 text-[11px] transition-colors"
          :class="initial === index ? 'border-brand-solid bg-brand-solid text-white' : 'border-line-strong bg-paper text-ink-muted'"
          @click="initial = index"
        >
          {{ label }}
        </button>
      </div>
      <p class="text-[11px] leading-relaxed text-ink-subtle">
        初始分布全放在选中的品牌上。无论从哪个状态出发，迭代足够多步后都会靠近同一个平稳分布。
      </p>
    </template>
  </VizFrame>
</template>
