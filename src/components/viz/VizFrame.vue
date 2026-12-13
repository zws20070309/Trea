<script setup lang="ts">
import { computed, inject, ref } from 'vue'
import MathText from '../math/MathText.vue'
import { SIM_LOOP_KEY } from './useSimLoop'
import type { MetricItem } from './types'

const props = defineProps<{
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
  /** 可选：Viz 自带历史帧时显式声明能否回退；不传则跟随 useSimLoop */
  canStepBack?: boolean
  /** 可选：覆盖“上一步”禁用时的说明 */
  stepBackHint?: string
  /** 可选：Viz 自己的回退回调；不传则使用 useSimLoop 的快照 */
  stepBack?: () => void
}>()

const emit = defineEmits<{
  (event: 'toggle'): void
  (event: 'step'): void
  (event: 'step-back'): void
  (event: 'reset'): void
  (event: 'update:speed', value: number): void
}>()

const speeds = [0.5, 1, 2, 4]

/** 同一个 Viz 里的播放循环；注入不到说明该演示没有共享历史帧 */
const loop = inject(SIM_LOOP_KEY, null)

const backSupported = computed(
  () => props.canStepBack === true || Boolean(props.stepBack) || Boolean(loop?.snapshotSupported),
)

const backEnabled = computed(() => {
  if (props.canStepBack === true) return true
  if (props.stepBack) return true
  return loop ? loop.canStepBack.value : false
})

const backReason = computed(() => {
  if (props.stepBackHint) return props.stepBackHint
  if (backEnabled.value) return '回到上一帧'
  return backSupported.value
    ? '已经在最初状态：没有更早的历史帧可以回退'
    : '该演示暂未记录历史帧：没有可回退的状态快照'
})

const nextReason = computed(() =>
  props.done
    ? '已到达结束状态：后面不再生成新状态，先重置再播放'
    : '推进一帧：生成下一个状态',
)

const stageText = computed(
  () => props.stageLabel?.trim() || (props.done ? '已完成' : props.playing ? '播放中' : '已暂停'),
)

function goBack(): void {
  if (!backEnabled.value) return
  if (loop?.stepBack()) return
  if (props.stepBack) {
    props.stepBack()
    return
  }
  emit('step-back')
}

/* ---------- 参数：拖动时先暂停，并说明改后值与重算方式 ---------- */

/** 改后值：可见，但不放进 aria-live，避免拖动时连续抢读 */
const paramDraft = ref('')
/** 拖动开始 / 松开后的提示：只在两个时刻各更新一次，交给 aria-live 播报 */
const paramNotice = ref('')
let adjusting = false

function readValue(target: EventTarget | null): string {
  if (target instanceof HTMLSelectElement) {
    return target.selectedOptions[0]?.textContent?.trim() || target.value
  }
  if (target instanceof HTMLInputElement) return target.value
  return ''
}

function onParamInput(event: Event): void {
  loop?.pause()
  const value = readValue(event.target)
  paramDraft.value = value ? `改后值：${value}（动画已暂停）` : '参数已改，动画已暂停'
  if (adjusting) return
  adjusting = true
  paramNotice.value = '开始调整参数，动画已暂停。'
}

function onParamChange(): void {
  adjusting = false
  paramNotice.value =
    '参数已确认，动画保持暂停：点“重置”会基于新参数重算；不重置则保留原版对照。'
}

function reset(): void {
  paramDraft.value = ''
  paramNotice.value = ''
  emit('reset')
}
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
        <!-- 播放条：上一步 / 播放暂停 / 下一步 / 当前阶段 / 倍速 / 重置 -->
        <span class="inline-flex" :title="backReason">
          <button
            type="button"
            class="inline-flex min-h-11 items-center rounded border border-line-strong px-3 text-xs transition-colors duration-150 hover:bg-paper-3 disabled:cursor-not-allowed disabled:opacity-40"
            :disabled="!backEnabled"
            :title="backReason"
            :aria-label="backEnabled ? undefined : `上一步：${backReason}`"
            @click="goBack"
          >
            上一步
          </button>
        </span>
        <button
          type="button"
          class="inline-flex min-h-11 items-center justify-center rounded bg-brand-solid px-4 text-xs font-medium text-white transition-colors duration-150 hover:bg-brand-solid-hover"
          @click="emit('toggle')"
        >
          {{ done ? '重播' : playing ? '暂停' : '播放' }}
        </button>
        <span class="inline-flex" :title="nextReason">
          <button
            type="button"
            class="inline-flex min-h-11 items-center rounded border border-line-strong px-3 text-xs transition-colors duration-150 hover:bg-paper-3 disabled:cursor-not-allowed disabled:opacity-40"
            :disabled="done"
            :title="nextReason"
            :aria-label="done ? `下一步：${nextReason}` : undefined"
            @click="emit('step')"
          >
            下一步
          </button>
        </span>
        <p class="inline-flex min-h-11 items-center gap-1.5 text-[11px] text-ink-subtle">
          <span class="whitespace-nowrap">当前阶段</span>
          <span class="max-w-[14rem] truncate rounded border border-line bg-paper px-2 py-1 text-ink-muted">
            {{ stageText }}
          </span>
        </p>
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
        <button
          type="button"
          class="ml-3 inline-flex min-h-11 items-center rounded border border-line-strong px-3 text-xs transition-colors duration-150 hover:bg-paper-3 sm:ml-5"
          @click="reset"
        >
          重置
        </button>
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
        <div v-if="$slots.params" @input="onParamInput" @change="onParamChange">
          <p class="text-xs font-medium text-ink">参数</p>
          <div class="mt-3 space-y-3">
            <slot name="params" />
          </div>
          <p v-if="paramDraft" class="mt-2 text-[11px] leading-relaxed text-ink-muted">
            {{ paramDraft }}
          </p>
          <p
            v-if="paramNotice"
            class="mt-1 text-[11px] leading-relaxed text-ink-subtle"
            aria-live="polite"
          >
            {{ paramNotice }}
          </p>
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
