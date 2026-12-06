<script setup lang="ts">
import { computed, ref } from 'vue'
import MiniAlgorithmCanvas from './MiniAlgorithmCanvas.vue'
import { algorithmMap, categories } from '@/data/algorithms'
import type { CategoryId } from '@/data/algorithms/types'

const ids = ['aco', 'sa', 'pso', 'kmeans', 'dijkstra', 'topsis'] as const
type FeaturedId = (typeof ids)[number]

/**
 * 六个精选各用一种颜色，避免前三个优化类算法全是同一个蓝。
 * 取站点现有的分类色/序列色令牌，保证日间与夜间都自动跟随。
 */
const accents: Record<FeaturedId, string> = {
  aco: '--color-cat-opt',
  sa: '--color-cat-eval',
  pso: '--color-cat-pred',
  kmeans: '--color-cat-cluster',
  dijkstra: '--color-cat-graph',
  topsis: '--color-cat-sim',
}

const entries = ids.map((id) => ({ ...algorithmMap[id]!, id }))
const activeId = ref<FeaturedId>('aco')
const active = computed(() => algorithmMap[activeId.value]!)
const activeIndex = computed(() => Math.max(0, ids.indexOf(activeId.value)))
const activeCategory = computed(() => categoryOf(active.value.category))

function accentOf(id: FeaturedId): string {
  return `var(${accents[id]})`
}

function categoryOf(id: CategoryId) {
  return categories.find((item) => item.id === id)!
}

function select(id: FeaturedId): void {
  activeId.value = id
}

function trackGlow(event: PointerEvent): void {
  const el = event.currentTarget
  if (!(el instanceof HTMLElement)) return
  const rect = el.getBoundingClientRect()
  el.style.setProperty('--mx', `${event.clientX - rect.left}px`)
  el.style.setProperty('--my', `${event.clientY - rect.top}px`)
}

function onKeydown(event: KeyboardEvent, index: number): void {
  const last = ids.length - 1
  let next = index
  if (event.key === 'ArrowDown' || event.key === 'ArrowRight') next = index === last ? 0 : index + 1
  else if (event.key === 'ArrowUp' || event.key === 'ArrowLeft') next = index === 0 ? last : index - 1
  else if (event.key === 'Home') next = 0
  else if (event.key === 'End') next = last
  else return
  event.preventDefault()
  const target = ids[next]!
  select(target)
  document.getElementById(`featured-tab-${target}`)?.focus()
}
</script>

<template>
  <div class="featured-showcase">
    <div
      v-tilt="{ max: 1.2, color: accentOf(activeId) }"
      id="featured-panel"
      class="showcase-preview"
      role="tabpanel"
      :aria-labelledby="`featured-tab-${activeId}`"
      :style="{ '--row-color': accentOf(activeId) }"
      @pointermove="trackGlow"
    >
      <div class="flex items-center justify-between gap-3">
        <span class="num text-[10px] tracking-[0.16em] text-ink-subtle uppercase">
          Field pick {{ String(activeIndex + 1).padStart(2, '0') }} / 06
        </span>
        <span class="flex items-center gap-1.5 text-[11px] text-ink-subtle">
          <span class="inline-block h-1.5 w-1.5 rounded-full" :style="{ background: 'var(--row-color)' }" />
          {{ activeCategory.label }}
        </span>
      </div>

      <div class="preview-stage mt-3">
        <Transition name="mini-swap" mode="out-in">
          <MiniAlgorithmCanvas
            :key="activeId"
            :algorithm-id="activeId"
            :category="active.category"
            :accent-var="accents[activeId]"
          />
        </Transition>
        <span class="preview-badge num">{{ active.en }}</span>
      </div>

      <Transition name="copy-swap" mode="out-in">
        <div :key="activeId" class="mt-4 min-h-[88px]">
          <h3 class="text-[22px] font-semibold tracking-tight text-ink">{{ active.name }}</h3>
          <p class="mt-2 max-w-[52ch] text-[13px] leading-relaxed text-ink-muted">{{ active.tagline }}</p>
        </div>
      </Transition>

      <div class="preview-foot">
        <RouterLink
          :to="`/algorithms/${active.id}`"
          class="inline-flex min-h-9 items-center gap-1.5 text-[13px] font-medium text-brand"
        >
          查看完整动画
          <span aria-hidden="true">→</span>
        </RouterLink>
        <span class="num text-[10px] text-ink-subtle">{{ active.difficulty }} · {{ active.complexity.time }}</span>
      </div>
    </div>

    <div class="showcase-list" role="tablist" aria-label="精选算法" aria-orientation="vertical">
      <button
        v-for="(algorithm, index) in entries"
        :id="`featured-tab-${algorithm.id}`"
        :key="algorithm.id"
        v-tilt="{ max: 2, color: accentOf(algorithm.id) }"
        v-slide-in="{ from: 'right', delay: index * 45 }"
        type="button"
        role="tab"
        class="showcase-item"
        :class="{ 'is-active': activeId === algorithm.id }"
        :style="{ '--row-color': accentOf(algorithm.id) }"
        :aria-selected="activeId === algorithm.id"
        aria-controls="featured-panel"
        :tabindex="activeId === algorithm.id ? 0 : -1"
        @click="select(algorithm.id)"
        @keydown="onKeydown($event, index)"
      >
        <span class="num showcase-index">0{{ index + 1 }}</span>
        <span class="min-w-0">
          <span class="flex items-center gap-1.5 text-[10px] text-ink-subtle">
            <span class="inline-block h-1.5 w-1.5 rounded-full" :style="{ background: 'var(--row-color)' }" />
            {{ categoryOf(algorithm.category).label }}
          </span>
          <span class="mt-0.5 block truncate text-[14px] font-medium text-ink">{{ algorithm.name }}</span>
          <span class="showcase-tagline">{{ algorithm.tagline }}</span>
        </span>
        <span class="showcase-arrow" aria-hidden="true">→</span>
      </button>
    </div>
  </div>
</template>

<style scoped>
.featured-showcase {
  display: grid;
  gap: 12px;
}

.showcase-preview {
  position: relative;
  display: flex;
  flex-direction: column;
  min-height: 430px;
  border: 1px solid var(--color-line);
  background: var(--color-paper);
  padding: 18px;
  transition:
    border-color 160ms ease,
    background-color 160ms ease;
}

/* 只保留左上一小段分类色，而不是一条贯穿整张卡顶部的长亮线 */
.showcase-preview::before {
  content: '';
  position: absolute;
  top: -1px;
  left: -1px;
  width: 64px;
  height: 2px;
  background: var(--row-color);
  transition: width 260ms cubic-bezier(0.16, 1, 0.3, 1);
}

.showcase-preview:hover::before {
  width: 96px;
}

.showcase-preview:hover {
  border-color: var(--color-line-strong);
  background: color-mix(in srgb, var(--row-color) 3%, var(--color-paper));
}

/* 指针光斑：跟随指针的极淡分类色，压在内容上方但不拦截事件 */
.showcase-preview::after {
  content: '';
  position: absolute;
  inset: 0;
  z-index: 3;
  pointer-events: none;
  opacity: 0;
  background: radial-gradient(
    340px circle at var(--mx, 50%) var(--my, 50%),
    color-mix(in srgb, var(--row-color) 13%, transparent),
    transparent 68%
  );
  transition: opacity 220ms ease;
}

.showcase-preview:hover::after {
  opacity: 1;
}

@media (prefers-reduced-motion: reduce) {
  .showcase-preview::after {
    display: none;
  }
}

.preview-stage {
  position: relative;
  height: 300px;
  overflow: hidden;
  border: 1px solid var(--color-line);
  background: var(--color-paper);
}

.preview-badge {
  position: absolute;
  right: 10px;
  bottom: 8px;
  padding: 2px 6px;
  font-size: 9px;
  letter-spacing: 0.08em;
  color: var(--color-ink-subtle);
  background: color-mix(in srgb, var(--color-paper) 88%, transparent);
}

.mini-swap-enter-active {
  transition:
    opacity 420ms cubic-bezier(0.16, 1, 0.3, 1),
    transform 420ms cubic-bezier(0.16, 1, 0.3, 1);
}

.mini-swap-leave-active {
  transition:
    opacity 160ms ease,
    transform 160ms ease;
}

.mini-swap-enter-from {
  opacity: 0;
  transform: translateY(8px) scale(0.985);
}

.mini-swap-leave-to {
  opacity: 0;
  transform: scale(1.015);
}

.copy-swap-enter-active {
  transition:
    opacity 300ms ease 60ms,
    transform 300ms cubic-bezier(0.16, 1, 0.3, 1) 60ms;
}

.copy-swap-leave-active {
  transition:
    opacity 120ms ease,
    transform 120ms ease;
}

.copy-swap-enter-from {
  opacity: 0;
  transform: translateY(6px);
}

.copy-swap-leave-to {
  opacity: 0;
  transform: translateY(-3px);
}

.preview-foot {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: 8px;
  margin-top: auto;
  padding-top: 14px;
}

.showcase-list {
  display: flex;
  flex-direction: column;
  border: 1px solid var(--color-line);
  background: var(--color-paper);
}

.showcase-item {
  display: grid;
  flex: 1;
  grid-template-columns: 26px minmax(0, 1fr) 18px;
  align-items: center;
  gap: 10px;
  padding: 10px 13px;
  border-left: 2px solid transparent;
  text-align: left;
  transition:
    background-color 150ms ease,
    border-color 150ms ease;
}

.showcase-item + .showcase-item {
  border-top: 1px solid var(--color-line);
}

.showcase-item:hover {
  background: var(--color-paper-2);
}

.showcase-item:focus-visible {
  outline-color: var(--row-color);
  outline-offset: -2px;
  border-radius: 0;
}

.showcase-item.is-active {
  background: color-mix(in srgb, var(--row-color) 8%, var(--color-paper));
  border-left-color: var(--row-color);
}

.showcase-index {
  font-size: 10px;
  color: var(--color-ink-subtle);
}

.showcase-tagline {
  display: block;
  overflow: hidden;
  margin-top: 1px;
  font-size: 10.5px;
  line-height: 1.45;
  color: var(--color-ink-muted);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.showcase-arrow {
  justify-self: end;
  font-size: 12px;
  color: var(--color-brand);
  opacity: 0;
  transition:
    opacity 150ms ease,
    transform 150ms ease;
}

.showcase-item:hover .showcase-arrow,
.showcase-item.is-active .showcase-arrow {
  opacity: 1;
}

.showcase-item:hover .showcase-arrow {
  transform: translateX(2px);
}

@media (min-width: 1024px) {
  .featured-showcase {
    grid-template-columns: minmax(0, 7fr) minmax(0, 5fr);
    gap: 18px;
    align-items: stretch;
  }
}

@media (max-width: 1023px) {
  .showcase-preview {
    min-height: 0;
  }

  .preview-stage {
    height: 240px;
  }

  .showcase-list {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .showcase-item + .showcase-item {
    border-top: 0;
  }

  .showcase-item:nth-child(n + 3) {
    border-top: 1px solid var(--color-line);
  }

  .showcase-item:nth-child(even) {
    border-left: 1px solid var(--color-line);
  }

  .showcase-item.is-active {
    border-left: 2px solid var(--row-color);
  }
}

@media (max-width: 560px) {
  .showcase-list {
    grid-template-columns: 1fr;
  }

  .showcase-item:nth-child(n + 2) {
    border-top: 1px solid var(--color-line);
  }

  .showcase-item:nth-child(even) {
    border-left: 2px solid transparent;
  }

  .showcase-item.is-active {
    border-left-color: var(--row-color);
  }

  .preview-stage {
    height: 210px;
  }

  .showcase-tagline {
    display: none;
  }
}
</style>
