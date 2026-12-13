<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import VizFrame from './VizFrame.vue'
import { readPalette } from './palette'
import { useCanvasStage } from './useCanvasStage'
import { useSimLoop } from './useSimLoop'
import { solveTwoVariableLp, type LinearConstraint } from '@/algorithms/lp'
import type { MetricItem } from './types'

const palette = readPalette()
const MAX_VALUE = 6
const c1 = ref(2)
const c2 = ref(3)
/** 第二条约束的右端项：拖动它，可行域的一条边会跟着平移 */
const edgeLimit = ref(9)
const stepIndex = ref(0)
const codeLine = ref(0)
const intro =
  '两条约束围出一个凸多边形。目标函数是一族平行等值线；沿着梯度方向平移，最后离开可行域的位置就是最优顶点。'
const narration = ref(intro)

const frame = useSimLoop({ step, draw, interval: 900 })
const { playing, speed, done } = frame

interface Edge {
  a: number
  b: number
  c: number
  label: string
}

function limitText(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(1)
}

const activeConstraints = computed<LinearConstraint[]>(() => [
  { a: 1, b: 2, c: 8 },
  { a: 3, b: 1, c: edgeLimit.value },
])

const allEdges = computed<Edge[]>(() => [
  { a: 1, b: 2, c: 8, label: 'x + 2y = 8' },
  { a: 3, b: 1, c: edgeLimit.value, label: `3x + y = ${limitText(edgeLimit.value)}` },
  { a: 1, b: 0, c: 0, label: 'x = 0' },
  { a: 0, b: 1, c: 0, label: 'y = 0' },
])

const result = computed(() =>
  solveTwoVariableLp({ c1: c1.value, c2: c2.value }, activeConstraints.value),
)

/** 目标系数都是 0 时没有梯度方向，可行域内每一点都最优 */
const noDirection = computed(() => Math.abs(c1.value) + Math.abs(c2.value) < 1e-9)

/** 目标等值线的方向角：0° 时等值线竖直，90° 时水平 */
const angleDegrees = computed(() => {
  if (noDirection.value) return 0
  return (Math.atan2(c2.value, c1.value) * 180) / Math.PI
})

/** 保持目标向量长度不变，只旋转方向；等价于同时改 c₁、c₂ */
function rotateObjective(degrees: number): void {
  const radians = (degrees * Math.PI) / 180
  // 目标系数滑块上限是 5，旋转时把向量长度限制在滑块可表示的范围内
  const norm = Math.min(5, Math.hypot(c1.value, c2.value)) || 3.6
  c1.value = Math.round(Math.cos(radians) * norm * 10) / 10
  c2.value = Math.round(Math.sin(radians) * norm * 10) / 10
}

function valueAt(point: { x: number; y: number }): number {
  return c1.value * point.x + c2.value * point.y
}

/** 达到最优值的顶点；出现两个以上，说明最优解是整段边，而不是一个顶点 */
const optimalVertices = computed(() => {
  if (!result.value.best || noDirection.value) return []
  return result.value.vertices.filter(
    (point) => Math.abs(valueAt(point) - result.value.bestValue) < 1e-7,
  )
})
const multiOptimal = computed(() => optimalVertices.value.length >= 2)

/** 在最优点取等号的约束：这些边把等值线「卡住」，也就是起作用的约束 */
const bindingEdges = computed<Edge[]>(() => {
  const best = result.value.best
  if (!best) return []
  return allEdges.value.filter(
    (edge) => Math.abs(edge.a * best.x + edge.b * best.y - edge.c) < 1e-7,
  )
})

const metrics = computed<MetricItem[]>(() => [
  { label: '目标 c', value: `(${c1.value.toFixed(1)}, ${c2.value.toFixed(1)})` },
  {
    label: '目标方向角',
    value: noDirection.value ? '无方向' : `${angleDegrees.value.toFixed(0)}°`,
  },
  { label: '可行顶点', value: String(result.value.vertices.length) },
  {
    label: '最优点',
    value:
      stepIndex.value >= 3 && result.value.best
        ? `(${result.value.best.x.toFixed(2)}, ${result.value.best.y.toFixed(2)})`
        : '—',
  },
  {
    label: '最优解个数',
    value: stepIndex.value >= 3
      ? noDirection.value
        ? '整个可行域'
        : multiOptimal.value
          ? '一整段边'
          : '唯一顶点'
      : '—',
  },
  {
    label: '起作用的边',
    value: stepIndex.value >= 3
      ? noDirection.value
        ? '无（目标为常数）'
        : bindingEdges.value.length
          ? bindingEdges.value.map((edge) => edge.label).join('、')
          : '—'
      : '—',
  },
  { label: '最大值', value: stepIndex.value >= 3 ? result.value.bestValue.toFixed(2) : '—' },
])

function step(): boolean {
  if (stepIndex.value >= 3) {
    if (noDirection.value) {
      narration.value =
        '两个目标系数都是 0，目标函数是常数：可行域内任意一点都是最优解，目标值 0.00。拖动系数可以恢复方向。'
      codeLine.value = 6
    } else if (multiOptimal.value) {
      const [first, second] = optimalVertices.value
      narration.value = `等值线与可行域的边重合：(${first!.x.toFixed(2)}, ${first!.y.toFixed(2)}) 到 (${second!.x.toFixed(2)}, ${second!.y.toFixed(2)}) 这一整段的目标值都是 ${result.value.bestValue.toFixed(2)}，不存在唯一顶点。`
      codeLine.value = 6
    } else {
      narration.value = `最优解在顶点 (${result.value.best?.x.toFixed(2)}, ${result.value.best?.y.toFixed(2)})，目标值 ${result.value.bestValue.toFixed(2)}。起作用的是 ${bindingEdges.value.map((edge) => edge.label).join(' 与 ')}。拖动目标系数，观察最优点如何在顶点之间跳。`
      codeLine.value = 5
    }
    return false
  }
  stepIndex.value++
  if (stepIndex.value === 1) {
    codeLine.value = 2
    narration.value = noDirection.value
      ? '两个目标系数都是 0，目标函数是常数 0：可行域内任意一点的目标值都相同。'
      : `第 1 步：目标函数的梯度方向是 (${c1.value}, ${c2.value})。等值线与梯度垂直，平移时目标值线性增加。`
  } else if (stepIndex.value === 2) {
    codeLine.value = 4
    narration.value = noDirection.value
      ? '常函数没有梯度方向，也就没有需要平移的等值线。'
      : '第 2 步：把等值线沿梯度方向推。只要还穿过可行域，就还能找到更大的目标值。'
  } else {
    codeLine.value = 5
    narration.value = noDirection.value
      ? '目标函数为常数，整个可行域都是最优解，目标值 0.00。'
      : multiOptimal.value
        ? `第 3 步：等值线最后与一条边整段重合，这条边上的每一点都给出目标值 ${result.value.bestValue.toFixed(2)}：整段多解。`
        : `第 3 步：等值线最后一次接触可行域的位置是一个顶点：(${result.value.best?.x.toFixed(2)}, ${result.value.best?.y.toFixed(2)})，目标值 ${result.value.bestValue.toFixed(2)}。`
  }
  return stepIndex.value < 3
}

function reset(): void {
  frame.pause()
  stepIndex.value = 0
  codeLine.value = 0
  done.value = false
  narration.value = intro
  frame.drawNow()
}

watch([c1, c2, edgeLimit], reset)

/** 一键落到「目标梯度与约束边平行」的例子：c = (1, 2) 与 x + 2y = 8 平行 */
function setParallel(): void {
  c1.value = 1
  c2.value = 2
}

function toggle(): void {
  if (done.value) reset()
  frame.toggle()
}

function setSpeed(value: number): void {
  speed.value = value
}

const { bindCanvas, context, size } = useCanvasStage(draw)

function segmentOf(edge: Edge): [[number, number], [number, number]] {
  if (Math.abs(edge.b) > 1e-9) {
    return [
      [0, edge.c / edge.b],
      [MAX_VALUE, (edge.c - edge.a * MAX_VALUE) / edge.b],
    ]
  }
  return [
    [edge.c / edge.a, 0],
    [edge.c / edge.a, MAX_VALUE],
  ]
}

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
  const px = (x: number): number => left + (x / MAX_VALUE) * width
  const py = (y: number): number => top + height - (y / MAX_VALUE) * height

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

  for (const edge of allEdges.value) {
    const [from, to] = segmentOf(edge)
    ctx.beginPath()
    ctx.moveTo(px(from[0]), py(from[1]))
    ctx.lineTo(px(to[0]), py(to[1]))
    ctx.strokeStyle = palette.lineStrong
    ctx.lineWidth = 1.2
    ctx.stroke()
  }

  // 起作用的边加粗：最优解正是被这些边卡住的
  const binding = stepIndex.value >= 3 ? bindingEdges.value : []
  for (const edge of binding) {
    const [from, to] = segmentOf(edge)
    ctx.beginPath()
    ctx.moveTo(px(from[0]), py(from[1]))
    ctx.lineTo(px(to[0]), py(to[1]))
    ctx.strokeStyle = palette.win
    ctx.lineWidth = 3
    ctx.globalAlpha = 0.85
    ctx.stroke()
    ctx.globalAlpha = 1
  }

  ctx.fillStyle = palette.subtle
  ctx.font = '10px system-ui, sans-serif'
  const bindingLabels = new Set(binding.map((edge) => edge.label))
  ctx.fillText(
    `x + 2y = 8${bindingLabels.has('x + 2y = 8') ? '（起作用）' : ''}`,
    px(4.25),
    py(1.65) - 4,
  )
  ctx.fillText(
    `3x + y = ${limitText(edgeLimit.value)}${bindingLabels.has(`3x + y = ${limitText(edgeLimit.value)}`) ? '（起作用）' : ''}`,
    px(1.9),
    py(1.15) - 4,
  )

  const hasGradient = !noDirection.value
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
        ctx.lineTo(px(xLevel), py(MAX_VALUE))
      } else {
        const yAt0 = level / c2.value
        const yAt10 = (level - c1.value * MAX_VALUE) / c2.value
        ctx.moveTo(px(0), py(yAt0))
        ctx.lineTo(px(MAX_VALUE), py(yAt10))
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

  // 最优等值线与某条边重合时，标出整段，并证明两端同值
  if (stepIndex.value >= 3 && multiOptimal.value) {
    const [first, second] = optimalVertices.value
    ctx.beginPath()
    ctx.moveTo(px(first!.x), py(first!.y))
    ctx.lineTo(px(second!.x), py(second!.y))
    ctx.strokeStyle = palette.win
    ctx.lineWidth = 6
    ctx.globalAlpha = 0.45
    ctx.stroke()
    ctx.globalAlpha = 1
    const midX = px((first!.x + second!.x) / 2)
    const midY = py((first!.y + second!.y) / 2)
    ctx.fillStyle = palette.win
    ctx.font = '11px system-ui, sans-serif'
    ctx.fillText('整段多解', midX + 8, midY - 10)
    ctx.font = '10px system-ui, sans-serif'
    ctx.fillText(
      `两端都 = ${result.value.bestValue.toFixed(2)}`,
      midX + 8,
      midY + 4,
    )
  }

  if (stepIndex.value >= 3 && result.value.best && !multiOptimal.value) {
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

  if (stepIndex.value >= 3) {
    ctx.font = '10px system-ui, sans-serif'
    ctx.fillStyle = multiOptimal.value ? palette.win : palette.muted
    ctx.fillText(
      noDirection.value
        ? 'c = (0, 0)：目标值处处相同'
        : multiOptimal.value
          ? '等值线与一条边平行 → 整段多解'
          : `起作用的边：${binding.map((edge) => edge.label).join(' 与 ')}`,
      12,
      16,
    )
  }
}
</script>

<template>
  <VizFrame
    title="线性规划 · 目标函数推向顶点"
    subtitle="浅色区域是可行域；平行线是目标等值线。拖动「约束右端项」推动边界，或用「旋转目标」改变等值线方向，起作用的边会加粗"
    stage-label="线性规划图解法动画"
    :narration="narration"
    :pseudocode="[
      '写出目标 $c$ 与约束 $A, b$（含 $x \\ge 0$）',
      '求每条约束的边界直线',
      '取所有半平面的交集 $F$',
      '枚举 $F$ 的顶点 $v_1 \\dots v_k$',
      '$\\mathrm{argmax} = \\operatorname{argmax}_{v \\in F}\\, c^{\\top}v$',
      '返回 $argmax$ 与目标值',
      '若最优等值线与一条边平行，整段边都是最优解',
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
        aria-label="线性规划图解法动画：两条约束线围成可行域，目标等值线沿梯度平移，最优解落在可行域顶点；目标与某条边平行时整段边都是最优解。"
      />
    </template>

    <template #legend>
      <span class="flex items-center gap-1.5"><span class="inline-block h-2.5 w-2.5 rounded-full border-2 border-win" /> 最优顶点</span>
      <span class="flex items-center gap-1.5"><span class="inline-block h-0.5 w-4 bg-win" /> 起作用的边</span>
      <span class="flex items-center gap-1.5"><span class="inline-block h-0.5 w-4 bg-brand" /> 梯度方向</span>
      <span>等值线越靠外目标值越大；与边平行时整段都是最优</span>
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
      <label class="block text-xs">
        <span class="flex justify-between text-ink-muted">
          <span>旋转目标（方向角 θ）</span><span class="num">{{ angleDegrees.toFixed(0) }}°</span>
        </span>
        <input
          type="range"
          min="0"
          max="90"
          step="1"
          class="mt-1 w-full accent-brand"
          :value="angleDegrees"
          @input="rotateObjective(Number(($event.target as HTMLInputElement).value))"
        />
        <span class="mt-1 block text-[11px] leading-relaxed text-ink-subtle">
          θ = 0° 时等值线竖直，最优在 x 最大处；θ = 90° 时水平，最优在 y 最大处。
          θ ≈ 63°（c 与 x + 2y = 8 平行）时会出现整段多解。把 c₁、c₂ 都拖到 0 则没有方向，整个可行域同值。
        </span>
      </label>
      <label class="block text-xs">
        <span class="flex justify-between text-ink-muted">
          <span>约束右端项（3x + y ≤ b）</span><span class="num">{{ edgeLimit.toFixed(1) }}</span>
        </span>
        <input v-model.number="edgeLimit" type="range" min="5" max="12" step="0.5" class="mt-1 w-full accent-brand" />
      </label>
      <button
        type="button"
        class="inline-flex min-h-9 w-full items-center justify-center rounded border border-line-strong px-3 text-xs text-ink transition-colors duration-150 hover:bg-paper-3"
        @click="setParallel"
      >
        设为平行例子 c = (1, 2)
      </button>
      <p class="text-[11px] leading-relaxed text-ink-subtle">
        约束固定为 x + 2y ≤ 8、3x + y ≤ b、x,y ≥ 0。c = (1, 2) 时等值线与 x + 2y = 8 平行，最优解是一整段边。
      </p>
    </template>
  </VizFrame>
</template>
