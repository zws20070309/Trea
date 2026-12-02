<script setup lang="ts">
import MathText from '../math/MathText.vue'
import type { MetricItem } from './types'

defineProps<{
  title: string
  subtitle?: string
  narration: string
  pseudocode: string[]
  codeLine?: number
  metrics: MetricItem[]
  playing: boolean
  done: boolean
  speed: number
  stageLabel?: string
}>()

const emit = defineEmits<{
  (event: 'toggle'): void
  (event: 'step'): void
  (event: 'reset'): void
  (event: 'update:speed', value: number): void
}>()

const speeds = [0.5, 1, 2, 4]
</script>

<template>
  <section class="overflow-hidden rounded border border-line bg-paper">
    <header
      class="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-paper-2 px-4 py-3"
    >
      <div class="min-w-0">
        <p class="text-sm font-medium text-ink">{{ title }}</p>
        <p v-if="subtitle" class="mt-0.5 text-xs text-ink-subtle">{{ subtitle }}</p>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <button
          type="button"
          class="inline-flex min-h-11 items-center rounded border border-line-strong px-3 text-xs transition-colors duration-150 hover:bg-paper-3"
          @click="emit('reset')"
        >
          重置
        </button>
        <button
          type="button"
          class="inline-flex min-h-11 items-center rounded border border-line-strong px-3 text-xs transition-colors duration-150 hover:bg-paper-3 disabled:cursor-not-allowed disabled:opacity-40"
          :disabled="done"
          @click="emit('step')"
        >
          单步
        </button>
        <button
          type="button"
          class="inline-flex min-h-11 items-center justify-center rounded bg-brand-solid px-4 text-xs font-medium text-white transition-colors duration-150 hover:bg-brand-solid-hover"
          @click="emit('toggle')"
        >
          {{ done ? '重播' : playing ? '暂停' : '播放' }}
        </button>
        <label class="inline-flex min-h-11 items-center gap-1.5 text-xs text-ink-subtle">
          <span class="sr-only">播放速度</span>
          <select
            class="min-h-11 rounded border border-line-strong bg-paper px-2 text-xs text-ink"
            :value="speed"
            @change="emit('update:speed', Number(($event.target as HTMLSelectElement).value))"
          >
            <option v-for="value in speeds" :key="value" :value="value">{{ value }}×</option>
          </select>
        </label>
      </div>
    </header>

    <div class="grid lg:grid-cols-[minmax(0,1fr)_340px]">
      <div class="min-w-0 p-4">
        <slot name="canvas" />

        <p
          class="mt-3 min-h-12 rounded border border-line bg-paper-2 px-3 py-2 text-[13px] leading-relaxed text-ink-muted"
          aria-live="polite"
        >
          {{ narration }}
        </p>

        <div v-if="$slots.legend" class="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-ink-subtle">
          <slot name="legend" />
        </div>
      </div>

      <aside class="border-t border-line bg-paper-2/60 p-4 lg:border-t-0 lg:border-l">
        <div v-if="$slots.params">
          <p class="text-xs font-medium text-ink">参数</p>
          <div class="mt-3 space-y-3">
            <slot name="params" />
          </div>
        </div>

        <dl class="mt-5 grid grid-cols-2 gap-x-3 gap-y-2 text-xs">
          <div v-for="metric in metrics" :key="metric.label">
            <dt class="text-ink-subtle">{{ metric.label }}</dt>
            <dd class="num mt-0.5 text-sm text-ink">{{ metric.value }}</dd>
          </div>
        </dl>

        <div class="mt-5 border-t border-line pt-4">
          <p class="text-xs font-medium text-ink">伪代码</p>
          <ol class="num mt-2 max-h-64 space-y-0.5 overflow-y-auto font-mono text-[11px] leading-relaxed">
            <li
              v-for="(line, index) in pseudocode"
              :key="index"
              class="flex gap-2 rounded px-2 py-0.5"
              :class="
                index === codeLine
                  ? 'bg-brand-soft font-medium text-brand'
                  : 'text-ink-muted'
              "
            >
              <span class="w-3 shrink-0 text-right text-ink-subtle">{{ index + 1 }}</span>
              <span class="min-w-0 flex-1 whitespace-pre-wrap"><MathText :text="line" /></span>
            </li>
          </ol>
        </div>
      </aside>
    </div>
  </section>
</template>
