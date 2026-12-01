<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import CategoryGlyph from '@/components/viz/CategoryGlyph.vue'
import { algorithms, categories, countOf } from '@/data/algorithms'

type CategoryId = (typeof categories)[number]['id']

const pinnedId = ref<CategoryId>(categories[0]!.id)
const hoverId = ref<CategoryId | null>(null)
const activeId = computed(() => hoverId.value ?? pinnedId.value)

const activeIndex = computed(() => Math.max(0, categories.findIndex((item) => item.id === activeId.value)))
const active = computed(() => categories[activeIndex.value] ?? categories[0]!)
const representatives = computed(() =>
  algorithms.filter((item) => item.category === active.value.id).slice(0, 4),
)

const previewEl = ref<HTMLElement | null>(null)
const rootEl = ref<HTMLElement | null>(null)
const exit = ref<{ x: number; y: number } | null>(null)
const safeTarget = ref<'preview' | 'tab' | null>(null)
let revertTimer = 0
let pointer = { x: 0, y: 0 }
let lastInsidePreview = { x: 0, y: 0 }
let lastInsideTab = { x: 0, y: 0 }

function commit(id: CategoryId): void {
  pinnedId.value = id
  hoverId.value = null
  keepOpen()
}

function preview(id: CategoryId): void {
  hoverId.value = id
  keepOpen()
}

function keepOpen(): void {
  window.clearTimeout(revertTimer)
  revertTimer = 0
  exit.value = null
  safeTarget.value = null
}

function scheduleRevert(): void {
  window.clearTimeout(revertTimer)
  revertTimer = window.setTimeout(() => {
    revertTimer = 0
    // 指针仍在安全三角区或二级区域内时保持展开，否则回到已选中的任务。
    if (isSafe(pointer)) return
    collapse()
  }, 280)
}

function scheduleHardRevert(): void {
  window.clearTimeout(revertTimer)
  revertTimer = window.setTimeout(() => {
    revertTimer = 0
    collapse()
  }, 140)
}

function collapse(): void {
  hoverId.value = null
  exit.value = null
  safeTarget.value = null
}

function inRect(point: { x: number; y: number }, rect: DOMRect): boolean {
  return point.x >= rect.left && point.x <= rect.right && point.y >= rect.top && point.y <= rect.bottom
}

function clampY(value: number, rect: DOMRect): number {
  return Math.min(rect.bottom - 1, Math.max(rect.top + 1, value))
}

function onTabEnter(id: CategoryId): void {
  preview(id)
}

function onTabLeave(event: MouseEvent, id: CategoryId): void {
  if ((hoverId.value ?? pinnedId.value) !== id) return
  const tab = document.getElementById(`task-tab-${id}`)
  const rect = tab?.getBoundingClientRect()
  exit.value = rect
    ? { x: rect.right - 1, y: clampY(lastInsideTab.y || event.clientY, rect) }
    : { x: event.clientX, y: event.clientY }
  safeTarget.value = 'preview'
  scheduleRevert()
}

function onPreviewEnter(): void {
  if (hoverId.value) keepOpen()
}

function onPreviewLeave(event: MouseEvent): void {
  if (!hoverId.value) return
  const rect = previewEl.value?.getBoundingClientRect()
  exit.value = rect
    ? { x: rect.left + 1, y: clampY(lastInsidePreview.y || event.clientY, rect) }
    : { x: event.clientX, y: event.clientY }
  safeTarget.value = 'tab'
  scheduleRevert()
}

function isSafe(point: { x: number; y: number }): boolean {
  const apex = exit.value
  if (!apex || !safeTarget.value) return false
  if (safeTarget.value === 'preview') {
    const rect = previewEl.value?.getBoundingClientRect()
    if (!rect) return false
    if (point.x >= rect.left && point.x <= rect.right && point.y >= rect.top && point.y <= rect.bottom) return true
    return inTriangle(point, apex, { x: rect.left, y: rect.top }, { x: rect.left, y: rect.bottom })
  }
  const tab = document.getElementById(`task-tab-${hoverId.value}`)
  if (!tab) return false
  const rect = tab.getBoundingClientRect()
  if (point.x >= rect.left && point.x <= rect.right && point.y >= rect.top && point.y <= rect.bottom) return true
  return inTriangle(point, apex, { x: rect.right, y: rect.top }, { x: rect.right, y: rect.bottom })
}

function inTriangle(
  point: { x: number; y: number },
  a: { x: number; y: number },
  b: { x: number; y: number },
  c: { x: number; y: number },
): boolean {
  const sign = (p1: { x: number; y: number }, p2: { x: number; y: number }, p3: { x: number; y: number }) =>
    (p1.x - p3.x) * (p2.y - p3.y) - (p2.x - p3.x) * (p1.y - p3.y)
  const d1 = sign(point, a, b)
  const d2 = sign(point, b, c)
  const d3 = sign(point, c, a)
  const hasNegative = d1 < 0 || d2 < 0 || d3 < 0
  const hasPositive = d1 > 0 || d2 > 0 || d3 > 0
  return !(hasNegative && hasPositive)
}

function insideTarget(point: { x: number; y: number }): boolean {
  if (safeTarget.value === 'preview') {
    const rect = previewEl.value?.getBoundingClientRect()
    return Boolean(rect && point.x >= rect.left && point.x <= rect.right && point.y >= rect.top && point.y <= rect.bottom)
  }
  if (safeTarget.value === 'tab' && hoverId.value) {
    const tab = document.getElementById(`task-tab-${hoverId.value}`)
    if (!tab) return false
    const rect = tab.getBoundingClientRect()
    return point.x >= rect.left && point.x <= rect.right && point.y >= rect.top && point.y <= rect.bottom
  }
  return false
}

function onPointerMove(event: PointerEvent): void {
  pointer = { x: event.clientX, y: event.clientY }
  if (!hoverId.value) return
  const previewRect = previewEl.value?.getBoundingClientRect()
  if (previewRect && inRect(pointer, previewRect)) {
    lastInsidePreview = { x: pointer.x, y: pointer.y }
  }
  const activeTab = document.getElementById(`task-tab-${hoverId.value}`)
  if (activeTab) {
    const rect = activeTab.getBoundingClientRect()
    if (inRect(pointer, rect)) lastInsideTab = { x: pointer.x, y: pointer.y }
  }
  const root = rootEl.value
  if (root) {
    const rect = root.getBoundingClientRect()
    const inside =
      pointer.x >= rect.left - 8 &&
      pointer.x <= rect.right + 8 &&
      pointer.y >= rect.top - 8 &&
      pointer.y <= rect.bottom + 8
    if (!inside) {
      scheduleHardRevert()
      return
    }
  }
  if (!exit.value) return
  if (!isSafe(pointer)) {
    if (!revertTimer) scheduleRevert()
    return
  }
  window.clearTimeout(revertTimer)
  revertTimer = 0
  if (insideTarget(pointer)) {
    exit.value = null
    safeTarget.value = null
  }
}

function onRootLeave(): void {
  if (hoverId.value) scheduleHardRevert()
}

function onKeydown(event: KeyboardEvent, index: number): void {
  const last = categories.length - 1
  let next = index
  if (event.key === 'ArrowDown' || event.key === 'ArrowRight') next = index === last ? 0 : index + 1
  else if (event.key === 'ArrowUp' || event.key === 'ArrowLeft') next = index === 0 ? last : index - 1
  else if (event.key === 'Home') next = 0
  else if (event.key === 'End') next = last
  else return
  event.preventDefault()
  const target = categories[next]!
  commit(target.id)
  document.getElementById(`task-tab-${target.id}`)?.focus()
}

onMounted(() => window.addEventListener('pointermove', onPointerMove, { passive: true }))

onBeforeUnmount(() => {
  window.removeEventListener('pointermove', onPointerMove)
  window.clearTimeout(revertTimer)
})
</script>

<template>
  <div ref="rootEl" class="task-explorer" @mouseleave="onRootLeave">
    <div class="task-tabs" role="tablist" aria-label="按任务选择算法">
      <button
        v-for="(category, index) in categories"
        :id="`task-tab-${category.id}`"
        :key="category.id"
        v-tilt="{ max: 2, color: 'var(--tab-color)', spread: 100 }"
        type="button"
        role="tab"
        class="task-tab"
        :class="{ 'is-active': activeId === category.id }"
        :style="{ '--tab-color': `var(${category.colorVar})` }"
        :aria-selected="activeId === category.id"
        aria-controls="task-panel"
        :tabindex="pinnedId === category.id ? 0 : -1"
        @mouseenter="onTabEnter(category.id)"
        @mouseleave="onTabLeave($event, category.id)"
        @focus="commit(category.id)"
        @click="commit(category.id)"
        @keydown="onKeydown($event, index)"
      >
        <span class="num task-index">0{{ index + 1 }}</span>
        <span class="task-glyph">
          <CategoryGlyph :category="category.id" class="h-7 w-7" />
        </span>
        <span class="min-w-0 flex-1 text-left">
          <span class="block text-sm font-medium text-ink">{{ category.label }}</span>
          <span class="mt-0.5 block text-[10px] text-ink-subtle">{{ category.blurb }}</span>
        </span>
        <span class="num task-count">{{ countOf(category.id) }}</span>
      </button>
    </div>

    <div
      ref="previewEl"
      v-tilt="{ max: 2, color: 'var(--tab-color)', spread: 90 }"
      id="task-panel"
      class="task-preview"
      role="tabpanel"
      :aria-labelledby="`task-tab-${active.id}`"
      :style="{ '--tab-color': `var(${active.colorVar})` }"
      @mouseenter="onPreviewEnter"
      @mouseleave="onPreviewLeave"
    >
      <span class="preview-ghost num" aria-hidden="true">0{{ activeIndex + 1 }}</span>
      <div class="relative z-10">
        <p class="font-mono text-[10px] tracking-[0.16em] text-ink-subtle uppercase">
          Task {{ String(activeIndex + 1).padStart(2, '0') }} / {{ categories.length }}
        </p>
        <div class="mt-3 flex items-start justify-between gap-4">
          <div>
            <h3 class="text-[28px] font-semibold tracking-tight text-ink">{{ active.label }}</h3>
            <p class="mt-2 max-w-[54ch] text-[14px] leading-relaxed text-ink-muted">
              {{ active.blurb }}
            </p>
          </div>
          <span class="preview-glyph">
            <CategoryGlyph :category="active.id" class="h-14 w-14" />
          </span>
        </div>

        <p class="mt-7 text-[11px] tracking-[0.12em] text-ink-subtle uppercase">代表算法</p>
        <div class="mt-2 flex flex-wrap gap-2">
          <RouterLink
            v-for="algorithm in representatives"
            :key="algorithm.id"
            :to="`/algorithms/${algorithm.id}`"
            class="preview-chip"
          >
            {{ algorithm.name }}
            <span class="text-ink-subtle">↗</span>
          </RouterLink>
        </div>

        <div class="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
          <p class="num text-[11px] text-ink-subtle">
            {{ countOf(active.id) }} 个算法 · 全部可播放 · 7 类任务
          </p>
          <RouterLink
            :to="{ path: '/algorithms', query: { category: active.id } }"
            class="inline-flex min-h-11 items-center gap-1.5 rounded bg-brand-solid px-4 text-sm font-medium text-white transition-colors duration-150 hover:bg-brand-solid-hover"
          >
            查看这一类
            <span aria-hidden="true">→</span>
          </RouterLink>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.task-explorer {
  display: grid;
  gap: 12px;
}

.task-tabs {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.task-tab {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 58px;
  padding: 8px 12px;
  border: 1px solid transparent;
  border-radius: 4px;
  color: var(--color-ink-muted);
  transition:
    background-color 160ms ease,
    border-color 160ms ease,
    transform 160ms ease;
}

.task-tab:hover {
  background: var(--color-paper-2);
  border-color: var(--color-line);
}

.task-tab:focus-visible {
  outline: 2px solid var(--color-brand);
  outline-offset: 2px;
}

.task-tab.is-active {
  background: color-mix(in srgb, var(--tab-color) 7%, var(--color-paper));
  border-color: color-mix(in srgb, var(--tab-color) 32%, var(--color-line));
}

.task-index {
  width: 26px;
  flex: none;
  font-size: 10px;
  color: var(--color-ink-subtle);
}

.task-glyph {
  display: flex;
  width: 34px;
  height: 34px;
  flex: none;
  align-items: center;
  justify-content: center;
  border-radius: 4px;
  color: var(--tab-color);
  background: color-mix(in srgb, var(--tab-color) 9%, transparent);
}

.task-count {
  flex: none;
  min-width: 22px;
  text-align: right;
  font-size: 11px;
  color: var(--color-ink-subtle);
}

.task-preview {
  position: relative;
  display: flex;
  min-height: 390px;
  flex-direction: column;
  overflow: hidden;
  border: 1px solid color-mix(in srgb, var(--tab-color) 24%, var(--color-line));
  border-radius: 4px;
  padding: 26px;
  background:
    radial-gradient(
      circle at 88% 8%,
      color-mix(in srgb, var(--tab-color) 12%, transparent),
      transparent 42%
    ),
    var(--color-paper);
}

.task-preview::before {
  content: '';
  position: absolute;
  inset: 0;
  background-image: radial-gradient(
    circle at 1px 1px,
    color-mix(in srgb, var(--color-ink) 9%, transparent) 1px,
    transparent 0
  );
  background-size: 18px 18px;
  opacity: 0.45;
  pointer-events: none;
}

.preview-ghost {
  position: absolute;
  right: 16px;
  bottom: -30px;
  font-size: 150px;
  line-height: 1;
  font-weight: 700;
  color: color-mix(in srgb, var(--tab-color) 13%, transparent);
  pointer-events: none;
}

.preview-glyph {
  display: flex;
  width: 64px;
  height: 64px;
  flex: none;
  align-items: center;
  justify-content: center;
  border: 1px solid color-mix(in srgb, var(--tab-color) 35%, var(--color-line));
  border-radius: 50%;
  color: var(--tab-color);
  background: color-mix(in srgb, var(--tab-color) 8%, var(--color-paper));
}

.preview-chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  border: 1px solid color-mix(in srgb, var(--tab-color) 25%, var(--color-line));
  border-radius: 999px;
  padding: 6px 10px;
  font-size: 12px;
  color: var(--color-ink);
  background: color-mix(in srgb, var(--tab-color) 5%, var(--color-paper));
  transition:
    background-color 150ms ease,
    border-color 150ms ease,
    transform 150ms ease;
}

.preview-chip:hover {
  border-color: var(--tab-color);
  background: color-mix(in srgb, var(--tab-color) 10%, var(--color-paper));
  transform: translateY(-1px);
}

@media (min-width: 1024px) {
  .task-explorer {
    grid-template-columns: 330px minmax(0, 1fr);
    gap: 18px;
  }
}

@media (max-width: 1023px) {
  .task-tabs {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .task-tab:last-child:nth-child(odd) {
    grid-column: span 2;
  }

  .task-tab.is-active {
    transform: none;
  }

  .task-preview {
    min-height: 0;
  }
}

@media (max-width: 560px) {
  .task-tabs {
    grid-template-columns: 1fr;
  }

  .task-tab:last-child:nth-child(odd) {
    grid-column: auto;
  }

  .task-preview {
    padding: 20px;
  }

  .preview-ghost {
    font-size: 108px;
  }

  .preview-glyph {
    width: 48px;
    height: 48px;
  }
}
</style>
