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

const cursor = ref(1)
const codeLine = ref(0)
/** 0 = 还没猜下一期；1 = 已给出预测、等待揭晓实际值 */
const phase = ref<0 | 1>(0)
const level = ref(series[1]!)
const trend = ref(series[1]! - series[0]!)
/** 滚动一步预测：每个原点只外推 1 期，随观测逐月前移 */
const fitted = ref<number[]>([series[0]!, series[1]!])
/** 多步外推只在最后计算一次，原点固定 */
const forecast = ref<number[]>([])
const lastError = ref<number | null>(null)
const scored = ref(0)
const lastReveal = ref<{
  index: number
  prediction: number
  actual: number
  oldLevel: number
  oldTrend: number
  newLevel: number
  newTrend: number
} | null>(null)
const narration = ref(
  '18 个月的带趋势序列。前两期只用来初始化：水平取 y₁，趋势取 y₂−y₁。之后每个月分两步：先用旧水平/趋势猜下一期，再揭晓实际值、误差与更新后的水平/趋势。',
)

const frame = useSimLoop({ step, draw, interval: 650 })
const { playing, speed, done } = frame

const metrics = computed<MetricItem[]>(() => [
  { label: '当前水平 ℓ', value: level.value.toFixed(2) },
  { label: '当前趋势 b', value: trend.value.toFixed(3) },
  {
    label: '一步误差',
    value: phase.value === 1 ? '待揭晓' : lastError.value === null ? '初始化' : lastError.value.toFixed(3),
  },
  { label: '已评分', value: `${scored.value} / ${series.length - 2}` },
  { label: '原点', value: `t = ${cursor.value + 1}${phase.value === 1 ? '（已猜）' : ''}` },
])

function step(): boolean {
  if (cursor.value >= series.length - 1) {
    if (forecast.value.length === 0) {
      forecast.value = Array.from({ length: horizon }, (_, index) => level.value + (index + 1) * trend.value)
      codeLine.value = 5
      narration.value = `从第 ${cursor.value + 1} 期这个原点一次外推 ${horizon} 期：${forecast.value.map((value) => value.toFixed(2)).join(' / ')}。这是一次多步：原点固定在 t=${cursor.value + 1}，共用同一组水平 ${level.value.toFixed(2)} 与趋势 ${trend.value.toFixed(3)}；换成滚动预测，每来一个月都要前移原点并重算水平与趋势。`
      return false
    }
    return false
  }

  if (phase.value === 0) {
    // 先猜：只展示旧水平、旧趋势与一步预测，不揭晓实际值
    phase.value = 1
    lastReveal.value = null
    lastError.value = null
    codeLine.value = 2
    narration.value = `第 ${cursor.value + 2} 期先不揭晓。旧水平 ℓ=${level.value.toFixed(3)}，旧趋势 b=${trend.value.toFixed(3)}，一步预测 ŷ=ℓ+b=${(level.value + trend.value).toFixed(3)}。下一条单步再显示实际值、误差和更新后的水平/趋势。`
    return true
  }

  const index = cursor.value
  const actual = series[index + 1]!
  const prediction = level.value + trend.value
  const oldLevel = level.value
  const oldTrend = trend.value
  const error = actual - prediction
  lastError.value = error
  scored.value++
  fitted.value = [...fitted.value, prediction]
  const newLevel = alpha.value * actual + (1 - alpha.value) * (oldLevel + oldTrend)
  const newTrend = beta.value * (newLevel - oldLevel) + (1 - beta.value) * oldTrend
  level.value = newLevel
  trend.value = newTrend
  lastReveal.value = {
    index: index + 1,
    prediction,
    actual,
    oldLevel,
    oldTrend,
    newLevel,
    newTrend,
  }
  cursor.value++
  phase.value = 0
  codeLine.value = 4
  narration.value = `第 ${index + 2} 期揭晓：实际 ${actual.toFixed(3)}，一步误差（实际−预测）${error.toFixed(3)}。旧水平 ${oldLevel.toFixed(3)} → 新水平 ${newLevel.toFixed(3)}；旧趋势 ${oldTrend.toFixed(3)} → 新趋势 ${newTrend.toFixed(3)}。`
  return true
}

function reset(): void {
  frame.pause()
  cursor.value = 1
  phase.value = 0
  codeLine.value = 0
  level.value = series[1]!
  trend.value = series[1]! - series[0]!
  fitted.value = [series[0]!, series[1]!]
  forecast.value = []
  lastError.value = null
  lastReveal.value = null
  scored.value = 0
  done.value = false
  narration.value =
    '18 个月的带趋势序列。前两期只用来初始化：水平取 y₁，趋势取 y₂−y₁。之后每个月分两步：先用旧水平/趋势猜下一期，再揭晓实际值、误差与更新后的水平/趋势。'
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
    // 滚动原点：每来一个月，原点前移一格，只外推一步
    for (let index = 1; index < fitted.value.length; index++) {
      ctx.beginPath()
      ctx.arc(px(index), top + height - 4, 1.8, 0, Math.PI * 2)
      ctx.fillStyle = palette.category.prediction
      ctx.globalAlpha = 0.55
      ctx.fill()
      ctx.globalAlpha = 1
    }
    ctx.fillStyle = palette.category.prediction
    ctx.font = '9px system-ui, sans-serif'
    ctx.textAlign = 'right'
    ctx.fillText('滚动一步：原点逐月前移', left + width - 4, top + height - 10)
    ctx.textAlign = 'left'
  }

  if (phase.value === 1 && cursor.value < series.length - 1) {
    // 先猜：空心圈是下一步的预测，实际值还没揭晓
    const guess = level.value + trend.value
    const guessX = px(cursor.value + 1)
    const guessY = py(guess)
    ctx.setLineDash([4, 4])
    ctx.strokeStyle = palette.brand
    ctx.lineWidth = 1.2
    ctx.beginPath()
    ctx.moveTo(px(cursor.value), py(series[cursor.value]!))
    ctx.lineTo(guessX, guessY)
    ctx.stroke()
    ctx.setLineDash([])
    ctx.beginPath()
    ctx.arc(guessX, guessY, 5, 0, Math.PI * 2)
    ctx.strokeStyle = palette.brand
    ctx.lineWidth = 2
    ctx.stroke()
    ctx.fillStyle = palette.brand
    ctx.font = '10px system-ui, sans-serif'
    ctx.fillText(
      `猜 ŷ=${guess.toFixed(2)}（ℓ+b）`,
      Math.min(guessX + 7, left + width - 96),
      guessY - 6,
    )
  }

  if (lastReveal.value) {
    const reveal = lastReveal.value
    const x = px(reveal.index)
    ctx.strokeStyle = palette.danger
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(x, py(reveal.prediction))
    ctx.lineTo(x, py(reveal.actual))
    ctx.stroke()
    ctx.fillStyle = palette.danger
    ctx.font = '9px system-ui, sans-serif'
    ctx.fillText(
      `误差 ${(reveal.actual - reveal.prediction).toFixed(2)}`,
      Math.min(x + 5, left + width - 70),
      (py(reveal.prediction) + py(reveal.actual)) / 2,
    )
  }

  if (forecast.value.length > 0) {
    const originIndex = series.length - 1
    ctx.beginPath()
    ctx.moveTo(px(originIndex), py(series[originIndex]!))
    forecast.value.forEach((value, index) => {
      ctx.lineTo(px(originIndex + index + 1), py(value))
    })
    ctx.strokeStyle = palette.series[1]!
    ctx.lineWidth = 2
    ctx.setLineDash([5, 4])
    ctx.stroke()
    ctx.setLineDash([])
    ctx.beginPath()
    ctx.moveTo(px(originIndex), top)
    ctx.lineTo(px(originIndex), top + height)
    ctx.strokeStyle = palette.series[1]!
    ctx.lineWidth = 1.2
    ctx.setLineDash([2, 3])
    ctx.stroke()
    ctx.setLineDash([])
    ctx.fillStyle = palette.series[1]!
    ctx.font = '9px system-ui, sans-serif'
    ctx.fillText(`多步原点 t=${originIndex + 1}（固定）`, px(originIndex) - 70, top + height - 26)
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
  ctx.fillText(`t = ${cursor.value + 1}`, markerX + 5, top + 40)
  ctx.fillStyle = palette.subtle
  ctx.font = '10px system-ui, sans-serif'
  ctx.fillText('前两期：初始化（不评分）', left + 6, top + 12)
  ctx.fillText(`ℓ=${level.value.toFixed(2)}  b=${trend.value.toFixed(3)}`, left + 6, top + 26)
}
</script>

<template>
  <VizFrame
    title="Holt 指数平滑 · 水平与趋势"
    subtitle="每个月分两步：先用旧水平/趋势猜下一期，再揭晓误差与更新值；滚动与多步原点分开标"
    stage-label="Holt 指数平滑动画"
    :narration="narration"
    :pseudocode="[
      '$\\ell_1 \\leftarrow y_1$；$b_1 \\leftarrow y_2 - y_1$（前两期只初始化）',
      'for $t$ in $3 \\dots n$:',
      '  $\\hat{y}_t \\leftarrow \\ell_{t-1} + b_{t-1}$',
      '  $\\ell_t \\leftarrow \\alpha y_t + (1-\\alpha)(\\ell_{t-1} + b_{t-1})$',
      '  $b_t \\leftarrow \\beta(\\ell_t - \\ell_{t-1}) + (1-\\beta)b_{t-1}$',
      '预测 $\\hat{y}_{n+h} \\leftarrow \\ell_n + h b_n$（多步，共用原点 $n$）',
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
        class="h-[360px] w-full sm:h-[420px] lg:h-[460px]"
        role="img"
        aria-label="Holt 指数平滑动画：黑色是原始序列，绿色是滚动一步预测，橙色虚线是从最后一个原点出发的多步外推；空心圈是先给出的下一步预测，红色竖线是揭晓后的误差。"
      />

      <div class="mt-2 rounded border border-line bg-paper-2 px-3 py-2 text-[11px] leading-relaxed">
        <div v-if="phase === 1" class="flex flex-wrap gap-x-3 gap-y-1 text-ink-muted">
          <span class="text-brand">先猜第 {{ cursor + 2 }} 期</span>
          <span>旧水平 ℓ = <span class="num text-ink">{{ level.toFixed(3) }}</span></span>
          <span>旧趋势 b = <span class="num text-ink">{{ trend.toFixed(3) }}</span></span>
          <span>一步预测 ℓ+b = <span class="num text-ink">{{ (level + trend).toFixed(3) }}</span></span>
          <span class="text-ink-subtle">下一步再揭晓实际值与更新值</span>
        </div>
        <div v-else-if="lastReveal" class="flex flex-wrap gap-x-3 gap-y-1 text-ink-muted">
          <span class="text-ink">第 {{ lastReveal.index + 1 }} 期揭晓</span>
          <span>旧水平 <span class="num text-ink">{{ lastReveal.oldLevel.toFixed(3) }}</span></span>
          <span>旧趋势 <span class="num text-ink">{{ lastReveal.oldTrend.toFixed(3) }}</span></span>
          <span>一步误差 <span class="num text-danger">{{ (lastReveal.actual - lastReveal.prediction).toFixed(3) }}</span></span>
          <span>新水平 <span class="num text-ink">{{ lastReveal.newLevel.toFixed(3) }}</span></span>
          <span>新趋势 <span class="num text-ink">{{ lastReveal.newTrend.toFixed(3) }}</span></span>
        </div>
        <div v-else class="text-ink-subtle">
          前两期只做初始化：ℓ₂ = y₂，b₂ = y₂ − y₁，不参与误差评分；从第 3 期起才有一步预测。
        </div>
        <p class="mt-1 text-ink-subtle">
          绿线是滚动一步预测：每个原点只外推 1 期，原点逐月前移（底部小点）；橙色虚线是最后的一次多步外推，
          原点固定在 t={{ series.length }}（{{ series.length }} 期观测），未来 4 步共用同一组 ℓ、b。
        </p>
      </div>
    </template>

    <template #legend>
      <span class="flex items-center gap-1.5"><span class="inline-block h-0.5 w-4 bg-ink" /> 实际</span>
      <span class="flex items-center gap-1.5"><span class="inline-block h-0.5 w-4" :style="{ background: 'var(--color-cat-pred)' }" /> 滚动一步预测</span>
      <span class="flex items-center gap-1.5"><span class="inline-block h-0.5 w-4" :style="{ background: 'var(--color-s2)' }" /> 多步外推</span>
      <span>前两期只做初始化；误差 = 实际 − 预测</span>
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
        单步时先只显示「猜」的预测，再显示实际值、一步误差和更新后的 ℓ、b，避免把预测和更新混在同一屏。
      </p>
      <p class="text-[11px] leading-relaxed text-ink-subtle">
        多步与滚动的区别在原点：多步只在 t={{ series.length }} 外推一次，未来 h 步共用同一组 ℓ、b；
        滚动预测每来一个月就把原点前移一格、重算 ℓ、b。两种口径的误差不能直接比较。
      </p>
    </template>
  </VizFrame>
</template>
