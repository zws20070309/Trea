<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import VizFrame from './VizFrame.vue'
import { readPalette } from './palette'
import { useCanvasStage } from './useCanvasStage'
import { useSimLoop } from './useSimLoop'
import { TinyMlp, makeNonlinearData, mlpLoss } from '@/algorithms/bp'
import type { MetricItem } from './types'

const palette = readPalette()
const data = makeNonlinearData()
/** 奇偶分训练/验证：训练损失下降时，验证损失是否也降是另一回事 */
const trainData = data.filter((_, index) => index % 2 === 0)
const validData = data.filter((_, index) => index % 2 === 1)
const probe = trainData[Math.floor(trainData.length * 0.6)]!

const hidden = ref(6)
const learningRate = ref(0.06)
const MAX_STEPS = 180
const EPOCHS_PER_STEP = 10

function createModel(): TinyMlp {
  return new TinyMlp(hidden.value, 20261209)
}

let model = createModel()
const revision = ref(0)
const epoch = ref(0)
const loss = ref(mlpLoss(model, trainData))
const valLoss = ref(mlpLoss(model, validData))
const history = ref<{ train: number; valid: number }[]>([
  { train: loss.value, valid: valLoss.value },
])
const stepCount = ref(0)
const trackSteps = ref(0)
const codeLine = ref(0)
const narration = ref(
  '训练集与验证集按奇偶分开。播放时每次训练 10 个 epoch；单权重追踪可以停下来，看清一次更新里预测、误差信号、梯度与权重各自怎么变。',
)

const trackLayer = ref<'w1' | 'w2'>('w2')
const trackUnit = ref(0)
const unitOptions = computed(() => Array.from({ length: hidden.value }, (_, index) => index))
const trackIndex = computed(() => Math.min(trackUnit.value, Math.max(0, hidden.value - 1)))
const trackLabel = computed(() => `${trackLayer.value}[${trackIndex.value}]`)
const trackArray = computed(() => {
  revision.value
  return trackLayer.value === 'w1' ? model.weights.w1 : model.weights.w2
})
const trackWeight = computed(() => {
  revision.value
  return trackArray.value[trackIndex.value] ?? 0
})

const lastTrack = ref<{
  before: number
  after: number
  analytic: number
  numeric: number
  lossBefore: number
  lossAfter: number
  valBefore: number
  valAfter: number
} | null>(null)

/** 放大入口：把「单权重对单样本损失」切成一条曲线，切线斜率就是解析梯度 */
const zoomed = ref(false)
const weightSlice = computed(() => {
  revision.value
  const array = trackArray.value
  const index = trackIndex.value
  const original = array[index] ?? 0
  const span = Math.max(0.3, Math.min(1.4, Math.abs(original) * 0.9 + 0.35))
  const points: { weight: number; loss: number }[] = []
  let nextLoss = 0
  try {
    for (let step = 0; step <= 48; step++) {
      const weight = original - span + (2 * span * step) / 48
      array[index] = weight
      points.push({ weight, loss: sampleLoss() })
    }
    const analytic = tracked.value.analytic
    const next = original - learningRate.value * analytic
    array[index] = next
    nextLoss = sampleLoss()
    return {
      points,
      span,
      weight: original,
      analytic,
      next,
      nextLoss,
    }
  } finally {
    array[index] = original
  }
})

function forward(): { prediction: number; hiddenValues: number[] } {
  const hiddenValues = model.weights.w1.map((weight, index) =>
    Math.tanh(weight * probe.x + model.weights.b1[index]!),
  )
  const prediction = hiddenValues.reduce(
    (sum, value, index) => sum + model.weights.w2[index]! * value,
    model.weights.b2,
  )
  return { prediction, hiddenValues }
}

function sampleLoss(): number {
  const error = model.predict(probe.x) - probe.y
  return error * error
}

function numericGradient(): number {
  const array = trackArray.value
  const index = trackIndex.value
  const original = array[index] ?? 0
  const epsilon = 1e-5
  try {
    array[index] = original + epsilon
    const plus = sampleLoss()
    array[index] = original - epsilon
    const minus = sampleLoss()
    return (plus - minus) / (2 * epsilon)
  } finally {
    array[index] = original
  }
}

const tracked = computed(() => {
  revision.value
  const { prediction, hiddenValues } = forward()
  const error = prediction - probe.y
  const signal = 2 * error
  const hiddenValue = hiddenValues[trackIndex.value] ?? 0
  const analytic =
    trackLayer.value === 'w2'
      ? signal * hiddenValue
      : signal * (model.weights.w2[trackIndex.value] ?? 0) * (1 - hiddenValue * hiddenValue) * probe.x
  const numeric = numericGradient()
  return {
    prediction,
    error,
    signal,
    hiddenValue,
    weight: trackWeight.value,
    analytic,
    numeric,
    relative: Math.abs(analytic - numeric) / Math.max(1e-12, Math.abs(analytic)),
  }
})

const frame = useSimLoop({ step, draw, interval: 100 })
const { playing, speed, done } = frame

const valRising = computed(() => {
  if (history.value.length < 8) return false
  const minValid = Math.min(...history.value.map((item) => item.valid))
  return valLoss.value > minValid + Math.max(1e-4, minValid * 0.02)
})

const metrics = computed<MetricItem[]>(() => [
  { label: 'Epoch', value: `${epoch.value} / ${MAX_STEPS * EPOCHS_PER_STEP}` },
  { label: '训练 MSE', value: loss.value.toFixed(5) },
  {
    label: '验证 MSE',
    value: `${valLoss.value.toFixed(5)}${valRising.value ? ' ↑' : ''}`,
  },
  { label: '单权更新', value: `${trackSteps.value} 次` },
])

function step(): boolean {
  if (stepCount.value >= MAX_STEPS) {
    narration.value = `训练到 ${MAX_STEPS * EPOCHS_PER_STEP} 个 epoch：训练 MSE=${loss.value.toFixed(5)}，验证 MSE=${valLoss.value.toFixed(5)}。${valRising.value ? '验证损失已经回升，训练损失继续下降并不代表泛化更好；真实项目要在验证集上早停。' : '两条曲线都在下降，但仍不能保证换一批数据也一样好。'}`
    codeLine.value = 8
    return false
  }
  for (let index = 0; index < EPOCHS_PER_STEP; index++) {
    model.trainEpoch(trainData, learningRate.value)
  }
  stepCount.value++
  epoch.value = model.epoch
  loss.value = model.loss
  valLoss.value = mlpLoss(model, validData)
  history.value = [...history.value, { train: loss.value, valid: valLoss.value }]
  revision.value++
  codeLine.value = 8
  narration.value = `第 ${epoch.value} 个 epoch：训练 MSE=${model.loss.toFixed(5)}，验证 MSE=${valLoss.value.toFixed(5)}。前向得到预测，反向把误差信号逐层传回，再沿负梯度更新；隐藏层 ${hidden.value} 个 tanh 单元在贴合曲线。`
  return stepCount.value < MAX_STEPS
}

function runTrackedStep(): void {
  frame.pause()
  const before = trackWeight.value
  const { analytic, numeric } = tracked.value
  const lossBefore = loss.value
  const valBefore = valLoss.value
  const array = trackArray.value
  array[trackIndex.value] = before - learningRate.value * analytic
  revision.value++
  const nextLoss = mlpLoss(model, trainData)
  const nextValid = mlpLoss(model, validData)
  model.loss = nextLoss
  loss.value = nextLoss
  valLoss.value = nextValid
  history.value = [...history.value, { train: nextLoss, valid: nextValid }]
  trackSteps.value++
  lastTrack.value = {
    before,
    after: trackWeight.value,
    analytic,
    numeric,
    lossBefore,
    lossAfter: nextLoss,
    valBefore,
    valAfter: nextValid,
  }
  codeLine.value = 7
  narration.value = `单权重 ${trackLabel.value}：解析梯度 ${analytic.toExponential(2)}，数值差分 ${numeric.toExponential(2)}；权重 ${before.toFixed(4)} → ${trackWeight.value.toFixed(4)}。只改这一个参数，训练 MSE ${lossBefore.toFixed(5)} → ${nextLoss.toFixed(5)}，验证 MSE ${valBefore.toFixed(5)} → ${nextValid.toFixed(5)}。`
  frame.drawNow()
}

function reset(): void {
  frame.pause()
  model = createModel()
  revision.value++
  epoch.value = 0
  loss.value = mlpLoss(model, trainData)
  valLoss.value = mlpLoss(model, validData)
  history.value = [{ train: loss.value, valid: valLoss.value }]
  stepCount.value = 0
  trackSteps.value = 0
  trackUnit.value = Math.min(trackUnit.value, hidden.value - 1)
  lastTrack.value = null
  codeLine.value = 0
  done.value = false
  narration.value =
    '训练集与验证集按奇偶分开。播放时每次训练 10 个 epoch；单权重追踪可以停下来，看清一次更新里预测、误差信号、梯度与权重各自怎么变。'
  frame.drawNow()
}

watch([hidden, learningRate], reset)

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
  const top = 28
  const width = Math.max(60, stage.width - 70)
  const height = Math.max(80, stage.height - 110 - (zoomed.value ? 118 : 0))
  const low = -1.4
  const high = 1.4
  const px = (x: number): number => left + ((x + 1) / 2) * width
  const py = (y: number): number => top + (1 - (y - low) / (high - low)) * height

  ctx.strokeStyle = palette.line
  ctx.lineWidth = 1
  ctx.strokeRect(left, top, width, height)
  ctx.strokeStyle = palette.line
  ctx.globalAlpha = 0.5
  ctx.beginPath()
  ctx.moveTo(left, py(0))
  ctx.lineTo(left + width, py(0))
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

  trainData.forEach((sample) => {
    ctx.beginPath()
    ctx.arc(px(sample.x), py(sample.y), 3.2, 0, Math.PI * 2)
    ctx.fillStyle = palette.ink
    ctx.fill()
    ctx.strokeStyle = palette.paper
    ctx.lineWidth = 1.2
    ctx.stroke()
  })
  validData.forEach((sample) => {
    ctx.beginPath()
    ctx.arc(px(sample.x), py(sample.y), 3.2, 0, Math.PI * 2)
    ctx.fillStyle = palette.paper
    ctx.fill()
    ctx.strokeStyle = palette.ink
    ctx.lineWidth = 1.4
    ctx.stroke()
  })

  const curve = model.curve(-1, 1, 120)
  ctx.beginPath()
  curve.forEach((point, index) => {
    const x = px(point.x)
    const y = py(Math.max(low, Math.min(high, point.y)))
    if (index === 0) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  })
  ctx.strokeStyle = palette.category.prediction
  ctx.lineWidth = 2.4
  ctx.stroke()

  if (zoomed.value) {
    // 放大视图：只改一个权重，把单样本损失画成一条曲线
    const bandX = left
    const bandTop = top + height + 10
    const bandWidth = width
    const bandHeight = stage.height - 10 - bandTop
    if (bandHeight > 58) {
      const slice = weightSlice.value
      const losses = slice.points.map((point) => point.loss)
      const lowLoss = Math.min(...losses)
      const highLoss = Math.max(...losses)
      const padLoss = Math.max(1e-9, (highLoss - lowLoss) * 0.15)
      const lowW = slice.weight - slice.span
      const highW = slice.weight + slice.span
      const sx = (weightValue: number): number =>
        bandX + ((weightValue - lowW) / Math.max(1e-9, highW - lowW)) * bandWidth
      const sy = (lossValue: number): number => {
        const raw =
          bandTop + bandHeight - ((lossValue - (lowLoss - padLoss)) / Math.max(1e-9, highLoss - lowLoss + padLoss * 2)) * bandHeight
        return Math.min(bandTop + bandHeight, Math.max(bandTop, raw))
      }
      ctx.fillStyle = palette.paper
      ctx.fillRect(bandX, bandTop, bandWidth, bandHeight)
      ctx.strokeStyle = palette.line
      ctx.lineWidth = 1
      ctx.strokeRect(bandX, bandTop, bandWidth, bandHeight)

      ctx.beginPath()
      slice.points.forEach((point, index) => {
        const x = sx(point.weight)
        const y = sy(point.loss)
        if (index === 0) ctx.moveTo(x, y)
        else ctx.lineTo(x, y)
      })
      ctx.strokeStyle = palette.category.prediction
      ctx.lineWidth = 1.8
      ctx.stroke()

      const current = slice.points.reduce((best, point) =>
        Math.abs(point.weight - slice.weight) < Math.abs(best.weight - slice.weight) ? point : best,
      )
      const tangentStart = { w: lowW, l: current.loss + slice.analytic * (lowW - slice.weight) }
      const tangentEnd = { w: highW, l: current.loss + slice.analytic * (highW - slice.weight) }
      ctx.setLineDash([4, 3])
      ctx.strokeStyle = palette.equiv
      ctx.lineWidth = 1.3
      ctx.beginPath()
      ctx.moveTo(sx(tangentStart.w), sy(tangentStart.l))
      ctx.lineTo(sx(tangentEnd.w), sy(tangentEnd.l))
      ctx.stroke()
      ctx.setLineDash([])

      ctx.beginPath()
      ctx.arc(sx(slice.weight), sy(current.loss), 4, 0, Math.PI * 2)
      ctx.fillStyle = palette.ink
      ctx.fill()
      ctx.beginPath()
      ctx.arc(sx(slice.next), sy(slice.nextLoss), 4, 0, Math.PI * 2)
      ctx.fillStyle = palette.paper
      ctx.fill()
      ctx.strokeStyle = palette.brand
      ctx.lineWidth = 2
      ctx.stroke()
      ctx.setLineDash([2, 3])
      ctx.strokeStyle = palette.brand
      ctx.beginPath()
      ctx.moveTo(sx(slice.weight), bandTop)
      ctx.lineTo(sx(slice.weight), bandTop + bandHeight)
      ctx.moveTo(sx(slice.next), bandTop)
      ctx.lineTo(sx(slice.next), bandTop + bandHeight)
      ctx.stroke()
      ctx.setLineDash([])

      ctx.fillStyle = palette.muted
      ctx.font = '9px system-ui, sans-serif'
      ctx.fillText(
        `放大：L(w) 切片 · 跟踪 ${trackLabel.value}（样本 x=${probe.x.toFixed(2)}）`,
        bandX + 4,
        bandTop + 10,
      )
      ctx.fillStyle = palette.ink
      ctx.fillText(`当前 w = ${slice.weight.toFixed(4)}`, bandX + 4, bandTop + 22)
      ctx.fillStyle = palette.equiv
      ctx.fillText(`切线斜率 g = ${slice.analytic.toExponential(2)}`, bandX + 4, bandTop + 34)
      ctx.fillStyle = palette.brand
      ctx.fillText(
        `更新后 w−ηg = ${slice.next.toFixed(4)}（L=${slice.nextLoss.toExponential(2)}）`,
        bandX + 4,
        bandTop + bandHeight - 4,
      )
    }
  } else {
    const sparkX = left
    const sparkY = stage.height - 54
    const sparkWidth = width
    const sparkHeight = 28
    ctx.strokeStyle = palette.line
    ctx.lineWidth = 1
    ctx.strokeRect(sparkX, sparkY, sparkWidth, sparkHeight)
    const values = history.value
    if (values.length > 1) {
      const logValues = values.map((item) => Math.log10(Math.max(1e-8, item.train)))
      const logValid = values.map((item) => Math.log10(Math.max(1e-8, item.valid)))
      let min = Math.min(...logValues, ...logValid)
      let max = Math.max(...logValues, ...logValid)
      if (max - min < 1e-9) {
        max += 1
        min -= 1
      }
      const line = (series: number[], color: string): void => {
        ctx.beginPath()
        series.forEach((value, index) => {
          const x = sparkX + (index / Math.max(1, series.length - 1)) * sparkWidth
          const y = sparkY + sparkHeight - ((value - min) / (max - min)) * sparkHeight
          if (index === 0) ctx.moveTo(x, y)
          else ctx.lineTo(x, y)
        })
        ctx.strokeStyle = color
        ctx.lineWidth = 1.5
        ctx.stroke()
      }
      line(logValues, palette.category.prediction)
      line(logValid, palette.danger)
    }
    ctx.fillStyle = palette.subtle
    ctx.font = '9px system-ui, sans-serif'
    ctx.fillText('MSE（对数刻度）', sparkX + 4, sparkY + 10)
    ctx.fillStyle = palette.category.prediction
    ctx.fillText(`训练 ${loss.value.toFixed(5)}`, sparkX + 4, sparkY + 22)
    ctx.fillStyle = palette.danger
    ctx.fillText(`验证 ${valLoss.value.toFixed(5)}`, sparkX + 96, sparkY + 22)
  }
}
</script>

<template>
  <VizFrame
    title="BP 神经网络 · 曲线是怎么被学出来的"
    subtitle="实心点是训练集、空心点是验证集；可停下做单权重追踪，并放大看 L(w) 切片"
    stage-label="BP 神经网络拟合动画"
    :narration="narration"
    :pseudocode="[
      '初始化权重与偏置',
      'for epoch in $1 \\dots E$:',
      '  前向传播得到 $\\hat{y}$',
      '  $L \\leftarrow \\operatorname{loss}(\\hat{y}, y)$',
      '  输出层误差信号 $\\delta \\leftarrow 2(\\hat{y} - y)$',
      '  反向传播得到 $\\partial L / \\partial w$',
      '  $w \\leftarrow w - \\eta \\partial L / \\partial w$',
      '用 $[L(w+\\varepsilon) - L(w-\\varepsilon)] / 2\\varepsilon$ 校验梯度',
      '记录训练损失与验证损失',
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
        aria-label="BP 神经网络训练动画：实心点为训练集、空心点为验证集，绿色曲线是网络预测；底部可切换训练/验证损失曲线或单权重损失切片。"
      />

      <div class="mt-2 rounded border border-line bg-paper-2 px-3 py-2 text-[11px] leading-relaxed">
        <div class="flex flex-wrap gap-x-3 gap-y-1 text-ink-muted">
          <span>跟踪 {{ trackLabel }}</span>
          <span>样本 x = <span class="num text-ink">{{ probe.x.toFixed(2) }}</span>，y = <span class="num text-ink">{{ probe.y.toFixed(2) }}</span></span>
          <span>学习率 η = <span class="num text-ink">{{ learningRate.toFixed(3) }}</span></span>
        </div>
        <div class="mt-1 grid grid-cols-2 gap-x-3 gap-y-0.5 text-ink-muted sm:grid-cols-3">
          <p>预测 ŷ <span class="num text-ink">{{ tracked.prediction.toFixed(3) }}</span></p>
          <p>误差信号 2(ŷ−y) <span class="num text-ink">{{ tracked.signal.toFixed(3) }}</span></p>
          <p>隐藏值 h <span class="num text-ink">{{ tracked.hiddenValue.toFixed(3) }}</span></p>
          <p>解析梯度 <span class="num text-ink">{{ tracked.analytic.toExponential(2) }}</span></p>
          <p>数值差分 <span class="num text-ink">{{ tracked.numeric.toExponential(2) }}</span></p>
          <p>相对差 <span class="num text-ink">{{ tracked.relative.toExponential(1) }}</span></p>
        </div>
        <p v-if="lastTrack" class="mt-1 text-ink-subtle">
          上次单权更新：w {{ lastTrack.before.toFixed(4) }} → <span class="text-ink">更新后 {{ lastTrack.after.toFixed(4) }}</span>；训练 MSE
          {{ lastTrack.lossBefore.toFixed(5) }} → {{ lastTrack.lossAfter.toFixed(5) }}；验证 MSE
          {{ lastTrack.valBefore.toFixed(5) }} → {{ lastTrack.valAfter.toFixed(5) }}。
        </p>
        <p class="mt-1 text-ink-subtle">
          单权更新只改这一个参数（单样本 SGD），其余权重不动，用来核对梯度方向与数值；训练损失下降不等于泛化更好。
          打开「放大损失切片」后，底部曲线是 L(w) 在这一权重附近的切片，虚线切线斜率就是解析梯度。
        </p>
      </div>
    </template>

    <template #legend>
      <span class="flex items-center gap-1.5"><span class="inline-block h-2 w-2 rounded-full bg-ink" /> 训练集</span>
      <span class="flex items-center gap-1.5"><span class="inline-block h-2 w-2 rounded-full border border-ink" /> 验证集</span>
      <span class="flex items-center gap-1.5"><span class="inline-block h-0.5 w-4" :style="{ background: 'var(--color-cat-pred)' }" /> 网络预测 / 训练损失</span>
      <span class="flex items-center gap-1.5"><span class="inline-block h-0.5 w-4 bg-danger" /> 验证损失</span>
      <span>放大视图：实心点 = 当前 w，空心点 = 更新后 w</span>
    </template>

    <template #params>
      <label class="block text-xs">
        <span class="text-ink-muted">隐藏层单元</span>
        <select v-model.number="hidden" class="mt-1 min-h-11 w-full rounded border border-line-strong bg-paper px-2 text-xs">
          <option :value="4">4 个 tanh</option>
          <option :value="6">6 个 tanh</option>
          <option :value="8">8 个 tanh</option>
        </select>
      </label>
      <label class="block text-xs">
        <span class="flex justify-between text-ink-muted">
          <span>学习率 η</span><span class="num">{{ learningRate.toFixed(3) }}</span>
        </span>
        <input v-model.number="learningRate" type="range" min="0.01" max="0.2" step="0.01" class="mt-1 w-full accent-brand" />
      </label>
      <div class="grid grid-cols-2 gap-2">
        <label class="block text-xs">
          <span class="text-ink-muted">层</span>
          <select v-model="trackLayer" class="mt-1 min-h-11 w-full rounded border border-line-strong bg-paper px-2 text-xs">
            <option value="w1">w1</option>
            <option value="w2">w2</option>
          </select>
        </label>
        <label class="block text-xs">
          <span class="text-ink-muted">单元</span>
          <select v-model.number="trackUnit" class="mt-1 min-h-11 w-full rounded border border-line-strong bg-paper px-2 text-xs">
            <option v-for="index in unitOptions" :key="index" :value="index">{{ index + 1 }}</option>
          </select>
        </label>
      </div>
      <button
        type="button"
        class="min-h-11 w-full rounded border px-3 text-xs transition-colors"
        :class="zoomed ? 'border-brand-solid bg-brand-solid text-white' : 'border-line-strong hover:bg-paper-3'"
        @click="zoomed = !zoomed"
      >
        {{ zoomed ? '收起损失切片（恢复损失曲线）' : '放大单权重损失切片' }}
      </button>
      <button
        type="button"
        class="min-h-11 w-full rounded border border-line-strong px-3 text-xs transition-colors hover:bg-paper-3"
        @click="runTrackedStep"
      >
        单权重单步（暂停并更新一次）
      </button>
      <p class="text-[11px] leading-relaxed text-ink-subtle">
        学习率太大可能震荡甚至发散，太小则收敛很慢。验证损失回升而训练损失继续下降，就是「训练更好、泛化更差」的信号。
      </p>
    </template>
  </VizFrame>
</template>
