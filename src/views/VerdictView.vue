<script setup lang="ts">
import { computed } from 'vue'
import StageHeader from '@/components/layout/StageHeader.vue'
import DivergenceMap from '@/components/charts/DivergenceMap.vue'
import { prepareData } from '@/core/prepare'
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

const models = computed(() =>
  [...(run.result?.models ?? [])].filter((model) => Number.isFinite(model.loss)),
)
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

const paramsStale = computed(() => {
  const snapshot = run.snapshot
  if (!snapshot) return false
  return (
    snapshot.mainMetric !== settings.mainMetric ||
    Math.abs(snapshot.delta - settings.delta) > 1e-9 ||
    snapshot.seed !== settings.seed
  )
})

const isStale = computed(() => run.stale || paramsStale.value)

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

function scrollToReasons(): void {
  document.getElementById('reasons-title')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

function format(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—'
  return value.toFixed(4)
}

function stateLabel(state: string | null): string {
  if (state === 'win') return '明确胜出'
  if (state === 'equivalent') return '实用等价'
  if (state === 'unclear') return '无法区分'
  return '—'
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
  if (!prepared.value || !run.result) return
  await run.analyseSensitivity(
    {
      mode: run.result.mode,
      x: prepared.value.x,
      y: prepared.value.y,
      familyIds: run.result.models.map((model) => model.familyId),
      repetitions: 1,
      folds: 5,
      innerFolds: 3,
      seed: run.result.seed,
      mainMetric: run.result.mainMetric,
    },
    run.snapshot?.delta ?? settings.delta,
    run.snapshot?.alpha ?? 0.05,
  )
}
</script>

<template>
  <section>
    <StageHeader
      :step="4"
      title="结论"
      description="这是唯一允许下判断的一页。结论只有三种，且必须附上证据：检验名、校正方式、效应大小。"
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

    <div v-else-if="!run.result || !run.verdict" class="mt-8 rounded border border-dashed border-line-strong bg-paper-2 px-6 py-12 text-center">
      <p class="text-sm text-ink-muted">还没有运行结果。</p>
      <RouterLink to="/lab/models" class="mt-3 inline-block text-sm text-brand hover:underline">
        去选模型并运行
      </RouterLink>
    </div>

    <template v-else>
      <div
        v-if="isStale"
        role="status"
        class="mt-5 rounded border border-equiv/40 bg-equiv-soft px-4 py-3 text-sm text-equiv"
      >
        数据或参数已经改变，下面的结论来自上一次运行。请回到模型页重新运行。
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

        <div class="mt-4 flex flex-wrap gap-2 text-xs">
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

        <ol v-if="run.verdict.nextSteps.length > 0" class="mt-5 space-y-2 border-t border-line pt-4">
          <li v-for="(step, index) in run.verdict.nextSteps" :key="index" class="flex gap-2.5 text-[13px] leading-relaxed text-ink-muted">
            <span class="num shrink-0 text-ink-subtle">{{ index + 1 }}.</span>
            <span>{{ step }}</span>
          </li>
        </ol>
      </section>

      <section
        v-if="run.reasons.length > 0"
        class="mt-4 rounded border border-line bg-paper-2 px-4 py-3"
        aria-live="polite"
      >
        <div class="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
          <span>
            本次分析触发 <span class="num font-medium">{{ run.reasons.length }}</span> 条诊断
          </span>
          <span v-if="highRiskCount > 0" class="font-medium text-danger">
            其中 <span class="num">{{ highRiskCount }}</span> 条高风险
          </span>
          <button
            type="button"
            class="ml-auto inline-flex min-h-11 items-center px-2 text-xs text-brand hover:underline"
            @click="scrollToReasons"
          >
            查看为什么
          </button>
        </div>
        <p class="mt-1 text-xs text-ink-subtle">
          诊断不改变上面的三态判定，但会影响你能怎样解释结论。
        </p>
        <div class="mt-2 flex flex-wrap gap-1.5">
          <span
            v-for="reason in run.reasons"
            :key="reason.id"
            class="rounded-full border px-2 py-0.5 text-[11px]"
            :class="severityClass(reason.severity)"
          >
            {{ severityLabel(reason.severity) }} · {{ reason.id }} {{ reason.title }}
          </span>
        </div>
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

      <section class="mt-10" aria-labelledby="rank-title">
        <h2 id="rank-title" class="text-base font-semibold tracking-tight">排行榜</h2>
        <p class="mt-1 text-xs text-ink-subtle">
          按主指标 {{ run.result.mainMetric.toUpperCase() }} 的折均值排序；聚合口径为「先算每折，再对折取均值」。
        </p>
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
                <th scope="col" class="px-3 py-2 text-left font-medium">模型</th>
                <th scope="col" class="px-3 py-2 text-left font-medium">参数（折内选择）</th>
                <th scope="col" class="px-3 py-2 text-right font-medium">主指标</th>
                <th scope="col" class="px-3 py-2 text-right font-medium">RMSE</th>
                <th scope="col" class="px-3 py-2 text-right font-medium">MAE</th>
                <th v-if="run.result.mode === 'forecast'" scope="col" class="px-3 py-2 text-right font-medium">MASE</th>
                <th v-if="run.result.mode === 'forecast'" scope="col" class="px-3 py-2 text-right font-medium">MAPE</th>
                <th scope="col" class="px-3 py-2 text-right font-medium">R²</th>
                <th scope="col" class="px-3 py-2 text-right font-medium">参数规模</th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="model in models"
                :key="model.familyId"
                class="border-t border-line"
                :class="model.familyId === bestId ? 'bg-brand-soft' : ''"
              >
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
              </tr>
              <tr v-if="run.combination" class="border-t border-line bg-paper-2">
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
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section v-if="run.verdict.pairwise.length > 0" class="mt-10" aria-labelledby="pairwise-title">
        <h2 id="pairwise-title" class="text-base font-semibold tracking-tight">两两检验</h2>
        <p class="mt-1 text-xs text-ink-subtle">
          以最优模型为基准，{{ run.result.mode === 'regression' ? 'Nadeau-Bengio 校正重采样 t 检验' : 'Diebold-Mariano 检验（Newey-West 方差）' }}，再做 Holm 校正。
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
                <th scope="col" class="px-3 py-2 text-right font-medium">差值</th>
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
                <td class="num px-3 py-2 text-right">{{ format(item.pRaw) }}</td>
                <td class="num px-3 py-2 text-right">{{ format(item.pAdjusted) }}</td>
                <td class="px-3 py-2 text-left text-xs">
                  <span v-if="item.degenerate" class="text-ink-subtle">退化，不可检验</span>
                  <span v-else-if="item.significant" class="text-win">显著</span>
                  <span v-else class="text-ink-muted">不显著</span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section class="mt-10 scroll-mt-24" aria-labelledby="reasons-title">
        <h2 id="reasons-title" class="text-base font-semibold tracking-tight">为什么</h2>
        <p class="mt-1 text-xs text-ink-subtle">规则化诊断，每条都带具体数字；诊断阈值可展开查看。</p>
        <ul v-if="run.reasons.length > 0" class="mt-3 space-y-3">
          <li v-for="reason in run.reasons" :key="reason.id" class="rounded border border-line p-4">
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

        <details class="mt-4 rounded border border-line bg-paper-2 px-4 py-3">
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
              <dt class="text-ink-muted">显著性水平 α / 实用等价 δ</dt>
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
      </section>

      <section class="mt-10" aria-labelledby="sensitivity-title">
        <div class="flex flex-wrap items-baseline justify-between gap-3">
          <h2 id="sensitivity-title" class="text-base font-semibold tracking-tight">假设一变，结论还成立吗</h2>
          <button
            type="button"
            class="inline-flex min-h-11 items-center rounded border border-line-strong px-4 py-2 text-sm transition-colors duration-150 hover:bg-paper-2 disabled:cursor-not-allowed disabled:opacity-40"
            :disabled="run.sensitivityStatus === 'running'"
            @click="runSensitivity"
          >
            {{ run.sensitivityStatus === 'running' ? '计算中…' : run.sensitivity ? '重新计算' : '运行灵敏度分析' }}
          </button>
        </div>
        <p class="mt-1 text-xs text-ink-subtle">
          简化协议（单次 5 折），只判断方向。2×2：是否剔除 |z|&gt;3 离群点 × 主指标 RMSE / MAE。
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
        <RouterLink to="/lab/export" class="inline-flex min-h-11 items-center justify-center rounded bg-brand-solid px-5 py-2.5 text-sm font-medium text-white transition-colors duration-150 hover:bg-brand-solid-hover">
          下一步：导出
        </RouterLink>
        <RouterLink to="/lab/models" class="text-sm text-brand hover:underline">换个候选再跑一次</RouterLink>
      </div>
    </template>
  </section>
</template>
