import { hexToRgb } from './palette'

/**
 * 把二维目标函数渲染成一张平滑的热力图。
 * 低能量区域颜色更深，作为搜索类动画的共同背景。
 */
export function buildLandscapeImage(
  evaluate: (x: number, y: number) => number,
  domain: number,
  width: number,
  height: number,
  accent: string,
  paper: string,
): HTMLCanvasElement {
  const columns = Math.max(32, Math.min(96, Math.round(width / 6)))
  const rows = Math.max(24, Math.min(64, Math.round(height / 6)))
  const values = new Float32Array(columns * rows)
  let min = Infinity
  let max = -Infinity

  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const x = -domain + ((column + 0.5) / columns) * 2 * domain
      const y = -domain + ((row + 0.5) / rows) * 2 * domain
      const value = evaluate(x, y)
      values[row * columns + column] = value
      min = Math.min(min, value)
      max = Math.max(max, value)
    }
  }

  const buffer = document.createElement('canvas')
  buffer.width = columns
  buffer.height = rows
  const context = buffer.getContext('2d')
  if (!context) return buffer
  const image = context.createImageData(columns, rows)
  const paperRgb = hexToRgb(paper)
  const accentRgb = hexToRgb(accent)
  const span = Math.max(1e-9, max - min)
  const dark = document.documentElement.classList.contains('dark')

  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const normalized = (values[row * columns + column]! - min) / span
      // 低位用 Gamma 拉伸，让真正的谷底明显变深；否则高点会占满整张图。
      const low = Math.pow(1 - normalized, 1.7)
      const alpha = dark ? 0.04 + low * 0.32 : 0.05 + low * 0.42
      const offset = (row * columns + column) * 4
      image.data[offset] = Math.round(paperRgb[0] * (1 - alpha) + accentRgb[0] * alpha)
      image.data[offset + 1] = Math.round(paperRgb[1] * (1 - alpha) + accentRgb[1] * alpha)
      image.data[offset + 2] = Math.round(paperRgb[2] * (1 - alpha) + accentRgb[2] * alpha)
      image.data[offset + 3] = 255
    }
  }
  context.putImageData(image, 0, 0)
  return buffer
}

/**
 * 在同一套采样网格上生成能量等值线，叠在热力位图上，
 * 让粒子群的地形有可读的峰、谷与鞍部，而不是一块模糊的蓝色。
 */
export function buildLandscapeContours(
  evaluate: (x: number, y: number) => number,
  domain: number,
  width: number,
  height: number,
  color: string,
): HTMLCanvasElement {
  const columns = Math.max(32, Math.min(96, Math.round(width / 6)))
  const rows = Math.max(24, Math.min(64, Math.round(height / 6)))
  const values = new Float32Array(columns * rows)
  let min = Infinity
  let max = -Infinity
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const x = -domain + ((column + 0.5) / columns) * 2 * domain
      const y = -domain + ((row + 0.5) / rows) * 2 * domain
      const value = evaluate(x, y)
      values[row * columns + column] = value
      min = Math.min(min, value)
      max = Math.max(max, value)
    }
  }

  const canvas = document.createElement('canvas')
  const dpr = Math.min(2, window.devicePixelRatio || 1)
  canvas.width = Math.max(1, Math.round(width * dpr))
  canvas.height = Math.max(1, Math.round(height * dpr))
  const ctx = canvas.getContext('2d')
  if (!ctx) return canvas
  ctx.scale(dpr, dpr)
  const span = Math.max(1e-9, max - min)
  const cellWidth = width / columns
  const cellHeight = height / rows
  const levels = 14
  ctx.strokeStyle = color
  ctx.lineWidth = 1
  ctx.globalAlpha = 0.3
  ctx.beginPath()
  for (let levelIndex = 1; levelIndex <= levels; levelIndex++) {
    const level = min + Math.pow(levelIndex / (levels + 1), 1.5) * span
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
          ctx.moveTo(points[0]!.x, points[0]!.y)
          ctx.lineTo(points[1]!.x, points[1]!.y)
        } else if (points.length === 4) {
          ctx.moveTo(points[0]!.x, points[0]!.y)
          ctx.lineTo(points[1]!.x, points[1]!.y)
          ctx.moveTo(points[2]!.x, points[2]!.y)
          ctx.lineTo(points[3]!.x, points[3]!.y)
        }
      }
    }
  }
  ctx.stroke()
  return canvas
}
