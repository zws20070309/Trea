<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import VizFrame from './VizFrame.vue'
import { readPalette } from './palette'
import { plotArea, useCanvasStage } from './useCanvasStage'
import { useSimLoop } from './useSimLoop'
import { makePcaPoints, pca2d } from '@/algorithms/pca'
import type { MetricItem } from './types'

const palette = readPalette()
const correlation = ref(0.85)
const stepIndex = ref(0)
const codeLine = ref(0)
const narration = ref(
  '一团相关的二维点。PCA 以均值为中心，找协方差矩阵方差最大的方向作为第一主成分；把点投影到这个方向，就用一维尽量保留了原来的变化。',
)

const points = computed(() => makePcaPoints(correlation.value))
const result = computed(() => pca2d(points.value))
const frame = useSimLoop({ step, draw, interval: 850 })
const { playing, speed, done } = frame

const metrics = computed<MetricItem[]>(() => [
  { label: 'PC1 解释率', value: `${(result.value.explained * 100).toFixed(1)}%` },
  { label: 'λ₁', value: result.value.eigenvalues[0].toFixed(4) },
  { label: 'λ₂', value: result.value.eigenvalues[1].toFixed(4) },
  { label: '相关系数', value: correlation.value.toFixed(2) },
])

function step(): boolean {
  if (stepIndex.value >= 3) {
    narration.value = `PC1 解释了 ${(result.value.explained * 100).toFixed(1)}% 的方差。主成分是数据的方差方向，不一定有业务含义；解释载荷比给主成分起名字更重要。`
    codeLine.value = 6
    return false
  }
  stepIndex.value++
  if (stepIndex.value === 1) {
    codeLine.value = 0
    narration.value = '第 1 步：求两个特征的均值并标出数据中心；PCA 只关心围绕均值的变化，不关心数据的绝对位置。'
  } else if (stepIndex.value === 2) {
    codeLine.value = 2
    narration.value = `第 2 步：对协方差矩阵做特征分解，得到两个互相垂直的主成分。λ₁=${result.value.eigenvalues[0].toFixed(4)}，λ₂=${result.value.eigenvalues[1].toFixed(4)}。`
  } else {
    codeLine.value = 5
    narration.value = `第 3 步：把每个点投影到 PC1，用一维坐标近似原来的二维位置；解释率 ${(result.value.explained * 100).toFixed(1)}%。`
  }
  return stepIndex.value < 3
}

function reset(): void {
  frame.pause()
  stepIndex.value = 0
  codeLine.value = 0
  done.value = false
  narration.value =
    '一团相关的二维点。PCA 以均值为中心，找协方差矩阵方差最大的方向作为第一主成分；把点投影到这个方向，就用一维尽量保留了原来的变化。'
  frame.drawNow()
}

watch(correlation, reset)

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

  const area = plotArea(stage, { top: 24, right: 24, bottom: 24, left: 24 })
  const px = (x: number): number => area.x(x)
  const py = (y: number): number => area.y(y)

  ctx.strokeStyle = palette.line
  ctx.strokeRect(px(0), py(1), area.width, area.height)

  points.value.forEach((point) => {
    ctx.beginPath()
    ctx.arc(px(point.x), py(point.y), 2.8, 0, Math.PI * 2)
    ctx.fillStyle = palette.category.data
    ctx.globalAlpha = 0.55
    ctx.fill()
  })
  ctx.globalAlpha = 1

  const mean = result.value.mean
  if (stepIndex.value >= 1) {
    ctx.strokeStyle = palette.ink
    ctx.lineWidth = 1.4
    const cx = px(mean.x)
    const cy = py(mean.y)
    ctx.beginPath()
    ctx.moveTo(cx - 6, cy)
    ctx.lineTo(cx + 6, cy)
    ctx.moveTo(cx, cy - 6)
    ctx.lineTo(cx, cy + 6)
    ctx.stroke()
  }

  if (stepIndex.value >= 2) {
    const drawAxis = (
      axis: { x: number; y: number },
      length: number,
      color: string,
      label: string,
    ): void => {
      const start = { x: mean.x - axis.x * length, y: mean.y - axis.y * length }
      const end = { x: mean.x + axis.x * length, y: mean.y + axis.y * length }
      ctx.beginPath()
      ctx.moveTo(px(start.x), py(start.y))
      ctx.lineTo(px(end.x), py(end.y))
      ctx.strokeStyle = color
      ctx.lineWidth = 2
      ctx.stroke()
      ctx.fillStyle = color
      ctx.font = '11px system-ui, sans-serif'
      ctx.fillText(label, px(end.x) + 4, py(end.y) - 4)
    }
    drawAxis(result.value.axis1, 0.3, palette.category.data, 'PC1')
    drawAxis(
      result.value.axis2,
      0.3 * Math.sqrt(Math.max(0.02, result.value.eigenvalues[1] / Math.max(1e-9, result.value.eigenvalues[0]))),
      palette.muted,
      'PC2',
    )
  }

  if (stepIndex.value >= 3) {
    const axis = result.value.axis1
    points.value.forEach((point, index) => {
      const dx = point.x - mean.x
      const dy = point.y - mean.y
      const t = dx * axis.x + dy * axis.y
      const projection = { x: mean.x + t * axis.x, y: mean.y + t * axis.y }
      ctx.beginPath()
      ctx.moveTo(px(point.x), py(point.y))
      ctx.lineTo(px(projection.x), py(projection.y))
      ctx.strokeStyle = palette.lineStrong
      ctx.globalAlpha = 0.25
      ctx.lineWidth = 0.8
      ctx.stroke()
      ctx.globalAlpha = 1
      if (index % 2 === 0) {
        ctx.beginPath()
        ctx.arc(px(projection.x), py(projection.y), 1.6, 0, Math.PI * 2)
        ctx.fillStyle = palette.ink
        ctx.fill()
      }
    })
  }

  ctx.fillStyle = palette.muted
  ctx.font = '11px system-ui, sans-serif'
  ctx.fillText(`相关 ${correlation.value.toFixed(2)} · PC1 解释 ${(result.value.explained * 100).toFixed(1)}%`, 12, 16)
}
</script>

<template>
  <VizFrame
    title="主成分分析 · 找到方差最大的方向"
    subtitle="黑色十字是均值，蓝色轴是第一主成分；最后把点投影到 PC1 上"
    stage-label="主成分分析降维动画"
    :narration="narration"
    :pseudocode="[
      '$X \\leftarrow$ 中心化后的数据（示例两列同量纲）',
      '$\\Sigma \\leftarrow \\operatorname{cov}(X)$',
      '求 $\\Sigma$ 的特征值 $\\lambda$ 与特征向量 $w$',
      '按 $\\lambda$ 降序排列',
      '取前 $k$ 个 $w$ 组成 $W$',
      '$Z \\leftarrow XW$',
      '返回 $Z$ 与方差解释率',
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
        aria-label="主成分分析动画：相关点云、均值十字、两条主成分轴，以及点在第一主成分上的投影。"
      />
    </template>

    <template #legend>
      <span class="flex items-center gap-1.5"><span class="inline-block h-0.5 w-4" :style="{ background: 'var(--color-cat-data)' }" /> PC1</span>
      <span class="flex items-center gap-1.5"><span class="inline-block h-0.5 w-4 bg-ink-muted" /> PC2</span>
      <span>细线表示投影</span>
    </template>

    <template #params>
      <label class="block text-xs">
        <span class="flex justify-between text-ink-muted">
          <span>点云相关系数</span><span class="num">{{ correlation.toFixed(2) }}</span>
        </span>
        <input v-model.number="correlation" type="range" min="-0.9" max="0.9" step="0.05" class="mt-1 w-full accent-brand" />
      </label>
      <p class="text-[11px] leading-relaxed text-ink-subtle">
        相关性越强，PC1 的解释率越高；接近 0 时两个方向差不多，降维会损失更多信息。这个示例两列同量纲，画布直接在中心化数据上做 PCA；真实数据要先标准化，否则量纲大的列会主导方差。
      </p>
    </template>
  </VizFrame>
</template>
