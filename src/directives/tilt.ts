import type { Directive } from 'vue'

interface TiltOptions {
  /** 最大旋转角度，默认 4deg */
  max?: number
  /** 边缘高光颜色，默认品牌色 */
  color?: string
  /** 高光弧长（px），默认 90。只亮指针最近的一小段边缘 */
  spread?: number
}

interface TiltState {
  onMove: (event: PointerEvent) => void
  onLeave: () => void
  raf: number
  glowEl: SVGSVGElement
  hadPosition: boolean
  options: { max: number; spread: number }
}

const states = new WeakMap<HTMLElement, TiltState>()
const SVG_NS = 'http://www.w3.org/2000/svg'

/**
 * 鼠标在卡片左上角时，左上角朝观察者翘起，右下角压向屏幕；
 * 旋转围绕元素几何中心，元素位置不移动。
 *
 * 边缘高光不再用“径向渐变 + mask”铺一整圈，而是用一个 SVG 矩形描边：
 * 把周长映射成 360 个单位，用 stroke-dasharray 只画一小段弧，
 * 再根据指针最近的那条边计算 dashoffset，确保高光只出现在指针旁边。
 */
export const tilt: Directive<HTMLElement, TiltOptions | undefined> = {
  mounted(el, binding) {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    if (window.matchMedia('(hover: none)').matches) return
    const options = {
      max: binding.value?.max ?? 4,
      spread: binding.value?.spread ?? 90,
    }
    const color = binding.value?.color ?? 'var(--color-brand)'
    const hadPosition = getComputedStyle(el).position !== 'static'
    const radius = Number.parseFloat(getComputedStyle(el).borderRadius) || 0
    if (!hadPosition) el.style.position = 'relative'
    el.style.setProperty('--tilt-color', color)
    el.style.transformOrigin = '50% 50%'
    el.style.willChange = 'transform'
    el.style.transition = 'transform 320ms cubic-bezier(0.2, 0.8, 0.2, 1)'

    const glowEl = document.createElementNS(SVG_NS, 'svg')
    glowEl.setAttribute('class', 'tilt-glow')
    glowEl.setAttribute('aria-hidden', 'true')
    glowEl.setAttribute('preserveAspectRatio', 'none')

    const soft = document.createElementNS(SVG_NS, 'rect')
    soft.setAttribute('class', 'tilt-glow-soft')
    soft.setAttribute('pathLength', '360')
    const core = document.createElementNS(SVG_NS, 'rect')
    core.setAttribute('class', 'tilt-glow-core')
    core.setAttribute('pathLength', '360')
    glowEl.append(soft, core)
    el.appendChild(glowEl)

    let px = 0
    let py = 0
    let raf = 0

    const apply = () => {
      raf = 0
      el.style.transform = `perspective(760px) rotateX(${(py * options.max).toFixed(2)}deg) rotateY(${(-px * options.max).toFixed(2)}deg)`
    }

    const onMove = (event: PointerEvent) => {
      if (event.pointerType === 'touch') return
      const rect = el.getBoundingClientRect()
      if (!rect.width || !rect.height) return
      const width = rect.width
      const height = rect.height
      px = (event.clientX - rect.left) / width - 0.5
      py = (event.clientY - rect.top) / height - 0.5

      const x = event.clientX - rect.left
      const y = event.clientY - rect.top
      const inset = 0.75
      const corner = Math.max(0, radius - inset)
      glowEl.setAttribute('viewBox', `0 0 ${width} ${height}`)
      for (const shape of [soft, core]) {
        shape.setAttribute('x', String(inset))
        shape.setAttribute('y', String(inset))
        shape.setAttribute('width', String(Math.max(0.1, width - inset * 2)))
        shape.setAttribute('height', String(Math.max(0.1, height - inset * 2)))
        shape.setAttribute('rx', String(corner))
        shape.setAttribute('ry', String(corner))
      }

      // 找到距离指针最近的边，并把指针投影到这条边上。
      const distances = [y, width - x, height - y, x] // top / right / bottom / left
      let edge = 0
      for (let index = 1; index < distances.length; index++) {
        if (distances[index]! < distances[edge]!) edge = index
      }
      let along = 0
      if (edge === 0) along = x
      else if (edge === 1) along = width + y
      else if (edge === 2) along = width + height + (width - x)
      else along = width * 2 + height + (height - y)
      const fraction = along / (2 * (width + height))

      const perimeter = 2 * (width + height)
      const arcPx = Math.max(24, Math.min(240, options.spread))
      const arc = Math.min(180, (arcPx / perimeter) * 360)
      const softArc = Math.min(240, ((arcPx * 1.7) / perimeter) * 360)
      core.setAttribute('stroke-dasharray', `${arc} ${Math.max(0.1, 360 - arc)}`)
      core.style.strokeDashoffset = `${-(360 * fraction - arc / 2)}`
      soft.setAttribute('stroke-dasharray', `${softArc} ${Math.max(0.1, 360 - softArc)}`)
      soft.style.strokeDashoffset = `${-(360 * fraction - softArc / 2)}`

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

    states.set(el, { onMove, onLeave, raf, glowEl, hadPosition, options })
    el.addEventListener('pointermove', onMove)
    el.addEventListener('pointerleave', onLeave)
  },
  updated(el, binding) {
    const state = states.get(el)
    if (!state) return
    state.options.max = binding.value?.max ?? 4
    state.options.spread = binding.value?.spread ?? 90
    el.style.setProperty('--tilt-color', binding.value?.color ?? 'var(--color-brand)')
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
