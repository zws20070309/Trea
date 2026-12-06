import type { Directive } from 'vue'

interface SlideInOptions {
  /** 进入方向：从左侧或右侧滑入 */
  from?: 'left' | 'right'
  /** 同批元素依次入场的延迟 */
  delay?: number
  /** 滑动距离（px） */
  distance?: number
}

interface SlideState {
  observer: IntersectionObserver | null
  animation: Animation | null
}

const states = new WeakMap<HTMLElement, SlideState>()

/**
 * 元素每次进入视口时从指定方向滑入。
 * 用 Web Animations API 而不是 CSS transition，避免覆盖 v-tilt 写在行内的 transform；
 * 向下滚动、向上滚动都会重新触发，方向始终与元素所在列一致。
 * 减少动态偏好下不播放。
 */
export const slideIn: Directive<HTMLElement, SlideInOptions | undefined> = {
  mounted(el, binding) {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    if (typeof IntersectionObserver === 'undefined' || typeof el.animate !== 'function') return

    const from = binding.value?.from ?? 'left'
    const delay = binding.value?.delay ?? 0
    const offset = (from === 'left' ? -1 : 1) * (binding.value?.distance ?? 30)

    // 首屏内已经可见的元素交给页面自身的入场编排，不重复播放。
    const rect = el.getBoundingClientRect()
    if (rect.top < window.innerHeight * 0.96 && rect.bottom > 0) return

    const state: SlideState = { observer: null, animation: null }
    states.set(el, state)

    state.observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue
          state.animation?.cancel()
          state.animation = el.animate(
            [
              { opacity: 0, translate: `${offset}px 0` },
              { opacity: 1, translate: '0px 0' },
            ],
            {
              duration: 640,
              delay,
              easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
              fill: 'backwards',
            },
          )
        }
      },
      { threshold: 0.15 },
    )
    state.observer.observe(el)
  },
  unmounted(el) {
    const state = states.get(el)
    state?.observer?.disconnect()
    state?.animation?.cancel()
    states.delete(el)
  },
}
