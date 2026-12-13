<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import VizFrame from './VizFrame.vue'
import { readPalette } from './palette'
import { useCanvasStage } from './useCanvasStage'
import { useSimLoop } from './useSimLoop'
import { logisticDerivative, logisticEquilibria, logisticExact, simulateLogistic } from '@/algorithms/ode'
import type { MetricItem } from './types'

const palette = readPalette()
const r = ref(0.9)
const K = 100
const initialPresets = [0, 0.01, 12, 100, 115]
const initial = ref(12)
const STEP_OPTIONS = [0.04, 0.2, 0.5, 1]
const dt = ref(0.04)
const stepIndex = ref(0)
const codeLine = ref(0)
const narration = ref(
  'Logistic 方程描述资源有限时的增长：数量少时近似指数增长，接近容量 K 时增长放缓。K 与 0 是平衡点，其中 K 稳定、0 不稳定。',
)

const curves = computed(() =>
  initialPresets.map((value) => ({
    initial: value,
    selected: value === initial.value,
    points: simulateLogistic(r.value, K, value, 12, dt.value),
  })),
)
const equilibria = computed(() => logisticEquilibria(r.value, K))
/** 选中初值的数值解与解析解的最大偏差：用来区分「数值误差」与「模型穿越平衡点」 */
const analyticError = computed(() => {
  const selectedCurve = curves.value.find((curve) => curve.selected)
  if (!selectedCurve) return 0
  let worst = 0
  for (const point of selectedCurve.points) {
    const exact = logisticExact(r.value, K, initial.value, point.t)
    worst = Math.max(worst, Math.abs(point.n - exact))
  }
  return worst
})
const frame = useSimLoop({ step, draw, interval: 1000 })
const { playing, speed, done } = frame

const metrics = computed<MetricItem[]>(() => [
  { label: '初值 N₀', value: String(initial.value) },
  { label: 'f(N₀)', value: logisticDerivative(r.value, K, initial.value).toFixed(3) },
  { label: '增长率 r', value: r.value.toFixed(2) },
  { label: '步长 dt', value: dt.value.toFixed(2) },
  { label: '与解析解最大偏差', value: analyticError.value.toExponential(2) },
  { label: '平衡点', value: '0 与 100' },
  { label: 'f′(K)', value: (-r.value).toFixed(2) },
])

function step(): boolean {
  if (stepIndex.value >= 4) {
    const equilibriumNote =
      initial.value === 0 || initial.value === K
        ? `当前初值 ${initial.value} 本身就是平衡点，数值解保持常数、不漂移。`
        : `当前初值 ${initial.value} 的解趋向 K=100。`
    narration.value = `0 与 100 是平衡初值，从这两点出发的解保持常数；${equilibriumNote}f′(K)=−${r.value.toFixed(2)}<0，所以 K 稳定。当前步长 dt=${dt.value} 与解析解的最大偏差 ${analyticError.value.toExponential(2)}；调大 dt 会看到偏差上升，但不会让平衡初值的常数解漂移。`
    codeLine.value = 5
    return false
  }
  stepIndex.value++
  if (stepIndex.value === 1) {
    codeLine.value = 0
    narration.value = '第 1 步：写出方程 dN/dt=rN(1−N/K)。N 很小时括号接近 1，增长近似指数；N 接近 K 时括号接近 0。'
  } else if (stepIndex.value === 2) {
    codeLine.value = 1
    narration.value = '第 2 步：令 dN/dt=0，解出两个平衡点：N*=0 与 N*=K。平衡点上数量不再变化。'
  } else if (stepIndex.value === 3) {
    codeLine.value = 3
    narration.value = `第 3 步：计算 f′(N)=r(1−2N/K)。f′(0)=${r.value.toFixed(2)}>0，0 不稳定；f′(K)=−${r.value.toFixed(2)}<0，K 稳定。左侧相线在初值 ${initial.value} 处画出切线，斜率就是 f′(${initial.value})。`
  } else {
    codeLine.value = 4
    narration.value = `第 4 步：用 RK4、步长 dt=${dt.value} 从初值 ${initial.value} 数值积分；与解析解的最大偏差 ${analyticError.value.toExponential(2)}，这是离散化误差。0 与 100 的常数解由 f=0 保证，不是数值巧合。`
  }
  return stepIndex.value < 4
}

function reset(): void {
  frame.pause()
  stepIndex.value = 0
  codeLine.value = 0
  done.value = false
  narration.value =
    'Logistic 方程描述资源有限时的增长：数量少时近似指数增长，接近容量 K 时增长放缓。K 与 0 是平衡点，其中 K 稳定、0 不稳定。'
  frame.drawNow()
}

watch([r, initial, dt], reset)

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
  const top = 32
  const phaseWidth = compact ? stage.width - 78 : (stage.width - 110) * 0.36
  const phaseHeight = compact ? 80 : stage.height - 110
  const chartLeft = compact ? left : left + phaseWidth + 54
  const chartTop = compact ? top + phaseHeight + 52 : top
  const chartWidth = compact ? stage.width - 78 : stage.width - chartLeft - 34
  const chartHeight = compact ? stage.height - chartTop - 60 : stage.height - 90

  // 相线：横轴是 N，纵轴是 f(N)=rN(1−N/K)，箭头表示流向，切线画在选中初值处
  ctx.strokeStyle = palette.line
  ctx.lineWidth = 1
  ctx.strokeRect(left, top, phaseWidth, phaseHeight)
  ctx.fillStyle = palette.subtle
  ctx.font = '10px system-ui, sans-serif'
  ctx.fillText('相线：f(N) 曲线与选中初值的切线', left, top - 10)
  const axisY = top + phaseHeight / 2
  const nx = (value: number): number => left + 12 + (value / K) * (phaseWidth - 24)
  const fMax = Math.max(1e-9, (r.value * K) / 4)
  const fy = (value: number): number => axisY - (value / fMax) * (phaseHeight / 2 - 8)

  ctx.save()
  ctx.beginPath()
  ctx.rect(left + 1, top + 1, phaseWidth - 2, phaseHeight - 2)
  ctx.clip()

  ctx.beginPath()
  for (let index = 0; index <= 120; index++) {
    const value = (K * index) / 120
    const x = nx(value)
    const y = fy(logisticDerivative(r.value, K, value))
    if (index === 0) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  }
  ctx.strokeStyle = palette.category.simulation
  ctx.lineWidth = 1.6
  ctx.globalAlpha = stepIndex.value >= 1 ? 1 : 0.35
  ctx.stroke()
  ctx.globalAlpha = 1

  // 零线 + 流向箭头
  ctx.beginPath()
  ctx.moveTo(left + 12, axisY)
  ctx.lineTo(left + phaseWidth - 12, axisY)
  ctx.strokeStyle = palette.lineStrong
  ctx.lineWidth = 1
  ctx.stroke()
  ctx.globalAlpha = stepIndex.value >= 2 ? 1 : 0.25
  for (let index = 0; index < 18; index++) {
    const value = (K * (index + 0.5)) / 18
    const derivative = logisticDerivative(r.value, K, value)
    const direction = derivative >= 0 ? 1 : -1
    const x = nx(value)
    ctx.beginPath()
    ctx.moveTo(x - 4 * direction, axisY - 4)
    ctx.lineTo(x + 4 * direction, axisY)
    ctx.lineTo(x - 4 * direction, axisY + 4)
    ctx.strokeStyle = derivative >= 0 ? palette.category.simulation : palette.danger
    ctx.lineWidth = 1.4
    ctx.stroke()
  }
  ctx.globalAlpha = 1

  // 选中初值：竖虚线 + 曲线上的点 + 切线
  const n0 = initial.value
  const f0 = logisticDerivative(r.value, K, n0)
  const slope = r.value * (1 - (2 * n0) / K)
  const span = K * 0.22
  const leftN = Math.max(0, n0 - span)
  const rightN = Math.min(K, n0 + span)
  ctx.setLineDash([3, 3])
  ctx.beginPath()
  ctx.moveTo(nx(n0), top + 6)
  ctx.lineTo(nx(n0), top + phaseHeight - 6)
  ctx.strokeStyle = palette.brand
  ctx.globalAlpha = 0.5
  ctx.lineWidth = 1
  ctx.stroke()
  ctx.setLineDash([])
  ctx.globalAlpha = stepIndex.value >= 3 ? 1 : 0.45
  ctx.beginPath()
  ctx.moveTo(nx(leftN), fy(f0 + slope * (leftN - n0)))
  ctx.lineTo(nx(rightN), fy(f0 + slope * (rightN - n0)))
  ctx.strokeStyle = palette.brand
  ctx.lineWidth = 2
  ctx.stroke()
  ctx.beginPath()
  ctx.arc(nx(n0), fy(f0), 3.6, 0, Math.PI * 2)
  ctx.fillStyle = palette.brand
  ctx.fill()
  ctx.globalAlpha = 1
  ctx.restore()

  for (let tick = 0; tick <= 4; tick++) {
    const value = (K * tick) / 4
    ctx.fillStyle = palette.subtle
    ctx.font = '10px system-ui, sans-serif'
    ctx.fillText(String(value), nx(value) - 6, axisY + 18)
  }

  ctx.globalAlpha = stepIndex.value >= 3 ? 1 : 0.3
  equilibria.value.forEach((point) => {
    ctx.beginPath()
    ctx.arc(nx(point.value), axisY, 5, 0, Math.PI * 2)
    ctx.fillStyle = point.stable ? palette.win : palette.danger
    ctx.fill()
    ctx.fillStyle = point.stable ? palette.win : palette.danger
    ctx.font = '10px system-ui, sans-serif'
    ctx.fillText(point.stable ? '稳定 K' : '不稳定 0', nx(point.value) - 18, axisY - 12)
  })
  ctx.globalAlpha = 1

  // 时间曲线
  ctx.strokeStyle = palette.line
  ctx.strokeRect(chartLeft, chartTop, chartWidth, chartHeight)
  ctx.fillStyle = palette.subtle
  ctx.font = '10px system-ui, sans-serif'
  ctx.fillText('N(t)：不同初值的解', chartLeft, chartTop - 10)
  const tx = (time: number): number => chartLeft + (time / 12) * chartWidth
  const ny = (value: number): number => chartTop + chartHeight - (value / 120) * chartHeight
  for (let tick = 0; tick <= 4; tick++) {
    const time = (12 * tick) / 4
    ctx.fillText(`${time.toFixed(0)}`, tx(time) - 4, chartTop + chartHeight + 16)
    ctx.fillText(String(tick * 30), chartLeft - 20, ny(tick * 30) + 3)
  }

  curves.value.forEach((curve, index) => {
    ctx.beginPath()
    curve.points.forEach((point, pointIndex) => {
      if (pointIndex === 0) ctx.moveTo(tx(point.t), ny(point.n))
      else ctx.lineTo(tx(point.t), ny(point.n))
    })
    ctx.strokeStyle = curve.selected ? palette.brand : palette.series[index % palette.series.length]!
    ctx.lineWidth = curve.selected ? 2.4 : 1.2
    ctx.globalAlpha = curve.selected
      ? stepIndex.value >= 4
        ? 1
        : 0.7
      : stepIndex.value >= 4
        ? 0.32
        : 0.16
    ctx.stroke()
    ctx.globalAlpha = 1
  })
  // 选中初值的解析解：虚线覆盖在数值解上，放大步长后能看出两者分离
  ctx.beginPath()
  for (let index = 0; index <= 120; index++) {
    const time = (12 * index) / 120
    const exact = logisticExact(r.value, K, initial.value, time)
    const x = tx(time)
    const y = ny(Math.max(0, Math.min(120, exact)))
    if (index === 0) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  }
  ctx.strokeStyle = palette.ink
  ctx.lineWidth = 1
  ctx.setLineDash([2, 3])
  ctx.stroke()
  ctx.setLineDash([])
  ctx.fillStyle = palette.ink
  ctx.font = '9px system-ui, sans-serif'
  ctx.fillText('虚线 = 解析解', chartLeft + 4, chartTop + 12)

  ctx.setLineDash([5, 4])
  ctx.strokeStyle = palette.win
  ctx.beginPath()
  ctx.moveTo(chartLeft, ny(K))
  ctx.lineTo(chartLeft + chartWidth, ny(K))
  ctx.stroke()
  ctx.setLineDash([])
  ctx.fillStyle = palette.win
  ctx.fillText('K = 100', chartLeft + chartWidth - 52, ny(K) - 6)
}
</script>

<template>
  <VizFrame
    title="微分方程 · 平衡点与稳定性"
    subtitle="左侧是 f(N) 曲线、流向箭头与选中初值的切线；右侧是五个初值的解曲线（选中加粗），可调 RK4 步长并与解析解虚线对照"
    stage-label="微分方程平衡点动画"
    :narration="narration"
    :pseudocode="[
      '写出 dN/dt = f(N) 与参数',
      '解 f(N*) = 0 得平衡点',
      '计算 f′(N*)',
      'if f′(N*) < 0: 稳定；if > 0: 不稳定',
      '用数值积分画出不同初值的解曲线',
      '返回平衡点与长期趋势',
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
        aria-label="微分方程动画：相线箭头方向与不同初值的 Logistic 增长曲线。"
      />
    </template>

    <template #legend>
      <span class="flex items-center gap-1.5"><span class="inline-block h-2.5 w-2.5 rounded-full bg-win" /> 稳定平衡点</span>
      <span class="flex items-center gap-1.5"><span class="inline-block h-2.5 w-2.5 rounded-full bg-danger" /> 不稳定平衡点</span>
      <span>初值可选 0、0.01、12、100、115，选中曲线加粗</span>
      <span>0 与 100 是平衡初值：数值解保持常数，不漂移</span>
    </template>

    <template #params>
      <label class="block text-xs">
        <span class="flex justify-between text-ink-muted">
          <span>增长率 r</span><span class="num">{{ r.toFixed(2) }}</span>
        </span>
        <input v-model.number="r" type="range" min="0.2" max="1.6" step="0.1" class="mt-1 w-full accent-brand" />
      </label>
      <label class="block text-xs">
        <span class="text-ink-muted">初值 N₀</span>
        <select
          v-model.number="initial"
          class="mt-1 min-h-11 w-full rounded border border-line-strong bg-paper px-2 text-xs"
        >
          <option v-for="value in initialPresets" :key="value" :value="value">N₀ = {{ value }}</option>
        </select>
      </label>
      <label class="block text-xs">
        <span class="text-ink-muted">RK4 步长</span>
        <select
          v-model.number="dt"
          class="mt-1 min-h-11 w-full rounded border border-line-strong bg-paper px-2 text-xs"
        >
          <option v-for="value in STEP_OPTIONS" :key="value" :value="value">dt = {{ value }}</option>
        </select>
      </label>
      <p class="text-[11px] leading-relaxed text-ink-subtle">
        容量固定 K=100。r 越大增长越快，但平衡点仍是 K，稳定性由 f′(K)=−r 的符号决定。
        初值 0 与 100 位于平衡点上，数值积分应保持常数；0.01 与 115 分别从两侧逼近 K。
        调大 dt 可看到「与解析解最大偏差」上升，这是离散化误差；它与「解是否穿越平衡点」是两件事，0 与 100 的常数解由 f=0 保证。
      </p>
    </template>
  </VizFrame>
</template>
