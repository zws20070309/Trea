<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import VizFrame from './VizFrame.vue'
import { readPalette } from './palette'
import { useCanvasStage } from './useCanvasStage'
import { useSimLoop } from './useSimLoop'
import {
  brachistochroneCurve,
  cumulativeTravelTimes,
  straightLineCurve,
  travelTime,
  type VariationalPoint,
} from '@/algorithms/variational'
import type { MetricItem } from './types'

const G = 9.8
const palette = readPalette()
const endY = ref(1.2)
const codeLine = ref(0)
const intro =
  '同样是两点之间，直线看起来最短，但从静止开始下滑时，先陡后缓的摆线能更快把速度加起来。变分法就是用来找这条「时间最短」的曲线。'
const narration = ref(intro)

const cycloid = computed(() => brachistochroneCurve(endY.value, 1, 96))
const straight = computed(() => straightLineCurve(endY.value, 1, 32))
const cumulativeCycloid = computed(() => cumulativeTravelTimes(cycloid.value, G))
const cumulativeStraight = computed(() => cumulativeTravelTimes(straight.value, G))
const timeStraight = computed(() => travelTime(straight.value, G))
const timeCycloid = computed(() => travelTime(cycloid.value, G))
const maxTime = computed(() => Math.max(timeStraight.value, timeCycloid.value))
/** 每一步推进的模拟时间：整条赛道约 48 帧走完 */
const DT = computed(() => Math.max(0.004, maxTime.value / 48))

/** 两个小球共用同一个时钟，按「分段累计时间」插值出位置，不按点序号匀速播放 */
const clock = ref(0)

interface BallState {
  x: number
  y: number
  speed: number
  arrived: boolean
}

function stateAt(points: VariationalPoint[], cumulative: number[], time: number): BallState {
  const total = cumulative[cumulative.length - 1] ?? 0
  const last = points[points.length - 1] ?? { x: 0, y: endY.value }
  if (time >= total || points.length === 0) {
    return { x: last.x, y: last.y, speed: Math.sqrt(2 * G * last.y), arrived: true }
  }
  let index = 1
  while (index < cumulative.length - 1 && cumulative[index]! < time) index++
  const before = cumulative[index - 1]!
  const after = cumulative[index]!
  const ratio = after - before > 1e-12 ? (time - before) / (after - before) : 0
  const from = points[index - 1]!
  const to = points[index] ?? from
  const y = from.y + (to.y - from.y) * ratio
  return {
    x: from.x + (to.x - from.x) * ratio,
    y,
    speed: Math.sqrt(2 * G * Math.max(0, y)),
    arrived: false,
  }
}

const cycloidBall = computed(() => stateAt(cycloid.value, cumulativeCycloid.value, clock.value))
const straightBall = computed(() => stateAt(straight.value, cumulativeStraight.value, clock.value))
const timeGap = computed(() => timeStraight.value - timeCycloid.value)

const frame = useSimLoop({ step, draw, interval: 60 })
const { playing, speed, done } = frame

const metrics = computed<MetricItem[]>(() => [
  { label: '直线用时', value: timeStraight.value.toFixed(3) },
  { label: '摆线用时', value: timeCycloid.value.toFixed(3) },
  { label: '时间差 ΔT', value: timeGap.value.toFixed(3) },
  {
    label: '节省',
    value: `${(((timeStraight.value - timeCycloid.value) / Math.max(1e-9, timeStraight.value)) * 100).toFixed(1)}%`,
  },
  { label: '时钟 t', value: `${clock.value.toFixed(3)} s` },
  { label: '摆线球深度', value: cycloidBall.value.y.toFixed(2) },
])

function highlight(progress: number): void {
  if (progress < 0.08) {
    codeLine.value = 0
  } else if (progress < 0.22) {
    codeLine.value = 1
  } else if (progress < 0.6) {
    codeLine.value = 3
  } else {
    codeLine.value = 4
  }
}

function step(): boolean {
  const limit = maxTime.value + DT.value * 1.5
  if (clock.value >= limit) {
    narration.value = `两球同时释放：摆线用时 ${timeCycloid.value.toFixed(3)} s，直线用时 ${timeStraight.value.toFixed(3)} s，摆线早到 ${timeGap.value.toFixed(3)} s。速度都只由下落深度决定（v=√(2gy)），区别在于摆线更快拿到深度。`
    codeLine.value = 5
    return false
  }
  clock.value = Math.min(limit, clock.value + DT.value)
  highlight(clock.value / Math.max(1e-9, timeCycloid.value))
  const cycloidText = cycloidBall.value.arrived
    ? '摆线球已到达终点'
    : `摆线球 y=${cycloidBall.value.y.toFixed(2)}、v=${cycloidBall.value.speed.toFixed(2)}`
  const straightText = straightBall.value.arrived
    ? '直线球已到达终点'
    : `直线球 y=${straightBall.value.y.toFixed(2)}、v=${straightBall.value.speed.toFixed(2)}`
  narration.value = `t = ${clock.value.toFixed(3)} s：${cycloidText}；${straightText}。同一时钟下摆线球多下落了 ${(cycloidBall.value.y - straightBall.value.y).toFixed(2)}。`
  return clock.value < limit
}

function reset(): void {
  frame.pause()
  codeLine.value = 0
  clock.value = 0
  done.value = false
  narration.value = intro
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
  const stripTop = stage.height - 50
  const height = Math.max(110, stripTop - top - 16)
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

  const curvePath = (points: VariationalPoint[], upTo: number): void => {
    ctx.beginPath()
    points.forEach((point, index) => {
      if (index === 0) ctx.moveTo(px(point.x), py(point.y))
      else if (point.x <= upTo + 1e-9) ctx.lineTo(px(point.x), py(point.y))
    })
  }

  // 完整赛道先画淡，再用实色覆盖「已经走过的一段」，读起来就是同一时钟下的进度
  ctx.globalAlpha = 0.3
  ctx.beginPath()
  straight.value.forEach((point, index) => {
    if (index === 0) ctx.moveTo(px(point.x), py(point.y))
    else ctx.lineTo(px(point.x), py(point.y))
  })
  ctx.strokeStyle = palette.lineStrong
  ctx.lineWidth = 1.4
  ctx.setLineDash([5, 5])
  ctx.stroke()
  ctx.setLineDash([])
  curvePath(cycloid.value, Number.POSITIVE_INFINITY)
  ctx.strokeStyle = palette.brand
  ctx.lineWidth = 2.2
  ctx.stroke()
  ctx.globalAlpha = 1

  ctx.beginPath()
  straight.value.forEach((point, index) => {
    if (index === 0) ctx.moveTo(px(point.x), py(point.y))
    else if (point.x <= straightBall.value.x + 1e-9) ctx.lineTo(px(point.x), py(point.y))
  })
  ctx.lineTo(px(straightBall.value.x), py(straightBall.value.y))
  ctx.strokeStyle = palette.lineStrong
  ctx.lineWidth = 2.3
  ctx.stroke()

  ctx.beginPath()
  cycloid.value.forEach((point, index) => {
    if (index === 0) ctx.moveTo(px(point.x), py(point.y))
    else if (point.x <= cycloidBall.value.x + 1e-9) ctx.lineTo(px(point.x), py(point.y))
  })
  ctx.lineTo(px(cycloidBall.value.x), py(cycloidBall.value.y))
  ctx.strokeStyle = palette.brand
  ctx.lineWidth = 3.4
  ctx.stroke()

  const end = straight.value[straight.value.length - 1]!
  ctx.fillStyle = palette.lineStrong
  ctx.fillText('B', px(end.x) + 6, py(end.y) + 4)

  // 两个小球：同一时钟推进，到达后停在 B
  const ball = (state: BallState, color: string, label: string): void => {
    ctx.beginPath()
    ctx.arc(px(state.x), py(state.y), 5.2, 0, Math.PI * 2)
    ctx.fillStyle = color
    ctx.fill()
    ctx.strokeStyle = palette.paper
    ctx.lineWidth = 1.4
    ctx.stroke()
    ctx.fillStyle = color
    ctx.font = '10px system-ui, sans-serif'
    ctx.fillText(`${label} y=${state.y.toFixed(2)}`, px(state.x) + 7, py(state.y) - 7)
  }
  ball(straightBall.value, palette.lineStrong, '直线')
  ball(cycloidBall.value, palette.brand, '摆线')

  ctx.fillStyle = palette.muted
  ctx.font = '11px system-ui, sans-serif'
  ctx.fillText(`同一时钟 t = ${clock.value.toFixed(3)} s`, left + 8, top + 16)
  ctx.fillStyle = palette.subtle
  ctx.font = '10px system-ui, sans-serif'
  ctx.fillText(
    `ΔT = T直线 − T摆线 = ${timeGap.value.toFixed(3)} s（摆线早到）`,
    left + 8,
    top + 32,
  )

  // 速度–深度：两条路径的球都落在同一条 v=√(2gy) 上，只是深度不同
  const stripLeft = left + 34
  const stripWidth = width - 44
  const stripHeight = 34
  const stripBottom = stripTop + stripHeight
  const depthPx = (depth: number): number => stripLeft + (depth / maxY) * stripWidth
  const vMax = Math.sqrt(2 * G * maxY)
  const speedPy = (value: number): number => stripBottom - (value / vMax) * stripHeight

  ctx.strokeStyle = palette.line
  ctx.lineWidth = 1
  ctx.strokeRect(stripLeft, stripTop, stripWidth, stripHeight)
  ctx.beginPath()
  for (let index = 0; index <= 40; index++) {
    const depth = (index / 40) * maxY
    const speed = Math.sqrt(2 * G * depth)
    const x = depthPx(depth)
    const y = speedPy(speed)
    if (index === 0) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  }
  ctx.strokeStyle = palette.category.optimization
  ctx.lineWidth = 1.4
  ctx.stroke()

  const markSpeed = (state: BallState, color: string): void => {
    ctx.beginPath()
    ctx.arc(depthPx(state.y), speedPy(state.speed), 3.4, 0, Math.PI * 2)
    ctx.fillStyle = color
    ctx.fill()
  }
  markSpeed(straightBall.value, palette.lineStrong)
  markSpeed(cycloidBall.value, palette.brand)

  ctx.fillStyle = palette.subtle
  ctx.font = '10px system-ui, sans-serif'
  ctx.fillText('速度–深度 v=√(2gy)', stripLeft, stripTop - 5)
  ctx.fillText('深度 y →', stripLeft + stripWidth - 44, stripBottom + 12)
  ctx.fillText(`v=${vMax.toFixed(1)}`, stripLeft - 30, stripTop + 8)

  if (codeLine.value >= 1) {
    ctx.fillStyle = palette.muted
    ctx.font = '10px system-ui, sans-serif'
    ctx.fillText('欧拉方程：∂F/∂y − d/dx(∂F/∂y′) = 0', left + 8, top + height - 8)
  }
}
</script>

<template>
  <VizFrame
    title="变分法 · 最速降线不是直线"
    subtitle="虚线是直线路径，实线是摆线；两个小球用同一个时钟按分段累计时间推进，下面一格是速度随深度的变化"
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
        aria-label="变分法动画：直线与摆线两条下滑路径，两个小球按同一时钟推进，底部小图是速度随深度的变化。"
      />

      <div class="mt-3 rounded border border-line bg-paper-2 px-3 py-2 text-[11px] leading-relaxed text-ink-muted">
        <p class="text-xs font-medium text-ink">同一时钟下的两个小球（t = {{ clock.toFixed(3) }} s）</p>
        <div class="num mt-1 grid gap-x-4 gap-y-0.5 sm:grid-cols-2">
          <p>
            摆线：深度 {{ cycloidBall.y.toFixed(3) }}，速度 {{ cycloidBall.speed.toFixed(2) }}
            {{ cycloidBall.arrived ? '，已到达' : '' }}
          </p>
          <p>
            直线：深度 {{ straightBall.y.toFixed(3) }}，速度 {{ straightBall.speed.toFixed(2) }}
            {{ straightBall.arrived ? '，已到达' : '' }}
          </p>
          <p>同一时刻深度差 {{ (cycloidBall.y - straightBall.y).toFixed(3) }}</p>
          <p>总时间差 ΔT = {{ timeGap.toFixed(3) }} s</p>
        </div>
        <p class="mt-1">
          速度只由已经下落的深度决定（v = √(2gy)），所以两条路径的球始终落在同一条速度–深度曲线上；
          摆线把「先陡后缓」换来更早拿到深度，因此同一时钟下走得更远、总用时更短。
        </p>
      </div>
    </template>

    <template #legend>
      <span class="flex items-center gap-1.5"><span class="inline-block h-0.5 w-4 bg-brand" /> 摆线（最快）</span>
      <span class="flex items-center gap-1.5"><span class="inline-block h-0.5 w-4 border-t border-dashed border-line-strong" /> 直线</span>
      <span class="flex items-center gap-1.5"><span class="inline-block h-2 w-2 rounded-full bg-brand" /> 摆线球</span>
      <span class="flex items-center gap-1.5"><span class="inline-block h-2 w-2 rounded-full bg-line-strong" /> 直线球</span>
    </template>

    <template #params>
      <label class="block text-xs">
        <span class="flex justify-between text-ink-muted">
          <span>终点深度</span><span class="num">{{ endY.toFixed(1) }}</span>
        </span>
        <input v-model.number="endY" type="range" min="0.7" max="2" step="0.1" class="mt-1 w-full accent-brand" />
      </label>
      <p class="text-[11px] leading-relaxed text-ink-subtle">
        起点固定在 (0,0)，重力 9.8。改变终点深度，摆线形状与两条路径的时间差会一起变化；两个小球始终同时出发、共用同一个时钟。
        深度越浅时间差越小，但摆线仍然更快；先到 B 的球停住等待，不会按点编号继续匀速前进。
      </p>
    </template>
  </VizFrame>
</template>
