<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import VizFrame from './VizFrame.vue'
import { readPalette } from './palette'
import { useCanvasStage } from './useCanvasStage'
import { useSimLoop } from './useSimLoop'
import { fisherDiscriminant, makeTwoClassData } from '@/algorithms/discriminant'
import type { MetricItem } from './types'

const palette = readPalette()
const separation = ref(0.8)
const stepIndex = ref(0)
const codeLine = ref(0)
const narration = ref(
  '两类样本混在平面上。判别分析不直接画曲线，而是找一个投影方向：把点全都压到这条轴上，让两类的中心尽量分开、各自尽量聚拢。',
)

const points = computed(() => makeTwoClassData(separation.value))
const result = computed(() => fisherDiscriminant(points.value))
const frame = useSimLoop({ step, draw, interval: 1000 })
const { playing, speed, done } = frame

const metrics = computed<MetricItem[]>(() => [
  {
    label: '判别方向 w',
    value: `(${result.value.direction.x.toFixed(2)}, ${result.value.direction.y.toFixed(2)})`,
  },
  { label: '阈值', value: result.value.threshold.toFixed(3) },
  { label: '回代准确率', value: `${(result.value.accuracy * 100).toFixed(1)}%` },
  { label: '分离度', value: separation.value.toFixed(1) },
])

function step(): boolean {
  if (stepIndex.value >= 4) {
    narration.value = `Fisher 方向是 (${result.value.direction.x.toFixed(2)}, ${result.value.direction.y.toFixed(2)})，回代准确率 ${(result.value.accuracy * 100).toFixed(1)}%。注意回代误差通常偏乐观，真实效果要用交叉验证估计。`
    codeLine.value = 7
    return false
  }
  stepIndex.value++
  if (stepIndex.value === 1) {
    codeLine.value = 0
    narration.value = '第 1 步：先看训练样本。两类点用颜色区分，它们有重叠，所以不存在一条线能把所有点完美分开。'
  } else if (stepIndex.value === 2) {
    codeLine.value = 1
    narration.value = '第 2 步：计算两类均值向量。判别方向要尽量穿过两个均值，同时避开类内的主要分散方向。'
  } else if (stepIndex.value === 3) {
    codeLine.value = 3
    narration.value = `第 3 步：用类内散度矩阵的逆去修正均值差，得到 Fisher 方向 w=(${result.value.direction.x.toFixed(2)}, ${result.value.direction.y.toFixed(2)})。这就是让「类间/类内」比值最大的方向。`
  } else {
    codeLine.value = 7
    narration.value = `第 4 步：把所有点投影到 w 上，取两类投影均值的中点 ${result.value.threshold.toFixed(3)} 作为阈值。下方一维轴上的刻线就是投影后的分布。`
  }
  return stepIndex.value < 4
}

function reset(): void {
  frame.pause()
  stepIndex.value = 0
  codeLine.value = 0
  done.value = false
  narration.value =
    '两类样本混在平面上。判别分析不直接画曲线，而是找一个投影方向：把点全都压到这条轴上，让两类的中心尽量分开、各自尽量聚拢。'
  frame.drawNow()
}

watch(separation, reset)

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

  const left = 46
  const top = 26
  const width = stage.width - 78
  const height = stage.height - 112
  const px = (x: number): number => left + x * width
  const py = (y: number): number => top + (1 - y) * height

  ctx.strokeStyle = palette.line
  ctx.strokeRect(left, top, width, height)
  ctx.fillStyle = palette.subtle
  ctx.font = '10px system-ui, sans-serif'
  ctx.fillText('x₁', left + width + 6, top + height + 4)
  ctx.fillText('x₂', left - 26, top - 8)

  for (const point of points.value) {
    ctx.beginPath()
    ctx.arc(px(point.x), py(point.y), 3, 0, Math.PI * 2)
    ctx.fillStyle = point.label === 0 ? palette.category.clustering : palette.brand
    ctx.globalAlpha = stepIndex.value >= 1 ? 0.65 : 0.25
    ctx.fill()
    ctx.globalAlpha = 1
  }

  const mean0 = result.value.mean0
  const mean1 = result.value.mean1
  if (stepIndex.value >= 2) {
    const drawMean = (point: { x: number; y: number }, color: string): void => {
      const x = px(point.x)
      const y = py(point.y)
      ctx.strokeStyle = color
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.moveTo(x - 5, y)
      ctx.lineTo(x + 5, y)
      ctx.moveTo(x, y - 5)
      ctx.lineTo(x, y + 5)
      ctx.stroke()
    }
    drawMean(mean0, palette.category.clustering)
    drawMean(mean1, palette.brand)
  }

  if (stepIndex.value >= 3) {
    const centerX = (mean0.x + mean1.x) / 2
    const centerY = (mean0.y + mean1.y) / 2
    const dx = result.value.direction.x
    const dy = result.value.direction.y
    ctx.strokeStyle = palette.win
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(px(centerX - dx * 0.35), py(centerY - dy * 0.35))
    ctx.lineTo(px(centerX + dx * 0.35), py(centerY + dy * 0.35))
    ctx.stroke()

    const normalX = -dy
    const normalY = dx
    ctx.strokeStyle = palette.danger
    ctx.lineWidth = 1.5
    ctx.setLineDash([5, 4])
    ctx.beginPath()
    ctx.moveTo(px(centerX - normalX * 0.5), py(centerY - normalY * 0.5))
    ctx.lineTo(px(centerX + normalX * 0.5), py(centerY + normalY * 0.5))
    ctx.stroke()
    ctx.setLineDash([])
    ctx.fillStyle = palette.win
    ctx.font = '10px system-ui, sans-serif'
    ctx.fillText('Fisher 方向 w', px(centerX + dx * 0.35) + 6, py(centerY + dy * 0.35) - 6)
    ctx.fillStyle = palette.danger
    ctx.fillText('判别边界', px(centerX + normalX * 0.5) + 4, py(centerY + normalY * 0.5) - 6)
  }

  if (stepIndex.value >= 4) {
    const axisY = top + height + 48
    ctx.strokeStyle = palette.lineStrong
    ctx.beginPath()
    ctx.moveTo(left, axisY)
    ctx.lineTo(left + width, axisY)
    ctx.stroke()
    const project = (point: { x: number; y: number }): number => {
      const value = (point.x - mean0.x) * result.value.direction.x + (point.y - mean0.y) * result.value.direction.y
      return Math.max(-0.6, Math.min(0.9, value))
    }
    for (const point of points.value) {
      const value = project(point)
      const x = left + ((value + 0.6) / 1.5) * width
      ctx.fillStyle = point.label === 0 ? palette.category.clustering : palette.brand
      ctx.globalAlpha = 0.65
      ctx.fillRect(x - 1, axisY - 5, 2, 10)
      ctx.globalAlpha = 1
    }
    const thresholdX = left + ((result.value.threshold + 0.6) / 1.5) * width
    ctx.strokeStyle = palette.danger
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(thresholdX, axisY - 14)
    ctx.lineTo(thresholdX, axisY + 14)
    ctx.stroke()
    ctx.fillStyle = palette.danger
    ctx.font = '10px system-ui, sans-serif'
    ctx.fillText(`阈值 ${result.value.threshold.toFixed(2)}`, thresholdX + 5, axisY + 24)
    ctx.fillStyle = palette.subtle
    ctx.fillText('投影到一维后的两类刻线', left, axisY - 16)
  }
}
</script>

<template>
  <VizFrame
    title="判别分析 · 把两类投影到一条直线"
    subtitle="绿线是 Fisher 方向，红色虚线是与它垂直的判别边界"
    stage-label="Fisher 判别分析动画"
    :narration="narration"
    :pseudocode="[
      '输入带标签训练样本',
      '计算两类均值 μ₀, μ₁',
      '计算类内散度矩阵 S_w',
      'w ← S_w⁻¹(μ₁ − μ₀)，并归一化',
      '把样本投影到 w 上',
      '取两类投影均值中点作阈值',
      '对新样本按投影值判别',
      '返回 w、阈值与准确率',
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
        aria-label="判别分析动画：两类散点、Fisher 投影方向、判别边界与一维投影刻线。"
      />
    </template>

    <template #legend>
      <span class="flex items-center gap-1.5"><span class="inline-block h-2.5 w-2.5 rounded-full bg-cat-cluster" /> 类别 0</span>
      <span class="flex items-center gap-1.5"><span class="inline-block h-2.5 w-2.5 rounded-full bg-brand" /> 类别 1</span>
      <span>红虚线两侧判为不同类别</span>
    </template>

    <template #params>
      <label class="block text-xs">
        <span class="flex justify-between text-ink-muted">
          <span>两类分离度</span><span class="num">{{ separation.toFixed(1) }}</span>
        </span>
        <input v-model.number="separation" type="range" min="0.2" max="1.2" step="0.1" class="mt-1 w-full accent-brand" />
      </label>
      <p class="text-[11px] leading-relaxed text-ink-subtle">
        分离度越小，两类重叠越多，回代准确率越低。判别方向由数据决定，不是随手画的。
      </p>
    </template>
  </VizFrame>
</template>
