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
</script>

<template>
  <nav
    aria-label="步骤"
    class="border-b border-line bg-paper-2 lg:sticky lg:top-[69px] lg:w-60 lg:shrink-0 lg:self-start lg:border-b-0 lg:border-r"
  >
    <ol
      class="flex gap-1 overflow-x-auto px-4 py-2.5 lg:w-full lg:flex-col lg:gap-0.5 lg:overflow-visible lg:px-4 lg:py-6"
    >
      <li v-for="step in steps" :key="step.path">
        <RouterLink
          :to="step.path"
          :aria-current="activePath === step.path ? 'page' : undefined"
          class="relative flex min-h-11 items-center gap-2.5 rounded px-2.5 py-2 text-sm whitespace-nowrap transition-colors duration-150"
          :class="
            activePath === step.path
              ? 'bg-brand-soft font-medium text-brand'
              : 'text-ink-muted hover:bg-paper-3 hover:text-ink'
          "
        >
          <span
            v-if="activePath === step.path"
            class="absolute left-0 top-1/2 h-5 w-0.5 -translate-y-1/2 rounded-full bg-brand"
            aria-hidden="true"
          />
          <span
            class="num flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[11px]"
            :class="
              activePath === step.path
                ? 'border-brand text-brand'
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

    <div class="hidden border-t border-line px-4 py-4 lg:block">
      <p class="text-xs font-medium text-ink-muted">当前数据</p>
      <p class="mt-1 text-xs leading-relaxed break-words text-ink-subtle">{{ datasetLine }}</p>
      <p class="mt-3 border-t border-line pt-3 text-xs leading-relaxed text-ink-subtle">
        本地计算，数据不上传；结论页的每个数字都能复算。
      </p>
    </div>
  </nav>
</template>
