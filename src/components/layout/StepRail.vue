<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { steps } from '@/router/steps'

const route = useRoute()

const activePath = computed(() => {
  if (route.path === '/') return '/'
  const matched = [...steps]
    .filter((s) => s.path !== '/')
    .sort((a, b) => b.path.length - a.path.length)
    .find((s) => route.path.startsWith(s.path))
  return matched?.path ?? '/'
})
</script>

<template>
  <nav aria-label="步骤" class="border-b border-line bg-paper-2 lg:border-b-0 lg:border-r">
    <ol
      class="flex gap-1 overflow-x-auto px-4 py-2.5 lg:w-56 lg:flex-col lg:gap-0.5 lg:overflow-visible lg:px-4 lg:py-6"
    >
      <li v-for="step in steps" :key="step.path">
        <RouterLink
          :to="step.path"
          :aria-current="activePath === step.path ? 'page' : undefined"
          class="flex min-h-11 items-center gap-2.5 rounded px-2.5 py-2 text-sm whitespace-nowrap transition-colors duration-150"
          :class="
            activePath === step.path
              ? 'bg-brand-soft font-medium text-brand'
              : 'text-ink-muted hover:bg-paper-3 hover:text-ink'
          "
        >
          <span
            class="num flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[11px]"
            :class="
              activePath === step.path
                ? 'border-brand text-brand'
                : 'border-line-strong text-ink-subtle'
            "
          >
            {{ step.index === 0 ? '·' : step.index }}
          </span>
          <span>{{ step.label }}</span>
          <span v-if="activePath === step.path" class="hidden text-xs font-normal lg:inline">
            {{ step.hint }}
          </span>
        </RouterLink>
      </li>
    </ol>
  </nav>
</template>
