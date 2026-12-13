<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, type ComponentPublicInstance } from 'vue'
import { RouterLink } from 'vue-router'
import {
  algorithmMap,
  categoryOf,
  clearPathProgress,
  learningPaths,
  loadPathProgress,
  stopProgress,
  type LearningPath,
  type PathProgress,
} from '@/data/algorithms'

const accents = [
  'var(--color-cat-data)',
  'var(--color-cat-opt)',
  'var(--color-cat-eval)',
  'var(--color-cat-cluster)',
]

const activeIndex = ref(0)
const progress = ref<PathProgress>({})
const reduced =
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
let observer: IntersectionObserver | null = null

const uniqueStops = computed(() => {
  const ids = new Set<string>()
  for (const route of learningPaths) {
    for (const step of route.steps) ids.add(step.id)
  }
  return [...ids]
})

const seenStops = computed(
  () => uniqueStops.value.filter((id) => stopProgress(progress.value, id).seen).length,
)

const hasProgress = computed(() =>
  Object.values(progress.value).some((state) => state.seen || state.action || state.explained),
)

interface RouteCounts {
  seen: number
  action: number
  explained: number
  total: number
}

function countsOf(route: LearningPath): RouteCounts {
  let seen = 0
  let action = 0
  let explained = 0
  for (const step of route.steps) {
    const state = stopProgress(progress.value, step.id)
    if (state.seen) seen++
    if (state.action) action++
    if (state.explained) explained++
  }
  return { seen, action, explained, total: route.steps.length }
}

function percentOf(count: number, total: number): number {
  return total === 0 ? 0 : Math.round((count / total) * 100)
}

function stateOf(id: string) {
  return stopProgress(progress.value, id)
}

function clearProgress(): void {
  clearPathProgress()
  progress.value = {}
}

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
  progress.value = loadPathProgress()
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
    <nav class="atlas-bar" aria-label="路线索引">
      <div class="atlas-bar-head">
        <p class="atlas-kicker">
          <span class="atlas-kicker-rule" aria-hidden="true" />
          Route index
        </p>
        <p class="atlas-bar-note">
          顺序按前置概念排列，不按难度；比赛里可以按题目直接跳到任意一站。
        </p>
      </div>

      <div class="atlas-progress">
        <div class="atlas-progress-head">
          <p class="atlas-progress-label">本机进度</p>
          <p class="atlas-progress-num num">
            看过 {{ seenStops }} / {{ uniqueStops.length }} 个方法
          </p>
        </div>
        <div
          class="atlas-progress-track"
          role="img"
          :aria-label="`本机已看过 ${seenStops} 个方法，共 ${uniqueStops.length} 个`"
        >
          <span :style="{ width: `${percentOf(seenStops, uniqueStops.length)}%` }" />
        </div>
        <div class="atlas-progress-foot">
          <p>进度只存在本机，换设备或清除浏览器数据后不会保留。</p>
          <button v-if="hasProgress" type="button" class="atlas-progress-clear" @click="clearProgress">
            清除本机进度
          </button>
        </div>
      </div>

      <div class="atlas-bar-grid">
        <button
          v-for="(route, index) in learningPaths"
          :key="route.id"
          type="button"
          class="atlas-chip"
          :class="{ 'is-active': activeIndex === index }"
          :style="{ '--accent': accents[index % accents.length] }"
          :aria-current="activeIndex === index ? 'true' : undefined"
          @click="scrollTo(route.id)"
        >
          <span class="atlas-chip-num num">{{ String(index + 1).padStart(2, '0') }}</span>
          <span class="atlas-chip-main">
            <span class="atlas-chip-title">{{ route.title }}</span>
            <span class="atlas-chip-meta">{{ route.audience }} · {{ route.steps.length }} 站</span>
          </span>
          <span class="atlas-chip-dot" aria-hidden="true" />
        </button>
      </div>
    </nav>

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

          <div class="route-progress">
            <div class="route-progress-head">
              <span>本机进度</span>
              <span class="num">
                看过 {{ countsOf(route).seen }}/{{ countsOf(route).total }} · 操作
                {{ countsOf(route).action }} · 能解释 {{ countsOf(route).explained }}
              </span>
            </div>
            <div
              class="route-progress-track"
              role="img"
              :aria-label="`${route.title}：看过 ${countsOf(route).seen} 站，共 ${countsOf(route).total} 站`"
            >
              <span
                :style="{
                  width: `${percentOf(countsOf(route).seen, countsOf(route).total)}%`,
                  background: 'var(--accent)',
                }"
              />
            </div>
          </div>

          <ol class="route-steps">
            <li v-for="(step, stepIndex) in route.steps" :key="step.id">
              <RouterLink
                :to="{ path: `/algorithms/${step.id}`, query: { fromPath: route.id, stop: String(stepIndex) } }"
                class="route-step"
              >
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
                <span class="route-step-state" aria-hidden="true">
                  <span class="route-state-dot" :class="{ 'is-on': stateOf(step.id).seen }" />
                  <span class="route-state-dot" :class="{ 'is-on': stateOf(step.id).action }" />
                  <span class="route-state-dot" :class="{ 'is-on': stateOf(step.id).explained }" />
                </span>
                <span class="sr-only">
                  看过：{{ stateOf(step.id).seen ? '是' : '否' }}；完成操作：{{
                    stateOf(step.id).action ? '是' : '否'
                  }}；能解释：{{ stateOf(step.id).explained ? '是' : '否' }}
                </span>
                <span class="route-step-arrow" aria-hidden="true">→</span>
              </RouterLink>
            </li>
          </ol>

          <footer class="route-foot">
            <span class="route-foot-note">
              从 <strong>{{ startOf(index) }}</strong> 开始，按顺序走完整条路线。
            </span>
            <RouterLink
              :to="{ path: `/algorithms/${route.steps[0]?.id ?? ''}`, query: { fromPath: route.id, stop: '0' } }"
              class="route-foot-cta"
            >
              进入第一站
              <span aria-hidden="true">→</span>
            </RouterLink>
          </footer>
        </article>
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

.atlas-bar {
  position: relative;
  margin-bottom: 28px;
  border: 1px solid var(--color-line);
  background: var(--color-paper);
  padding: 14px 16px 16px;
}

.atlas-bar-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px 24px;
}

.atlas-bar-note {
  max-width: 64ch;
  font-size: 11px;
  line-height: 1.6;
  color: var(--color-ink-subtle);
  text-wrap: pretty;
}

.atlas-progress {
  margin-top: 12px;
  border-top: 1px solid var(--color-line);
  padding-top: 10px;
}

.atlas-progress-head {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 4px 12px;
}

.atlas-progress-label {
  font-size: 10px;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: var(--color-ink-subtle);
}

.atlas-progress-num {
  font-size: 11px;
  color: var(--color-ink-muted);
}

.atlas-progress-track {
  margin-top: 6px;
  height: 4px;
  background: var(--color-paper-3);
  overflow: hidden;
}

.atlas-progress-track span {
  display: block;
  height: 100%;
  background: var(--color-brand);
  transition: width 300ms ease;
}

.atlas-progress-foot {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 4px 12px;
  margin-top: 6px;
  font-size: 10px;
  line-height: 1.5;
  color: var(--color-ink-subtle);
}

.atlas-progress-clear {
  min-height: 28px;
  font-size: 10px;
  color: var(--color-brand);
}

.atlas-progress-clear:hover {
  text-decoration: underline;
}

.atlas-bar-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 8px;
  margin-top: 12px;
}

.atlas-chip {
  display: grid;
  grid-template-columns: 26px minmax(0, 1fr) 8px;
  gap: 10px;
  align-items: center;
  padding: 10px 12px;
  border: 1px solid var(--color-line);
  background: var(--color-paper);
  text-align: left;
  cursor: pointer;
  transition:
    background-color 180ms ease,
    border-color 180ms ease,
    box-shadow 180ms ease;
}

.atlas-chip:hover {
  background: var(--color-paper-2);
}

.atlas-chip.is-active {
  border-color: color-mix(in srgb, var(--accent) 45%, var(--color-line));
  background: color-mix(in srgb, var(--accent) 7%, var(--color-paper));
  box-shadow: inset 2px 0 0 var(--accent);
}

.atlas-chip-num {
  font-family: var(--font-serif);
  font-size: 18px;
  line-height: 1;
  color: var(--color-ink-subtle);
  transition: color 180ms ease;
}

.atlas-chip.is-active .atlas-chip-num {
  color: var(--accent);
}

.atlas-chip-main {
  min-width: 0;
}

.atlas-chip-title {
  display: block;
  overflow: hidden;
  font-size: 13px;
  font-weight: 500;
  line-height: 1.4;
  color: var(--color-ink-muted);
  text-overflow: ellipsis;
  white-space: nowrap;
  transition: color 180ms ease;
}

.atlas-chip:hover .atlas-chip-title,
.atlas-chip.is-active .atlas-chip-title {
  color: var(--color-ink);
}

.atlas-chip-meta {
  display: block;
  overflow: hidden;
  margin-top: 2px;
  font-size: 10px;
  line-height: 1.4;
  color: var(--color-ink-subtle);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.atlas-chip-dot {
  width: 6px;
  height: 6px;
  border: 1px solid var(--color-line-strong);
  border-radius: 50%;
  background: var(--color-paper);
  transition:
    background-color 180ms ease,
    border-color 180ms ease,
    box-shadow 180ms ease;
}

.atlas-chip.is-active .atlas-chip-dot {
  border-color: var(--accent);
  background: var(--accent);
  box-shadow: 0 0 0 4px color-mix(in srgb, var(--accent) 12%, transparent);
}

.atlas-chip:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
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

.route-progress {
  margin-top: 14px;
}

.route-progress-head {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 4px 12px;
  font-size: 10px;
  letter-spacing: 0.04em;
  color: var(--color-ink-subtle);
}

.route-progress-track {
  margin-top: 5px;
  height: 3px;
  background: var(--color-paper-3);
  overflow: hidden;
}

.route-progress-track span {
  display: block;
  height: 100%;
  transition: width 300ms ease;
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
  grid-template-columns: 26px minmax(0, 1fr) auto 14px;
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

.route-step-state {
  display: flex;
  gap: 3px;
  margin-top: 5px;
}

.route-state-dot {
  width: 4px;
  height: 4px;
  border: 1px solid var(--color-line-strong);
  border-radius: 50%;
}

.route-state-dot.is-on {
  border-color: var(--accent);
  background: var(--accent);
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
  .atlas-bar-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .atlas-bar-note {
    max-width: none;
  }
}

@media (max-width: 640px) {
  .atlas::before {
    inset: -12px -12px auto;
  }

  .atlas-bar {
    padding: 12px 12px 14px;
  }

  .atlas-bar-grid {
    grid-template-columns: minmax(0, 1fr);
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
}
</style>
