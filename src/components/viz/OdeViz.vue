<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import VizFrame from './VizFrame.vue'
import { readPalette } from './palette'
import { useCanvasStage } from './useCanvasStage'
import { useSimLoop } from './useSimLoop'
import { logisticDerivative, logisticEquilibria, simulateLogistic } from '@/algorithms/ode'
import type { MetricItem } from './types'

const palette = readPalette()
const r = ref(0.9)
const K = 100
const stepIndex = ref(0)
const codeLine = ref(0)
const narration = ref(
  'Logistic 方程描述资源有限时的增长：数量少时近似指数增长，接近容量 K 时增长放缓。K 与 0 是平衡点，其中 K 稳定、0 不稳定。',
)

const curves = computed(() =>
  [12, 45, 82].map((initial) => ({ initial, points: simulateLogistic(r.value, K, initial, 12, 0.04) })),
)
const equilibria = computed(() => logisticEquilibria(r.value, K))
const frame = useSimLoop({ step, draw, interval: 1000 })
const { playing, speed, done } = frame

const metrics = computed<MetricItem[]>(() => [
  { label: '平衡点', value: '0 与 100' },
  { label: '稳定平衡点', value: 'K = 100' },
  { label: '增长率 r', value: r.value.toFixed(2) },
  { label: 'f′(K)', value: (-r.value).toFixed(2) },
])

function step(): boolean {
  if (stepIndex.value >= 4) {
    narration.value = `三条不同初值的解都趋向 K=100，而 0 是不稳定平衡点：数量稍大于 0 就会增长。f′(K)=−${r.value.toFixed(2)}<0，所以 K 稳定。`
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
    narration.value = `第 3 步：计算 f′(N)=r(1−2N/K)。f′(0)=${r.value.toFixed(2)}>0，0 不稳定；f′(K)=−${r.value.toFixed(2)}<0，K 稳定。`
  } else {
    codeLine.value = 4
    narration.value = '第 4 步：从 12、45、82 三个初值数值积分，三条曲线都趋向 K=100，验证了稳定平衡点的吸引性。'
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

watch(r, reset)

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

  // 相线：0…K，用箭头表示流向
  ctx.strokeStyle = palette.line
  ctx.strokeRect(left, top, phaseWidth, phaseHeight)
  ctx.fillStyle = palette.subtle
  ctx.font = '10px system-ui, sans-serif'
  ctx.fillText('相线：箭头指向 f(N) 的符号', left, top - 10)
  const axisY = top + phaseHeight / 2
  ctx.beginPath()
  ctx.moveTo(left + 12, axisY)
  ctx.lineTo(left + phaseWidth - 12, axisY)
  ctx.strokeStyle = palette.lineStrong
  ctx.stroke()
  const nx = (value: number): number => left + 12 + (value / K) * (phaseWidth - 24)
  for (let tick = 0; tick <= 4; tick++) {
    const value = (K * tick) / 4
    ctx.fillStyle = palette.subtle
    ctx.fillText(String(value), nx(value) - 6, axisY + 18)
  }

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
    ctx.strokeStyle = palette.series[index % palette.series.length]!
    ctx.lineWidth = 1.8
    ctx.globalAlpha = stepIndex.value >= 4 ? 0.95 : stepIndex.value >= 1 ? 0.45 : 0.2
    ctx.stroke()
    ctx.globalAlpha = 1
  })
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
    subtitle="左侧相线箭头表示增长方向；右侧是不同初值的 Logistic 解曲线"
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
      <span>三条曲线初值不同，长期都趋向 K</span>
    </template>

    <template #params>
      <label class="block text-xs">
        <span class="flex justify-between text-ink-muted">
          <span>增长率 r</span><span class="num">{{ r.toFixed(2) }}</span>
        </span>
        <input v-model.number="r" type="range" min="0.2" max="1.6" step="0.1" class="mt-1 w-full accent-brand" />
      </label>
      <p class="text-[11px] leading-relaxed text-ink-subtle">
        容量固定 K=100。r 越大增长越快，但平衡点仍是 K，稳定性由 f′(K)=−r 的符号决定。
      </p>
    </template>
  </VizFrame>
</template>
