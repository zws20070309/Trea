<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import VizFrame from './VizFrame.vue'
import { hexToRgb, readPalette } from './palette'
import { useCanvasStage } from './useCanvasStage'
import { useSimLoop } from './useSimLoop'
import { SimulatedAnnealing, landscapes, type LandscapeId } from '@/algorithms/sa'
import type { Point } from '@/algorithms/tsp'
import type { MetricItem } from './types'

const MAX_STEPS = 320
const palette = readPalette()

const landscapeId = ref<LandscapeId>('rastrigin')
const params = reactive({ temperature: 8, cooling: 0.99, stepSize: 0.4 })

const landscape = computed(() => landscapes.find((item) => item.id === landscapeId.value)!)
let solver = createSolver()

function createSolver(): SimulatedAnnealing {
  const domain = landscape.value.domain
  return new SimulatedAnnealing(landscape.value.evaluate, {
    temperature: params.temperature,
    cooling: params.cooling,
    stepSize: params.stepSize,
    seed: 20261201,
    domain,
    start: { x: domain * 0.82, y: -domain * 0.78 },
  })
}

const bestHistory = ref<number[]>([solver.bestEnergy])
const trail = ref<Point[]>([{ ...solver.current }])
const current = ref<Point>({ ...solver.current })
const previous = ref<Point>({ ...solver.current })
const best = ref<Point>({ ...solver.best })
const temperature = ref(solver.temperature)
const currentEnergy = ref(solver.currentEnergy)
const bestEnergy = ref(solver.bestEnergy)
const steps = ref(0)
const accepted = ref(0)
const lastAccepted = ref(true)
const narration = ref(
  '从右上角出发，高温时算法愿意接受更差的解；随着温度下降，它越来越挑剔，轨迹逐渐收拢到某个谷底。',
)
const codeLine = ref(0)

const frame = useSimLoop({ step, draw, interval: 130 })
const { playing, speed, done } = frame

const metrics = computed<MetricItem[]>(() => [
  { label: '温度 T', value: temperature.value.toFixed(3) },
  { label: '当前能量', value: currentEnergy.value.toFixed(2) },
  { label: '历史最优', value: bestEnergy.value.toFixed(2) },
  { label: '接受率', value: `${steps.value ? Math.round((accepted.value / steps.value) * 100) : 0}%` },
])

function step(): boolean {
  if (steps.value >= MAX_STEPS || solver.temperature < 0.01) {
    narration.value = `温度降到 ${solver.temperature.toFixed(3)}，搜索基本停止。历史最优能量 ${solver.bestEnergy.toFixed(2)}，位于 (${solver.best.x.toFixed(2)}, ${solver.best.y.toFixed(2)})。`
    codeLine.value = 9
    return false
  }
  previous.value = { ...solver.current }
  const result = solver.step()
  steps.value = result.iteration
  current.value = result.current
  best.value = result.best
  temperature.value = result.temperature
  currentEnergy.value = result.currentEnergy
  bestEnergy.value = result.bestEnergy
  if (result.accepted) accepted.value++
  lastAccepted.value = result.accepted
  bestHistory.value = [...bestHistory.value.slice(-299), result.bestEnergy]
  trail.value = [...trail.value.slice(-69), { ...result.current }]

  codeLine.value = result.accepted ? 6 : 5
  const direction = result.delta <= 0 ? '更好' : '更差'
  narration.value = `第 ${result.iteration} 步：候选解能量 ${solver.evaluate(result.candidate.x, result.candidate.y).toFixed(2)}（${direction}，Δ=${result.delta.toFixed(2)}）。${result.accepted ? '接受' : '拒绝'}，概率 ${(result.probability * 100).toFixed(0)}%；T 降到 ${result.temperature.toFixed(3)}。`
  return result.iteration < MAX_STEPS && result.temperature >= 0.01
}

function reset(): void {
  frame.pause()
  solver = createSolver()
  bestHistory.value = [solver.bestEnergy]
  trail.value = [{ ...solver.current }]
  current.value = { ...solver.current }
  previous.value = { ...solver.current }
  best.value = { ...solver.best }
  temperature.value = solver.temperature
  currentEnergy.value = solver.currentEnergy
  bestEnergy.value = solver.bestEnergy
  steps.value = 0
  accepted.value = 0
  lastAccepted.value = true
  codeLine.value = 0
  done.value = false
  narration.value =
    '从右上角出发，高温时算法愿意接受更差的解；随着温度下降，它越来越挑剔，轨迹逐渐收拢到某个谷底。'
  frame.drawNow()
}

watch(
  [landscapeId, params],
  () => {
    reset()
  },
  { deep: true },
)

function toggle(): void {
  if (done.value) reset()
  frame.toggle()
}

function setSpeed(value: number): void {
  speed.value = value
}

interface HeatCache {
  width: number
  height: number
  image: HTMLCanvasElement
  contours: HTMLCanvasElement
  landscape: LandscapeId
}
let heat: HeatCache | null = null

/**
 * 用 marching squares 在采样网格上取能量等值线。
 * 低分辨率位图经过双线性放大后几乎没有结构，叠一层等值线才能读出山谷与山脊。
 */
function buildContours(
  width: number,
  height: number,
  columns: number,
  rows: number,
  values: Float32Array,
  min: number,
  max: number,
): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  const dpr = Math.min(2, window.devicePixelRatio || 1)
  canvas.width = Math.max(1, Math.round(width * dpr))
  canvas.height = Math.max(1, Math.round(height * dpr))
  const contours = canvas.getContext('2d')
  if (!contours) return canvas
  contours.scale(dpr, dpr)
  const span = Math.max(1e-9, max - min)
  const cellWidth = width / columns
  const cellHeight = height / rows
  const levelCount = 9
  const dark = document.documentElement.classList.contains('dark')
  contours.strokeStyle = palette.category.optimization
  contours.lineWidth = 1
  contours.globalAlpha = dark ? 0.34 : 0.28
  contours.beginPath()
  for (let levelIndex = 1; levelIndex <= levelCount; levelIndex++) {
    const level = min + (levelIndex / (levelCount + 1)) * span
    for (let row = 0; row < rows - 1; row++) {
      for (let column = 0; column < columns - 1; column++) {
        const v00 = values[row * columns + column]!
        const v10 = values[row * columns + column + 1]!
        const v11 = values[(row + 1) * columns + column + 1]!
        const v01 = values[(row + 1) * columns + column]!
        const points: { x: number; y: number }[] = []
        if ((v00 - level) * (v10 - level) < 0) {
          const t = (level - v00) / (v10 - v00)
          points.push({ x: (column + 0.5 + t) * cellWidth, y: (row + 0.5) * cellHeight })
        }
        if ((v10 - level) * (v11 - level) < 0) {
          const t = (level - v10) / (v11 - v10)
          points.push({ x: (column + 1.5) * cellWidth, y: (row + 0.5 + t) * cellHeight })
        }
        if ((v01 - level) * (v11 - level) < 0) {
          const t = (level - v01) / (v11 - v01)
          points.push({ x: (column + 0.5 + t) * cellWidth, y: (row + 1.5) * cellHeight })
        }
        if ((v00 - level) * (v01 - level) < 0) {
          const t = (level - v00) / (v01 - v00)
          points.push({ x: (column + 0.5) * cellWidth, y: (row + 0.5 + t) * cellHeight })
        }
        if (points.length === 2) {
          contours.moveTo(points[0]!.x, points[0]!.y)
          contours.lineTo(points[1]!.x, points[1]!.y)
        } else if (points.length === 4) {
          contours.moveTo(points[0]!.x, points[0]!.y)
          contours.lineTo(points[1]!.x, points[1]!.y)
          contours.moveTo(points[2]!.x, points[2]!.y)
          contours.lineTo(points[3]!.x, points[3]!.y)
        }
      }
    }
  }
  contours.stroke()
  return canvas
}

function buildHeat(width: number, height: number): HeatCache {
  const columns = Math.max(32, Math.min(96, Math.round(width / 6)))
  const rows = Math.max(24, Math.min(64, Math.round(height / 6)))
  const domain = landscape.value.domain
  const values = new Float32Array(columns * rows)
  let min = Infinity
  let max = -Infinity
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const x = -domain + ((column + 0.5) / columns) * 2 * domain
      const y = -domain + ((row + 0.5) / rows) * 2 * domain
      const value = landscape.value.evaluate(x, y)
      values[row * columns + column] = value
      min = Math.min(min, value)
      max = Math.max(max, value)
    }
  }

  const buffer = document.createElement('canvas')
  buffer.width = columns
  buffer.height = rows
  const bufferContext = buffer.getContext('2d')
  const contours = buildContours(width, height, columns, rows, values, min, max)
  if (!bufferContext) return { width, height, image: buffer, contours, landscape: landscapeId.value }
  const image = bufferContext.createImageData(columns, rows)
  const paper = hexToRgb(palette.paper)
  const accent = hexToRgb(palette.category.optimization)
  const span = Math.max(1e-9, max - min)
  const dark = document.documentElement.classList.contains('dark')
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const normalized = (values[row * columns + column]! - min) / span
      // 位图会被平滑放大，浅色底上需要更高的混色比例才能看清地形。
      const alpha = dark ? 0.05 + (1 - normalized) * 0.3 : 0.06 + (1 - normalized) * 0.4
      const offset = (row * columns + column) * 4
      image.data[offset] = Math.round(paper[0] * (1 - alpha) + accent[0] * alpha)
      image.data[offset + 1] = Math.round(paper[1] * (1 - alpha) + accent[1] * alpha)
      image.data[offset + 2] = Math.round(paper[2] * (1 - alpha) + accent[2] * alpha)
      image.data[offset + 3] = 255
    }
  }
  bufferContext.putImageData(image, 0, 0)
  return { width, height, image: buffer, contours, landscape: landscapeId.value }
}

const { bindCanvas, context, size } = useCanvasStage(draw)

function onTheme(): void {
  // 热力图缓存了主题色，切主题后必须重建，否则亮色模式会沿用暗色底。
  heat = null
  frame.drawNow()
}

onMounted(() => window.addEventListener('whitebox:theme', onTheme))
onBeforeUnmount(() => window.removeEventListener('whitebox:theme', onTheme))

function toPixel(point: Point, area: { x: (v: number) => number; y: (v: number) => number; width: number; height: number }, domain: number): { x: number; y: number } {
  return {
    x: area.x((point.x + domain) / (2 * domain)),
    y: area.y((point.y + domain) / (2 * domain)),
  }
}

function draw(alpha: number): void {
  const ctx = context()
  const stage = size()
  if (!ctx || stage.width === 0) return

  ctx.clearRect(0, 0, stage.width, stage.height)
  ctx.fillStyle = palette.paper
  ctx.fillRect(0, 0, stage.width, stage.height)

  const pad = { top: 36, right: 20, bottom: 54, left: 20 }
  const width = stage.width - pad.left - pad.right
  const height = stage.height - pad.top - pad.bottom
  const domain = landscape.value.domain

  if (
    !heat ||
    heat.width !== width ||
    heat.height !== height ||
    heat.landscape !== landscapeId.value
  ) {
    heat = buildHeat(width, height)
  }

  ctx.imageSmoothingEnabled = true
  ctx.drawImage(heat.image, pad.left, pad.top, width, height)
  ctx.drawImage(heat.contours, pad.left, pad.top, width, height)

  const area = {
    x: (value: number) => pad.left + value * width,
    y: (value: number) => pad.top + (1 - value) * height,
    width,
    height,
  }

  if (trail.value.length > 1) {
    for (let index = 1; index < trail.value.length; index++) {
      const a = toPixel(trail.value[index - 1]!, area, domain)
      const b = toPixel(trail.value[index]!, area, domain)
      const alphaValue = 0.3 + (index / trail.value.length) * 0.45
      // 先用主题纸色描一条更宽的底，让轨迹在浅色/深色热力图上都能读出来。
      ctx.globalAlpha = alphaValue * 0.7
      ctx.strokeStyle = palette.paper
      ctx.lineWidth = 3.6
      ctx.beginPath()
      ctx.moveTo(a.x, a.y)
      ctx.lineTo(b.x, b.y)
      ctx.stroke()
      ctx.globalAlpha = alphaValue
      ctx.strokeStyle = palette.ink
      ctx.lineWidth = 1.9
      ctx.beginPath()
      ctx.moveTo(a.x, a.y)
      ctx.lineTo(b.x, b.y)
      ctx.stroke()
    }
    ctx.globalAlpha = 1
  }

  const display = {
    x: previous.value.x + (current.value.x - previous.value.x) * Math.min(1, alpha),
    y: previous.value.y + (current.value.y - previous.value.y) * Math.min(1, alpha),
  }
  const displayPoint = toPixel(display, area, domain)
  const bestPoint = toPixel(best.value, area, domain)

  ctx.beginPath()
  ctx.arc(displayPoint.x, displayPoint.y, 6, 0, Math.PI * 2)
  ctx.globalAlpha = 0.85
  ctx.strokeStyle = palette.paper
  ctx.lineWidth = 3.6
  ctx.stroke()
  ctx.globalAlpha = 1
  ctx.beginPath()
  ctx.arc(displayPoint.x, displayPoint.y, 6, 0, Math.PI * 2)
  ctx.strokeStyle = lastAccepted.value ? palette.category.optimization : palette.muted
  ctx.lineWidth = 2.4
  ctx.stroke()
  ctx.beginPath()
  ctx.arc(displayPoint.x, displayPoint.y, 2.4, 0, Math.PI * 2)
  ctx.fillStyle = palette.ink
  ctx.fill()

  ctx.save()
  ctx.translate(bestPoint.x, bestPoint.y)
  ctx.rotate(Math.PI / 4)
  ctx.fillStyle = palette.win
  ctx.fillRect(-4, -4, 8, 8)
  ctx.strokeStyle = palette.paper
  ctx.lineWidth = 1.4
  ctx.strokeRect(-4, -4, 8, 8)
  ctx.restore()

  const ratio = Math.max(0, Math.min(1, temperature.value / params.temperature))
  const barWidth = 88
  const barX = stage.width - pad.right - barWidth
  ctx.fillStyle = palette.paper3
  ctx.fillRect(barX, 8, barWidth, 4)
  ctx.fillStyle = palette.category.optimization
  ctx.fillRect(barX, 8, barWidth * ratio, 4)
  ctx.fillStyle = palette.subtle
  ctx.font = '10px system-ui, sans-serif'
  ctx.textAlign = 'right'
  ctx.fillText(`T = ${temperature.value.toFixed(3)}`, stage.width - pad.right, 24)
  ctx.textAlign = 'left'

  const sparkX = pad.left
  const sparkY = stage.height - 40
  const sparkWidth = width
  const sparkHeight = 26
  ctx.strokeStyle = palette.line
  ctx.lineWidth = 1
  ctx.strokeRect(sparkX, sparkY, sparkWidth, sparkHeight)

  const history = bestHistory.value
  if (history.length > 1) {
    let low = Math.min(...history)
    let high = Math.max(...history)
    if (high - low < 1e-9) {
      high += 1
      low -= 1
    }
    ctx.beginPath()
    history.forEach((value, index) => {
      const x = sparkX + (index / (history.length - 1)) * sparkWidth
      const y = sparkY + sparkHeight - ((value - low) / (high - low)) * sparkHeight
      if (index === 0) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
    })
    ctx.strokeStyle = palette.category.optimization
    ctx.lineWidth = 1.5
    ctx.stroke()
  }
  ctx.fillStyle = palette.subtle
  ctx.font = '10px system-ui, sans-serif'
  ctx.fillText('历史最优能量', sparkX + 4, sparkY - 4)
}
</script>

<template>
  <VizFrame
    title="模拟退火 · 在坏路与好路之间做选择"
    subtitle="颜色越深能量越低，细线是能量等值线；空心圈是当前解，绿色菱形是历史最优"
    stage-label="模拟退火二维地形动画"
    :narration="narration"
    :pseudocode="[
      '$x \\leftarrow$ 初始解；$best \\leftarrow x$',
      '$T \\leftarrow T_0$',
      'while $T > T_{\\min}$:',
      '  $x^{\\prime} \\leftarrow \\operatorname{neighbor}(x)$',
      '  $\\Delta E \\leftarrow f(x^{\\prime}) - f(x)$',
      '  if $\\Delta E \\le 0$ 或 $rand() < \\exp(-\\Delta E / T)$:',
      '    $x \\leftarrow x^{\\prime}$',
      '  if $f(x) < f(best)$: $best \\leftarrow x$',
      '  $T \\leftarrow \\operatorname{cool}(T)$',
      '返回 $best$',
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
        aria-label="模拟退火在多峰函数上的搜索动画：底色与等值线表示能量高低，折线是搜索轨迹，空心圈是当前解，绿色菱形是历史最优。"
      />
    </template>

    <template #legend>
      <span class="flex items-center gap-1.5">
        <span class="inline-block h-2.5 w-2.5 rounded-full border-2" :style="{ borderColor: 'var(--color-cat-opt)' }" /> 当前解（接受）
      </span>
      <span class="flex items-center gap-1.5">
        <span class="inline-block h-2.5 w-2.5 rounded-full border-2" :style="{ borderColor: 'var(--color-ink-muted)' }" /> 当前解（拒绝）
      </span>
      <span class="flex items-center gap-1.5">
        <span class="inline-block h-2 w-2 rotate-45 bg-win" /> 历史最优
      </span>
      <span class="flex items-center gap-1.5">
        <span class="inline-block h-0.5 w-4 bg-ink" /> 搜索轨迹
      </span>
    </template>

    <template #params>
      <label class="block text-xs">
        <span class="text-ink-muted">地形</span>
        <select
          v-model="landscapeId"
          class="mt-1 min-h-11 w-full rounded border border-line-strong bg-paper px-2 text-xs"
        >
          <option v-for="item in landscapes" :key="item.id" :value="item.id">{{ item.label }}</option>
        </select>
        <span class="mt-1 block text-[11px] leading-relaxed text-ink-subtle">{{ landscape.description }}</span>
      </label>
      <label class="block text-xs">
        <span class="flex justify-between text-ink-muted">
          <span>初始温度 T₀</span><span class="num">{{ params.temperature }}</span>
        </span>
        <input v-model.number="params.temperature" type="range" min="2" max="20" step="1" class="mt-1 w-full accent-brand" />
      </label>
      <label class="block text-xs">
        <span class="flex justify-between text-ink-muted">
          <span>降温系数</span><span class="num">{{ params.cooling.toFixed(3) }}</span>
        </span>
        <input v-model.number="params.cooling" type="range" min="0.97" max="0.999" step="0.001" class="mt-1 w-full accent-brand" />
      </label>
      <label class="block text-xs">
        <span class="flex justify-between text-ink-muted">
          <span>邻域步长</span><span class="num">{{ params.stepSize.toFixed(2) }}</span>
        </span>
        <input v-model.number="params.stepSize" type="range" min="0.1" max="0.8" step="0.05" class="mt-1 w-full accent-brand" />
      </label>
    </template>
  </VizFrame>
</template>
