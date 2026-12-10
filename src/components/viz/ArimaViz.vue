<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import VizFrame from './VizFrame.vue'
import { readPalette } from './palette'
import { useCanvasStage } from './useCanvasStage'
import { useSimLoop } from './useSimLoop'
import { arimaForecast, makeArimaSeries } from '@/algorithms/arima'
import type { MetricItem } from './types'

const palette = readPalette()
const phi = ref(0.6)
const horizon = ref(6)
const stepIndex = ref(0)
const codeLine = ref(0)
const narration = ref(
  '原始序列带着上升趋势，直接做自相关会被趋势主导。ARIMA 先做一阶差分，把趋势拿掉，再在平稳的差分序列上找自相关结构。',
)

const series = computed(() => makeArimaSeries(48, 0.6, 0.3))
const forecast = computed(() => arimaForecast(series.value.values, phi.value, 0.3, horizon.value))
const frame = useSimLoop({ step, draw, interval: 900 })
const { playing, speed, done } = frame

const metrics = computed<MetricItem[]>(() => {
  const differences = series.value.differences
  const mean = differences.reduce((sum, value) => sum + value, 0) / Math.max(1, differences.length)
  return [
    { label: '差分后均值', value: mean.toFixed(3) },
    { label: 'ACF(1)', value: series.value.acf[1]!.toFixed(3) },
    { label: '模型 φ', value: phi.value.toFixed(2) },
    {
      label: '下一步预测',
      value: forecast.value.forecast[0]?.toFixed(2) ?? '—',
    },
  ]
})

function step(): boolean {
  if (stepIndex.value >= 5) {
    narration.value = `一阶差分后 ACF 快速衰减，ARIMA(1,1,1) 给出未来 ${horizon.value} 步预测；下一步约 ${forecast.value.forecast[0]?.toFixed(2)}。步长越大，预测区间越宽。`
    codeLine.value = 6
    return false
  }
  stepIndex.value++
  if (stepIndex.value === 1) {
    codeLine.value = 1
    narration.value = '第 1 步：做一阶差分 z_t=y_t−y_{t−1}。原来的上升趋势被拿掉，序列围绕 0 上下波动。'
  } else if (stepIndex.value === 2) {
    codeLine.value = 2
    narration.value = `第 2 步：计算差分序列的 ACF。ACF(1)=${series.value.acf[1]!.toFixed(2)}，随后快速衰减，提示可以用低阶 AR/MA 结构描述。`
  } else if (stepIndex.value === 3) {
    codeLine.value = 3
    narration.value = `第 3 步：估计模型参数。这里固定 θ=0.3，拖动 φ 可以看预测对自回归强度的敏感程度。`
  } else if (stepIndex.value === 4) {
    codeLine.value = 4
    narration.value = '第 4 步：检查残差是否接近白噪声；若仍有明显自相关，说明阶数不够，需要回到定阶步骤。'
  } else {
    codeLine.value = 6
    narration.value = `第 5 步：把差分预测累加回原尺度，得到未来 ${horizon.value} 步预测。虚线是点预测，浅色带是随步长扩大的预测区间。`
  }
  return stepIndex.value < 5
}

function reset(): void {
  frame.pause()
  stepIndex.value = 0
  codeLine.value = 0
  done.value = false
  narration.value =
    '原始序列带着上升趋势，直接做自相关会被趋势主导。ARIMA 先做一阶差分，把趋势拿掉，再在平稳的差分序列上找自相关结构。'
  frame.drawNow()
}

watch([phi, horizon], reset)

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
  const left = 48
  const top = 28
  const width = stage.width - 84
  const mainHeight = compact ? 148 : 214
  const middleTop = top + mainHeight + (compact ? 44 : 56)
  const middleHeight = compact ? 82 : 112
  const values = series.value.values
  const total = values.length + horizon.value
  const forecastValues = forecast.value.forecast
  const bandValues = forecastValues.map((value, index) => value + (forecast.value.band[index] ?? 0))
  const bandLows = forecastValues.map((value, index) => value - (forecast.value.band[index] ?? 0))
  const minValue = Math.min(...values, ...bandLows) - 2
  const maxValue = Math.max(...values, ...bandValues) + 2
  const px = (index: number): number => left + (index / Math.max(1, total - 1)) * width
  const py = (value: number): number => top + ((maxValue - value) / (maxValue - minValue)) * mainHeight

  ctx.strokeStyle = palette.line
  ctx.lineWidth = 1
  ctx.strokeRect(left, top, width, mainHeight)
  ctx.fillStyle = palette.subtle
  ctx.font = '10px system-ui, sans-serif'
  ctx.fillText('y_t', left - 28, top - 8)
  ctx.fillText('时间', left + width - 24, top + mainHeight + 15)

  // 原始序列
  ctx.beginPath()
  values.forEach((value, index) => {
    if (index === 0) ctx.moveTo(px(index), py(value))
    else ctx.lineTo(px(index), py(value))
  })
  ctx.strokeStyle = palette.category.prediction
  ctx.lineWidth = 1.8
  ctx.stroke()

  values.forEach((value, index) => {
    if (index % 3 !== 0) return
    ctx.beginPath()
    ctx.arc(px(index), py(value), 1.8, 0, Math.PI * 2)
    ctx.fillStyle = palette.category.prediction
    ctx.fill()
  })

  // 预测区间与预测线
  if (stepIndex.value >= 4) {
    const lastX = px(values.length - 1)
    const lastY = py(values[values.length - 1]!)
    ctx.beginPath()
    ctx.moveTo(lastX, lastY)
    forecast.value.forecast.forEach((value, index) => {
      ctx.lineTo(px(values.length + index), py(value))
    })
    ctx.strokeStyle = palette.brand
    ctx.lineWidth = 2
    ctx.setLineDash([5, 4])
    ctx.stroke()
    ctx.setLineDash([])

    ctx.beginPath()
    forecast.value.forecast.forEach((value, index) => {
      const x = px(values.length + index)
      const semi = (forecast.value.band[index] ?? 0)
      if (index === 0) ctx.moveTo(x, py(value + semi))
      else ctx.lineTo(x, py(value + semi))
    })
    for (let index = forecast.value.forecast.length - 1; index >= 0; index--) {
      const value = forecast.value.forecast[index]!
      const semi = forecast.value.band[index] ?? 0
      ctx.lineTo(px(values.length + index), py(value - semi))
    }
    ctx.closePath()
    ctx.fillStyle = palette.brand
    ctx.globalAlpha = 0.12
    ctx.fill()
    ctx.globalAlpha = 1

    ctx.fillStyle = palette.brand
    ctx.font = '10px system-ui, sans-serif'
    ctx.fillText('预测', px(values.length) + 4, top + 14)
  }

  // 中层面板：差分序列或 ACF
  ctx.strokeStyle = palette.line
  ctx.strokeRect(left, middleTop, width, middleHeight)
  ctx.fillStyle = palette.muted
  ctx.font = '10px system-ui, sans-serif'
  if (stepIndex.value === 1) {
    ctx.fillText('一阶差分 z_t = y_t − y_{t−1}', left + 6, middleTop - 8)
    const differences = series.value.differences
    const minDiff = Math.min(...differences) - 0.2
    const maxDiff = Math.max(...differences) + 0.2
    const dy = (value: number): number =>
      middleTop + ((maxDiff - value) / (maxDiff - minDiff)) * middleHeight
    ctx.beginPath()
    ctx.moveTo(left, dy(0))
    ctx.lineTo(left + width, dy(0))
    ctx.strokeStyle = palette.lineStrong
    ctx.globalAlpha = 0.5
    ctx.stroke()
    ctx.globalAlpha = 1
    ctx.beginPath()
    differences.forEach((value, index) => {
      const x = left + (index / Math.max(1, differences.length - 1)) * width
      if (index === 0) ctx.moveTo(x, dy(value))
      else ctx.lineTo(x, dy(value))
    })
    ctx.strokeStyle = palette.brand
    ctx.lineWidth = 1.6
    ctx.stroke()
  } else if (stepIndex.value >= 2) {
    ctx.fillText('差分序列的 ACF：柱越短，相关性越弱', left + 6, middleTop - 8)
    const acf = series.value.acf
    const barWidth = width / acf.length
    const zeroY = middleTop + middleHeight / 2
    const limit = 1.96 / Math.sqrt(series.value.differences.length)
    ctx.setLineDash([3, 3])
    ctx.strokeStyle = palette.lineStrong
    ctx.beginPath()
    ctx.moveTo(left, zeroY - limit * (middleHeight / 2))
    ctx.lineTo(left + width, zeroY - limit * (middleHeight / 2))
    ctx.moveTo(left, zeroY + limit * (middleHeight / 2))
    ctx.lineTo(left + width, zeroY + limit * (middleHeight / 2))
    ctx.stroke()
    ctx.setLineDash([])
    ctx.beginPath()
    ctx.moveTo(left, zeroY)
    ctx.lineTo(left + width, zeroY)
    ctx.stroke()
    acf.forEach((value, index) => {
      const x = left + index * barWidth + barWidth / 2
      const height = value * (middleHeight / 2)
      ctx.fillStyle = index === 0 ? palette.lineStrong : palette.category.prediction
      ctx.globalAlpha = index === 0 ? 0.4 : 0.75
      ctx.fillRect(x - Math.max(2, barWidth * 0.18), zeroY, Math.max(3, barWidth * 0.36), -height)
      ctx.globalAlpha = 1
      ctx.fillStyle = palette.subtle
      ctx.font = '9px system-ui, sans-serif'
      ctx.textAlign = 'center'
      ctx.fillText(String(index), x, middleTop + middleHeight + 14)
      ctx.textAlign = 'left'
    })
    ctx.fillStyle = palette.subtle
    ctx.fillText('滞后 k', left + width - 34, middleTop + middleHeight + 28)
  } else {
    ctx.fillStyle = palette.subtle
    ctx.fillText('先差分，再计算 ACF / PACF', left + 6, middleTop + middleHeight / 2 + 3)
  }
}
</script>

<template>
  <VizFrame
    title="ARIMA · 差分、ACF 与短期预测"
    subtitle="上方是原始趋势序列；下方在差分后显示平稳序列或自相关函数"
    stage-label="ARIMA 时间序列动画"
    :narration="narration"
    :pseudocode="[
      '输入序列 y₁ … yₙ',
      '做 d 次差分，得到平稳序列 z',
      '计算 ACF/PACF，初选 p, q',
      '估计 φ₁…φₚ 与 θ₁…θ_q',
      '用 Ljung-Box 检验残差白噪声',
      '递推 ẑₙ₊ₕ，再累加回 ŷₙ₊ₕ',
      '返回预测值与预测区间',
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
        aria-label="ARIMA 动画：带趋势的原始序列、一阶差分、自相关函数与未来预测区间。"
      />
    </template>

    <template #legend>
      <span class="flex items-center gap-1.5"><span class="inline-block h-0.5 w-4 bg-cat-pred" /> 原始序列</span>
      <span class="flex items-center gap-1.5"><span class="inline-block h-0.5 w-4 border-t border-dashed border-brand" /> 预测</span>
      <span>浅色带随预测步长变宽</span>
    </template>

    <template #params>
      <label class="block text-xs">
        <span class="flex justify-between text-ink-muted">
          <span>自回归系数 φ</span><span class="num">{{ phi.toFixed(2) }}</span>
        </span>
        <input v-model.number="phi" type="range" min="0" max="0.9" step="0.05" class="mt-1 w-full accent-brand" />
      </label>
      <label class="block text-xs">
        <span class="flex justify-between text-ink-muted">
          <span>预测步长 h</span><span class="num">{{ horizon }}</span>
        </span>
        <input v-model.number="horizon" type="range" min="2" max="10" step="1" class="mt-1 w-full accent-brand" />
      </label>
      <p class="text-[11px] leading-relaxed text-ink-subtle">
        数据由固定的 ARIMA(1,1,1) 生成；φ 是模型估计参数。φ 越接近 1，预测越依赖最近的差分值。
      </p>
    </template>
  </VizFrame>
</template>