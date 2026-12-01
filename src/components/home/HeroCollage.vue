<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, type ComponentPublicInstance } from 'vue'
import HeroViz from '@/components/viz/HeroViz.vue'
import SpecimenPlate from './SpecimenPlate.vue'
import type { SpecimenKind } from './specimen'

interface PlateDef {
  id: string
  kind: SpecimenKind
  label: string
  meta: string
  position: string
  to: string
  ariaLabel: string
  depth: number
  lift: number
  rot: number
  delay: number
}

const plates: PlateDef[] = [
  {
    id: 'cluster',
    kind: 'cluster',
    label: 'CLUSTERING',
    meta: 'K-MEANS · K=3',
    position: 'plate-cluster',
    to: '/algorithms?category=clustering',
    ariaLabel: '聚类示意图：查看分类与聚类算法',
    depth: 14,
    lift: 38,
    rot: -5,
    delay: 160,
  },
  {
    id: 'butterfly',
    kind: 'butterfly',
    label: 'BIFURCATION',
    meta: 'SIR · λ-SWEEP',
    position: 'plate-butterfly',
    to: '/algorithms/sir',
    ariaLabel: '分岔与参数扫描示意图：查看 SIR 传染病模型',
    depth: 20,
    lift: 46,
    rot: 4,
    delay: 260,
  },
  {
    id: 'contour',
    kind: 'contour',
    label: 'CONTOURS',
    meta: 'SA · MIN f(x,y)',
    position: 'plate-contour',
    to: '/algorithms/sa',
    ariaLabel: '等高线示意图：查看模拟退火',
    depth: 10,
    lift: 28,
    rot: 3,
    delay: 360,
  },
  {
    id: 'notes',
    kind: 'notes',
    label: 'FIELD NOTES',
    meta: 'OLS · 13 CITIES',
    position: 'plate-notes',
    to: '/algorithms/ols',
    ariaLabel: '现场笔记示意图：查看最小二乘回归',
    depth: 16,
    lift: 40,
    rot: -3,
    delay: 460,
  },
]

function plateColor(kind: SpecimenKind): string {
  if (kind === 'cluster') return 'var(--color-cat-cluster)'
  if (kind === 'butterfly') return 'var(--color-cat-pred)'
  if (kind === 'contour') return 'var(--color-equiv)'
  return 'var(--color-ink-subtle)'
}

const root = ref<HTMLDivElement | null>(null)
const core = ref<HTMLDivElement | null>(null)
const plateEls = new Map<string, HTMLElement>()
const lineEls = new Map<string, HTMLElement>()

let mx = 0
let my = 0
let progress = 0
let frame = 0
let resizeObserver: ResizeObserver | null = null

function bindEl(
  store: Map<string, HTMLElement>,
  id: string,
): (el: Element | ComponentPublicInstance | null) => void {
  return (el) => {
    if (el instanceof HTMLElement) store.set(id, el)
    else store.delete(id)
  }
}

const bindPlate = (id: string) => bindEl(plateEls, id)
const bindLine = (id: string) => bindEl(lineEls, id)

function measureLines(): void {
  const rootEl = root.value
  const coreEl = core.value
  if (!rootEl || !coreEl) return
  const rootRect = rootEl.getBoundingClientRect()
  const coreRect = coreEl.getBoundingClientRect()
  const startX = coreRect.left + coreRect.width / 2 - rootRect.left
  const startY = coreRect.top + coreRect.height / 2 - rootRect.top

  for (const plate of plates) {
    const line = lineEls.get(plate.id)
    const plateEl = plateEls.get(plate.id)
    if (!line || !plateEl) continue
    const plateRect = plateEl.getBoundingClientRect()
    const endX = plateRect.left + plateRect.width / 2 - rootRect.left
    const endY = plateRect.top + plateRect.height / 2 - rootRect.top
    const dx = endX - startX
    const dy = endY - startY
    line.style.left = `${startX}px`
    line.style.top = `${startY}px`
    line.style.width = `${Math.hypot(dx, dy)}px`
    line.style.transform = `rotate(${(Math.atan2(dy, dx) * 180) / Math.PI}deg)`
    line.style.opacity = rootEl.clientWidth >= 900 ? '1' : '0'
  }
}

function applyMotion(): void {
  const el = root.value
  if (!el) return
  el.style.setProperty('--mx', mx.toFixed(3))
  el.style.setProperty('--my', my.toFixed(3))
  el.style.setProperty('--p', progress.toFixed(3))
  measureLines()
}

function schedule(): void {
  if (frame) return
  frame = requestAnimationFrame(() => {
    frame = 0
    applyMotion()
  })
}

function updateProgress(): void {
  const el = root.value
  if (!el) return
  const rect = el.getBoundingClientRect()
  progress = Math.max(0, Math.min(0.9, -rect.top / Math.max(1, rect.height)))
}

function onScroll(): void {
  updateProgress()
  schedule()
}

function onPointerMove(event: PointerEvent): void {
  if (event.pointerType === 'touch') return
  // 全局跟随：以视口中心为原点，不再要求鼠标进入拼贴区域。
  mx = Math.max(-1, Math.min(1, (event.clientX / window.innerWidth) * 2 - 1))
  my = Math.max(-1, Math.min(1, (event.clientY / window.innerHeight) * 2 - 1))
  schedule()
}

function onPointerLeave(): void {
  mx = 0
  my = 0
  schedule()
}

onMounted(() => {
  window.addEventListener('scroll', onScroll, { passive: true })
  window.addEventListener('resize', schedule)
  window.addEventListener('pointermove', onPointerMove, { passive: true })
  window.addEventListener('blur', onPointerLeave)
  document.addEventListener('pointerleave', onPointerLeave)
  if (root.value) {
    resizeObserver = new ResizeObserver(schedule)
    resizeObserver.observe(root.value)
  }
  updateProgress()
  void nextTick(() => {
    applyMotion()
    schedule()
  })
})

onBeforeUnmount(() => {
  window.removeEventListener('scroll', onScroll)
  window.removeEventListener('resize', schedule)
  window.removeEventListener('pointermove', onPointerMove)
  window.removeEventListener('blur', onPointerLeave)
  document.removeEventListener('pointerleave', onPointerLeave)
  resizeObserver?.disconnect()
  if (frame) cancelAnimationFrame(frame)
})
</script>

<template>
  <div ref="root" class="hero-collage relative mx-auto w-full">
    <div class="hero-glow collage-glow pointer-events-none absolute" aria-hidden="true" />

    <div
      v-for="plate in plates"
      :key="`line-${plate.id}`"
      :ref="bindLine(plate.id)"
      class="connector"
      aria-hidden="true"
    >
      <span class="connector-line" :style="{ animationDelay: `${plate.delay + 220}ms` }" />
    </div>

    <div ref="core" class="core" aria-label="蚁群算法实时画布">
      <div class="core-enter">
        <div class="selection-meta" aria-hidden="true">
          <span class="sel-label">LIVE CANVAS</span>
          <span class="sel-size">13 CITIES · 14 ANTS</span>
        </div>
        <HeroViz class="hero-viz" />
      </div>
    </div>

    <div
      v-for="plate in plates"
      :key="plate.id"
      :ref="bindPlate(plate.id)"
      class="plate"
      :class="plate.position"
      :style="{
        '--depth': plate.depth,
        '--lift': plate.lift,
        '--rot': plate.rot,
      }"
    >
      <div class="plate-enter" :style="{ animationDelay: `${plate.delay}ms` }">
        <RouterLink
          v-tilt="{ max: 5, color: plateColor(plate.kind), spread: 120 }"
          :to="plate.to"
          class="plate-link block h-full"
          :aria-label="plate.ariaLabel"
        >
          <SpecimenPlate :kind="plate.kind" :label="plate.label" :meta="plate.meta" />
        </RouterLink>
      </div>
    </div>
  </div>
</template>

<style scoped>
.hero-collage {
  --mx: 0;
  --my: 0;
  --p: 0;
  position: relative;
  height: clamp(420px, 46vw, 570px);
  max-width: 780px;
}

.collage-glow {
  inset: -20% -14% -30%;
}

.core {
  position: absolute;
  top: 50%;
  left: 50%;
  z-index: 3;
  width: min(60%, 470px);
  transform: translate(-50%, -50%)
    translate3d(
      calc(var(--mx) * 6 * 1px),
      calc(var(--my) * 6 * 1px - var(--p) * 20 * 1px),
      0
    );
}

.core-enter {
  animation: core-in 920ms cubic-bezier(0.16, 1, 0.3, 1) 120ms both;
}

.selection-meta {
  position: absolute;
  inset: 0;
  z-index: 2;
  pointer-events: none;
}

.sel-label,
.sel-size {
  position: absolute;
  padding: 0 5px;
  font-family: var(--font-mono);
  font-size: 9px;
  letter-spacing: 0.12em;
  white-space: nowrap;
  background: var(--color-paper);
}

.sel-label {
  top: -20px;
  left: 50%;
  color: var(--color-brand);
  text-transform: uppercase;
  transform: translateX(-50%);
}

.sel-size {
  bottom: -20px;
  left: 50%;
  color: var(--color-ink-subtle);
  transform: translateX(-50%);
}

.plate {
  position: absolute;
  z-index: 2;
  transform: translate3d(
      calc(var(--mx) * var(--depth) * 1px),
      calc(var(--my) * var(--depth) * 1px - var(--p) * var(--lift) * 1px),
      0
    )
    rotate(calc(var(--rot) * 1deg));
}

.plate-enter {
  height: 100%;
  animation: plate-in 940ms cubic-bezier(0.16, 1, 0.3, 1) both;
}

.plate-cluster {
  top: 2%;
  left: 0;
  width: 27%;
  height: 33%;
}

.plate-butterfly {
  top: 0;
  right: 0;
  width: 30%;
  height: 28%;
}

.plate-contour {
  bottom: 3%;
  left: 5%;
  width: 24%;
  height: 27%;
}

.plate-notes {
  right: 2%;
  bottom: 0;
  width: 28%;
  height: 26%;
}

.connector {
  position: absolute;
  z-index: 1;
  height: 1px;
  transform-origin: 0 50%;
  pointer-events: none;
  transition: opacity 220ms ease;
}

.connector-line {
  display: block;
  width: 100%;
  height: 1px;
  background: color-mix(in srgb, var(--color-ink) 32%, transparent);
  transform-origin: left center;
  animation: line-grow 760ms cubic-bezier(0.16, 1, 0.3, 1) both;
}

@keyframes core-in {
  from {
    opacity: 0;
    transform: scale(0.965);
  }
  to {
    opacity: 1;
    transform: none;
  }
}

@keyframes plate-in {
  from {
    opacity: 0;
    transform: translateY(22px) scale(0.93);
    filter: blur(3px);
  }
  to {
    opacity: 1;
    transform: none;
    filter: blur(0);
  }
}

@keyframes line-grow {
  from {
    transform: scaleX(0);
  }
  to {
    transform: scaleX(1);
  }
}

.plate-enter :deep(.specimen) {
  box-shadow: 0 18px 40px -34px color-mix(in srgb, var(--color-ink) 55%, transparent);
}

.plate-link {
  border-radius: 2px;
  transition:
    border-color 180ms ease,
    box-shadow 180ms ease;
}

.plate-link:hover {
  box-shadow: 0 14px 34px -26px color-mix(in srgb, var(--color-ink) 55%, transparent);
}

@media (max-width: 1279px) {
  .hero-collage {
    height: 440px;
  }

  .core {
    width: 76%;
  }

  .hero-viz :deep(canvas) {
    height: 270px;
  }

  .plate-cluster {
    width: 27%;
    height: 31%;
  }

  .plate-butterfly {
    width: 29%;
    height: 27%;
  }

  .plate-contour {
    width: 25%;
    height: 26%;
  }

  .plate-notes {
    width: 28%;
    height: 25%;
  }
}

@media (max-width: 899px) {
  .hero-collage {
    height: 390px;
    max-width: 620px;
  }

  .core {
    width: 72%;
  }

  .hero-viz :deep(canvas) {
    height: 210px;
  }

  .plate-cluster {
    top: 0;
    left: 0;
    width: 30%;
    height: 28%;
  }

  .plate-butterfly {
    top: 0;
    right: 0;
    width: 31%;
    height: 26%;
  }

  .plate-contour {
    bottom: 0;
    left: 1%;
    width: 29%;
    height: 25%;
  }

  .plate-notes {
    right: 0;
    bottom: 0;
    width: 30%;
    height: 24%;
  }

  .sel-label,
  .sel-size {
    font-size: 8px;
  }
}

@media (max-width: 520px) {
  .hero-collage {
    height: 360px;
  }

  .core {
    width: 62%;
  }

  .hero-viz :deep(canvas) {
    height: 160px;
  }

  .plate-cluster,
  .plate-butterfly {
    width: 32%;
    height: 26%;
  }

  .plate-contour,
  .plate-notes {
    width: 31%;
    height: 24%;
  }
}

@media (prefers-reduced-motion: reduce) {
  .core-enter,
  .plate-enter,
  .connector-line {
    animation: none;
  }

  .core,
  .plate {
    transform: translate(-50%, -50%);
  }

  .plate {
    transform: none;
  }
}
</style>
