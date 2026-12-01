import { onBeforeUnmount, onMounted, ref, type ComponentPublicInstance } from 'vue'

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
    stage = { width: rect.width, height: rect.height, dpr }
    element.width = Math.round(rect.width * dpr)
    element.height = Math.round(rect.height * dpr)
    ctx = element.getContext('2d')
    if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    redraw()
  }

  onMounted(() => {
    const element = canvas.value
    if (!element) return
    observer = new ResizeObserver(resize)
    observer.observe(element)
    resize()
  })

  onBeforeUnmount(() => {
    observer?.disconnect()
    if (pending) cancelAnimationFrame(pending)
  })

  function bindCanvas(element: Element | ComponentPublicInstance | null): void {
    canvas.value = element instanceof HTMLCanvasElement ? element : null
    if (canvas.value) resize()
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
