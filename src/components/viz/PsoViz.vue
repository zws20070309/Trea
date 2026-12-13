<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import VizFrame from './VizFrame.vue'
import { readPalette } from './palette'
import { buildLandscapeContours, buildLandscapeImage } from './landscape'
import { useCanvasStage } from './useCanvasStage'
import { useSimLoop } from './useSimLoop'
import { PsoSolver, type PsoVelocityParts } from '@/algorithms/pso'
import { landscapes, type LandscapeId } from '@/algorithms/sa'
import type { MetricItem } from './types'

const MAX_ITERATIONS = 120
const palette = readPalette()
const PAD = { top: 36, right: 20, bottom: 56, left: 20 }
/** 画布上向量的显示放大倍数：速度本身只有域宽的百分之几 */
const VECTOR_GAIN = 2.6
const landscapeId = ref<LandscapeId>('rastrigin')
const landscape = computed(() => landscapes.find((item) => item.id === landscapeId.value)!)

const params = reactive({
  particles: 30,
  inertia: 0.72,
  cognitive: 1.5,
  social: 1.5,
})

function createSolver(): PsoSolver {
  return new PsoSolver(landscape.value.evaluate, {
    particles: params.particles,
    inertia: params.inertia,
    cognitive: params.cognitive,
    social: params.social,
    seed: 20261205,
    domain: landscape.value.domain,
  })
}

let solver = createSolver()
const iteration = ref(0)
const bestValue = ref(solver.bestValue)
const averageSpeed = ref(0)
const bestX = ref(solver.bestX)
const bestY = ref(solver.bestY)
/** 当前跟踪的粒子下标；点击画布或拖动参数都能改 */
const selected = ref(0)
/** 最近一次速度更新的三向量分解，只读记录 */
const parts = ref<PsoVelocityParts | null>(null)
const history = ref<number[]>([solver.bestValue])
const narration = ref(
  '一群粒子在函数地形上飞行。每颗粒子既记得自己去过的最好位置，也知道群体目前的最好位置；速度由惯性与这两个拉力共同决定。',
)
const codeLine = ref(0)

function syncParts(): void {
  parts.value = solver.parts[selected.value] ?? null
}

/** 用同一帧的 x、pbest、gbest、r₁、r₂ 和当前滑块权重重算三项，供拖动权重时立即对照 */
const preview = computed(() => {
  const tracked = parts.value
  if (!tracked) return null
  const inertia = {
    x: params.inertia * tracked.previousVelocity.x,
    y: params.inertia * tracked.previousVelocity.y,
  }
  const cognitive = {
    x: params.cognitive * tracked.r1 * (tracked.pBest.x - tracked.from.x),
    y: params.cognitive * tracked.r1 * (tracked.pBest.y - tracked.from.y),
  }
  const social = {
    x: params.social * tracked.r2 * (tracked.gBest.x - tracked.from.x),
    y: params.social * tracked.r2 * (tracked.gBest.y - tracked.from.y),
  }
  const raw = {
    x: inertia.x + cognitive.x + social.x,
    y: inertia.y + cognitive.y + social.y,
  }
  const limit = landscape.value.domain * 0.5
  const velocity = {
    x: Math.max(-limit, Math.min(limit, raw.x)),
    y: Math.max(-limit, Math.min(limit, raw.y)),
  }
  const matches =
    tracked.weights.inertia === params.inertia &&
    tracked.weights.cognitive === params.cognitive &&
    tracked.weights.social === params.social
  return { inertia, cognitive, social, raw, velocity, matches }
})

function fmt(value: number): string {
  return value.toFixed(3)
}

const frame = useSimLoop({ step, draw, interval: 90 })
const { playing, speed, done } = frame

const metrics = computed<MetricItem[]>(() => [
  { label: '迭代', value: `${iteration.value} / ${MAX_ITERATIONS}` },
  { label: '全局最优', value: bestValue.value.toFixed(3) },
  { label: '平均速度', value: averageSpeed.value.toFixed(3) },
  { label: '最优坐标', value: `(${bestX.value.toFixed(2)}, ${bestY.value.toFixed(2)})` },
])

function step(): boolean {
  if (iteration.value >= MAX_ITERATIONS) {
    narration.value = `达到 ${MAX_ITERATIONS} 次迭代上限。当前全局最优 ${bestValue.value.toFixed(3)}；继续迭代可能只是非常缓慢的改进。`
    codeLine.value = 7
    return false
  }
  const previousBest = solver.bestValue
  const result = solver.step()
  iteration.value = result.iteration
  bestValue.value = result.bestValue
  averageSpeed.value = result.averageSpeed
  bestX.value = result.bestX
  bestY.value = result.bestY
  syncParts()
  history.value = [...history.value.slice(-179), result.bestValue]
  const improved = result.bestValue < previousBest - 1e-9
  codeLine.value = improved ? 6 : 3
  narration.value = `第 ${result.iteration} 次迭代：平均速度 ${result.averageSpeed.toFixed(3)}，全局最优 ${result.bestValue.toFixed(3)}，位于 (${result.bestX.toFixed(2)}, ${result.bestY.toFixed(2)})${improved ? '，刷新了群体最优' : ''}。`
  return result.iteration < MAX_ITERATIONS
}

function reset(): void {
  frame.pause()
  solver = createSolver()
  selected.value = Math.min(selected.value, Math.max(0, params.particles - 1))
  parts.value = null
  iteration.value = 0
  bestValue.value = solver.bestValue
  averageSpeed.value = 0
  bestX.value = solver.bestX
  bestY.value = solver.bestY
  history.value = [solver.bestValue]
  codeLine.value = 0
  done.value = false
  narration.value =
    '一群粒子在函数地形上飞行。每颗粒子既记得自己去过的最好位置，也知道群体目前的最好位置；速度由惯性与这两个拉力共同决定。'
  frame.drawNow()
}

watch([landscapeId, () => params.particles], reset)
watch([() => params.inertia, () => params.cognitive, () => params.social], (values) => {
  solver.setWeights(values[0] ?? params.inertia, values[1] ?? params.cognitive, values[2] ?? params.social)
  frame.drawNow()
})
watch(selected, syncParts)

/** 点画布选中最近的粒子，命中半径 22px；点空白处不改变选择 */
function onPointerDown(event: PointerEvent): void {
  const stage = size()
  if (stage.width === 0) return
  const domain = landscape.value.domain
  const width = stage.width - PAD.left - PAD.right
  const height = stage.height - PAD.top - PAD.bottom
  const rect = (event.currentTarget as HTMLCanvasElement).getBoundingClientRect()
  const x = event.clientX - rect.left
  const y = event.clientY - rect.top
  let nearest = -1
  let nearestDistance = 22
  solver.particles.forEach((particle, index) => {
    const pixelX = PAD.left + ((particle.x + domain) / (2 * domain)) * width
    const pixelY = PAD.top + (1 - (particle.y + domain) / (2 * domain)) * height
    const distance = Math.hypot(pixelX - x, pixelY - y)
    if (distance < nearestDistance) {
      nearestDistance = distance
      nearest = index
    }
  })
  if (nearest >= 0) selected.value = nearest
}

function toggle(): void {
  if (done.value) reset()
  frame.toggle()
}

function setSpeed(value: number): void {
  speed.value = value
}

let heat: {
  width: number
  height: number
  image: HTMLCanvasElement
  contours: HTMLCanvasElement
  landscape: LandscapeId
} | null = null

const { bindCanvas, context, size } = useCanvasStage(draw)

function onTheme(): void {
  heat = null
  frame.drawNow()
}

onMounted(() => window.addEventListener('whitebox:theme', onTheme))
onBeforeUnmount(() => window.removeEventListener('whitebox:theme', onTheme))

function drawArrow(
  ctx: CanvasRenderingContext2D,
  fromX: number,
  fromY: number,
  toX: number,
  toY: number,
  color: string,
  lineWidth: number,
  dashed: boolean,
): void {
  const length = Math.hypot(toX - fromX, toY - fromY)
  if (length < 1.2) return
  ctx.beginPath()
  ctx.moveTo(fromX, fromY)
  ctx.lineTo(toX, toY)
  ctx.strokeStyle = color
  ctx.lineWidth = lineWidth
  ctx.setLineDash(dashed ? [4, 3] : [])
  ctx.stroke()
  ctx.setLineDash([])
  const angle = Math.atan2(toY - fromY, toX - fromX)
  const head = Math.min(7, Math.max(4, length * 0.4))
  ctx.beginPath()
  ctx.moveTo(toX, toY)
  ctx.lineTo(toX - head * Math.cos(angle - 0.42), toY - head * Math.sin(angle - 0.42))
  ctx.lineTo(toX - head * Math.cos(angle + 0.42), toY - head * Math.sin(angle + 0.42))
  ctx.closePath()
  ctx.fillStyle = color
  ctx.fill()
}

function draw(_alpha: number): void {
  const ctx = context()
  const stage = size()
  if (!ctx || stage.width === 0) return

  ctx.clearRect(0, 0, stage.width, stage.height)
  ctx.fillStyle = palette.paper
  ctx.fillRect(0, 0, stage.width, stage.height)

  const pad = PAD
  const width = stage.width - pad.left - pad.right
  const height = stage.height - pad.top - pad.bottom
  const domain = landscape.value.domain

  if (!heat || heat.width !== width || heat.height !== height || heat.landscape !== landscapeId.value) {
    heat = {
      width,
      height,
      landscape: landscapeId.value,
      image: buildLandscapeImage(
        landscape.value.evaluate,
        domain,
        width,
        height,
        palette.category.optimization,
        palette.paper,
      ),
      contours: buildLandscapeContours(
        landscape.value.evaluate,
        domain,
        width,
        height,
        palette.ink,
      ),
    }
  }
  ctx.imageSmoothingEnabled = true
  ctx.drawImage(heat.image, pad.left, pad.top, width, height)
  ctx.drawImage(heat.contours, pad.left, pad.top, width, height)

  const area = {
    px: (x: number) => pad.left + ((x + domain) / (2 * domain)) * width,
    py: (y: number) => pad.top + (1 - (y + domain) / (2 * domain)) * height,
  }

  for (const particle of solver.particles) {
    const x = area.px(particle.x)
    const y = area.py(particle.y)
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(area.px(particle.x + particle.vx * 0.25), area.py(particle.y + particle.vy * 0.25))
    ctx.strokeStyle = palette.series[1]!
    ctx.globalAlpha = 0.35
    ctx.lineWidth = 1
    ctx.stroke()
    ctx.globalAlpha = 1

    ctx.beginPath()
    ctx.arc(area.px(particle.bestX), area.py(particle.bestY), 1.4, 0, Math.PI * 2)
    ctx.fillStyle = palette.series[0]!
    ctx.globalAlpha = 0.3
    ctx.fill()
    ctx.globalAlpha = 1

    ctx.beginPath()
    ctx.arc(x, y, 2.6, 0, Math.PI * 2)
    ctx.fillStyle = palette.category.optimization
    ctx.fill()
  }

  const tracked = parts.value
  if (tracked && solver.particles[tracked.index]) {
    const selectedParticle = solver.particles[tracked.index]!
    // 选中环
    ctx.beginPath()
    ctx.arc(area.px(selectedParticle.x), area.py(selectedParticle.y), 6.5, 0, Math.PI * 2)
    ctx.strokeStyle = palette.brand
    ctx.lineWidth = 1.6
    ctx.stroke()

    const anchorX = area.px(tracked.from.x)
    const anchorY = area.py(tracked.from.y)
    const scaleX = width / (2 * domain)
    const scaleY = height / (2 * domain)
    const rawPixels = Math.hypot(tracked.raw.x * scaleX, tracked.raw.y * scaleY)
    const previewState = preview.value
    const previewPixels = previewState
      ? Math.hypot(previewState.raw.x * scaleX, previewState.raw.y * scaleY)
      : 0
    const maxPixels = 0.3 * Math.min(width, height)
    const longest = Math.max(rawPixels, previewPixels)
    const gain = longest * VECTOR_GAIN > maxPixels && longest > 1e-6 ? maxPixels / longest : VECTOR_GAIN
    const toPixels = (dx: number, dy: number): [number, number] => [
      anchorX + dx * scaleX * gain,
      anchorY - dy * scaleY * gain,
    ]

    // 上一帧的位置：三个分量都从这里画出去
    ctx.beginPath()
    ctx.arc(anchorX, anchorY, 3, 0, Math.PI * 2)
    ctx.fillStyle = palette.paper
    ctx.fill()
    ctx.strokeStyle = palette.muted
    ctx.lineWidth = 1.2
    ctx.stroke()

    // 个体最优用小方块、群体最优用菱形，两者不混用同一个图标
    ctx.beginPath()
    ctx.rect(area.px(tracked.pBest.x) - 3, area.py(tracked.pBest.y) - 3, 6, 6)
    ctx.strokeStyle = palette.series[0]!
    ctx.lineWidth = 1.4
    ctx.stroke()

    const [inertiaX, inertiaY] = toPixels(tracked.inertia.x, tracked.inertia.y)
    drawArrow(ctx, anchorX, anchorY, inertiaX, inertiaY, palette.series[0]!, 1.5, false)
    const [cognitiveX, cognitiveY] = toPixels(tracked.cognitive.x, tracked.cognitive.y)
    drawArrow(ctx, anchorX, anchorY, cognitiveX, cognitiveY, palette.series[1]!, 1.5, false)
    const [socialX, socialY] = toPixels(tracked.social.x, tracked.social.y)
    drawArrow(ctx, anchorX, anchorY, socialX, socialY, palette.series[2]!, 1.5, false)

    // 三项之和（限幅前）与真正写入的速度分开画
    const [rawX, rawY] = toPixels(tracked.raw.x, tracked.raw.y)
    drawArrow(ctx, anchorX, anchorY, rawX, rawY, palette.ink, 2, tracked.clampedVelocity)
    if (tracked.clampedVelocity) {
      const [velocityX, velocityY] = toPixels(tracked.velocity.x, tracked.velocity.y)
      drawArrow(ctx, anchorX, anchorY, velocityX, velocityY, palette.danger, 2.4, false)
      ctx.fillStyle = palette.danger
      ctx.font = '10px system-ui, sans-serif'
      ctx.fillText('速度被 v_max 截断', velocityX + 6, velocityY + 4)
    }
    // 拖动权重后，用同一帧重算的合成速度用虚线叠上去，便于比较
    if (previewState && !previewState.matches) {
      const [previewX, previewY] = toPixels(previewState.raw.x, previewState.raw.y)
      drawArrow(ctx, anchorX, anchorY, previewX, previewY, palette.danger, 2, true)
      ctx.fillStyle = palette.danger
      ctx.font = '10px system-ui, sans-serif'
      ctx.fillText('当前权重合成（虚线）', previewX + 6, previewY - 6)
    }
    if (tracked.clampedPosition) {
      const endX = area.px(tracked.to.x)
      const endY = area.py(tracked.to.y)
      ctx.beginPath()
      ctx.arc(endX, endY, 8, 0, Math.PI * 2)
      ctx.strokeStyle = palette.danger
      ctx.lineWidth = 2
      ctx.stroke()
      ctx.fillStyle = palette.danger
      ctx.font = '10px system-ui, sans-serif'
      ctx.fillText('位置撞边界', endX - 30, endY - 12)
    }

    ctx.fillStyle = palette.muted
    ctx.font = '10px system-ui, sans-serif'
    ctx.fillText(`#${tracked.index + 1} 三向量 ×${gain.toFixed(1)}`, anchorX + 6, anchorY - 6)
  } else {
    const particle = solver.particles[selected.value]
    if (particle) {
      ctx.beginPath()
      ctx.arc(area.px(particle.x), area.py(particle.y), 6.5, 0, Math.PI * 2)
      ctx.strokeStyle = palette.brand
      ctx.lineWidth = 1.6
      ctx.stroke()
    }
  }

  const gx = area.px(solver.bestX)
  const gy = area.py(solver.bestY)
  ctx.save()
  ctx.translate(gx, gy)
  ctx.rotate(Math.PI / 4)
  ctx.fillStyle = palette.win
  ctx.fillRect(-4, -4, 8, 8)
  ctx.strokeStyle = palette.paper
  ctx.lineWidth = 1.4
  ctx.strokeRect(-4, -4, 8, 8)
  ctx.restore()

  ctx.fillStyle = palette.muted
  ctx.font = '11px system-ui, sans-serif'
  ctx.fillText(`第 ${iteration.value} 次迭代`, 12, 18)
  ctx.fillStyle = palette.subtle
  ctx.font = '10px system-ui, sans-serif'
  ctx.textAlign = 'right'
  ctx.fillText(`全局最优 ${bestValue.value.toFixed(2)}`, stage.width - 20, 18)
  ctx.textAlign = 'left'

  const sparkX = pad.left
  const sparkY = stage.height - 42
  const sparkWidth = width
  const sparkHeight = 24
  ctx.strokeStyle = palette.line
  ctx.lineWidth = 1
  ctx.strokeRect(sparkX, sparkY, sparkWidth, sparkHeight)
  const values = history.value
  if (values.length > 1) {
    let low = Math.min(...values)
    let high = Math.max(...values)
    if (high - low < 1e-9) {
      high += 1
      low -= 1
    }
    ctx.beginPath()
    values.forEach((value, index) => {
      const x = sparkX + (index / (values.length - 1)) * sparkWidth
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
  ctx.fillText('全局最优变化', sparkX + 4, sparkY - 4)
}
</script>

<template>
  <VizFrame
    title="粒子群 · 个体记忆与群体信息"
    subtitle="底色与等高线表示能量高低；小点是粒子，绿色菱形是群体最优。选中一粒后画出三个向量与合成速度；拖动权重会用同一帧立即重算"
    stage-label="粒子群二维地形动画"
    :narration="narration"
    :pseudocode="[
      '初始化 $x_i, v_i, pbest_i, gbest$',
      'for iteration in $1 \\dots I$:',
      '  for 每个粒子 $i$:',
      '    $v_i \\leftarrow \\omega v_i + c_1 r_1 (pbest_i - x_i) + c_2 r_2 (gbest - x_i)$',
      '    $x_i \\leftarrow x_i + v_i$',
      '    更新 $pbest_i$',
      '  更新 $gbest$',
      '返回 $gbest$',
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
        class="h-[330px] w-full sm:h-[420px] lg:h-[460px] cursor-crosshair"
        role="img"
        aria-label="粒子群优化动画：粒子在函数地形上飞行；选中粒子后画出惯性、个体记忆、群体记忆三个向量与合成速度，速度或位置被截断时单独标出。"
        @pointerdown="onPointerDown"
      />

      <div class="mt-3 rounded border border-line bg-paper-2 px-3 py-2 text-[11px] leading-relaxed text-ink-muted">
        <p class="text-xs font-medium text-ink">
          跟踪粒子 #{{ selected + 1 }}（点画布选最近的粒子，或拖动「跟踪粒子」）
        </p>
        <template v-if="parts">
          <div class="num mt-1 grid gap-x-4 gap-y-0.5 sm:grid-cols-2">
            <p>惯性 ωv = ({{ fmt(parts.inertia.x) }}, {{ fmt(parts.inertia.y) }})</p>
            <p>个体 c₁r₁(p−x) = ({{ fmt(parts.cognitive.x) }}, {{ fmt(parts.cognitive.y) }})</p>
            <p>群体 c₂r₂(g−x) = ({{ fmt(parts.social.x) }}, {{ fmt(parts.social.y) }})</p>
            <p>三项和 = ({{ fmt(parts.raw.x) }}, {{ fmt(parts.raw.y) }})</p>
          </div>
          <p class="num mt-1">
            r₁ = {{ parts.r1.toFixed(3) }}，r₂ = {{ parts.r2.toFixed(3) }}；
            实际 Δv = ({{ fmt(parts.velocity.x) }}, {{ fmt(parts.velocity.y) }})，
            {{ parts.clampedVelocity ? '三项和已被 v_max 截断（红色实线）' : '与三项和一致' }}
          </p>
          <p class="mt-1" :class="parts.clampedVelocity || parts.clampedPosition ? 'text-danger' : 'text-ink-subtle'">
            速度截断 |v| ≤ {{ (landscape.domain * 0.5).toFixed(2) }}：{{ parts.clampedVelocity ? '是' : '否' }}；
            位置截断 |x| ≤ {{ landscape.domain.toFixed(1) }}：{{ parts.clampedPosition ? '是' : '否' }}
          </p>
          <div v-if="preview" class="mt-2 rounded border border-line bg-paper px-2 py-1">
            <p class="text-ink">当前权重的同一帧重算</p>
            <div class="num mt-0.5 grid gap-x-4 gap-y-0.5 sm:grid-cols-2">
              <p>ωv = ({{ fmt(preview.inertia.x) }}, {{ fmt(preview.inertia.y) }})</p>
              <p>c₁r₁(p−x) = ({{ fmt(preview.cognitive.x) }}, {{ fmt(preview.cognitive.y) }})</p>
              <p>c₂r₂(g−x) = ({{ fmt(preview.social.x) }}, {{ fmt(preview.social.y) }})</p>
              <p>合成 = ({{ fmt(preview.raw.x) }}, {{ fmt(preview.raw.y) }})</p>
            </div>
            <p
              class="mt-0.5"
              :class="preview.matches ? 'text-win' : 'text-danger'"
            >
              {{ preview.matches
                ? '与本次实际更新一致：三项和就是实际写入前的速度'
                : `与本次实际更新不同：本次实际使用 ω=${parts.weights.inertia.toFixed(2)}、c₁=${parts.weights.cognitive.toFixed(1)}、c₂=${parts.weights.social.toFixed(1)}；虚线是当前权重下的合成` }}
            </p>
          </div>
        </template>
        <p v-else class="mt-1 text-ink-subtle">
          先点「单步」或「播放」：分解记录只描述最近一次速度更新，重置后清空。
        </p>
      </div>
    </template>

    <template #legend>
      <span class="flex items-center gap-1.5"><span class="inline-block h-2 w-2 rounded-full" :style="{ background: 'var(--color-cat-opt)' }" /> 粒子</span>
      <span class="flex items-center gap-1.5"><span class="inline-block h-0.5 w-4" :style="{ background: 'var(--color-s1)' }" /> 惯性项</span>
      <span class="flex items-center gap-1.5"><span class="inline-block h-0.5 w-4" :style="{ background: 'var(--color-s2)' }" /> 个体记忆</span>
      <span class="flex items-center gap-1.5"><span class="inline-block h-0.5 w-4" :style="{ background: 'var(--color-s3)' }" /> 群体记忆</span>
      <span class="flex items-center gap-1.5"><span class="inline-block h-0.5 w-4 bg-ink" /> 三项合成</span>
      <span class="flex items-center gap-1.5"><span class="inline-block h-0.5 w-4 border-t-2 border-dashed border-danger" /> 当前权重合成（虚线）</span>
      <span class="flex items-center gap-1.5"><span class="inline-block h-2 w-2 rotate-45 bg-win" /> 群体最优</span>
      <span class="flex items-center gap-1.5"><span class="inline-block h-2 w-2 border border-s1" /> 个体最优</span>
    </template>

    <template #params>
      <label class="block text-xs">
        <span class="text-ink-muted">地形</span>
        <select v-model="landscapeId" class="mt-1 min-h-11 w-full rounded border border-line-strong bg-paper px-2 text-xs">
          <option v-for="item in landscapes" :key="item.id" :value="item.id">{{ item.label }}</option>
        </select>
        <span class="mt-1 block text-[11px] leading-relaxed text-ink-subtle">{{ landscape.description }}</span>
      </label>
      <label class="block text-xs">
        <span class="flex justify-between text-ink-muted">
          <span>粒子数</span><span class="num">{{ params.particles }}</span>
        </span>
        <input v-model.number="params.particles" type="range" min="10" max="60" step="5" class="mt-1 w-full accent-brand" />
      </label>
      <label class="block text-xs">
        <span class="flex justify-between text-ink-muted">
          <span>惯性 ω</span><span class="num">{{ params.inertia.toFixed(2) }}</span>
        </span>
        <input v-model.number="params.inertia" type="range" min="0.4" max="0.9" step="0.02" class="mt-1 w-full accent-brand" />
      </label>
      <label class="block text-xs">
        <span class="flex justify-between text-ink-muted">
          <span>个体权重 c₁</span><span class="num">{{ params.cognitive.toFixed(1) }}</span>
        </span>
        <input v-model.number="params.cognitive" type="range" min="0.5" max="2.5" step="0.1" class="mt-1 w-full accent-brand" />
      </label>
      <label class="block text-xs">
        <span class="flex justify-between text-ink-muted">
          <span>群体权重 c₂</span><span class="num">{{ params.social.toFixed(1) }}</span>
        </span>
        <input v-model.number="params.social" type="range" min="0.5" max="2.5" step="0.1" class="mt-1 w-full accent-brand" />
      </label>
      <label class="block text-xs">
        <span class="flex justify-between text-ink-muted">
          <span>跟踪粒子</span><span class="num">#{{ selected + 1 }}</span>
        </span>
        <input
          v-model.number="selected"
          type="range"
          min="0"
          :max="Math.max(0, params.particles - 1)"
          step="1"
          class="mt-1 w-full accent-brand"
        />
      </label>
      <p class="text-[11px] leading-relaxed text-ink-subtle">
        拖动 ω/c₁/c₂ 不会重置粒子：面板会用同一帧的 x、pbest、gbest、r₁、r₂ 立即重算三项和，
        并与上次实际写入的速度对照。速度超过 v_max 时红色实线是截断后的值；位置撞边界单独标出。
      </p>
    </template>
  </VizFrame>
</template>
