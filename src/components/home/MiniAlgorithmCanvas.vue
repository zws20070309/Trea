<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch, type ComponentPublicInstance } from 'vue'
import { readPalette } from '@/components/viz/palette'
import { buildLandscapeContours, buildLandscapeImage } from '@/components/viz/landscape'
import { useCanvasStage } from '@/components/viz/useCanvasStage'
import { landscapes } from '@/algorithms/sa'
import type { CategoryId } from '@/data/algorithms/types'

type MiniId = 'aco' | 'sa' | 'pso' | 'kmeans' | 'dijkstra' | 'topsis'

const props = defineProps<{ algorithmId: MiniId; category: CategoryId }>()

const palette = readPalette()
const reduced = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

const { bindCanvas, context, size } = useCanvasStage(() => draw(elapsed))
const canvasEl = ref<HTMLCanvasElement | null>(null)
let raf = 0
let elapsed = 0
let last = 0
let running = false
let visible = true
let observer: IntersectionObserver | null = null

const TAU = Math.PI * 2
const STATIC_TIME: Record<MiniId, number> = {
  aco: 4.4,
  sa: 6.6,
  pso: 4.9,
  kmeans: 5.6,
  dijkstra: 7.4,
  topsis: 7.2,
}

interface Plot {
  left: number
  top: number
  width: number
  height: number
  x: (u: number) => number
  y: (v: number) => number
}

interface SceneInfo {
  tag: string
  metric: string
  progress: number
  phase: string
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}

function lerp(from: number, to: number, t: number): number {
  return from + (to - from) * t
}

function smooth(t: number): number {
  const value = clamp(t, 0, 1)
  return value * value * (3 - 2 * value)
}

function pseudo(seed: number): number {
  const value = Math.sin(seed * 12.9898) * 43758.5453
  return value - Math.floor(value)
}

function makePlot(width: number, height: number): Plot {
  const left = 16
  const right = 16
  const top = 30
  const bottom = 28
  return {
    left,
    top,
    width: Math.max(1, width - left - right),
    height: Math.max(1, height - top - bottom),
    x: (u: number) => left + u * (width - left - right),
    y: (v: number) => top + v * (height - top - bottom),
  }
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): void {
  const r = Math.max(0, Math.min(radius, width / 2, height / 2))
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + width, y, x + width, y + height, r)
  ctx.arcTo(x + width, y + height, x, y + height, r)
  ctx.arcTo(x, y + height, x, y, r)
  ctx.arcTo(x, y, x + width, y, r)
  ctx.closePath()
}

function paintStage(ctx: CanvasRenderingContext2D, width: number, height: number, accent: string, dark: boolean): void {
  ctx.clearRect(0, 0, width, height)
  ctx.fillStyle = palette.paper
  ctx.fillRect(0, 0, width, height)

  ctx.fillStyle = accent
  ctx.globalAlpha = dark ? 0.045 : 0.04
  ctx.fillRect(0, 0, width, height)
  ctx.globalAlpha = 1

  ctx.fillStyle = palette.line
  ctx.globalAlpha = dark ? 0.36 : 0.42
  for (let x = 13; x < width; x += 24) {
    for (let y = 13; y < height; y += 24) {
      ctx.beginPath()
      ctx.arc(x, y, 0.6, 0, TAU)
      ctx.fill()
    }
  }
  ctx.globalAlpha = 1

  ctx.strokeStyle = palette.line
  ctx.lineWidth = 1
  ctx.globalAlpha = 0.75
  ctx.beginPath()
  ctx.moveTo(9, 19)
  ctx.lineTo(9, 9)
  ctx.lineTo(19, 9)
  ctx.stroke()
  ctx.beginPath()
  ctx.moveTo(9, height - 19)
  ctx.lineTo(9, height - 9)
  ctx.lineTo(19, height - 9)
  ctx.stroke()
  ctx.globalAlpha = 1
}

function paintHud(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  accent: string,
  info: SceneInfo,
): void {
  ctx.font = '8px ui-monospace, SFMono-Regular, Menlo, monospace'
  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'
  ctx.fillStyle = palette.subtle
  ctx.globalAlpha = 0.95
  ctx.fillText(info.tag, 16, 17)
  ctx.textAlign = 'right'
  ctx.fillText(info.metric, width - 16, 17)
  ctx.textAlign = 'left'

  const active = Math.min(3, Math.floor(info.progress * 4))
  ctx.globalAlpha = 0.9
  const phaseLabel = `${info.phase} 0${active + 1}/04`
  ctx.fillText(phaseLabel, 16, height - 9)
  const labelWidth = ctx.measureText(phaseLabel).width
  const startX = 16 + labelWidth + 9
  for (let index = 0; index < 4; index++) {
    ctx.fillStyle = index <= active ? accent : palette.line
    ctx.globalAlpha = index === active ? 0.95 : 0.55
    ctx.fillRect(startX + index * 13, height - 14, 9, 2)
  }
  ctx.globalAlpha = 0.45
  ctx.fillStyle = palette.line
  ctx.fillRect(startX, height - 9, Math.max(0, width - 16 - startX), 1)
  ctx.fillStyle = accent
  ctx.globalAlpha = 0.9
  ctx.fillRect(startX, height - 9, Math.max(0, width - 16 - startX) * info.progress, 1)
  ctx.globalAlpha = 1
}

/* ---------------------------------- ACO ---------------------------------- */

type Point2 = readonly [number, number]

const ACO_CITIES: Point2[] = [
  [0.08, 0.62],
  [0.16, 0.28],
  [0.25, 0.8],
  [0.31, 0.44],
  [0.39, 0.16],
  [0.45, 0.62],
  [0.52, 0.34],
  [0.58, 0.82],
  [0.66, 0.52],
  [0.72, 0.2],
  [0.79, 0.72],
  [0.86, 0.36],
  [0.93, 0.62],
]

function nearestTour(cities: Point2[]): number[] {
  const visited = new Set<number>([0])
  const tour = [0]
  let current = 0
  while (tour.length < cities.length) {
    let next = -1
    let best = Infinity
    for (let index = 0; index < cities.length; index++) {
      if (visited.has(index)) continue
      const from = cities[current]!
      const to = cities[index]!
      const distance = Math.hypot(to[0] - from[0], to[1] - from[1])
      if (distance < best) {
        best = distance
        next = index
      }
    }
    if (next < 0) break
    visited.add(next)
    tour.push(next)
    current = next
  }
  return tour
}

function improveTour(cities: Point2[], tour: number[]): number[] {
  const next = [...tour]
  const distance = (a: number, b: number) => {
    const from = cities[a]!
    const to = cities[b]!
    return Math.hypot(to[0] - from[0], to[1] - from[1])
  }
  for (let pass = 0; pass < 32; pass++) {
    let improved = false
    for (let i = 1; i < next.length - 1; i++) {
      for (let j = i + 1; j < next.length; j++) {
        const a = next[i - 1]!
        const b = next[i]!
        const c = next[j]!
        const d = next[(j + 1) % next.length]!
        if (a === d) continue
        const delta = distance(a, c) + distance(b, d) - distance(a, b) - distance(c, d)
        if (delta < -1e-9) {
          let left = i
          let right = j
          while (left < right) {
            const swap = next[left]!
            next[left] = next[right]!
            next[right] = swap
            left++
            right--
          }
          improved = true
        }
      }
    }
    if (!improved) break
  }
  return next
}

const ACO_TOUR = improveTour(ACO_CITIES, nearestTour(ACO_CITIES))

interface TourSegment {
  ax: number
  ay: number
  bx: number
  by: number
  length: number
  start: number
}

const ACO_SEGMENTS: TourSegment[] = (() => {
  const segments: TourSegment[] = []
  let total = 0
  for (let index = 0; index < ACO_TOUR.length; index++) {
    const from = ACO_CITIES[ACO_TOUR[index]!]!
    const to = ACO_CITIES[ACO_TOUR[(index + 1) % ACO_TOUR.length]!]!
    const length = Math.hypot(to[0] - from[0], to[1] - from[1])
    segments.push({ ax: from[0], ay: from[1], bx: to[0], by: to[1], length, start: total })
    total += length
  }
  return segments
})()

const ACO_TOTAL = ACO_SEGMENTS.reduce((sum, segment) => sum + segment.length, 0)

function tourPoint(progress: number): { x: number; y: number; angle: number } {
  const wrapped = ((progress % 1) + 1) % 1
  const target = wrapped * ACO_TOTAL
  for (const segment of ACO_SEGMENTS) {
    if (target <= segment.start + segment.length) {
      const ratio = segment.length ? (target - segment.start) / segment.length : 0
      return {
        x: lerp(segment.ax, segment.bx, ratio),
        y: lerp(segment.ay, segment.by, ratio),
        angle: Math.atan2(segment.by - segment.ay, segment.bx - segment.ax),
      }
    }
  }
  const last = ACO_SEGMENTS[ACO_SEGMENTS.length - 1]!
  return { x: last.bx, y: last.by, angle: Math.atan2(last.by - last.ay, last.bx - last.ax) }
}

function drawAco(ctx: CanvasRenderingContext2D, plot: Plot, time: number, accent: string): SceneInfo {
  const progress = (time % 9) / 9
  const point = (index: number) => ({ x: plot.x(ACO_CITIES[index]![0]), y: plot.y(ACO_CITIES[index]![1]) })

  // 候选边网：给城市一个“可被选择的图”的上下文。
  ctx.strokeStyle = palette.line
  ctx.lineWidth = 0.7
  for (let a = 0; a < ACO_CITIES.length; a++) {
    for (let b = a + 1; b < ACO_CITIES.length; b++) {
      if ((a * 3 + b) % 5 !== 0) continue
      const from = point(a)
      const to = point(b)
      ctx.globalAlpha = 0.22
      ctx.beginPath()
      ctx.moveTo(from.x, from.y)
      ctx.lineTo(to.x, to.y)
      ctx.stroke()
    }
  }
  ctx.globalAlpha = 1

  // 信息素：宽而淡的外晕 + 细而实的内芯。
  for (let index = 0; index < ACO_SEGMENTS.length; index++) {
    const from = point(ACO_TOUR[index]!)
    const to = point(ACO_TOUR[(index + 1) % ACO_TOUR.length]!)
    const shimmer = 0.55 + 0.45 * Math.sin(time * 1.6 + index * 0.8)
    ctx.strokeStyle = accent
    ctx.lineCap = 'round'
    ctx.globalAlpha = 0.06 + shimmer * 0.05
    ctx.lineWidth = 7
    ctx.beginPath()
    ctx.moveTo(from.x, from.y)
    ctx.lineTo(to.x, to.y)
    ctx.stroke()
    ctx.globalAlpha = 0.16 + shimmer * 0.12
    ctx.lineWidth = 1.8
    ctx.stroke()
  }
  ctx.globalAlpha = 1

  // 当前最优回路
  ctx.strokeStyle = palette.ink
  ctx.lineWidth = 1.1
  ctx.globalAlpha = 0.5
  ctx.beginPath()
  ACO_TOUR.forEach((cityIndex, order) => {
    const city = point(cityIndex)
    if (order === 0) ctx.moveTo(city.x, city.y)
    else ctx.lineTo(city.x, city.y)
  })
  ctx.closePath()
  ctx.stroke()
  ctx.globalAlpha = 1

  // 三只蚂蚁沿回路移动，留下渐隐的轨迹。
  for (let ant = 0; ant < 3; ant++) {
    const head = (progress + ant / 3) % 1
    const trail = 9
    for (let step = 0; step < trail; step++) {
      const from = tourPoint(head - (step + 1) * 0.004)
      const to = tourPoint(head - step * 0.004)
      ctx.strokeStyle = accent
      ctx.globalAlpha = 0.34 * (1 - step / trail)
      ctx.lineWidth = 2.4 * (1 - step / trail) + 0.4
      ctx.beginPath()
      ctx.moveTo(plot.x(from.x), plot.y(from.y))
      ctx.lineTo(plot.x(to.x), plot.y(to.y))
      ctx.stroke()
    }
    const current = tourPoint(head)
    const x = plot.x(current.x)
    const y = plot.y(current.y)
    ctx.globalAlpha = 1
    ctx.fillStyle = accent
    ctx.beginPath()
    ctx.arc(x, y, 4.2, 0, TAU)
    ctx.fill()
    ctx.strokeStyle = palette.paper
    ctx.lineWidth = 1.4
    ctx.stroke()
    ctx.fillStyle = palette.paper
    ctx.beginPath()
    ctx.arc(x, y, 1.5, 0, TAU)
    ctx.fill()
  }

  // 城市
  for (let index = 0; index < ACO_CITIES.length; index++) {
    const city = point(index)
    const start = index === 0
    ctx.fillStyle = accent
    ctx.globalAlpha = start ? 0.16 : 0.08
    ctx.beginPath()
    ctx.arc(city.x, city.y, start ? 8 : 6, 0, TAU)
    ctx.fill()
    ctx.globalAlpha = 1
    ctx.fillStyle = start ? palette.brand : palette.ink
    ctx.beginPath()
    ctx.arc(city.x, city.y, start ? 4 : 2.8, 0, TAU)
    ctx.fill()
    ctx.strokeStyle = palette.paper
    ctx.lineWidth = 1.1
    ctx.stroke()
  }
  const origin = point(0)
  ctx.fillStyle = palette.muted
  ctx.font = '7px ui-monospace, monospace'
  ctx.fillText('S', origin.x + 7, origin.y - 6)

  return {
    tag: 'ACO · PHEROMONE',
    metric: `TOUR ${(3.06 + 0.02 * Math.sin(time * 0.8)).toFixed(3)}`,
    progress,
    phase: 'SWARM',
  }
}

/* ----------------------------------- SA ----------------------------------- */

const SA_LANDSCAPE = landscapes.find((item) => item.id === 'rastrigin') ?? landscapes[0]!

const SA_POINTS: Point2[] = (() => {
  const points: Point2[] = []
  let x = 0.82
  let y = 0.74
  for (let index = 0; index < 54; index++) {
    const temperature = 1 - index / 54
    const step = 0.085 * temperature + 0.008
    x += (pseudo(index * 1.73 + 3.1) - 0.5) * step * 2 + (0.47 - x) * 0.055
    y += (pseudo(index * 2.37 + 5.7) - 0.5) * step * 2 + (0.5 - y) * 0.055
    points.push([clamp(x, 0.08, 0.92), clamp(y, 0.08, 0.92)])
  }
  return points
})()

const SA_ENERGY = SA_POINTS.map(([x, y]) =>
  SA_LANDSCAPE.evaluate((x * 2 - 1) * SA_LANDSCAPE.domain, (y * 2 - 1) * SA_LANDSCAPE.domain),
)
let SA_BEST_INDEX = 0
for (let index = 1; index < SA_ENERGY.length; index++) {
  if (SA_ENERGY[index]! < SA_ENERGY[SA_BEST_INDEX]!) SA_BEST_INDEX = index
}
const SA_BEST = SA_POINTS[SA_BEST_INDEX]!

interface TerrainCache {
  key: string
  heat: HTMLCanvasElement
  contours: HTMLCanvasElement
}

let terrain: TerrainCache | null = null

function terrainFor(kind: 'sa' | 'pso', plot: Plot, dark: boolean): TerrainCache {
  const key = `${kind}-${Math.round(plot.width)}x${Math.round(plot.height)}-${dark}`
  if (terrain?.key === key) return terrain
  const config =
    kind === 'sa'
      ? { evaluate: SA_LANDSCAPE.evaluate, domain: SA_LANDSCAPE.domain }
      : {
          evaluate: (x: number, y: number) => {
            const bowl = (x * x + y * y) * 0.45
            const ridge = 0.2 * Math.sin(2.4 * x + 0.6) * Math.cos(2.2 * y - 0.3)
            const ripple = 0.1 * Math.sin(5.4 * x) * Math.sin(5.4 * y)
            return bowl + ridge + ripple
          },
          domain: 2.6,
        }
  terrain = {
    key,
    heat: buildLandscapeImage(
      config.evaluate,
      config.domain,
      plot.width,
      plot.height,
      palette.category.optimization,
      palette.paper,
    ),
    contours: buildLandscapeContours(config.evaluate, config.domain, plot.width, plot.height, palette.ink),
  }
  return terrain
}

function drawSa(ctx: CanvasRenderingContext2D, plot: Plot, time: number, accent: string, dark: boolean): SceneInfo {
  const progress = (time % 11) / 11
  const cache = terrainFor('sa', plot, dark)
  ctx.drawImage(cache.heat, plot.left, plot.top, plot.width, plot.height)
  ctx.globalAlpha = 0.46
  ctx.drawImage(cache.contours, plot.left, plot.top, plot.width, plot.height)
  ctx.globalAlpha = 1

  // 完整轨迹：细线提示搜索过程。
  ctx.strokeStyle = palette.lineStrong
  ctx.lineWidth = 0.8
  ctx.globalAlpha = 0.32
  ctx.beginPath()
  SA_POINTS.forEach(([x, y], index) => {
    if (index === 0) ctx.moveTo(plot.x(x), plot.y(y))
    else ctx.lineTo(plot.x(x), plot.y(y))
  })
  ctx.stroke()
  ctx.globalAlpha = 1

  const front = progress * (SA_POINTS.length - 1)
  const whole = Math.floor(front)
  const ratio = front - whole
  for (let index = 0; index < whole; index++) {
    const from = SA_POINTS[index]!
    const to = SA_POINTS[index + 1]!
    const uphill = SA_ENERGY[index + 1]! > SA_ENERGY[index]!
    ctx.strokeStyle = uphill ? palette.equiv : accent
    ctx.globalAlpha = 0.32 + 0.56 * (index / (SA_POINTS.length - 1))
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(plot.x(from[0]), plot.y(from[1]))
    ctx.lineTo(plot.x(to[0]), plot.y(to[1]))
    ctx.stroke()
  }
  if (whole < SA_POINTS.length - 1) {
    const from = SA_POINTS[whole]!
    const to = SA_POINTS[whole + 1]!
    const currentX = lerp(from[0], to[0], ratio)
    const currentY = lerp(from[1], to[1], ratio)
    ctx.strokeStyle = accent
    ctx.globalAlpha = 0.75
    ctx.lineWidth = 1.8
    ctx.beginPath()
    ctx.moveTo(plot.x(from[0]), plot.y(from[1]))
    ctx.lineTo(plot.x(currentX), plot.y(currentY))
    ctx.stroke()

    const x = plot.x(currentX)
    const y = plot.y(currentY)
    const pulse = 7 + Math.sin(time * 4) * 1.8
    ctx.globalAlpha = 0.3
    ctx.strokeStyle = accent
    ctx.lineWidth = 1.3
    ctx.beginPath()
    ctx.arc(x, y, pulse + 3, 0, TAU)
    ctx.stroke()
    ctx.globalAlpha = 0.2
    ctx.fillStyle = accent
    ctx.beginPath()
    ctx.arc(x, y, pulse, 0, TAU)
    ctx.fill()
    ctx.globalAlpha = 1
    ctx.fillStyle = accent
    ctx.beginPath()
    ctx.arc(x, y, 4.2, 0, TAU)
    ctx.fill()
    ctx.strokeStyle = palette.paper
    ctx.lineWidth = 1.4
    ctx.stroke()
  }

  // 历史最优
  const bestX = plot.x(SA_BEST[0])
  const bestY = plot.y(SA_BEST[1])
  ctx.save()
  ctx.translate(bestX, bestY)
  ctx.rotate(Math.PI / 4)
  ctx.fillStyle = palette.win
  ctx.fillRect(-3.6, -3.6, 7.2, 7.2)
  ctx.strokeStyle = palette.paper
  ctx.lineWidth = 1.2
  ctx.strokeRect(-3.6, -3.6, 7.2, 7.2)
  ctx.restore()
  ctx.fillStyle = palette.subtle
  ctx.font = '7px ui-monospace, monospace'
  ctx.fillText('x*', bestX + 6, bestY - 6)

  // 温度计
  const temperature = Math.exp(-3.2 * progress)
  const gaugeX = plot.left + plot.width - 7
  const gaugeTop = plot.top + 8
  const gaugeHeight = plot.height * 0.46
  ctx.fillStyle = palette.line
  ctx.globalAlpha = 0.7
  roundRectPath(ctx, gaugeX - 1.5, gaugeTop, 3, gaugeHeight, 1.5)
  ctx.fill()
  ctx.fillStyle = accent
  ctx.globalAlpha = 0.9
  roundRectPath(ctx, gaugeX - 1.5, gaugeTop + gaugeHeight * (1 - temperature), 3, gaugeHeight * temperature, 1.5)
  ctx.fill()
  ctx.globalAlpha = 1

  return {
    tag: 'SA · TEMPERATURE',
    metric: `T ${temperature.toFixed(2)} · E ${SA_ENERGY[SA_BEST_INDEX]!.toFixed(1)}`,
    progress,
    phase: 'COOL',
  }
}

/* ---------------------------------- PSO ---------------------------------- */

const PSO_BEST: Point2 = [0.47, 0.5]

function drawPso(ctx: CanvasRenderingContext2D, plot: Plot, time: number, accent: string, dark: boolean): SceneInfo {
  const progress = (time % 9.5) / 9.5
  const cache = terrainFor('pso', plot, dark)
  ctx.drawImage(cache.heat, plot.left, plot.top, plot.width, plot.height)
  ctx.globalAlpha = 0.55
  ctx.drawImage(cache.contours, plot.left, plot.top, plot.width, plot.height)
  ctx.globalAlpha = 1

  const bestX = plot.x(PSO_BEST[0])
  const bestY = plot.y(PSO_BEST[1])
  const shrink = 1 - 0.72 * smooth(progress)

  // 个体历史最优：稀疏的空心点，给群体一个“记忆层”。
  for (let index = 0; index < 18; index++) {
    const angle = (index / 18) * TAU + pseudo(index + 2)
    const radius = 0.16 + pseudo(index + 7) * 0.24
    ctx.strokeStyle = palette.series[0] ?? accent
    ctx.globalAlpha = 0.22
    ctx.lineWidth = 0.8
    ctx.beginPath()
    ctx.arc(plot.x(PSO_BEST[0] + Math.cos(angle) * radius), plot.y(PSO_BEST[1] + Math.sin(angle) * radius * 0.8), 1.6, 0, TAU)
    ctx.stroke()
  }

  for (let index = 0; index < 34; index++) {
    const seed = index + 1
    const baseAngle = (index / 34) * TAU + pseudo(seed * 3.1) * 0.9
    const baseRadius = 0.1 + pseudo(seed * 5.7) * 0.3
    const phase = pseudo(seed * 8.3) * TAU
    const spin = 0.42 + pseudo(seed * 2.9) * 0.34
    const positionAt = (offset: number) => {
      const angle = baseAngle + (time + offset) * spin * (1 - progress * 0.45)
      const radius = baseRadius * shrink * (0.76 + 0.24 * Math.sin(time * 1.3 + phase))
      return {
        x: clamp(PSO_BEST[0] + Math.cos(angle) * radius * 1.12, 0.05, 0.95),
        y: clamp(PSO_BEST[1] + Math.sin(angle) * radius * 0.86, 0.06, 0.94),
      }
    }
    const current = positionAt(0)

    // 运动拖尾
    for (let step = 1; step <= 5; step++) {
      const previous = positionAt(-step * 0.055)
      ctx.strokeStyle = accent
      ctx.globalAlpha = 0.3 * (1 - step / 6)
      ctx.lineWidth = 2.8 * (1 - step / 6)
      ctx.beginPath()
      ctx.moveTo(plot.x(previous.x), plot.y(previous.y))
      ctx.lineTo(
        plot.x(step === 1 ? current.x : positionAt(-(step - 1) * 0.055).x),
        plot.y(step === 1 ? current.y : positionAt(-(step - 1) * 0.055).y),
      )
      ctx.stroke()
    }

    // 速度方向
    const next = positionAt(0.055)
    ctx.strokeStyle = palette.series[1] ?? accent
    ctx.globalAlpha = 0.5
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(plot.x(current.x), plot.y(current.y))
    ctx.lineTo(plot.x(next.x), plot.y(next.y))
    ctx.stroke()

    const dotX = plot.x(current.x)
    const dotY = plot.y(current.y)
    ctx.globalAlpha = 0.16
    ctx.fillStyle = accent
    ctx.beginPath()
    ctx.arc(dotX, dotY, 4.5, 0, TAU)
    ctx.fill()
    ctx.globalAlpha = 0.95
    ctx.fillStyle = index % 7 === 0 ? (palette.series[1] ?? accent) : accent
    ctx.beginPath()
    ctx.arc(dotX, dotY, 2.5, 0, TAU)
    ctx.fill()
    ctx.strokeStyle = palette.paper
    ctx.lineWidth = 0.7
    ctx.stroke()
  }

  const glow = ctx.createRadialGradient(bestX, bestY, 1, bestX, bestY, 24)
  glow.addColorStop(0, palette.win)
  glow.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.globalAlpha = 0.14
  ctx.fillStyle = glow
  ctx.beginPath()
  ctx.arc(bestX, bestY, 24, 0, TAU)
  ctx.fill()
  ctx.globalAlpha = 1

  const pulse = 8 + Math.sin(time * 3.2) * 1.8
  ctx.strokeStyle = palette.win
  ctx.globalAlpha = 0.28
  ctx.lineWidth = 1.2
  ctx.beginPath()
  ctx.arc(bestX, bestY, pulse, 0, TAU)
  ctx.stroke()
  ctx.globalAlpha = 1
  ctx.save()
  ctx.translate(bestX, bestY)
  ctx.rotate(Math.PI / 4)
  ctx.fillStyle = palette.win
  ctx.fillRect(-4.6, -4.6, 9.2, 9.2)
  ctx.strokeStyle = palette.paper
  ctx.lineWidth = 1.4
  ctx.strokeRect(-4.6, -4.6, 9.2, 9.2)
  ctx.restore()
  ctx.fillStyle = palette.subtle
  ctx.font = '7px ui-monospace, monospace'
  ctx.fillText('g best', bestX + 8, bestY - 7)

  return {
    tag: 'PSO · SWARM',
    metric: `gBEST ${(0.004 + 0.02 * (1 - progress)).toFixed(3)} · ITER ${Math.floor(progress * 40)}`,
    progress,
    phase: 'FLY',
  }
}

/* --------------------------------- K-MEANS -------------------------------- */

const KMEANS_CENTERS: Point2[] = [
  [0.27, 0.32],
  [0.71, 0.34],
  [0.48, 0.76],
]
const KMEANS_STARTS: Point2[] = [
  [0.18, 0.66],
  [0.82, 0.62],
  [0.62, 0.14],
]
const KMEANS_POINTS: Point2[] = (() => {
  const points: Point2[] = []
  for (let cluster = 0; cluster < 3; cluster++) {
    for (let index = 0; index < 18; index++) {
      const angle = pseudo(cluster * 31 + index * 1.7) * TAU
      const radius = 0.035 + pseudo(cluster * 17 + index * 2.3) * 0.13
      const center = KMEANS_CENTERS[cluster]!
      points.push([
        clamp(center[0] + Math.cos(angle) * radius * 1.2, 0.05, 0.95),
        clamp(center[1] + Math.sin(angle) * radius * 0.9, 0.05, 0.95),
      ])
    }
  }
  return points
})()

function drawKmeans(ctx: CanvasRenderingContext2D, plot: Plot, time: number, accent: string): SceneInfo {
  const progress = (time % 8.5) / 8.5
  const eased = smooth(progress)
  const iteration = Math.min(3, Math.floor(progress * 4))
  const colors = [
    palette.category.clustering,
    palette.category.prediction,
    palette.category.evaluation,
  ]
  const centroids = KMEANS_CENTERS.map((center, index) => {
    const start = KMEANS_STARTS[index]!
    return [lerp(start[0], center[0], eased), lerp(start[1], center[1], eased)] as Point2
  })

  // 软簇底：比虚线椭圆更像密度分布
  for (let cluster = 0; cluster < 3; cluster++) {
    const center = centroids[cluster]!
    const cx = plot.x(center[0])
    const cy = plot.y(center[1])
    const radius = Math.min(plot.width, plot.height) * (0.23 - 0.04 * cluster)
    const gradient = ctx.createRadialGradient(cx, cy, 2, cx, cy, radius)
    gradient.addColorStop(0, colors[cluster] ?? accent)
    gradient.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.globalAlpha = 0.13
    ctx.fillStyle = gradient
    ctx.beginPath()
    ctx.arc(cx, cy, radius, 0, TAU)
    ctx.fill()
  }
  ctx.globalAlpha = 1

  // 归属连线
  for (let index = 0; index < KMEANS_POINTS.length; index += 4) {
    const point = KMEANS_POINTS[index]!
    let nearest = 0
    let best = Infinity
    for (let cluster = 0; cluster < centroids.length; cluster++) {
      const center = centroids[cluster]!
      const distance = Math.hypot(point[0] - center[0], point[1] - center[1])
      if (distance < best) {
        best = distance
        nearest = cluster
      }
    }
    const center = centroids[nearest]!
    ctx.strokeStyle = colors[nearest] ?? accent
    ctx.globalAlpha = 0.15
    ctx.lineWidth = 0.7
    ctx.beginPath()
    ctx.moveTo(plot.x(point[0]), plot.y(point[1]))
    ctx.lineTo(plot.x(center[0]), plot.y(center[1]))
    ctx.stroke()
  }
  ctx.globalAlpha = 1

  // 样本点
  for (const point of KMEANS_POINTS) {
    let nearest = 0
    let best = Infinity
    for (let cluster = 0; cluster < centroids.length; cluster++) {
      const center = centroids[cluster]!
      const distance = Math.hypot(point[0] - center[0], point[1] - center[1])
      if (distance < best) {
        best = distance
        nearest = cluster
      }
    }
    ctx.fillStyle = colors[nearest] ?? accent
    ctx.globalAlpha = 0.82
    ctx.beginPath()
    ctx.arc(plot.x(point[0]), plot.y(point[1]), 2.2, 0, TAU)
    ctx.fill()
    ctx.strokeStyle = palette.paper
    ctx.lineWidth = 0.6
    ctx.stroke()
  }
  ctx.globalAlpha = 1

  // 质心
  centroids.forEach((center, cluster) => {
    const x = plot.x(center[0])
    const y = plot.y(center[1])
    const color = colors[cluster] ?? accent
    const pulse = 8 + Math.sin(time * 2.4 + cluster) * 1.2
    ctx.strokeStyle = color
    ctx.globalAlpha = 0.22
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.arc(x, y, pulse + 2, 0, TAU)
    ctx.stroke()
    ctx.globalAlpha = 1
    ctx.fillStyle = palette.paper
    ctx.beginPath()
    ctx.arc(x, y, 7, 0, TAU)
    ctx.fill()
    ctx.strokeStyle = color
    ctx.lineWidth = 2
    ctx.stroke()
    ctx.beginPath()
    ctx.moveTo(x - 3.6, y)
    ctx.lineTo(x + 3.6, y)
    ctx.moveTo(x, y - 3.6)
    ctx.lineTo(x, y + 3.6)
    ctx.stroke()
    ctx.fillStyle = palette.subtle
    ctx.font = '7px ui-monospace, monospace'
    ctx.fillText(`μ${cluster + 1}`, x + 8, y - 7)
  })

  return {
    tag: 'K-MEANS · ASSIGN',
    metric: `ITER ${iteration + 1}/4 · k=3`,
    progress,
    phase: 'ASSIGN',
  }
}

/* -------------------------------- DIJKSTRA -------------------------------- */

const DIJKSTRA_NODES: Record<string, Point2> = {
  S: [0.07, 0.55],
  A: [0.24, 0.2],
  B: [0.26, 0.82],
  C: [0.46, 0.16],
  D: [0.47, 0.55],
  E: [0.44, 0.86],
  F: [0.68, 0.34],
  T: [0.91, 0.58],
}

const DIJKSTRA_EDGES: { a: string; b: string; weight: number }[] = [
  { a: 'S', b: 'A', weight: 4 },
  { a: 'S', b: 'B', weight: 2 },
  { a: 'A', b: 'D', weight: 5 },
  { a: 'B', b: 'D', weight: 4 },
  { a: 'C', b: 'D', weight: 2 },
  { a: 'C', b: 'F', weight: 3 },
  { a: 'D', b: 'F', weight: 2 },
  { a: 'D', b: 'E', weight: 3 },
  { a: 'E', b: 'T', weight: 5 },
  { a: 'F', b: 'T', weight: 6 },
]

const DIJKSTRA_ORDER = ['S', 'B', 'A', 'D', 'C', 'F', 'E', 'T']
const DIJKSTRA_AT = [0.02, 0.12, 0.22, 0.34, 0.46, 0.56, 0.68, 0.8]
const DIJKSTRA_DISTANCE: Record<string, number> = { S: 0, B: 2, A: 4, D: 6, C: 8, F: 8, E: 9, T: 14 }
const DIJKSTRA_PATH = ['S', 'B', 'D', 'F', 'T']

interface Curve {
  ax: number
  ay: number
  cx: number
  cy: number
  bx: number
  by: number
}

function curveOf(edge: { a: string; b: string }, plot: Plot): Curve {
  const from = DIJKSTRA_NODES[edge.a]!
  const to = DIJKSTRA_NODES[edge.b]!
  const ax = plot.x(from[0])
  const ay = plot.y(from[1])
  const bx = plot.x(to[0])
  const by = plot.y(to[1])
  const dx = bx - ax
  const dy = by - ay
  const length = Math.hypot(dx, dy) || 1
  return {
    ax,
    ay,
    bx,
    by,
    cx: (ax + bx) / 2 - (dy / length) * 9,
    cy: (ay + by) / 2 + (dx / length) * 9,
  }
}

function quadraticPoint(curve: Curve, t: number): { x: number; y: number } {
  const inverse = 1 - t
  return {
    x: inverse * inverse * curve.ax + 2 * inverse * t * curve.cx + t * t * curve.bx,
    y: inverse * inverse * curve.ay + 2 * inverse * t * curve.cy + t * t * curve.by,
  }
}

function drawDijkstra(ctx: CanvasRenderingContext2D, plot: Plot, time: number, accent: string): SceneInfo {
  const progress = (time % 10.5) / 10.5
  const curves = DIJKSTRA_EDGES.map((edge) => curveOf(edge, plot))
  const settled = DIJKSTRA_AT.filter((at) => progress >= at).length

  // 外扩波前
  const origin = DIJKSTRA_NODES.S!
  const maxRadius = Math.max(plot.width, plot.height) * 1.2
  for (let ring = 0; ring < 3; ring++) {
    const ratio = ((progress * 1.35 + ring / 3) % 1)
    const radius = ratio * maxRadius
    ctx.strokeStyle = accent
    ctx.globalAlpha = 0.13 * (1 - ratio)
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.arc(plot.x(origin[0]), plot.y(origin[1]), radius, 0, TAU)
    ctx.stroke()
  }
  ctx.globalAlpha = 1

  // 边
  curves.forEach((curve, index) => {
    ctx.strokeStyle = palette.lineStrong
    ctx.globalAlpha = 0.72
    ctx.lineWidth = 1.1
    ctx.beginPath()
    ctx.moveTo(curve.ax, curve.ay)
    ctx.quadraticCurveTo(curve.cx, curve.cy, curve.bx, curve.by)
    ctx.stroke()

    const edge = DIJKSTRA_EDGES[index]!
    const middle = quadraticPoint(curve, 0.5)
    const label = String(edge.weight)
    ctx.font = '7px ui-monospace, monospace'
    const width = ctx.measureText(label).width + 7
    ctx.fillStyle = palette.paper
    ctx.globalAlpha = 0.94
    roundRectPath(ctx, middle.x - width / 2, middle.y - 4.5, width, 9, 3)
    ctx.fill()
    ctx.strokeStyle = palette.line
    ctx.globalAlpha = 0.7
    ctx.lineWidth = 0.7
    ctx.stroke()
    ctx.fillStyle = palette.subtle
    ctx.globalAlpha = 0.95
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(label, middle.x, middle.y + 0.5)
  })
  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'
  ctx.globalAlpha = 1

  // 已确定节点
  DIJKSTRA_ORDER.forEach((name, index) => {
    const node = DIJKSTRA_NODES[name]!
    const x = plot.x(node[0])
    const y = plot.y(node[1])
    const isSettled = progress >= (DIJKSTRA_AT[index] ?? 1)
    const isSource = name === 'S'
    if (isSettled) {
      const since = progress - (DIJKSTRA_AT[index] ?? 0)
      if (since < 0.08) {
        ctx.strokeStyle = accent
        ctx.globalAlpha = 0.5 * (1 - since / 0.08)
        ctx.lineWidth = 1
        ctx.beginPath()
        ctx.arc(x, y, 10 + since * 90, 0, TAU)
        ctx.stroke()
        ctx.globalAlpha = 1
      }
    }
    ctx.fillStyle = isSettled ? accent : palette.paper
    ctx.strokeStyle = isSettled ? accent : palette.lineStrong
    ctx.globalAlpha = 1
    ctx.lineWidth = 1.4
    ctx.beginPath()
    ctx.arc(x, y, 9.5, 0, TAU)
    ctx.fill()
    ctx.stroke()
    if (isSource) {
      ctx.strokeStyle = palette.paper
      ctx.globalAlpha = 0.7
      ctx.lineWidth = 0.8
      ctx.beginPath()
      ctx.arc(x, y, 5.5, 0, TAU)
      ctx.stroke()
      ctx.globalAlpha = 1
    }
    ctx.fillStyle = isSettled ? palette.paper : palette.muted
    ctx.font = '8px ui-monospace, monospace'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(name, x, y + 0.5)
    ctx.fillStyle = isSettled ? accent : palette.subtle
    ctx.globalAlpha = isSettled ? 0.9 : 0.55
    ctx.font = '7px ui-monospace, monospace'
    ctx.fillText(isSettled ? String(DIJKSTRA_DISTANCE[name] ?? '∞') : '∞', x, y - 13)
    ctx.globalAlpha = 1
  })
  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'

  // 最短路径逐步点亮
  const reveal = clamp((progress - 0.56) / 0.3, 0, 1)
  if (reveal > 0) {
    const parts = DIJKSTRA_PATH.length - 1
    const drawn = reveal * parts
    const segments = DIJKSTRA_PATH.slice(0, -1).map((from, index) => {
      const to = DIJKSTRA_PATH[index + 1]!
      const edge = DIJKSTRA_EDGES.find((item) => (item.a === from && item.b === to) || (item.a === to && item.b === from))
      return edge ? curveOf(edge, plot) : null
    })
    for (let index = 0; index < segments.length; index++) {
      const curve = segments[index]
      if (!curve) continue
      const amount = clamp(drawn - index, 0, 1)
      if (amount <= 0) continue
      const end = quadraticPoint(curve, amount)
      const controlX = amount < 1 ? lerp(curve.ax, curve.cx, amount) : curve.cx
      const controlY = amount < 1 ? lerp(curve.ay, curve.cy, amount) : curve.cy
      ctx.strokeStyle = accent
      ctx.lineCap = 'round'
      ctx.globalAlpha = 0.18
      ctx.lineWidth = 5
      ctx.beginPath()
      ctx.moveTo(curve.ax, curve.ay)
      ctx.quadraticCurveTo(controlX, controlY, end.x, end.y)
      ctx.stroke()
      ctx.globalAlpha = 0.95
      ctx.lineWidth = 1.7
      ctx.stroke()
      if (index === Math.min(segments.length - 1, Math.floor(drawn)) && amount < 1) {
        ctx.fillStyle = accent
        ctx.beginPath()
        ctx.arc(end.x, end.y, 3, 0, TAU)
        ctx.fill()
        ctx.strokeStyle = palette.paper
        ctx.lineWidth = 1
        ctx.stroke()
      }
    }
    ctx.globalAlpha = 1
  }

  return {
    tag: 'DIJKSTRA · SHORTEST',
    metric: `d(T) 14 · settled ${settled}/8`,
    progress,
    phase: 'EXPAND',
  }
}

/* --------------------------------- TOPSIS --------------------------------- */

interface Alternative {
  name: string
  values: readonly [number, number, number]
  score: number
}

const TOPSIS_ALTS: Alternative[] = [
  { name: 'A1', values: [0.55, 0.82, 0.48], score: 0.52 },
  { name: 'A2', values: [0.68, 0.44, 0.72], score: 0.61 },
  { name: 'A3', values: [0.86, 0.76, 0.66], score: 0.78 },
  { name: 'A4', values: [0.42, 0.58, 0.88], score: 0.57 },
  { name: 'A5', values: [0.74, 0.3, 0.36], score: 0.46 },
]

function drawTopsis(ctx: CanvasRenderingContext2D, plot: Plot, time: number, accent: string): SceneInfo {
  const progress = (time % 9.5) / 9.5
  const top = 0.12
  const bottom = 0.86
  const axes = [0.09, 0.28, 0.47].map((u) => plot.x(u))
  const vertical = (value: number) => plot.y(bottom - (bottom - top) * value)

  axes.forEach((x, index) => {
    ctx.strokeStyle = palette.lineStrong
    ctx.globalAlpha = 0.6
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(x, plot.y(top))
    ctx.lineTo(x, plot.y(bottom))
    ctx.stroke()
    for (let tick = 0; tick <= 3; tick++) {
      const y = plot.y(top + ((bottom - top) * tick) / 3)
      ctx.beginPath()
      ctx.moveTo(x - 3, y)
      ctx.lineTo(x + 3, y)
      ctx.stroke()
    }
    ctx.fillStyle = palette.subtle
    ctx.globalAlpha = 0.9
    ctx.font = '7px ui-monospace, monospace'
    ctx.textAlign = 'center'
    ctx.fillText(`C${index + 1}`, x, plot.y(bottom) + 12)
  })
  ctx.textAlign = 'left'
  ctx.globalAlpha = 1

  // 理想解 / 负理想解
  ctx.setLineDash([3, 3])
  ctx.strokeStyle = palette.win
  ctx.globalAlpha = 0.45
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(axes[0]!, plot.y(top))
  ctx.lineTo(axes[axes.length - 1]!, plot.y(top))
  ctx.stroke()
  ctx.strokeStyle = palette.danger
  ctx.globalAlpha = 0.4
  ctx.beginPath()
  ctx.moveTo(axes[0]!, plot.y(bottom))
  ctx.lineTo(axes[axes.length - 1]!, plot.y(bottom))
  ctx.stroke()
  ctx.setLineDash([])
  ctx.globalAlpha = 0.9
  ctx.font = '7px ui-monospace, monospace'
  ctx.fillStyle = palette.win
  ctx.fillText('A+', plot.x(0.02), plot.y(top) + 3)
  ctx.fillStyle = palette.danger
  ctx.fillText('A−', plot.x(0.02), plot.y(bottom) + 3)
  ctx.globalAlpha = 1

  // 方案折线逐个淡入
  TOPSIS_ALTS.forEach((alternative, index) => {
    const start = 0.02 + index * 0.07
    const reveal = smooth(clamp((progress - start) / 0.28, 0, 1))
    if (reveal <= 0) return
    const winner = alternative.name === 'A3'
    const color = winner ? accent : (palette.series[index] ?? palette.muted)
    const ys = alternative.values.map((value) => vertical(value))
    ctx.lineCap = 'round'
    if (winner) {
      ctx.strokeStyle = color
      ctx.globalAlpha = reveal * 0.18
      ctx.lineWidth = 5.5
      ctx.beginPath()
      ctx.moveTo(axes[0]!, ys[0]!)
      ctx.lineTo(axes[1]!, ys[1]!)
      ctx.lineTo(axes[2]!, ys[2]!)
      ctx.stroke()
    }
    ctx.strokeStyle = color
    ctx.globalAlpha = reveal * (winner ? 0.95 : 0.62)
    ctx.lineWidth = winner ? 2.2 : 1.2
    ctx.beginPath()
    ctx.moveTo(axes[0]!, ys[0]!)
    ctx.lineTo(axes[1]!, ys[1]!)
    ctx.lineTo(axes[2]!, ys[2]!)
    ctx.stroke()
    ctx.fillStyle = color
    ys.forEach((y, axis) => {
      ctx.beginPath()
      ctx.arc(axes[axis]!, y, winner ? 3 : 2.2, 0, TAU)
      ctx.fill()
    })
    ctx.globalAlpha = reveal * (winner ? 1 : 0.8)
    ctx.fillStyle = winner ? accent : palette.subtle
    ctx.font = '7px ui-monospace, monospace'
    ctx.fillText(winner ? 'A*' : alternative.name, axes[2]! + 6, ys[2]! - 5)
  })
  ctx.globalAlpha = 1

  // 排名条
  const sorted = [...TOPSIS_ALTS].sort((a, b) => b.score - a.score)
  const barX = plot.x(0.64)
  const barWidth = plot.x(0.95) - barX
  sorted.forEach((alternative, index) => {
    const y = plot.y(0.18 + index * 0.13)
    ctx.fillStyle = palette.line
    ctx.globalAlpha = 0.5
    roundRectPath(ctx, barX, y, barWidth, 4.5, 2)
    ctx.fill()
    const winner = alternative.name === 'A3'
    const grow = smooth(clamp((progress - 0.1 - index * 0.04) / 0.34, 0, 1))
    ctx.fillStyle = winner ? accent : palette.muted
    ctx.globalAlpha = winner ? 0.95 : 0.5
    roundRectPath(ctx, barX, y, Math.max(1, barWidth * alternative.score * grow), 4.5, 2)
    ctx.fill()
    ctx.fillStyle = winner ? accent : palette.subtle
    ctx.globalAlpha = 0.95
    ctx.font = '7px ui-monospace, monospace'
    ctx.fillText(alternative.name, barX - 16, y + 4.5)
    ctx.textAlign = 'right'
    ctx.fillText(alternative.score.toFixed(2), barX + barWidth, y + 4.5)
    ctx.textAlign = 'left'
  })
  ctx.globalAlpha = 1

  return {
    tag: 'TOPSIS · CLOSENESS',
    metric: 'C* 0.78 · A*',
    progress,
    phase: 'RANK',
  }
}

/* --------------------------------- 绘制入口 -------------------------------- */

function draw(time: number): void {
  const ctx = context()
  const stage = size()
  if (!ctx || !stage.width) return
  const width = stage.width
  const height = stage.height
  const dark = document.documentElement.classList.contains('dark')
  const accent = palette.category[props.category]

  paintStage(ctx, width, height, accent, dark)
  const plot = makePlot(width, height)

  ctx.save()
  ctx.beginPath()
  ctx.rect(plot.left, plot.top, plot.width, plot.height)
  ctx.clip()

  let info: SceneInfo
  if (props.algorithmId === 'aco') info = drawAco(ctx, plot, time, accent)
  else if (props.algorithmId === 'sa') info = drawSa(ctx, plot, time, accent, dark)
  else if (props.algorithmId === 'pso') info = drawPso(ctx, plot, time, accent, dark)
  else if (props.algorithmId === 'kmeans') info = drawKmeans(ctx, plot, time, accent)
  else if (props.algorithmId === 'dijkstra') info = drawDijkstra(ctx, plot, time, accent)
  else info = drawTopsis(ctx, plot, time, accent)

  ctx.restore()
  paintHud(ctx, width, height, accent, info)
}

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

function bindElement(element: Element | ComponentPublicInstance | null): void {
  bindCanvas(element)
  canvasEl.value = element instanceof HTMLCanvasElement ? element : null
}

watch(
  () => props.algorithmId,
  () => {
    elapsed = 0
    draw(reduced ? STATIC_TIME[props.algorithmId] : 0)
  },
)

onMounted(() => {
  if (canvasEl.value && 'IntersectionObserver' in window) {
    observer = new IntersectionObserver(
      (entries) => {
        visible = entries.some((entry) => entry.isIntersecting)
        if (visible) start()
        else stop()
      },
      { threshold: 0.05 },
    )
    observer.observe(canvasEl.value)
  }
  window.addEventListener('whitebox:theme', onTheme)
  if (reduced) draw(STATIC_TIME[props.algorithmId])
  else start()
})

function onTheme(): void {
  terrain = null
  if (reduced) draw(STATIC_TIME[props.algorithmId])
}

onBeforeUnmount(() => {
  stop()
  observer?.disconnect()
  window.removeEventListener('whitebox:theme', onTheme)
})
</script>

<template>
  <canvas
    :ref="bindElement"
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
