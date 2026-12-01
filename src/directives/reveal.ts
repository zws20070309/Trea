import type { Directive } from 'vue'

interface RevealOptions {
  delay?: number
}

let observer: IntersectionObserver | null = null

function ensureObserver(): IntersectionObserver | null {
  if (typeof IntersectionObserver === 'undefined') return null
  if (!observer) {
    observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue
          entry.target.classList.add('is-revealed')
          observer?.unobserve(entry.target)
        }
      },
      { rootMargin: '0px 0px -10% 0px', threshold: 0.06 },
    )
  }
  return observer
}

/**
 * 只在元素位于首屏之外时启用。首屏内容由页面/首屏自身的编排负责，
 * 避免双重淡入；减少动态偏好下完全跳过。
 */
export const reveal: Directive<HTMLElement, RevealOptions | undefined> = {
  mounted(el, binding) {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const rect = el.getBoundingClientRect()
    if (rect.top < window.innerHeight * 0.94 && rect.bottom > 0) return
    const io = ensureObserver()
    if (!io) return
    el.style.setProperty('--reveal-delay', `${binding.value?.delay ?? 0}ms`)
    el.classList.add('reveal')
    io.observe(el)
  },
  unmounted(el) {
    observer?.unobserve(el)
  },
}
