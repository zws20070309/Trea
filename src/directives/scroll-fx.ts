import type { Directive } from 'vue'

/**
 * v-scroll-fx：把元素在视口里的滚动进度写成 CSS 变量，供样式做滚动驱动动效。
 *
 *   --p  0→1   元素从「顶边贴着视口底」走到「底边贴着视口顶」的全过程
 *   --v  -1→1  元素中心相对视口中心的位置：-1 在视口下方，0 正中，1 在视口上方
 *
 * 样式里直接用 calc() 消费，例如视差：
 *   transform: translateY(calc(var(--v) * -40px));
 *
 * 所有注册元素共用一个 rAF 节流的 scroll/resize 监听；
 * 减少动态偏好下不监听，直接给一个静止值（--p .5、--v 0）。
 */
const registry = new Set<HTMLElement>()
let frame = 0
let bound = false

function update(): void {
  frame = 0
  const viewport = window.innerHeight || 1
  const half = viewport / 2

  for (const el of registry) {
    const rect = el.getBoundingClientRect()
    const total = viewport + rect.height || 1
    const passed = viewport - rect.top
    const p = Math.max(0, Math.min(1, passed / total))
    const center = rect.top + rect.height / 2
    const v = Math.max(-1, Math.min(1, (half - center) / half))
    el.style.setProperty('--p', p.toFixed(4))
    el.style.setProperty('--v', v.toFixed(4))
  }
}

function schedule(): void {
  if (frame) return
  frame = requestAnimationFrame(update)
}

function bind(): void {
  if (bound) return
  bound = true
  window.addEventListener('scroll', schedule, { passive: true })
  window.addEventListener('resize', schedule, { passive: true })
}

function unbind(): void {
  if (!bound) return
  bound = false
  window.removeEventListener('scroll', schedule)
  window.removeEventListener('resize', schedule)
}

export const scrollFx: Directive<HTMLElement, undefined> = {
  mounted(el) {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      el.style.setProperty('--p', '0.5')
      el.style.setProperty('--v', '0')
      return
    }
    registry.add(el)
    bind()
    schedule()
  },
  unmounted(el) {
    registry.delete(el)
    if (registry.size === 0) unbind()
  },
}
