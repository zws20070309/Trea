<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import VizFrame from './VizFrame.vue'
import { readPalette } from './palette'
import { useCanvasStage } from './useCanvasStage'
import { useSimLoop } from './useSimLoop'
import { sampleIpModel, solveIntegerLp } from '@/algorithms/ip'
import type { MetricItem } from './types'

const palette = readPalette()
const c2 = ref(2)
const stepIndex = ref(0)
const codeLine = ref(0)
const narration = ref(
  '先不管整数约束：线性规划的最优解落在两条约束的交点，但坐标是分数。整数规划要在这个多边形里，从所有整数格点中挑出真正最优的那个。',
)

const model = computed(() => ({
  ...sampleIpModel,
  objective: { c1: 3, c2: c2.value },
}))
const result = computed(() => solveIntegerLp(model.value))
const frame = useSimLoop({ step, draw, interval: 1000 })
const { playing, speed, done } = frame

const metrics = computed<MetricItem[]>(() => {
  const lpBest = result.value.lp.best
  const best = result.value.best
  return [
    {
      label: '松弛最优',
      value: lpBest ? `(${lpBest.x.toFixed(2)}, ${lpBest.y.toFixed(2)})` : '—',
    },
    { label: '松弛目标值', value: Number.isFinite(result.value.lp.bestValue) ? result.value.lp.bestValue.toFixed(2) : '—' },
    { label: '整数最优', value: best ? `(${best.x}, ${best.y})` : '—' },
    { label: '整数目标值', value: best ? String(best.value) : '—' },
  ]
})

function step(): boolean {
  if (stepIndex.value >= 4) {
    const lp = result.value.lp.best
    narration.value = lp
      ? `松弛解 (${lp.x.toFixed(2)}, ${lp.y.toFixed(2)}) 只是上界；取整后可能不可行。真正的最优整数解是 (${result.value.best?.x}, ${result.value.best?.y})，目标值 ${result.value.best?.value}。`
      : '这个整数问题没有可行解。'
    codeLine.value = 5
    return false
  }
  stepIndex.value++
  if (stepIndex.value === 1) {
    codeLine.value = 1
    narration.value = '第 1 步：先解线性松弛。可行域是一个多边形，最优解落在顶点上——但它不一定是整数点。'
  } else if (stepIndex.value === 2) {
    codeLine.value = 2
    narration.value = '第 2 步：把所有满足约束的整数格点标出来。整数最优只能从这些点里选，不能对小数解直接四舍五入。'
  } else if (stepIndex.value === 3) {
    const lp = result.value.lp.best
    narration.value = lp
      ? `第 3 步：分枝定界会围绕小数变量切一刀，例如把可行域分成 x ≤ ${Math.floor(lp.x)} 与 x ≥ ${Math.ceil(lp.x)} 两支，再用上界剪枝。`
      : '第 3 步：分枝定界通过不断切分可行域来缩小搜索范围。'
    codeLine.value = 5
  } else {
    codeLine.value = 5
    narration.value = `第 4 步：在所有整数格点中比较目标值，(${result.value.best?.x}, ${result.value.best?.y}) 取得最大值 ${result.value.best?.value}。`
  }
  return stepIndex.value < 4
}

function reset(): void {
  frame.pause()
  stepIndex.value = 0
  codeLine.value = 0
  done.value = false
  narration.value =
    '先不管整数约束：线性规划的最优解落在两条约束的交点，但坐标是分数。整数规划要在这个多边形里，从所有整数格点中挑出真正最优的那个。'
  frame.drawNow()
}

watch(c2, reset)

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

  const left = 48
  const top = 28
  const width = stage.width - 84
  const height = stage.height - 78
  const maxValue = 7
  const px = (x: number): number => left + (x / maxValue) * width
  const py = (y: number): number => top + height - (y / maxValue) * height

  ctx.strokeStyle = palette.line
  ctx.lineWidth = 1
  ctx.strokeRect(left, top, width, height)
  ctx.font = '10px system-ui, sans-serif'
  ctx.fillStyle = palette.subtle
  for (let tick = 0; tick <= maxValue; tick++) {
    ctx.globalAlpha = 0.35
    ctx.beginPath()
    ctx.moveTo(px(tick), top)
    ctx.lineTo(px(tick), top + height)
    ctx.stroke()
    ctx.beginPath()
    ctx.moveTo(left, py(tick))
    ctx.lineTo(left + width, py(tick))
    ctx.stroke()
    ctx.globalAlpha = 1
    ctx.fillText(String(tick), px(tick) - 3, top + height + 15)
    ctx.fillText(String(tick), left - 14, py(tick) + 3)
  }
  ctx.fillStyle = palette.muted
  ctx.fillText('x', left + width + 6, top + height + 4)
  ctx.fillText('y', left - 6, top - 8)

  const vertices = [...result.value.lp.vertices]
  const centroid = {
    x: vertices.reduce((sum, point) => sum + point.x, 0) / Math.max(1, vertices.length),
    y: vertices.reduce((sum, point) => sum + point.y, 0) / Math.max(1, vertices.length),
  }
  vertices.sort(
    (a, b) =>
      Math.atan2(a.y - centroid.y, a.x - centroid.x) - Math.atan2(b.y - centroid.y, b.x - centroid.x),
  )
  ctx.beginPath()
  vertices.forEach((point, index) => {
    if (index === 0) ctx.moveTo(px(point.x), py(point.y))
    else ctx.lineTo(px(point.x), py(point.y))
  })
  ctx.closePath()
  ctx.globalAlpha = 0.08
  ctx.fillStyle = palette.category.optimization
  ctx.fill()
  ctx.globalAlpha = 1
  ctx.strokeStyle = palette.category.optimization
  ctx.lineWidth = 1.8
  ctx.stroke()

  for (const point of result.value.integerPoints) {
    const isBest = result.value.best && result.value.best.x === point.x && result.value.best.y === point.y
    ctx.beginPath()
    ctx.arc(px(point.x), py(point.y), isBest && stepIndex.value >= 4 ? 5 : 2.6, 0, Math.PI * 2)
    ctx.fillStyle = isBest && stepIndex.value >= 4 ? palette.win : palette.ink
    ctx.globalAlpha = isBest && stepIndex.value >= 4 ? 1 : stepIndex.value >= 2 ? 0.55 : 0.22
    ctx.fill()
    ctx.globalAlpha = 1
  }

  if (stepIndex.value >= 3 && result.value.lp.best) {
    const floorX = Math.floor(result.value.lp.best.x)
    const ceilX = Math.ceil(result.value.lp.best.x)
    ctx.setLineDash([5, 5])
    ctx.strokeStyle = palette.danger
    ctx.lineWidth = 1.3
    ctx.beginPath()
    ctx.moveTo(px(floorX), top)
    ctx.lineTo(px(floorX), top + height)
    ctx.stroke()
    ctx.beginPath()
    ctx.moveTo(px(ceilX), top)
    ctx.lineTo(px(ceilX), top + height)
    ctx.stroke()
    ctx.setLineDash([])
    ctx.fillStyle = palette.danger
    ctx.font = '10px system-ui, sans-serif'
    ctx.fillText(`x ≤ ${floorX}`, px(floorX) - 26, top + 12)
    ctx.fillText(`x ≥ ${ceilX}`, px(ceilX) + 4, top + 12)
  }

  if (stepIndex.value >= 1 && result.value.lp.best) {
    ctx.beginPath()
    ctx.arc(px(result.value.lp.best.x), py(result.value.lp.best.y), 6, 0, Math.PI * 2)
    ctx.strokeStyle = palette.brand
    ctx.lineWidth = 2.2
    ctx.stroke()
    ctx.fillStyle = palette.brand
    ctx.font = '10px system-ui, sans-serif'
    ctx.fillText('LP 最优（分数）', px(result.value.lp.best.x) + 9, py(result.value.lp.best.y) - 8)
  }

  if (stepIndex.value >= 4 && result.value.best) {
    ctx.fillStyle = palette.win
    ctx.font = '11px system-ui, sans-serif'
    ctx.fillText(
      `整数最优 (${result.value.best.x}, ${result.value.best.y}) · 值 ${result.value.best.value}`,
      px(result.value.best.x) + 8,
      py(result.value.best.y) + 18,
    )
  }
}
</script>

<template>
  <VizFrame
    title="整数规划 · 松弛、格点与分枝"
    subtitle="浅色多边形是松弛可行域；黑点是可行整数格点，绿色才是整数最优"
    stage-label="整数规划分枝定界动画"
    :narration="narration"
    :pseudocode="[
      '解线性松弛，得到上界与分数解',
      'if 整数解: 已是最优',
      '选一个分数变量 x_j 分枝',
      '  x_j ≤ ⌊x_j⌋ 与 x_j ≥ ⌈x_j⌉',
      '用上界剪枝，更新下界 best',
      '返回 best 与整数解',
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
        aria-label="整数规划动画：线性松弛的分数最优点、可行整数格点与整数最优解。"
      />
    </template>

    <template #legend>
      <span class="flex items-center gap-1.5"><span class="inline-block h-2.5 w-2.5 rounded-full border-2 border-brand" /> 松弛最优</span>
      <span class="flex items-center gap-1.5"><span class="inline-block h-2.5 w-2.5 rounded-full bg-win" /> 整数最优</span>
      <span>虚线是分枝切分的位置</span>
    </template>

    <template #params>
      <label class="block text-xs">
        <span class="flex justify-between text-ink-muted">
          <span>目标系数 c₂</span><span class="num">{{ c2.toFixed(1) }}</span>
        </span>
        <input v-model.number="c2" type="range" min="0.5" max="4" step="0.5" class="mt-1 w-full accent-brand" />
      </label>
      <p class="text-[11px] leading-relaxed text-ink-subtle">
        约束固定为 x + 2y ≤ 7、2x + y ≤ 7、x,y ≥ 0。改变 c₂，整数最优点会在格点之间移动。
      </p>
    </template>
  </VizFrame>
</template>
