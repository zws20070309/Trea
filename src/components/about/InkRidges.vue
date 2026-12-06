<script setup>
/**
 * InkRidges — Vue 3 port of 21st.dev/@ryanonline1234/ink-ridges (MIT).
 *
 * 移植说明：只把 React 的 useEffect / useRef 结构换成 Vue 的 onMounted / ref，
 * 绘制逻辑、shader、常量一律保持原样（ink-ridges-core.ts 为原文件的纯函数区，
 * 逐字未改）。这是"能不能在本站落地"的可运行证明，不是重写。
 */
import { onMounted, onBeforeUnmount, ref, watch } from 'vue'
import {
  RidgesGL,
  layerAt, paintAt, inkScaleFor, sunBloom, moonFor, scrollDrop,
  birdsAt, damp, clamp01, ink, resolveColor, resolveCssColor,
} from './ink-ridges-core'

const props = defineProps({
  layers: { type: Number, default: 4 },
  seed: { type: Number, default: 7 },
  horizon: { type: Number, default: 0.62 },
  mist: { type: Number, default: 0.6 },
  drift: { type: Number, default: 0.05 },
  parallax: { type: Number, default: 0.03 },
  paintIn: { type: Number, default: 2400 },
  sun: { type: Boolean, default: true },
  sunPosition: { type: Array, default: () => [0.78, 0.74] },
  sunSize: { type: Number, default: 0.07 },
  sunColor: { type: String, default: '' },
  moon: { type: [Boolean, String], default: 'auto' },
  scrollDepth: { type: Number, default: 0.35 },
  inkColor: { type: String, default: '' },
  grain: { type: Number, default: 0.3 },
  clouds: { type: Number, default: 0.35 },
  glow: { type: Number, default: 0.45 },
  birds: { type: Number, default: 5 },
  birdsEvery: { type: Number, default: 14 },
  dprCap: { type: Number, default: 1.5 },
  label: { type: String, default: '' },
  className: { type: String, default: '' },
})

const rootRef = ref(null)
const canvasRef = ref(null)
const glOk = ref(true)
const REDUCED = '(prefers-reduced-motion: reduce)'
const MAX_LAYERS = 5

const snapshot = () => ({
  layers: props.layers, horizon: props.horizon, mist: props.mist, drift: props.drift,
  parallax: props.parallax, paintIn: props.paintIn, sun: props.sun,
  sunPosition: props.sunPosition, sunSize: props.sunSize, sunColor: props.sunColor,
  moon: props.moon, scrollDepth: props.scrollDepth, inkColor: props.inkColor,
  grain: props.grain, seed: props.seed, clouds: props.clouds, glow: props.glow,
  birds: props.birds, birdsEvery: props.birdsEvery,
})
let opts = snapshot()
const ctl = { kick: () => {}, repaint: () => {}, retheme: () => {} }
let teardown = null

onMounted(() => {
  const root = rootRef.value
  const canvas = canvasRef.value
  if (!root || !canvas) return
  const reducedMq = window.matchMedia(REDUCED)
  let raf = 0
  let last = 0
  let time = 0
  let visible = true
  let paintStart = performance.now()
  const ptr = { x: 0, y: 0, tx: 0, ty: 0 }
  let flight = null
  let nextFlightAt = Infinity
  let flightTimer
  const scheduleFlight = (from, first) => {
    const o = opts
    if (o.birds <= 0 || reducedMq.matches) { nextFlightAt = Infinity; return }
    const every = Math.max(1, o.birdsEvery) * 1000
    nextFlightAt = from + (first ? Math.min(every, Math.max(0, o.paintIn) + 1500) : every * (0.6 + 0.8 * Math.random()))
  }
  scheduleFlight(paintStart, true)
  let paper = [1, 1, 1]
  let inkRgb = [0.1, 0.1, 0.1]
  let sunRgb = [0.1, 0.1, 0.1]
  let night = false

  const theme = () => {
    const o = opts
    paper = resolveColor(root, 'backgroundColor')
    inkRgb = (o.inkColor && resolveCssColor(o.inkColor)) || resolveColor(root, 'color')
    night = moonFor(o.moon, paper)
    sunRgb = (!night && o.sunColor && resolveCssColor(o.sunColor)) || inkRgb
  }

  const kick = () => { if (!raf) raf = requestAnimationFrame(frame) }
  const gl = new RidgesGL(canvas, kick)
  if (!gl.ok) {
    glOk.value = false
    root.style.setProperty('--ink-ridges-paint', '1')
    teardown = () => gl.dispose()
    return
  }
  theme()

  function frame(now) {
    raf = 0
    const o = opts
    const reduced = reducedMq.matches
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 0
    last = now
    const p = reduced || o.paintIn <= 0 ? 1 : clamp01((now - paintStart) / o.paintIn)
    if (reduced) { ptr.x = ptr.y = ptr.tx = ptr.ty = 0 }
    else {
      time += dt
      ptr.x = damp(ptr.x, ptr.tx, 6, dt)
      ptr.y = damp(ptr.y, ptr.ty, 6, dt)
    }
    const n = Math.max(1, Math.min(MAX_LAYERS, Math.round(o.layers)))
    const ridges = Array.from({ length: n }, (_, i) => layerAt(i, n, o.horizon))
    const aspect = canvas.width / Math.max(1, canvas.height)
    const drop = reduced || o.scrollDepth <= 0 ? 0 : scrollDrop(-root.getBoundingClientRect().top, root.clientHeight, o.scrollDepth)
    const ridgeOpts = { n, horizon: o.horizon, seed: o.seed, aspect, shift: [ptr.x, ptr.y], drop }
    if (!flight && !reduced && visible && p >= 1 && o.birds > 0 && now >= nextFlightAt) {
      flight = { start: now, duration: 9 + Math.random() * 3, dir: Math.random() < 0.5 ? 1 : -1, count: Math.min(8, Math.round(o.birds)), layer: n >= 3 ? 1 : 0, seed: Math.floor(Math.random() * 1000) }
    }
    let flock = { alpha: 0, birds: [] }
    let flightU = 0
    if (flight) {
      const t = (now - flight.start) / 1000
      if (t >= flight.duration || reduced || o.birds <= 0) { flight = null; scheduleFlight(now, false) }
      else { flock = birdsAt(flight, t, ridgeOpts); flightU = t / flight.duration }
    }
    gl.draw({
      time, seed: o.seed, mist: clamp01(o.mist), drift: reduced ? 0 : Math.max(0, o.drift),
      grain: o.grain, layers: ridges,
      paint: ridges.map((_, i) => ink(paintAt(p, i, n))),
      paintAll: p, shift: [ptr.x, ptr.y], paper, ink: inkRgb, sunColor: sunRgb,
      sun: [o.sunPosition[0], o.sunPosition[1], o.sunSize, o.sun ? 1 : 0],
      inkScale: inkScaleFor(paper), clouds: clamp01(o.clouds), glow: clamp01(o.glow),
      horizonY: layerAt(0, n, o.horizon).base,
      birds: flock.birds, birdAlpha: flock.alpha, birdDir: flight?.dir ?? 1,
      birdLayer: flight ? flight.layer : -1, moon: night, sunGrow: sunBloom(p), drop,
    })
    root.style.setProperty('--ink-ridges-paint', String(p))
    root.style.setProperty('--ink-ridges-flight', String(flightU))
    const settling = Math.abs(ptr.x - ptr.tx) > 1e-4 || Math.abs(ptr.y - ptr.ty) > 1e-4
    const moving = p < 1 || o.drift > 0 || settling || !!flight
    clearTimeout(flightTimer)
    if (!reduced && visible && !document.hidden && moving) raf = requestAnimationFrame(frame)
    else {
      last = 0
      if (!reduced && visible && !document.hidden && Number.isFinite(nextFlightAt)) {
        flightTimer = setTimeout(kick, Math.max(0, nextFlightAt - performance.now()) + 16)
      }
    }
  }

  const resize = new ResizeObserver(([entry]) => {
    const r = entry?.contentRect
    if (!r) return
    const dpr = Math.min(window.devicePixelRatio || 1, props.dprCap)
    gl.resize(Math.max(1, Math.round(r.width * dpr)), Math.max(1, Math.round(r.height * dpr)))
    kick()
  })
  resize.observe(root)

  const io = new IntersectionObserver(([entry]) => {
    visible = !!entry?.isIntersecting
    if (visible) kick()
  })
  io.observe(root)

  const onPointer = (e) => {
    if (reducedMq.matches || opts.parallax <= 0 || e.pointerType === 'touch') return
    const r = root.getBoundingClientRect()
    ptr.tx = ((e.clientX - r.left) / r.width - 0.5) * opts.parallax
    ptr.ty = -((e.clientY - r.top) / r.height - 0.5) * opts.parallax
    kick()
  }
  const onLeave = () => { ptr.tx = 0; ptr.ty = 0; kick() }
  root.addEventListener('pointermove', onPointer)
  root.addEventListener('pointerleave', onLeave)
  const onScroll = () => { if (visible && opts.scrollDepth > 0 && !reducedMq.matches) kick() }
  window.addEventListener('scroll', onScroll, { passive: true })
  const onVisibility = () => kick()
  document.addEventListener('visibilitychange', onVisibility)
  reducedMq.addEventListener('change', onVisibility)
  const onTheme = () => { theme(); kick() }
  const mo = new MutationObserver(onTheme)
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'data-theme', 'style'] })
  const scheme = window.matchMedia('(prefers-color-scheme: dark)')
  scheme.addEventListener('change', onTheme)

  ctl.kick = kick
  ctl.repaint = () => { paintStart = performance.now(); flight = null; scheduleFlight(paintStart, true); kick() }
  ctl.retheme = onTheme
  kick()

  teardown = () => {
    if (raf) cancelAnimationFrame(raf)
    raf = 0
    clearTimeout(flightTimer)
    resize.disconnect(); io.disconnect(); mo.disconnect()
    root.removeEventListener('pointermove', onPointer)
    root.removeEventListener('pointerleave', onLeave)
    window.removeEventListener('scroll', onScroll)
    document.removeEventListener('visibilitychange', onVisibility)
    reducedMq.removeEventListener('change', onVisibility)
    scheme.removeEventListener('change', onTheme)
    gl.dispose()
  }
})

onBeforeUnmount(() => { teardown && teardown() })

watch(() => props.seed, () => { ctl.repaint(); opts = snapshot() })
watch(() => [props.layers, props.horizon, props.mist, props.drift, props.parallax,
  props.sun, props.paintIn, props.sunSize, props.sunPosition, props.grain, props.clouds, props.glow,
  props.birds, props.birdsEvery, props.scrollDepth], () => { opts = snapshot(); ctl.kick() })
watch(() => [props.inkColor, props.sunColor, props.moon], () => { opts = snapshot(); ctl.retheme() })
</script>

<template>
  <div
    ref="rootRef"
    data-ink-ridges=""
    :class="['ink-ridges', className]"
  >
    <canvas
      ref="canvasRef"
      :role="label ? 'img' : undefined"
      :aria-label="label || undefined"
      :aria-hidden="label ? undefined : true"
      :class="['ink-ridges__canvas', !glOk && 'is-hidden']"
    />
    <div v-if="!glOk" aria-hidden="true" class="ink-ridges__fallback" />
    <div v-if="$slots.default" class="ink-ridges__content"><slot /></div>
  </div>
</template>

<style scoped>
.ink-ridges { position: relative; overflow: hidden; isolation: isolate; }
.ink-ridges__canvas { position: absolute; inset: 0; display: block; height: 100%; width: 100%; }
.ink-ridges__canvas.is-hidden { display: none; }
.ink-ridges__fallback {
  position: absolute; inset: 0;
  background: linear-gradient(to bottom, transparent 45%, color-mix(in oklab, currentColor 16%, transparent));
}
.ink-ridges__content { position: relative; z-index: 10; height: 100%; }
</style>
