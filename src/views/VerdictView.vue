<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import StageHeader from '@/components/layout/StageHeader.vue'
import StageEmpty from '@/components/layout/StageEmpty.vue'
import DivergenceMap from '@/components/charts/DivergenceMap.vue'
import { prepareData } from '@/core/prepare'
import { decide } from '@/core/verdict/decide'
import { RULES } from '@/core/verdict/thresholds'
import type { Severity } from '@/core/verdict/reasons'
import { useDataStore } from '@/stores/data'
import { useRunStore } from '@/stores/run'
import { useSettingsStore } from '@/stores/settings'

const data = useDataStore()
const run = useRunStore()
const settings = useSettingsStore()

const prepared = computed(() => {
  if (!data.dataset || !data.target) return null
  return prepareData(data.dataset, data.target, data.selectedFeatures, data.timeColumn)
})

/** 表格顺序与判定共用同一排序/并列规则（见 decide.rankModels） */
const models = computed(() => {
  const list = [...(run.result?.models ?? [])].filter((model) => Number.isFinite(model.loss))
  const ranks = run.verdict?.ranks ?? []
  if (ranks.length === 0) return list
  const order = new Map(ranks.map((item) => [item.familyId, item.rank]))
  return list.sort((a, b) => (order.get(a.familyId) ?? 0) - (order.get(b.familyId) ?? 0))
})

function rankOf(familyId: string): number | null {
  return (run.verdict?.ranks ?? []).find((item) => item.familyId === familyId)?.rank ?? null
}

const steps = computed(() => run.verdict?.steps ?? [])

const statusText = computed(() => {
  switch (run.verdict?.status) {
    case 'coverage':
      return '覆盖不完整'
    case 'single_model':
      return '只有一个可用模型'
    case 'no_model':
      return '没有任何模型完成验证'
    case 'constant_target':
      return '目标列是常量'
    case 'non_finite':
      return '出现非有限数'
    case 'degenerate':
      return '检验退化'
    default:
      return '可以比较'
  }
})

const pairwiseUnitText = computed(
  () => run.verdict?.pairwiseUnit ?? (run.result?.mainMetric === 'mae' ? '损失差（单位）' : '损失差（单位²）'),
)

const coverageRows = computed(() =>
  (run.verdict?.coverage ?? []).map((item) => ({
    ...item,
    ratioText: Number.isFinite(item.ratio) ? `${Math.round(item.ratio * 100)}%` : '—',
    reasonText: item.reasons.length > 0 ? item.reasons.join('；') : '—',
  })),
)

const coverageIncomplete = computed(() =>
  (run.verdict?.coverage ?? []).some((item) => item.failed > 0 || item.ratio < 1),
)

const stepToneClass: Record<string, string> = {
  ok: 'border-l-win',
  warn: 'border-l-equiv',
  fail: 'border-l-danger',
}
const bestId = computed(() => run.verdict?.bestFamilyId ?? '')
const featureNames = computed(() =>
  prepared.value?.mode === 'regression' ? data.selectedFeatures : [],
)

const badgeClass = computed(() => {
  switch (run.verdict?.state) {
    case 'win':
      return 'border-win text-win'
    case 'equivalent':
      return 'border-equiv text-equiv'
    default:
      return 'border-unknown text-unknown'
  }
})

const accentClass = computed(() => {
  switch (run.verdict?.state) {
    case 'win':
      return 'border-l-win'
    case 'equivalent':
      return 'border-l-equiv'
    default:
      return 'border-l-unknown'
  }
})

const percent = computed(() =>
  run.progress.total > 0 ? Math.round((run.progress.done / run.progress.total) * 100) : 0,
)

/** 与导出、灵敏度入口共用同一判断；不看实时数据，只看运行记录与指纹 */
const canInfer = computed(() => run.canInfer)
const isStale = computed(() => run.stale)

function formatTime(value: string | undefined): string {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString('zh-CN', { hour12: false })
}

const highRiskCount = computed(
  () => run.reasons.filter((reason) => reason.severity === 'high').length,
)

function severityLabel(severity: Severity): string {
  if (severity === 'high') return '高风险'
  if (severity === 'medium') return '中风险'
  return '低风险'
}

function severityClass(severity: Severity): string {
  if (severity === 'high') return 'border-danger/40 bg-danger-soft text-danger'
  if (severity === 'medium') return 'border-equiv/40 bg-equiv-soft text-equiv'
  return 'border-line-strong bg-paper-3 text-ink-muted'
}

function format(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—'
  return value.toFixed(4)
}

function pctText(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—'
  return `${(value * 100).toFixed(1)}%`
}

/** p 值极小不写 0：统一显示 <0.0001 */
function formatP(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—'
  if (value < 0.0001) return '<0.0001'
  return value.toFixed(4)
}

function stateLabel(state: string | null): string {
  if (state === 'win') return '观察改善超过门槛'
  if (state === 'equivalent') return '观察改善未达门槛'
  if (state === 'unclear') return '本次未检出差异'
  return '—'
}

function testStatusLabel(item: { testStatus: string; significant: boolean }): string {
  if (item.testStatus === 'insufficient') return '配对单元不足，不可检验'
  if (item.testStatus === 'degenerate') return '零方差差分，退化'
  return item.significant ? '与参照可辨' : '与参照不可辨'
}

/* --------------------------- 顶部两行与状态流 --------------------------- */

/** 第一行只放观测事实：样本、主指标、点估计与差距 */
const facts = computed(() => {
  const verdict = run.verdict
  const result = run.result
  if (!verdict || !result) return null
  return {
    sample: result.n,
    metric: result.mainMetric.toUpperCase(),
    best: verdict.bestLabel || '—',
    bestLoss: format(verdict.bestLoss),
    secondLabel:
      verdict.ranks.filter((item) => Number.isFinite(item.loss))[1]?.familyLabel ?? '—',
    secondLoss: format(verdict.secondLoss),
    diff: verdict.relativeAvailable
      ? `绝对差 ${format(verdict.absoluteDiff)}，相对 ${pctText(verdict.effect)}`
      : `绝对差 ${format(verdict.absoluteDiff)}（相对改善无定义）`,
  }
})

/** 第二行只放证据强度：判定、门槛、配对检验与覆盖 */
const strength = computed(() => {
  const verdict = run.verdict
  if (!verdict) return null
  const significant = verdict.pairwise.filter((item) => item.significant).length
  const matched = verdict.pairwise.reduce((max, item) => Math.max(max, item.matched), 0)
  const completed = verdict.coverage.map((item) => item.completed)
  return {
    label: verdict.label,
    alpha: verdict.alpha,
    delta: Math.round(verdict.delta * 100),
    pairwise: verdict.pairwise.length,
    significant,
    matched,
    minCompleted: completed.length > 0 ? Math.min(...completed) : 0,
    planned: verdict.plannedUnits,
    status: statusText.value,
  }
})

const expiredNotice = computed(() => isStale.value)

/** 无法区分：点估计有差，但校正后仍分不开 */
const cannotDistinguish = computed(
  () =>
    !expiredNotice.value &&
    run.verdict?.status === 'comparable' &&
    run.verdict?.state === 'unclear',
)

/** 覆盖不足：有候选没跑完，只给描述性结果 */
const coverageNotice = computed(
  () => !expiredNotice.value && run.verdict?.status === 'coverage',
)

/** 其他暂不判定：常量目标、单模型、无模型、非有限数、检验退化 */
const blockedNotice = computed(
  () =>
    run.verdict?.descriptiveOnly === true &&
    run.verdict?.status !== 'coverage' &&
    !expiredNotice.value,
)

/**
 * 覆盖不足时的探索性共同子集：默认关闭、不计算；
 * 开启后只在所有候选都完成的折 / 同一测试行上算描述性指标，不回流到判定与可信集合。
 */
const commonSubsetOpen = ref(false)
const commonSubset = computed(() => {
  if (!commonSubsetOpen.value) return null
  const verdict = run.verdict
  const result = run.result
  if (!verdict || !result) return null
  return decide(result, verdict.alpha, verdict.delta, { commonSubset: true }).commonSubset ?? null
})

function onCommonSubsetToggle(event: Event): void {
  const target = event.target
  if (target instanceof HTMLDetailsElement) commonSubsetOpen.value = target.open
}

/* ------------------------------ 紧凑排行榜 ------------------------------ */

const ranking = computed(() => {
  const verdict = run.verdict
  if (!verdict) return []
  const bestLoss = verdict.bestLoss
  return verdict.ranks
    .filter((item) => Number.isFinite(item.loss))
    .map((item) => {
    const model = models.value.find((entry) => entry.familyId === item.familyId)
    const coverage = verdict.coverage.find((entry) => entry.familyId === item.familyId)
    const diff = Number.isFinite(bestLoss) && bestLoss > 0 ? (item.loss - bestLoss) / bestLoss : Number.NaN
    return {
      familyId: item.familyId,
      familyLabel: item.familyLabel,
      rank: item.rank,
      loss: item.loss,
      params: model?.params ?? null,
      completed: coverage?.completed ?? 0,
      planned: coverage?.planned ?? 0,
      tie: verdict.ranks.filter((other) => other.rank === item.rank).length > 1,
      diffText: !Number.isFinite(diff)
        ? '—'
        : Math.abs(diff) < 1e-12
          ? '并列'
          : `+${(diff * 100).toFixed(1)}%`,
    }
  })
})

const selectedModelId = ref<string | null>(null)
const diagnosticsOpen = ref(false)

watch(
  () => run.verdict?.bestFamilyId,
  (id) => {
    selectedModelId.value = id ?? null
  },
  { immediate: true },
)

const selectedRow = computed(
  () => ranking.value.find((row) => row.familyId === selectedModelId.value) ?? null,
)
const selectedModel = computed(
  () => models.value.find((model) => model.familyId === selectedModelId.value) ?? null,
)
const selectedPair = computed(
  () => run.verdict?.pairwise.find((item) => item.familyId === selectedModelId.value) ?? null,
)
const selectedCoverage = computed(
  () => run.verdict?.coverage.find((item) => item.familyId === selectedModelId.value) ?? null,
)

/** 选中行的解释优先展示：先解释这一行，再让人按需展开全表与诊断 */
const selectedExplanation = computed(() => {
  const verdict = run.verdict
  const id = selectedModelId.value
  if (!verdict || !id) return []
  const notes: string[] = []
  const coverage = selectedCoverage.value
  if (coverage && coverage.failed > 0) {
    notes.push(
      `有 ${coverage.failed} 个评测单元失败（${coverage.reasons.join('；') || '未给出原因'}）。覆盖不完整时，这一行的分数只作描述，不参与胜负。`,
    )
  }
  if (verdict.bestFamilyId === id) {
    notes.push('它是点估计第一；第一名由同一批折选出，存在轻微乐观偏差，不能当成「真实最优」。')
    notes.push(
      verdict.credibleIds.includes(id)
        ? '它同时落在可信集合里：其他候选没有被检验排除。'
        : '它没有形成可信集合：下面只保留描述性事实。',
    )
  } else {
    const pair = selectedPair.value
    if (!pair) {
      notes.push('它没有进入与参照的配对检验：先满足覆盖与候选数量条件。')
    } else if (pair.testStatus !== 'ok') {
      notes.push(`配对检验不可用（${testStatusLabel(pair)}），不能据此判断它与参照的差异。`)
    } else if (pair.significant) {
      notes.push(
        `Holm 校正后与参照可辨（p=${formatP(pair.pAdjusted)}），差值 ${format(pair.meanDiff)}；方向与排序一致时才说明它更差。`,
      )
    } else {
      notes.push(
        `Holm 校正后仍无法与参照区分（p=${formatP(pair.pAdjusted)}）：可以把它留在可信集合里，但不能说它更差。`,
      )
    }
  }
  if (verdict.descriptiveOnly) {
    notes.push('本次判定为「暂不判定」：这些解释只描述观测事实，不构成胜负。')
  }
  return notes
})

function selectRow(id: string): void {
  selectedModelId.value = id
}

function scrollToSection(id: string): void {
  document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

function openDiagnostics(): void {
  diagnosticsOpen.value = true
  void nextTick(() => scrollToSection('reasons-title'))
}

function onDiagnosticsToggle(event: Event): void {
  const target = event.target
  if (target instanceof HTMLDetailsElement) diagnosticsOpen.value = target.open
}

const sensitivityCells = computed(() => {
  const cells = run.sensitivity ?? []
  const find = (dropOutliers: boolean, metric: 'rmse' | 'mae') =>
    cells.find((cell) => cell.dropOutliers === dropOutliers && cell.metric === metric) ?? null
  return {
    keepRmse: find(false, 'rmse'),
    keepMae: find(false, 'mae'),
    dropRmse: find(true, 'rmse'),
    dropMae: find(true, 'mae'),
  }
})

const sensitivityShift = computed(() => {
  const cells = run.sensitivity ?? []
  const labels = [...new Set(cells.map((cell) => cell.bestLabel).filter((label) => label !== '—'))]
  const states = [...new Set(cells.map((cell) => cell.state).filter((state) => state !== null))]
  return { labels, changed: labels.length > 1 || states.length > 1 }
})

async function runSensitivity(): Promise<void> {
  if (!prepared.value || !run.result || !run.canInfer) return
  await run.analyseSensitivity(
    {
      mode: run.result.mode,
      x: prepared.value.x,
      y: prepared.value.y,
      familyIds: run.result.models.map((model) => model.familyId),
      repetitions: 1,
      folds: 5,
      innerFolds: 3,
      seed: run.record?.config.seed ?? run.result.seed,
      mainMetric: run.result.mainMetric,
    },
    run.record?.config.delta ?? settings.delta,
    run.record?.config.alpha ?? 0.05,
  )
}
</script>

<template>
  <section class="stage-flow">
    <StageHeader
      :step="4"
      title="结论"
      description="这是唯一允许下判断的一页。先分开写观测事实与证据强度，再按固定顺序走完六段；覆盖不足或检验退化时只给描述性结果。"
    />

    <div v-if="run.status === 'running'" class="mt-8 rounded border border-line bg-paper-2 p-6" aria-live="polite">
      <p class="text-sm">正在计算：已完成 {{ run.progress.done }} / {{ run.progress.total }} 次拟合</p>
      <div class="mt-3 h-1 w-full overflow-hidden rounded bg-line">
        <div class="h-full bg-brand transition-[width] duration-150" :style="{ width: `${percent}%` }" />
      </div>
    </div>

    <div v-else-if="run.status === 'error'" role="alert" class="mt-8 rounded border border-danger/40 bg-danger-soft px-4 py-3 text-sm text-danger">
      计算失败：{{ run.error || '未知错误' }}。
      <RouterLink to="/lab/models" class="ml-1 underline">回到模型页重试</RouterLink>
    </div>

    <StageEmpty
      v-else-if="!run.result || !run.verdict"
      class="mt-8"
      title="还没有运行结果"
      hint="结论页只展示已经跑完的判定，先去选模型并运行一次。"
      to="/lab/models"
      action="去选模型并运行"
    />

    <template v-else>
      <div
        v-if="expiredNotice"
        role="status"
        class="mt-5 rounded border border-equiv/40 bg-equiv-soft px-4 py-3 text-sm text-equiv"
      >
        <p class="font-medium">已过期 · 上次运行只读</p>
        <p class="mt-1">
          数据「{{ run.record?.source.datasetName }}」 · {{ formatTime(run.record?.finishedAt) }} ·
          运行 <span class="font-mono">{{ run.record?.runId }}</span>
        </p>
        <p class="mt-1">
          数据、模型池或参数已经变化，下面的结论、灵敏度分析与下载都已锁定。本页只保留上次运行的只读记录。
        </p>
        <RouterLink
          to="/lab/models"
          class="mt-2 inline-flex min-h-9 items-center rounded border border-equiv/60 px-2.5 text-xs"
        >
          重新运行，生成新结论
        </RouterLink>
      </div>

      <section
        v-if="facts && strength"
        class="mt-5 rounded border border-line bg-paper-2 px-4 py-3"
        aria-label="观测事实与证据强度"
      >
        <div class="grid gap-2 border-b border-line pb-3 sm:grid-cols-[88px_minmax(0,1fr)] sm:gap-4">
          <p class="text-xs font-medium text-ink-subtle">观测事实</p>
          <p class="text-[13px] leading-relaxed text-ink">
            样本 {{ facts.sample }} 行 · 主指标 {{ facts.metric }} · 点估计第一「{{ facts.best }}」
            {{ facts.bestLoss }}
            <template v-if="facts.secondLabel !== '—'">
              ，次优「{{ facts.secondLabel }}」{{ facts.secondLoss }}
            </template>
            · {{ facts.diff }}
          </p>
        </div>
        <div class="grid gap-2 pt-3 sm:grid-cols-[88px_minmax(0,1fr)] sm:gap-4">
          <p class="text-xs font-medium text-ink-subtle">证据强度</p>
          <p class="text-[13px] leading-relaxed text-ink">
            判定「{{ strength.label }}」 · α={{ strength.alpha }} · δ={{ strength.delta }}% ·
            配对检验 {{ strength.pairwise }} 组（{{ strength.significant }} 组与参照可辨，最多 {{ strength.matched }} 个可比单元）·
            覆盖最少 {{ strength.minCompleted }}/{{ strength.planned }} · 状态：{{ strength.status }}
          </p>
        </div>
      </section>

      <div
        v-if="cannotDistinguish"
        role="status"
        class="mt-4 rounded border border-equiv/40 bg-equiv-soft px-4 py-3 text-sm text-equiv"
      >
        <p class="font-medium">无法区分：本次未检出差异</p>
        <p class="mt-1 text-[13px] leading-relaxed">
          点估计有高低，但校正后仍无法把可信集合里的候选与参照分开。这不是「两者等价」，只是这批数据与这个协议还分不开。
        </p>
        <div class="mt-2 flex flex-wrap items-center gap-3">
          <button type="button" class="text-xs underline" @click="scrollToSection('pairwise-title')">
            去看两两检验
          </button>
          <RouterLink to="/lab/models" class="text-xs underline">换候选或换主指标重跑</RouterLink>
        </div>
      </div>

      <div
        v-if="coverageNotice"
        role="status"
        class="mt-4 rounded border border-equiv/40 bg-equiv-soft px-4 py-3 text-sm text-equiv"
      >
        <p class="font-medium">覆盖不足：暂不判胜负</p>
        <p class="mt-1 text-[13px] leading-relaxed">
          有候选没有跑完全部评测单元。可用分数照常展示，但不在不完整覆盖上判胜负；失败如果集中在困难样本，剩下的共同子集分数会偏乐观。
        </p>
        <div class="mt-2 flex flex-wrap items-center gap-3">
          <button type="button" class="text-xs underline" @click="scrollToSection('coverage-title')">
            查看失败折与原因
          </button>
          <RouterLink to="/lab/models" class="text-xs underline">回到模型页重跑</RouterLink>
        </div>
      </div>

      <details
        v-if="coverageNotice"
        class="mt-3 rounded border border-line bg-paper-2 px-4 py-3"
        @toggle="onCommonSubsetToggle"
      >
        <summary class="cursor-pointer text-sm text-ink-muted">
          查看共同成功子集（探索性）
          <span class="ml-1.5 text-xs text-ink-subtle">
            默认关闭；开启后只在所有候选都成功完成的共同折 / 同一测试行上算描述性指标
          </span>
        </summary>

        <div v-if="commonSubset" class="mt-3">
          <p class="rounded border border-equiv/40 bg-equiv-soft px-3 py-2 text-xs leading-relaxed text-equiv">
            {{ commonSubset.warning }}
          </p>

          <template v-if="commonSubset.available">
            <p class="num mt-3 text-xs text-ink-subtle">
              共同键数 {{ commonSubset.count }} / 计划 {{ commonSubset.plannedUnits }} 个评测单元 ·
              参与候选 {{ commonSubset.modelCount }} 个
            </p>
            <p class="mt-1 text-xs leading-relaxed text-ink-muted">{{ commonSubset.missingNote }}</p>
            <div
              class="mt-3 overflow-x-auto rounded border border-line"
              tabindex="0"
              role="region"
              aria-label="共同成功子集描述性指标（可横向滚动）"
            >
              <table class="w-full border-collapse text-sm">
                <caption class="sr-only">
                  共同成功子集上的描述性指标，按候选原有顺序排列，不构成排名
                </caption>
                <thead class="bg-paper-3">
                  <tr>
                    <th scope="col" class="px-3 py-2 text-left font-medium">模型</th>
                    <th scope="col" class="px-3 py-2 text-right font-medium">主指标（共同子集）</th>
                    <th scope="col" class="px-3 py-2 text-right font-medium">共同单元</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="item in commonSubset.metrics" :key="item.familyId" class="border-t border-line">
                    <th scope="row" class="px-3 py-2 text-left font-normal">{{ item.familyLabel }}</th>
                    <td class="num px-3 py-2 text-right">{{ format(item.loss) }}</td>
                    <td class="num px-3 py-2 text-right">{{ item.matched }}</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p class="mt-2 text-xs leading-relaxed text-ink-subtle">
              这里不排序、不给名次：共同子集换掉了一批评测单元，任何排名都不具备与全量口径相同的含义；上面的「暂不判定」与可信集合保持不变。
            </p>
          </template>

          <p v-else class="mt-3 text-xs leading-relaxed text-equiv">
            共同子集不可用：{{ commonSubset.reason }}
          </p>
        </div>
        <p v-else class="mt-2 text-xs text-ink-subtle">
          开启后才会计算；默认不生成，也不改变上面的结论。
        </p>
      </details>

      <div
        v-if="blockedNotice"
        role="status"
        class="mt-4 rounded border border-line-strong bg-paper-2 px-4 py-3 text-sm text-ink-muted"
      >
        <p class="font-medium">暂不判定：{{ statusText }}</p>
        <p class="mt-1 text-[13px] leading-relaxed">
          当前条件不满足胜负比较（覆盖、候选数量、目标方差或检验方差）。这里只给描述性结果；恢复动作是按提示补齐条件后重新运行。
        </p>
        <div class="mt-2 flex flex-wrap items-center gap-3">
          <RouterLink to="/lab/models" class="text-xs text-brand underline">回到模型页重跑</RouterLink>
          <RouterLink v-if="run.verdict.status === 'constant_target'" to="/lab/data" class="text-xs text-brand underline">
            检查目标列是否常量
          </RouterLink>
        </div>
      </div>

      <section
        aria-labelledby="verdict-headline"
        class="mt-6 rounded border border-line border-l-4 bg-paper p-6"
        :class="accentClass"
      >
        <div class="flex flex-wrap items-center gap-3">
          <span class="rounded-full border px-2.5 py-0.5 text-xs font-medium" :class="badgeClass">
            {{ run.verdict.label }}
          </span>
          <span class="num text-xs text-ink-subtle">
            α={{ run.verdict.alpha }} · δ={{ Math.round(run.verdict.delta * 100) }}% ·
            <template v-if="run.result.mode === 'regression'">
              重复间一致性 {{ Math.round(run.verdict.consistency * 100) }}%
            </template>
            <template v-else>单次滚动，无重复间一致性</template>
          </span>
        </div>
        <h2 id="verdict-headline" class="mt-3 text-[22px] leading-snug font-semibold tracking-tight text-ink sm:text-[26px]">
          {{ run.verdict.headline }}
        </h2>

        <div v-if="!run.verdict.descriptiveOnly" class="mt-4 flex flex-wrap gap-2 text-xs">
          <span class="text-ink-subtle">可信集合</span>
          <span
            v-for="id in run.verdict.credibleIds"
            :key="id"
            class="rounded border border-line px-2 py-0.5 text-ink"
          >
            {{ models.find((model) => model.familyId === id)?.familyLabel ?? id }}
          </span>
          <span v-if="run.verdict.excludedIds.length > 0" class="ml-2 text-ink-subtle">已排除</span>
          <span
            v-for="id in run.verdict.excludedIds"
            :key="id"
            class="rounded border border-line px-2 py-0.5 text-ink-subtle line-through"
          >
            {{ models.find((model) => model.familyId === id)?.familyLabel ?? id }}
          </span>
        </div>
        <p v-else class="mt-4 text-xs leading-relaxed text-ink-subtle">
          判定状态：{{ statusText }}。覆盖或检验条件不满足，这里只给描述性结果，不判胜负。
        </p>

        <ol v-if="run.verdict.nextSteps.length > 0" class="mt-5 space-y-2 border-t border-line pt-4">
          <li v-for="(step, index) in run.verdict.nextSteps" :key="index" class="flex gap-2.5 text-[13px] leading-relaxed text-ink-muted">
            <span class="num shrink-0 text-ink-subtle">{{ index + 1 }}.</span>
            <span>{{ step }}</span>
          </li>
        </ol>
      </section>

      <section class="mt-10" aria-labelledby="divergence-title">
        <div class="flex items-baseline justify-between gap-4">
          <h2 id="divergence-title" class="text-base font-semibold tracking-tight">分歧地图</h2>
          <p class="text-xs text-ink-subtle">灰带越高，说明模型在这一行越不一致</p>
        </div>
        <div class="mt-4">
          <DivergenceMap
            :samples="run.result.samplePredictions"
            :models="models.map((model) => ({ id: model.familyId, label: model.familyLabel }))"
            :feature-names="featureNames"
            :feature-rows="prepared?.x ?? []"
          />
        </div>
      </section>

      <section class="mt-10" aria-labelledby="compact-title">
        <div class="flex flex-wrap items-baseline justify-between gap-3">
          <h2 id="compact-title" class="text-base font-semibold tracking-tight">紧凑排行榜</h2>
          <p class="text-xs text-ink-subtle">点一行看解释；完整参数与逐折覆盖在下面展开</p>
        </div>
        <div class="mt-3 overflow-x-auto rounded border border-line">
          <table class="w-full min-w-[560px] border-collapse text-sm">
            <caption class="sr-only">按主指标排序的紧凑排行榜，可选择一行查看解释</caption>
            <thead class="bg-paper-3">
              <tr>
                <th scope="col" class="px-3 py-2 text-right font-medium">名次</th>
                <th scope="col" class="px-3 py-2 text-left font-medium">模型</th>
                <th scope="col" class="px-3 py-2 text-right font-medium">主指标</th>
                <th scope="col" class="px-3 py-2 text-right font-medium">与第一的差</th>
                <th scope="col" class="px-3 py-2 text-right font-medium">覆盖</th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="row in ranking"
                :key="row.familyId"
                tabindex="0"
                class="cursor-pointer border-t border-line transition-colors duration-150 hover:bg-paper-2"
                :class="row.familyId === selectedModelId ? 'bg-brand-soft' : ''"
                :aria-selected="row.familyId === selectedModelId"
                @click="selectRow(row.familyId)"
                @keydown.enter.prevent="selectRow(row.familyId)"
                @keydown.space.prevent="selectRow(row.familyId)"
              >
                <td class="num px-3 py-2 text-right">
                  {{ row.rank }}
                  <span v-if="row.tie" class="ml-1 text-[10px] text-ink-subtle">并列</span>
                </td>
                <th scope="row" class="px-3 py-2 text-left font-normal">
                  {{ row.familyLabel }}
                  <span v-if="row.familyId === bestId" class="ml-1.5 text-xs text-brand">最优</span>
                </th>
                <td class="num px-3 py-2 text-right">{{ format(row.loss) }}</td>
                <td class="num px-3 py-2 text-right">{{ row.diffText }}</td>
                <td class="num px-3 py-2 text-right">{{ row.completed }}/{{ row.planned }}</td>
              </tr>
            </tbody>
          </table>
        </div>

        <div v-if="selectedRow" class="mt-3 rounded border border-brand/40 bg-brand-soft px-4 py-3">
          <p class="text-sm font-medium text-ink">
            {{ selectedRow.familyLabel }}
            <span class="num ml-2 text-xs font-normal text-ink-subtle">
              第 {{ selectedRow.rank }} 名 · 主指标 {{ format(selectedRow.loss) }} · 参数规模
              {{ selectedModel?.params ?? '—' }}
            </span>
          </p>
          <p class="num mt-1 text-xs text-ink-subtle">
            RMSE {{ format(selectedModel?.summary.rmse) }} · MAE
            {{ format(selectedModel?.summary.mae) }} · 覆盖
            {{ selectedCoverage?.completed ?? 0 }}/{{ selectedCoverage?.planned ?? 0 }}
          </p>
          <ul class="mt-2 space-y-1.5 text-[13px] leading-relaxed text-ink-muted">
            <li v-for="note in selectedExplanation" :key="note" class="flex gap-2">
              <span aria-hidden="true">·</span>
              <span>{{ note }}</span>
            </li>
          </ul>
        </div>

        <details class="mt-3 rounded border border-line bg-paper-2 px-4 py-3">
          <summary class="cursor-pointer text-sm text-ink-muted">完整排行榜（参数、R² 与逐折覆盖）</summary>
          <div
            class="mt-3 overflow-x-auto rounded border border-line"
            tabindex="0"
            role="region"
            aria-label="模型排行榜（可横向滚动）"
          >
            <table class="w-full border-collapse text-sm">
              <caption class="sr-only">模型排行榜</caption>
              <thead class="bg-paper-3">
                <tr>
                  <th scope="col" class="px-3 py-2 text-right font-medium">名次</th>
                  <th scope="col" class="px-3 py-2 text-left font-medium">模型</th>
                  <th scope="col" class="px-3 py-2 text-left font-medium">参数（折内选择）</th>
                  <th scope="col" class="px-3 py-2 text-right font-medium">主指标</th>
                  <th scope="col" class="px-3 py-2 text-right font-medium">RMSE</th>
                  <th scope="col" class="px-3 py-2 text-right font-medium">MAE</th>
                  <th v-if="run.result.mode === 'forecast'" scope="col" class="px-3 py-2 text-right font-medium">MASE</th>
                  <th v-if="run.result.mode === 'forecast'" scope="col" class="px-3 py-2 text-right font-medium">MAPE</th>
                  <th scope="col" class="px-3 py-2 text-right font-medium">R²</th>
                  <th scope="col" class="px-3 py-2 text-right font-medium">参数规模</th>
                  <th scope="col" class="px-3 py-2 text-right font-medium">覆盖</th>
                </tr>
              </thead>
              <tbody>
                <tr
                  v-for="model in models"
                  :key="model.familyId"
                  class="border-t border-line"
                  :class="model.familyId === bestId ? 'bg-brand-soft' : ''"
                >
                  <td class="num px-3 py-2 text-right">{{ rankOf(model.familyId) ?? '—' }}</td>
                  <th scope="row" class="px-3 py-2 text-left font-normal">
                    {{ model.familyLabel }}
                    <span v-if="model.familyId === bestId" class="ml-1.5 text-xs text-brand">最优</span>
                  </th>
                  <td class="px-3 py-2 text-left text-xs text-ink-subtle">{{ model.candidateLabel }}</td>
                  <td class="num px-3 py-2 text-right">{{ format(model.loss) }}</td>
                  <td class="num px-3 py-2 text-right">{{ format(model.summary.rmse) }}</td>
                  <td class="num px-3 py-2 text-right">{{ format(model.summary.mae) }}</td>
                  <td v-if="run.result.mode === 'forecast'" class="num px-3 py-2 text-right">{{ format(model.summary.mase) }}</td>
                  <td v-if="run.result.mode === 'forecast'" class="num px-3 py-2 text-right">
                    {{ model.summary.mape === null ? '—' : `${model.summary.mape.toFixed(2)}%` }}
                  </td>
                  <td class="num px-3 py-2 text-right">{{ format(model.summary.r2) }}</td>
                  <td class="num px-3 py-2 text-right">{{ model.params }}</td>
                  <td class="num px-3 py-2 text-right">
                    {{ model.completedFolds ?? model.folds.length }}/{{ model.plannedFolds ?? model.folds.length }}
                  </td>
                </tr>
                <tr v-if="run.combination" class="border-t border-line bg-paper-2">
                  <th scope="row" class="px-3 py-2 text-right font-normal text-ink-muted">—</th>
                  <th scope="row" class="px-3 py-2 text-left font-normal text-ink-muted">
                    等权组合
                    <span class="ml-1.5 text-xs text-ink-subtle">参考行</span>
                  </th>
                  <td class="px-3 py-2 text-left text-xs text-ink-subtle">不参与判定</td>
                  <td class="num px-3 py-2 text-right">{{ format(run.combination.loss) }}</td>
                  <td class="num px-3 py-2 text-right">{{ format(run.combination.rmse) }}</td>
                  <td class="num px-3 py-2 text-right">{{ format(run.combination.mae) }}</td>
                  <td v-if="run.result.mode === 'forecast'" class="num px-3 py-2 text-right">—</td>
                  <td v-if="run.result.mode === 'forecast'" class="num px-3 py-2 text-right">—</td>
                  <td class="num px-3 py-2 text-right">—</td>
                  <td class="num px-3 py-2 text-right">—</td>
                  <td class="num px-3 py-2 text-right">—</td>
                </tr>
              </tbody>
            </table>
          </div>
        </details>
      </section>

      <section class="mt-10" aria-labelledby="steps-title">
        <div class="flex items-baseline justify-between gap-4">
          <h2 id="steps-title" class="text-base font-semibold tracking-tight">判定顺序</h2>
          <p class="text-xs text-ink-subtle">先事实，后证据强度；顺序固定，不按结论倒推</p>
        </div>
        <ol class="mt-4 space-y-3">
          <li
            v-for="step in steps"
            :key="step.stage"
            class="rounded border border-line border-l-4 bg-paper p-4"
            :class="stepToneClass[step.tone] ?? 'border-l-line-strong'"
          >
            <h3 class="text-sm font-medium">{{ step.title }}</h3>
            <p class="mt-1.5 text-[13px] leading-relaxed text-ink-muted">{{ step.detail }}</p>
          </li>
        </ol>
      </section>

      <section class="mt-10" aria-labelledby="coverage-title">
        <div class="flex items-baseline justify-between gap-4">
          <h2 id="coverage-title" class="text-base font-semibold tracking-tight">覆盖与失败折</h2>
          <p class="text-xs" :class="coverageIncomplete ? 'text-equiv' : 'text-ink-subtle'">
            计划 {{ run.verdict.plannedUnits }} 个评测单元；失败折保留占位与原因
          </p>
        </div>
        <div
          class="mt-3 overflow-x-auto rounded border border-line"
          tabindex="0"
          role="region"
          aria-label="覆盖与失败折（可横向滚动）"
        >
          <table class="w-full border-collapse text-sm">
            <caption class="sr-only">各候选的完成折、覆盖率与失败原因</caption>
            <thead class="bg-paper-3">
              <tr>
                <th scope="col" class="px-3 py-2 text-left font-medium">模型</th>
                <th scope="col" class="px-3 py-2 text-right font-medium">完成 / 计划</th>
                <th scope="col" class="px-3 py-2 text-right font-medium">失败</th>
                <th scope="col" class="px-3 py-2 text-right font-medium">覆盖率</th>
                <th scope="col" class="px-3 py-2 text-left font-medium">失败原因</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in coverageRows" :key="row.familyId" class="border-t border-line">
                <th scope="row" class="px-3 py-2 text-left font-normal">{{ row.familyLabel }}</th>
                <td class="num px-3 py-2 text-right">{{ row.completed }} / {{ row.planned }}</td>
                <td class="num px-3 py-2 text-right" :class="row.failed > 0 ? 'text-equiv' : ''">
                  {{ row.failed }}
                </td>
                <td class="num px-3 py-2 text-right">{{ row.ratioText }}</td>
                <td class="px-3 py-2 text-left text-xs text-ink-subtle">{{ row.reasonText }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section v-if="run.verdict.pairwise.length > 0" class="mt-10" aria-labelledby="pairwise-title">
        <h2 id="pairwise-title" class="scroll-mt-24 text-base font-semibold tracking-tight">两两检验</h2>
        <p class="mt-1 text-xs text-ink-subtle">
          以最优模型为基准，{{ run.result.mode === 'regression' ? 'Nadeau-Bengio 校正重采样 t 检验' : 'Diebold-Mariano 检验（Newey-West 方差）' }}，再做 Holm 校正；只对同一评测单元（同一折 / 同一目标时点）配对，配不上的单元不计入。
        </p>
        <div
          class="mt-3 overflow-x-auto rounded border border-line"
          tabindex="0"
          role="region"
          aria-label="两两检验表（可横向滚动）"
        >
          <table class="w-full border-collapse text-sm">
            <caption class="sr-only">与最优模型的配对检验</caption>
            <thead class="bg-paper-3">
              <tr>
                <th scope="col" class="px-3 py-2 text-left font-medium">对比</th>
                <th scope="col" class="px-3 py-2 text-right font-medium">差值（{{ pairwiseUnitText }}）</th>
                <th scope="col" class="px-3 py-2 text-right font-medium">配对单元</th>
                <th scope="col" class="px-3 py-2 text-right font-medium">p（原始）</th>
                <th scope="col" class="px-3 py-2 text-right font-medium">p（Holm）</th>
                <th scope="col" class="px-3 py-2 text-left font-medium">结论</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="item in run.verdict.pairwise" :key="item.familyId" class="border-t border-line">
                <th scope="row" class="px-3 py-2 text-left font-normal">
                  {{ run.verdict.bestLabel }} vs {{ item.familyLabel }}
                </th>
                <td class="num px-3 py-2 text-right">{{ format(item.meanDiff) }}</td>
                <td class="num px-3 py-2 text-right">{{ item.matched }}</td>
                <td class="num px-3 py-2 text-right">{{ formatP(item.pRaw) }}</td>
                <td class="num px-3 py-2 text-right">{{ formatP(item.pAdjusted) }}</td>
                <td class="px-3 py-2 text-left text-xs">
                  <span v-if="item.testStatus !== 'ok'" class="text-ink-subtle">{{ testStatusLabel(item) }}</span>
                  <span v-else-if="item.significant" class="text-win">{{ testStatusLabel(item) }}</span>
                  <span v-else class="text-ink-muted">{{ testStatusLabel(item) }}</span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <details
        id="reasons-title"
        class="mt-10 scroll-mt-24 rounded border border-line bg-paper-2 px-4 py-3"
        :open="diagnosticsOpen"
        @toggle="onDiagnosticsToggle"
      >
        <summary class="flex cursor-pointer flex-wrap items-center gap-x-2 gap-y-1 text-sm">
          <span class="font-medium">诊断 {{ run.reasons.length }} 条</span>
          <span v-if="highRiskCount > 0" class="font-medium text-danger">其中 {{ highRiskCount }} 条高风险</span>
          <span class="text-xs text-ink-subtle">展开看具体数字；诊断不改变上面的判定，只影响解释边界</span>
        </summary>

        <ul v-if="run.reasons.length > 0" class="mt-3 space-y-3">
          <li v-for="reason in run.reasons" :key="reason.id" class="rounded border border-line bg-paper p-4">
            <div class="flex flex-wrap items-baseline gap-2">
              <span
                class="rounded-full border px-2 py-0.5 text-[11px]"
                :class="severityClass(reason.severity)"
              >
                {{ severityLabel(reason.severity) }}
              </span>
              <span class="num rounded bg-paper-3 px-1.5 py-0.5 text-[11px] text-ink-subtle">{{ reason.id }}</span>
              <h3 class="text-sm font-medium">{{ reason.title }}</h3>
            </div>
            <p class="mt-1.5 text-[13px] leading-relaxed text-ink-muted">{{ reason.detail }}</p>
          </li>
        </ul>
        <p v-else class="mt-3 text-[13px] text-ink-muted">
          没有触发任何诊断规则。这本身不是「模型正确」的证明，只是没有发现明显的结构问题。
        </p>

        <details class="mt-4 rounded border border-line bg-paper px-4 py-3">
          <summary class="cursor-pointer text-sm text-ink-muted">查看诊断阈值（产品约定，不是统计定理）</summary>
          <dl class="mt-3 grid gap-x-6 gap-y-2 text-xs sm:grid-cols-2">
            <div class="flex justify-between gap-3">
              <dt class="text-ink-muted">R1 每个参数至少对应样本数</dt>
              <dd class="num text-ink">{{ RULES.samplesPerParam }}</dd>
            </div>
            <div class="flex justify-between gap-3">
              <dt class="text-ink-muted">R2 折间变异系数阈值</dt>
              <dd class="num text-ink">{{ RULES.foldVariation * 100 }}%</dd>
            </div>
            <div class="flex justify-between gap-3">
              <dt class="text-ink-muted">R6 共线性 VIF 阈值</dt>
              <dd class="num text-ink">{{ RULES.vif }}</dd>
            </div>
            <div class="flex justify-between gap-3">
              <dt class="text-ink-muted">R7 Cook's D 阈值</dt>
              <dd class="num text-ink">{{ RULES.cooksMultiplier }} / n</dd>
            </div>
            <div class="flex justify-between gap-3">
              <dt class="text-ink-muted">R8 时序初始窗口下限</dt>
              <dd class="num text-ink">{{ RULES.minTrainWindow }} 点</dd>
            </div>
            <div class="flex justify-between gap-3">
              <dt class="text-ink-muted">显著性水平 α / 改善门槛 δ</dt>
              <dd class="num text-ink">
                {{ run.verdict.alpha }} / {{ Math.round(run.verdict.delta * 100) }}%
              </dd>
            </div>
          </dl>
          <p class="mt-3 text-xs leading-relaxed text-ink-subtle">
            R4 异方差、R5/R9 残差自相关、R10 阶段偏差的显著性阈值固定为 0.05；R6/R7 仅在 OLS
            位于候选集时诊断。
          </p>
        </details>
      </details>

      <section class="mt-10" aria-labelledby="sensitivity-title">
        <div class="flex flex-wrap items-baseline justify-between gap-3">
          <h2 id="sensitivity-title" class="text-base font-semibold tracking-tight">假设一变，结论还成立吗</h2>
          <button
            type="button"
            class="inline-flex min-h-11 items-center rounded border border-line-strong px-4 py-2 text-sm transition-colors duration-150 hover:bg-paper-2 disabled:cursor-not-allowed disabled:opacity-40"
            :disabled="run.sensitivityStatus === 'running' || !canInfer"
            @click="runSensitivity"
          >
            {{ run.sensitivityStatus === 'running' ? '计算中…' : run.sensitivity ? '重新计算' : '运行灵敏度分析' }}
          </button>
        </div>
        <p class="mt-1 text-xs text-ink-subtle">
          简化协议（单次 5 折），只判断方向。2×2：是否剔除 |z|&gt;3 离群点 × 主指标 RMSE / MAE。
        </p>
        <p v-if="!canInfer" class="mt-2 text-xs text-equiv">
          灵敏度分析已锁定：只能基于与当前设置一致、已经完成的那次运行。先在模型页重新运行。
        </p>

        <p v-if="run.sensitivityError" role="alert" class="mt-3 text-xs text-danger">
          灵敏度计算失败：{{ run.sensitivityError }}。可以再点一次重试。
        </p>

        <div
          v-if="sensitivityShift.changed"
          role="status"
          class="mt-4 rounded border border-equiv/40 bg-equiv-soft px-4 py-3 text-sm text-equiv"
        >
          结论对假设敏感：<template v-if="sensitivityShift.labels.length > 1">
            四格分别推荐 {{ sensitivityShift.labels.join(' / ') }}
          </template><template v-else>推荐模型未变，但判定状态发生变化</template>。论文里必须写明你采用的数据清洗方式与损失定义。
        </div>

        <p v-else-if="run.sensitivity && run.sensitivity.length === 0" class="mt-4 text-[13px] text-ink-muted">
          样本量不足以完成 2×2 灵敏度（每格至少需要 12 行），本次跳过。
        </p>

        <div
          v-if="run.sensitivity && run.sensitivity.length > 0"
          class="mt-4 overflow-x-auto rounded border border-line"
          tabindex="0"
          role="region"
          aria-label="假设灵敏度表（可横向滚动）"
        >
          <table class="w-full border-collapse text-sm">
            <caption class="sr-only">假设灵敏度 2×2 网格</caption>
            <thead class="bg-paper-3">
              <tr>
                <th scope="col" class="px-3 py-2 text-left font-medium">数据清洗</th>
                <th scope="col" class="px-3 py-2 text-left font-medium">RMSE</th>
                <th scope="col" class="px-3 py-2 text-left font-medium">MAE</th>
              </tr>
            </thead>
            <tbody>
              <tr class="border-t border-line">
                <th scope="row" class="px-3 py-3 text-left font-normal">保留全部</th>
                <td class="px-3 py-3 text-left text-[13px]">
                  {{ sensitivityCells.keepRmse?.bestLabel ?? '—' }}
                  <span class="ml-1.5 text-xs text-ink-subtle">{{ stateLabel(sensitivityCells.keepRmse?.state ?? null) }}</span>
                  <span v-if="sensitivityCells.keepRmse" class="num ml-1 text-[11px] text-ink-subtle">
                    {{ format(sensitivityCells.keepRmse.loss) }}
                  </span>
                </td>
                <td class="px-3 py-3 text-left text-[13px]">
                  {{ sensitivityCells.keepMae?.bestLabel ?? '—' }}
                  <span class="ml-1.5 text-xs text-ink-subtle">{{ stateLabel(sensitivityCells.keepMae?.state ?? null) }}</span>
                  <span v-if="sensitivityCells.keepMae" class="num ml-1 text-[11px] text-ink-subtle">
                    {{ format(sensitivityCells.keepMae.loss) }}
                  </span>
                </td>
              </tr>
              <tr class="border-t border-line">
                <th scope="row" class="px-3 py-3 text-left font-normal">
                  剔除离群点
                  <span class="num ml-1 text-xs text-ink-subtle">−{{ sensitivityCells.dropRmse?.dropped ?? 0 }} 行</span>
                </th>
                <td class="px-3 py-3 text-left text-[13px]">
                  {{ sensitivityCells.dropRmse?.bestLabel ?? '—' }}
                  <span class="ml-1.5 text-xs text-ink-subtle">{{ stateLabel(sensitivityCells.dropRmse?.state ?? null) }}</span>
                  <span v-if="sensitivityCells.dropRmse" class="num ml-1 text-[11px] text-ink-subtle">
                    {{ format(sensitivityCells.dropRmse.loss) }}
                  </span>
                </td>
                <td class="px-3 py-3 text-left text-[13px]">
                  {{ sensitivityCells.dropMae?.bestLabel ?? '—' }}
                  <span class="ml-1.5 text-xs text-ink-subtle">{{ stateLabel(sensitivityCells.dropMae?.state ?? null) }}</span>
                  <span v-if="sensitivityCells.dropMae" class="num ml-1 text-[11px] text-ink-subtle">
                    {{ format(sensitivityCells.dropMae.loss) }}
                  </span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <div class="mt-10 flex flex-wrap items-center gap-4 border-t border-line pt-5">
        <RouterLink
          v-if="run.canExport"
          to="/lab/export"
          class="inline-flex min-h-11 items-center justify-center rounded bg-brand-solid px-5 py-2.5 text-sm font-medium text-white transition-colors duration-150 hover:bg-brand-solid-hover"
        >
          下一步：导出
        </RouterLink>
        <span v-else class="text-sm text-ink-subtle">
          导出已锁定：当前设置还没有完成的运行
        </span>
        <RouterLink to="/lab/models" class="text-sm text-brand hover:underline">换个候选再跑一次</RouterLink>
        <button type="button" class="text-sm text-ink-muted hover:underline" @click="openDiagnostics">
          查看诊断
        </button>
      </div>
    </template>
  </section>
</template>
