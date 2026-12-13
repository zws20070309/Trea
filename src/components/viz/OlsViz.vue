<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import VizFrame from './VizFrame.vue'
import { readPalette } from './palette'
import { useCanvasStage } from './useCanvasStage'
import { useSimLoop } from './useSimLoop'
import { makeScatter, simpleOls } from '@/algorithms/regression'
import type { MetricItem } from './types'

const palette = readPalette()
const base = makeScatter(22, 20261207)
const baseFit = simpleOls(
  base.map((point) => point.x),
  base.map((point) => point.y),
)
/** 可拖动的影响点，默认放在右上方，远离主体数据的中心 */
const extra = reactive({ x: 0.9, y: 0.94 })
const keep = ref(true)
const dragging = ref(false)
const stepIndex = ref(0)
const codeLine = ref(0)
const narration = ref(
  '22 个散点与一条最小二乘线。拖动红点靠近或远离中心，观察斜率与残差平方和怎么变；原拟合线始终保留作对照。',
)

const points = computed(() => (keep.value ? [...base, { ...extra }] : base))
const fit = computed(() =>
  simpleOls(
    points.value.map((point) => point.x),
    points.value.map((point) => point.y),
  ),
)
const deltaSlope = computed(() => fit.value.slope - baseFit.slope)

/** 杠杆、标准化残差与 Cook 距离：判断「大残差 / 高杠杆 / 高影响」 */
const diagnostics = computed(() => {
  const n = points.value.length
  const xs = points.value.map((point) => point.x)
  const meanX = xs.reduce((sum, value) => sum + value, 0) / Math.max(1, n)
  const sxx = xs.reduce((sum, value) => sum + (value - meanX) ** 2, 0)
  const leverage = 1 / Math.max(1, n) + (extra.x - meanX) ** 2 / Math.max(1e-12, sxx)
  const predicted = fit.value.intercept + fit.value.slope * extra.x
  const residual = extra.y - predicted
  const mse = fit.value.sse / Math.max(1, n - 2)
  const standardized =
    residual / Math.max(1e-12, Math.sqrt(mse) * Math.sqrt(Math.max(1e-9, 1 - leverage)))
  const cook =
    (residual ** 2 / Math.max(1e-12, 2 * mse)) *
    (leverage / Math.max(1e-9, (1 - leverage) ** 2))
  return {
    leverage,
    residual,
    standardized,
    cook,
    leverageFlag: leverage > 4 / Math.max(1, n),
    residualFlag: Math.abs(standardized) > 2,
    influentialFlag: cook > 4 / Math.max(1, n),
  }
})
const flags = computed(() => {
  if (!keep.value) return []
  const list: string[] = []
  if (diagnostics.value.residualFlag) list.push('大残差')
  if (diagnostics.value.leverageFlag) list.push('高杠杆')
  if (diagnostics.value.influentialFlag) list.push('高影响')
  return list
})

const frame = useSimLoop({ step, draw, interval: 850 })
const { playing, speed, done } = frame

const metrics = computed<MetricItem[]>(() => [
  { label: '斜率 a', value: fit.value.slope.toFixed(3) },
  {
    label: 'Δ斜率（对原拟合）',
    value: `${deltaSlope.value >= 0 ? '+' : ''}${deltaSlope.value.toFixed(3)}`,
  },
  {
    label: '残差平方和 / RMSE',
    value: `${fit.value.sse.toFixed(4)} / ${fit.value.rmse.toFixed(4)}`,
  },
  { label: '诊断', value: flags.value.join('·') || '无明显异常' },
])

function step(): boolean {
  if (stepIndex.value >= 5) {
    narration.value = `完成。原拟合（22 点）斜率 ${baseFit.slope.toFixed(3)}、SSE ${baseFit.sse.toFixed(4)}；${keep.value ? `保留影响点后斜率 ${fit.value.slope.toFixed(3)}、SSE ${fit.value.sse.toFixed(4)}，杠杆 h=${diagnostics.value.leverage.toFixed(3)}、Cook D=${diagnostics.value.cook.toFixed(3)}。诊断：${flags.value.join('、') || '没有同时触发三条规则'}。` : '当前已把影响点排除，拟合回到原线。'}高杠杆不等于错误，删除与否是分析判断，本页不自动建议删除。`
    codeLine.value = 7
    return false
  }
  stepIndex.value++
  if (stepIndex.value === 1) {
    codeLine.value = 0
    narration.value = '第 1 步：分别计算 x 与 y 的均值；最小二乘线一定穿过点 (x̄, ȳ)。拖动红点时，均值会被它拉动。'
  } else if (stepIndex.value === 2) {
    codeLine.value = 1
    narration.value = `第 2 步：用协方差除以 x 的方差得到斜率 ${fit.value.slope.toFixed(3)}，再代入均值得到截距 ${fit.value.intercept.toFixed(3)}。灰色虚线是原拟合，便于对比。`
  } else if (stepIndex.value === 3) {
    codeLine.value = 2
    narration.value = '第 3 步：每个点的残差是「实际 y 减去预测 y」。最小二乘最小化的正是这些竖直距离的平方和。'
  } else if (stepIndex.value === 4) {
    codeLine.value = 3
    narration.value = `第 4 步：R²=${fit.value.r2.toFixed(4)}，SSE=${fit.value.sse.toFixed(4)}。R² 只看总体平方误差，不会告诉你某一个点是否在主导这条线。`
  } else {
    codeLine.value = 6
    narration.value = `第 5 步：红点的杠杆 h=${diagnostics.value.leverage.toFixed(3)}（阈值为 4/n=${(4 / points.value.length).toFixed(3)}），标准化残差 ${diagnostics.value.standardized.toFixed(2)}，Cook D=${diagnostics.value.cook.toFixed(3)}。${flags.value.length ? `因此标记为：${flags.value.join('、')}。` : '三条规则都没有触发。'}大残差看纵向偏离，高杠杆看横向位置，高影响看「删掉它拟合会变多少」。`
  }
  return stepIndex.value < 5
}

function reset(): void {
  frame.pause()
  extra.x = 0.9
  extra.y = 0.94
  keep.value = true
  dragging.value = false
  stepIndex.value = 0
  codeLine.value = 0
  done.value = false
  narration.value =
    '22 个散点与一条最小二乘线。拖动红点靠近或远离中心，观察斜率与残差平方和怎么变；原拟合线始终保留作对照。'
  frame.drawNow()
}

watch(keep, () => frame.drawNow())
watch([() => extra.x, () => extra.y], () => frame.drawNow())

function toggle(): void {
  if (done.value) reset()
  frame.toggle()
}

function setSpeed(value: number): void {
  speed.value = value
}

const { bindCanvas, context, size } = useCanvasStage(draw)

function layout(): { left: number; top: number; width: number; height: number } {
  const stage = size()
  return {
    left: 46,
    top: 24,
    width: Math.max(20, stage.width - 76),
    height: Math.max(20, stage.height - 84),
  }
}

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value))
}

function applyPointer(event: PointerEvent): void {
  const element = event.currentTarget as HTMLCanvasElement | null
  if (!element) return
  const rect = element.getBoundingClientRect()
  const { left, top, width, height } = layout()
  extra.x = Math.round(clamp01((event.clientX - rect.left - left) / width) * 100) / 100
  extra.y = Math.round(clamp01(1 - (event.clientY - rect.top - top) / height) * 100) / 100
}

function beginDrag(event: PointerEvent): void {
  event.preventDefault()
  keep.value = true
  dragging.value = true
  frame.pause()
  applyPointer(event)
  if (stepIndex.value < 4) {
    stepIndex.value = 4
    codeLine.value = 3
    done.value = true
  }
  frame.drawNow()
}

function moveDrag(event: PointerEvent): void {
  if (!dragging.value) return
  applyPointer(event)
}

function endDrag(): void {
  dragging.value = false
}

function draw(_alpha: number): void {
  const ctx = context()
  const stage = size()
  if (!ctx || stage.width === 0) return
  ctx.clearRect(0, 0, stage.width, stage.height)
  ctx.fillStyle = palette.paper
  ctx.fillRect(0, 0, stage.width, stage.height)

  const { left, top, width, height } = layout()
  const px = (value: number): number => left + value * width
  const py = (value: number): number => top + (1 - value) * height

  ctx.strokeStyle = palette.line
  ctx.lineWidth = 1
  ctx.strokeRect(left, top, width, height)
  for (let tick = 0; tick <= 5; tick++) {
    const value = tick / 5
    ctx.strokeStyle = palette.line
    ctx.globalAlpha = 0.5
    ctx.beginPath()
    ctx.moveTo(left, py(value))
    ctx.lineTo(left + width, py(value))
    ctx.stroke()
    ctx.beginPath()
    ctx.moveTo(px(value), top)
    ctx.lineTo(px(value), top + height)
    ctx.stroke()
    ctx.globalAlpha = 1
    ctx.fillStyle = palette.subtle
    ctx.font = '10px system-ui, sans-serif'
    ctx.textAlign = 'right'
    ctx.fillText(value.toFixed(1), left - 8, py(value) + 3)
    ctx.textAlign = 'center'
    ctx.fillText(value.toFixed(1), px(value), top + height + 15)
  }
  ctx.textAlign = 'left'
  ctx.fillStyle = palette.subtle
  ctx.fillText('x', left + width + 6, top + height + 4)
  ctx.fillText('y', left - 34, top - 8)

  const meanX = points.value.reduce((sum, point) => sum + point.x, 0) / points.value.length
  const meanY = points.value.reduce((sum, point) => sum + point.y, 0) / points.value.length

  if (stepIndex.value >= 1) {
    ctx.setLineDash([4, 4])
    ctx.strokeStyle = palette.lineStrong
    ctx.beginPath()
    ctx.moveTo(left, py(meanY))
    ctx.lineTo(left + width, py(meanY))
    ctx.stroke()
    ctx.beginPath()
    ctx.moveTo(px(meanX), top)
    ctx.lineTo(px(meanX), top + height)
    ctx.stroke()
    ctx.setLineDash([])
    ctx.fillStyle = palette.subtle
    ctx.fillText(`x̄=${meanX.toFixed(2)}  ȳ=${meanY.toFixed(2)}`, left + 6, top + 12)
  }

  // 原拟合线始终保留，方便看拖动前后差了多少
  ctx.beginPath()
  ctx.moveTo(px(0), py(baseFit.intercept))
  ctx.lineTo(px(1), py(baseFit.intercept + baseFit.slope))
  ctx.strokeStyle = palette.lineStrong
  ctx.lineWidth = 1.6
  ctx.setLineDash([6, 4])
  ctx.stroke()
  ctx.setLineDash([])
  ctx.fillStyle = palette.subtle
  ctx.font = '9px system-ui, sans-serif'
  ctx.textAlign = 'right'
  ctx.fillText('原拟合（22 点）', left + width - 4, top + 12)
  ctx.textAlign = 'left'

  ctx.beginPath()
  ctx.moveTo(px(0), py(fit.value.intercept))
  ctx.lineTo(px(1), py(fit.value.intercept + fit.value.slope))
  ctx.strokeStyle = palette.brand
  ctx.lineWidth = 2
  ctx.stroke()

  base.forEach((point) => {
    const predicted = fit.value.intercept + fit.value.slope * point.x
    if (stepIndex.value >= 3) {
      ctx.beginPath()
      ctx.moveTo(px(point.x), py(point.y))
      ctx.lineTo(px(point.x), py(predicted))
      ctx.strokeStyle = palette.equiv
      ctx.globalAlpha = 0.5
      ctx.lineWidth = 1.1
      ctx.stroke()
      ctx.globalAlpha = 1
    }
    ctx.beginPath()
    ctx.arc(px(point.x), py(point.y), 3.2, 0, Math.PI * 2)
    ctx.fillStyle = palette.ink
    ctx.fill()
    ctx.strokeStyle = palette.paper
    ctx.lineWidth = 1.2
    ctx.stroke()
  })

  if (keep.value) {
    const predicted = fit.value.intercept + fit.value.slope * extra.x
    if (stepIndex.value >= 3) {
      ctx.beginPath()
      ctx.moveTo(px(extra.x), py(extra.y))
      ctx.lineTo(px(extra.x), py(predicted))
      ctx.strokeStyle = palette.danger
      ctx.globalAlpha = 0.85
      ctx.lineWidth = 1.8
      ctx.stroke()
      ctx.globalAlpha = 1
    }
    if (stepIndex.value >= 4) {
      // 杠杆臂：离均值越远，横坐标对拟合的影响越大
      ctx.setLineDash([2, 3])
      ctx.strokeStyle = palette.danger
      ctx.beginPath()
      ctx.moveTo(px(meanX), py(extra.y))
      ctx.lineTo(px(extra.x), py(extra.y))
      ctx.stroke()
      ctx.setLineDash([])
      ctx.fillStyle = palette.danger
      ctx.font = '9px system-ui, sans-serif'
      ctx.fillText(
        `杠杆臂 x − x̄ = ${(extra.x - meanX).toFixed(2)}`,
        Math.min(px(extra.x) + 4, left + width - 92),
        py(extra.y) - 8,
      )
    }
    ctx.beginPath()
    ctx.arc(px(extra.x), py(extra.y), 5, 0, Math.PI * 2)
    ctx.fillStyle = palette.danger
    ctx.fill()
    ctx.strokeStyle = palette.paper
    ctx.lineWidth = 1.4
    ctx.stroke()
    ctx.fillStyle = palette.danger
    ctx.font = '10px system-ui, sans-serif'
    ctx.fillText('拖动我', Math.min(px(extra.x) + 8, left + width - 44), py(extra.y) + 14)
  }

  ctx.fillStyle = palette.muted
  ctx.font = '10px system-ui, sans-serif'
  ctx.fillText(`a ${baseFit.slope.toFixed(3)} → ${fit.value.slope.toFixed(3)}`, left + 6, top + 26)
  ctx.fillText(`SSE ${baseFit.sse.toFixed(4)} → ${fit.value.sse.toFixed(4)}`, left + 6, top + 40)
  if (stepIndex.value >= 4) {
    ctx.fillStyle = palette.ink
    ctx.fillText(`R² = ${fit.value.r2.toFixed(4)}`, left + width - 92, top + 26)
  }
}
</script>

<template>
  <VizFrame
    title="最小二乘 · 让残差平方和最小"
    subtitle="拖动红点，原拟合线保留作对照；区分大残差、高杠杆与高影响"
    stage-label="最小二乘回归动画"
    :narration="narration"
    :pseudocode="[
      '构建设计矩阵 $X$（含截距列）',
      '$\\beta \\leftarrow (X^{\\top}X)^{-1}X^{\\top}y$',
      '$\\hat{y} \\leftarrow X\\beta$；$r \\leftarrow y - \\hat{y}$',
      '$SSE \\leftarrow \\sum r_i^2$；计算 $R^2$ 与 RMSE',
      '杠杆 $h_{ii} \\leftarrow 1/n + (x_i - \\bar{x})^2 / \\sum_j (x_j - \\bar{x})^2$',
      '标准化残差 $\\leftarrow r_i / (s\\sqrt{1-h_{ii}})$',
      'Cook 距离 $D_i \\leftarrow r_i^2 h_{ii} / (p s^2 (1-h_{ii})^2)$',
      '保留或删除由分析者判断，不由公式自动决定',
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
        style="touch-action: none"
        role="img"
        aria-label="最小二乘回归动画：散点、原拟合虚线与当前拟合实线、竖直残差；红色影响点可用鼠标或手指拖动，右上方实时显示斜率与残差平方和的变化。"
        @pointerdown="beginDrag"
        @pointermove="moveDrag"
        @pointerup="endDrag"
        @pointercancel="endDrag"
        @pointerleave="endDrag"
      />

      <div class="mt-2 rounded border border-line bg-paper-2 px-3 py-2 text-[11px] leading-relaxed">
        <div class="flex flex-wrap gap-x-3 gap-y-1 text-ink-muted">
          <span>影响点 x = <span class="num text-ink">{{ extra.x.toFixed(2) }}</span></span>
          <span>y = <span class="num text-ink">{{ extra.y.toFixed(2) }}</span></span>
          <span>杠杆 h = <span class="num text-ink">{{ diagnostics.leverage.toFixed(3) }}</span></span>
          <span>标准化残差 = <span class="num text-ink">{{ diagnostics.standardized.toFixed(2) }}</span></span>
          <span>Cook D = <span class="num text-ink">{{ diagnostics.cook.toFixed(3) }}</span></span>
          <span :class="flags.length ? 'text-danger' : 'text-ink-subtle'">
            诊断：{{ keep ? flags.join(' · ') || '无明显异常' : '已删除，不参与拟合' }}
          </span>
        </div>
        <div class="mt-1 grid gap-x-3 gap-y-0.5 text-ink-muted sm:grid-cols-2">
          <p>保留该点（{{ points.length }} 点）：斜率 <span class="num">{{ fit.slope.toFixed(3) }}</span>，SSE <span class="num">{{ fit.sse.toFixed(4) }}</span></p>
          <p>删除该点（{{ base.length }} 点）：斜率 <span class="num">{{ baseFit.slope.toFixed(3) }}</span>，SSE <span class="num">{{ baseFit.sse.toFixed(4) }}</span></p>
        </div>
      </div>
    </template>

    <template #legend>
      <span class="flex items-center gap-1.5"><span class="inline-block h-2 w-2 rounded-full bg-ink" /> 样本</span>
      <span class="flex items-center gap-1.5"><span class="inline-block h-0.5 w-4 bg-brand" /> 当前拟合</span>
      <span class="flex items-center gap-1.5"><span class="inline-block h-0.5 w-4 border-t border-dashed border-line-strong" /> 原拟合</span>
      <span>高杠杆 ≠ 错误，是否删除由你判断</span>
    </template>

    <template #params>
      <label class="block text-xs">
        <span class="flex justify-between text-ink-muted">
          <span>影响点 x</span><span class="num">{{ extra.x.toFixed(2) }}</span>
        </span>
        <input v-model.number="extra.x" type="range" min="0" max="1" step="0.01" class="mt-1 w-full accent-brand" />
      </label>
      <label class="block text-xs">
        <span class="flex justify-between text-ink-muted">
          <span>影响点 y</span><span class="num">{{ extra.y.toFixed(2) }}</span>
        </span>
        <input v-model.number="extra.y" type="range" min="0" max="1" step="0.01" class="mt-1 w-full accent-brand" />
      </label>
      <label class="flex min-h-11 items-center gap-2 text-xs text-ink-muted">
        <input v-model="keep" type="checkbox" class="h-4 w-4 accent-brand" />
        保留这个点（取消勾选 = 删除对照）
      </label>
      <p class="text-[11px] leading-relaxed text-ink-subtle">
        大残差 = 纵向离拟合线远；高杠杆 = 横向离数据中心远；高影响 = 删掉它后拟合变化大（Cook D）。
        三条规则只是诊断标签，不构成删除建议：高杠杆点也可能是真实存在的极端情形。
      </p>
      <p class="text-[11px] leading-relaxed text-ink-subtle">
        边界：SSE 是总和，保留/删除影响点时参与拟合的点数不同（23 vs 22），不能直接跨点数比较；
        要判断影响，看同一批点上的斜率变化、RMSE 或 Cook D。
      </p>
    </template>
  </VizFrame>
</template>
