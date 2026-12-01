<script setup lang="ts">
import { onBeforeUnmount, onMounted, watch } from 'vue'
import { readPalette } from '@/components/viz/palette'
import { useCanvasStage } from '@/components/viz/useCanvasStage'
import type { CategoryId } from '@/data/algorithms/types'

type MiniId = 'aco' | 'sa' | 'pso' | 'kmeans' | 'dijkstra' | 'topsis'

const props = defineProps<{ algorithmId: MiniId; category: CategoryId }>()

const palette = readPalette()
const reduced = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

const { bindCanvas, context, size } = useCanvasStage(() => draw(elapsed))
let raf = 0
let elapsed = 0
let last = 0
let running = false
let visible = true
let observer: IntersectionObserver | null = null

function frame(now: number): void {
  if (!running) return
  if (!last) last = now
  const dt = Math.min(0.05, (now - last) / 1000)
  last = now
  elapsed += dt
  draw(elapsed)
  raf = requestAnimationFrame(frame)
}

function start(): void {
  if (reduced || running || !visible) return
  running = true
  last = 0
  raf = requestAnimationFrame(frame)
}

function stop(): void {
  running = false
  if (raf) cancelAnimationFrame(raf)
  raf = 0
}

function draw(time: number): void {
  const ctx = context()
  const stage = size()
  if (!ctx || !stage.width) return
  const width = stage.width
  const height = stage.height
  ctx.clearRect(0, 0, width, height)
  ctx.globalAlpha = 1
  ctx.setLineDash([])
  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'

  const dark = document.documentElement.classList.contains('dark')
  const accent = palette.category[props.category]
  ctx.fillStyle = palette.paper
  ctx.fillRect(0, 0, width, height)
  ctx.fillStyle = accent
  ctx.globalAlpha = dark ? 0.05 : 0.055
  ctx.fillRect(0, 0, width, height)
  ctx.globalAlpha = 1

  // 点阵底
  ctx.fillStyle = palette.line
  ctx.globalAlpha = dark ? 0.5 : 0.55
  for (let x = 16; x < width; x += 22) {
    for (let y = 16; y < height; y += 22) {
      ctx.beginPath()
      ctx.arc(x, y, 0.65, 0, Math.PI * 2)
      ctx.fill()
    }
  }
  ctx.globalAlpha = 1

  const area = { left: 18, right: width - 18, top: 26, bottom: height - 26 }
  const px = (u: number) => area.left + u * (area.right - area.left)
  const py = (v: number) => area.bottom - v * (area.bottom - area.top)
  const two = Math.PI * 2

  if (props.algorithmId === 'aco') {
    const cities = [
      [0.08, 0.28], [0.2, 0.68], [0.3, 0.18], [0.38, 0.82], [0.46, 0.4],
      [0.55, 0.7], [0.62, 0.22], [0.7, 0.55], [0.78, 0.12], [0.84, 0.78], [0.93, 0.38],
    ] as const
    const tour = [0, 2, 8, 6, 4, 5, 9, 10, 7, 3, 1]
    ctx.strokeStyle = accent
    ctx.globalAlpha = 0.12
    ctx.lineWidth = 0.8
    for (let a = 0; a < cities.length; a++) {
      for (let b = a + 1; b < cities.length; b++) {
        if ((a + b) % 3 !== 0) continue
        ctx.beginPath()
        ctx.moveTo(px(cities[a]![0]), py(cities[a]![1]))
        ctx.lineTo(px(cities[b]![0]), py(cities[b]![1]))
        ctx.stroke()
      }
    }
    for (let i = 0; i < tour.length - 1; i++) {
      const from = cities[tour[i]!]!
      const to = cities[tour[i + 1]!]!
      ctx.globalAlpha = 0.22
      ctx.strokeStyle = accent
      ctx.lineWidth = 3.4
      ctx.beginPath()
      ctx.moveTo(px(from[0]), py(from[1]))
      ctx.lineTo(px(to[0]), py(to[1]))
      ctx.stroke()
    }
    ctx.globalAlpha = 1
    ctx.strokeStyle = palette.ink
    ctx.lineWidth = 1.8
    ctx.beginPath()
    tour.forEach((index, order) => {
      const city = cities[index]!
      if (order === 0) ctx.moveTo(px(city[0]), py(city[1]))
      else ctx.lineTo(px(city[0]), py(city[1]))
    })
    ctx.closePath()
    ctx.stroke()
    ctx.fillStyle = palette.ink
    for (const city of cities) {
      ctx.beginPath()
      ctx.arc(px(city[0]), py(city[1]), 3, 0, two)
      ctx.fill()
    }
    const cycle = 8
    const progress = (time % cycle) / cycle
    const position = tourProgress(cities, tour, progress)
    ctx.fillStyle = accent
    ctx.beginPath()
    ctx.arc(px(position[0]), py(position[1]), 6, 0, two)
    ctx.fill()
    ctx.strokeStyle = palette.paper
    ctx.lineWidth = 1.6
    ctx.stroke()
    ctx.fillStyle = accent
    ctx.beginPath()
    ctx.arc(px(position[0]), py(position[1]), 2.2, 0, two)
    ctx.fill()
  }

  if (props.algorithmId === 'sa') {
    const peaks: [number, number, number][] = [[0.34, 0.6, 0.32], [0.66, 0.42, 0.24], [0.56, 0.76, 0.18]]
    ctx.strokeStyle = accent
    for (let p = 0; p < peaks.length; p++) {
      const [cx, cy, r] = peaks[p]!
      for (let ring = 1; ring <= 6; ring++) {
        ctx.globalAlpha = 0.16 + ring * 0.045
        ctx.lineWidth = 1.1
        ctx.beginPath()
        ctx.arc(px(cx), py(cy), r * (area.right - area.left) * (ring / 6) * 0.55, 0, two)
        ctx.stroke()
      }
    }
    ctx.globalAlpha = 1
    const cycle = 9
    const t = (time % cycle) / cycle
    const step = 0.16 * (1 - t) + 0.015
    const points: [number, number][] = []
    let x = 0.86
    let y = 0.82
    for (let i = 0; i < 90; i++) {
      const r1 = pseudo(i * 1.7 + 0.3)
      const r2 = pseudo(i * 2.3 + 1.1)
      x = clamp(x + (r1 - 0.5) * step * 2, 0.06, 0.94)
      y = clamp(y + (r2 - 0.5) * step * 2, 0.06, 0.94)
      points.push([x, y])
    }
    ctx.strokeStyle = palette.ink
    ctx.lineWidth = 1.4
    for (let i = 1; i < points.length; i++) {
      ctx.globalAlpha = 0.08 + (i / points.length) * 0.5
      ctx.beginPath()
      ctx.moveTo(px(points[i - 1]![0]), py(points[i - 1]![1]))
      ctx.lineTo(px(points[i]![0]), py(points[i]![1]))
      ctx.stroke()
    }
    ctx.globalAlpha = 1
    const lastPoint = points[points.length - 1]!
    ctx.strokeStyle = accent
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.arc(px(lastPoint[0]), py(lastPoint[1]), 6, 0, two)
    ctx.stroke()
    ctx.fillStyle = accent
    ctx.beginPath()
    ctx.arc(px(lastPoint[0]), py(lastPoint[1]), 2.2, 0, two)
    ctx.fill()
    const ratio = 1 - t
    ctx.fillStyle = palette.paper3
    ctx.fillRect(px(0.7), py(0.97), px(0.94) - px(0.7), 4)
    ctx.fillStyle = accent
    ctx.fillRect(px(0.7), py(0.97), (px(0.94) - px(0.7)) * ratio, 4)
  }

  if (props.algorithmId === 'pso') {
    const cx = 0.52
    const cy = 0.5
    for (let ring = 1; ring <= 7; ring++) {
      ctx.strokeStyle = accent
      ctx.globalAlpha = 0.15 + ring * 0.04
      ctx.lineWidth = 1.1
      ctx.beginPath()
      ctx.ellipse(px(cx), py(cy), (area.right - area.left) * ring * 0.07, (area.bottom - area.top) * ring * 0.075, 0, 0, two)
      ctx.stroke()
    }
    ctx.globalAlpha = 1
    const shrink = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(time * 0.7))
    for (let i = 0; i < 18; i++) {
      const base = (i / 18) * two
      const angle = base + time * (0.5 + (i % 4) * 0.08)
      const radius = (0.08 + 0.3 * pseudo(i + 0.4)) * shrink
      const x = cx + Math.cos(angle) * radius
      const y = cy + Math.sin(angle) * radius * 0.92
      const vx = -Math.sin(angle) * radius * 0.35
      const vy = Math.cos(angle) * radius * 0.32
      ctx.strokeStyle = palette.series[1]!
      ctx.globalAlpha = 0.55
      ctx.lineWidth = 1.3
      ctx.beginPath()
      ctx.moveTo(px(x), py(y))
      ctx.lineTo(px(x + vx), py(y + vy))
      ctx.stroke()
      ctx.globalAlpha = 0.95
      ctx.fillStyle = accent
      ctx.beginPath()
      ctx.arc(px(x), py(y), 3, 0, two)
      ctx.fill()
    }
    ctx.globalAlpha = 1
    ctx.fillStyle = palette.win
    ctx.save()
    ctx.translate(px(cx), py(cy))
    ctx.rotate(Math.PI / 4)
    ctx.fillRect(-5, -5, 10, 10)
    ctx.restore()
    ctx.fillStyle = palette.subtle
    ctx.font = '9px ui-monospace, monospace'
    ctx.fillText('g best', px(cx) + 10, py(cy) - 9)
  }

  if (props.algorithmId === 'kmeans') {
    const centers = [[0.26, 0.66], [0.72, 0.4], [0.48, 0.82]] as const
    const starts = [[0.2, 0.3], [0.82, 0.78], [0.72, 0.16]] as const
    const cycle = 7
    const t = (time % cycle) / cycle
    const ease = t < 0.5 ? t * 2 : (1 - t) * 2
    const current = centers.map((center, index) => {
      const start = starts[index]!
      return [start[0] + (center[0] - start[0]) * ease, start[1] + (center[1] - start[1]) * ease] as const
    })
    const colors = [palette.category.clustering, palette.category.prediction, palette.category.evaluation]
    for (let cluster = 0; cluster < 3; cluster++) {
      ctx.fillStyle = colors[cluster]!
      ctx.strokeStyle = colors[cluster]!
      ctx.globalAlpha = 0.05
      ctx.beginPath()
      ctx.ellipse(
        px(centers[cluster]![0]),
        py(centers[cluster]![1]),
        (area.right - area.left) * 0.14,
        (area.bottom - area.top) * 0.16,
        0,
        0,
        two,
      )
      ctx.fill()
      ctx.globalAlpha = 0.4
      ctx.setLineDash([3, 3])
      ctx.lineWidth = 0.9
      ctx.stroke()
      ctx.setLineDash([])
      for (let i = 0; i < 12; i++) {
        const angle = pseudo(i * 1.3 + cluster * 2.1) * two
        const radius = 0.025 + pseudo(i * 2.7 + cluster) * 0.09
        const x = centers[cluster]![0] + Math.cos(angle) * radius
        const y = centers[cluster]![1] + Math.sin(angle) * radius
        ctx.fillStyle = colors[cluster]!
        ctx.globalAlpha = 0.8
        ctx.beginPath()
        ctx.arc(px(x), py(y), 2.7, 0, two)
        ctx.fill()
      }
      const [cx2, cy2] = current[cluster]!
      ctx.globalAlpha = 1
      ctx.strokeStyle = colors[cluster]!
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.arc(px(cx2), py(cy2), 8, 0, two)
      ctx.stroke()
      ctx.beginPath()
      ctx.moveTo(px(cx2) - 4, py(cy2))
      ctx.lineTo(px(cx2) + 4, py(cy2))
      ctx.moveTo(px(cx2), py(cy2) - 4)
      ctx.lineTo(px(cx2), py(cy2) + 4)
      ctx.stroke()
    }
    ctx.globalAlpha = 1
    ctx.fillStyle = palette.subtle
    ctx.font = '8px ui-monospace, monospace'
    ctx.fillText('K = 3 · centroid update', px(0.04), py(0.97))
  }

  if (props.algorithmId === 'dijkstra') {
    const nodes: Record<string, [number, number]> = {
      S: [0.06, 0.5], A: [0.28, 0.24], B: [0.28, 0.76], C: [0.52, 0.18],
      D: [0.52, 0.52], E: [0.52, 0.84], T: [0.9, 0.5],
    }
    const edges: [string, string, number][] = [
      ['S', 'A', 4], ['S', 'B', 2], ['A', 'B', 1], ['A', 'C', 5], ['B', 'C', 8],
      ['B', 'D', 10], ['C', 'D', 2], ['C', 'T', 6], ['D', 'E', 3], ['D', 'T', 5], ['E', 'T', 4],
    ]
    ctx.strokeStyle = palette.line
    ctx.lineWidth = 1.6
    for (const [a, b] of edges) {
      ctx.globalAlpha = 0.95
      ctx.beginPath()
      ctx.moveTo(px(nodes[a]![0]), py(nodes[a]![1]))
      ctx.lineTo(px(nodes[b]![0]), py(nodes[b]![1]))
      ctx.stroke()
    }
    ctx.fillStyle = palette.subtle
    ctx.font = '8px ui-monospace, monospace'
    for (const [a, b, weight] of edges) {
      const mx = (px(nodes[a]![0]) + px(nodes[b]![0])) / 2
      const my = (py(nodes[a]![1]) + py(nodes[b]![1])) / 2
      ctx.globalAlpha = 0.85
      ctx.fillText(String(weight), mx + 3, my - 2)
    }
    const order = ['S', 'B', 'A', 'C', 'D', 'E', 'T']
    const path: [string, string][] = [['S', 'B'], ['B', 'A'], ['A', 'C'], ['C', 'D'], ['D', 'T']]
    const cycle = 9
    const t = (time % cycle) / cycle
    const reveal = Math.min(order.length, 2 + Math.floor(t * order.length * 1.5))
    ctx.globalAlpha = 0.95
    ctx.strokeStyle = accent
    ctx.lineWidth = 2.8
    for (let i = 0; i < path.length; i++) {
      if (i >= reveal - 1) break
      const [a, b] = path[i]!
      ctx.beginPath()
      ctx.moveTo(px(nodes[a]![0]), py(nodes[a]![1]))
      ctx.lineTo(px(nodes[b]![0]), py(nodes[b]![1]))
      ctx.stroke()
    }
    for (const [name, [u, v]] of Object.entries(nodes)) {
      const settled = order.indexOf(name) < reveal
      ctx.globalAlpha = 1
      ctx.fillStyle = settled ? accent : palette.paper
      ctx.strokeStyle = settled ? accent : palette.lineStrong
      ctx.lineWidth = 1.6
      ctx.beginPath()
      ctx.arc(px(u), py(v), 10, 0, two)
      ctx.fill()
      ctx.stroke()
      ctx.fillStyle = settled ? palette.paper : palette.muted
      ctx.font = '10px ui-monospace, monospace'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(name, px(u), py(v))
    }
    ctx.globalAlpha = 1
    ctx.textAlign = 'left'
    ctx.textBaseline = 'alphabetic'
    ctx.fillStyle = accent
    ctx.font = '9px ui-monospace, monospace'
    ctx.fillText('SHORTEST PATH', px(0.66), py(0.9))
  }

  if (props.algorithmId === 'topsis') {
    const points = [[0.28, 0.3], [0.42, 0.58], [0.56, 0.42], [0.64, 0.76], [0.78, 0.56], [0.7, 0.24]] as const
    const ideal = [0.9, 0.9] as const
    const anti = [0.12, 0.12] as const
    const scores = points.map(([u, v]) => {
      const dPlus = Math.hypot(ideal[0] - u, ideal[1] - v)
      const dMinus = Math.hypot(anti[0] - u, anti[1] - v)
      return dMinus / (dPlus + dMinus)
    })
    for (let i = 0; i < points.length; i++) {
      ctx.strokeStyle = accent
      ctx.globalAlpha = 0.16 + i * 0.02
      ctx.lineWidth = 0.8
      ctx.setLineDash([2, 3])
      ctx.beginPath()
      ctx.moveTo(px(points[i]![0]), py(points[i]![1]))
      ctx.lineTo(px(ideal[0]), py(ideal[1]))
      ctx.stroke()
      ctx.strokeStyle = palette.lineStrong
      ctx.beginPath()
      ctx.moveTo(px(points[i]![0]), py(points[i]![1]))
      ctx.lineTo(px(anti[0]), py(anti[1]))
      ctx.stroke()
    }
    ctx.setLineDash([])
    ctx.globalAlpha = 1
    for (let i = 0; i < points.length; i++) {
      const best = i === 3
      ctx.fillStyle = best ? accent : palette.paper
      ctx.strokeStyle = best ? accent : palette.muted
      ctx.lineWidth = 1.4
      ctx.beginPath()
      ctx.arc(px(points[i]![0]), py(points[i]![1]), best ? 6 : 4.5, 0, two)
      ctx.fill()
      ctx.stroke()
      ctx.fillStyle = palette.subtle
      ctx.font = '8px ui-monospace, monospace'
      ctx.fillText(`A${i + 1}`, px(points[i]![0]) + 7, py(points[i]![1]) - 5)
    }
    ctx.fillStyle = palette.win
    ctx.font = '11px ui-monospace, monospace'
    ctx.fillText('+', px(ideal[0]) - 3, py(ideal[1]) + 4)
    ctx.fillStyle = palette.danger
    ctx.fillText('−', px(anti[0]) - 3, py(anti[1]) + 4)
    const cycle = 8
    const t = (time % cycle) / cycle
    const barX = px(0.04)
    const barY = py(0.44)
    const barW = px(0.34) - px(0.04)
    const sorted = scores.map((score, index) => ({ score, index })).sort((a, b) => b.score - a.score)
    for (let i = 0; i < sorted.length; i++) {
      const item = sorted[i]!
      ctx.fillStyle = palette.paper3
      ctx.globalAlpha = 0.6
      ctx.fillRect(barX, barY + i * 10, barW, 5)
      ctx.globalAlpha = 1
      ctx.fillStyle = item.score > 0.5 ? accent : palette.subtle
      ctx.fillRect(barX, barY + i * 10, barW * Math.min(1, item.score * (0.4 + 0.6 * t)), 5)
      ctx.fillStyle = palette.subtle
      ctx.font = '7px ui-monospace, monospace'
      ctx.fillText(`A${item.index + 1}`, barX - 14, barY + i * 10 + 4.5)
    }
  }
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}

function pseudo(seed: number): number {
  const value = Math.sin(seed * 12.9898) * 43758.5453
  return value - Math.floor(value)
}

function tourProgress(cities: readonly (readonly [number, number])[], tour: number[], progress: number): [number, number] {
  const segments: { from: [number, number]; to: [number, number]; length: number }[] = []
  let total = 0
  for (let i = 0; i < tour.length; i++) {
    const from = cities[tour[i]!]!
    const to = cities[tour[(i + 1) % tour.length]!]!
    const length = Math.hypot(to[0] - from[0], to[1] - from[1])
    segments.push({ from: [from[0], from[1]], to: [to[0], to[1]], length })
    total += length
  }
  let target = progress * total
  for (const segment of segments) {
    if (target <= segment.length) {
      const ratio = segment.length ? target / segment.length : 0
      return [
        segment.from[0] + (segment.to[0] - segment.from[0]) * ratio,
        segment.from[1] + (segment.to[1] - segment.from[1]) * ratio,
      ]
    }
    target -= segment.length
  }
  return segments[segments.length - 1]?.to ?? [0.5, 0.5]
}

watch(
  () => props.algorithmId,
  () => {
    elapsed = 0
    draw(0)
  },
)

onMounted(() => {
  const canvas = document.querySelector(`[data-mini-canvas="${props.algorithmId}"]`)
  if (canvas && 'IntersectionObserver' in window) {
    observer = new IntersectionObserver(
      (entries) => {
        visible = entries.some((entry) => entry.isIntersecting)
        if (visible) start()
        else stop()
      },
      { threshold: 0.05 },
    )
    observer.observe(canvas)
  }
  window.addEventListener('whitebox:theme', onTheme)
  if (reduced) draw(2.4)
  else start()
})

function onTheme(): void {
  if (reduced) draw(2.4)
}

onBeforeUnmount(() => {
  stop()
  observer?.disconnect()
  window.removeEventListener('whitebox:theme', onTheme)
})
</script>

<template>
  <canvas
    :ref="bindCanvas"
    :data-mini-canvas="algorithmId"
    class="mini-canvas h-full w-full"
    role="img"
    :aria-label="`${algorithmId} 的简易动画预览`"
  />
</template>

<style scoped>
.mini-canvas {
  display: block;
  background: var(--color-paper);
}
</style>
