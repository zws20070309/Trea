<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import StageHeader from '@/components/layout/StageHeader.vue'
import StageEmpty from '@/components/layout/StageEmpty.vue'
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

function sameIds(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false
  const left = [...a].sort()
  const right = [...b].sort()
  return left.every((id, index) => id === right[index])
}

watch(
  [families, () => run.record?.runId],
  ([list]) => {
    // 沿用「当前选择」或恢复记录里的模型池，避免一进页面就把自己的结论判成过期
    const pool =
      run.candidates.length > 0 ? run.candidates : (run.record?.config.familyIds ?? [])
    const kept = pool.filter((id) => list.some((family) => family.id === id))
    selected.value =
      kept.length >= 2
        ? kept
        : list.slice(0, Math.min(3, list.length)).map((family) => family.id)
    limitNote.value = false
    run.setCandidates(selected.value)
  },
  { immediate: true },
)

// 候选变化即让当前运行失效：结论页与导出会同时锁定
watch(selected, (ids) => run.setCandidates(ids))

const canRun = computed(() => selected.value.length >= 2 && prepared.value !== null)
const percent = computed(() =>
  run.progress.total > 0 ? Math.round((run.progress.done / run.progress.total) * 100) : 0,
)

/** 默认三个候选各自的角色；只有仍在使用默认集合时才显示这段理由 */
const defaultIds = computed(() =>
  families.value.slice(0, Math.min(3, families.value.length)).map((family) => family.id),
)
const usingDefault = computed(
  () => defaultIds.value.length >= 2 && sameIds(selected.value, defaultIds.value),
)
const defaultReason = computed(() =>
  families.value[0]?.kind === 'forecast'
    ? '默认三个都是无调参基线：Naive 看末值，Mean 看平均水平，Drift 看趋势。先用简单规则确认「复杂模型是否真的必要」。'
    : '默认三个各承担一个角色：线性回归是可解释基线，岭回归是共线性对照，k 近邻是局部非线性对照。',
)

const featureCount = computed(() => prepared.value?.x[0]?.length ?? 0)

function dependencyText(kind: 'regression' | 'forecast'): string {
  if (kind === 'forecast') {
    return `时间列「${data.timeColumn ?? '—'}」+ 目标序列「${data.target ?? '—'}」；其他列不参与。`
  }
  const features = data.selectedFeatures
  const names = features.length <= 4 ? features.join('、') : `${features.slice(0, 4).join('、')} 等 ${features.length} 列`
  return `目标列「${data.target ?? '—'}」+ ${featureCount.value} 个特征列（${names || '—'}）。`
}

/** 上一次运行（若有）的模型池与当前勾选是否一致 */
const frozenIds = computed(() => run.record?.config.familyIds ?? null)
const changedSinceRun = computed(() => {
  if (!frozenIds.value) return false
  return run.stale || !sameIds(selected.value, frozenIds.value)
})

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
  <section class="stage-flow">
    <StageHeader
      :step="3"
      title="模型"
      description="一行一个候选：左边决定是否参加，中间写清它依赖什么，右边写它假设了什么。默认三个，少于两个就无法组成参照。"
    />

    <StageEmpty
      v-if="!prepared"
      class="mt-8"
      title="数据还不足以运行"
      hint="回到数据页，确认已经选定目标列和至少一个特征列。"
      to="/lab/data"
      action="回到数据"
    />

    <template v-else>
      <div class="mt-4 flex flex-wrap items-baseline justify-between gap-3">
        <p class="text-xs text-ink-subtle">
          {{ prepared.mode === 'forecast' ? '预测模式模型池' : '解释模式模型池' }} ·
          已选 <span class="num">{{ selected.length }}</span> / {{ families.length }}
        </p>
        <p v-if="usingDefault" class="text-xs text-brand">默认选择</p>
      </div>

      <p v-if="usingDefault" class="mt-2 rounded border border-line bg-paper-2 px-4 py-2.5 text-xs leading-relaxed text-ink-muted">
        为什么默认是这三个：{{ defaultReason }}
      </p>

      <ul class="mt-3 overflow-hidden rounded border border-line bg-line">
        <li
          v-for="family in families"
          :key="family.id"
          class="grid gap-3 border-b border-line bg-paper px-4 py-4 last:border-b-0 sm:grid-cols-[auto_minmax(0,1fr)_minmax(0,1.05fr)] sm:items-start sm:gap-5"
          :class="selected.includes(family.id) ? '' : 'opacity-70'"
        >
          <label class="flex items-center gap-2 sm:pt-0.5">
            <input
              type="checkbox"
              class="h-4 w-4 accent-brand"
              :checked="selected.includes(family.id)"
              :aria-label="`选择 ${family.label}`"
              @change="toggle(family.id, $event)"
            />
            <span class="text-xs text-ink-subtle sm:hidden">
              {{ selected.includes(family.id) ? '参加' : '不参加' }}
            </span>
          </label>

          <div class="min-w-0">
            <p class="text-sm font-medium text-ink">{{ family.label }}</p>
            <dl class="mt-1.5 space-y-1 text-xs leading-relaxed">
              <div class="flex gap-1.5">
                <dt class="shrink-0 text-ink-subtle">依赖</dt>
                <dd class="text-ink-muted">{{ dependencyText(family.kind) }}</dd>
              </div>
              <div class="flex gap-1.5">
                <dt class="shrink-0 text-ink-subtle">调参</dt>
                <dd class="num text-ink-muted">折内选择 {{ family.candidates.length }} 组参数</dd>
              </div>
              <div v-if="family.note" class="flex gap-1.5">
                <dt class="shrink-0 text-ink-subtle">边界</dt>
                <dd class="text-ink-subtle">{{ family.note }}</dd>
              </div>
            </dl>
          </div>

          <div class="min-w-0 border-t border-line pt-2.5 sm:border-t-0 sm:pt-0">
            <p class="text-xs text-ink-subtle">假设</p>
            <p class="mt-1 text-[13px] leading-relaxed text-ink-muted">{{ family.assumption }}</p>
          </div>
        </li>
      </ul>

      <p v-if="limitNote" role="status" class="mt-2 text-xs text-equiv">
        至少保留两个候选模型；要换模型，先勾选新的，再取消旧的。
      </p>

      <p
        v-if="selected.length < 2"
        role="status"
        class="mt-3 rounded border border-equiv/40 bg-equiv-soft px-4 py-2.5 text-xs leading-relaxed text-equiv"
      >
        少于两个候选无法比较：只剩一个模型时没有参照，排行榜只有一行，结论页不会判胜负，只能给描述性结果。请再勾选至少一个模型。
      </p>

      <div
        v-if="changedSinceRun"
        role="status"
        class="mt-3 rounded border border-equiv/40 bg-equiv-soft px-4 py-2.5 text-xs leading-relaxed text-equiv"
      >
        上一次运行已失效：候选或设置与运行记录不一致，旧排行榜不会再当作本次结果。
        <RouterLink to="/lab/verdict" class="underline">查看只读记录</RouterLink>
        ，重新运行后才会有新的结论与可导出的包。
      </div>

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

        <p v-if="!canRun" class="mt-2 text-xs text-equiv">
          至少选择两个模型：少于两个时没有参照对象，无法比较。
        </p>
        <p v-if="run.status === 'error'" role="alert" class="mt-2 text-xs text-danger">
          {{ run.error }}
        </p>
      </div>
    </template>
  </section>
</template>
