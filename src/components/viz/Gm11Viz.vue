<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import VizFrame from './VizFrame.vue'
import { readPalette } from './palette'
import { useCanvasStage } from './useCanvasStage'
import { useSimLoop } from './useSimLoop'
import { gm11, makeGmSeries } from '@/algorithms/gm11'
import type { MetricItem } from './types'

const palette = readPalette()
const series = makeGmSeries()
const horizon = ref(3)
const stepIndex = ref(0)
const codeLine = ref(0)
const narration = ref(
  '8 期小样本、近似指数增长。GM(1,1) 先把序列累加成单调序列，再用一阶微分方程拟合，最后累减还原。',
)

const result = computed(() => gm11(series, horizon.value))
const frame = useSimLoop({ step, draw, interval: 900 })
const { playing, speed, done } = frame

const metrics = computed<MetricItem[]>(() => [
  { label: '发展系数 a', value: stepIndex.value >= 2 ? result.value.a.toFixed(4) : '—' },
  { label: '灰作用量 b', value: stepIndex.value >= 2 ? result.value.b.toFixed(3) : '—' },
  { label: '平均相对误差', value: stepIndex.value >= 3 ? `${(result.value.meanRelativeError * 100).toFixed(2)}%` : '—' },
  {
    label: '下期预测',
    value: stepIndex.value >= 4 ? result.value.forecast[0]?.toFixed(2) ?? '—' : '—',
  },
])

function step(): boolean {
  if (stepIndex.value >= 4) {
    narration.value = `预测 ${horizon.value} 期：${result.value.forecast.map((value) => value.toFixed(2)).join(' / ')}。平均相对误差 ${(result.value.meanRelativeError * 100).toFixed(2)}%；只适合短期、近似指数趋势的外推。`
    codeLine.value = 6
    return false
  }
  stepIndex.value++
  if (stepIndex.value === 1) {
    codeLine.value = 2
    narration.value = `第 1 步：一次累加得到单调序列 ${result.value.cumulative.map((value) => value.toFixed(1)).join(' → ')}。累加把波动压平，也让指数趋势更明显。`
  } else if (stepIndex.value === 2) {
    codeLine.value = 3
    narration.value = `第 2 步：级比检验${result.value.ratioValid ? '通过' : '未完全通过'}；用紧邻均值构造 B 与 Y，最小二乘估得 a=${result.value.a.toFixed(4)}，b=${result.value.b.toFixed(3)}。`
  } else if (stepIndex.value === 3) {
    codeLine.value = 5
    narration.value = `第 3 步：把微分方程解回累加序列，再累减得到拟合值；平均相对误差 ${(result.value.meanRelativeError * 100).toFixed(2)}%。`
  } else {
    codeLine.value = 6
    narration.value = `第 4 步：把拟合曲线向前推 ${horizon.value} 期并累减，得到预测值 ${result.value.forecast.map((value) => value.toFixed(2)).join(' / ')}。`
  }
  return stepIndex.value < 4
}

function reset(): void {
  frame.pause()
  stepIndex.value = 0
  codeLine.value = 0
  done.value = false
  narration.value =
    '8 期小样本、近似指数增长。GM(1,1) 先把序列累加成单调序列，再用一阶微分方程拟合，最后累减还原。'
  frame.drawNow()
}

watch(horizon, reset)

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

  const left = 54
  const top = 30
  const width = stage.width - 86
  const height = stage.height - 96
  const total = series.length + horizon.value
  const px = (index: number): number => left + (index / Math.max(1, total - 1)) * width

  const visibleValues: number[] =
    stepIndex.value === 1
      ? result.value.cumulative
      : [...series, ...(stepIndex.value >= 4 ? result.value.forecast : [])]
  let low = 0
  let high = Math.max(...visibleValues) * 1.08
  if (high - low < 1e-9) high = low + 1
  const py = (value: number): number => top + height - ((value - low) / (high - low)) * height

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
    ctx.fillText(value.toFixed(0), left - 8, py(value) + 3)
  }
  ctx.textAlign = 'left'

  const dividerX = px(series.length - 0.5)
  if (dividerX < left + width) {
    ctx.setLineDash([4, 4])
    ctx.strokeStyle = palette.lineStrong
    ctx.beginPath()
    ctx.moveTo(dividerX, top)
    ctx.lineTo(dividerX, top + height)
    ctx.stroke()
    ctx.setLineDash([])
    ctx.fillStyle = palette.subtle
    ctx.fillText('实际数据 | 预测', dividerX + 6, top + 12)
  }

  if (stepIndex.value === 1) {
    ctx.beginPath()
    result.value.cumulative.forEach((value, index) => {
      if (index === 0) ctx.moveTo(px(index), py(value))
      else ctx.lineTo(px(index), py(value))
    })
    ctx.strokeStyle = palette.category.prediction
    ctx.lineWidth = 2
    ctx.stroke()
  }

  ctx.beginPath()
  series.forEach((value, index) => {
    if (index === 0) ctx.moveTo(px(index), py(value))
    else ctx.lineTo(px(index), py(value))
  })
  ctx.strokeStyle = palette.ink
  ctx.lineWidth = 1.8
  ctx.stroke()
  series.forEach((value, index) => {
    ctx.beginPath()
    ctx.arc(px(index), py(value), 3.4, 0, Math.PI * 2)
    ctx.fillStyle = palette.ink
    ctx.fill()
  })

  if (stepIndex.value >= 3) {
    ctx.beginPath()
    result.value.fitted.forEach((value, index) => {
      if (index === 0) ctx.moveTo(px(index), py(value))
      else ctx.lineTo(px(index), py(value))
    })
    ctx.strokeStyle = palette.series[0]!
    ctx.lineWidth = 2
    ctx.stroke()
  }

  if (stepIndex.value >= 4) {
    ctx.beginPath()
    const lastIndex = series.length - 1
    ctx.moveTo(px(lastIndex), py(series[lastIndex]!))
    result.value.forecast.forEach((value, index) => {
      ctx.lineTo(px(series.length + index), py(value))
    })
    ctx.strokeStyle = palette.series[1]!
    ctx.lineWidth = 2
    ctx.setLineDash([5, 4])
    ctx.stroke()
    ctx.setLineDash([])
    result.value.forecast.forEach((value, index) => {
      ctx.beginPath()
      ctx.arc(px(series.length + index), py(value), 3.6, 0, Math.PI * 2)
      ctx.fillStyle = palette.series[1]!
      ctx.fill()
    })
  }

  ctx.fillStyle = palette.muted
  ctx.font = '11px system-ui, sans-serif'
  ctx.fillText(
    stepIndex.value === 1 ? '一次累加序列 x⁽¹⁾' : '原始序列与拟合',
    left + 8,
    top - 8,
  )
}
</script>

<template>
  <VizFrame
    title="灰色预测 GM(1,1) · 小样本的指数趋势"
    subtitle="原始点、拟合曲线与预测段；虚线分隔已知数据与预测"
    stage-label="灰色预测 GM(1,1) 动画"
    :narration="narration"
    :pseudocode="[
      '输入原始序列 $x^{(0)}$',
      '做级比检验',
      '$x^{(1)} \\leftarrow$ 一次累加',
      '构造紧邻均值 $z^{(1)}$ 与 $B, Y$，解 $[a,b]^{\\top} = (B^{\\top}B)^{-1}B^{\\top}Y$',
      '按微分方程解计算 $\\hat{x}^{(1)}$',
      '累减得到 $\\hat{x}^{(0)}$',
      '返回预测与残差检验',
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
        aria-label="灰色预测动画：黑色折线是原始序列，蓝色是拟合曲线，橙色虚线是未来预测值，虚线竖线分隔已知与预测。"
      />
    </template>

    <template #legend>
      <span class="flex items-center gap-1.5"><span class="inline-block h-0.5 w-4 bg-ink" /> 原始</span>
      <span class="flex items-center gap-1.5"><span class="inline-block h-0.5 w-4" :style="{ background: 'var(--color-s1)' }" /> 拟合</span>
      <span class="flex items-center gap-1.5"><span class="inline-block h-0.5 w-4" :style="{ background: 'var(--color-s2)' }" /> 预测</span>
    </template>

    <template #params>
      <label class="block text-xs">
        <span class="flex justify-between text-ink-muted">
          <span>预测期数</span><span class="num">{{ horizon }}</span>
        </span>
        <input v-model.number="horizon" type="range" min="1" max="5" step="1" class="mt-1 w-full accent-brand" />
      </label>
      <p class="text-[11px] leading-relaxed text-ink-subtle">
        级比检验：{{ result.ratioValid ? '通过，序列适合建模' : '未完全通过，建模前应先做平移变换' }}。
        外推期数越长，误差累积越快。
      </p>
    </template>
  </VizFrame>
</template>
