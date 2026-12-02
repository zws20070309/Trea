<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import VizFrame from './VizFrame.vue'
import { readPalette } from './palette'
import { useCanvasStage } from './useCanvasStage'
import { useSimLoop } from './useSimLoop'
import { monteCarloPi } from '@/algorithms/montecarlo'
import type { MetricItem } from './types'

const palette = readPalette()
const TOTAL = 6000
const batch = ref(100)
const { points } = monteCarloPi(TOTAL, 20261214)
const samples = ref(0)
const history = ref<number[]>([])
const codeLine = ref(0)
const narration = ref(
  '在单位正方形里随机撒点，落在四分之一圆内的比例约为 π/4。样本越多，估计越稳，但误差只按 1/√N 变慢。',
)

const frame = useSimLoop({ step, draw, interval: 60 })
const { playing, speed, done } = frame

const revealed = computed(() => points.slice(0, samples.value))
const inside = computed(() => revealed.value.filter((point) => point.inside).length)
const estimate = computed(() => (4 * inside.value) / Math.max(1, samples.value))

const metrics = computed<MetricItem[]>(() => [
  { label: '样本数', value: String(samples.value) },
  { label: 'π 估计', value: samples.value > 0 ? estimate.value.toFixed(4) : '—' },
  { label: '绝对误差', value: samples.value > 0 ? Math.abs(estimate.value - Math.PI).toFixed(4) : '—' },
  { label: '命中率', value: samples.value > 0 ? `${((inside.value / samples.value) * 100).toFixed(1)}%` : '—' },
])

function step(): boolean {
  if (samples.value >= TOTAL) {
    narration.value = `共 ${TOTAL} 个样本，估计 π=${estimate.value.toFixed(4)}，误差 ${Math.abs(estimate.value - Math.PI).toFixed(4)}。把样本翻四倍，误差大约只会减半。`
    codeLine.value = 5
    return false
  }
  samples.value = Math.min(TOTAL, samples.value + batch.value)
  codeLine.value = 2
  history.value = [...history.value.slice(-119), 4 * inside.value / Math.max(1, samples.value)]
  narration.value = `已撒 ${samples.value} 个点，其中 ${inside.value} 个落在圆内；π ≈ 4 × ${inside.value}/${samples.value} = ${estimate.value.toFixed(4)}。`
  return samples.value < TOTAL
}

function reset(): void {
  frame.pause()
  samples.value = 0
  history.value = []
  codeLine.value = 0
  done.value = false
  narration.value =
    '在单位正方形里随机撒点，落在四分之一圆内的比例约为 π/4。样本越多，估计越稳，但误差只按 1/√N 变慢。'
  frame.drawNow()
}

watch(batch, reset)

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

  const narrow = stage.width < 520
  const side = narrow
    ? Math.min(stage.width - 80, stage.height - 150)
    : Math.min(stage.width - 80, stage.height - 100)
  const left = 40
  const top = 30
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
  ctx.fillText(`N = ${samples.value}`, left, 18)
  ctx.fillText(`π ≈ ${samples.value > 0 ? estimate.value.toFixed(4) : '—'}`, left + side - 96, 18)

  // 窄屏时把收敛曲线放到正方形下方，避免右侧曲线被挤成几像素
  const sparkX = narrow ? left : left + side + 30
  const sparkWidth = narrow ? Math.max(80, stage.width - 80) : stage.width - sparkX - 30
  const sparkY = narrow ? top + side + 26 : top + 30
  const sparkHeight = narrow ? 44 : 90
  ctx.fillStyle = palette.muted
  ctx.font = '11px system-ui, sans-serif'
  ctx.fillText('估计收敛', sparkX, sparkY - 10)
  ctx.strokeStyle = palette.line
  ctx.strokeRect(sparkX, sparkY, sparkWidth, sparkHeight)
  ctx.setLineDash([3, 3])
  ctx.strokeStyle = palette.win
  const piY = sparkY + sparkHeight - ((Math.PI - 2.6) / (3.6 - 2.6)) * sparkHeight
  ctx.beginPath()
  ctx.moveTo(sparkX, piY)
  ctx.lineTo(sparkX + sparkWidth, piY)
  ctx.stroke()
  ctx.setLineDash([])
  ctx.fillStyle = palette.subtle
  ctx.fillText('π', sparkX + sparkWidth - 12, piY - 4)

  if (history.value.length > 1) {
    // 早期估计可能落在 2.6~3.6 之外，裁剪到小图内部，避免画到别的区域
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
}
</script>

<template>
  <VizFrame
    title="蒙特卡洛 · 随机撒点估计 π"
    subtitle="每个点是一次独立采样；收敛曲线是 π 估计值随样本数的变化"
    stage-label="蒙特卡洛估计圆周率动画"
    :narration="narration"
    :pseudocode="[
      '设定采样次数 $N$ 与随机种子',
      'for $i$ in $1 \\dots N$:',
      '  $x_i \\leftarrow$ 从目标分布采样',
      '  $y_i \\leftarrow f(x_i)$',
      '估计 $\\leftarrow \\operatorname{mean}(y)$',
      '返回估计值',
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
        aria-label="蒙特卡洛动画：单位正方形内随机撒点，落在四分之一圆内的点着色，并附 π 估计值随样本数的收敛曲线。"
      />
    </template>

    <template #legend>
      <span class="flex items-center gap-1.5"><span class="inline-block h-2 w-2" :style="{ background: 'var(--color-cat-sim)' }" /> 圆内</span>
      <span class="flex items-center gap-1.5"><span class="inline-block h-2 w-2 bg-line-strong" /> 圆外</span>
      <span>绿色虚线是真实 π</span>
    </template>

    <template #params>
      <label class="block text-xs">
        <span class="flex justify-between text-ink-muted">
          <span>每步样本批次</span><span class="num">{{ batch }}</span>
        </span>
        <input v-model.number="batch" type="range" min="50" max="300" step="50" class="mt-1 w-full accent-brand" />
      </label>
      <p class="text-[11px] leading-relaxed text-ink-subtle">
        误差按 1/√N 收敛：想把误差减半，样本数要翻四倍。这是蒙特卡洛最大的优点，也是它最大的限制。
      </p>
    </template>
  </VizFrame>
</template>
