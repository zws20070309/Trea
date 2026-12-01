<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, type ComponentPublicInstance } from 'vue'
import { RouterLink } from 'vue-router'
import { algorithmMap, learningPaths } from '@/data/algorithms'

const props = defineProps<{ variant?: 'home' | 'full' }>()
const isHome = computed(() => props.variant === 'home')
const reduced =
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

const root = ref<HTMLElement | null>(null)
const spineEl = ref<SVGPathElement | null>(null)
const nodeEls = new Map<string, HTMLElement>()
const spinePath = ref('')
const viewBox = ref('0 0 1 1')
const pathLength = ref(0)
const activeRoute = ref(0)
const ready = ref(reduced)
const paused = ref(false)

let observer: ResizeObserver | null = null
let visibilityObserver: IntersectionObserver | null = null
let measureTimer = 0
let cycleTimer = 0
let visible = true

const routeProgress = computed(() =>
  learningPaths.length <= 1 ? 0 : activeRoute.value / (learningPaths.length - 1),
)

const glowStyle = computed(() => {
  const length = Math.max(1, pathLength.value)
  const arc = Math.max(18, length * 0.16)
  return {
    strokeDasharray: `${arc.toFixed(1)} ${length.toFixed(1)}`,
    strokeDashoffset: `${(-length * routeProgress.value + arc / 2).toFixed(1)}`,
  }
})

function bindNode(id: string) {
  return (el: Element | ComponentPublicInstance | null) => {
    if (el instanceof HTMLElement) nodeEls.set(id, el)
    else nodeEls.delete(id)
  }
}

function measurePathLength(): void {
  pathLength.value = spineEl.value?.getTotalLength() ?? 0
}

function measure(): void {
  const rootEl = root.value
  if (!rootEl) return
  const rootRect = rootEl.getBoundingClientRect()
  const width = Math.max(1, Math.round(rootRect.width))
  const height = Math.max(1, Math.round(rootRect.height))
  viewBox.value = `0 0 ${width} ${height}`
  const points = learningPaths.map((path) => {
    const node = nodeEls.get(path.id)
    if (!node) return null
    const rect = node.getBoundingClientRect()
    return {
      x: rect.left + rect.width / 2 - rootRect.left,
      y: rect.top + rect.height / 2 - rootRect.top,
    }
  })
  const valid = points.filter((point): point is { x: number; y: number } => Boolean(point))
  if (valid.length < 2) {
    spinePath.value = ''
    pathLength.value = 0
    return
  }
  let d = `M${valid[0]!.x.toFixed(1)} ${valid[0]!.y.toFixed(1)}`
  for (let index = 1; index < valid.length; index++) {
    const from = valid[index - 1]!
    const to = valid[index]!
    const midY = (from.y + to.y) / 2
    d += ` C${from.x.toFixed(1)} ${midY.toFixed(1)}, ${to.x.toFixed(1)} ${midY.toFixed(1)}, ${to.x.toFixed(1)} ${to.y.toFixed(1)}`
  }
  spinePath.value = d
  nextTick(measurePathLength)
}

function schedule(): void {
  window.clearTimeout(measureTimer)
  measureTimer = window.setTimeout(measure, 40)
}

function startCycle(): void {
  if (reduced || cycleTimer) return
  cycleTimer = window.setInterval(() => {
    if (!visible || paused.value) return
    activeRoute.value = (activeRoute.value + 1) % learningPaths.length
  }, 3200)
}

onMounted(async () => {
  await nextTick()
  measure()
  window.setTimeout(measure, 240)
  window.addEventListener('resize', schedule)
  if (root.value) {
    observer = new ResizeObserver(schedule)
    observer.observe(root.value)
    if ('IntersectionObserver' in window) {
      visibilityObserver = new IntersectionObserver(
        (entries) => {
          visible = entries.some((entry) => entry.isIntersecting)
        },
        { threshold: 0.08 },
      )
      visibilityObserver.observe(root.value)
    }
  }
  window.requestAnimationFrame(() => {
    ready.value = true
  })
  startCycle()
})

onBeforeUnmount(() => {
  window.clearTimeout(measureTimer)
  window.clearInterval(cycleTimer)
  window.removeEventListener('resize', schedule)
  observer?.disconnect()
  visibilityObserver?.disconnect()
})
</script>

<template>
  <div
    ref="root"
    class="path-timeline"
    :class="{ 'is-home': isHome, 'is-ready': ready }"
    @focusin="paused = true"
    @focusout="paused = false"
  >
    <svg class="path-spine" :viewBox="viewBox" preserveAspectRatio="none" aria-hidden="true">
      <path v-if="spinePath" ref="spineEl" class="path-spine-base" :d="spinePath" />
      <path v-if="spinePath" class="path-spine-glow" :d="spinePath" :style="glowStyle" />
    </svg>

    <div
      v-for="(path, index) in learningPaths"
      :id="path.id"
      :key="path.id"
      class="path-stop scroll-mt-24"
      :class="[
        index % 2 === 0 ? 'is-left' : 'is-right',
        {
          'is-current': activeRoute === index,
          'is-past': index < activeRoute,
        },
      ]"
      :style="{ '--stop-index': index }"
      @pointerenter="paused = true"
      @pointerleave="paused = false"
    >
      <div :ref="bindNode(path.id)" class="path-node" aria-hidden="true">
        <span class="num">{{ String(index + 1).padStart(2, '0') }}</span>
        <span v-if="activeRoute === index" class="path-node-pulse" />
      </div>

      <component
        :is="isHome ? RouterLink : 'div'"
        :to="isHome ? `/paths#${path.id}` : undefined"
        v-tilt="{ max: 2.5, color: 'var(--color-brand)', spread: 110 }"
        class="path-card block"
      >
        <span class="path-ghost num" aria-hidden="true">{{ String(index + 1).padStart(2, '0') }}</span>

        <div class="path-meta">
          <span class="num">Route {{ String(index + 1).padStart(2, '0') }} · {{ path.steps.length }} stops</span>
          <span class="route-meter" aria-hidden="true">
            <i
              v-for="tick in 4"
              :key="tick"
              :class="{ 'is-on': tick - 1 === index, 'is-past': tick - 1 < index }"
            />
          </span>
        </div>

        <h3 class="mt-1.5 font-semibold tracking-tight text-ink" :class="isHome ? 'text-[18px]' : 'text-lg'">
          {{ path.title }}
        </h3>
        <p class="mt-1 text-xs text-ink-subtle">{{ path.audience }}</p>
        <p class="mt-2 text-[13px] leading-relaxed text-ink-muted">{{ path.description }}</p>

        <ol v-if="!isHome" class="mt-4 divide-y divide-line rounded border border-line bg-paper-2/60">
          <li v-for="(step, stepIndex) in path.steps" :key="step.id">
            <RouterLink
              :to="`/algorithms/${step.id}`"
              class="flex items-start gap-3 px-3 py-2.5 transition-colors duration-150 hover:bg-paper"
            >
              <span class="num mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-line-strong text-[10px] text-ink-subtle">
                {{ stepIndex + 1 }}
              </span>
              <span class="min-w-0 flex-1">
                <span class="flex flex-wrap items-baseline gap-2">
                  <span class="text-[13px] font-medium text-ink">{{ algorithmMap[step.id]?.name ?? step.id }}</span>
                  <span class="num text-[10px] text-ink-subtle">{{ algorithmMap[step.id]?.en }}</span>
                </span>
                <span class="mt-0.5 block text-[12px] leading-relaxed text-ink-muted">{{ step.note }}</span>
              </span>
              <span class="mt-0.5 shrink-0 text-[11px] text-brand">→</span>
            </RouterLink>
          </li>
        </ol>

        <div v-else class="mt-4 flex flex-wrap items-center gap-1.5">
          <span
            v-for="step in path.steps.slice(0, 4)"
            :key="step.id"
            class="path-chip"
          >
            {{ algorithmMap[step.id]?.name ?? step.id }}
          </span>
          <span v-if="path.steps.length > 4" class="num text-[10px] text-ink-subtle">
            +{{ path.steps.length - 4 }}
          </span>
        </div>

        <span v-if="isHome" class="mt-3 inline-flex items-center gap-1 text-[12px] font-medium text-brand">
          查看完整路线 <span aria-hidden="true">→</span>
        </span>
      </component>
    </div>
  </div>
</template>

<style scoped>
.path-timeline {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 42px;
  padding: 6px 0;
}

.path-spine {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  overflow: visible;
  pointer-events: none;
}

.path-spine-base {
  fill: none;
  stroke: color-mix(in srgb, var(--color-ink-subtle) 52%, transparent);
  stroke-width: 1.4;
  stroke-linecap: round;
  stroke-dasharray: 3 7;
}

.path-spine-glow {
  fill: none;
  stroke: var(--color-brand);
  stroke-width: 2.4;
  stroke-linecap: round;
  filter: drop-shadow(0 0 4px color-mix(in srgb, var(--color-brand) 45%, transparent));
  transition: stroke-dashoffset 880ms cubic-bezier(0.16, 1, 0.3, 1);
}

.path-stop {
  position: relative;
  width: 72%;
  opacity: 0;
}

.path-stop.is-left {
  margin-right: auto;
}

.path-stop.is-right {
  margin-left: auto;
}

.is-ready .path-stop {
  animation: path-stop-in 680ms cubic-bezier(0.16, 1, 0.3, 1) calc(var(--stop-index, 0) * 120ms) both;
}

@keyframes path-stop-in {
  from {
    opacity: 0;
    transform: translateY(18px) scale(0.99);
  }
  to {
    opacity: 1;
    transform: none;
  }
}

.path-node {
  position: absolute;
  top: 20px;
  z-index: 2;
  display: flex;
  width: 30px;
  height: 30px;
  align-items: center;
  justify-content: center;
  border: 1px solid var(--color-line-strong);
  border-radius: 50%;
  background: var(--color-paper);
  font-size: 10px;
  color: var(--color-ink-subtle);
  box-shadow: 0 0 0 4px var(--color-paper);
  transition:
    background-color 380ms ease,
    border-color 380ms ease,
    color 380ms ease,
    transform 380ms cubic-bezier(0.16, 1, 0.3, 1),
    box-shadow 380ms ease;
}

.is-left .path-node {
  right: -15px;
}

.is-right .path-node {
  left: -15px;
}

.path-stop.is-past .path-node {
  border-color: color-mix(in srgb, var(--color-brand) 52%, var(--color-line-strong));
  color: var(--color-brand);
}

.path-stop.is-current .path-node {
  transform: scale(1.16);
  border-color: var(--color-brand);
  background: var(--color-brand);
  color: var(--color-paper);
  box-shadow:
    0 0 0 4px var(--color-paper),
    0 0 0 8px color-mix(in srgb, var(--color-brand) 14%, transparent);
}

.path-node-pulse {
  position: absolute;
  inset: -5px;
  border: 1px solid var(--color-brand);
  border-radius: 50%;
  opacity: 0;
  animation: path-node-pulse 2.2s cubic-bezier(0, 0, 0.2, 1) infinite;
}

@keyframes path-node-pulse {
  0% {
    opacity: 0.55;
    transform: scale(0.86);
  }
  70% {
    opacity: 0;
    transform: scale(1.55);
  }
  100% {
    opacity: 0;
    transform: scale(1.55);
  }
}

.path-card {
  position: relative;
  overflow: hidden;
  border: 1px solid var(--color-line);
  border-left: 2px solid var(--color-brand);
  border-radius: 3px;
  background: var(--color-paper);
  padding: 16px 18px;
  transition:
    opacity 720ms cubic-bezier(0.16, 1, 0.3, 1),
    transform 720ms cubic-bezier(0.16, 1, 0.3, 1),
    border-color 300ms ease,
    background-color 300ms ease,
    box-shadow 300ms ease;
}

.path-card:hover {
  border-color: var(--color-line-strong);
  border-left-color: var(--color-brand);
  background: color-mix(in srgb, var(--color-brand-soft) 32%, var(--color-paper));
}

.path-card:focus-visible {
  outline-offset: -2px;
  border-radius: 3px;
}

.is-left .path-card {
  margin-right: 16px;
}

.is-right .path-card {
  margin-left: 16px;
}

.path-ghost {
  position: absolute;
  top: -12px;
  right: 8px;
  font-size: 62px;
  font-weight: 600;
  line-height: 1;
  color: var(--color-brand);
  opacity: 0.06;
  transition: opacity 500ms ease;
  pointer-events: none;
}

.path-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  font-size: 10px;
  letter-spacing: 0.14em;
  color: var(--color-ink-subtle);
  text-transform: uppercase;
}

.route-meter {
  display: inline-flex;
  gap: 3px;
}

.route-meter i {
  display: block;
  width: 10px;
  height: 2px;
  background: var(--color-line);
  transition: background-color 420ms ease;
}

.route-meter i.is-on {
  background: var(--color-brand);
}

.route-meter i.is-past {
  background: color-mix(in srgb, var(--color-brand) 34%, var(--color-line));
}

.path-chip {
  border: 1px solid var(--color-line);
  border-radius: 999px;
  padding: 3px 9px;
  font-size: 11px;
  color: var(--color-ink-muted);
  background: color-mix(in srgb, var(--color-paper) 86%, transparent);
  transition:
    border-color 300ms ease,
    color 300ms ease;
}

.path-stop.is-current .path-chip {
  border-color: color-mix(in srgb, var(--color-brand) 32%, var(--color-line));
  color: var(--color-ink);
}

/* 首页：把非当前步骤的卡片压暗，形成 1→4 的呼吸式淡入淡出 */
.path-timeline.is-home .path-card {
  opacity: 0.7;
}

.path-timeline.is-home .path-stop.is-current .path-card {
  opacity: 1;
  transform: translateY(-2px);
  border-color: color-mix(in srgb, var(--color-brand) 28%, var(--color-line));
  background: color-mix(in srgb, var(--color-brand-soft) 22%, var(--color-paper));
  box-shadow: 0 18px 36px -30px color-mix(in srgb, var(--color-brand) 55%, transparent);
}

.path-timeline.is-home .path-stop:hover .path-card,
.path-timeline.is-home .path-stop:focus-within .path-card {
  opacity: 1;
}

.path-stop.is-current .path-ghost {
  opacity: 0.12;
}

/* 首页：画廊式大幅时间轴 */
.path-timeline.is-home {
  gap: 46px;
  padding: 10px 0;
}

.is-home .path-stop {
  width: 64%;
}

.is-home .path-card {
  padding: 20px 24px;
}

.is-home .path-node {
  top: 24px;
  width: 34px;
  height: 34px;
  font-size: 11px;
}

.is-home .is-left .path-node {
  right: -17px;
}

.is-home .is-right .path-node {
  left: -17px;
}

@media (prefers-reduced-motion: reduce) {
  .path-stop {
    opacity: 1;
  }

  .is-ready .path-stop {
    animation: none;
  }

  .path-node-pulse {
    animation: none;
  }
}

@media (max-width: 899px) {
  .path-stop,
  .is-home .path-stop {
    width: 100%;
    padding-left: 44px;
    margin-left: 0;
    margin-right: 0;
  }

  .path-stop.is-right,
  .is-home .path-stop.is-right {
    width: calc(100% - 16px);
    margin-left: 16px;
  }

  .path-node,
  .is-home .path-node {
    top: 16px;
    left: 6px;
    right: auto;
  }

  .path-card,
  .is-left .path-card,
  .is-right .path-card,
  .is-home .path-card {
    margin-left: 0;
    margin-right: 0;
  }
}
</style>
