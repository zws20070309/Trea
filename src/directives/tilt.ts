import type { Directive } from 'vue'

interface TiltOptions {
  /** 最大旋转角度，默认 4deg */
  max?: number
  /** 光带主色，默认品牌色；传入卡片原本的分类色即可沿用原色 */
  color?: string
  /** 光带次色，默认与主色相同 */
  colorTo?: string
  /** 光带宽度（px），默认 2 */
  beamWidth?: number
  /** 光带常驻，默认只在悬停时显示 */
  always?: boolean
}

interface BeamHandle {
  wrap: HTMLElement
  glow: SVGPathElement
  core: SVGPathElement
  cacheKey: string
}

interface TiltState {
  onMove: (event: PointerEvent) => void
  onLeave: () => void
  raf: number
  beam: BeamHandle
  hadPosition: boolean
  options: { max: number; always: boolean; beamWidth: number }
  clearFade: () => void
}

const states = new WeakMap<HTMLElement, TiltState>()
const EDGES = ['top', 'right', 'bottom', 'left'] as const
type Edge = (typeof EDGES)[number]
const SVG_NS = 'http://www.w3.org/2000/svg'
let gradientSeq = 0

/**
 * 鼠标在卡片左上角时，左上角朝观察者翘起，右下角压向屏幕；
 * 旋转围绕元素几何中心，元素位置不移动。
 *
 * 边缘高光沿用高光.txt（border-beam）的观感，但不绕圈旋转：
 * 光带是一条沿卡片圆角矩形路径描边的虚线段，位置按“指针最近的那条边”实时计算，
 * 所以走到转角时会顺着圆角拐过去，而不是被切成一条直线。
 * 颜色默认取卡片自身的主色，由调用方通过 color / colorTo 传入。
 */
export const tilt: Directive<HTMLElement, TiltOptions | undefined> = {
  mounted(el, binding) {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const noHover = window.matchMedia('(hover: none)').matches
    const options = {
      max: binding.value?.max ?? 4,
      always: binding.value?.always ?? false,
      beamWidth: binding.value?.beamWidth ?? 2,
    }

    // 常驻光带的卡片（如关于作品右栏）在触屏 / 减少动态下也要保留光带，
    // 只是不跟随指针、也不做撬动。
    if (!options.always && (reduced || noHover)) return

    const hadPosition = getComputedStyle(el).position !== 'static'
    if (!hadPosition) el.style.position = 'relative'
    applyColors(el, binding.value)

    const beam = createBeam(el)
    if (options.always) el.classList.add('tilt-beam-always')

    // 常驻卡片在没有指针时先停在顶边中间，避免整条边框都亮着
    placeBeam(beam, el, 'top', 0.5, options.beamWidth)

    if (reduced || noHover) return

    el.style.transformOrigin = '50% 50%'
    el.style.willChange = 'transform'
    el.style.transition = 'transform 320ms cubic-bezier(0.2, 0.8, 0.2, 1)'

    let px = 0
    let py = 0
    let raf = 0

    // 换边时先淡出、再换位淡入，避免高光在两条边之间瞬移
    let shownEdge: Edge | null = options.always ? 'top' : null
    let pendingEdge: Edge | null = null
    let pendingAlong = 0
    let fadeTimer = 0

    const showBeam = (edge: Edge, along: number) => {
      if (shownEdge === null) {
        shownEdge = edge
        placeBeam(beam, el, edge, along, options.beamWidth)
        return
      }
      if (edge === shownEdge) {
        if (pendingEdge !== null) {
          pendingEdge = null
          window.clearTimeout(fadeTimer)
          beam.wrap.classList.remove('is-locating')
        }
        placeBeam(beam, el, edge, along, options.beamWidth)
        return
      }
      pendingEdge = edge
      pendingAlong = along
      beam.wrap.classList.add('is-locating')
      window.clearTimeout(fadeTimer)
      fadeTimer = window.setTimeout(() => {
        if (pendingEdge === null) return
        shownEdge = pendingEdge
        placeBeam(beam, el, pendingEdge, pendingAlong, options.beamWidth)
        pendingEdge = null
        beam.wrap.classList.remove('is-locating')
      }, 150)
    }

    const clearFade = () => {
      window.clearTimeout(fadeTimer)
      pendingEdge = null
      beam.wrap.classList.remove('is-locating')
    }

    const apply = () => {
      raf = 0
      el.style.transform = `perspective(760px) rotateX(${(py * options.max).toFixed(2)}deg) rotateY(${(-px * options.max).toFixed(2)}deg)`
    }

    const onMove = (event: PointerEvent) => {
      if (event.pointerType === 'touch') return
      const rect = el.getBoundingClientRect()
      // 光带路径画在 padding box 上，指针坐标要先扣掉 border 宽度
      const width = el.clientWidth
      const height = el.clientHeight
      if (!width || !height) return
      const x = event.clientX - rect.left - el.clientLeft
      const y = event.clientY - rect.top - el.clientTop
      px = x / width - 0.5
      py = y / height - 0.5

      // 指针到四条边的距离，取最近的一条
      const distances: Record<Edge, number> = {
        top: y,
        right: width - x,
        bottom: height - y,
        left: x,
      }
      let edge: Edge = 'top'
      for (const name of EDGES) {
        if (distances[name] < distances[edge]) edge = name
      }
      const along = edge === 'top' || edge === 'bottom' ? x / width : y / height
      showBeam(edge, along)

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

    states.set(el, { onMove, onLeave, raf, beam, hadPosition, options, clearFade })
    el.addEventListener('pointermove', onMove)
    el.addEventListener('pointerleave', onLeave)
  },
  updated(el, binding) {
    const state = states.get(el)
    if (!state) return
    state.options.max = binding.value?.max ?? 4
    state.options.beamWidth = binding.value?.beamWidth ?? 2
    const always = binding.value?.always ?? false
    if (always !== state.options.always) {
      state.options.always = always
      el.classList.toggle('tilt-beam-always', always)
    }
    applyColors(el, binding.value)
  },
  unmounted(el) {
    const state = states.get(el)
    if (!state) return
    el.removeEventListener('pointermove', state.onMove)
    el.removeEventListener('pointerleave', state.onLeave)
    if (state.raf) cancelAnimationFrame(state.raf)
    state.clearFade()
    state.beam.wrap.remove()
    if (!state.hadPosition) el.style.position = ''
    states.delete(el)
  },
}

function applyColors(el: HTMLElement, value: TiltOptions | undefined): void {
  el.style.setProperty('--tilt-color', value?.color ?? 'var(--color-brand)')
  el.style.setProperty('--tilt-color-to', value?.colorTo ?? value?.color ?? 'var(--color-brand)')
}

/** 建一条 SVG 描边光带：外圈柔光 + 内圈亮线，共用一条圆角矩形路径 */
function createBeam(el: HTMLElement): BeamHandle {
  const id = `tilt-beam-grad-${++gradientSeq}`
  const wrap = document.createElement('span')
  wrap.className = 'tilt-beam'
  wrap.setAttribute('aria-hidden', 'true')

  const svg = document.createElementNS(SVG_NS, 'svg')
  svg.setAttribute('width', '100%')
  svg.setAttribute('height', '100%')

  const defs = document.createElementNS(SVG_NS, 'defs')
  const gradient = document.createElementNS(SVG_NS, 'linearGradient')
  gradient.setAttribute('id', id)
  gradient.setAttribute('x1', '0')
  gradient.setAttribute('y1', '0')
  gradient.setAttribute('x2', '1')
  gradient.setAttribute('y2', '1')
  const from = document.createElementNS(SVG_NS, 'stop')
  from.setAttribute('offset', '0')
  from.style.stopColor = 'var(--tilt-color, var(--color-brand))'
  const to = document.createElementNS(SVG_NS, 'stop')
  to.setAttribute('offset', '1')
  to.style.stopColor = 'var(--tilt-color-to, var(--tilt-color, var(--color-brand)))'
  gradient.append(from, to)
  defs.append(gradient)

  const glow = document.createElementNS(SVG_NS, 'path')
  glow.setAttribute('class', 'tilt-beam__glow')
  glow.setAttribute('pathLength', '1000')
  glow.setAttribute('stroke', `url(#${id})`)

  const core = document.createElementNS(SVG_NS, 'path')
  core.setAttribute('class', 'tilt-beam__core')
  core.setAttribute('pathLength', '1000')
  core.setAttribute('stroke', `url(#${id})`)

  svg.append(defs, glow, core)
  wrap.appendChild(svg)
  el.appendChild(wrap)

  return { wrap, glow, core, cacheKey: '' }
}

/**
 * 把光带放到最近的边上：along 是指针在这条边上的归一化位置（0–1）。
 * 用 stroke-dasharray 截取路径的一小段，路径本身是圆角矩形，
 * 所以这段光带走到转角会顺着圆角弯过去。pathLength=1000 让长短与卡片尺寸无关。
 */
function placeBeam(
  beam: BeamHandle,
  el: HTMLElement,
  edge: Edge,
  along: number,
  beamWidth: number,
): void {
  const width = el.clientWidth
  const height = el.clientHeight
  if (!width || !height) return
  const thickness = Math.max(1, beamWidth)
  const inset = Math.min(thickness / 2, 3)
  const key = `${width}x${height}x${inset}x${thickness}`
  if (key !== beam.cacheKey) {
    const radius = Math.max(
      0,
      (Number.parseFloat(getComputedStyle(el).borderRadius) || 0) - el.clientLeft - inset,
    )
    const d = roundedRectPath(
      inset,
      inset,
      Math.max(0, width - inset * 2),
      Math.max(0, height - inset * 2),
      radius,
    )
    beam.glow.setAttribute('d', d)
    beam.core.setAttribute('d', d)
    beam.glow.setAttribute('stroke-width', `${thickness * 3.2}`)
    beam.core.setAttribute('stroke-width', `${thickness}`)
    beam.cacheKey = key
  }

  const perimeter = 2 * (width + height)
  const horizontal = edge === 'top' || edge === 'bottom'
  const edgeLength = horizontal ? width : height
  const arcPx = Math.min(Math.max(edgeLength * 0.42, 56), 260)
  let pxAlong = 0
  if (edge === 'top') pxAlong = along * width
  else if (edge === 'right') pxAlong = width + along * height
  else if (edge === 'bottom') pxAlong = width + height + width * (1 - along)
  else pxAlong = 2 * width + height + height * (1 - along)

  const fraction = pxAlong / perimeter
  const arc = Math.min(520, (arcPx / perimeter) * 1000)
  const glowArc = Math.min(680, arc * 1.4)
  beam.core.setAttribute('stroke-dasharray', `${arc} ${1000 - arc}`)
  beam.core.setAttribute('stroke-dashoffset', `${-(1000 * fraction - arc / 2)}`)
  beam.glow.setAttribute('stroke-dasharray', `${glowArc} ${1000 - glowArc}`)
  beam.glow.setAttribute('stroke-dashoffset', `${-(1000 * fraction - glowArc / 2)}`)
}

/** 圆角矩形路径，从顶边左侧起顺时针 */
function roundedRectPath(x: number, y: number, width: number, height: number, radius: number): string {
  const r = Math.max(0, Math.min(radius, Math.min(width, height) / 2))
  return [
    `M${x + r},${y}`,
    `H${x + width - r}`,
    `A${r},${r} 0 0 1 ${x + width},${y + r}`,
    `V${y + height - r}`,
    `A${r},${r} 0 0 1 ${x + width - r},${y + height}`,
    `H${x + r}`,
    `A${r},${r} 0 0 1 ${x},${y + height - r}`,
    `V${y + r}`,
    `A${r},${r} 0 0 1 ${x + r},${y}`,
    'Z',
  ].join('')
}
