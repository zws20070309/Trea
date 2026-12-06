<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { algorithmMap, learningPaths } from '@/data/algorithms'

const routes = learningPaths
const totalStops = routes.reduce((sum, route) => sum + route.steps.length, 0)
const reduced =
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

const root = ref<HTMLElement | null>(null)
const revealed = ref(reduced)
const visible = ref(false)
const activeIndex = ref(0)
const hoverIndex = ref<number | null>(null)
const focusIndex = ref<number | null>(null)

const displayIndex = computed(() => hoverIndex.value ?? focusIndex.value ?? activeIndex.value)
const progress = computed(() => (routes.length <= 1 ? 0 : displayIndex.value / (routes.length - 1)))

let observer: IntersectionObserver | null = null
let cycleTimer = 0
let startTimer = 0

function startCycle(): void {
  if (reduced || cycleTimer) return
  cycleTimer = window.setInterval(() => {
    if (!visible.value || hoverIndex.value !== null || focusIndex.value !== null) return
    activeIndex.value = (activeIndex.value + 1) % routes.length
  }, 3800)
}

function stopCycle(): void {
  window.clearInterval(cycleTimer)
  cycleTimer = 0
}

function restartCycle(): void {
  if (reduced || !visible.value) return
  stopCycle()
  startCycle()
}

function onEnter(index: number): void {
  hoverIndex.value = index
}

function onLeave(index: number): void {
  if (hoverIndex.value !== index) return
  activeIndex.value = index
  hoverIndex.value = null
  restartCycle()
}

function onFocus(index: number): void {
  focusIndex.value = index
}

function onBlur(index: number): void {
  if (focusIndex.value !== index) return
  activeIndex.value = index
  focusIndex.value = null
  restartCycle()
}

function stepNames(route: (typeof routes)[number]): { names: string[]; extra: number } {
  const shown = route.steps.slice(0, 3).map((step) => algorithmMap[step.id]?.name ?? step.id)
  return { names: shown, extra: Math.max(0, route.steps.length - shown.length) }
}

onMounted(() => {
  if (reduced) {
    revealed.value = true
    return
  }
  const el = root.value
  if (!el || !('IntersectionObserver' in window)) {
    revealed.value = true
    visible.value = true
    startCycle()
    return
  }
  observer = new IntersectionObserver(
    (entries) => {
      const intersecting = entries.some((entry) => entry.isIntersecting)
      visible.value = intersecting
      if (!intersecting) {
        // 完全离开视口后复位，下次滚回来时整套入场动效重新播放
        stopCycle()
        revealed.value = false
        window.clearTimeout(startTimer)
        return
      }
      const ratio = entries.reduce((max, entry) => Math.max(max, entry.intersectionRatio), 0)
      if (ratio < 0.16) return
      revealed.value = true
      window.clearTimeout(startTimer)
      startTimer = window.setTimeout(startCycle, 1100)
    },
    { threshold: [0, 0.16] },
  )
  observer.observe(el)
})

onBeforeUnmount(() => {
  observer?.disconnect()
  stopCycle()
  window.clearTimeout(startTimer)
})
</script>

<template>
  <div
    ref="root"
    class="route-section"
    :class="{ 'is-revealed': revealed }"
    :style="{
      '--route-progress': progress,
      '--rail-width': `${((routes.length - 1) / routes.length) * 100}%`,
    }"
  >
    <header class="route-head">
      <div class="route-head-main">
        <p class="route-kicker">
          <span class="route-kicker-rule" aria-hidden="true" />
          Learning routes / 01—04
        </p>
        <h2 class="route-title">不知道怎么开始？<em>按路径走</em></h2>
        <p class="route-copy">
          先补数据，再建模，再优化，最后处理网络与随机性。
        </p>
      </div>

      <div class="route-head-aside">
        <dl class="route-stats">
          <div>
            <dt>路线</dt>
            <dd class="num">04</dd>
          </div>
          <div>
            <dt>节点</dt>
            <dd class="num">{{ totalStops }}</dd>
          </div>
        </dl>
        <RouterLink to="/paths" class="route-all">
          查看完整学习路径
          <span aria-hidden="true">→</span>
        </RouterLink>
      </div>
    </header>

    <div class="route-board">
      <div class="route-rail" aria-hidden="true">
        <span class="route-rail-base" />
        <span class="route-rail-fill" />
      </div>

      <RouterLink
        v-for="(route, index) in routes"
        :key="route.id"
        :to="`/paths#${route.id}`"
        class="route-stop"
        :class="{
          'is-active': displayIndex === index,
          'is-past': index < displayIndex,
        }"
        :style="{ '--stop-delay': `${index * 70}ms` }"
        @pointerenter="onEnter(index)"
        @pointerleave="onLeave(index)"
        @focus="onFocus(index)"
        @blur="onBlur(index)"
      >
        <span class="route-node" aria-hidden="true" />

        <div class="route-top">
          <span class="route-number">{{ String(index + 1).padStart(2, '0') }}</span>
          <span class="route-meta">
            <span>Route {{ String(index + 1).padStart(2, '0') }}</span>
            <span>{{ route.steps.length }} stops</span>
          </span>
        </div>

        <div class="route-content">
          <h3 class="route-stop-title">{{ route.title }}</h3>
          <p class="route-audience">{{ route.audience }}</p>
          <p class="route-desc">{{ route.description }}</p>
        </div>

        <div class="route-bottom">
          <div class="route-bottom-main">
            <p class="route-algos">
              <template v-for="(name, nameIndex) in stepNames(route).names" :key="name">
                <span>{{ name }}</span>
                <span v-if="nameIndex < stepNames(route).names.length - 1" class="route-sep">·</span>
              </template>
              <span v-if="stepNames(route).extra" class="route-more">+{{ stepNames(route).extra }}</span>
            </p>
            <span class="route-cta">
              查看路线
              <span aria-hidden="true">→</span>
            </span>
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
        </div>
      </RouterLink>
    </div>
  </div>
</template>

<style scoped>
.route-section {
  --route-accent: var(--color-brand);
}

.route-head {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 48px;
  align-items: end;
  margin-bottom: 34px;
  opacity: 0;
  transform: translateY(12px);
  transition:
    opacity 620ms ease 60ms,
    transform 620ms cubic-bezier(0.16, 1, 0.3, 1) 60ms;
}

.is-revealed .route-head {
  opacity: 1;
  transform: none;
}

.route-kicker {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.18em;
  text-transform: uppercase;
  color: var(--route-accent);
}

.route-kicker-rule {
  width: 26px;
  height: 1px;
  background: var(--route-accent);
  opacity: 0.65;
}

.route-title {
  margin-top: 12px;
  font-size: clamp(26px, 2.6vw, 32px);
  font-weight: 600;
  letter-spacing: -0.025em;
  line-height: 1.16;
  color: var(--color-ink);
  text-wrap: balance;
}

.route-title em {
  font-family: var(--font-serif);
  font-style: normal;
  font-weight: 500;
  color: var(--route-accent);
  letter-spacing: 0;
}

.route-copy {
  margin-top: 12px;
  max-width: 62ch;
  font-size: 14px;
  line-height: 1.75;
  color: var(--color-ink-muted);
  text-wrap: pretty;
}

.route-head-aside {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 16px;
  text-align: right;
}

.route-stats {
  display: flex;
  width: 100%;
  justify-content: flex-end;
  gap: 28px;
}

.route-stats dt {
  font-size: 9px;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: var(--color-ink-subtle);
}

.route-stats dd {
  margin-top: 4px;
  font-size: 22px;
  font-weight: 600;
  line-height: 1;
  color: var(--color-ink);
}

.route-all {
  display: inline-flex;
  min-height: 44px;
  align-items: center;
  gap: 5px;
  font-size: 12px;
  color: var(--route-accent);
}

.route-all:hover {
  text-decoration: underline;
  text-underline-offset: 3px;
}

.route-board {
  position: relative;
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  border-top: 1px solid var(--color-line);
  border-bottom: 1px solid var(--color-line);
}

.route-rail {
  position: absolute;
  top: 24px;
  left: 24px;
  width: var(--rail-width, 75%);
  height: 1.5px;
  pointer-events: none;
}

.route-rail-base {
  position: absolute;
  inset: 0;
  background: repeating-linear-gradient(
    90deg,
    var(--color-line-strong) 0 4px,
    transparent 4px 9px
  );
  opacity: 0.6;
}

.route-rail-fill {
  position: absolute;
  inset: 0;
  background: var(--route-accent);
  transform: scaleX(var(--route-progress, 0));
  transform-origin: left center;
  transition: transform 880ms cubic-bezier(0.16, 1, 0.3, 1);
  box-shadow: 0 0 8px color-mix(in srgb, var(--route-accent) 38%, transparent);
}

.route-stop {
  position: relative;
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 306px;
  padding: 54px 24px 24px;
  border-left: 1px solid var(--color-line);
  background: transparent;
  opacity: 0;
  transform: translateY(16px);
  pointer-events: none;
  transition:
    background-color 480ms ease,
    border-color 320ms ease;
}

.route-stop:first-child {
  border-left: 0;
}

.route-stop::before {
  content: '';
  position: absolute;
  top: -1px;
  left: 0;
  width: 100%;
  height: 2px;
  background: var(--route-accent);
  transform: scaleX(0);
  transform-origin: left center;
  transition: transform 560ms cubic-bezier(0.16, 1, 0.3, 1);
}

.is-revealed .route-stop {
  animation: route-stop-in 700ms cubic-bezier(0.16, 1, 0.3, 1) calc(150ms + var(--stop-delay, 0ms)) both;
  pointer-events: auto;
}

@keyframes route-stop-in {
  from {
    opacity: 0;
    transform: translateY(16px);
  }
  to {
    opacity: 1;
    transform: none;
  }
}

.route-stop:hover,
.route-stop.is-active {
  background: color-mix(in srgb, var(--route-accent) 4.2%, transparent);
}

.route-stop.is-active::before {
  transform: scaleX(1);
}

.route-stop:focus-visible {
  outline: 2px solid var(--route-accent);
  outline-offset: -2px;
}

.route-node {
  position: absolute;
  top: 20px;
  left: 20px;
  z-index: 1;
  width: 9px;
  height: 9px;
  border: 1px solid var(--color-line-strong);
  border-radius: 50%;
  background: var(--color-paper-2);
  transition:
    background-color 380ms ease,
    border-color 380ms ease,
    box-shadow 380ms ease;
}

.route-stop.is-past .route-node {
  border-color: color-mix(in srgb, var(--route-accent) 45%, var(--color-line-strong));
  background: color-mix(in srgb, var(--route-accent) 22%, var(--color-paper-2));
}

.route-stop.is-active .route-node {
  border-color: var(--route-accent);
  background: var(--route-accent);
  box-shadow:
    0 0 0 4px color-mix(in srgb, var(--route-accent) 14%, transparent),
    0 0 10px color-mix(in srgb, var(--route-accent) 30%, transparent);
}

.route-node::after {
  content: '';
  position: absolute;
  inset: -5px;
  border: 1px solid var(--route-accent);
  border-radius: 50%;
  opacity: 0;
}

.route-stop.is-active .route-node::after {
  animation: route-node-pulse 2.3s cubic-bezier(0, 0, 0.2, 1) infinite;
}

@keyframes route-node-pulse {
  0% {
    opacity: 0.5;
    transform: scale(0.85);
  }
  72% {
    opacity: 0;
    transform: scale(1.6);
  }
  100% {
    opacity: 0;
    transform: scale(1.6);
  }
}

.route-top {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 12px;
}

.route-number {
  font-family: var(--font-serif);
  font-size: clamp(48px, 4.6vw, 68px);
  font-weight: 500;
  line-height: 0.8;
  letter-spacing: -0.055em;
  color: transparent;
  -webkit-text-stroke: 1px color-mix(in srgb, var(--color-ink-subtle) 35%, transparent);
  opacity: 0.8;
  transition:
    color 380ms ease,
    -webkit-text-stroke-color 380ms ease,
    opacity 380ms ease;
}

.route-stop:hover .route-number,
.route-stop.is-active .route-number {
  color: var(--route-accent);
  -webkit-text-stroke-color: transparent;
  opacity: 1;
}

.route-meta {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 3px;
  padding-bottom: 2px;
  font-size: 9px;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: var(--color-ink-subtle);
  white-space: nowrap;
}

.route-content {
  margin-top: 18px;
}

.route-stop-title {
  font-size: 18px;
  font-weight: 600;
  letter-spacing: -0.015em;
  line-height: 1.35;
  color: var(--color-ink);
}

.route-audience {
  margin-top: 4px;
  font-size: 11px;
  color: var(--color-ink-subtle);
}

.route-desc {
  margin-top: 10px;
  font-size: 13px;
  line-height: 1.65;
  color: var(--color-ink-muted);
  text-wrap: pretty;
}

.route-bottom {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 18px;
  margin-top: auto;
  padding-top: 20px;
}

.route-bottom-main {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 9px;
  min-width: 0;
}

.route-sigil {
  flex: none;
  width: 62px;
  height: 62px;
  color: color-mix(in srgb, var(--route-accent) 36%, transparent);
  transition: color 420ms ease;
}

.route-sigil svg {
  display: block;
  width: 100%;
  height: 100%;
}

.route-stop:hover .route-sigil,
.route-stop.is-active .route-sigil {
  color: var(--route-accent);
}

.route-algos {
  font-size: 11px;
  line-height: 1.65;
  color: var(--color-ink-muted);
  text-wrap: pretty;
}

.route-sep {
  margin: 0 3px;
  color: var(--color-line-strong);
}

.route-more {
  margin-left: 4px;
  color: var(--color-ink-subtle);
}

.route-cta {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 11px;
  font-weight: 500;
  color: var(--route-accent);
}

.route-cta span {
  transition: transform 220ms ease;
}

.route-stop:hover .route-cta span {
  transform: translateX(3px);
}

@media (max-width: 1199px) {
  .route-sigil {
    display: none;
  }
}

@media (max-width: 899px) {
  .route-head {
    grid-template-columns: minmax(0, 1fr);
    gap: 22px;
    align-items: start;
  }

  .route-head-aside {
    flex-direction: row;
    align-items: flex-end;
    justify-content: space-between;
    width: 100%;
    text-align: left;
  }

  .route-stats {
    width: auto;
    justify-content: flex-start;
  }

  .route-board {
    grid-template-columns: minmax(0, 1fr);
  }

  .route-rail {
    top: 24px;
    bottom: 24px;
    left: 22px;
    width: 1px;
    height: auto;
  }

  .route-rail-base {
    background: repeating-linear-gradient(
      180deg,
      var(--color-line-strong) 0 4px,
      transparent 4px 9px
    );
  }

  .route-rail-fill {
    display: none;
  }

  .route-stop {
    min-height: 0;
    padding: 22px 20px 22px 52px;
    border-left: 0;
    border-top: 1px solid var(--color-line);
  }

  .route-stop:first-child {
    border-top: 0;
  }

  .route-stop::before {
    top: 0;
    width: 2px;
    height: 100%;
    transform: scaleY(0);
    transform-origin: top center;
  }

  .route-stop.is-active::before {
    transform: scaleY(1);
  }

  .route-node {
    top: 24px;
    left: 18px;
  }

  .route-number {
    font-size: 46px;
  }

  .route-top {
    align-items: flex-end;
  }

  .route-content {
    margin-top: 12px;
  }

  .route-stop-title {
    font-size: 17px;
  }

  .route-desc {
    font-size: 12.5px;
    line-height: 1.6;
  }

  .route-bottom {
    display: block;
    padding-top: 12px;
  }

  .route-bottom-main {
    flex-direction: row;
    align-items: baseline;
    justify-content: space-between;
    gap: 16px;
  }

  .route-sigil {
    display: none;
  }

  .route-algos {
    flex: 1;
    min-width: 0;
  }
}

@media (max-width: 560px) {
  .route-copy {
    font-size: 13px;
  }

  .route-stats {
    gap: 22px;
  }

  .route-stats dd {
    font-size: 19px;
  }

  .route-number {
    font-size: 42px;
  }

  .route-meta {
    font-size: 8.5px;
  }

  .route-bottom {
    flex-wrap: wrap;
    gap: 8px 16px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .route-head,
  .route-stop {
    opacity: 1;
    transform: none;
    animation: none;
    pointer-events: auto;
  }

  .route-node::after {
    animation: none;
  }

  .route-rail-fill {
    transition: none;
  }
}
</style>
