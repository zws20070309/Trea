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
const angleDeg = ref(45)
const stepIndex = ref(0)
const codeLine = ref(0)
const narration = ref(
  '两类样本混在平面上。判别分析不直接画曲线，而是找一个投影方向：把点全都压到这条轴上，让两类的中心尽量分开、各自尽量聚拢。拖动方向线，比较它和 Fisher 方向的差别。',
)

const points = computed(() => makeTwoClassData(separation.value))
const result = computed(() => fisherDiscriminant(points.value))
const frame = useSimLoop({ step, draw, interval: 1000 })
const { playing, speed, done } = frame

function projectionOf(axis: { x: number; y: number }, point: { x: number; y: number }): number {
  return point.x * axis.x + point.y * axis.y
}

const user = computed(() => {
  const radians = (angleDeg.value * Math.PI) / 180
  const axis = { x: Math.cos(radians), y: Math.sin(radians) }
  const projected0 = points.value.filter((point) => point.label === 0).map((point) => projectionOf(axis, point))
  const projected1 = points.value.filter((point) => point.label === 1).map((point) => projectionOf(axis, point))
  const mean = (values: number[]): number =>
    values.reduce((sum, value) => sum + value, 0) / Math.max(1, values.length)
  const m0 = mean(projected0)
  const m1 = mean(projected1)
  const scatter = (values: number[], center: number): number =>
    values.reduce((sum, value) => sum + (value - center) ** 2, 0)
  const s0 = scatter(projected0, m0)
  const s1 = scatter(projected1, m1)
  const threshold = (m0 + m1) / 2
  const accuracy =
    points.value.filter((point) => {
      const value = projectionOf(axis, point)
      return (value >= threshold ? 1 : 0) === point.label
    }).length / Math.max(1, points.value.length)
  return {
    axis,
    projected0,
    projected1,
    mean0: m0,
    mean1: m1,
    gap: Math.abs(m1 - m0),
    scatter: s0 + s1,
    ratio: (m1 - m0) ** 2 / Math.max(1e-9, s0 + s1),
    threshold,
    accuracy,
  }
})

const fisher = computed(() => {
  const projected0 = result.value.projected0
  const projected1 = result.value.projected1
  const mean = (values: number[]): number =>
    values.reduce((sum, value) => sum + value, 0) / Math.max(1, values.length)
  const m0 = mean(projected0)
  const m1 = mean(projected1)
  const scatter = (values: number[], center: number): number =>
    values.reduce((sum, value) => sum + (value - center) ** 2, 0)
  const total = scatter(projected0, m0) + scatter(projected1, m1)
  return {
    mean0: m0,
    mean1: m1,
    gap: Math.abs(m1 - m0),
    scatter: total,
    ratio: (m1 - m0) ** 2 / Math.max(1e-9, total),
  }
})

/** 单次留出：每 3 个样本留 1 个做检验，训练/检验都含两类 */
const holdout = computed(() => {
  const train = points.value.filter((_, index) => index % 3 !== 0)
  const test = points.value.filter((_, index) => index % 3 === 0)
  const fitted = fisherDiscriminant(train)
  let correct = 0
  for (const point of test) {
    const value = projectionOf(fitted.direction, point) - projectionOf(fitted.direction, fitted.mean0)
    const predicted = value >= fitted.threshold ? 1 : 0
    if (predicted === point.label) correct++
  }
  return {
    accuracy: correct / Math.max(1, test.length),
    trainCount: train.length,
    testCount: test.length,
  }
})

const metrics = computed<MetricItem[]>(() => [
  { label: '训练回代（乐观）', value: `${(result.value.accuracy * 100).toFixed(1)}%` },
  {
    label: '单次留出估计',
    value: `${(holdout.value.accuracy * 100).toFixed(1)}%（${holdout.value.trainCount}/${holdout.value.testCount}）`,
  },
  {
    label: '类内矩阵',
    value: result.value.degenerate
      ? '退化 → 均值差方向'
      : `可逆（det ${result.value.scatterDeterminant.toFixed(1)}）`,
  },
  { label: '你的 J 值', value: user.value.ratio.toFixed(3) },
  { label: 'Fisher J 值', value: fisher.value.ratio.toFixed(3) },
  { label: '你的均值差', value: user.value.gap.toFixed(3) },
  { label: '你的类内散度', value: user.value.scatter.toFixed(3) },
])

function step(): boolean {
  if (stepIndex.value >= 4) {
    narration.value = `Fisher 方向是 (${result.value.direction.x.toFixed(2)}, ${result.value.direction.y.toFixed(2)})，训练回代准确率 ${(result.value.accuracy * 100).toFixed(1)}%。这是在同一批训练样本上算出来的乐观值；单次留出只有 ${(holdout.value.accuracy * 100).toFixed(1)}%，真实效果还要用交叉验证估计。`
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
    narration.value = result.value.degenerate
      ? `第 3 步：两类样本的类内散度矩阵接近奇异（det≈${result.value.scatterDeterminant.toFixed(2)}），直接求逆不可靠；这里回退到沿均值差方向投影，并在面板标出「退化」。`
      : `第 3 步：用类内散度矩阵的逆去修正均值差，得到 Fisher 方向 w=(${result.value.direction.x.toFixed(2)}, ${result.value.direction.y.toFixed(2)})。它的 J=${fisher.value.ratio.toFixed(3)}，和你当前方向的 ${user.value.ratio.toFixed(3)} 比较：J 越大，两类投影越分开、类内越紧。`
  } else {
    codeLine.value = 7
    narration.value = `第 4 步：把所有点投影到一维。你的方向阈值 ${user.value.threshold.toFixed(3)}，Fisher 阈值 ${result.value.threshold.toFixed(3)}。下方两条轴分别是两种方向的投影刻线。`
  }
  return stepIndex.value < 4
}

function reset(): void {
  frame.pause()
  stepIndex.value = 0
  codeLine.value = 0
  done.value = false
  narration.value =
    '两类样本混在平面上。判别分析不直接画曲线，而是找一个投影方向：把点全都压到这条轴上，让两类的中心尽量分开、各自尽量聚拢。拖动方向线，比较它和 Fisher 方向的差别。'
  frame.drawNow()
}

watch(separation, () => {
  reset()
})

function toggle(): void {
  if (done.value) reset()
  frame.toggle()
}

function setSpeed(value: number): void {
  speed.value = value
}

function alignFisher(): void {
  const radians = Math.atan2(result.value.direction.y, result.value.direction.x)
  angleDeg.value = ((radians * 180) / Math.PI + 180) % 180
  frame.pause()
  frame.drawNow()
}

const { bindCanvas, context, size } = useCanvasStage(draw)

const pad = { top: 26, right: 24, bottom: 26, left: 44 }
let dragging = false

function angleFromEvent(event: PointerEvent): void {
  const stage = size()
  if (stage.width === 0) return
  const width = stage.width - pad.left - pad.right
  const height = stage.height - 170
  const dataX = (event.offsetX - pad.left) / width
  const dataY = 1 - (event.offsetY - pad.top) / height
  if (dataX < 0 || dataX > 1 || dataY < 0 || dataY > 1) return
  const midX = (result.value.mean0.x + result.value.mean1.x) / 2
  const midY = (result.value.mean0.y + result.value.mean1.y) / 2
  const radians = Math.atan2(dataY - midY, dataX - midX)
  angleDeg.value = Math.round((((radians * 180) / Math.PI) + 180) % 180)
  frame.drawNow()
}

function onPointerDown(event: PointerEvent): void {
  const target = event.target
  if (target instanceof HTMLCanvasElement) target.setPointerCapture?.(event.pointerId)
  dragging = true
  frame.pause()
  angleFromEvent(event)
}

function onPointerMove(event: PointerEvent): void {
  if (dragging) angleFromEvent(event)
}

function onPointerUp(): void {
  dragging = false
}

function draw(_alpha: number): void {
  const ctx = context()
  const stage = size()
  if (!ctx || stage.width === 0) return
  ctx.clearRect(0, 0, stage.width, stage.height)
  ctx.fillStyle = palette.paper
  ctx.fillRect(0, 0, stage.width, stage.height)

  const left = pad.left
  const top = pad.top
  const width = stage.width - pad.left - pad.right
  const height = stage.height - 170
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
  const centerX = (mean0.x + mean1.x) / 2
  const centerY = (mean0.y + mean1.y) / 2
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

  // 你的方向：贯穿中心，双向箭头
  const userAxis = user.value.axis
  const drawAxis = (
    axis: { x: number; y: number },
    color: string,
    dashed: boolean,
    label: string,
  ): void => {
    const span = 0.32
    ctx.beginPath()
    ctx.moveTo(px(centerX - axis.x * span), py(centerY - axis.y * span))
    ctx.lineTo(px(centerX + axis.x * span), py(centerY + axis.y * span))
    ctx.strokeStyle = color
    ctx.lineWidth = dashed ? 1.8 : 2.4
    if (dashed) ctx.setLineDash([5, 4])
    ctx.stroke()
    ctx.setLineDash([])
    ctx.fillStyle = color
    ctx.font = '10px system-ui, sans-serif'
    ctx.fillText(label, px(centerX + axis.x * span) + 5, py(centerY + axis.y * span) - 5)
  }
  drawAxis(userAxis, palette.brand, true, `你的方向 ${angleDeg.value.toFixed(0)}°`)
  if (stepIndex.value >= 3) drawAxis(result.value.direction, palette.win, false, 'Fisher 方向')

  if (stepIndex.value >= 4) {
    const stripLeft = left + 12
    const stripWidth = width - 24
    const drawStrip = (
      axisY: number,
      projected0: number[],
      projected1: number[],
      threshold: number,
      color: string,
      label: string,
    ): void => {
      const all = [...projected0, ...projected1, threshold]
      const low = Math.min(...all)
      const high = Math.max(...all)
      const span = Math.max(1e-9, high - low)
      const map = (value: number): number => stripLeft + ((value - low) / span) * stripWidth
      ctx.strokeStyle = palette.lineStrong
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.moveTo(stripLeft, axisY)
      ctx.lineTo(stripLeft + stripWidth, axisY)
      ctx.stroke()
      const drawTicks = (values: number[], colorValue: string): void => {
        ctx.fillStyle = colorValue
        for (const value of values) {
          ctx.fillRect(map(value) - 0.5, axisY - 5, 1.2, 10)
        }
      }
      drawTicks(projected0, palette.category.clustering)
      drawTicks(projected1, palette.brand)
      const meanValue0 = projected0.reduce((sum, value) => sum + value, 0) / Math.max(1, projected0.length)
      const meanValue1 = projected1.reduce((sum, value) => sum + value, 0) / Math.max(1, projected1.length)
      ctx.strokeStyle = palette.muted
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.moveTo(map(meanValue0), axisY - 7)
      ctx.lineTo(map(meanValue0), axisY + 7)
      ctx.moveTo(map(meanValue1), axisY - 7)
      ctx.lineTo(map(meanValue1), axisY + 7)
      ctx.stroke()
      ctx.strokeStyle = palette.danger
      ctx.lineWidth = 1.6
      ctx.setLineDash([4, 3])
      ctx.beginPath()
      ctx.moveTo(map(threshold), axisY - 9)
      ctx.lineTo(map(threshold), axisY + 9)
      ctx.stroke()
      ctx.setLineDash([])
      ctx.fillStyle = color
      ctx.font = '10px system-ui, sans-serif'
      ctx.fillText(label, stripLeft, axisY - 12)
    }
    const firstY = top + height + 34
    drawStrip(
      firstY,
      user.value.projected0,
      user.value.projected1,
      user.value.threshold,
      palette.brand,
      `你的投影：均值差 ${user.value.gap.toFixed(2)} · 类内散度 ${user.value.scatter.toFixed(2)} · J=${user.value.ratio.toFixed(2)}`,
    )
    drawStrip(
      firstY + 54,
      result.value.projected0,
      result.value.projected1,
      result.value.threshold,
      palette.win,
      `Fisher 投影：均值差 ${fisher.value.gap.toFixed(2)} · 类内散度 ${fisher.value.scatter.toFixed(2)} · J=${fisher.value.ratio.toFixed(2)}`,
    )
  }

  ctx.fillStyle = palette.muted
  ctx.font = '10px system-ui, sans-serif'
  ctx.fillText('拖动图中方向可改投影；下方是两种方向的投影刻线', 12, 15)
}
</script>

<template>
  <VizFrame
    title="判别分析 · 把两类投影到一条直线"
    subtitle="蓝色虚线是你拖出的方向，绿色是 Fisher 方向；下方两条一维轴比较投影均值差与类内散度"
    stage-label="Fisher 判别分析动画"
    :narration="narration"
    :pseudocode="[
      '输入带标签训练样本',
      '计算两类均值 μ₀, μ₁',
      '计算类内散度矩阵 S_w',
      'w ← S_w⁻¹(μ₁ − μ₀)，并归一化',
      '把样本投影到 w 上',
      '取两类投影均值中点作阈值',
      '在训练集上回代，只能得到乐观准确率',
      '另用留出样本估计未来准确率',
      '返回 w、阈值与两种准确率',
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
        class="h-[330px] w-full touch-none sm:h-[420px] lg:h-[460px]"
        role="img"
        aria-label="判别分析动画：两类散点、可拖动的投影方向、Fisher 方向，以及两条一维投影刻线。"
        @pointerdown="onPointerDown"
        @pointermove="onPointerMove"
        @pointerup="onPointerUp"
        @pointercancel="onPointerUp"
      />
    </template>

    <template #legend>
      <span class="flex items-center gap-1.5"><span class="inline-block h-2.5 w-2.5 rounded-full bg-cat-cluster" /> 类别 0</span>
      <span class="flex items-center gap-1.5"><span class="inline-block h-2.5 w-2.5 rounded-full bg-brand" /> 类别 1</span>
      <span class="flex items-center gap-1.5"><span class="inline-block h-0.5 w-4 border-t-2 border-dashed border-brand" /> 你的方向</span>
      <span class="flex items-center gap-1.5"><span class="inline-block h-0.5 w-4 bg-win" /> Fisher 方向</span>
      <span>下方红色虚线是投影阈值</span>
    </template>

    <template #params>
      <label class="block text-xs">
        <span class="flex justify-between text-ink-muted">
          <span>两类分离度</span><span class="num">{{ separation.toFixed(1) }}</span>
        </span>
        <input v-model.number="separation" type="range" min="0.2" max="1.2" step="0.1" class="mt-1 w-full accent-brand" />
      </label>
      <label class="block text-xs">
        <span class="flex justify-between text-ink-muted">
          <span>你的投影方向</span><span class="num">{{ angleDeg.toFixed(0) }}°</span>
        </span>
        <input v-model.number="angleDeg" type="range" min="0" max="179" step="1" class="mt-1 w-full accent-brand" />
      </label>
      <button
        type="button"
        class="inline-flex min-h-11 w-full items-center justify-center rounded border border-line-strong px-3 text-xs text-ink transition-colors duration-150 hover:bg-paper-3"
        @click="alignFisher"
      >
        对齐到 Fisher 方向
      </button>
      <p class="text-[11px] leading-relaxed text-ink-subtle">
        分离度越小，两类重叠越多，回代与留出准确率都会下降。训练集回代准确率是在已经用过的样本上算的，通常偏乐观；
        面板同时给出一次确定性的留出估计（每 3 个样本留 1 个），它不是交叉验证，也不能保证未来表现。
        <span v-if="result.degenerate">当前类内散度矩阵接近奇异：界面已标「退化」，Fisher 方向回退为均值差方向，不能把结果说成 S_w⁻¹ 解。</span>
        <span v-else-if="separation < 0.5">当前分离度很低，类内散度矩阵虽仍可逆，但 Fisher 方向会更不稳定。</span>
      </p>
    </template>
  </VizFrame>
</template>
