<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import VizFrame from './VizFrame.vue'
import { readPalette } from './palette'
import { useCanvasStage } from './useCanvasStage'
import { useSimLoop } from './useSimLoop'
import { arimaForecast, makeArimaSeries } from '@/algorithms/arima'
import type { MetricItem } from './types'

const palette = readPalette()
const phi = ref(0.6)
const horizon = ref(6)
/** 主图视图：原始尺度 y_t 或一阶差分 z_t；最后一步会切回原尺度 */
const view = ref<'level' | 'diff'>('level')
const stepIndex = ref(0)
const codeLine = ref(0)
const narration = ref(
  '原始序列带着上升趋势，直接做自相关会被趋势主导。ARIMA 先做一阶差分，把趋势拿掉，再在平稳的差分序列上找自相关结构。',
)

const series = computed(() => makeArimaSeries(48, 0.6, 0.3))
const forecast = computed(() => arimaForecast(series.value.values, phi.value, 0.3, horizon.value))
const frame = useSimLoop({ step, draw, interval: 900 })
const { playing, speed, done } = frame

const metrics = computed<MetricItem[]>(() => {
  const differences = series.value.differences
  const mean = differences.reduce((sum, value) => sum + value, 0) / Math.max(1, differences.length)
  return [
    { label: '观测 / 差分', value: `${series.value.values.length} / ${series.value.differences.length}` },
    { label: '差分后均值', value: mean.toFixed(3) },
    { label: '差分 ACF(1)', value: series.value.acf[1]!.toFixed(3) },
    { label: '给定参数 φ', value: phi.value.toFixed(2) },
    {
      label: '下一步预测',
      value: forecast.value.forecast[0]?.toFixed(2) ?? '—',
    },
  ]
})

function step(): boolean {
  if (stepIndex.value >= 5) {
    view.value = 'level'
    narration.value = `47 个可观测差分的 ACF(1)=${series.value.acf[1]!.toFixed(3)}；给定 φ=${phi.value.toFixed(2)}、θ=0.30 后递推得到未来 ${horizon.value} 步预测，下一步约 ${forecast.value.forecast[0]?.toFixed(2)}。主图已切回原始尺度 y_t；浅色带只是随步长扩大的示意带，不是正式的 95% 预测区间。`
    codeLine.value = 6
    return false
  }
  stepIndex.value++
  if (stepIndex.value === 1) {
    codeLine.value = 1
    narration.value = `第 1 步：48 个观测做一阶差分，得到 ${series.value.differences.length} 个可观测差分 z_t=y_t−y_{t−1}；生成器的隐藏初值不参与，差分均值与 ACF 都用这同一组数。`
  } else if (stepIndex.value === 2) {
    codeLine.value = 2
    narration.value = `第 2 步：计算差分序列的 ACF。ACF(1)=${series.value.acf[1]!.toFixed(2)}，随后快速衰减，提示可以用低阶 AR/MA 结构描述。`
  } else if (stepIndex.value === 3) {
    codeLine.value = 3
    narration.value = '第 3 步：这里不估计参数。θ 固定 0.3、φ 由滑块给定，属于「给定参数的递推」；真正的估计要最小化残差平方和，页面上没有做。'
  } else if (stepIndex.value === 4) {
    codeLine.value = 4
    narration.value = `第 4 步：右侧小图是一步残差的 ACF，用来判断残差是否接近白噪声；这只是检验示意，没有真的跑 Ljung-Box。`
  } else {
    codeLine.value = 6
    view.value = 'level'
    narration.value = `第 5 步：把给定参数下的差分递推累加回原尺度，得到未来 ${horizon.value} 步点预测；主图已从差分视图切回原始尺度 y_t。浅色带按 1.96·σ̂·√h 画，只表示「随步长扩大」，不是正式 95% 区间。`
  }
  return stepIndex.value < 5
}

function reset(): void {
  frame.pause()
  stepIndex.value = 0
  codeLine.value = 0
  done.value = false
  narration.value =
    '原始序列带着上升趋势，直接做自相关会被趋势主导。ARIMA 先做一阶差分，把趋势拿掉，再在平稳的差分序列上找自相关结构。'
  frame.drawNow()
}

watch([phi, horizon], reset)
watch(view, () => frame.drawNow())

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
  const left = 48
  const top = 28
  const width = stage.width - 84
  const mainHeight = compact ? 148 : 214
  const middleTop = top + mainHeight + (compact ? 44 : 56)
  const middleHeight = compact ? 82 : 112
  const values = series.value.values
  const differences = series.value.differences
  const levelMode = view.value === 'level'
  const total = values.length + horizon.value
  const forecastValues = levelMode ? forecast.value.forecast : []
  const bandValues = forecastValues.map((value, index) => value + (forecast.value.band[index] ?? 0))
  const bandLows = forecastValues.map((value, index) => value - (forecast.value.band[index] ?? 0))
  const minValue = levelMode
    ? Math.min(...values, ...bandLows) - 2
    : Math.min(...differences) - 0.5
  const maxValue = levelMode
    ? Math.max(...values, ...bandValues) + 2
    : Math.max(...differences) + 0.5
  const px = (index: number): number => left + (index / Math.max(1, total - 1)) * width
  const py = (value: number): number => top + ((maxValue - value) / (maxValue - minValue)) * mainHeight

  ctx.strokeStyle = palette.line
  ctx.lineWidth = 1
  ctx.strokeRect(left, top, width, mainHeight)
  ctx.fillStyle = palette.subtle
  ctx.font = '10px system-ui, sans-serif'
  ctx.fillText(levelMode ? 'y_t' : 'z_t', left - 28, top - 8)
  ctx.fillText('时间', left + width - 24, top + mainHeight + 15)

  if (levelMode) {
    // 原始尺度序列
    ctx.beginPath()
    values.forEach((value, index) => {
      if (index === 0) ctx.moveTo(px(index), py(value))
      else ctx.lineTo(px(index), py(value))
    })
    ctx.strokeStyle = palette.category.prediction
    ctx.lineWidth = 1.8
    ctx.stroke()

    values.forEach((value, index) => {
      if (index % 3 !== 0) return
      ctx.beginPath()
      ctx.arc(px(index), py(value), 1.8, 0, Math.PI * 2)
      ctx.fillStyle = palette.category.prediction
      ctx.fill()
    })
  } else {
    // 差分视图：零线 + 一阶差分；x 轴仍按原时间刻度对齐
    ctx.strokeStyle = palette.lineStrong
    ctx.globalAlpha = 0.6
    ctx.beginPath()
    ctx.moveTo(left, py(0))
    ctx.lineTo(left + width, py(0))
    ctx.stroke()
    ctx.globalAlpha = 1
    ctx.beginPath()
    differences.forEach((value, index) => {
      const x = px(index + 1)
      if (index === 0) ctx.moveTo(x, py(value))
      else ctx.lineTo(x, py(value))
    })
    ctx.strokeStyle = palette.brand
    ctx.lineWidth = 1.6
    ctx.stroke()
    ctx.fillStyle = palette.muted
    ctx.font = '10px system-ui, sans-serif'
    ctx.fillText(
      `${values.length} 个观测 → ${differences.length} 个一阶差分（主图已切到差分视图）`,
      left + 6,
      top + 14,
    )
    ctx.fillText('预测值属于原尺度，切回 y 才能看到', left + 6, top + 28)
  }

  // 预测区间与预测线（只在原始尺度下叠加）
  if (levelMode && stepIndex.value >= 4) {
    const lastX = px(values.length - 1)
    const lastY = py(values[values.length - 1]!)
    ctx.beginPath()
    ctx.moveTo(lastX, lastY)
    forecast.value.forecast.forEach((value, index) => {
      ctx.lineTo(px(values.length + index), py(value))
    })
    ctx.strokeStyle = palette.brand
    ctx.lineWidth = 2
    ctx.setLineDash([5, 4])
    ctx.stroke()
    ctx.setLineDash([])

    ctx.beginPath()
    forecast.value.forecast.forEach((value, index) => {
      const x = px(values.length + index)
      const semi = (forecast.value.band[index] ?? 0)
      if (index === 0) ctx.moveTo(x, py(value + semi))
      else ctx.lineTo(x, py(value + semi))
    })
    for (let index = forecast.value.forecast.length - 1; index >= 0; index--) {
      const value = forecast.value.forecast[index]!
      const semi = forecast.value.band[index] ?? 0
      ctx.lineTo(px(values.length + index), py(value - semi))
    }
    ctx.closePath()
    ctx.fillStyle = palette.brand
    ctx.globalAlpha = 0.12
    ctx.fill()
    ctx.globalAlpha = 1

    ctx.fillStyle = palette.brand
    ctx.font = '10px system-ui, sans-serif'
    ctx.textAlign = 'right'
    ctx.fillText('预测：给定参数的递推', left + width - 6, top + 14)
    ctx.fillText('浅色带：随步长扩大的示意带，非正式 95% 区间', left + width - 6, top + 28)
    ctx.textAlign = 'left'
  }

  // 中层面板：第 1 步看差分序列，之后并排对比「差分 ACF（定阶）」与「残差 ACF（检验）」
  const drawAcfPanel = (
    x0: number,
    panelWidth: number,
    acf: number[],
    title: string,
    showTicks: boolean,
  ): void => {
    ctx.strokeStyle = palette.line
    ctx.lineWidth = 1
    ctx.strokeRect(x0, middleTop, panelWidth, middleHeight)
    ctx.fillStyle = palette.muted
    ctx.font = '10px system-ui, sans-serif'
    ctx.fillText(title, x0 + 4, middleTop - 8)
    const zeroY = middleTop + middleHeight / 2
    const limit = 1.96 / Math.sqrt(Math.max(1, series.value.differences.length))
    ctx.setLineDash([3, 3])
    ctx.strokeStyle = palette.lineStrong
    ctx.beginPath()
    ctx.moveTo(x0, zeroY - limit * (middleHeight / 2))
    ctx.lineTo(x0 + panelWidth, zeroY - limit * (middleHeight / 2))
    ctx.moveTo(x0, zeroY + limit * (middleHeight / 2))
    ctx.lineTo(x0 + panelWidth, zeroY + limit * (middleHeight / 2))
    ctx.stroke()
    ctx.setLineDash([])
    ctx.beginPath()
    ctx.moveTo(x0, zeroY)
    ctx.lineTo(x0 + panelWidth, zeroY)
    ctx.stroke()
    const barWidth = panelWidth / Math.max(1, acf.length)
    acf.forEach((value, index) => {
      const x = x0 + index * barWidth + barWidth / 2
      const height = value * (middleHeight / 2)
      ctx.fillStyle = index === 0 ? palette.lineStrong : palette.category.prediction
      ctx.globalAlpha = index === 0 ? 0.4 : 0.75
      ctx.fillRect(x - Math.max(2, barWidth * 0.18), zeroY, Math.max(3, barWidth * 0.36), -height)
      ctx.globalAlpha = 1
      if (showTicks) {
        ctx.fillStyle = palette.subtle
        ctx.font = '9px system-ui, sans-serif'
        ctx.textAlign = 'center'
        ctx.fillText(String(index), x, middleTop + middleHeight + 14)
        ctx.textAlign = 'left'
      }
    })
  }

  if (stepIndex.value === 1) {
    ctx.strokeStyle = palette.line
    ctx.strokeRect(left, middleTop, width, middleHeight)
    ctx.fillStyle = palette.muted
    ctx.font = '10px system-ui, sans-serif'
    ctx.fillText(
      `一阶差分 z_t = y_t − y_{t−1}：${series.value.differences.length} 个可观测差分`,
      left + 6,
      middleTop - 8,
    )
    const differences = series.value.differences
    const minDiff = Math.min(...differences) - 0.2
    const maxDiff = Math.max(...differences) + 0.2
    const dy = (value: number): number =>
      middleTop + ((maxDiff - value) / (maxDiff - minDiff)) * middleHeight
    ctx.beginPath()
    ctx.moveTo(left, dy(0))
    ctx.lineTo(left + width, dy(0))
    ctx.strokeStyle = palette.lineStrong
    ctx.globalAlpha = 0.5
    ctx.stroke()
    ctx.globalAlpha = 1
    ctx.beginPath()
    differences.forEach((value, index) => {
      const x = left + (index / Math.max(1, differences.length - 1)) * width
      if (index === 0) ctx.moveTo(x, dy(value))
      else ctx.lineTo(x, dy(value))
    })
    ctx.strokeStyle = palette.brand
    ctx.lineWidth = 1.6
    ctx.stroke()
  } else if (stepIndex.value >= 2) {
    const gap = 10
    const panelWidth = (width - gap) / 2
    drawAcfPanel(left, panelWidth, series.value.acf, '差分 ACF（定阶用）', true)
    drawAcfPanel(
      left + panelWidth + gap,
      panelWidth,
      forecast.value.residualAcf,
      '残差 ACF（检验用）',
      false,
    )
  } else {
    ctx.strokeStyle = palette.line
    ctx.strokeRect(left, middleTop, width, middleHeight)
    ctx.fillStyle = palette.subtle
    ctx.font = '10px system-ui, sans-serif'
    ctx.fillText('先差分，再分别计算差分 ACF 与残差 ACF', left + 6, middleTop + middleHeight / 2 + 3)
  }
}
</script>

<template>
  <VizFrame
    title="ARIMA · 差分、ACF 与短期预测"
    subtitle="主图可切换原始尺度 / 一阶差分；下方左为差分 ACF（定阶用），右为残差 ACF（检验用）"
    stage-label="ARIMA 时间序列动画"
    :narration="narration"
    :pseudocode="[
      '输入序列 $y_1 \\dots y_n$',
      '一阶差分，得到 $n-1$ 个可观测差分',
      '计算差分 ACF，初选 $p, q$',
      '给定 $\\varphi, \\theta$（本页不估计参数）',
      '看残差 ACF 是否接近白噪声（检验示意）',
      '递推 $\\hat{z}_{n+h}$，再累加回 $\\hat{y}_{n+h}$',
      '返回点预测与示意带',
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
        aria-label="ARIMA 动画：主图可在带趋势的原始序列与一阶差分之间切换；下方并排显示差分 ACF 与残差 ACF，最后回到原尺度展示预测与示意带。"
      />
    </template>

    <template #legend>
      <span class="flex items-center gap-1.5"><span class="inline-block h-0.5 w-4 bg-cat-pred" /> 原始序列</span>
      <span class="flex items-center gap-1.5"><span class="inline-block h-0.5 w-4 bg-brand" /> 差分 / 预测</span>
      <span>48 个观测 → 47 个差分</span>
      <span>浅色带：随步长扩大的示意带，非正式 95% 区间</span>
    </template>

    <template #params>
      <div class="flex items-center justify-between rounded border border-line-strong px-2 py-1.5 text-xs">
        <span class="text-ink-muted">主图：{{ view === 'level' ? '原始尺度 y_t' : '一阶差分 z_t' }}</span>
        <button
          type="button"
          role="switch"
          :aria-checked="view === 'diff'"
          class="relative h-6 w-11 rounded-full border transition-colors"
          :class="view === 'diff' ? 'border-brand-solid bg-brand-solid' : 'border-line-strong bg-paper-3'"
          aria-label="切换主图原始尺度与一阶差分"
          @click="view = view === 'level' ? 'diff' : 'level'"
        >
          <span
            class="absolute top-0.5 h-4 w-4 rounded-full bg-paper shadow transition-all"
            :class="view === 'diff' ? 'left-6' : 'left-1'"
          />
        </button>
      </div>
      <label class="block text-xs">
        <span class="flex justify-between text-ink-muted">
          <span>自回归系数 φ</span><span class="num">{{ phi.toFixed(2) }}</span>
        </span>
        <input v-model.number="phi" type="range" min="0" max="0.9" step="0.05" class="mt-1 w-full accent-brand" />
      </label>
      <label class="block text-xs">
        <span class="flex justify-between text-ink-muted">
          <span>预测步长 h</span><span class="num">{{ horizon }}</span>
        </span>
        <input v-model.number="horizon" type="range" min="2" max="10" step="1" class="mt-1 w-full accent-brand" />
      </label>
      <p class="text-[11px] leading-relaxed text-ink-subtle">
        数据由固定的 ARIMA(1,1,1) 生成。本页 θ=0.30 固定、φ 由滑块给定，都属于「给定参数的递推」，没有真正估计参数；
        φ 越接近 1，预测越依赖最近的差分值。主图开关只改变纵轴口径，下方差分 ACF 与残差 ACF 始终分开计算；
        播放到最后一步会自动切回原尺度。
      </p>
    </template>
  </VizFrame>
</template>