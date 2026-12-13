<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import VizFrame from './VizFrame.vue'
import { readPalette } from './palette'
import { useCanvasStage } from './useCanvasStage'
import { useSimLoop } from './useSimLoop'
import { monteCarloPi } from '@/algorithms/montecarlo'
import type { MetricItem } from './types'

const palette = readPalette()
const TOTAL = 4000
const MAX_REPETITIONS = 40
const batch = ref(100)
const repetitions = ref(20)
const mainSeed = 20261214
const { points } = monteCarloPi(TOTAL, mainSeed)
const samples = ref(0)
const history = ref<number[]>([])
const errorSeries = ref<number[]>([])
const codeLine = ref(0)
const narration = ref(
  '在单位正方形里随机撒点，落在四分之一圆内的比例约为 π/4。同一画面里同时看三件事：这一次的撒点、它随样本数变化的累计估计，以及 20 个不同随机种子的最终误差分布。',
)

/**
 * 预先算好每个种子的累计命中数：每一步都能 O(R) 得到「同样 N、不同种子」的估计，
 * 不需要每帧重新撒 N×R 个点。注意 R 是重复次数，不是把样本数放大成 N×R。
 */
const seedCumulative: number[][] = []
for (let seed = 0; seed < MAX_REPETITIONS; seed++) {
  const generated = monteCarloPi(TOTAL, 9001 + seed * 7919)
  const cumulative = new Array<number>(TOTAL + 1).fill(0)
  generated.points.forEach((point, index) => {
    cumulative[index + 1] = cumulative[index]! + (point.inside ? 1 : 0)
  })
  seedCumulative.push(cumulative)
}

const frame = useSimLoop({ step, draw, interval: 60 })
const { playing, speed, done } = frame

const revealed = computed(() => points.slice(0, samples.value))
const inside = computed(() => revealed.value.filter((point) => point.inside).length)
const estimate = computed(() => (4 * inside.value) / Math.max(1, samples.value))

const seedEstimates = computed(() => {
  if (samples.value === 0) return []
  return seedCumulative.slice(0, repetitions.value).map((cumulative) => {
    const hits = cumulative[samples.value] ?? 0
    return (4 * hits) / samples.value
  })
})

const seedMean = computed(() => {
  if (seedEstimates.value.length === 0) return 0
  return seedEstimates.value.reduce((sum, value) => sum + value, 0) / seedEstimates.value.length
})

const seedRmse = computed(() => {
  if (seedEstimates.value.length === 0) return 0
  const squared = seedEstimates.value.reduce((sum, value) => sum + (value - Math.PI) ** 2, 0)
  return Math.sqrt(squared / seedEstimates.value.length)
})

const error = computed(() => Math.abs(estimate.value - Math.PI))
const rebound = computed(() => {
  const series = errorSeries.value
  if (series.length < 2) return null
  return series[series.length - 1]! > series[series.length - 2]! + 1e-12
})

const metrics = computed<MetricItem[]>(() => [
  { label: '单次样本 N', value: String(samples.value) },
  { label: '重复次数 R', value: String(repetitions.value) },
  { label: 'π 估计（本次）', value: samples.value > 0 ? estimate.value.toFixed(4) : '—' },
  {
    label: '本次绝对误差',
    value:
      samples.value > 0
        ? `${error.value.toFixed(4)}${rebound.value === null ? '' : rebound.value ? ' ↑可反弹' : ' ↓'}`
        : '—',
  },
  { label: 'R 次均值', value: seedEstimates.value.length > 0 ? seedMean.value.toFixed(4) : '—' },
  { label: 'R 次 RMSE', value: seedEstimates.value.length > 0 ? seedRmse.value.toFixed(4) : '—' },
])

function step(): boolean {
  if (samples.value >= TOTAL) {
    narration.value = `共 ${TOTAL} 个样本：这一次的估计 π=${estimate.value.toFixed(4)}，误差 ${error.value.toFixed(4)}；${repetitions.value} 个种子的 RMSE 为 ${seedRmse.value.toFixed(4)}。样本数增加时单次误差仍可能反弹，所以要用多次重复看误差分布，而不是只盯一条曲线。`
    codeLine.value = 7
    return false
  }
  samples.value = Math.min(TOTAL, samples.value + batch.value)
  const nextEstimate = (4 * inside.value) / Math.max(1, samples.value)
  codeLine.value = 1
  history.value = [...history.value.slice(-159), nextEstimate]
  errorSeries.value = [...errorSeries.value.slice(-159), Math.abs(nextEstimate - Math.PI)]
  narration.value = `已撒 ${samples.value} 个点，命中 ${inside.value} 个；π ≈ ${nextEstimate.toFixed(4)}，本次误差 ${Math.abs(nextEstimate - Math.PI).toFixed(4)}。同一时刻 ${repetitions.value} 个种子各跑 ${samples.value} 个样本，RMSE ${seedRmse.value.toFixed(4)}。`
  return samples.value < TOTAL
}

function reset(): void {
  frame.pause()
  samples.value = 0
  history.value = []
  errorSeries.value = []
  codeLine.value = 0
  done.value = false
  narration.value =
    '在单位正方形里随机撒点，落在四分之一圆内的比例约为 π/4。同一画面里同时看三件事：这一次的撒点、它随样本数变化的累计估计，以及 20 个不同随机种子的最终误差分布。'
  frame.drawNow()
}

watch([batch, repetitions], reset)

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
  const left = 34
  const top = 28
  const side = compact
    ? Math.min(stage.width * 0.48, stage.height * 0.55)
    : Math.min(stage.width * 0.43, stage.height - 150)
  const px = (x: number): number => left + x * side
  const py = (y: number): number => top + (1 - y) * side

  ctx.strokeStyle = palette.line
  ctx.strokeRect(left, top, side, side)
  ctx.beginPath()
  ctx.arc(left, top + side, side, -Math.PI / 2, 0)
  ctx.strokeStyle = palette.lineStrong
  ctx.lineWidth = 1.6
  ctx.stroke()

  for (const point of revealed.value) {
    ctx.fillStyle = point.inside ? palette.category.simulation : palette.lineStrong
    ctx.globalAlpha = point.inside ? 0.55 : 0.4
    ctx.fillRect(px(point.x) - 1, py(point.y) - 1, 2, 2)
  }
  ctx.globalAlpha = 1

  ctx.fillStyle = palette.muted
  ctx.font = '11px system-ui, sans-serif'
  ctx.fillText(`N = ${samples.value}`, left, 17)
  ctx.fillText(`本次 π ≈ ${samples.value > 0 ? estimate.value.toFixed(4) : '—'}`, left + side - 108, 17)

  // 累计估计：单次实验的误差可以反弹
  const sparkX = compact ? left + side + 22 : left + side + 30
  const sparkWidth = compact
    ? Math.max(80, stage.width - sparkX - 16)
    : Math.max(110, stage.width - sparkX - 28)
  const sparkY = top + 8
  const sparkHeight = compact ? Math.min(90, side - 10) : 100
  ctx.fillStyle = palette.muted
  ctx.font = '10px system-ui, sans-serif'
  ctx.fillText('累计估计（单次实验）', sparkX, sparkY - 3)
  ctx.strokeStyle = palette.line
  ctx.strokeRect(sparkX, sparkY, sparkWidth, sparkHeight)
  ctx.setLineDash([3, 3])
  ctx.strokeStyle = palette.win
  const piY = sparkY + sparkHeight - ((Math.PI - 2.6) / 1) * sparkHeight
  ctx.beginPath()
  ctx.moveTo(sparkX, piY)
  ctx.lineTo(sparkX + sparkWidth, piY)
  ctx.stroke()
  ctx.setLineDash([])
  ctx.fillStyle = palette.subtle
  ctx.font = '9px system-ui, sans-serif'
  ctx.fillText('π', sparkX + sparkWidth - 10, piY - 4)

  if (history.value.length > 1) {
    ctx.save()
    ctx.beginPath()
    ctx.rect(sparkX, sparkY, sparkWidth, sparkHeight)
    ctx.clip()
    ctx.beginPath()
    history.value.forEach((value, index) => {
      const x = sparkX + (index / (history.value.length - 1)) * sparkWidth
      const y = sparkY + sparkHeight - ((value - 2.6) / 1) * sparkHeight
      if (index === 0) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
    })
    ctx.strokeStyle = palette.category.simulation
    ctx.lineWidth = 1.5
    ctx.stroke()
    ctx.restore()
  }

  // R 个种子的误差分布：每个点是一个种子在同样 N 下的估计
  const seedTop = top + Math.max(side, sparkHeight) + 34
  const seedLeft = 40
  const seedWidth = stage.width - seedLeft - 26
  const seedHeight = Math.max(36, stage.height - seedTop - 26)
  ctx.fillStyle = palette.muted
  ctx.font = '10px system-ui, sans-serif'
  ctx.fillText(`${repetitions.value} 个种子 · 每个都跑 N=${samples.value} 个样本`, seedLeft, seedTop - 5)
  ctx.strokeStyle = palette.line
  ctx.strokeRect(seedLeft, seedTop, seedWidth, seedHeight)
  const low = 2.6
  const high = 3.6
  const map = (value: number): number => seedLeft + ((value - low) / (high - low)) * seedWidth
  ctx.strokeStyle = palette.lineStrong
  ctx.beginPath()
  ctx.moveTo(seedLeft, seedTop + seedHeight / 2)
  ctx.lineTo(seedLeft + seedWidth, seedTop + seedHeight / 2)
  ctx.stroke()
  ctx.setLineDash([3, 3])
  ctx.strokeStyle = palette.win
  ctx.beginPath()
  ctx.moveTo(map(Math.PI), seedTop + 4)
  ctx.lineTo(map(Math.PI), seedTop + seedHeight - 4)
  ctx.stroke()
  ctx.setLineDash([])

  if (seedEstimates.value.length > 0) {
    seedEstimates.value.forEach((value, index) => {
      const x = map(Math.max(low, Math.min(high, value)))
      const wobble = ((index % 5) - 2) * 3
      ctx.beginPath()
      ctx.arc(x, seedTop + seedHeight / 2 + wobble, 2, 0, Math.PI * 2)
      ctx.fillStyle = palette.category.simulation
      ctx.globalAlpha = 0.8
      ctx.fill()
      ctx.globalAlpha = 1
    })
    const meanX = map(seedMean.value)
    ctx.strokeStyle = palette.brand
    ctx.lineWidth = 1.6
    ctx.beginPath()
    ctx.moveTo(meanX, seedTop + 2)
    ctx.lineTo(meanX, seedTop + seedHeight - 2)
    ctx.stroke()
    ctx.fillStyle = palette.brand
    ctx.font = '9px system-ui, sans-serif'
    ctx.fillText(`均值 ${seedMean.value.toFixed(3)} · RMSE ${seedRmse.value.toFixed(4)}`, seedLeft + 2, seedTop + seedHeight - 3)
  }
  ctx.fillStyle = palette.subtle
  ctx.font = '9px system-ui, sans-serif'
  ctx.fillText('2.6', seedLeft, seedTop + seedHeight + 10)
  ctx.fillText('3.6', seedLeft + seedWidth - 14, seedTop + seedHeight + 10)
}
</script>

<template>
  <VizFrame
    title="蒙特卡洛 · 随机撒点估计 π"
    subtitle="同一画面：本次撒点、单次累计估计曲线、多个种子在同样 N 下的误差分布"
    stage-label="蒙特卡洛估计圆周率动画"
    :narration="narration"
    :pseudocode="[
      '设定每次实验的样本数 $N$ 与重复次数 $R$',
      'for $r$ in $1 \\dots R$:',
      '  for $i$ in $1 \\dots N$: 采样 $(x_i, y_i)$',
      '  命中数 $\\leftarrow$ 落在四分之一圆内的点数',
      '  $\\hat{\\pi}_r \\leftarrow 4 \\times$ 命中数 $/ N$',
      '同时保留一条实验的撒点与累计估计',
      '汇总 $R$ 个 $\\hat{\\pi}_r$ 的均值与 RMSE',
      '返回估计与误差分布（$N$ 是样本数，$R$ 是重复次数）',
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
        aria-label="蒙特卡洛动画：单位正方形内随机撒点，落在四分之一圆内的点着色；右侧是单次累计估计曲线，下方是多个随机种子在同样样本数下的估计与 RMSE。"
      />
    </template>

    <template #legend>
      <span class="flex items-center gap-1.5"><span class="inline-block h-2 w-2" :style="{ background: 'var(--color-cat-sim)' }" /> 圆内</span>
      <span class="flex items-center gap-1.5"><span class="inline-block h-2 w-2 bg-line-strong" /> 圆外</span>
      <span class="flex items-center gap-1.5"><span class="inline-block h-0.5 w-4 bg-win" /> 真实 π</span>
      <span>下方每个点是另一个随机种子</span>
    </template>

    <template #params>
      <label class="block text-xs">
        <span class="flex justify-between text-ink-muted">
          <span>每步样本批次</span><span class="num">{{ batch }}</span>
        </span>
        <input v-model.number="batch" type="range" min="50" max="300" step="50" class="mt-1 w-full accent-brand" />
      </label>
      <label class="block text-xs">
        <span class="flex justify-between text-ink-muted">
          <span>重复种子数 R</span><span class="num">{{ repetitions }}</span>
        </span>
        <input v-model.number="repetitions" type="range" min="6" max="40" step="2" class="mt-1 w-full accent-brand" />
      </label>
      <p class="text-[11px] leading-relaxed text-ink-subtle">
        误差按 1/√N 收敛：想把单次误差减半，样本数 N 要翻四倍。单次误差在加点时会暂时反弹，这很正常；
        用 R 次重复的误差分布（RMSE）判断精度更稳。R 不是把样本数变成 N×R，而是独立重跑 R 次。
      </p>
    </template>
  </VizFrame>
</template>
