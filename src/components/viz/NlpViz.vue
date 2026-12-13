<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import VizFrame from './VizFrame.vue'
import { readPalette } from './palette'
import { useCanvasStage } from './useCanvasStage'
import { useSimLoop } from './useSimLoop'
import { gradientDescentPath, nlpGradient } from '@/algorithms/nlp'
import type { MetricItem } from './types'

const palette = readPalette()
const START = { x: -2.4, y: 2.6 }
const MIN_X = -3.2
const MAX_X = 3.4
const MIN_Y = -1.4
const MAX_Y = 3.4
/** 教材里用来对照的三个步长：小于、等于、大于临界值 0.5 */
const PRESETS = [0.18, 0.5, 0.55]
const CHECK_STEP = 12

const stepSize = ref(0.18)
const stepIndex = ref(0)
const codeLine = ref(0)
const intro =
  '这是一个碗形目标函数：等值线是一圈圈椭圆。梯度下降从左上角的初始点出发，每一步都沿负梯度方向走，步长太大会来回震荡，太小则走得很慢。'
const narration = ref(intro)

const path = computed(() => gradientDescentPath(START, stepSize.value, 42))
const revealCount = computed(() => {
  const schedule = [1, 3, 6, 10, 16, 24, 34, 43]
  return schedule[Math.min(stepIndex.value, schedule.length - 1)]!
})
const visible = computed(() => path.value.slice(0, Math.max(1, revealCount.value)))
const current = computed(() => visible.value[visible.value.length - 1]!)
const frame = useSimLoop({ step, draw, interval: 900 })
const { playing, speed, done } = frame

const outsideFrame = computed(() =>
  visible.value.some(
    (point) => point.x < MIN_X || point.x > MAX_X || point.y < MIN_Y || point.y > MAX_Y,
  ),
)

/** 三个步长沿 y 方向的偏差因子 |1 − 4α|：<1 衰减、=1 等幅、>1 放大 */
const comparison = computed(() =>
  PRESETS.map((alpha) => {
    const sample = gradientDescentPath(START, alpha, CHECK_STEP)
    const last = sample[sample.length - 1]!
    const factor = Math.abs(1 - 4 * alpha)
    const verdict = Math.abs(factor - 1) < 1e-9 ? '等幅振荡' : factor < 1 ? '衰减' : '放大'
    return { alpha, factor, deviation: Math.abs(last.y - 1), verdict }
  }),
)

const metrics = computed<MetricItem[]>(() => {
  const point = current.value
  const [gx, gy] = nlpGradient(point.x, point.y)
  return [
    { label: '当前点', value: `(${point.x.toFixed(2)}, ${point.y.toFixed(2)})` },
    { label: '目标值 f', value: point.value.toFixed(3) },
    { label: 'y 偏差 |y−1|', value: Math.abs(point.y - 1).toFixed(3) },
    { label: '迭代轮数', value: String(revealCount.value - 1) },
    { label: '梯度模长', value: Math.hypot(gx, gy).toFixed(3) },
    {
      label: '走势',
      value: stepSize.value > 0.52 ? 'y 方向放大' : stepSize.value > 0.48 ? 'y 方向等幅' : '收敛',
    },
  ]
})

function step(): boolean {
  if (stepIndex.value >= 7) {
    narration.value = outsideFrame.value
      ? `迭代点已经越出画框（当前 y = ${current.value.y.toFixed(2)}）。α = ${stepSize.value.toFixed(2)} 时 |1−4α| = ${Math.abs(1 - 4 * stepSize.value).toFixed(2)} > 1，y 方向偏差每步放大，不会收敛。把步长调回 0.18 可以恢复。`
      : `迭代到 (${current.value.x.toFixed(2)}, ${current.value.y.toFixed(2)})，梯度已经很小，目标值 ${current.value.value.toFixed(3)}，接近理论最优 (2, 1)。`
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
    narration.value = outsideFrame.value
      ? `第 ${stepIndex.value} 步：步长 ${stepSize.value.toFixed(2)} 下 y 方向已经越出画框，偏差每步乘上 |1−4α| = ${Math.abs(1 - 4 * stepSize.value).toFixed(2)}。`
      : `第 ${stepIndex.value} 步：沿方向走固定步长 ${stepSize.value.toFixed(2)}。点列正在向椭圆中心 (2, 1) 靠近。`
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
  narration.value = intro
  frame.drawNow()
}

watch(stepSize, reset)

/** 出界后的一步恢复：回到教材里收敛的步长 */
function recover(): void {
  stepSize.value = 0.18
}

function setStep(value: number): void {
  stepSize.value = value
}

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
  const px = (x: number): number => left + ((x - MIN_X) / (MAX_X - MIN_X)) * width
  const py = (y: number): number => top + ((MAX_Y - y) / (MAX_Y - MIN_Y)) * height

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
    ctx.save()
    ctx.beginPath()
    ctx.rect(left, top, width, height)
    ctx.clip()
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
    ctx.restore()
  }

  // 轨迹裁剪在画框内：步长过大时折返会越界，不能画到坐标区外面
  ctx.save()
  ctx.beginPath()
  ctx.rect(left, top, width, height)
  ctx.clip()
  ctx.beginPath()
  visible.value.forEach((point, index) => {
    if (index === 0) ctx.moveTo(px(point.x), py(point.y))
    else ctx.lineTo(px(point.x), py(point.y))
  })
  ctx.strokeStyle = palette.brand
  ctx.lineWidth = 2
  ctx.stroke()

  visible.value.forEach((point, index) => {
    if (index === 0) return
    ctx.beginPath()
    ctx.arc(px(point.x), py(point.y), 2.6, 0, Math.PI * 2)
    ctx.fillStyle = palette.brand
    ctx.globalAlpha = 0.35 + (index / visible.value.length) * 0.65
    ctx.fill()
    ctx.globalAlpha = 1
  })
  ctx.restore()

  ctx.beginPath()
  ctx.arc(px(2), py(1), 5, 0, Math.PI * 2)
  ctx.strokeStyle = palette.win
  ctx.lineWidth = 2
  ctx.stroke()
  ctx.fillStyle = palette.win
  ctx.font = '10px system-ui, sans-serif'
  ctx.fillText('理论最优 (2, 1)', px(2) + 8, py(1) - 6)

  const point = current.value
  const inside =
    point.x >= MIN_X && point.x <= MAX_X && point.y >= MIN_Y && point.y <= MAX_Y
  if (inside) {
    ctx.beginPath()
    ctx.arc(px(point.x), py(point.y), 5, 0, Math.PI * 2)
    ctx.fillStyle = palette.ink
    ctx.fill()
    ctx.fillStyle = palette.ink
    ctx.fillText(`当前 (${point.x.toFixed(2)}, ${point.y.toFixed(2)})`, px(point.x) + 8, py(point.y) + 14)
  } else {
    // 当前点已经出界：在画框边缘放一个提示，而不是把点画到空白处
    ctx.fillStyle = palette.danger
    ctx.font = '10px system-ui, sans-serif'
    const edgeY = point.y > MAX_Y ? top + 6 : top + height - 6
    ctx.fillText(`当前 y = ${point.y.toFixed(2)} 已越出画框`, left + 8, edgeY + (point.y > MAX_Y ? 10 : 0))
  }

  if (outsideFrame.value) {
    ctx.fillStyle = palette.danger
    ctx.font = '10px system-ui, sans-serif'
    ctx.fillText(`α = ${stepSize.value.toFixed(2)}：|1−4α| = ${Math.abs(1 - 4 * stepSize.value).toFixed(2)}，轨迹越界`, left + 8, top - 10)
  }
}
</script>

<template>
  <VizFrame
    title="非线性规划 · 沿负梯度下山"
    subtitle="等值线越靠内目标值越小；折线是梯度下降的迭代轨迹。步长超过 0.5 后，y 方向偏差不再衰减"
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
        aria-label="非线性规划动画：椭圆等值线与梯度下降迭代轨迹；步长过大时轨迹越出画框并给出提示。"
      />

      <div class="mt-3 rounded border border-line bg-paper-2 px-3 py-2 text-[11px] leading-relaxed text-ink-muted">
        <p class="text-xs font-medium text-ink">三个步长的偏差走势（y 方向因子 |1 − 4α|）</p>
        <div class="num mt-1 grid gap-x-4 gap-y-0.5 sm:grid-cols-3">
          <p v-for="row in comparison" :key="row.alpha">
            α = {{ row.alpha.toFixed(2) }} → |1 − 4α| = {{ row.factor.toFixed(2) }}，
            第 {{ CHECK_STEP }} 步 |y−1| = {{ row.deviation.toFixed(3) }}
            <span :class="row.verdict === '放大' ? 'text-danger' : row.verdict === '等幅振荡' ? 'text-brand' : 'text-win'">
              （{{ row.verdict }}）
            </span>
          </p>
        </div>
        <p class="mt-1">
          同一起点 (−2.4, 2.6)、同一目标 f(x,y)=(x−2)²+2(y−1)²：α = 0.18 时 y 偏差每步缩到 0.28 倍；
          α = 0.50 时恰为 1 倍，只在 y = 1 两侧来回；α = 0.55 时每步放大 1.2 倍，很快越界。
        </p>
        <div v-if="outsideFrame" class="mt-2 flex flex-wrap items-center gap-2 text-danger">
          <span>当前轨迹已越出画框（x ∈ [−3.2, 3.4]、y ∈ [−1.4, 3.4]）。</span>
          <button
            type="button"
            class="inline-flex min-h-9 items-center rounded border border-danger/50 px-2 text-xs text-danger transition-colors duration-150 hover:bg-paper-3"
            @click="recover"
          >
            恢复到 α = 0.18
          </button>
        </div>
      </div>
    </template>

    <template #legend>
      <span class="flex items-center gap-1.5"><span class="inline-block h-2.5 w-2.5 rounded-full bg-brand" /> 迭代点</span>
      <span class="flex items-center gap-1.5"><span class="inline-block h-2.5 w-2.5 rounded-full border-2 border-win" /> 理论最优</span>
      <span>等值线是椭圆，越靠内目标值越小；出界时画框内会给出提示</span>
    </template>

    <template #params>
      <div class="text-xs">
        <span class="text-ink-muted">对照步长</span>
        <div class="mt-1 grid grid-cols-3 gap-1">
          <button
            v-for="preset in PRESETS"
            :key="preset"
            type="button"
            class="inline-flex min-h-9 items-center justify-center rounded border px-1 text-xs transition-colors duration-150"
            :class="
              Math.abs(stepSize - preset) < 1e-9
                ? 'border-brand bg-brand-soft font-medium text-brand'
                : 'border-line-strong text-ink hover:bg-paper-3'
            "
            @click="setStep(preset)"
          >
            {{ preset.toFixed(2) }}
          </button>
        </div>
      </div>
      <label class="block text-xs">
        <span class="flex justify-between text-ink-muted">
          <span>步长 α</span><span class="num">{{ stepSize.toFixed(2) }}</span>
        </span>
        <input v-model.number="stepSize" type="range" min="0.01" max="0.55" step="0.01" class="mt-1 w-full accent-brand" />
      </label>
      <p class="text-[11px] leading-relaxed text-ink-subtle">
        目标函数 f(x,y)=(x−2)²+2(y−1)²，起点 (−2.4, 2.6)。α 超过 0.5 后 y 方向偏差放大；越界后可点提示里的按钮恢复。
      </p>
    </template>
  </VizFrame>
</template>
