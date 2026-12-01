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

  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const normalized = (values[row * columns + column]! - min) / span
      const alpha = 0.045 + (1 - normalized) * 0.22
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
