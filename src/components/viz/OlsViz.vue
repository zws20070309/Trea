<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import VizFrame from './VizFrame.vue'
import { readPalette } from './palette'
import { useCanvasStage } from './useCanvasStage'
import { useSimLoop } from './useSimLoop'
import { makeScatter, simpleOls } from '@/algorithms/regression'
import type { MetricItem } from './types'

const palette = readPalette()
const base = makeScatter(22, 20261207)
const outlier = ref(false)
const stepIndex = ref(0)
const codeLine = ref(0)
const narration = ref(
  '22 个散点。最小二乘要找到一条线，使所有竖直残差的平方和最小；它不要求每个点都贴着线，只要求总体平方误差最小。',
)

const points = computed(() =>
  outlier.value ? [...base, { x: 0.9, y: 0.96 }] : base,
)
const result = computed(() => simpleOls(points.value.map((p) => p.x), points.value.map((p) => p.y)))

const frame = useSimLoop({ step, draw, interval: 850 })
const { playing, speed, done } = frame

const metrics = computed<MetricItem[]>(() => [
  { label: '斜率', value: stepIndex.value >= 2 ? result.value.slope.toFixed(3) : '—' },
  { label: '截距', value: stepIndex.value >= 2 ? result.value.intercept.toFixed(3) : '—' },
  { label: 'R²', value: stepIndex.value >= 4 ? result.value.r2.toFixed(4) : '—' },
  { label: 'RMSE', value: stepIndex.value >= 4 ? result.value.rmse.toFixed(4) : '—' },
])

function step(): boolean {
  if (stepIndex.value >= 4) {
    narration.value = `完成。斜率 ${result.value.slope.toFixed(3)}，截距 ${result.value.intercept.toFixed(3)}，R²=${result.value.r2.toFixed(4)}，RMSE=${result.value.rmse.toFixed(4)}。${outlier.value ? '加入一个高杠杆点后，斜率和拟合线都被明显拉动了。' : '打开「加入高杠杆点」看看离群点如何改变这条线。'}`
    codeLine.value = 5
    return false
  }
  stepIndex.value++
  if (stepIndex.value === 1) {
    codeLine.value = 0
    narration.value = `第 1 步：分别计算 x 与 y 的均值；最小二乘线一定穿过点 (x̄, ȳ)。`
  } else if (stepIndex.value === 2) {
    codeLine.value = 1
    narration.value = `第 2 步：用协方差除以 x 的方差得到斜率 ${result.value.slope.toFixed(3)}，再代入均值得到截距 ${result.value.intercept.toFixed(3)}。`
  } else if (stepIndex.value === 3) {
    codeLine.value = 3
    narration.value = '第 3 步：每个点的残差是「实际 y 减去预测 y」。最小二乘最小化的正是这些竖直距离的平方和。'
  } else {
    codeLine.value = 4
    narration.value = `第 4 步：R²=${result.value.r2.toFixed(4)} 表示模型解释了约 ${(result.value.r2 * 100).toFixed(1)}% 的 y 方差；RMSE=${result.value.rmse.toFixed(4)}。`
  }
  return stepIndex.value < 4
}

function reset(): void {
  frame.pause()
  stepIndex.value = 0
  codeLine.value = 0
  done.value = false
  narration.value =
    '22 个散点。最小二乘要找到一条线，使所有竖直残差的平方和最小；它不要求每个点都贴着线，只要求总体平方误差最小。'
  frame.drawNow()
}

watch(outlier, reset)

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
  const top = 28
  const width = stage.width - 86
  const height = stage.height - 86
  const px = (value: number): number => left + value * width
  const py = (value: number): number => top + (1 - value) * height

  ctx.strokeStyle = palette.line
  ctx.lineWidth = 1
  ctx.strokeRect(left, top, width, height)
  for (let tick = 0; tick <= 5; tick++) {
    const value = tick / 5
    ctx.strokeStyle = palette.line
    ctx.globalAlpha = 0.5
    ctx.beginPath()
    ctx.moveTo(left, py(value))
    ctx.lineTo(left + width, py(value))
    ctx.stroke()
    ctx.beginPath()
    ctx.moveTo(px(value), top)
    ctx.lineTo(px(value), top + height)
    ctx.stroke()
    ctx.globalAlpha = 1
    ctx.fillStyle = palette.subtle
    ctx.font = '10px system-ui, sans-serif'
    ctx.textAlign = 'right'
    ctx.fillText(value.toFixed(1), left - 8, py(value) + 3)
    ctx.textAlign = 'center'
    ctx.fillText(value.toFixed(1), px(value), top + height + 16)
  }
  ctx.textAlign = 'left'
  ctx.fillStyle = palette.subtle
  ctx.fillText('x', left + width + 6, top + height + 4)
  ctx.fillText('y', left - 8, top - 8)

  if (stepIndex.value >= 1) {
    const meanX = points.value.reduce((sum, point) => sum + point.x, 0) / points.value.length
    const meanY = points.value.reduce((sum, point) => sum + point.y, 0) / points.value.length
    ctx.setLineDash([4, 4])
    ctx.strokeStyle = palette.lineStrong
    ctx.beginPath()
    ctx.moveTo(left, py(meanY))
    ctx.lineTo(left + width, py(meanY))
    ctx.stroke()
    ctx.beginPath()
    ctx.moveTo(px(meanX), top)
    ctx.lineTo(px(meanX), top + height)
    ctx.stroke()
    ctx.setLineDash([])
    ctx.fillStyle = palette.subtle
    ctx.fillText(`x̄=${meanX.toFixed(2)}  ȳ=${meanY.toFixed(2)}`, left + 8, top + 14)
  }

  if (stepIndex.value >= 2) {
    ctx.beginPath()
    ctx.moveTo(px(0), py(result.value.intercept))
    ctx.lineTo(px(1), py(result.value.intercept + result.value.slope))
    ctx.strokeStyle = palette.brand
    ctx.lineWidth = 2
    ctx.stroke()
  }

  points.value.forEach((point, index) => {
    const predicted = result.value.intercept + result.value.slope * point.x
    const isOutlier = outlier.value && index === points.value.length - 1
    if (stepIndex.value >= 3) {
      ctx.beginPath()
      ctx.moveTo(px(point.x), py(point.y))
      ctx.lineTo(px(point.x), py(predicted))
      ctx.strokeStyle = isOutlier ? palette.danger : palette.equiv
      ctx.globalAlpha = 0.6
      ctx.lineWidth = 1.2
      ctx.stroke()
      ctx.globalAlpha = 1
    }
    ctx.beginPath()
    ctx.arc(px(point.x), py(point.y), isOutlier ? 4.5 : 3.4, 0, Math.PI * 2)
    ctx.fillStyle = isOutlier ? palette.danger : palette.ink
    ctx.fill()
    ctx.strokeStyle = palette.paper
    ctx.lineWidth = 1.2
    ctx.stroke()
  })

  if (stepIndex.value >= 4) {
    ctx.fillStyle = palette.ink
    ctx.font = '11px system-ui, sans-serif'
    ctx.fillText(`R² = ${result.value.r2.toFixed(4)}`, left + width - 110, top + 16)
  }
}
</script>

<template>
  <VizFrame
    title="最小二乘 · 让残差平方和最小"
    subtitle="竖线是残差；加入一个远端高杠杆点，看整条线怎么被拉动"
    stage-label="最小二乘回归动画"
    :narration="narration"
    :pseudocode="[
      '构建设计矩阵 $X$（含截距列）',
      '$\\beta \\leftarrow (X^{\\top}X)^{-1}X^{\\top}y$',
      '$\\hat{y} \\leftarrow X\\beta$',
      '$r \\leftarrow y - \\hat{y}$',
      '计算 $R^2$、RMSE 与残差',
      '返回 $\\beta$、$R^2$、RMSE 与残差',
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
        aria-label="最小二乘回归动画：散点、蓝色拟合线、均值虚线与竖直残差线；红色点表示可选的高杠杆离群点。"
      />
    </template>

    <template #legend>
      <span class="flex items-center gap-1.5"><span class="inline-block h-2 w-2 rounded-full bg-ink" /> 样本</span>
      <span class="flex items-center gap-1.5"><span class="inline-block h-0.5 w-4 bg-brand" /> 拟合线</span>
      <span class="flex items-center gap-1.5"><span class="inline-block h-0.5 w-4" :style="{ background: 'var(--color-equiv)' }" /> 残差</span>
    </template>

    <template #params>
      <label class="flex min-h-11 items-center gap-2 text-xs text-ink-muted">
        <input v-model="outlier" type="checkbox" class="h-4 w-4 accent-brand" />
        加入一个高杠杆点
      </label>
      <p class="text-[11px] leading-relaxed text-ink-subtle">
        高杠杆点会同时改变斜率和截距，即使它离主体数据很远。这也是「先看散点图」比只看 R² 更重要的原因。
      </p>
    </template>
  </VizFrame>
</template>
