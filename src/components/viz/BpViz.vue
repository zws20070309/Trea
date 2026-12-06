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
const hidden = ref(6)
const learningRate = ref(0.06)
const MAX_STEPS = 180
const EPOCHS_PER_STEP = 12

function createModel(): TinyMlp {
  return new TinyMlp(hidden.value, 20261209)
}

let model = createModel()
const epoch = ref(0)
const loss = ref(mlpLoss(model, data))
const history = ref<number[]>([loss.value])
const stepCount = ref(0)
const codeLine = ref(0)
const narration = ref(
  '绿线是当前网络的预测曲线，黑点是观测。每次播放步骤训练 12 个 epoch：前向算误差，反向把误差逐层传回去，再沿负梯度更新权重。',
)

const frame = useSimLoop({ step, draw, interval: 100 })
const { playing, speed, done } = frame

const metrics = computed<MetricItem[]>(() => [
  { label: 'Epoch', value: `${epoch.value} / ${MAX_STEPS * EPOCHS_PER_STEP}` },
  { label: 'MSE', value: loss.value.toFixed(5) },
  { label: '隐藏层', value: `${hidden.value} 个 tanh` },
  { label: '学习率', value: learningRate.value.toFixed(3) },
])

function step(): boolean {
  if (stepCount.value >= MAX_STEPS) {
    narration.value = `训练到 ${MAX_STEPS * EPOCHS_PER_STEP} 个 epoch，MSE=${loss.value.toFixed(5)}。继续训练可能过拟合；真实项目要用验证集早停。`
    codeLine.value = 7
    return false
  }
  for (let index = 0; index < EPOCHS_PER_STEP; index++) {
    model.trainEpoch(data, learningRate.value)
  }
  stepCount.value++
  epoch.value = model.epoch
  loss.value = model.loss
  history.value = [...history.value.slice(-239), model.loss]
  // 反向传播与参数更新在同一轮 epoch 内完成，收敛后停在“记录损失”一行
  codeLine.value = model.loss < 0.01 ? 7 : 6
  narration.value = `第 ${epoch.value} 个 epoch：MSE=${model.loss.toFixed(5)}。前向传播得到预测，反向传播计算每层梯度；隐藏层 ${hidden.value} 个 tanh 单元正在逐步贴合这条非线性曲线。`
  return stepCount.value < MAX_STEPS
}

function reset(): void {
  frame.pause()
  model = createModel()
  epoch.value = 0
  loss.value = mlpLoss(model, data)
  history.value = [loss.value]
  stepCount.value = 0
  codeLine.value = 0
  done.value = false
  narration.value =
    '绿线是当前网络的预测曲线，黑点是观测。每次播放步骤训练 12 个 epoch：前向算误差，反向把误差逐层传回去，再沿负梯度更新权重。'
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

  const left = 54
  const top = 30
  const width = stage.width - 86
  const height = stage.height - 110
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

  for (const sample of data) {
    ctx.beginPath()
    ctx.arc(px(sample.x), py(sample.y), 3.2, 0, Math.PI * 2)
    ctx.fillStyle = palette.ink
    ctx.fill()
    ctx.strokeStyle = palette.paper
    ctx.lineWidth = 1.2
    ctx.stroke()
  }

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

  const sparkX = left
  const sparkY = stage.height - 54
  const sparkWidth = width
  const sparkHeight = 28
  ctx.strokeStyle = palette.line
  ctx.lineWidth = 1
  ctx.strokeRect(sparkX, sparkY, sparkWidth, sparkHeight)
  const values = history.value
  if (values.length > 1) {
    const logValues = values.map((value) => Math.log10(Math.max(1e-8, value)))
    let min = Math.min(...logValues)
    let max = Math.max(...logValues)
    if (max - min < 1e-9) {
      max += 1
      min -= 1
    }
    ctx.beginPath()
    logValues.forEach((value, index) => {
      const x = sparkX + (index / (logValues.length - 1)) * sparkWidth
      const y = sparkY + sparkHeight - ((value - min) / (max - min)) * sparkHeight
      if (index === 0) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
    })
    ctx.strokeStyle = palette.category.prediction
    ctx.lineWidth = 1.5
    ctx.stroke()
  }
  ctx.fillStyle = palette.subtle
  ctx.font = '10px system-ui, sans-serif'
  ctx.fillText(`MSE（对数刻度） ${loss.value.toFixed(5)}`, sparkX + 4, sparkY + 10)
}
</script>

<template>
  <VizFrame
    title="BP 神经网络 · 曲线是怎么被学出来的"
    subtitle="黑点是观测，绿线是网络预测；底部是训练损失（对数刻度）"
    stage-label="BP 神经网络拟合动画"
    :narration="narration"
    :pseudocode="[
      '初始化权重与偏置',
      'for epoch in $1 \\dots E$:',
      '  for 每个 batch:',
      '    前向传播得到 $\\hat{y}$',
      '    $L \\leftarrow \\operatorname{loss}(\\hat{y}, y)$',
      '    反向传播计算梯度',
      '    $w, b \\leftarrow w, b - \\eta \\nabla L$',
      '  记录本轮训练损失',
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
        aria-label="BP 神经网络训练动画：黑点是观测数据，绿色曲线是网络预测，底部是随训练下降的损失曲线。"
      />
    </template>

    <template #legend>
      <span class="flex items-center gap-1.5"><span class="inline-block h-2 w-2 rounded-full bg-ink" /> 观测</span>
      <span class="flex items-center gap-1.5"><span class="inline-block h-0.5 w-4" :style="{ background: 'var(--color-cat-pred)' }" /> 网络预测</span>
      <span>1 → {{ hidden }} → 1 的小网络</span>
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
      <p class="text-[11px] leading-relaxed text-ink-subtle">
        学习率太大可能震荡甚至发散，太小则收敛很慢。这里用单输入、单隐层、单输出，方便把注意力放在「误差如何反向传播」上。
      </p>
    </template>
  </VizFrame>
</template>
