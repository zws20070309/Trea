<script setup lang="ts">
import { storeToRefs } from 'pinia'
import { useThemeStore } from '@/stores/theme'

const theme = useThemeStore()
const { isDark } = storeToRefs(theme)
</script>

<template>
  <button
    type="button"
    role="switch"
    class="theme-switch group inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full"
    :aria-checked="isDark"
    :aria-label="isDark ? '切换到日间模式' : '切换到夜间模式'"
    :title="isDark ? '切换到日间模式' : '切换到夜间模式'"
    @click="theme.toggle($event)"
  >
    <span
      class="relative flex h-6 w-11 items-center rounded-full border px-0.5 transition-colors duration-300"
      :class="
        isDark
          ? 'border-brand/35 bg-brand-soft'
          : 'border-line-strong bg-paper-3 group-hover:border-brand/40'
      "
    >
      <span
        class="pointer-events-none absolute left-1 flex h-3.5 w-3.5 items-center justify-center text-equiv transition-opacity duration-300"
        :class="isDark ? 'opacity-35' : 'opacity-0'"
        aria-hidden="true"
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" class="h-3 w-3">
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2M12 20v2M4.93 4.93l1.42 1.42M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" stroke-linecap="round" />
        </svg>
      </span>
      <span
        class="pointer-events-none absolute right-1 flex h-3.5 w-3.5 items-center justify-center text-brand transition-opacity duration-300"
        :class="isDark ? 'opacity-0' : 'opacity-35'"
        aria-hidden="true"
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" class="h-3 w-3">
          <path d="M20.2 14.2A8.2 8.2 0 0 1 9.8 3.8 8.4 8.4 0 1 0 20.2 14.2Z" stroke-linejoin="round" />
        </svg>
      </span>
      <span
        class="relative z-10 flex h-5 w-5 items-center justify-center rounded-full border border-line-strong bg-paper transition-transform duration-300 ease-out"
        :class="isDark ? 'translate-x-5 text-brand' : 'translate-x-0 text-equiv'"
      >
        <svg
          v-if="isDark"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="1.8"
          class="h-3 w-3"
          aria-hidden="true"
        >
          <path d="M20.2 14.2A8.2 8.2 0 0 1 9.8 3.8 8.4 8.4 0 1 0 20.2 14.2Z" stroke-linejoin="round" />
        </svg>
        <svg
          v-else
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="1.8"
          class="h-3 w-3"
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2M12 20v2M4.93 4.93l1.42 1.42M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" stroke-linecap="round" />
        </svg>
      </span>
    </span>
  </button>
</template>
