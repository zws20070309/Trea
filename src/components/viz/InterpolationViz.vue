<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import VizFrame from './VizFrame.vue'
import { readPalette } from './palette'
import { useCanvasStage } from './useCanvasStage'
import { useSimLoop } from './useSimLoop'
import { lagrange, linearInterpolate, rungePoints } from '@/algorithms/interpolation'
import type { MetricItem } from './types'

const palette = readPalette()
const nodes = ref(9)
const distribution = ref<'equidistant' | 'clustered'>('equidistant')
const duplicate = ref(false)
const queryX = ref(0.35)
const stepIndex = ref(0)
const codeLine = ref(0)
const narration = ref(
  'Runge 例子：f(x)=1/(1+25x²) 在 [-1,1] 上取节点。等距节点会让高次多项式在两端剧烈振荡；两端密、中央稀的节点能缓解它。移动查询点看局部误差。',
)

function truth(x: number): number {
  return 1 / (1 + 25 * x * x)
}

const rawPoints = computed(() => {
  if (distribution.value === 'equidistant') return rungePoints(nodes.value)
  return Array.from({ length: nodes.value }, (_, index) => {
    const x = -Math.cos((Math.PI * index) / Math.max(1, nodes.value - 1))
    return { x, y: truth(x) }
  }).sort((a, b) => a.x - b.x)
})

const duplicateCount = computed(() => {
  const seen = new Set<string>()
  let count = 0
  for (const point of rawPoints.value) {
    const key = point.x.toFixed(6)
    if (seen.has(key)) count++
    else seen.add(key)
  }
  return count + (duplicate.value ? 1 : 0)
})

/** 重复横坐标会让 Lagrange 分母为 0；示例里明确提示，并在作图/计算时去重 */
const safePoints = computed(() => {
  const unique = new Map<string, { x: number; y: number }>()
  for (const point of rawPoints.value) {
    const key = point.x.toFixed(6)
    if (!unique.has(key)) unique.set(key, point)
  }
  return [...unique.values()].sort((a, b) => a.x - b.x)
})

const samples = computed(() => {
  const list: { x: number; truth: number; linear: number; poly: number }[] = []
  for (let index = 0; index <= 240; index++) {
    const x = -1 + (2 * index) / 240
    list.push({
      x,
      truth: truth(x),
      linear: linearInterpolate(safePoints.value, x),
      poly: lagrange(safePoints.value, x),
    })
  }
  return list
})

const maxAbs = computed(() => Math.max(...samples.value.map((item) => Math.abs(item.poly))))
const maxError = computed(() =>
  Math.max(...samples.value.map((item) => Math.abs(item.poly - item.truth))),
)
/** 节点回代：P(x_i) 应当精确等于 y_i；这里给出实际最大偏差 */
const nodeError = computed(() =>
  safePoints.value.reduce(
    (worst, point) => Math.max(worst, Math.abs(lagrange(safePoints.value, point.x) - point.y)),
    0,
  ),
)
const extrapolating = computed(() => Math.abs(queryX.value) > 1 + 1e-9)

const regionalError = computed(() => {
  const regions = [
    { label: '左', low: -1, high: -1 / 3 },
    { label: '中', low: -1 / 3, high: 1 / 3 },
    { label: '右', low: 1 / 3, high: 1 },
  ]
  return regions.map((region) => {
    let value = 0
    for (const item of samples.value) {
      if (item.x < region.low || item.x > region.high) continue
      value = Math.max(value, Math.abs(item.poly - item.truth))
    }
    return { ...region, value }
  })
})

const query = computed(() => {
  const linear = linearInterpolate(safePoints.value, queryX.value)
  const poly = lagrange(safePoints.value, queryX.value)
  return {
    x: queryX.value,
    truth: truth(queryX.value),
    linear,
    poly,
    error: poly - truth(queryX.value),
    linearError: linear - truth(queryX.value),
  }
})

const frame = useSimLoop({ step, draw, interval: 850 })
const { playing, speed, done } = frame

const metrics = computed<MetricItem[]>(() => [
  { label: '节点数', value: String(nodes.value) },
  { label: '节点分布', value: distribution.value === 'equidistant' ? '等距' : '两端密中央稀' },
  { label: '节点回代误差', value: nodeError.value.toExponential(1) },
  { label: '多项式最大 |y|', value: stepIndex.value >= 2 ? maxAbs.value.toFixed(2) : '—' },
  { label: '最大局部误差', value: stepIndex.value >= 2 ? maxError.value.toFixed(2) : '—' },
  {
    label: '误差 左/中/右',
    value: stepIndex.value >= 2
      ? regionalError.value.map((region) => region.value.toFixed(2)).join(' / ')
      : '—',
  },
  { label: '查询位置', value: extrapolating.value ? '外推（区间外）' : '区间内' },
  { label: '重复横坐标', value: duplicateCount.value > 0 ? `发现 ${duplicateCount.value} 个` : '无' },
])

function step(): boolean {
  if (stepIndex.value >= 3) {
    narration.value = `节点越多，等距高次多项式在两端振荡越剧烈（最大 |y|=${maxAbs.value.toFixed(2)}）。两端密中央稀的节点能压低边缘误差；插值不是「次数越高越准」。节点回代最大偏差 ${nodeError.value.toExponential(1)}，说明曲线确实穿过每个节点。${
      extrapolating.value ? '当前查询点在节点区间外，属于外推，误差界不适用。' : ''
    }${duplicateCount.value > 0 ? '重复横坐标已提示，并在计算时去重。' : ''}`
    codeLine.value = 6
    return false
  }
  stepIndex.value++
  if (stepIndex.value === 1) {
    codeLine.value = 2
    narration.value = `第 1 步：线性插值把相邻节点用直线连起来。它连续但不光滑，误差在节点之间最大；当前最大误差 ${maxError.value.toFixed(2)}。`
  } else if (stepIndex.value === 2) {
    codeLine.value = 4
    narration.value = `第 2 步：Lagrange 多项式严格穿过所有 ${safePoints.value.length} 个节点。${distribution.value === 'equidistant' ? '等距节点下，区间内部看起来不错。' : '两端加密后，边缘的振荡明显减弱。'}`
  } else {
    codeLine.value = 6
    narration.value = extrapolating.value
      ? `第 3 步：查询点 x=${queryX.value.toFixed(2)} 已在节点区间 [−1, 1] 之外，这是外推：插值误差界不再适用，多项式会沿末端趋势继续放大。它与区间内的端点振荡是两种风险。`
      : `第 3 步：看下方误差带与查询点。左/中/右三段最大误差分别为 ${regionalError.value
          .map((region) => region.value.toFixed(2))
          .join(' / ')}；查询点 x=${queryX.value.toFixed(2)} 处多项式误差 ${query.value.error.toFixed(3)}，仍在节点区间内。`
  }
  return stepIndex.value < 3
}

function reset(): void {
  frame.pause()
  stepIndex.value = 0
  codeLine.value = 0
  done.value = false
  narration.value =
    'Runge 例子：f(x)=1/(1+25x²) 在 [-1,1] 上取节点。等距节点会让高次多项式在两端剧烈振荡；两端密、中央稀的节点能缓解它。移动查询点看局部误差。'
  frame.drawNow()
}

watch([nodes, distribution, duplicate], reset)
watch(queryX, () => frame.drawNow())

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
  const top = 30
  const width = stage.width - left - 24
  const errorHeight = 46
  const height = stage.height - top - errorHeight - 58
  const low = -1.3
  const high = 1.6
  const px = (x: number): number => left + ((x + 1.25) / 2.5) * width
  const py = (y: number): number => top + (1 - (y - low) / (high - low)) * height

  ctx.strokeStyle = palette.line
  ctx.strokeRect(left, top, width, height)

  // 节点区间之外是外推区：插值误差界不在这里成立
  ctx.fillStyle = palette.paper3
  ctx.globalAlpha = 0.55
  ctx.fillRect(left, top, px(-1) - left, height)
  ctx.fillRect(px(1), top, left + width - px(1), height)
  ctx.globalAlpha = 1
  ctx.fillStyle = palette.subtle
  ctx.font = '9px system-ui, sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText('外推区', (left + px(-1)) / 2, top + 12)
  ctx.fillText('外推区', (px(1) + left + width) / 2, top + 12)
  ctx.textAlign = 'left'
  ctx.globalAlpha = 0.5
  ctx.beginPath()
  ctx.moveTo(left, py(1))
  ctx.lineTo(left + width, py(1))
  ctx.stroke()
  ctx.globalAlpha = 1
  ctx.fillStyle = palette.subtle
  ctx.font = '10px system-ui, sans-serif'
  ctx.textAlign = 'right'
  ctx.fillText('1.0', left - 8, py(1) + 3)
  ctx.fillText('0', left - 8, py(0) + 3)
  ctx.fillText('-1.0', left - 8, py(-1) + 3)
  ctx.textAlign = 'center'
  ctx.fillText('-1', px(-1), top + height + 16)
  ctx.fillText('0', px(0), top + height + 16)
  ctx.fillText('1', px(1), top + height + 16)
  ctx.textAlign = 'left'

  const drawCurve = (
    key: 'truth' | 'linear' | 'poly',
    color: string,
    widthValue: number,
    dash: number[] = [],
  ): void => {
    ctx.beginPath()
    samples.value.forEach((item, index) => {
      const y = Math.max(low, Math.min(high, item[key]))
      if (index === 0) ctx.moveTo(px(item.x), py(y))
      else ctx.lineTo(px(item.x), py(y))
    })
    ctx.strokeStyle = color
    ctx.lineWidth = widthValue
    ctx.setLineDash(dash)
    ctx.stroke()
    ctx.setLineDash([])
  }

  drawCurve('truth', palette.lineStrong, 1.4, [4, 4])
  if (stepIndex.value >= 1) drawCurve('linear', palette.series[0]!, 1.8)
  if (stepIndex.value >= 2) drawCurve('poly', palette.series[1]!, 2)

  for (const point of safePoints.value) {
    ctx.beginPath()
    ctx.arc(px(point.x), py(point.y), 3.4, 0, Math.PI * 2)
    ctx.fillStyle = palette.ink
    ctx.fill()
    ctx.strokeStyle = palette.paper
    ctx.lineWidth = 1.2
    ctx.stroke()
  }

  if (duplicate.value) {
    const base = rawPoints.value.find((point) => Math.abs(point.x - 0.25) < 1e-6) ?? rawPoints.value[0]
    if (base) {
      ctx.beginPath()
      ctx.arc(px(base.x), py(base.y + 0.45), 4.4, 0, Math.PI * 2)
      ctx.strokeStyle = palette.danger
      ctx.lineWidth = 1.8
      ctx.stroke()
      ctx.fillStyle = palette.danger
      ctx.font = '9px system-ui, sans-serif'
      ctx.fillText('重复 x', px(base.x) + 7, py(base.y + 0.45) - 5)
    }
  }

  // 查询点：真实值、线性值、多项式值 + 局部误差
  const qx = px(query.value.x)
  ctx.strokeStyle = palette.brand
  ctx.setLineDash([3, 3])
  ctx.beginPath()
  ctx.moveTo(qx, top)
  ctx.lineTo(qx, top + height + errorHeight + 22)
  ctx.stroke()
  ctx.setLineDash([])
  const marks = [
    { value: query.value.truth, color: palette.lineStrong, label: 'f' },
    { value: query.value.linear, color: palette.series[0]!, label: '线性' },
    { value: query.value.poly, color: palette.series[1]!, label: 'P' },
  ]
  marks.forEach((mark) => {
    const y = Math.max(low, Math.min(high, mark.value))
    ctx.beginPath()
    ctx.arc(qx, py(y), 3, 0, Math.PI * 2)
    ctx.fillStyle = mark.color
    ctx.fill()
  })
  ctx.fillStyle = palette.brand
  ctx.font = '9px system-ui, sans-serif'
  ctx.fillText(`x=${query.value.x.toFixed(2)}`, Math.min(qx + 4, left + width - 60), top + 10)
  ctx.fillStyle = palette.subtle
  ctx.fillText(
    `f=${query.value.truth.toFixed(2)} · P=${query.value.poly.toFixed(2)} · 误差 ${query.value.error.toFixed(2)}`,
    left + 4,
    top + 22,
  )

  // 局部误差带：多项式减真实函数，超出 ±3 的部分裁剪
  const stripTop = top + height + 26
  ctx.strokeStyle = palette.line
  ctx.strokeRect(left, stripTop, width, errorHeight)
  ctx.setLineDash([3, 3])
  ctx.strokeStyle = palette.lineStrong
  ctx.beginPath()
  ctx.moveTo(left, stripTop + errorHeight / 2)
  ctx.lineTo(left + width, stripTop + errorHeight / 2)
  ctx.stroke()
  ctx.setLineDash([])
  if (stepIndex.value >= 2) {
    ctx.save()
    ctx.beginPath()
    ctx.rect(left, stripTop, width, errorHeight)
    ctx.clip()
    ctx.beginPath()
    samples.value.forEach((item, index) => {
      const clipped = Math.max(-3, Math.min(3, item.poly - item.truth))
      const y = stripTop + errorHeight / 2 - (clipped / 3) * (errorHeight / 2 - 2)
      if (index === 0) ctx.moveTo(px(item.x), y)
      else ctx.lineTo(px(item.x), y)
    })
    ctx.strokeStyle = palette.series[1]!
    ctx.lineWidth = 1.4
    ctx.stroke()
    ctx.restore()
  }
  ctx.fillStyle = palette.subtle
  ctx.font = '9px system-ui, sans-serif'
  ctx.fillText('局部误差 P(x) − f(x)（±3 裁剪）', left, stripTop - 5)

  ctx.fillStyle = palette.muted
  ctx.font = '10px system-ui, sans-serif'
  ctx.fillText(
    distribution.value === 'equidistant' ? '等距节点' : '两端密中央稀（Chebyshev 型）',
    12,
    15,
  )
  if (extrapolating.value) {
    ctx.fillStyle = palette.danger
    ctx.fillText('查询点在节点区间外：这是外推，不能套用插值误差界', left, stage.height - 6)
  } else if (duplicateCount.value > 0) {
    ctx.fillStyle = palette.danger
    ctx.fillText('检测到重复横坐标：Lagrange 分母为 0，已去重并提示', left, stage.height - 6)
  }
}
</script>

<template>
  <VizFrame
    title="插值 · 穿过所有点不等于更准"
    subtitle="可切换等距与两端密节点；虚线是真实函数，底部误差带显示 P(x)−f(x)；节点回代精确，±1 之外标为外推区"
    stage-label="插值与 Runge 现象动画"
    :narration="narration"
    :pseudocode="[
      '输入节点 $(x_i, y_i)$',
      '选择节点分布（等距 / 两端密中央稀）',
      '检查是否有重复 $x_i$（分母为 0）',
      '构造插值函数 $P(x)$',
      '保证 $P(x_i) = y_i$',
      '在查询点计算 $P(x)$',
      '对比真实函数与局部误差',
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
        aria-label="插值动画：节点、蓝色线性插值、橙色高次插值、虚线真实函数，底部为局部误差带；重复横坐标会用红圈提示。"
      />
    </template>

    <template #legend>
      <span class="flex items-center gap-1.5"><span class="inline-block h-0.5 w-4 border-t border-dashed border-line-strong" /> 真实函数</span>
      <span class="flex items-center gap-1.5"><span class="inline-block h-0.5 w-4" :style="{ background: 'var(--color-s1)' }" /> 线性</span>
      <span class="flex items-center gap-1.5"><span class="inline-block h-0.5 w-4" :style="{ background: 'var(--color-s2)' }" /> 高次多项式</span>
      <span>底部误差带越宽，局部误差越大</span>
    </template>

    <template #params>
      <label class="block text-xs">
        <span class="flex justify-between text-ink-muted">
          <span>节点数</span><span class="num">{{ nodes }}</span>
        </span>
        <input v-model.number="nodes" type="range" min="5" max="13" step="2" class="mt-1 w-full accent-brand" />
      </label>
      <label class="block text-xs">
        <span class="text-ink-muted">节点分布</span>
        <select v-model="distribution" class="mt-1 min-h-11 w-full rounded border border-line-strong bg-paper px-2 text-xs">
          <option value="equidistant">等距节点</option>
          <option value="clustered">两端密、中央稀</option>
        </select>
      </label>
      <label class="block text-xs">
        <span class="flex justify-between text-ink-muted">
          <span>查询点 x</span><span class="num">{{ queryX.toFixed(2) }}</span>
        </span>
        <input v-model.number="queryX" type="range" min="-1.2" max="1.2" step="0.01" class="mt-1 w-full accent-brand" />
      </label>
      <label class="flex min-h-11 items-center gap-2 text-xs text-ink-muted">
        <input v-model="duplicate" type="checkbox" class="h-4 w-4 accent-brand" />
        加入重复横坐标节点
      </label>
      <p class="text-[11px] leading-relaxed text-ink-subtle">
        等距节点越多，高次多项式在两端越容易剧烈振荡；两端密、中央稀的节点能压低边缘误差，但代价是中央节点更稀。
        把查询点拖到 ±1 之外就是外推：曲线会沿末端趋势继续走，插值误差界不再适用，这与区间内的端点振荡是两种风险。
        重复横坐标会让插值分母为 0，这里会显式提示并在计算时去重，而不是悄悄给出一个巨大数。
      </p>
    </template>
  </VizFrame>
</template>
