<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, type ComponentPublicInstance } from 'vue'
import { RouterLink } from 'vue-router'
import { algorithmMap, learningPaths } from '@/data/algorithms'

const props = defineProps<{ variant?: 'home' | 'full' }>()
const isHome = computed(() => props.variant === 'home')

const root = ref<HTMLElement | null>(null)
const nodeEls = new Map<string, HTMLElement>()
const spinePath = ref('')
const viewBox = ref('0 0 1 1')
let observer: ResizeObserver | null = null
let measureTimer = 0

function bindNode(id: string) {
  return (el: Element | ComponentPublicInstance | null) => {
    if (el instanceof HTMLElement) nodeEls.set(id, el)
    else nodeEls.delete(id)
  }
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
}

function schedule(): void {
  window.clearTimeout(measureTimer)
  measureTimer = window.setTimeout(measure, 40)
}

onMounted(async () => {
  await nextTick()
  measure()
  window.addEventListener('resize', schedule)
  if (root.value) {
    observer = new ResizeObserver(schedule)
    observer.observe(root.value)
  }
  window.setTimeout(measure, 320)
})

onBeforeUnmount(() => {
  window.clearTimeout(measureTimer)
  window.removeEventListener('resize', schedule)
  observer?.disconnect()
})
</script>

<template>
  <div ref="root" class="path-timeline" :class="{ 'is-home': isHome }">
    <svg class="path-spine" :viewBox="viewBox" preserveAspectRatio="none" aria-hidden="true">
      <path v-if="spinePath" :d="spinePath" />
    </svg>

    <div
      v-for="(path, index) in learningPaths"
      :id="path.id"
      :key="path.id"
      class="path-stop scroll-mt-24"
      :class="index % 2 === 0 ? 'is-left' : 'is-right'"
    >
      <div :ref="bindNode(path.id)" class="path-node" aria-hidden="true">
        <span class="num">{{ String(index + 1).padStart(2, '0') }}</span>
      </div>

      <component
        :is="isHome ? RouterLink : 'div'"
        :to="isHome ? `/paths#${path.id}` : undefined"
        v-tilt="{ max: 2.5, color: 'var(--color-brand)', glow: 120 }"
        class="path-card block"
      >
        <p class="num text-[10px] tracking-[0.14em] text-ink-subtle uppercase">
          Route {{ String(index + 1).padStart(2, '0') }} · {{ path.steps.length }} stops
        </p>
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
            class="rounded-full border border-line px-2.5 py-1 text-[11px] text-ink-muted"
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
  gap: 40px;
}

.path-spine {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  overflow: visible;
  pointer-events: none;
}

.path-spine path {
  fill: none;
  stroke: color-mix(in srgb, var(--color-ink-subtle) 65%, transparent);
  stroke-width: 2;
  stroke-linecap: round;
  stroke-dasharray: 2 8;
}

.path-stop {
  position: relative;
  width: 72%;
}

.path-stop.is-left {
  margin-right: auto;
}

.path-stop.is-right {
  margin-left: auto;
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
}

.is-left .path-node {
  right: -15px;
}

.is-right .path-node {
  left: -15px;
}

.path-card {
  border: 1px solid var(--color-line);
  border-left: 2px solid var(--color-brand);
  border-radius: 3px;
  background: var(--color-paper);
  padding: 16px 18px;
  transition:
    border-color 160ms ease,
    background-color 160ms ease;
}

.path-card:hover {
  border-color: var(--color-line-strong);
  border-left-color: var(--color-brand);
  background: color-mix(in srgb, var(--color-brand-soft) 32%, var(--color-paper));
}

.is-left .path-card {
  margin-right: 16px;
}

.is-right .path-card {
  margin-left: 16px;
}

/* 首页：画廊式大幅时间轴 */
.path-timeline.is-home {
  gap: 46px;
  padding: 8px 0;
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
