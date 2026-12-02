<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import VizFrame from './VizFrame.vue'
import { readPalette } from './palette'
import { useCanvasStage } from './useCanvasStage'
import { useSimLoop } from './useSimLoop'
import { makeTrendSeries } from '@/algorithms/regression'
import type { MetricItem } from './types'

const palette = readPalette()
const series = makeTrendSeries(18, 20261208)
const horizon = 4
const alpha = ref(0.35)
const beta = ref(0.15)

const cursor = ref(0)
const codeLine = ref(0)
const level = ref(series[0]!)
const trend = ref(series[1]! - series[0]!)
const fitted = ref<number[]>([series[0]!])
const forecast = ref<number[]>([])
const lastError = ref(0)
const narration = ref(
  '18 个月的带趋势序列。Holt 把序列拆成「水平」与「趋势」两层：水平跟踪当前值，趋势跟踪变化速度。',
)

const frame = useSimLoop({ step, draw, interval: 650 })
const { playing, speed, done } = frame

const metrics = computed<MetricItem[]>(() => [
  { label: '当前水平', value: level.value.toFixed(2) },
  { label: '当前趋势', value: trend.value.toFixed(3) },
  { label: '一步误差', value: lastError.value.toFixed(3) },
  { label: '已处理', value: `${cursor.value + 1} / ${series.length}` },
])

function step(): boolean {
  if (cursor.value >= series.length - 1) {
    if (forecast.value.length === 0) {
      forecast.value = Array.from({ length: horizon }, (_, index) => level.value + (index + 1) * trend.value)
      codeLine.value = 5
      narration.value = `预测未来 ${horizon} 期：${forecast.value.map((value) => value.toFixed(2)).join(' / ')}。水平 ${level.value.toFixed(2)}，趋势 ${trend.value.toFixed(3)}；趋势是常数外推，遇到结构变化会失效。`
      return false
    }
    return false
  }

  const index = cursor.value
  const prediction = level.value + trend.value
  const actual = series[index + 1]!
  lastError.value = actual - prediction
  fitted.value = [...fitted.value, prediction]
  const previousLevel = level.value
  level.value = alpha.value * actual + (1 - alpha.value) * (level.value + trend.value)
  trend.value = beta.value * (level.value - previousLevel) + (1 - beta.value) * trend.value
  cursor.value++
  // 每期先算一步预测，再更新水平与趋势；这里高亮最后完成的趋势更新
  codeLine.value = 3
  narration.value = `第 ${index + 2} 期：用「上一期水平 + 趋势」预测 ${prediction.toFixed(2)}，实际 ${actual.toFixed(2)}，误差 ${(actual - prediction).toFixed(2)}。水平更新为 ${level.value.toFixed(2)}，趋势更新为 ${trend.value.toFixed(3)}。`
  return true
}

function reset(): void {
  frame.pause()
  cursor.value = 0
  codeLine.value = 0
  level.value = series[0]!
  trend.value = series[1]! - series[0]!
  fitted.value = [series[0]!]
  forecast.value = []
  lastError.value = 0
  done.value = false
  narration.value =
    '18 个月的带趋势序列。Holt 把序列拆成「水平」与「趋势」两层：水平跟踪当前值，趋势跟踪变化速度。'
  frame.drawNow()
}

watch([alpha, beta], reset)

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

  const left = 54
  const top = 30
  const width = stage.width - 86
  const height = stage.height - 96
  const total = series.length + horizon
  const px = (index: number): number => left + (index / Math.max(1, total - 1)) * width

  const all = [...series, ...forecast.value]
  let low = Math.min(...all)
  let high = Math.max(...all)
  if (high - low < 1e-9) {
    high += 1
    low -= 1
  }
  const pad = (high - low) * 0.12
  low -= pad
  high += pad
  const py = (value: number): number => top + height - ((value - low) / (high - low)) * height

  ctx.strokeStyle = palette.line
  ctx.lineWidth = 1
  ctx.strokeRect(left, top, width, height)
  for (let tick = 0; tick <= 4; tick++) {
    const value = low + ((high - low) * tick) / 4
    ctx.globalAlpha = 0.55
    ctx.beginPath()
    ctx.moveTo(left, py(value))
    ctx.lineTo(left + width, py(value))
    ctx.stroke()
    ctx.globalAlpha = 1
    ctx.fillStyle = palette.subtle
    ctx.font = '10px system-ui, sans-serif'
    ctx.textAlign = 'right'
    ctx.fillText(value.toFixed(1), left - 8, py(value) + 3)
  }
  ctx.textAlign = 'left'

  ctx.beginPath()
  series.forEach((value, index) => {
    if (index === 0) ctx.moveTo(px(index), py(value))
    else ctx.lineTo(px(index), py(value))
  })
  ctx.strokeStyle = palette.ink
  ctx.lineWidth = 1.8
  ctx.stroke()
  series.forEach((value, index) => {
    ctx.beginPath()
    ctx.arc(px(index), py(value), 3.2, 0, Math.PI * 2)
    ctx.fillStyle = palette.ink
    ctx.fill()
  })

  if (fitted.value.length > 1) {
    ctx.beginPath()
    fitted.value.forEach((value, index) => {
      if (index === 0) ctx.moveTo(px(index), py(value))
      else ctx.lineTo(px(index), py(value))
    })
    ctx.strokeStyle = palette.category.prediction
    ctx.lineWidth = 2
    ctx.stroke()
  }

  if (forecast.value.length > 0) {
    ctx.beginPath()
    ctx.moveTo(px(cursor.value), py(series[cursor.value]!))
    forecast.value.forEach((value, index) => {
      ctx.lineTo(px(cursor.value + index + 1), py(value))
    })
    ctx.strokeStyle = palette.series[1]!
    ctx.lineWidth = 2
    ctx.setLineDash([5, 4])
    ctx.stroke()
    ctx.setLineDash([])
  }

  const markerX = px(cursor.value)
  ctx.setLineDash([3, 3])
  ctx.strokeStyle = palette.brand
  ctx.beginPath()
  ctx.moveTo(markerX, top)
  ctx.lineTo(markerX, top + height)
  ctx.stroke()
  ctx.setLineDash([])
  ctx.fillStyle = palette.muted
  ctx.font = '11px system-ui, sans-serif'
  ctx.fillText(`t = ${cursor.value + 1}`, markerX + 5, top + 12)
}
</script>

<template>
  <VizFrame
    title="Holt 指数平滑 · 水平与趋势"
    subtitle="每处理一期，拟合线延长一格；最后用当前水平与趋势外推"
    stage-label="Holt 指数平滑动画"
    :narration="narration"
    :pseudocode="[
      '$\\ell_0 \\leftarrow y_1$；$b_0 \\leftarrow y_2 - y_1$',
      'for $t$ in $2 \\dots n$:',
      '  $\\ell_t \\leftarrow \\alpha y_t + (1-\\alpha)(\\ell_{t-1} + b_{t-1})$',
      '  $b_t \\leftarrow \\beta(\\ell_t - \\ell_{t-1}) + (1-\\beta)b_{t-1}$',
      '  $\\hat{y}_t \\leftarrow \\ell_{t-1} + b_{t-1}$',
      '预测 $\\hat{y}_{n+h} \\leftarrow \\ell_n + h b_n$',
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
        aria-label="Holt 指数平滑动画：黑色是原始时间序列，绿色是逐期拟合，橙色虚线是未来外推，竖线标记当前处理到的期数。"
      />
    </template>

    <template #legend>
      <span class="flex items-center gap-1.5"><span class="inline-block h-0.5 w-4 bg-ink" /> 实际</span>
      <span class="flex items-center gap-1.5"><span class="inline-block h-0.5 w-4" :style="{ background: 'var(--color-cat-pred)' }" /> 拟合</span>
      <span class="flex items-center gap-1.5"><span class="inline-block h-0.5 w-4" :style="{ background: 'var(--color-s2)' }" /> 预测</span>
    </template>

    <template #params>
      <label class="block text-xs">
        <span class="flex justify-between text-ink-muted">
          <span>水平平滑 α</span><span class="num">{{ alpha.toFixed(2) }}</span>
        </span>
        <input v-model.number="alpha" type="range" min="0.05" max="0.9" step="0.05" class="mt-1 w-full accent-brand" />
      </label>
      <label class="block text-xs">
        <span class="flex justify-between text-ink-muted">
          <span>趋势平滑 β</span><span class="num">{{ beta.toFixed(2) }}</span>
        </span>
        <input v-model.number="beta" type="range" min="0.01" max="0.8" step="0.01" class="mt-1 w-full accent-brand" />
      </label>
      <p class="text-[11px] leading-relaxed text-ink-subtle">
        α 越大越相信最新观测，β 越大越相信最新趋势。两者都不是「越大越好」，要用验证集选择。
      </p>
    </template>
  </VizFrame>
</template>
