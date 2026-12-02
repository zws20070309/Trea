<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, type ComponentPublicInstance } from 'vue'
import { RouterLink } from 'vue-router'
import { algorithmMap, categoryOf, learningPaths } from '@/data/algorithms'

const totalStops = learningPaths.reduce((sum, route) => sum + route.steps.length, 0)
const reduced =
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

const accents = [
  'var(--color-cat-data)',
  'var(--color-cat-opt)',
  'var(--color-cat-eval)',
  'var(--color-cat-cluster)',
]

const activeIndex = ref(0)
let observer: IntersectionObserver | null = null

const progress = computed(() =>
  learningPaths.length <= 1 ? 0 : activeIndex.value / (learningPaths.length - 1),
)

function scrollTo(id: string): void {
  const target = document.getElementById(id)
  if (!target) return
  target.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' })
}

function bindSection(id: string) {
  return (el: Element | ComponentPublicInstance | null) => {
    if (el instanceof HTMLElement) sections.set(id, el)
    else sections.delete(id)
  }
}

const sections = new Map<string, HTMLElement>()

onMounted(() => {
  if (typeof IntersectionObserver === 'undefined') return
  observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue
        const index = learningPaths.findIndex((route) => route.id === entry.target.id)
        if (index >= 0) activeIndex.value = index
      }
    },
    { rootMargin: '-24% 0px -58% 0px', threshold: 0 },
  )
  for (const route of learningPaths) {
    const element = sections.get(route.id)
    if (element) observer.observe(element)
  }
})

onBeforeUnmount(() => {
  observer?.disconnect()
})

function routeMeta(index: number): string {
  const route = learningPaths[index]!
  return `Route ${String(index + 1).padStart(2, '0')} · ${route.steps.length} stops`
}

function startOf(index: number): string {
  const first = learningPaths[index]!.steps[0]
  return first ? (algorithmMap[first.id]?.name ?? first.id) : '第一个算法'
}
</script>

<template>
  <div class="atlas">
    <div class="atlas-grid">
      <aside class="atlas-index" aria-label="路线索引">
        <p class="atlas-kicker">
          <span class="atlas-kicker-rule" aria-hidden="true" />
          Route index
        </p>

        <div class="atlas-index-body">
          <span class="atlas-rail" aria-hidden="true">
            <span class="atlas-rail-fill" :style="{ transform: `scaleY(${progress})` }" />
          </span>
          <ol class="atlas-list">
            <li v-for="(route, index) in learningPaths" :key="route.id">
              <button
                type="button"
                class="atlas-item"
                :class="{ 'is-active': activeIndex === index }"
                :aria-current="activeIndex === index ? 'true' : undefined"
                @click="scrollTo(route.id)"
              >
                <span class="atlas-item-num num">{{ String(index + 1).padStart(2, '0') }}</span>
                <span class="atlas-item-main">
                  <span class="atlas-item-title">{{ route.title }}</span>
                  <span class="atlas-item-meta">{{ route.audience }} · {{ route.steps.length }} 站</span>
                </span>
                <span class="atlas-item-dot" aria-hidden="true" />
              </button>
            </li>
          </ol>
        </div>

        <dl class="atlas-stats">
          <div>
            <dt>路线</dt>
            <dd class="num">{{ String(learningPaths.length).padStart(2, '0') }}</dd>
          </div>
          <div>
            <dt>节点</dt>
            <dd class="num">{{ totalStops }}</dd>
          </div>
        </dl>

        <p class="atlas-note">
          顺序按「前置概念」排列，不按难度。TOPSIS 依赖权重，所以排在 AHP 与熵权法之后；
          蚁群与遗传都依赖「如何表示一个解」，所以排在动态规划之后。比赛里可以按题目跳读。
        </p>
      </aside>

      <div class="atlas-routes">
        <article
          v-for="(route, index) in learningPaths"
          :id="route.id"
          :key="route.id"
          :ref="bindSection(route.id)"
          class="route-sheet"
          :style="{ '--accent': accents[index % accents.length], '--i': index }"
        >
          <span class="route-ghost num" aria-hidden="true">{{ String(index + 1).padStart(2, '0') }}</span>

          <header class="route-head">
            <div class="route-head-main">
              <span class="route-number num" aria-hidden="true">{{ String(index + 1).padStart(2, '0') }}</span>
              <div class="route-heading">
                <p class="route-meta">{{ routeMeta(index) }} · 建议顺序</p>
                <h2 class="route-title">{{ route.title }}</h2>
                <p class="route-audience">{{ route.audience }}</p>
              </div>
            </div>

            <span class="route-sigil" aria-hidden="true">
              <svg
                v-if="route.id === 'basics'"
                viewBox="0 0 64 64"
                fill="none"
                stroke="currentColor"
                stroke-width="1.4"
                stroke-linecap="round"
                stroke-linejoin="round"
              >
                <path d="M10 50h44M10 50V14" opacity="0.35" />
                <path d="M12 43C24 38 36 30 53 23" />
                <circle cx="18" cy="42" r="2.2" fill="currentColor" stroke="none" />
                <circle cx="27" cy="35" r="2.2" fill="currentColor" stroke="none" />
                <circle cx="36" cy="33" r="2.2" fill="currentColor" stroke="none" />
                <circle cx="45" cy="27" r="2.2" fill="currentColor" stroke="none" />
                <circle cx="50" cy="24" r="2.2" fill="currentColor" stroke="none" />
              </svg>
              <svg
                v-else-if="route.id === 'optimize'"
                viewBox="0 0 64 64"
                fill="none"
                stroke="currentColor"
                stroke-width="1.4"
                stroke-linecap="round"
                stroke-linejoin="round"
              >
                <ellipse cx="32" cy="33" rx="23" ry="14" opacity="0.3" />
                <ellipse cx="32" cy="33" rx="14" ry="8" opacity="0.45" />
                <ellipse cx="32" cy="33" rx="6" ry="3.5" opacity="0.6" />
                <path d="M10 15c9 2 4 12 13 14s3 10 12 12" />
                <circle cx="35" cy="41" r="2.3" fill="currentColor" stroke="none" />
              </svg>
              <svg
                v-else-if="route.id === 'evaluate-predict'"
                viewBox="0 0 64 64"
                fill="none"
                stroke="currentColor"
                stroke-width="1.4"
                stroke-linecap="round"
                stroke-linejoin="round"
              >
                <path d="M10 53h44" opacity="0.3" />
                <path d="M12 18h26M12 27h36M12 36h18M12 45h30" />
                <circle cx="49" cy="18" r="2.3" fill="currentColor" stroke="none" />
              </svg>
              <svg
                v-else
                viewBox="0 0 64 64"
                fill="none"
                stroke="currentColor"
                stroke-width="1.4"
                stroke-linecap="round"
                stroke-linejoin="round"
              >
                <path d="M12 46 24 18 40 30 53 14M24 18l16 28M40 30l13 18M12 46l28 2" opacity="0.45" />
                <path d="M12 46 24 18 40 30 53 14" stroke-width="2" />
                <circle cx="12" cy="46" r="2.5" fill="currentColor" stroke="none" />
                <circle cx="24" cy="18" r="2.5" fill="currentColor" stroke="none" />
                <circle cx="40" cy="30" r="2.5" fill="currentColor" stroke="none" />
                <circle cx="53" cy="14" r="2.5" fill="currentColor" stroke="none" />
                <circle cx="40" cy="48" r="2.5" fill="currentColor" stroke="none" />
              </svg>
            </span>
          </header>

          <p class="route-desc">{{ route.description }}</p>

          <ol class="route-steps">
            <li v-for="(step, stepIndex) in route.steps" :key="step.id">
              <RouterLink :to="`/algorithms/${step.id}`" class="route-step">
                <span class="route-step-num num">{{ String(stepIndex + 1).padStart(2, '0') }}</span>
                <span class="route-step-main">
                  <span class="route-step-top">
                    <span class="route-step-name">{{ algorithmMap[step.id]?.name ?? step.id }}</span>
                    <span
                      class="route-step-cat"
                      :style="{ background: `var(${categoryOf(algorithmMap[step.id]?.category ?? 'data').colorVar})` }"
                      :title="categoryOf(algorithmMap[step.id]?.category ?? 'data').label"
                    />
                    <span class="route-step-en num">{{ algorithmMap[step.id]?.en }}</span>
                  </span>
                  <span class="route-step-note">{{ step.note }}</span>
                </span>
                <span class="route-step-arrow" aria-hidden="true">→</span>
              </RouterLink>
            </li>
          </ol>

          <footer class="route-foot">
            <span class="route-foot-note">
              从 <strong>{{ startOf(index) }}</strong> 开始，按顺序走完整条路线。
            </span>
            <RouterLink :to="`/algorithms/${route.steps[0]?.id ?? ''}`" class="route-foot-cta">
              进入第一站
              <span aria-hidden="true">→</span>
            </RouterLink>
          </footer>
        </article>
      </div>
    </div>
  </div>
</template>

<style scoped>
.atlas {
  position: relative;
}

.atlas::before {
  content: '';
  position: absolute;
  inset: -18px -24px auto;
  height: 320px;
  background-image:
    radial-gradient(
      ellipse 52% 34% at 18% 0%,
      color-mix(in srgb, var(--color-cat-data) 7%, transparent),
      transparent 70%
    ),
    radial-gradient(
      ellipse 44% 30% at 86% 8%,
      color-mix(in srgb, var(--color-cat-eval) 6%, transparent),
      transparent 72%
    );
  pointer-events: none;
}

.atlas-grid {
  position: relative;
  display: grid;
  grid-template-columns: 232px minmax(0, 1fr);
  gap: 56px;
  align-items: start;
}

.atlas-index {
  position: sticky;
  top: 96px;
  padding-top: 4px;
}

.atlas-kicker {
  display: inline-flex;
  align-items: center;
  gap: 9px;
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.18em;
  text-transform: uppercase;
  color: var(--color-ink-subtle);
}

.atlas-kicker-rule {
  width: 22px;
  height: 1px;
  background: var(--color-brand);
  opacity: 0.6;
}

.atlas-index-body {
  position: relative;
  margin-top: 18px;
  padding-left: 14px;
}

.atlas-rail {
  position: absolute;
  top: 8px;
  bottom: 8px;
  left: 0;
  width: 1px;
  background: var(--color-line);
  overflow: hidden;
}

.atlas-rail-fill {
  display: block;
  width: 100%;
  height: 100%;
  transform-origin: top center;
  background: var(--color-brand);
  transition: transform 520ms cubic-bezier(0.16, 1, 0.3, 1);
}

.atlas-list {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.atlas-item {
  display: grid;
  grid-template-columns: 26px minmax(0, 1fr) 8px;
  gap: 10px;
  align-items: center;
  width: 100%;
  padding: 9px 4px 9px 0;
  border: 0;
  background: transparent;
  text-align: left;
  cursor: pointer;
}

.atlas-item-num {
  font-family: var(--font-serif);
  font-size: 17px;
  line-height: 1;
  color: var(--color-ink-subtle);
  transition: color 240ms ease;
}

.atlas-item-main {
  min-width: 0;
}

.atlas-item-title {
  display: block;
  font-size: 13px;
  font-weight: 500;
  line-height: 1.4;
  color: var(--color-ink-muted);
  transition: color 240ms ease;
}

.atlas-item-meta {
  display: block;
  margin-top: 2px;
  font-size: 10px;
  line-height: 1.4;
  color: var(--color-ink-subtle);
}

.atlas-item-dot {
  width: 6px;
  height: 6px;
  border: 1px solid var(--color-line-strong);
  border-radius: 50%;
  background: var(--color-paper);
  transition:
    background-color 240ms ease,
    border-color 240ms ease,
    box-shadow 240ms ease;
}

.atlas-item:hover .atlas-item-title,
.atlas-item.is-active .atlas-item-title {
  color: var(--color-ink);
}

.atlas-item.is-active .atlas-item-num {
  color: var(--color-brand);
}

.atlas-item.is-active .atlas-item-dot {
  border-color: var(--color-brand);
  background: var(--color-brand);
  box-shadow: 0 0 0 4px color-mix(in srgb, var(--color-brand) 12%, transparent);
}

.atlas-item:focus-visible {
  outline: 2px solid var(--color-brand);
  outline-offset: 2px;
  border-radius: 2px;
}

.atlas-stats {
  display: flex;
  gap: 26px;
  margin-top: 22px;
  padding-top: 16px;
  border-top: 1px solid var(--color-line);
}

.atlas-stats dt {
  font-size: 9px;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: var(--color-ink-subtle);
}

.atlas-stats dd {
  margin-top: 4px;
  font-family: var(--font-serif);
  font-size: 24px;
  line-height: 1;
  color: var(--color-ink);
}

.atlas-note {
  margin-top: 18px;
  font-size: 11px;
  line-height: 1.75;
  color: var(--color-ink-subtle);
  text-wrap: pretty;
}

.atlas-routes {
  display: flex;
  flex-direction: column;
  gap: 28px;
  min-width: 0;
}

.route-sheet {
  position: relative;
  overflow: hidden;
  scroll-margin-top: 96px;
  border: 1px solid var(--color-line);
  border-left: 3px solid var(--accent);
  border-radius: 4px;
  background: var(--color-paper);
  padding: 26px 28px 20px;
  opacity: 0;
  transform: translateY(16px);
  animation: route-in 700ms cubic-bezier(0.16, 1, 0.3, 1) calc(80ms + var(--i) * 90ms) both;
  transition:
    border-color 280ms ease,
    box-shadow 280ms ease,
    transform 280ms ease;
}

.route-sheet:hover {
  border-color: color-mix(in srgb, var(--accent) 34%, var(--color-line));
  box-shadow: 0 22px 44px -38px color-mix(in srgb, var(--accent) 45%, transparent);
}

@keyframes route-in {
  to {
    opacity: 1;
    transform: none;
  }
}

.route-ghost {
  position: absolute;
  top: -26px;
  right: 12px;
  font-family: var(--font-serif);
  font-size: 132px;
  font-weight: 500;
  line-height: 1;
  letter-spacing: -0.06em;
  color: var(--accent);
  opacity: 0.055;
  pointer-events: none;
  user-select: none;
}

.route-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 24px;
}

.route-head-main {
  display: flex;
  align-items: flex-start;
  gap: 18px;
  min-width: 0;
}

.route-number {
  font-family: var(--font-serif);
  font-size: 46px;
  font-weight: 500;
  line-height: 0.86;
  letter-spacing: -0.05em;
  color: var(--accent);
}

.route-meta {
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: var(--color-ink-subtle);
}

.route-title {
  margin-top: 4px;
  font-size: clamp(21px, 2.1vw, 26px);
  font-weight: 600;
  line-height: 1.2;
  letter-spacing: -0.02em;
  color: var(--color-ink);
  text-wrap: balance;
}

.route-audience {
  margin-top: 4px;
  font-size: 12px;
  color: var(--color-ink-subtle);
}

.route-sigil {
  flex: none;
  width: 78px;
  height: 78px;
  margin-top: -4px;
  color: color-mix(in srgb, var(--accent) 42%, transparent);
  transition: color 320ms ease;
}

.route-sheet:hover .route-sigil {
  color: var(--accent);
}

.route-sigil svg {
  display: block;
  width: 100%;
  height: 100%;
}

.route-desc {
  margin-top: 14px;
  max-width: 74ch;
  font-size: 13.5px;
  line-height: 1.75;
  color: var(--color-ink-muted);
  text-wrap: pretty;
}

.route-steps {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  margin-top: 18px;
  border-top: 1px solid var(--color-line);
}

.route-steps li {
  min-width: 0;
  border-bottom: 1px solid var(--color-line);
}

.route-steps li:nth-child(odd) {
  border-right: 1px solid var(--color-line);
}

.route-steps li:last-child:nth-child(odd) {
  grid-column: 1 / -1;
  border-right: 0;
}

.route-step {
  display: grid;
  grid-template-columns: 26px minmax(0, 1fr) 14px;
  gap: 10px;
  align-items: start;
  padding: 11px 12px 11px 10px;
  transition: background-color 220ms ease;
}

.route-step:hover {
  background: color-mix(in srgb, var(--accent) 5%, transparent);
}

.route-step:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: -2px;
}

.route-step-num {
  margin-top: 1px;
  font-size: 10px;
  letter-spacing: 0.04em;
  color: var(--color-ink-subtle);
}

.route-step-main {
  min-width: 0;
}

.route-step-top {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 6px;
}

.route-step-name {
  font-size: 13px;
  font-weight: 500;
  color: var(--color-ink);
}

.route-step-cat {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  transform: translateY(-1px);
}

.route-step-en {
  font-size: 10px;
  color: var(--color-ink-subtle);
}

.route-step-note {
  display: block;
  margin-top: 2px;
  font-size: 11.5px;
  line-height: 1.55;
  color: var(--color-ink-muted);
  text-wrap: pretty;
}

.route-step-arrow {
  margin-top: 1px;
  font-size: 12px;
  color: var(--accent);
  opacity: 0;
  transform: translateX(-3px);
  transition:
    opacity 220ms ease,
    transform 220ms ease;
}

.route-step:hover .route-step-arrow {
  opacity: 1;
  transform: none;
}

.route-foot {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-top: 16px;
}

.route-foot-note {
  font-size: 11px;
  color: var(--color-ink-subtle);
}

.route-foot-note strong {
  font-weight: 600;
  color: var(--color-ink-muted);
}

.route-foot-cta {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 12px;
  font-weight: 500;
  color: var(--accent);
}

.route-foot-cta span {
  transition: transform 220ms ease;
}

.route-foot-cta:hover span {
  transform: translateX(3px);
}

@media (max-width: 1023px) {
  .atlas-grid {
    grid-template-columns: minmax(0, 1fr);
    gap: 24px;
  }

  .atlas-index {
    position: static;
    padding: 0;
  }

  .atlas-index-body {
    display: none;
  }

  .atlas-stats {
    display: none;
  }

  .atlas-note {
    max-width: 74ch;
    margin-top: 10px;
  }
}

@media (max-width: 640px) {
  .atlas::before {
    inset: -12px -12px auto;
  }

  .route-sheet {
    padding: 20px 18px 16px;
  }

  .route-head-main {
    gap: 12px;
  }

  .route-number {
    font-size: 36px;
  }

  .route-sigil {
    width: 54px;
    height: 54px;
  }

  .route-steps {
    grid-template-columns: minmax(0, 1fr);
  }

  .route-steps li:nth-child(odd) {
    border-right: 0;
  }

  .route-step {
    padding: 10px 4px;
  }

  .route-step-arrow {
    opacity: 1;
    transform: none;
  }

  .route-ghost {
    font-size: 96px;
    top: -18px;
  }

  .route-foot {
    align-items: flex-start;
    flex-direction: column;
    gap: 8px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .route-sheet {
    opacity: 1;
    transform: none;
    animation: none;
  }

  .atlas-rail-fill {
    transition: none;
  }
}
</style>
