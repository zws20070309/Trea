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
const rotation = ref(0)
const stepIndex = ref(0)
const codeLine = ref(0)
const narration = ref(
  '四个指标两两相关，背后可能只有两个潜在因子。这里的载荷来自相关矩阵的特征分解（主成分式），旋转它只改变坐标轴的解释方向，不改变共同度、相关矩阵的近似与残差。',
)

const correlation = computed(() => makeFactorCorrelation(strength.value))
const result = computed(() => factorAnalysis(correlation.value))

const rotated = computed(() => {
  const radians = (rotation.value * Math.PI) / 180
  const cos = Math.cos(radians)
  const sin = Math.sin(radians)
  return result.value.loadings.map((loading) => ({
    x: loading.x * cos - loading.y * sin,
    y: loading.x * sin + loading.y * cos,
  }))
})

const reconstruction = computed(() =>
  correlation.value.map((_, row) =>
    correlation.value.map(
      (_, column) =>
        (rotated.value[row]?.x ?? 0) * (rotated.value[column]?.x ?? 0) +
        (rotated.value[row]?.y ?? 0) * (rotated.value[column]?.y ?? 0),
    ),
  ),
)

const residuals = computed(() =>
  correlation.value.map((row, i) => row.map((value, j) => value - (reconstruction.value[i]?.[j] ?? 0))),
)

const residualStats = computed(() => {
  let max = 0
  let total = 0
  let count = 0
  residuals.value.forEach((row, i) => {
    row.forEach((value, j) => {
      if (i === j) return
      max = Math.max(max, Math.abs(value))
      total += Math.abs(value)
      count++
    })
  })
  return { max, mean: count > 0 ? total / count : 0 }
})

const communalities = computed(() =>
  rotated.value.map((loading) => Math.min(1, loading.x * loading.x + loading.y * loading.y)),
)
const meanCommunality = computed(
  () => communalities.value.reduce((sum, value) => sum + value, 0) / Math.max(1, communalities.value.length),
)

const frame = useSimLoop({ step, draw, interval: 1000 })
const { playing, speed, done } = frame

const metrics = computed<MetricItem[]>(() => [
  { label: '因子 1 贡献', value: `${(result.value.explained[0]! * 100).toFixed(1)}%` },
  { label: '前两因子累计', value: `${(result.value.cumulative[1]! * 100).toFixed(1)}%` },
  { label: '旋转角', value: `${rotation.value}°` },
  { label: '平均共同度', value: meanCommunality.value.toFixed(2) },
  { label: '平均独特方差', value: (1 - meanCommunality.value).toFixed(2) },
  { label: '最大 |残差|', value: residualStats.value.max.toFixed(3) },
])

function step(): boolean {
  if (stepIndex.value >= 3) {
    narration.value = `前两个因子解释了 ${(result.value.cumulative[1]! * 100).toFixed(1)}% 的总方差。相关矩阵用两个因子近似后，非对角残差最大 ${residualStats.value.max.toFixed(3)}、平均 ${residualStats.value.mean.toFixed(3)}；对角线残差就是独特方差。旋转 ${rotation.value}° 后这些量不变。`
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
  } else {
    codeLine.value = 3
    narration.value = '第 3 步：取前两个特征向量乘以 √λ 得到主成分式载荷。它不是共同因子模型的极大似然/主因子解；PCA 也不区分共同方差与独特方差。'
  }
  return stepIndex.value < 3
}

function reset(): void {
  frame.pause()
  stepIndex.value = 0
  codeLine.value = 0
  done.value = false
  narration.value =
    '四个指标两两相关，背后可能只有两个潜在因子。这里的载荷来自相关矩阵的特征分解（主成分式），旋转它只改变坐标轴的解释方向，不改变共同度、相关矩阵的近似与残差。'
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

function drawHeat(
  ctx: CanvasRenderingContext2D,
  matrix: number[][],
  left: number,
  top: number,
  cell: number,
  labelText: string,
  scale: number,
): void {
  ctx.fillStyle = palette.muted
  ctx.font = '10px system-ui, sans-serif'
  ctx.fillText(labelText, left, top - 10)
  for (let row = 0; row < 4; row++) {
    for (let column = 0; column < 4; column++) {
      const value = matrix[row]?.[column] ?? 0
      const x = left + column * cell
      const y = top + row * cell
      ctx.fillStyle = value >= 0 ? palette.category.data : palette.danger
      ctx.globalAlpha = 0.08 + Math.min(1, Math.abs(value) / scale) * 0.6
      ctx.fillRect(x, y, cell - 1, cell - 1)
      ctx.globalAlpha = 1
      ctx.strokeStyle = palette.line
      ctx.strokeRect(x, y, cell - 1, cell - 1)
      if (cell >= 22) {
        ctx.fillStyle = palette.ink
        ctx.font = '9px system-ui, sans-serif'
        ctx.textAlign = 'center'
        ctx.fillText(value.toFixed(2), x + cell / 2, y + cell / 2 + 3)
        ctx.textAlign = 'left'
      }
    }
  }
}

function draw(_alpha: number): void {
  const ctx = context()
  const stage = size()
  if (!ctx || stage.width === 0) return
  ctx.clearRect(0, 0, stage.width, stage.height)
  ctx.fillStyle = palette.paper
  ctx.fillRect(0, 0, stage.width, stage.height)

  const compact = stage.width < 560
  const left = 34
  const top = 32
  const cell = compact ? 22 : 28
  const matrixSize = cell * 4
  drawHeat(ctx, correlation.value, left, top, cell, '相关矩阵 R', 1)

  const plotLeft = compact ? left + matrixSize + 26 : left + matrixSize + 50
  const plotSize = compact ? Math.min(120, stage.width - plotLeft - 20) : Math.min(170, stage.width * 0.3)
  const plotTop = top
  ctx.strokeStyle = palette.line
  ctx.strokeRect(plotLeft, plotTop, plotSize, plotSize)
  const centerX = plotLeft + plotSize / 2
  const centerY = plotTop + plotSize / 2
  ctx.beginPath()
  ctx.moveTo(centerX, plotTop)
  ctx.lineTo(centerX, plotTop + plotSize)
  ctx.moveTo(plotLeft, centerY)
  ctx.lineTo(plotLeft + plotSize, centerY)
  ctx.stroke()
  ctx.fillStyle = palette.muted
  ctx.font = '9px system-ui, sans-serif'
  ctx.fillText(`因子 1′`, plotLeft + plotSize - 34, centerY + 12)
  ctx.fillText(`因子 2′`, centerX + 4, plotTop + 10)

  const radians = (rotation.value * Math.PI) / 180
  ctx.strokeStyle = palette.brand
  ctx.globalAlpha = 0.45
  ctx.setLineDash([4, 3])
  ctx.beginPath()
  ctx.moveTo(centerX, centerY)
  ctx.lineTo(centerX + Math.cos(radians) * plotSize * 0.46, centerY - Math.sin(radians) * plotSize * 0.46)
  ctx.stroke()
  ctx.setLineDash([])
  ctx.globalAlpha = 1

  rotated.value.forEach((loading, index) => {
    const x = centerX + loading.x * (plotSize * 0.44)
    const y = centerY - loading.y * (plotSize * 0.44)
    ctx.beginPath()
    ctx.moveTo(centerX, centerY)
    ctx.lineTo(x, y)
    ctx.strokeStyle = palette.series[index % palette.series.length]!
    ctx.lineWidth = 1.8
    ctx.globalAlpha = stepIndex.value >= 3 ? 1 : 0.4
    ctx.stroke()
    ctx.globalAlpha = 1
    ctx.beginPath()
    ctx.arc(x, y, 2.6, 0, Math.PI * 2)
    ctx.fillStyle = palette.series[index % palette.series.length]!
    ctx.fill()
    ctx.fillStyle = palette.subtle
    ctx.font = '9px system-ui, sans-serif'
    ctx.fillText(`X${index + 1}`, x + 3, y - 3)
  })
  ctx.fillStyle = palette.subtle
  ctx.font = '9px system-ui, sans-serif'
  ctx.fillText(`载荷旋转 ${rotation.value}°`, plotLeft, plotTop + plotSize + 13)

  const residualTop = compact ? top + matrixSize + 34 : top + matrixSize + 38
  const residualCell = compact ? 18 : 24
  drawHeat(ctx, residuals.value, left, residualTop, residualCell, '重构残差 R − ΛΛᵀ', 0.4)
  ctx.fillStyle = palette.subtle
  ctx.font = '9px system-ui, sans-serif'
  ctx.fillText(
    `max ${residualStats.value.max.toFixed(3)} · mean ${residualStats.value.mean.toFixed(3)}；对角线 = 独特方差`,
    left + residualCell * 4 + 14,
    residualTop + 18,
  )
  ctx.fillText(
    `平均共同度 ${meanCommunality.value.toFixed(2)} · 主成分式载荷`,
    left + residualCell * 4 + 14,
    residualTop + 34,
  )

  ctx.fillStyle = palette.muted
  ctx.font = '10px system-ui, sans-serif'
  ctx.fillText(
    `前两因子累计 ${(result.value.cumulative[1]! * 100).toFixed(1)}% · 旋转不改变共同度与残差`,
    12,
    15,
  )
}
</script>

<template>
  <VizFrame
    title="因子分析 · 从相关矩阵到潜在因子"
    subtitle="旋转载荷图，同时看相关矩阵用两个因子近似后的重构与残差；当前是主成分式载荷示意"
    stage-label="因子分析载荷动画"
    :narration="narration"
    :pseudocode="[
      '对指标数据标准化',
      '计算相关系数矩阵 R',
      '求 R 的特征值与特征向量',
      '取前 k 个特征值，计算载荷 Λ',
      '计算共同度 h² 与独特方差 1−h²',
      '旋转 Λ，观察解释方向（不改变拟合）',
      '用 ΛΛᵀ 近似 R，检查残差',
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
        aria-label="因子分析动画：相关矩阵热图、可旋转的二维载荷箭头，以及相关矩阵的重构残差热图。"
      />
    </template>

    <template #legend>
      <span class="flex items-center gap-1.5"><span class="inline-block h-2.5 w-2.5 bg-cat-data" /> 正相关/正残差</span>
      <span class="flex items-center gap-1.5"><span class="inline-block h-2.5 w-2.5 bg-danger" /> 负相关/负残差</span>
      <span>箭头越长，载荷越高；旋转只改解释方向</span>
    </template>

    <template #params>
      <label class="block text-xs">
        <span class="flex justify-between text-ink-muted">
          <span>因子强度</span><span class="num">{{ strength.toFixed(1) }}</span>
        </span>
        <input v-model.number="strength" type="range" min="0.3" max="1" step="0.1" class="mt-1 w-full accent-brand" />
      </label>
      <label class="block text-xs">
        <span class="flex justify-between text-ink-muted">
          <span>载荷旋转角</span><span class="num">{{ rotation }}°</span>
        </span>
        <input v-model.number="rotation" type="range" min="0" max="90" step="5" class="mt-1 w-full accent-brand" />
      </label>
      <p class="text-[11px] leading-relaxed text-ink-subtle">
        这里对完整相关矩阵做特征分解，载荷 Λ=V·√λ 属于主成分式载荷示意；它不是共同因子模型的极大似然解或主因子解。
        与 PCA 的区别：PCA 只做方差分解，不设独特方差/误差项；因子分析若声称共同因子，应报告共同度、独特方差与估计方法。
        旋转是正交变换，共同度、ΛΛᵀ 近似和残差都不会变，变的只是你对因子的命名。
      </p>
    </template>
  </VizFrame>
</template>
