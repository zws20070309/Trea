<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import VizFrame from './VizFrame.vue'
import { readPalette } from './palette'
import { buildLandscapeContours, buildLandscapeImage } from './landscape'
import { useCanvasStage } from './useCanvasStage'
import { useSimLoop } from './useSimLoop'
import { PsoSolver } from '@/algorithms/pso'
import { landscapes, type LandscapeId } from '@/algorithms/sa'
import type { MetricItem } from './types'

const MAX_ITERATIONS = 120
const palette = readPalette()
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
const history = ref<number[]>([solver.bestValue])
const narration = ref(
  '一群粒子在函数地形上飞行。每颗粒子既记得自己去过的最好位置，也知道群体目前的最好位置；速度由惯性与这两个拉力共同决定。',
)
const codeLine = ref(0)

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
  history.value = [...history.value.slice(-179), result.bestValue]
  const improved = result.bestValue < previousBest - 1e-9
  codeLine.value = improved ? 6 : 3
  narration.value = `第 ${result.iteration} 次迭代：平均速度 ${result.averageSpeed.toFixed(3)}，全局最优 ${result.bestValue.toFixed(3)}，位于 (${result.bestX.toFixed(2)}, ${result.bestY.toFixed(2)})${improved ? '，刷新了群体最优' : ''}。`
  return result.iteration < MAX_ITERATIONS
}

function reset(): void {
  frame.pause()
  solver = createSolver()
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

watch([landscapeId, params], reset, { deep: true })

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

function draw(_alpha: number): void {
  const ctx = context()
  const stage = size()
  if (!ctx || stage.width === 0) return

  ctx.clearRect(0, 0, stage.width, stage.height)
  ctx.fillStyle = palette.paper
  ctx.fillRect(0, 0, stage.width, stage.height)

  const pad = { top: 36, right: 20, bottom: 56, left: 20 }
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
    subtitle="底色与等高线表示能量高低；小点是粒子，短线是速度方向，绿色菱形是群体当前最优"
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
        class="h-[330px] w-full sm:h-[420px] lg:h-[460px]"
        role="img"
        aria-label="粒子群优化动画：粒子在函数地形上飞行，短线表示速度方向，绿色菱形是群体最优位置，底部是收敛曲线。"
      />
    </template>

    <template #legend>
      <span class="flex items-center gap-1.5"><span class="inline-block h-2 w-2 rounded-full" :style="{ background: 'var(--color-cat-opt)' }" /> 粒子</span>
      <span class="flex items-center gap-1.5"><span class="inline-block h-0.5 w-4" :style="{ background: 'var(--color-s2)' }" /> 速度</span>
      <span class="flex items-center gap-1.5"><span class="inline-block h-2 w-2 rotate-45 bg-win" /> 群体最优</span>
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
    </template>
  </VizFrame>
</template>
