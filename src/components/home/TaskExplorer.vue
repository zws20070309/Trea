<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import CategoryGlyph from '@/components/viz/CategoryGlyph.vue'
import { algorithms, categories, countOf } from '@/data/algorithms'

type CategoryId = (typeof categories)[number]['id']

/** 首页任务入口：用「我要做什么」代替算法分类名，降低第一次使用者的门槛 */
const prompts: Record<CategoryId, string> = {
  optimization: '我要在约束里找最好解',
  evaluation: '我要给方案排序',
  prediction: '我想推下个月',
  clustering: '我不清楚数据分几组',
  graph: '我要找最短路线',
  simulation: '我想把随机情况跑很多次',
  data: '我想先补齐并压缩数据',
}

const pinnedId = ref<CategoryId>(categories[0]!.id)
const hoverId = ref<CategoryId | null>(null)
const activeId = computed(() => hoverId.value ?? pinnedId.value)

const activeIndex = computed(() => Math.max(0, categories.findIndex((item) => item.id === activeId.value)))
const active = computed(() => categories[activeIndex.value] ?? categories[0]!)
const representatives = computed(() =>
  algorithms.filter((item) => item.category === active.value.id),
)

const previewEl = ref<HTMLElement | null>(null)
const rootEl = ref<HTMLElement | null>(null)
const exit = ref<{ x: number; y: number } | null>(null)
const safeTarget = ref<'preview' | 'tab' | null>(null)
let originId: CategoryId | null = null
let revertTimer = 0
let dwellTimer = 0
let dwellId: CategoryId | null = null
let dwellAnchor = { x: 0, y: 0 }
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

function cancelRevert(): void {
  window.clearTimeout(revertTimer)
  revertTimer = 0
}

function clearDwell(): void {
  window.clearTimeout(dwellTimer)
  dwellTimer = 0
  dwellId = null
}

/**
 * 指针在三角区里压到另一条一级条目时，只有当它真正停住（移动小于 4px）
 * 超过 320ms 才切换到该条目；持续斜穿会不断重置计时，不会被误切。
 */
function armDwell(id: CategoryId, x: number, y: number): void {
  if (dwellId !== id) {
    clearDwell()
    dwellId = id
    dwellAnchor = { x, y }
  } else if (Math.hypot(x - dwellAnchor.x, y - dwellAnchor.y) > 4) {
    dwellAnchor = { x, y }
  } else {
    return
  }
  window.clearTimeout(dwellTimer)
  dwellTimer = window.setTimeout(() => {
    dwellTimer = 0
    if (dwellId === id && tabUnderPointer(pointer) === id) preview(id)
  }, 320)
}

function keepOpen(): void {
  cancelRevert()
  clearDwell()
  exit.value = null
  safeTarget.value = null
  originId = null
}

function scheduleRevert(): void {
  cancelRevert()
  revertTimer = window.setTimeout(() => {
    revertTimer = 0
    // 指针仍在安全三角区或二级区域内时保持展开，否则回到已选中的任务。
    if (isSafe(pointer)) return
    collapse()
  }, 280)
}

function scheduleHardRevert(): void {
  cancelRevert()
  revertTimer = window.setTimeout(() => {
    revertTimer = 0
    collapse()
  }, 140)
}

function collapse(): void {
  hoverId.value = null
  exit.value = null
  safeTarget.value = null
  originId = null
  clearDwell()
}

function inRect(point: { x: number; y: number }, rect: DOMRect): boolean {
  return point.x >= rect.left && point.x <= rect.right && point.y >= rect.top && point.y <= rect.bottom
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

/**
 * 二级菜单靠近一级入口的一侧：桌面在右侧取左边缘，手机堆叠在下方取上边缘。
 * 安全三角区 = 离开点 + 这条边的上下（或左右）两个端点。
 */
function nearSidePoints(origin: DOMRect, target: DOMRect): [{ x: number; y: number }, { x: number; y: number }] {
  const dx = target.left + target.width / 2 - (origin.left + origin.width / 2)
  const dy = target.top + target.height / 2 - (origin.top + origin.height / 2)
  if (Math.abs(dx) >= Math.abs(dy)) {
    return dx >= 0
      ? [{ x: target.left, y: target.top }, { x: target.left, y: target.bottom }]
      : [{ x: target.right, y: target.top }, { x: target.right, y: target.bottom }]
  }
  return dy >= 0
    ? [{ x: target.left, y: target.top }, { x: target.right, y: target.top }]
    : [{ x: target.left, y: target.bottom }, { x: target.right, y: target.bottom }]
}

function tabRectOf(id: CategoryId | null): DOMRect | null {
  if (!id) return null
  return document.getElementById(`task-tab-${id}`)?.getBoundingClientRect() ?? null
}

function currentRects(): { preview: DOMRect | null; origin: DOMRect | null } {
  return {
    preview: previewEl.value?.getBoundingClientRect() ?? null,
    origin: tabRectOf(originId),
  }
}

function onTabEnter(id: CategoryId, event: MouseEvent): void {
  // 指针正在安全三角区内穿越其它一级条目时，不切换预览，保持原条目展开。
  if (exit.value && originId && id !== originId && isSafe({ x: event.clientX, y: event.clientY })) {
    cancelRevert()
    armDwell(id, event.clientX, event.clientY)
    return
  }
  preview(id)
}

function onTabLeave(event: MouseEvent, id: CategoryId): void {
  if ((hoverId.value ?? pinnedId.value) !== id) return
  const rect = tabRectOf(id)
  const previewRect = previewEl.value?.getBoundingClientRect()
  if (!rect) {
    scheduleRevert()
    return
  }
  const lastX = lastInsideTab.x || rect.left + rect.width * 0.5
  const lastY = lastInsideTab.y || rect.top + rect.height * 0.5
  const previewRight = previewRect ? previewRect.left >= rect.right - 4 : true
  const previewBelow = previewRect ? previewRect.top >= rect.bottom - 4 : false
  // 只有确实朝二级菜单移动时才布置安全三角区；向反方向离开则直接收起。
  const arm = previewRight
    ? event.clientX >= rect.right - 2 || event.clientX >= lastX
    : previewBelow
      ? event.clientY >= rect.bottom - 2 || event.clientY >= lastY
      : true
  if (!arm) {
    exit.value = null
    safeTarget.value = null
    originId = null
    scheduleRevert()
    return
  }
  exit.value = {
    x: clamp(event.clientX, rect.left, rect.right - 1),
    y: clamp(event.clientY, rect.top, rect.bottom - 1),
  }
  safeTarget.value = 'preview'
  originId = id
  clearDwell()
  scheduleRevert()
}

function onPreviewEnter(): void {
  if (hoverId.value) keepOpen()
}

function onPreviewLeave(event: MouseEvent): void {
  const id = hoverId.value
  if (!id) return
  const previewRect = previewEl.value?.getBoundingClientRect()
  const tabRect = tabRectOf(id)
  if (!previewRect || !tabRect) {
    scheduleRevert()
    return
  }
  const previewRight = previewRect.left >= tabRect.right - 4
  const previewBelow = previewRect.top >= tabRect.bottom - 4
  const lastX = lastInsidePreview.x || previewRect.left + previewRect.width * 0.5
  const lastY = lastInsidePreview.y || previewRect.top + previewRect.height * 0.5
  const arm = previewRight
    ? event.clientX <= previewRect.left + 2 || event.clientX <= lastX
    : previewBelow
      ? event.clientY <= previewRect.top + 2 || event.clientY <= lastY
      : true
  if (!arm) {
    exit.value = null
    safeTarget.value = null
    originId = null
    scheduleRevert()
    return
  }
  exit.value = {
    x: clamp(event.clientX, previewRect.left, previewRect.right - 1),
    y: clamp(event.clientY, previewRect.top, previewRect.bottom - 1),
  }
  safeTarget.value = 'tab'
  originId = id
  clearDwell()
  scheduleRevert()
}

function isSafe(point: { x: number; y: number }): boolean {
  const apex = exit.value
  if (!apex || !safeTarget.value) return false
  const { preview, origin } = currentRects()
  if (!preview || !origin) return false
  if (safeTarget.value === 'preview') {
    if (inRect(point, preview)) return true
    const [top, bottom] = nearSidePoints(origin, preview)
    return inTriangle(point, apex, top, bottom, 8)
  }
  if (inRect(point, origin)) return true
  const [top, bottom] = nearSidePoints(preview, origin)
  return inTriangle(point, apex, top, bottom, 8)
}

function inTriangle(
  point: { x: number; y: number },
  a: { x: number; y: number },
  b: { x: number; y: number },
  c: { x: number; y: number },
  tolerance = 0,
): boolean {
  const cross = (p1: { x: number; y: number }, p2: { x: number; y: number }, p3: { x: number; y: number }) =>
    (p2.x - p1.x) * (p3.y - p1.y) - (p2.y - p1.y) * (p3.x - p1.x)
  const orientation = cross(a, b, c)
  if (!orientation) return false
  const side = orientation > 0 ? 1 : -1
  const distance = (p1: { x: number; y: number }, p2: { x: number; y: number }) => {
    const length = Math.hypot(p2.x - p1.x, p2.y - p1.y) || 1
    return Math.abs(cross(p1, p2, point)) / length / 2
  }
  const inside = side * cross(a, b, point) >= 0 && side * cross(b, c, point) >= 0 && side * cross(c, a, point) >= 0
  if (inside) return true
  return (
    Math.min(
      ...(['ab', 'bc', 'ca'] as const).map((edge) => {
        const [p1, p2] = edge === 'ab' ? [a, b] : edge === 'bc' ? [b, c] : [c, a]
        const signed = side * cross(p1, p2, point)
        return signed < 0 ? distance(p1, p2) : Infinity
      }),
    ) <= tolerance
  )
}

function insideTarget(point: { x: number; y: number }): boolean {
  const { preview, origin } = currentRects()
  if (safeTarget.value === 'preview') return Boolean(preview && inRect(point, preview))
  if (safeTarget.value === 'tab') return Boolean(origin && inRect(point, origin))
  return false
}

function tabUnderPointer(point: { x: number; y: number }): CategoryId | null {
  for (const category of categories) {
    const rect = tabRectOf(category.id)
    if (rect && inRect(point, rect)) return category.id
  }
  return null
}

function onPointerMove(event: PointerEvent): void {
  pointer = { x: event.clientX, y: event.clientY }
  if (!hoverId.value) return
  const previewRect = previewEl.value?.getBoundingClientRect()
  if (previewRect && inRect(pointer, previewRect)) {
    lastInsidePreview = { x: pointer.x, y: pointer.y }
  }
  const activeTab = tabRectOf(hoverId.value)
  if (activeTab && inRect(pointer, activeTab)) {
    lastInsideTab = { x: pointer.x, y: pointer.y }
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
    clearDwell()
    // 已经明显离开三角区、并压到另一条一级条目上时，交给正常悬停切换。
    if (safeTarget.value === 'preview') {
      const overId = tabUnderPointer(pointer)
      if (overId && overId !== originId) {
        preview(overId)
        return
      }
    }
    if (!revertTimer) scheduleRevert()
    return
  }
  cancelRevert()
  const overId = safeTarget.value === 'preview' ? tabUnderPointer(pointer) : null
  if (overId && overId !== originId) {
    armDwell(overId, pointer.x, pointer.y)
  } else {
    clearDwell()
  }
  if (insideTarget(pointer)) {
    exit.value = null
    safeTarget.value = null
    originId = null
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
  clearDwell()
})
</script>

<template>
  <div ref="rootEl" class="task-explorer" @mouseleave="onRootLeave">
    <div class="task-tabs" role="tablist" aria-label="按任务选择算法">
      <button
        v-for="(category, index) in categories"
        :id="`task-tab-${category.id}`"
        :key="category.id"
        v-tilt="{ max: 2, color: 'var(--tab-color)' }"
        v-slide-in="{ from: 'left', delay: index * 45 }"
        type="button"
        role="tab"
        class="task-tab"
        :class="{ 'is-active': activeId === category.id }"
        :style="{ '--tab-color': `var(${category.colorVar})` }"
        :aria-selected="activeId === category.id"
        aria-controls="task-panel"
        :tabindex="pinnedId === category.id ? 0 : -1"
        @mouseenter="onTabEnter(category.id, $event)"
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
          <span class="block text-sm font-medium text-ink">{{ prompts[category.id] }}</span>
          <span class="mt-0.5 block text-[10px] text-ink-subtle">{{ category.label }}</span>
        </span>
        <span class="num task-count">{{ countOf(category.id) }}</span>
      </button>
    </div>

    <div
      ref="previewEl"
      v-tilt="{ max: 2, color: 'var(--tab-color)' }"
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
            <h3 class="text-[28px] font-semibold tracking-tight text-ink">{{ prompts[active.id] }}</h3>
            <p class="mt-1 text-[12px] text-ink-subtle">{{ active.label }} · {{ active.en }}</p>
            <p class="mt-2 max-w-[54ch] text-[14px] leading-relaxed text-ink-muted">
              {{ active.blurb }}
            </p>
          </div>
          <span class="preview-glyph">
            <CategoryGlyph :category="active.id" class="h-14 w-14" />
          </span>
        </div>

        <p class="mt-7 text-[11px] tracking-[0.12em] text-ink-subtle uppercase">这一类算法</p>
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
            {{ countOf(active.id) }} 个算法 · 全部可播放 · {{ categories.length }} 类任务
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
  outline: 2px solid var(--tab-color);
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
