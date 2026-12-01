<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import StageHeader from '@/components/layout/StageHeader.vue'
import { familiesFor } from '@/core/models/registry'
import { prepareData, protocolFor } from '@/core/prepare'
import { useDataStore } from '@/stores/data'
import { useRunStore } from '@/stores/run'
import { useSettingsStore } from '@/stores/settings'

const data = useDataStore()
const settings = useSettingsStore()
const run = useRunStore()
const router = useRouter()

const prepared = computed(() => {
  if (!data.dataset || !data.target) return null
  return prepareData(data.dataset, data.target, data.selectedFeatures, data.timeColumn)
})

const families = computed(() => (prepared.value ? familiesFor(prepared.value.mode) : []))
const selected = ref<string[]>([])
const limitNote = ref(false)

watch(
  families,
  (list) => {
    selected.value = list.slice(0, Math.min(3, list.length)).map((family) => family.id)
    limitNote.value = false
  },
  { immediate: true },
)

const canRun = computed(() => selected.value.length >= 2 && prepared.value !== null)
const percent = computed(() =>
  run.progress.total > 0 ? Math.round((run.progress.done / run.progress.total) * 100) : 0,
)

function toggle(id: string, event?: Event): void {
  if (selected.value.includes(id)) {
    if (selected.value.length <= 2) {
      limitNote.value = true
      const input = event?.target as HTMLInputElement | null
      if (input) input.checked = true
      return
    }
    limitNote.value = false
    selected.value = selected.value.filter((item) => item !== id)
    return
  }
  limitNote.value = false
  selected.value = [...selected.value, id]
}

async function start(): Promise<void> {
  if (!prepared.value) return
  const protocol = protocolFor(prepared.value.y.length)
  await run.start(
    {
      mode: prepared.value.mode,
      x: prepared.value.x,
      y: prepared.value.y,
      familyIds: selected.value,
      repetitions: protocol.repetitions,
      folds: protocol.folds,
      innerFolds: protocol.innerFolds,
      seed: settings.seed,
      mainMetric: settings.mainMetric,
    },
    0.05,
    settings.delta,
  )
  if (run.status === 'done') void router.push('/lab/verdict')
}
</script>

<template>
  <section>
    <StageHeader
      :step="3"
      title="模型"
      description="候选只能从当前模式的模型池里选，默认三个。少于三个看不出分歧，多于六个读者抓不住重点。"
    />

    <div v-if="!prepared" class="mt-8 rounded border border-dashed border-line-strong bg-paper-2 px-6 py-12 text-center">
      <p class="text-sm text-ink-muted">数据还不足以运行，请回到数据页检查列选择。</p>
      <RouterLink to="/lab/data" class="mt-3 inline-block text-sm text-brand hover:underline">
        回到数据
      </RouterLink>
    </div>

    <template v-else>
      <p class="mt-4 text-xs text-ink-subtle">
        {{ prepared.mode === 'forecast' ? '预测模式模型池' : '解释模式模型池' }} ·
        已选 <span class="num">{{ selected.length }}</span> / {{ families.length }}
      </p>

      <div class="mt-3 grid gap-px overflow-hidden rounded border border-line bg-line sm:grid-cols-2">
        <label
          v-for="family in families"
          :key="family.id"
          class="flex cursor-pointer gap-3 bg-paper p-5 transition-colors duration-150 hover:bg-paper-2"
          :class="selected.includes(family.id) ? '' : 'opacity-70'"
        >
          <input
            type="checkbox"
            class="mt-1 h-4 w-4 accent-brand"
            :checked="selected.includes(family.id)"
            @change="toggle(family.id, $event)"
          />
          <span class="min-w-0">
            <span class="flex items-baseline justify-between gap-3">
              <span class="text-sm font-medium text-ink">{{ family.label }}</span>
              <span class="num shrink-0 text-[11px] text-ink-subtle">
                {{ family.candidates.length }} 组参数
              </span>
            </span>
            <span class="mt-1.5 block text-[13px] leading-relaxed text-ink-muted">
              {{ family.assumption }}
            </span>
            <span v-if="family.note" class="mt-1.5 block text-xs leading-relaxed text-ink-subtle">
              {{ family.note }}
            </span>
          </span>
        </label>
      </div>

      <p v-if="limitNote" role="status" class="mt-2 text-xs text-equiv">
        至少保留两个候选模型；要换模型，先勾选新的，再取消旧的。
      </p>

      <div class="mt-8 rounded border border-line bg-paper-2 p-4">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p class="text-sm font-medium">准备运行</p>
            <p class="num mt-1 text-xs text-ink-subtle">
              样本 {{ prepared.y.length }} · 主指标
              {{ settings.mainMetric.toUpperCase() }} · δ {{ settings.deltaPercent }}% · 种子
              {{ settings.seed }}
            </p>
          </div>
          <button
            type="button"
            class="inline-flex min-h-11 items-center justify-center rounded bg-brand-solid px-5 py-2.5 text-sm font-medium text-white transition-colors duration-150 hover:bg-brand-solid-hover disabled:cursor-not-allowed disabled:opacity-40"
            :disabled="!canRun || run.status === 'running'"
            @click="start"
          >
            {{ run.status === 'running' ? `计算中 ${percent}%` : '运行判定' }}
          </button>
        </div>

        <div v-if="run.status === 'running'" class="mt-3">
          <div class="h-1 w-full overflow-hidden rounded bg-line">
            <div class="h-full bg-brand transition-[width] duration-150" :style="{ width: `${percent}%` }" />
          </div>
          <p class="num mt-2 text-xs text-ink-subtle" aria-live="polite">
            已完成 {{ run.progress.done }} / {{ run.progress.total }} 次拟合
          </p>
        </div>

        <p v-if="!canRun" class="mt-2 text-xs text-equiv">至少选择两个模型。</p>
        <p v-if="run.status === 'error'" role="alert" class="mt-2 text-xs text-danger">
          {{ run.error }}
        </p>
      </div>
    </template>
  </section>
</template>
