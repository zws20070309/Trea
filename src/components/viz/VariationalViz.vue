<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import VizFrame from './VizFrame.vue'
import { readPalette } from './palette'
import { useCanvasStage } from './useCanvasStage'
import { useSimLoop } from './useSimLoop'
import { brachistochroneCurve, straightLineCurve, travelTime } from '@/algorithms/variational'
import type { MetricItem } from './types'

const palette = readPalette()
const endY = ref(1.2)
const stepIndex = ref(0)
const codeLine = ref(0)
const narration = ref(
  '同样是两点之间，直线看起来最短，但从静止开始下滑时，先陡后缓的摆线能更快把速度加起来。变分法就是用来找这条「时间最短」的曲线。',
)

const cycloid = computed(() => brachistochroneCurve(endY.value, 1, 96))
const straight = computed(() => straightLineCurve(endY.value, 1, 32))
const timeStraight = computed(() => travelTime(straight.value))
const timeCycloid = computed(() => travelTime(cycloid.value))
const frame = useSimLoop({ step, draw, interval: 1000 })
const { playing, speed, done } = frame

const metrics = computed<MetricItem[]>(() => [
  { label: '直线用时', value: timeStraight.value.toFixed(3) },
  { label: '摆线用时', value: timeCycloid.value.toFixed(3) },
  {
    label: '节省',
    value: `${(((timeStraight.value - timeCycloid.value) / Math.max(1e-9, timeStraight.value)) * 100).toFixed(1)}%`,
  },
  { label: '终点深度', value: endY.value.toFixed(1) },
])

function step(): boolean {
  if (stepIndex.value >= 4) {
    narration.value = `摆线用时 ${timeCycloid.value.toFixed(3)}，直线用时 ${timeStraight.value.toFixed(3)}。两点之间最快的曲线不是直线，而是这条最早由伯努利兄弟求解的最速降线。`
    codeLine.value = 5
    return false
  }
  stepIndex.value++
  if (stepIndex.value === 1) {
    codeLine.value = 0
    narration.value = '第 1 步：把「下滑时间」写成曲线 y(x) 的泛函 J[y]=∫√((1+y′²)/(2gy)) dx，要求在所有过 A、B 的曲线中取最小。'
  } else if (stepIndex.value === 2) {
    codeLine.value = 1
    narration.value = '第 2 步：令泛函变分为零，得到欧拉-拉格朗日方程。解这个方程，就得到候选的极值曲线。'
  } else if (stepIndex.value === 3) {
    codeLine.value = 3
    narration.value = '第 3 步：代入端点条件，解出的曲线是摆线 x=a(θ−sinθ)、y=a(1−cosθ)。它先陡后缓，让重力尽快把速度加上去。'
  } else {
    codeLine.value = 4
    narration.value = `第 4 步：把摆线与直线放在一起比较，摆线用时 ${timeCycloid.value.toFixed(3)}，比直线少 ${(((timeStraight.value - timeCycloid.value) / Math.max(1e-9, timeStraight.value)) * 100).toFixed(1)}%。`
  }
  return stepIndex.value < 4
}

function reset(): void {
  frame.pause()
  stepIndex.value = 0
  codeLine.value = 0
  done.value = false
  narration.value =
    '同样是两点之间，直线看起来最短，但从静止开始下滑时，先陡后缓的摆线能更快把速度加起来。变分法就是用来找这条「时间最短」的曲线。'
  frame.drawNow()
}

watch(endY, reset)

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

  const left = 56
  const top = 26
  const width = stage.width - 98
  const height = stage.height - 82
  const maxY = Math.max(1.6, endY.value * 1.15)
  const px = (x: number): number => left + x * width
  const py = (y: number): number => top + (y / maxY) * height

  ctx.strokeStyle = palette.line
  ctx.lineWidth = 1
  ctx.strokeRect(left, top, width, height)
  ctx.fillStyle = palette.subtle
  ctx.font = '10px system-ui, sans-serif'
  ctx.fillText('x', left + width + 7, top + height + 4)
  ctx.fillText('y', left - 20, top + 8)
  ctx.fillText('A (0,0)', left - 2, top - 10)

  const drawCurve = (points: { x: number; y: number }[], color: string, dashed: boolean, lineWidth: number): void => {
    ctx.beginPath()
    points.forEach((point, index) => {
      if (index === 0) ctx.moveTo(px(point.x), py(point.y))
      else ctx.lineTo(px(point.x), py(point.y))
    })
    ctx.strokeStyle = color
    ctx.lineWidth = lineWidth
    ctx.setLineDash(dashed ? [5, 5] : [])
    ctx.stroke()
    ctx.setLineDash([])
  }

  drawCurve(straight.value, palette.lineStrong, true, 1.4)
  ctx.globalAlpha = stepIndex.value >= 3 ? 1 : 0.4
  drawCurve(cycloid.value, palette.brand, false, 2.2)
  ctx.globalAlpha = 1

  const end = straight.value[straight.value.length - 1]!
  ctx.fillStyle = palette.lineStrong
  ctx.fillText('B', px(end.x) + 6, py(end.y) + 4)

  if (stepIndex.value >= 2) {
    ctx.fillStyle = palette.muted
    ctx.font = '11px system-ui, sans-serif'
    ctx.fillText('欧拉方程：∂F/∂y − d/dx(∂F/∂y′) = 0', left + 14, top + 22)
  }

  if (stepIndex.value >= 3) {
    const index = Math.floor(cycloid.value.length * 0.34)
    const point = cycloid.value[index]!
    ctx.beginPath()
    ctx.arc(px(point.x), py(point.y), 5, 0, Math.PI * 2)
    ctx.fillStyle = palette.brand
    ctx.fill()
    ctx.fillStyle = palette.brand
    ctx.font = '10px system-ui, sans-serif'
    ctx.fillText('摆线', px(point.x) + 8, py(point.y) - 6)
  }

  if (stepIndex.value >= 4) {
    ctx.fillStyle = palette.win
    ctx.font = '11px system-ui, sans-serif'
    ctx.fillText(`T摆线 = ${timeCycloid.value.toFixed(3)} s`, left + 14, top + height - 28)
    ctx.fillStyle = palette.muted
    ctx.fillText(`T直线 = ${timeStraight.value.toFixed(3)} s`, left + 14, top + height - 12)
  }
}
</script>

<template>
  <VizFrame
    title="变分法 · 最速降线不是直线"
    subtitle="虚线是直线路径，实线是摆线；从静止下滑时，摆线用更短的时间到达终点"
    stage-label="变分法最速降线动画"
    :narration="narration"
    :pseudocode="[
      '写出 F(x,y,y′) = √((1+y′²)/(2gy))',
      '列欧拉方程 ∂F/∂y − d/dx(∂F/∂y′) = 0',
      '化简并积分得到通解',
      '代入端点条件确定常数',
      '比较候选曲线的 J 值',
      '返回极值曲线与最短时间',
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
        aria-label="变分法动画：直线与摆线两条下滑路径，摆线用时更短。"
      />
    </template>

    <template #legend>
      <span class="flex items-center gap-1.5"><span class="inline-block h-0.5 w-4 bg-brand" /> 摆线（最快）</span>
      <span class="flex items-center gap-1.5"><span class="inline-block h-0.5 w-4 border-t border-dashed border-line-strong" /> 直线</span>
      <span>终点越深，差距越明显</span>
    </template>

    <template #params>
      <label class="block text-xs">
        <span class="flex justify-between text-ink-muted">
          <span>终点深度</span><span class="num">{{ endY.toFixed(1) }}</span>
        </span>
        <input v-model.number="endY" type="range" min="0.7" max="2" step="0.1" class="mt-1 w-full accent-brand" />
      </label>
      <p class="text-[11px] leading-relaxed text-ink-subtle">
        起点固定在 (0,0)。改变终点深度，摆线形状与两条路径的时间差会一起变化。
      </p>
    </template>
  </VizFrame>
</template>
