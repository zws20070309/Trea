import { onBeforeUnmount, onMounted, ref, type ComponentPublicInstance } from 'vue'
import { invalidatePalette } from './palette'

export interface StageSize {
  width: number
  height: number
  dpr: number
}

/**
 * 负责画布尺寸、DPR 与 ResizeObserver。
 * 绘制函数只拿到 0…1 的步间进度，具体画面由各算法场景自己决定。
 */
export function useCanvasStage(draw: (alpha: number) => void): {
  bindCanvas: (element: Element | ComponentPublicInstance | null) => void
  context: () => CanvasRenderingContext2D | null
  size: () => StageSize
  redraw: () => void
} {
  const canvas = ref<HTMLCanvasElement | null>(null)
  let ctx: CanvasRenderingContext2D | null = null
  let observer: ResizeObserver | null = null
  let stage: StageSize = { width: 0, height: 0, dpr: 1 }
  let pending = 0

  function redraw(): void {
    if (pending) return
    pending = requestAnimationFrame(() => {
      pending = 0
      draw(0)
    })
  }

  function resize(): void {
    const element = canvas.value
    if (!element) return
    const rect = element.getBoundingClientRect()
    if (rect.width === 0 || rect.height === 0) return
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    const targetWidth = Math.round(rect.width * dpr)
    const targetHeight = Math.round(rect.height * dpr)
    stage = { width: rect.width, height: rect.height, dpr }

    // 关键：只有尺寸真的变化时才重设 backing store。
    // 给 canvas.width 赋值会立即清空画布；Vue 的函数 ref 在更新时可能重复调用，
    // 如果每次都清空，就会出现「播放时闪烁」。
    if (!ctx || element.width !== targetWidth || element.height !== targetHeight) {
      element.width = targetWidth
      element.height = targetHeight
      ctx = element.getContext('2d')
      if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      // 设置 canvas.width/height 会立即清空画布。这里同步重画，
      // 而不是等下一帧，避免尺寸变化时出现一帧空白。
      if (pending) {
        cancelAnimationFrame(pending)
        pending = 0
      }
      draw(0)
    }
  }

  function onTheme(): void {
    invalidatePalette()
    if (pending) {
      cancelAnimationFrame(pending)
      pending = 0
    }
    // 主题切换时同步重画，保证浏览器的 View Transition 快照
    // 捕获到的就是新主题下的画布，而不是上一帧的亮色画面。
    draw(0)
  }

  onMounted(() => {
    const element = canvas.value
    if (!element) return
    observer = new ResizeObserver(resize)
    observer.observe(element)
    window.addEventListener('whitebox:theme', onTheme)
    resize()
  })

  onBeforeUnmount(() => {
    observer?.disconnect()
    window.removeEventListener('whitebox:theme', onTheme)
    if (pending) cancelAnimationFrame(pending)
  })

  function bindCanvas(element: Element | ComponentPublicInstance | null): void {
    const next = element instanceof HTMLCanvasElement ? element : null
    const changed = next !== canvas.value
    canvas.value = next
    if (!next || !changed) return

    // 元素真的换了才重新观察与测量；同一元素的普通更新不重置画布。
    if (observer) {
      observer.disconnect()
      observer.observe(next)
    }
    resize()
  }

  return {
    bindCanvas,
    context: () => ctx,
    size: () => stage,
    redraw,
  }
}

/**
 * 建立一个 0…1 的归一化坐标系，四周留白按像素给出。
 */
export function plotArea(
  stage: StageSize,
  pad: { top: number; right: number; bottom: number; left: number },
): { x: (value: number) => number; y: (value: number) => number; width: number; height: number } {
  const width = Math.max(1, stage.width - pad.left - pad.right)
  const height = Math.max(1, stage.height - pad.top - pad.bottom)
  return {
    x: (value: number) => pad.left + value * width,
    y: (value: number) => pad.top + (1 - value) * height,
    width,
    height,
  }
}
