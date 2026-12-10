<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import VizFrame from './VizFrame.vue'
import { readPalette } from './palette'
import { useCanvasStage } from './useCanvasStage'
import { useSimLoop } from './useSimLoop'
import { gradientDescentPath, nlpGradient } from '@/algorithms/nlp'
import type { MetricItem } from './types'

const palette = readPalette()
const stepSize = ref(0.18)
const stepIndex = ref(0)
const codeLine = ref(0)
const narration = ref(
  '这是一个碗形目标函数：等值线是一圈圈椭圆。梯度下降从左上角的初始点出发，每一步都沿负梯度方向走，步长太大会来回震荡，太小则走得很慢。',
)

const path = computed(() => gradientDescentPath({ x: -2.4, y: 2.6 }, stepSize.value, 42))
const revealCount = computed(() => {
  const schedule = [1, 3, 6, 10, 16, 24, 34, 43]
  return schedule[Math.min(stepIndex.value, schedule.length - 1)]!
})
const current = computed(() => path.value[Math.min(revealCount.value, path.value.length) - 1]!)
const frame = useSimLoop({ step, draw, interval: 900 })
const { playing, speed, done } = frame

const metrics = computed<MetricItem[]>(() => {
  const point = current.value
  const [gx, gy] = nlpGradient(point.x, point.y)
  return [
    { label: '当前点', value: `(${point.x.toFixed(2)}, ${point.y.toFixed(2)})` },
    { label: '目标值 f', value: point.value.toFixed(3) },
    { label: '梯度模长', value: Math.hypot(gx, gy).toFixed(3) },
    { label: '迭代轮数', value: String(revealCount.value - 1) },
  ]
})

function step(): boolean {
  if (stepIndex.value >= 7) {
    narration.value = `迭代到 (${current.value.x.toFixed(2)}, ${current.value.y.toFixed(2)})，梯度已经很小，目标值 ${current.value.value.toFixed(3)}，接近理论最优 (2, 1)。`
    codeLine.value = 5
    return false
  }
  stepIndex.value++
  if (stepIndex.value === 1) {
    codeLine.value = 0
    narration.value = '第 1 步：选一个初始点。非线性规划通常只能保证局部收敛，初始点会影响最终结果。'
  } else if (stepIndex.value <= 3) {
    codeLine.value = 2
    narration.value = `第 ${stepIndex.value} 步：计算梯度 ∇f=(${nlpGradient(current.value.x, current.value.y).map((value) => value.toFixed(1)).join(', ')})，负梯度方向是当前下降最快的方向。`
  } else if (stepIndex.value <= 6) {
    codeLine.value = 3
    narration.value = `第 ${stepIndex.value} 步：沿方向走固定步长 ${stepSize.value.toFixed(2)}。点列正在向椭圆中心 (2, 1) 靠近。`
  } else {
    codeLine.value = 5
    narration.value = '第 7 步：梯度模长接近零，满足停止条件。迭代法给出的是近似最优解，不是解析解。'
  }
  return stepIndex.value < 7
}

function reset(): void {
  frame.pause()
  stepIndex.value = 0
  codeLine.value = 0
  done.value = false
  narration.value =
    '这是一个碗形目标函数：等值线是一圈圈椭圆。梯度下降从左上角的初始点出发，每一步都沿负梯度方向走，步长太大会来回震荡，太小则走得很慢。'
  frame.drawNow()
}

watch(stepSize, reset)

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
  const width = stage.width - 78
  const height = stage.height - 74
  const minX = -3.2
  const maxX = 3.4
  const minY = -1.4
  const maxY = 3.4
  const px = (x: number): number => left + ((x - minX) / (maxX - minX)) * width
  const py = (y: number): number => top + ((maxY - y) / (maxY - minY)) * height

  ctx.strokeStyle = palette.line
  ctx.lineWidth = 1
  ctx.strokeRect(left, top, width, height)
  ctx.fillStyle = palette.subtle
  ctx.font = '10px system-ui, sans-serif'
  ctx.fillText('x', left + width + 6, top + height + 4)
  ctx.fillText('y', left - 8, top - 8)

  const levels = [0.3, 0.8, 1.6, 2.8, 4.5, 7, 10.5]
  ctx.save()
  ctx.beginPath()
  ctx.rect(left, top, width, height)
  ctx.clip()
  levels.forEach((level, index) => {
    ctx.beginPath()
    for (let angle = 0; angle <= Math.PI * 2 + 0.05; angle += 0.05) {
      const x = 2 + Math.sqrt(level) * Math.cos(angle)
      const y = 1 + Math.sqrt(level / 2) * Math.sin(angle)
      if (angle === 0) ctx.moveTo(px(x), py(y))
      else ctx.lineTo(px(x), py(y))
    }
    ctx.strokeStyle = palette.category.optimization
    ctx.globalAlpha = 0.16 + index * 0.05
    ctx.lineWidth = 1
    ctx.stroke()
    ctx.globalAlpha = 1
  })
  ctx.restore()

  if (stepIndex.value === 0) {
    ctx.beginPath()
    path.value.forEach((point, index) => {
      if (index === 0) ctx.moveTo(px(point.x), py(point.y))
      else ctx.lineTo(px(point.x), py(point.y))
    })
    ctx.strokeStyle = palette.brand
    ctx.globalAlpha = 0.18
    ctx.lineWidth = 1.2
    ctx.stroke()
    ctx.globalAlpha = 1
  }

  const visible = path.value.slice(0, Math.max(1, revealCount.value))
  ctx.beginPath()
  visible.forEach((point, index) => {
    if (index === 0) ctx.moveTo(px(point.x), py(point.y))
    else ctx.lineTo(px(point.x), py(point.y))
  })
  ctx.strokeStyle = palette.brand
  ctx.lineWidth = 2
  ctx.stroke()

  visible.forEach((point, index) => {
    if (index === 0) return
    ctx.beginPath()
    ctx.arc(px(point.x), py(point.y), 2.6, 0, Math.PI * 2)
    ctx.fillStyle = palette.brand
    ctx.globalAlpha = 0.35 + (index / visible.length) * 0.65
    ctx.fill()
    ctx.globalAlpha = 1
  })

  ctx.beginPath()
  ctx.arc(px(2), py(1), 5, 0, Math.PI * 2)
  ctx.strokeStyle = palette.win
  ctx.lineWidth = 2
  ctx.stroke()
  ctx.fillStyle = palette.win
  ctx.font = '10px system-ui, sans-serif'
  ctx.fillText('理论最优 (2, 1)', px(2) + 8, py(1) - 6)

  const point = current.value
  ctx.beginPath()
  ctx.arc(px(point.x), py(point.y), 5, 0, Math.PI * 2)
  ctx.fillStyle = palette.ink
  ctx.fill()
  ctx.fillStyle = palette.ink
  ctx.fillText(`x₀=(${point.x.toFixed(2)}, ${point.y.toFixed(2)})`, px(point.x) + 8, py(point.y) + 14)
}
</script>

<template>
  <VizFrame
    title="非线性规划 · 沿负梯度下山"
    subtitle="等值线越靠内目标值越小；折线是梯度下降的迭代轨迹"
    stage-label="非线性规划梯度下降动画"
    :narration="narration"
    :pseudocode="[
      'x ← 初始点',
      'while 未满足停止条件:',
      '  计算梯度 ∇f(x)',
      '  选择搜索方向 d（这里 d = −∇f）',
      '  按步长 α 更新 x ← x + αd',
      '返回 x 与 f(x)',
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
        aria-label="非线性规划动画：椭圆等值线与梯度下降迭代轨迹。"
      />
    </template>

    <template #legend>
      <span class="flex items-center gap-1.5"><span class="inline-block h-2.5 w-2.5 rounded-full bg-brand" /> 迭代点</span>
      <span class="flex items-center gap-1.5"><span class="inline-block h-2.5 w-2.5 rounded-full border-2 border-win" /> 理论最优</span>
      <span>等值线是椭圆，越靠内目标值越小</span>
    </template>

    <template #params>
      <label class="block text-xs">
        <span class="flex justify-between text-ink-muted">
          <span>步长 α</span><span class="num">{{ stepSize.toFixed(2) }}</span>
        </span>
        <input v-model.number="stepSize" type="range" min="0.06" max="0.24" step="0.02" class="mt-1 w-full accent-brand" />
      </label>
      <p class="text-[11px] leading-relaxed text-ink-subtle">
        目标函数 f(x,y)=(x−2)²+2(y−1)²。步长调大，轨迹会开始来回折返；调到很小则收敛得很慢。
      </p>
    </template>
  </VizFrame>
</template>
