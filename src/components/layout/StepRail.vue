<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { steps } from '@/router/steps'
import { useDataStore } from '@/stores/data'

const route = useRoute()
const data = useDataStore()

const activePath = computed(() => {
  const matched = [...steps]
    .sort((a, b) => b.path.length - a.path.length)
    .find((s) => route.path.startsWith(s.path))
  return matched?.path ?? '/lab/data'
})

const datasetLine = computed(() => {
  if (!data.dataset) return '尚未载入数据'
  return `${data.dataset.name} · ${data.dataset.rowCount} 行 × ${data.dataset.headers.length} 列`
})

/** 走到第几步：之前的步骤算「已完成」，序号圆点填实 */
const activeIndex = computed(() => steps.find((step) => step.path === activePath.value)?.index ?? 1)
</script>

<template>
  <nav
    aria-label="步骤"
    class="border-b border-line bg-paper-2 lg:sticky lg:top-[69px] lg:w-full lg:border-b-0"
  >
    <ol
      class="grid grid-cols-5 gap-1 px-3 py-2 lg:flex lg:w-full lg:flex-col lg:flex-nowrap lg:gap-0.5 lg:px-4 lg:py-6"
    >
      <li v-for="step in steps" :key="step.path">
        <RouterLink
          :to="step.path"
          :aria-current="activePath === step.path ? 'page' : undefined"
          class="relative flex min-h-11 items-center justify-center gap-1.5 rounded px-1 py-1.5 text-[13px] whitespace-nowrap transition-colors duration-150 lg:justify-start lg:gap-2.5 lg:px-2.5 lg:py-2 lg:text-sm"
          :class="
            activePath === step.path
              ? 'bg-brand-soft font-medium text-brand'
              : 'text-ink-muted hover:bg-paper-3 hover:text-ink'
          "
        >
          <span
            v-if="activePath === step.path"
            class="absolute bottom-1 left-1/2 h-0.5 w-4 -translate-x-1/2 rounded-full bg-brand lg:hidden"
            aria-hidden="true"
          />
          <span
            v-if="activePath === step.path"
            class="absolute left-0 top-1/2 hidden h-5 w-0.5 -translate-y-1/2 rounded-full bg-brand lg:block"
            aria-hidden="true"
          />
          <span
            class="num flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[11px] transition-colors duration-150"
            :class="
              activePath === step.path
                ? 'border-brand text-brand'
                : step.index < activeIndex
                  ? 'border-brand/40 bg-brand-soft text-brand'
                  : 'border-line-strong text-ink-subtle'
            "
          >
            {{ step.index }}
          </span>
          <span>{{ step.label }}</span>
          <span v-if="activePath === step.path" class="hidden text-xs font-normal lg:inline">
            {{ step.hint }}
          </span>
        </RouterLink>
      </li>
    </ol>

    <RouterLink
      to="/lab/compare"
      class="mx-3 mt-2 flex min-h-11 items-center justify-center gap-2 rounded border px-3 text-[13px] transition-colors duration-150 lg:mx-4 lg:mt-2 lg:justify-start lg:gap-2.5 lg:px-2.5 lg:py-2 lg:text-sm"
      :class="
        route.path === '/lab/compare'
          ? 'border-brand bg-brand-soft font-medium text-brand'
          : 'border-line bg-paper text-ink-muted hover:border-line-strong hover:text-ink'
      "
      :aria-current="route.path === '/lab/compare' ? 'page' : undefined"
    >
      <span
        class="num flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[10px]"
        :class="
          route.path === '/lab/compare'
            ? 'border-brand text-brand'
            : 'border-line-strong text-ink-subtle'
        "
      >
        ↔
      </span>
      <span>算法对比</span>
      <span class="hidden">同一数据 · 多算法</span>
    </RouterLink>

    <div class="hidden border-t border-line px-4 py-4 lg:block">
      <p class="text-xs font-medium text-ink-muted">当前数据</p>
      <p class="mt-1 text-xs leading-relaxed break-words text-ink-subtle">{{ datasetLine }}</p>
      <p class="mt-3 border-t border-line pt-3 text-xs leading-relaxed text-ink-subtle">
        本地计算，数据不上传；结论页的每个数字都能复算。
      </p>
    </div>
  </nav>
</template>
