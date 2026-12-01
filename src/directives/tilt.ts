import type { Directive } from 'vue'

interface TiltOptions {
  /** 最大旋转角度，默认 4deg */
  max?: number
  /** 边缘高光颜色，默认品牌色 */
  color?: string
  /** 高光半径（px），默认 120 */
  glow?: number
}

interface TiltState {
  onMove: (event: PointerEvent) => void
  onLeave: () => void
  raf: number
  glowEl: HTMLElement
  hadPosition: boolean
}

const states = new WeakMap<HTMLElement, TiltState>()

/**
 * 鼠标在卡片左上角时，左上角朝观察者翘起，右下角压向屏幕；
 * 旋转围绕元素几何中心，元素位置不移动。
 * 同时在指针所在位置的 1–2px 边缘画一圈对应颜色的高光。
 */
export const tilt: Directive<HTMLElement, TiltOptions | undefined> = {
  mounted(el, binding) {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    if (window.matchMedia('(hover: none)').matches) return
    const max = binding.value?.max ?? 4
    const color = binding.value?.color ?? 'var(--color-brand)'
    const glow = binding.value?.glow ?? 120
    const hadPosition = getComputedStyle(el).position !== 'static'
    if (!hadPosition) el.style.position = 'relative'
    el.style.setProperty('--tilt-color', color)
    el.style.setProperty('--tilt-glow-size', `${glow}px`)
    el.style.transformOrigin = '50% 50%'
    el.style.willChange = 'transform'
    el.style.transition = 'transform 320ms cubic-bezier(0.2, 0.8, 0.2, 1)'

    const glowEl = document.createElement('span')
    glowEl.className = 'tilt-glow'
    glowEl.setAttribute('aria-hidden', 'true')
    el.appendChild(glowEl)

    let px = 0
    let py = 0
    let raf = 0

    const apply = () => {
      raf = 0
      el.style.transform = `perspective(760px) rotateX(${(py * max).toFixed(2)}deg) rotateY(${(-px * max).toFixed(2)}deg)`
    }

    const onMove = (event: PointerEvent) => {
      if (event.pointerType === 'touch') return
      const rect = el.getBoundingClientRect()
      if (!rect.width || !rect.height) return
      px = (event.clientX - rect.left) / rect.width - 0.5
      py = (event.clientY - rect.top) / rect.height - 0.5
      el.style.setProperty('--tilt-x', `${(event.clientX - rect.left).toFixed(1)}px`)
      el.style.setProperty('--tilt-y', `${(event.clientY - rect.top).toFixed(1)}px`)
      el.classList.add('tilt-is-active')
      el.style.transition = 'transform 90ms linear'
      if (!raf) raf = requestAnimationFrame(apply)
    }

    const onLeave = () => {
      px = 0
      py = 0
      if (raf) {
        cancelAnimationFrame(raf)
        raf = 0
      }
      el.classList.remove('tilt-is-active')
      el.style.transition = 'transform 320ms cubic-bezier(0.2, 0.8, 0.2, 1)'
      el.style.transform = ''
    }

    states.set(el, { onMove, onLeave, raf, glowEl, hadPosition })
    el.addEventListener('pointermove', onMove)
    el.addEventListener('pointerleave', onLeave)
  },
  unmounted(el) {
    const state = states.get(el)
    if (!state) return
    el.removeEventListener('pointermove', state.onMove)
    el.removeEventListener('pointerleave', state.onLeave)
    if (state.raf) cancelAnimationFrame(state.raf)
    state.glowEl.remove()
    if (!state.hadPosition) el.style.position = ''
    states.delete(el)
  },
}
