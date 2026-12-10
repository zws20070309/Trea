<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import VizFrame from './VizFrame.vue'
import { readPalette } from './palette'
import { useCanvasStage } from './useCanvasStage'
import { useSimLoop } from './useSimLoop'
import { factorAnalysis, makeFactorCorrelation } from '@/algorithms/factor'
import type { MetricItem } from './types'

const palette = readPalette()
const strength = ref(0.8)
const stepIndex = ref(0)
const codeLine = ref(0)
const narration = ref(
  '四个指标两两相关，背后可能只有两个潜在因子。因子分析先从相关矩阵里找特征值，再把前两个因子转成载荷箭头，看哪些指标落在同一方向上。',
)

const correlation = computed(() => makeFactorCorrelation(strength.value))
const result = computed(() => factorAnalysis(correlation.value))
const frame = useSimLoop({ step, draw, interval: 1000 })
const { playing, speed, done } = frame

const metrics = computed<MetricItem[]>(() => [
  { label: '因子 1 贡献', value: `${(result.value.explained[0]! * 100).toFixed(1)}%` },
  { label: '前两因子累计', value: `${(result.value.cumulative[1]! * 100).toFixed(1)}%` },
  { label: '特征值 λ₁', value: result.value.eigenvalues[0]!.toFixed(2) },
  { label: '指标数', value: '4' },
])

function step(): boolean {
  if (stepIndex.value >= 4) {
    narration.value = `前两个因子解释了 ${(result.value.cumulative[1]! * 100).toFixed(1)}% 的总方差，因此可以用二维载荷图概括四个指标的主要结构。`
    codeLine.value = 5
    return false
  }
  stepIndex.value++
  if (stepIndex.value === 1) {
    codeLine.value = 1
    narration.value = '第 1 步：先对指标标准化，再计算相关矩阵。颜色越深，两个指标的相关性越强。'
  } else if (stepIndex.value === 2) {
    codeLine.value = 2
    narration.value = `第 2 步：对相关矩阵做特征分解，得到特征值。前两个特征值分别为 ${result.value.eigenvalues[0]!.toFixed(2)} 和 ${result.value.eigenvalues[1]!.toFixed(2)}。`
  } else if (stepIndex.value === 3) {
    codeLine.value = 3
    narration.value = `第 3 步：取前两个特征向量乘以 √λ，得到四个指标在两个因子上的载荷。箭头越接近 1，说明该指标越能被这个因子解释。`
  } else {
    codeLine.value = 4
    narration.value = '第 4 步：看载荷图。指标 1、2 聚在因子 1 方向，指标 3、4 聚在因子 2 方向，这就是「两个潜在维度」的直观来源。'
  }
  return stepIndex.value < 4
}

function reset(): void {
  frame.pause()
  stepIndex.value = 0
  codeLine.value = 0
  done.value = false
  narration.value =
    '四个指标两两相关，背后可能只有两个潜在因子。因子分析先从相关矩阵里找特征值，再把前两个因子转成载荷箭头，看哪些指标落在同一方向上。'
  frame.drawNow()
}

watch(strength, reset)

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
  const top = 40
  const matrixSize = compact ? Math.min(stage.width * 0.44, 150) : Math.min(200, stage.width * 0.3)
  const cell = matrixSize / 4

  ctx.fillStyle = palette.muted
  ctx.font = '11px system-ui, sans-serif'
  ctx.fillText('相关矩阵 R', left, top - 12)

  for (let row = 0; row < 4; row++) {
    for (let column = 0; column < 4; column++) {
      const value = correlation.value[row]![column]!
      const x = left + column * cell
      const y = top + row * cell
      ctx.fillStyle = value >= 0 ? palette.category.data : palette.danger
      ctx.globalAlpha = 0.08 + Math.abs(value) * 0.55
      ctx.fillRect(x, y, cell - 1, cell - 1)
      ctx.globalAlpha = 1
      ctx.strokeStyle = palette.line
      ctx.strokeRect(x, y, cell - 1, cell - 1)
      ctx.fillStyle = palette.ink
      ctx.font = '9px system-ui, sans-serif'
      ctx.textAlign = 'center'
      ctx.fillText(value.toFixed(2), x + cell / 2, y + cell / 2 + 3)
      ctx.textAlign = 'left'
    }
  }

  const chartLeft = compact ? left : left + matrixSize + 48
  const chartTop = compact ? top + matrixSize + 38 : top
  const chartWidth = compact ? Math.max(110, stage.width - 88) : stage.width - chartLeft - 36
  const chartHeight = compact ? Math.max(60, stage.height - chartTop - 18) : matrixSize

  ctx.strokeStyle = palette.line
  ctx.strokeRect(chartLeft, chartTop, chartWidth, chartHeight)
  ctx.fillStyle = palette.muted
  ctx.font = '11px system-ui, sans-serif'
  ctx.fillText('特征值', chartLeft, chartTop - 10)
  const maxValue = Math.max(...result.value.eigenvalues, 1e-6)
  result.value.eigenvalues.forEach((value, index) => {
    const barWidth = (value / maxValue) * (chartWidth - 12)
    ctx.fillStyle = index < 2 ? palette.brand : palette.lineStrong
    ctx.globalAlpha = stepIndex.value >= 2 ? (index < 2 ? 0.8 : 0.4) : 0.22
    ctx.fillRect(chartLeft + 6, chartTop + 14 + index * 26, Math.max(1, barWidth), 14)
    ctx.globalAlpha = 1
    ctx.fillStyle = palette.subtle
    ctx.font = '9px system-ui, sans-serif'
    ctx.fillText(`λ${index + 1} ${value.toFixed(2)}`, chartLeft + 6, chartTop + 40 + index * 26)
  })

  if (!compact) {
    const plotLeft = chartLeft
    const plotTop = chartTop + chartHeight + 46
    const plotSize = Math.min(150, stage.height - plotTop - 30)
    if (plotSize > 40) {
      ctx.strokeStyle = palette.line
      ctx.strokeRect(plotLeft, plotTop, plotSize, plotSize)
      ctx.beginPath()
      ctx.moveTo(plotLeft + plotSize / 2, plotTop)
      ctx.lineTo(plotLeft + plotSize / 2, plotTop + plotSize)
      ctx.moveTo(plotLeft, plotTop + plotSize / 2)
      ctx.lineTo(plotLeft + plotSize, plotTop + plotSize / 2)
      ctx.stroke()
      ctx.fillStyle = palette.muted
      ctx.font = '10px system-ui, sans-serif'
      ctx.fillText('因子 1', plotLeft + plotSize - 34, plotTop + plotSize / 2 + 14)
      ctx.fillText('因子 2', plotLeft + plotSize / 2 + 6, plotTop + 10)

      ctx.globalAlpha = stepIndex.value >= 3 ? 1 : 0.22
      result.value.loadings.forEach((loading, index) => {
        const x = plotLeft + plotSize / 2 + loading.x * (plotSize * 0.42)
        const y = plotTop + plotSize / 2 - loading.y * (plotSize * 0.42)
        ctx.beginPath()
        ctx.moveTo(plotLeft + plotSize / 2, plotTop + plotSize / 2)
        ctx.lineTo(x, y)
        ctx.strokeStyle = palette.series[index % palette.series.length]!
        ctx.lineWidth = 1.8
        ctx.stroke()
        ctx.beginPath()
        ctx.arc(x, y, 3, 0, Math.PI * 2)
        ctx.fillStyle = palette.series[index % palette.series.length]!
        ctx.fill()
        ctx.fillStyle = palette.subtle
        ctx.font = '9px system-ui, sans-serif'
        ctx.fillText(`X${index + 1}`, x + 4, y - 4)
      })
      ctx.globalAlpha = 1
    }
  }

  if (stepIndex.value >= 4) {
    ctx.fillStyle = palette.win
    ctx.font = '11px system-ui, sans-serif'
    ctx.fillText(`前两因子累计解释 ${(result.value.cumulative[1]! * 100).toFixed(1)}%`, left, stage.height - 16)
  }
}
</script>

<template>
  <VizFrame
    title="因子分析 · 从相关矩阵到潜在因子"
    subtitle="左边是四个指标的相关矩阵；颜色越深相关越强，右侧是特征值与因子载荷"
    stage-label="因子分析载荷动画"
    :narration="narration"
    :pseudocode="[
      '对指标数据标准化',
      '计算相关系数矩阵 R',
      '求 R 的特征值与特征向量',
      '取前 k 个特征值，计算载荷 Λ',
      '必要时做正交旋转，解释因子含义',
      '计算因子得分并综合排序',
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
        aria-label="因子分析动画：相关矩阵热图、特征值柱状图与二维因子载荷图。"
      />
    </template>

    <template #legend>
      <span class="flex items-center gap-1.5"><span class="inline-block h-2.5 w-2.5 bg-cat-data" /> 正相关</span>
      <span class="flex items-center gap-1.5"><span class="inline-block h-2.5 w-2.5 bg-danger" /> 负相关</span>
      <span>箭头越长，载荷越高</span>
    </template>

    <template #params>
      <label class="block text-xs">
        <span class="flex justify-between text-ink-muted">
          <span>因子强度</span><span class="num">{{ strength.toFixed(1) }}</span>
        </span>
        <input v-model.number="strength" type="range" min="0.3" max="1" step="0.1" class="mt-1 w-full accent-brand" />
      </label>
      <p class="text-[11px] leading-relaxed text-ink-subtle">
        因子强度越高，指标间的相关性越强，前两个因子的累计贡献率也越高。
      </p>
    </template>
  </VizFrame>
</template>
