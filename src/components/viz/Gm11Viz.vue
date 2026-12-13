<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import VizFrame from './VizFrame.vue'
import { readPalette } from './palette'
import { useCanvasStage } from './useCanvasStage'
import { useSimLoop } from './useSimLoop'
import { gm11, makeGmSeries } from '@/algorithms/gm11'
import type { MetricItem } from './types'

const palette = readPalette()
const growth = makeGmSeries()
/** 中期突变：级比会越界，用来说明「级比检验不是装饰」 */
const jump = [12.4, 13.1, 13.9, 20.8, 15.2, 16.4, 23.1, 17.2]
/** 含 0：不满足全为正的适用条件 */
const nonPositive = [12.4, 13.8, 0, 15.5, 17.1, 19.4, 21.6, 24.3]

const preset = ref<'growth' | 'jump' | 'nonPositive'>('growth')
const series = computed(() => {
  if (preset.value === 'jump') return jump
  if (preset.value === 'nonPositive') return nonPositive
  return growth
})
const horizon = ref(3)
const focus = ref(1)
const stepIndex = ref(0)
const codeLine = ref(0)
const narration = ref(
  '8 期小样本。先累加，再用紧邻均值构造背景值 z⁽¹⁾，最小二乘估 a、b，最后累减还原。切到突变或含 0 的序列，看级比检验会报什么。',
)

const applicable = computed(() => series.value.every((value) => value > 0))
const result = computed(() => gm11(series.value, horizon.value))
const usable = computed(
  () =>
    applicable.value &&
    Number.isFinite(result.value.a) &&
    Number.isFinite(result.value.b) &&
    [...result.value.fitted, ...result.value.forecast].every((value) => Number.isFinite(value)),
)
const backgrounds = computed(() =>
  result.value.cumulative
    .slice(1)
    .map((value, index) => 0.5 * (value + result.value.cumulative[index]!)),
)
const fittedCumulative = computed(() => {
  const values = [result.value.fitted[0] ?? series.value[0]!]
  for (let index = 1; index < result.value.fitted.length; index++) {
    values.push(values[index - 1]! + result.value.fitted[index]!)
  }
  return values
})
const bounds = computed(() => {
  const n = Math.max(2, series.value.length)
  return { lower: Math.exp(-2 / (n + 1)), upper: Math.exp(2 / (n + 1)) }
})
const violations = computed(() => {
  const { lower, upper } = bounds.value
  return result.value.ratios
    .map((ratio, index) => ({ ratio, index }))
    .filter((item) => item.ratio < lower || item.ratio > upper)
})
const chain = computed(() => {
  const index = Math.max(1, Math.min(focus.value, series.value.length - 1))
  return {
    index,
    raw: series.value[index]!,
    cumulative: result.value.cumulative[index]!,
    background: backgrounds.value[index - 1]!,
    fittedCumulative: fittedCumulative.value[index]!,
    restored: result.value.fitted[index]!,
  }
})

const frame = useSimLoop({ step, draw, interval: 900 })
const { playing, speed, done } = frame

const metrics = computed<MetricItem[]>(() => [
  {
    label: '发展系数 a',
    value: usable.value ? result.value.a.toFixed(4) : '不适用',
  },
  {
    label: '平均相对误差',
    value: usable.value ? `${(result.value.meanRelativeError * 100).toFixed(2)}%` : '—',
  },
  {
    label: '级比越界',
    value: `${violations.value.length} / ${result.value.ratios.length}`,
  },
  {
    label: '下期预测',
    value: usable.value ? result.value.forecast[0]?.toFixed(2) ?? '—' : '—',
  },
])

function step(): boolean {
  const ratioText = `级比区间 [${bounds.value.lower.toFixed(3)}, ${bounds.value.upper.toFixed(3)}]，当前 ${violations.value.length} 个越界。`
  if (stepIndex.value >= 5) {
    narration.value = usable.value
      ? `预测 ${horizon.value} 期：${result.value.forecast.map((value) => value.toFixed(2)).join(' / ')}；平均相对误差 ${(result.value.meanRelativeError * 100).toFixed(2)}%。${ratioText}${violations.value.length ? '级比越界说明序列不够平滑，a、b 与预测只能当作参考。' : '只适合短期、近似指数趋势的外推，期数越长误差累积越快。'}`
      : '这条序列含 0：GM(1,1) 要求原始序列全为正，级比与累加建模都不适用。这里不展示拟合与预测，也不把算出来的数字当作结果。'
    codeLine.value = 7
    return false
  }
  stepIndex.value++
  if (stepIndex.value === 1) {
    codeLine.value = 2
    narration.value = `第 1 步：一次累加得到单调序列 ${result.value.cumulative.map((value) => value.toFixed(1)).join(' → ')}。累加把波动压平，也让指数趋势更明显；它和原始值是不同的量纲。`
  } else if (stepIndex.value === 2) {
    codeLine.value = 1
    narration.value = `第 2 步：级比检验 ${ratioText} 背景值 z⁽¹⁾ 取相邻累加值的平均，第 ${focus.value + 1} 期的 z⁽¹⁾=${chain.value.background.toFixed(2)}。`
  } else if (stepIndex.value === 3) {
    codeLine.value = 4
    narration.value = usable.value
      ? `第 3 步：用背景值构造 B 与 Y，最小二乘估得 a=${result.value.a.toFixed(4)}，b=${result.value.b.toFixed(3)}。${violations.value.length ? '级比越界时，这两个系数会被突变段拉偏。' : 'a 的符号与大小决定曲线是增长还是衰减。'}`
      : '第 3 步：序列含非正值，最小二乘的级比前提不成立，a、b 不作为有效结果展示。'
  } else if (stepIndex.value === 4) {
    codeLine.value = 6
    narration.value = usable.value
      ? `第 4 步：把微分方程解回累加序列，再累减还原。第 ${focus.value + 1} 期：x⁽¹⁾=${chain.value.cumulative.toFixed(2)}，x̂⁽¹⁾=${chain.value.fittedCumulative.toFixed(2)}，还原 x̂⁽⁰⁾=${chain.value.restored.toFixed(2)}（原始 ${chain.value.raw.toFixed(2)}）。`
      : '第 4 步：序列含非正值，还原步骤没有有效输入，本页不画拟合值。'
  } else {
    codeLine.value = 7
    narration.value = usable.value
      ? `第 5 步：把曲线向前推 ${horizon.value} 期再累减，得到 ${result.value.forecast.map((value) => value.toFixed(2)).join(' / ')}。外推越远，误差越大；GM(1,1) 不是长期预测工具。`
      : '第 5 步：不满足「全为正」的适用条件，因此不输出外推值。真实建模时应先检查数据，而不是硬套公式。'
  }
  return stepIndex.value < 5
}

function reset(): void {
  frame.pause()
  stepIndex.value = 0
  codeLine.value = 0
  focus.value = Math.min(1, series.value.length - 1)
  done.value = false
  narration.value =
    '8 期小样本。先累加，再用紧邻均值构造背景值 z⁽¹⁾，最小二乘估 a、b，最后累减还原。切到突变或含 0 的序列，看级比检验会报什么。'
  frame.drawNow()
}

watch([preset, horizon], reset)
watch(focus, () => frame.drawNow())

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

  const left = 44
  const top = 26
  const width = Math.max(40, stage.width - 70)
  const stripHeight = 38
  const height = Math.max(60, stage.height - 104 - stripHeight - 20)
  const total = series.value.length + horizon.value
  const px = (index: number): number => left + (index / Math.max(1, total - 1)) * width
  const showCumulative = stepIndex.value === 1

  const plotted = showCumulative
    ? result.value.cumulative
    : [...series.value, ...(usable.value && stepIndex.value >= 4 ? result.value.forecast : [])]
  const finiteValues = plotted.filter((value) => Number.isFinite(value))
  let low = Math.min(...finiteValues, 0)
  let high = Math.max(...finiteValues, 1)
  if (showCumulative) low = Math.min(...finiteValues) * 0.96
  const pad = Math.max(0.4, (high - low) * 0.08)
  low = Math.max(0, low - pad)
  high += pad
  const py = (value: number): number =>
    top + height - ((value - low) / Math.max(1e-9, high - low)) * height

  ctx.strokeStyle = palette.line
  ctx.lineWidth = 1
  ctx.strokeRect(left, top, width, height)
  for (let tick = 0; tick <= 4; tick++) {
    const value = low + ((high - low) * tick) / 4
    ctx.globalAlpha = 0.55
    ctx.beginPath()
    ctx.moveTo(left, py(value))
    ctx.lineTo(left + width, py(value))
    ctx.stroke()
    ctx.globalAlpha = 1
    ctx.fillStyle = palette.subtle
    ctx.font = '10px system-ui, sans-serif'
    ctx.textAlign = 'right'
    ctx.fillText(value.toFixed(0), left - 6, py(value) + 3)
  }
  ctx.textAlign = 'left'

  const dividerX = px(series.value.length - 0.5)
  if (dividerX < left + width) {
    ctx.setLineDash([4, 4])
    ctx.strokeStyle = palette.lineStrong
    ctx.beginPath()
    ctx.moveTo(dividerX, top)
    ctx.lineTo(dividerX, top + height)
    ctx.stroke()
    ctx.setLineDash([])
    ctx.fillStyle = palette.subtle
    ctx.fillText('实际 | 预测', dividerX + 5, top + 12)
  }

  if (showCumulative) {
    ctx.beginPath()
    result.value.cumulative.forEach((value, index) => {
      if (index === 0) ctx.moveTo(px(index), py(value))
      else ctx.lineTo(px(index), py(value))
    })
    ctx.strokeStyle = palette.category.prediction
    ctx.lineWidth = 2
    ctx.stroke()
    result.value.cumulative.forEach((value, index) => {
      ctx.beginPath()
      ctx.arc(px(index), py(value), 3, 0, Math.PI * 2)
      ctx.fillStyle = palette.category.prediction
      ctx.fill()
    })
    // 背景值落在相邻两期累加值之间，正好画出「紧邻均值」
    const zIndex = Math.max(0, Math.min(focus.value - 1, backgrounds.value.length - 1))
    const zValue = backgrounds.value[zIndex]
    if (zValue !== undefined) {
      const zx = px(zIndex + 0.5)
      const zy = py(zValue)
      ctx.beginPath()
      ctx.arc(zx, zy, 4, 0, Math.PI * 2)
      ctx.fillStyle = palette.paper
      ctx.fill()
      ctx.strokeStyle = palette.brand
      ctx.lineWidth = 2
      ctx.stroke()
      ctx.fillStyle = palette.brand
      ctx.font = '9px system-ui, sans-serif'
      ctx.fillText(`z⁽¹⁾ ${zValue.toFixed(1)}`, Math.min(zx + 5, left + width - 60), zy - 6)
    }
  } else {
    ctx.beginPath()
    series.value.forEach((value, index) => {
      if (index === 0) ctx.moveTo(px(index), py(value))
      else ctx.lineTo(px(index), py(value))
    })
    ctx.strokeStyle = palette.ink
    ctx.lineWidth = 1.8
    ctx.stroke()
    series.value.forEach((value, index) => {
      ctx.beginPath()
      ctx.arc(px(index), py(value), 3.2, 0, Math.PI * 2)
      ctx.fillStyle = index === focus.value ? palette.brand : palette.ink
      ctx.fill()
    })

    if (usable.value && stepIndex.value >= 3) {
      ctx.beginPath()
      result.value.fitted.forEach((value, index) => {
        if (index === 0) ctx.moveTo(px(index), py(value))
        else ctx.lineTo(px(index), py(value))
      })
      ctx.strokeStyle = palette.series[0]!
      ctx.lineWidth = 2
      ctx.stroke()
    }

    if (usable.value && stepIndex.value >= 4) {
      ctx.beginPath()
      const lastIndex = series.value.length - 1
      ctx.moveTo(px(lastIndex), py(series.value[lastIndex]!))
      result.value.forecast.forEach((value, index) => {
        ctx.lineTo(px(series.value.length + index), py(value))
      })
      ctx.strokeStyle = palette.series[1]!
      ctx.lineWidth = 2
      ctx.setLineDash([5, 4])
      ctx.stroke()
      ctx.setLineDash([])
      result.value.forecast.forEach((value, index) => {
        ctx.beginPath()
        ctx.arc(px(series.value.length + index), py(value), 3.4, 0, Math.PI * 2)
        ctx.fillStyle = palette.series[1]!
        ctx.fill()
      })
    }
  }

  // 当前查看的期数标记，把图上的点和下方链条读数对上
  const focusX = px(chain.value.index)
  ctx.setLineDash([3, 3])
  ctx.strokeStyle = palette.brand
  ctx.beginPath()
  ctx.moveTo(focusX, top)
  ctx.lineTo(focusX, top + height)
  ctx.stroke()
  ctx.setLineDash([])
  ctx.fillStyle = palette.brand
  ctx.font = '9px system-ui, sans-serif'
  ctx.fillText(`t=${chain.value.index + 1}`, Math.min(focusX + 4, left + width - 26), top + 12)

  ctx.fillStyle = palette.muted
  ctx.font = '10px system-ui, sans-serif'
  ctx.fillText(showCumulative ? '一次累加 x⁽¹⁾（另一量纲）' : '原始序列与拟合', left + 6, top - 8)

  if (!applicable.value) {
    ctx.fillStyle = palette.danger
    ctx.font = '9px system-ui, sans-serif'
    ctx.fillText('含非正值：GM(1,1) 要求序列全为正', left + 6, top + height - 22)
    ctx.fillText('级比与建模均不适用，本页不画拟合', left + 6, top + height - 10)
  }

  // 级比条：左右边界是级比允许区间，越界点直接标红
  const stripTop = top + height + 30
  ctx.fillStyle = palette.muted
  ctx.font = '9px system-ui, sans-serif'
  ctx.fillText('级比 σ_t = x⁽⁰⁾(t−1) / x⁽⁰⁾(t)', left, stripTop - 6)
  ctx.textAlign = 'right'
  ctx.fillStyle = violations.value.length ? palette.danger : palette.win
  ctx.fillText(
    `越界 ${violations.value.length} / ${result.value.ratios.length}`,
    left + width,
    stripTop - 6,
  )
  ctx.textAlign = 'left'
  ctx.strokeStyle = palette.line
  ctx.strokeRect(left, stripTop, width, stripHeight)

  const { lower, upper } = bounds.value
  const ratioValues = result.value.ratios.filter((value) => Number.isFinite(value))
  const ratioLow = Math.min(lower * 0.92, ...ratioValues)
  const ratioHigh = Math.max(upper * 1.08, ...ratioValues)
  const ry = (value: number): number =>
    stripTop +
    stripHeight -
    ((Math.min(ratioHigh, Math.max(ratioLow, value)) - ratioLow) /
      Math.max(1e-9, ratioHigh - ratioLow)) *
      stripHeight

  ctx.fillStyle = palette.win
  ctx.globalAlpha = 0.12
  ctx.fillRect(left, ry(upper), width, Math.max(2, ry(lower) - ry(upper)))
  ctx.globalAlpha = 1
  ctx.setLineDash([3, 3])
  ctx.strokeStyle = palette.lineStrong
  ctx.beginPath()
  ctx.moveTo(left, ry(lower))
  ctx.lineTo(left + width, ry(lower))
  ctx.moveTo(left, ry(upper))
  ctx.lineTo(left + width, ry(upper))
  ctx.stroke()
  ctx.setLineDash([])
  ctx.fillStyle = palette.subtle
  ctx.font = '8px system-ui, sans-serif'
  ctx.fillText(upper.toFixed(2), left + 3, ry(upper) + 8)
  ctx.fillText(lower.toFixed(2), left + 3, ry(lower) - 2)

  result.value.ratios.forEach((ratio, index) => {
    const x = left + ((index + 1) / Math.max(1, result.value.ratios.length + 1)) * width
    const inside = ratio >= lower && ratio <= upper
    ctx.beginPath()
    ctx.arc(x, ry(ratio), inside ? 2.6 : 3.4, 0, Math.PI * 2)
    ctx.fillStyle = inside ? palette.win : palette.danger
    ctx.fill()
  })
}
</script>

<template>
  <VizFrame
    title="灰色预测 GM(1,1) · 小样本的指数趋势"
    subtitle="可切换增长 / 突变 / 含 0 序列；底部级比条标出允许区间，链条读数从原始值追到还原值"
    stage-label="灰色预测 GM(1,1) 动画"
    :narration="narration"
    :pseudocode="[
      '输入原始序列 $x^{(0)}$（要求全为正）',
      '级比 $\\sigma_t = x^{(0)}_{t-1} / x^{(0)}_t$，检验是否落在 $[e^{-2/(n+1)}, e^{2/(n+1)}]$',
      '$x^{(1)} \\leftarrow$ 一次累加',
      '$z^{(1)}_t \\leftarrow 0.5(x^{(1)}_t + x^{(1)}_{t-1})$',
      '解 $[a,b]^{\\top} = (B^{\\top}B)^{-1}B^{\\top}Y$',
      '按微分方程解计算 $\\hat{x}^{(1)}$',
      '$\\hat{x}^{(0)}_t \\leftarrow \\hat{x}^{(1)}_t - \\hat{x}^{(1)}_{t-1}$',
      '返回预测与相对误差；级比越界时结论不可信',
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
        aria-label="灰色预测动画：黑色折线是原始序列，蓝色是拟合曲线，橙色虚线是未来预测值；底部是级比与允许区间，越界点标红。"
      />

      <div class="mt-2 rounded border border-line bg-paper-2 px-3 py-2 text-[11px] leading-relaxed">
        <div class="flex flex-wrap items-center gap-x-2 gap-y-1 text-ink-muted">
          <span>第 {{ chain.index + 1 }} 期</span>
          <span>原始 <span class="num text-ink">{{ chain.raw.toFixed(2) }}</span></span>
          <span>→ 累加 <span class="num text-ink">{{ chain.cumulative.toFixed(2) }}</span></span>
          <span>→ 背景值 <span class="num text-ink">{{ chain.background.toFixed(2) }}</span></span>
          <span>→ 拟合累加 <span class="num text-ink">{{ chain.fittedCumulative.toFixed(2) }}</span></span>
          <span>→ 还原 <span class="num text-ink">{{ chain.restored.toFixed(2) }}</span></span>
        </div>
        <p class="mt-1 text-ink-subtle">
          级比允许区间 [{{ bounds.lower.toFixed(3) }}, {{ bounds.upper.toFixed(3) }}]，越界
          {{ violations.length }} 个。{{ applicable ? '' : '序列含 0 或负值：GM(1,1) 要求全为正，这里不展示拟合与预测。' }}
        </p>
      </div>
    </template>

    <template #legend>
      <span class="flex items-center gap-1.5"><span class="inline-block h-0.5 w-4 bg-ink" /> 原始</span>
      <span class="flex items-center gap-1.5"><span class="inline-block h-0.5 w-4" :style="{ background: 'var(--color-s1)' }" /> 拟合</span>
      <span class="flex items-center gap-1.5"><span class="inline-block h-0.5 w-4" :style="{ background: 'var(--color-s2)' }" /> 预测</span>
      <span>底部绿带 = 级比允许区间</span>
    </template>

    <template #params>
      <label class="block text-xs">
        <span class="text-ink-muted">序列</span>
        <select
          v-model="preset"
          class="mt-1 min-h-11 w-full rounded border border-line-strong bg-paper px-2 text-xs"
        >
          <option value="growth">近似指数增长</option>
          <option value="jump">中期突变（级比越界）</option>
          <option value="nonPositive">含 0（不适用）</option>
        </select>
      </label>
      <label class="block text-xs">
        <span class="flex justify-between text-ink-muted">
          <span>查看第 t 期</span><span class="num">{{ focus + 1 }}</span>
        </span>
        <input v-model.number="focus" type="range" min="1" :max="series.length - 1" step="1" class="mt-1 w-full accent-brand" />
      </label>
      <label class="block text-xs">
        <span class="flex justify-between text-ink-muted">
          <span>预测期数</span><span class="num">{{ horizon }}</span>
        </span>
        <input v-model.number="horizon" type="range" min="1" max="5" step="1" class="mt-1 w-full accent-brand" />
      </label>
      <p class="text-[11px] leading-relaxed text-ink-subtle">
        GM(1,1) 的适用条件是序列全为正、级比落在允许区间。突变序列会触发级比越界，含 0 序列连级比都没有定义；
        这两种情况下，拟合曲线只能当参考，不能当结论。
      </p>
    </template>
  </VizFrame>
</template>
