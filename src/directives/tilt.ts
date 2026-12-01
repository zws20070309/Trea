import type { Directive } from 'vue'

interface TiltOptions {
  /** 最大旋转角度，默认 4deg */
  max?: number
}

interface TiltState {
  onMove: (event: PointerEvent) => void
  onLeave: () => void
  raf: number
}

const states = new WeakMap<HTMLElement, TiltState>()

/**
 * 鼠标在卡片左上角时，左上角朝观察者翘起，右下角压向屏幕；
 * 旋转围绕元素几何中心，元素位置不移动。
 */
export const tilt: Directive<HTMLElement, TiltOptions | undefined> = {
  mounted(el, binding) {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    if (window.matchMedia('(hover: none)').matches) return
    const max = binding.value?.max ?? 4
    let px = 0
    let py = 0
    let raf = 0
    el.style.transformOrigin = '50% 50%'
    el.style.willChange = 'transform'
    el.style.transition = 'transform 320ms cubic-bezier(0.2, 0.8, 0.2, 1)'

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
      el.style.transition = 'transform 320ms cubic-bezier(0.2, 0.8, 0.2, 1)'
      el.style.transform = ''
    }

    states.set(el, { onMove, onLeave, raf })
    el.addEventListener('pointermove', onMove)
    el.addEventListener('pointerleave', onLeave)
  },
  unmounted(el) {
    const state = states.get(el)
    if (!state) return
    el.removeEventListener('pointermove', state.onMove)
    el.removeEventListener('pointerleave', state.onLeave)
    if (state.raf) cancelAnimationFrame(state.raf)
    states.delete(el)
  },
}
