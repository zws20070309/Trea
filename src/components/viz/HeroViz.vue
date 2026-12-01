<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { AcoSolver } from '@/algorithms/aco'
import { makeCities } from '@/algorithms/tsp'
import { readPalette } from './palette'
import { plotArea, useCanvasStage } from './useCanvasStage'

const cities = makeCities(13, 202612)
const palette = readPalette()
const iteration = ref(0)
const best = ref(0)
let solver = createSolver()
let raf = 0
let last = 0
let acc = 0
let alpha = 0

function createSolver(): AcoSolver {
  const instance = new AcoSolver(cities, {
    ants: 14,
    alpha: 1,
    beta: 3,
    rho: 0.22,
    q: 120,
    seed: 202612,
  })
  best.value = instance.bestLength
  return instance
}

const { bindCanvas, context, size, redraw } = useCanvasStage((value) => draw(value))

function draw(progress: number): void {
  const ctx = context()
  const stage = size()
  if (!ctx || stage.width === 0) return

  ctx.clearRect(0, 0, stage.width, stage.height)
  ctx.fillStyle = palette.paper
  ctx.fillRect(0, 0, stage.width, stage.height)

  // 极淡的点阵底，避免第 0 代画布看起来像“还没加载出来”。
  ctx.fillStyle = palette.line
  ctx.globalAlpha = 0.55
  for (let x = 18; x < stage.width; x += 22) {
    for (let y = 18; y < stage.height; y += 22) {
      ctx.beginPath()
      ctx.arc(x, y, 0.7, 0, Math.PI * 2)
      ctx.fill()
    }
  }
  ctx.globalAlpha = 1

  const area = plotArea(stage, { top: 14, right: 14, bottom: 14, left: 14 })
  const px = (index: number): number => area.x(cities[index]!.x)
  const py = (index: number): number => area.y(cities[index]!.y)

  let maxPheromone = 0
  for (let i = 0; i < cities.length; i++) {
    for (let j = i + 1; j < cities.length; j++) {
      maxPheromone = Math.max(maxPheromone, solver.pheromone[i]![j]!)
    }
  }

  if (solver.iteration > 0) {
    for (let i = 0; i < cities.length; i++) {
      for (let j = i + 1; j < cities.length; j++) {
        const strength = maxPheromone > 0 ? (solver.pheromone[i]![j]! / maxPheromone) ** 0.6 : 0
        if (strength < 0.1) continue
        ctx.globalAlpha = 0.1 + strength * 0.42
        ctx.strokeStyle = palette.category.optimization
        ctx.lineWidth = 0.5 + strength * 3.6
        ctx.beginPath()
        ctx.moveTo(px(i), py(i))
        ctx.lineTo(px(j), py(j))
        ctx.stroke()
      }
    }
  }
  ctx.globalAlpha = 1

  const tour = solver.bestTour
  if (tour.length > 1) {
    ctx.beginPath()
    tour.forEach((city, index) => {
      if (index === 0) ctx.moveTo(px(city), py(city))
      else ctx.lineTo(px(city), py(city))
    })
    ctx.closePath()
    ctx.strokeStyle = palette.ink
    ctx.lineWidth = 2
    ctx.stroke()
  }

  const t = Math.min(1, Math.max(0, progress))
  if (solver.last) {
    for (const antTour of solver.last.tours) {
      const position = t * (antTour.length - 1)
      const from = Math.floor(position)
      const to = Math.min(antTour.length - 1, from + 1)
      const ratio = position - from
      const a = cities[antTour[from]!]!
      const b = cities[antTour[to]!]!
      ctx.beginPath()
      ctx.arc(area.x(a.x + (b.x - a.x) * ratio), area.y(a.y + (b.y - a.y) * ratio), 2.4, 0, Math.PI * 2)
      ctx.fillStyle = palette.category.optimization
      ctx.fill()
    }
  }

  for (let index = 0; index < cities.length; index++) {
    ctx.beginPath()
    ctx.arc(px(index), py(index), index === 0 ? 4.5 : 3.4, 0, Math.PI * 2)
    ctx.fillStyle = index === 0 ? palette.brand : palette.ink
    ctx.fill()
    ctx.strokeStyle = palette.paper
    ctx.lineWidth = 1.4
    ctx.stroke()
  }
}

function frame(timestamp: number): void {
  const delta = Math.min(80, timestamp - last)
  last = timestamp
  acc += delta
  alpha = Math.min(1, acc / 1500)
  if (acc >= 1500) {
    acc = 0
    solver.step()
    iteration.value = solver.iteration
    best.value = solver.bestLength
  }
  draw(alpha)
  raf = requestAnimationFrame(frame)
}

onMounted(() => {
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  if (reduce) {
    for (let i = 0; i < 18; i++) solver.step()
    iteration.value = solver.iteration
    best.value = solver.bestLength
    redraw()
    return
  }
  last = performance.now()
  // 首帧先显示 0.7 的探索进度，450ms 后进入第 1 代，避免一进来只有一张白底路径。
  acc = 1050
  raf = requestAnimationFrame(frame)
})

onBeforeUnmount(() => {
  if (raf) cancelAnimationFrame(raf)
})
</script>

<template>
  <div class="relative h-full w-full overflow-hidden bg-paper">
    <canvas
      :ref="bindCanvas"
      class="hero-canvas h-[240px] w-full sm:h-[300px]"
      role="img"
      aria-label="首页动画：蚁群在 13 个城市之间寻找短路径，细线是信息素，深色折线是当前最优路径。"
    />
    <div
      class="hero-viz-chip pointer-events-none absolute bottom-3 left-3 flex items-center gap-2 rounded border border-line bg-paper/95 px-2.5 py-1 text-[11px] text-ink-muted"
    >
      <span class="inline-block h-1.5 w-1.5 rounded-full" :style="{ background: 'var(--color-cat-opt)' }" />
      蚁群算法 · 第 <span class="num">{{ iteration }}</span> 代 · 最优
      <span class="num">{{ best.toFixed(3) }}</span>
    </div>
  </div>
</template>

<style scoped>
.hero-canvas {
  background-color: var(--color-paper);
  background-image: radial-gradient(
    color-mix(in srgb, var(--color-ink) 10%, transparent) 0.7px,
    transparent 0.7px
  );
  background-size: 22px 22px;
}

@media (max-width: 520px) {
  .hero-viz-chip {
    bottom: 8px;
    left: 8px;
    gap: 6px;
    padding: 2px 6px;
    font-size: 10px;
  }
}
</style>
