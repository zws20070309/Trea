<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import VizFrame from './VizFrame.vue'
import { readPalette } from './palette'
import { useCanvasStage } from './useCanvasStage'
import { useSimLoop } from './useSimLoop'
import { solveTwoVariableLp, type LinearConstraint } from '@/algorithms/lp'
import type { MetricItem } from './types'

const palette = readPalette()
const constraints: LinearConstraint[] = [
  { a: 1, b: 2, c: 8 },
  { a: 3, b: 1, c: 9 },
]
const c1 = ref(2)
const c2 = ref(3)
const stepIndex = ref(0)
const codeLine = ref(0)
const narration = ref(
  '两条约束围出一个凸多边形。目标函数是一族平行等值线；沿着梯度方向平移，最后离开可行域的位置就是最优顶点。',
)

const result = computed(() => solveTwoVariableLp({ c1: c1.value, c2: c2.value }, constraints))

const frame = useSimLoop({ step, draw, interval: 900 })
const { playing, speed, done } = frame

const metrics = computed<MetricItem[]>(() => [
  { label: '目标 c', value: `(${c1.value.toFixed(1)}, ${c2.value.toFixed(1)})` },
  { label: '可行顶点', value: String(result.value.vertices.length) },
  {
    label: '最优点',
    value:
      stepIndex.value >= 3 && result.value.best
        ? `(${result.value.best.x.toFixed(2)}, ${result.value.best.y.toFixed(2)})`
        : '—',
  },
  { label: '最大值', value: stepIndex.value >= 3 ? result.value.bestValue.toFixed(2) : '—' },
])

function step(): boolean {
  const noDirection = Math.abs(c1.value) + Math.abs(c2.value) < 1e-9
  if (stepIndex.value >= 3) {
    narration.value = noDirection
      ? '两个目标系数都是 0，目标函数是常数：可行域内任意一点都是最优解，目标值 0.00。拖动系数可以恢复方向。'
      : `最优解在顶点 (${result.value.best?.x.toFixed(2)}, ${result.value.best?.y.toFixed(2)})，目标值 ${result.value.bestValue.toFixed(2)}。拖动两个目标系数，观察最优点如何在顶点之间跳。`
    codeLine.value = 5
    return false
  }
  stepIndex.value++
  if (stepIndex.value === 1) {
    codeLine.value = 2
    narration.value = noDirection
      ? '两个目标系数都是 0，目标函数是常数 0：可行域内任意一点的目标值都相同。'
      : `第 1 步：目标函数的梯度方向是 (${c1.value}, ${c2.value})。等值线与梯度垂直，平移时目标值线性增加。`
  } else if (stepIndex.value === 2) {
    codeLine.value = 4
    narration.value = noDirection
      ? '常函数没有梯度方向，也就没有需要平移的等值线。'
      : '第 2 步：把等值线沿梯度方向推。只要还穿过可行域，就还能找到更大的目标值。'
  } else {
    codeLine.value = 5
    narration.value = noDirection
      ? '目标函数为常数，整个可行域都是最优解，目标值 0.00。'
      : `第 3 步：等值线最后一次接触可行域的位置是一个顶点：(${result.value.best?.x.toFixed(2)}, ${result.value.best?.y.toFixed(2)})，目标值 ${result.value.bestValue.toFixed(2)}。`
  }
  return stepIndex.value < 3
}

function reset(): void {
  frame.pause()
  stepIndex.value = 0
  codeLine.value = 0
  done.value = false
  narration.value =
    '两条约束围出一个凸多边形。目标函数是一族平行等值线；沿着梯度方向平移，最后离开可行域的位置就是最优顶点。'
  frame.drawNow()
}

watch([c1, c2], reset)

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

  const left = 56
  const top = 30
  const width = stage.width - 90
  const height = stage.height - 90
  const maxValue = 6
  const px = (x: number): number => left + (x / maxValue) * width
  const py = (y: number): number => top + height - (y / maxValue) * height

  ctx.strokeStyle = palette.line
  ctx.lineWidth = 1
  ctx.strokeRect(left, top, width, height)
  for (let tick = 0; tick <= 10; tick += 2) {
    ctx.globalAlpha = 0.5
    ctx.beginPath()
    ctx.moveTo(px(tick), top)
    ctx.lineTo(px(tick), top + height)
    ctx.stroke()
    ctx.beginPath()
    ctx.moveTo(left, py(tick))
    ctx.lineTo(left + width, py(tick))
    ctx.stroke()
    ctx.globalAlpha = 1
    ctx.fillStyle = palette.subtle
    ctx.font = '10px system-ui, sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText(String(tick), px(tick), top + height + 16)
    ctx.textAlign = 'right'
    ctx.fillText(String(tick), left - 8, py(tick) + 3)
  }
  ctx.textAlign = 'left'
  ctx.fillStyle = palette.subtle
  ctx.fillText('x', left + width + 6, top + height + 4)
  ctx.fillText('y', left - 8, top - 8)

  const vertices = [...result.value.vertices]
  const centroid = {
    x: vertices.reduce((sum, point) => sum + point.x, 0) / Math.max(1, vertices.length),
    y: vertices.reduce((sum, point) => sum + point.y, 0) / Math.max(1, vertices.length),
  }
  vertices.sort(
    (a, b) => Math.atan2(a.y - centroid.y, a.x - centroid.x) - Math.atan2(b.y - centroid.y, b.x - centroid.x),
  )

  ctx.beginPath()
  vertices.forEach((point, index) => {
    if (index === 0) ctx.moveTo(px(point.x), py(point.y))
    else ctx.lineTo(px(point.x), py(point.y))
  })
  ctx.closePath()
  ctx.globalAlpha = 0.07
  ctx.fillStyle = palette.category.optimization
  ctx.fill()
  ctx.globalAlpha = 1
  ctx.strokeStyle = palette.category.optimization
  ctx.lineWidth = 1.6
  ctx.stroke()

  for (const constraint of constraints) {
    const points: [number, number][] = []
    if (Math.abs(constraint.b) > 1e-9) {
      points.push([0, constraint.c / constraint.b])
      points.push([maxValue, (constraint.c - constraint.a * maxValue) / constraint.b])
    } else {
      points.push([constraint.c / constraint.a, 0])
      points.push([constraint.c / constraint.a, maxValue])
    }
    ctx.beginPath()
    ctx.moveTo(px(points[0]![0]), py(points[0]![1]))
    ctx.lineTo(px(points[1]![0]), py(points[1]![1]))
    ctx.strokeStyle = palette.lineStrong
    ctx.lineWidth = 1.2
    ctx.stroke()
  }

  ctx.fillStyle = palette.subtle
  ctx.font = '10px system-ui, sans-serif'
  ctx.fillText('x + 2y = 8', px(4.7), py(1.65) - 4)
  ctx.fillText('3x + y = 9', px(2.35), py(1.15) - 4)

  const hasGradient = Math.abs(c1.value) + Math.abs(c2.value) > 1e-9
  if (stepIndex.value >= 1 && hasGradient) {
    const length = 0.8
    const norm = Math.hypot(c1.value, c2.value) || 1
    const start = { x: 1.2, y: 1.2 }
    ctx.beginPath()
    ctx.moveTo(px(start.x), py(start.y))
    ctx.lineTo(px(start.x + (c1.value / norm) * length), py(start.y + (c2.value / norm) * length))
    ctx.strokeStyle = palette.brand
    ctx.lineWidth = 2
    ctx.stroke()
    const tipX = px(start.x + (c1.value / norm) * length)
    const tipY = py(start.y + (c2.value / norm) * length)
    ctx.beginPath()
    ctx.arc(tipX, tipY, 3, 0, Math.PI * 2)
    ctx.fillStyle = palette.brand
    ctx.fill()
  }

  if (stepIndex.value >= 2 && result.value.best && hasGradient) {
    const levels = [result.value.bestValue * 0.45, result.value.bestValue * 0.7, result.value.bestValue]
    levels.forEach((level, index) => {
      ctx.beginPath()
      if (Math.abs(c2.value) < 1e-9) {
        // 目标里没有 y 时等值线是竖线，不能用除一个极小量冒充
        const xLevel = level / c1.value
        ctx.moveTo(px(xLevel), py(0))
        ctx.lineTo(px(xLevel), py(maxValue))
      } else {
        const yAt0 = level / c2.value
        const yAt10 = (level - c1.value * maxValue) / c2.value
        ctx.moveTo(px(0), py(yAt0))
        ctx.lineTo(px(maxValue), py(yAt10))
      }
      ctx.strokeStyle = palette.category.optimization
      ctx.globalAlpha = index === levels.length - 1 ? 0.9 : 0.3
      ctx.lineWidth = index === levels.length - 1 ? 2 : 1
      ctx.stroke()
      ctx.globalAlpha = 1
    })
  }

  vertices.forEach((point) => {
    ctx.beginPath()
    ctx.arc(px(point.x), py(point.y), 3.4, 0, Math.PI * 2)
    ctx.fillStyle = palette.ink
    ctx.fill()
    ctx.strokeStyle = palette.paper
    ctx.lineWidth = 1.2
    ctx.stroke()
  })

  if (stepIndex.value >= 3 && result.value.best) {
    ctx.beginPath()
    ctx.arc(px(result.value.best.x), py(result.value.best.y), 7, 0, Math.PI * 2)
    ctx.strokeStyle = palette.win
    ctx.lineWidth = 2.4
    ctx.stroke()
    ctx.fillStyle = palette.win
    ctx.font = '11px system-ui, sans-serif'
    ctx.fillText(
      `最优 (${result.value.best.x.toFixed(2)}, ${result.value.best.y.toFixed(2)})`,
      px(result.value.best.x) + 10,
      py(result.value.best.y) - 8,
    )
  }
}
</script>

<template>
  <VizFrame
    title="线性规划 · 目标函数推向顶点"
    subtitle="浅色区域是可行域；平行线是目标等值线，梯度方向决定最优顶点"
    stage-label="线性规划图解法动画"
    :narration="narration"
    :pseudocode="[
      '写出目标 $c$ 与约束 $A, b$（含 $x \\ge 0$）',
      '求每条约束的边界直线',
      '取所有半平面的交集 $F$',
      '枚举 $F$ 的顶点 $v_1 \\dots v_k$',
      '$\\mathrm{argmax} = \\operatorname{argmax}_{v \\in F}\\, c^{\\top}v$',
      '返回 $argmax$ 与目标值',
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
        aria-label="线性规划图解法动画：两条约束线围成可行域，目标等值线沿梯度平移，最优解落在可行域顶点。"
      />
    </template>

    <template #legend>
      <span class="flex items-center gap-1.5"><span class="inline-block h-2.5 w-2.5 rounded-full border-2 border-win" /> 最优顶点</span>
      <span class="flex items-center gap-1.5"><span class="inline-block h-0.5 w-4 bg-brand" /> 梯度方向</span>
      <span>等值线越靠外目标值越大</span>
    </template>

    <template #params>
      <label class="block text-xs">
        <span class="flex justify-between text-ink-muted">
          <span>目标系数 c₁</span><span class="num">{{ c1.toFixed(1) }}</span>
        </span>
        <input v-model.number="c1" type="range" min="0" max="5" step="0.5" class="mt-1 w-full accent-brand" />
      </label>
      <label class="block text-xs">
        <span class="flex justify-between text-ink-muted">
          <span>目标系数 c₂</span><span class="num">{{ c2.toFixed(1) }}</span>
        </span>
        <input v-model.number="c2" type="range" min="0" max="5" step="0.5" class="mt-1 w-full accent-brand" />
      </label>
      <p class="text-[11px] leading-relaxed text-ink-subtle">
        约束固定为 x + 2y ≤ 8、3x + y ≤ 9、x,y ≥ 0。改变目标系数，最优顶点会跳到不同的角点。
      </p>
    </template>
  </VizFrame>
</template>
