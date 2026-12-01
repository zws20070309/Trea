<script setup lang="ts">
import { computed, ref } from 'vue'
import CategoryGlyph from '@/components/viz/CategoryGlyph.vue'
import { algorithms, categories, countOf } from '@/data/algorithms'

type CategoryId = (typeof categories)[number]['id']

const activeId = ref<CategoryId>(categories[0]!.id)

const activeIndex = computed(() => Math.max(0, categories.findIndex((item) => item.id === activeId.value)))
const active = computed(() => categories[activeIndex.value] ?? categories[0]!)
const representatives = computed(() =>
  algorithms.filter((item) => item.category === active.value.id).slice(0, 4),
)

function select(id: CategoryId): void {
  activeId.value = id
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
  activeId.value = target.id
  document.getElementById(`task-tab-${target.id}`)?.focus()
}
</script>

<template>
  <div class="task-explorer">
    <div class="task-tabs" role="tablist" aria-label="按任务选择算法">
      <button
        v-for="(category, index) in categories"
        :id="`task-tab-${category.id}`"
        :key="category.id"
        type="button"
        role="tab"
        class="task-tab"
        :class="{ 'is-active': activeId === category.id }"
        :style="{ '--tab-color': `var(${category.colorVar})` }"
        :aria-selected="activeId === category.id"
        :aria-controls="`task-panel-${category.id}`"
        :tabindex="activeId === category.id ? 0 : -1"
        @mouseenter="select(category.id)"
        @focus="select(category.id)"
        @click="select(category.id)"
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
      v-tilt="{ max: 2 }"
      :id="`task-panel-${active.id}`"
      class="task-preview"
      role="tabpanel"
      :aria-labelledby="`task-tab-${active.id}`"
      :style="{ '--tab-color': `var(${active.colorVar})` }"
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
  transform: translateX(2px);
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
