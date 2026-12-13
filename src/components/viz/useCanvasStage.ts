import { getCurrentInstance, onBeforeUnmount, onMounted, ref, type ComponentPublicInstance } from 'vue'
import { invalidatePalette } from './palette'

export interface StageSize {
  width: number
  height: number
  dpr: number
}

/* ---------- 画布可见性：离屏或页面隐藏时，让播放循环先停下来 ---------- */

interface StageVisibility {
  inView: boolean
  listeners: Set<(visible: boolean) => void>
}

/** 没有组件实例时（例如脚本里直接调用组合函数）共用的兜底 key */
const FALLBACK_STAGE = -1
const stages = new Map<number, StageVisibility>()
let pageHidden = typeof document !== 'undefined' && document.hidden

function stageEntry(key: number): StageVisibility {
  let entry = stages.get(key)
  if (!entry) {
    entry = { inView: true, listeners: new Set() }
    stages.set(key, entry)
  }
  return entry
}

function notifyStage(key: number): void {
  const entry = stages.get(key)
  if (!entry) return
  const visible = entry.inView && !pageHidden
  for (const listener of [...entry.listeners]) listener(visible)
}

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    pageHidden = document.hidden
    for (const key of [...stages.keys()]) notifyStage(key)
  })
}

/**
 * 以“组件实例 + canvas 是否在视口 + 页面是否隐藏”判断画布是否可见。
 * useSimLoop 订阅同一份状态，从而在离屏时停掉 rAF，回到视口再恢复原播放状态。
 */
export const stageVisibility = {
  key(): number {
    return getCurrentInstance()?.uid ?? FALLBACK_STAGE
  },
  isVisible(key: number): boolean {
    return (stages.get(key)?.inView ?? true) && !pageHidden
  },
  setInView(key: number, inView: boolean): void {
    const entry = stageEntry(key)
    if (entry.inView === inView) return
    entry.inView = inView
    notifyStage(key)
  },
  subscribe(key: number, listener: (visible: boolean) => void): () => void {
    const entry = stageEntry(key)
    entry.listeners.add(listener)
    return () => {
      entry.listeners.delete(listener)
      if (entry.listeners.size === 0) stages.delete(key)
    }
  },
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
  const visibilityKey = stageVisibility.key()
  let ctx: CanvasRenderingContext2D | null = null
  let observer: ResizeObserver | null = null
  let intersection: IntersectionObserver | null = null
  let stage: StageSize = { width: 0, height: 0, dpr: 1 }
  let pending = 0

  /** 观察 canvas 是否进入视口；离屏时通知播放循环暂停 */
  function observeVisibility(element: HTMLCanvasElement): void {
    if (typeof IntersectionObserver !== 'function') return
    if (!intersection) {
      intersection = new IntersectionObserver((entries) => {
        const entry = entries[entries.length - 1]
        if (entry) stageVisibility.setInView(visibilityKey, entry.isIntersecting)
      })
    }
    intersection.disconnect()
    intersection.observe(element)
  }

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
    observeVisibility(element)
    window.addEventListener('whitebox:theme', onTheme)
    resize()
  })

  onBeforeUnmount(() => {
    observer?.disconnect()
    intersection?.disconnect()
    intersection = null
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
    if (intersection) observeVisibility(next)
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
