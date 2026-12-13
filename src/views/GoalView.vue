<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import StageHeader from '@/components/layout/StageHeader.vue'
import StageEmpty from '@/components/layout/StageEmpty.vue'
import { prepareData, protocolFor } from '@/core/prepare'
import { rollingOrigins } from '@/core/validation/rolling'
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

const protocol = computed(() => (prepared.value ? protocolFor(prepared.value.y.length) : null))

watch(
  [() => settings.mainMetric, () => settings.delta, () => settings.seed],
  () => run.invalidate(),
)

/** 第一问的答案：事前决定，还是事后复核。只影响结论措辞，不冒充统计检验。 */
type DecisionTiming = 'before' | 'after'
const timing = ref<DecisionTiming>('before')

const timingOptions = [
  {
    value: 'before' as const,
    label: '事前：结果还没出来就定协议',
    detail: '先固定主指标、门槛与验证方式，再运行。这是唯一能写进论文的事前约定。',
  },
  {
    value: 'after' as const,
    label: '事后：已经知道结果，只想复核',
    detail: '结论页仍只给探索性比较，不能把「事后挑出的赢家」当成事前证据。',
  },
]

/** 滚动原点的真实切分：60 个点 → 训练 42 / 评测 18 */
const forecastSplit = computed(() => {
  if (!prepared.value || prepared.value.mode !== 'forecast') return null
  const n = prepared.value.y.length
  if (n < 11) return null
  const splits = rollingOrigins(n)
  if (splits.length === 0) return null
  const train = splits[0]!.trainEnd
  return { n, train, test: n - train }
})

const regressionUnits = computed(() => {
  if (!prepared.value || prepared.value.mode !== 'regression' || !protocol.value) return null
  return {
    repetitions: protocol.value.repetitions,
    folds: protocol.value.folds,
    units: protocol.value.repetitions * protocol.value.folds,
  }
})

/** 协议是否被当前数据支持：不支持的协议禁用并写清原因，不让人点了才知道 */
const protocolOptions = computed(() => {
  const invalid = !prepared.value
  const invalidReason = invalid
    ? '当前选择还不足以构成有效数据集：先回到数据页确认目标列、特征列，或有效行数是否够（解释模式至少 12 行，预测模式至少 20 个时间点）。'
    : ''
  return [
    {
      id: 'kfold',
      label: '重复 K 折',
      detail: '随机切分并重复多次；适合样本之间没有先后顺序的解释模式。',
      supported: !invalid && prepared.value?.mode === 'regression',
      reason: invalid
        ? invalidReason
        : '已指定时间列：随机折会把未来行混进训练集，时序不能这样切。',
    },
    {
      id: 'rolling',
      label: '滚动原点 · 一步预测',
      detail: '扩展窗口、按时间顺序逐点向前；适合有明确先后关系的预测模式。',
      supported: !invalid && prepared.value?.mode === 'forecast',
      reason: invalid
        ? invalidReason
        : '没有时间列：无法确定先后顺序，不能做滚动预测。',
    },
  ]
})

const metricUnit = computed(() => {
  if (!prepared.value) return '目标列单位'
  if (prepared.value.mode === 'forecast') {
    return `与「${data.target ?? '目标列'}」同单位（销量/数量等单位）`
  }
  return `「${data.target ?? '目标列'}」的单位`
})

function onSeedChange(event: Event): void {
  const input = event.target as HTMLInputElement
  settings.setSeed(Number(input.value))
  input.value = String(settings.seed)
}
</script>

<template>
  <section class="stage-flow">
    <StageHeader
      :step="2"
      title="目标"
      description="先说清楚你在什么时候做决定、更怕哪一种错。同一个数据集，换个损失函数或换一种切分，最优模型就可能换人。"
    />

    <StageEmpty
      v-if="!data.dataset"
      class="mt-8"
      title="还没有载入数据"
      hint="先在数据页载入一份内置示例，或者导入自己的 CSV。"
      to="/lab/data"
      action="先去选数据"
    />

    <template v-else>
      <div class="mt-6 grid gap-4 sm:grid-cols-2">
        <div class="rounded border p-5" :class="prepared?.mode === 'forecast' ? 'border-brand bg-brand-soft' : 'border-line'">
          <h2 class="text-sm font-medium">预测模式</h2>
          <p class="mt-2 text-[13px] leading-relaxed text-ink-muted">
            指定了时间列。滚动原点、一步预测、扩展窗口；模型池为 Naive / Mean / Drift / Holt / OLS 趋势。
          </p>
        </div>
        <div class="rounded border p-5" :class="prepared?.mode === 'regression' ? 'border-brand bg-brand-soft' : 'border-line'">
          <h2 class="text-sm font-medium">解释模式</h2>
          <p class="mt-2 text-[13px] leading-relaxed text-ink-muted">
            没有时间列。重复 K 折交叉验证；模型池为 OLS / Ridge / kNN / 回归树。
          </p>
        </div>
      </div>

      <fieldset class="mt-8">
        <legend class="text-sm font-medium">
          第一问 · 你在什么时候做决定？
          <span class="ml-1 text-xs font-normal text-ink-subtle">运行前还是运行后</span>
        </legend>
        <div class="mt-3 grid gap-3 sm:grid-cols-2">
          <label
            v-for="option in timingOptions"
            :key="option.value"
            class="flex cursor-pointer gap-3 rounded border p-4"
            :class="timing === option.value ? 'border-brand bg-brand-soft' : 'border-line'"
          >
            <input v-model="timing" type="radio" :value="option.value" class="mt-1 h-4 w-4 accent-brand" />
            <span>
              <span class="block text-sm text-ink">{{ option.label }}</span>
              <span class="mt-1 block text-xs leading-relaxed text-ink-muted">{{ option.detail }}</span>
            </span>
          </label>
        </div>
        <p
          v-if="timing === 'after'"
          role="status"
          class="mt-2 rounded border border-equiv/40 bg-equiv-soft px-3 py-2 text-xs leading-relaxed text-equiv"
        >
          事后复核不是事前证据：结论页会写「与参照的探索性比较」，不会把事后挑出的第一名当成事前假设检验。
        </p>
      </fieldset>

      <fieldset class="mt-8">
        <legend class="text-sm font-medium">第二问 · 更怕偶尔大错，还是更怕通常偏差？</legend>
        <div class="mt-3 grid gap-3 sm:grid-cols-2">
          <label class="flex cursor-pointer gap-3 rounded border p-4" :class="settings.mainMetric === 'rmse' ? 'border-brand' : 'border-line'">
            <input v-model="settings.mainMetric" type="radio" value="rmse" class="mt-1 h-4 w-4 accent-brand" />
            <span>
              <span class="block text-sm text-ink">RMSE · 更怕偶尔大错</span>
              <span class="mt-1 block text-xs leading-relaxed text-ink-muted">
                大误差会被平方放大；单位与目标列相同。
              </span>
            </span>
          </label>
          <label class="flex cursor-pointer gap-3 rounded border p-4" :class="settings.mainMetric === 'mae' ? 'border-brand' : 'border-line'">
            <input v-model="settings.mainMetric" type="radio" value="mae" class="mt-1 h-4 w-4 accent-brand" />
            <span>
              <span class="block text-sm text-ink">MAE · 更怕通常偏差</span>
              <span class="mt-1 block text-xs leading-relaxed text-ink-muted">
                只关心平均差多少，对个别离群点不敏感。
              </span>
            </span>
          </label>
        </div>
        <p class="mt-2 text-xs text-ink-subtle">
          换个指标，排序可能就变——这正是需要在论文里声明损失函数的原因。
        </p>
      </fieldset>

      <section class="mt-8 rounded border border-line bg-paper-2 p-5" aria-labelledby="protocol-title">
        <h2 id="protocol-title" class="text-sm font-medium">验证协议与时间轴</h2>

        <div v-if="prepared && forecastSplit" class="mt-3">
          <p class="num text-sm text-ink">
            训练 {{ forecastSplit.train }} 期 / 评测 {{ forecastSplit.test }} 期
            <span class="text-xs font-normal text-ink-subtle">（共 {{ forecastSplit.n }} 个时间点，70% 起点）</span>
          </p>
          <div
            class="mt-2 flex h-2.5 w-full overflow-hidden rounded-full border border-line"
            role="img"
            :aria-label="`训练 ${forecastSplit.train} 期，评测 ${forecastSplit.test} 期`"
          >
            <span class="h-full bg-brand" :style="{ flexGrow: forecastSplit.train }" />
            <span class="h-full bg-line-strong" :style="{ flexGrow: Math.max(forecastSplit.test, 1) }" />
          </div>
          <p class="mt-2 text-xs leading-relaxed text-ink-subtle">
            第一个预测原点用前 {{ forecastSplit.train }} 期训练；之后每向前一步扩展一次窗口，共 {{ forecastSplit.test }} 个评测单元。失败的原点也占位。
          </p>
        </div>

        <div v-else-if="prepared && regressionUnits" class="mt-3">
          <p class="num text-sm text-ink">
            {{ regressionUnits.repetitions }} 次重复 × {{ regressionUnits.folds }} 折 = {{ regressionUnits.units }} 个评测单元
          </p>
          <div
            class="mt-2 grid h-2.5 w-full gap-px overflow-hidden rounded-full border border-line"
            :style="{ gridTemplateColumns: `repeat(${regressionUnits.units}, minmax(0, 1fr))` }"
            role="img"
            :aria-label="`${regressionUnits.repetitions} 次重复、每次 ${regressionUnits.folds} 折`"
          >
            <span v-for="n in regressionUnits.units" :key="n" class="h-full bg-brand/70" />
          </div>
          <p class="mt-2 text-xs leading-relaxed text-ink-subtle">
            评测计划共 {{ regressionUnits.units }} 个单元（重复号 × 折号），失败也占位；内层调参划分由种子、重复号与外折号派生，换候选不会改变已有模型的逐折分数。
          </p>
        </div>

        <p v-else class="mt-3 text-[13px] text-equiv">
          当前选择不足以构成有效数据集，请回到数据页检查目标列与特征列；协议先禁用，避免跑出无法比较的结果。
        </p>

        <ul class="mt-4 grid gap-2 sm:grid-cols-2">
          <li
            v-for="option in protocolOptions"
            :key="option.id"
            class="rounded border bg-paper px-4 py-3"
            :class="option.supported ? 'border-brand' : 'border-line opacity-80'"
            :aria-disabled="!option.supported"
          >
            <div class="flex items-center justify-between gap-2">
              <p class="text-sm font-medium" :class="option.supported ? 'text-ink' : 'text-ink-muted'">
                {{ option.label }}
              </p>
              <span
                class="rounded-full border px-2 py-0.5 text-[10px]"
                :class="option.supported ? 'border-brand text-brand' : 'border-line-strong text-ink-subtle'"
              >
                {{ option.supported ? '本次使用' : '不适用' }}
              </span>
            </div>
            <p class="mt-1 text-xs leading-relaxed text-ink-muted">{{ option.detail }}</p>
            <p v-if="!option.supported" class="mt-1.5 text-xs leading-relaxed text-equiv">
              已禁用：{{ option.reason }}
            </p>
          </li>
        </ul>

        <p v-if="prepared" class="num mt-3 text-xs text-ink-subtle">
          样本 {{ prepared.y.length }}
          <span v-if="prepared.dropped > 0"> · 丢弃 {{ prepared.dropped }} 行缺失或无法解析</span>
          <span v-if="prepared.merged > 0"> · 合并 {{ prepared.merged }} 个重复时间点（{{ data.merge === 'sum' ? '求和' : '取均值' }}）</span>
          <span v-if="prepared.y.length > 5000"> · 已启用大样本降档</span>
        </p>

        <div class="mt-4 flex flex-wrap items-center gap-2 border-t border-line pt-3">
          <label for="seed" class="text-xs text-ink-subtle">随机种子</label>
          <input
            id="seed"
            :value="settings.seed"
            type="number"
            min="0"
            max="2147483647"
            step="1"
            class="num min-h-11 w-36 rounded border border-line-strong bg-paper px-2 py-1 text-xs"
            @change="onSeedChange"
          />
          <button
            type="button"
            class="inline-flex min-h-11 items-center px-2 text-xs text-brand hover:underline"
            @click="settings.resetSeed()"
          >
            换一个
          </button>
          <p class="text-xs leading-relaxed text-ink-subtle">种子决定折划分；把它写进论文或复现包，别人才能复算。</p>
        </div>
      </section>

      <section class="mt-8" aria-labelledby="delta-title">
        <div class="flex flex-wrap items-baseline justify-between gap-3">
          <h2 id="delta-title" class="text-sm font-medium">改善门槛 δ · 事前约定</h2>
          <p class="text-xs text-ink-subtle">运行前固定；运行后再改，结论页会标记过期</p>
        </div>
        <div class="mt-2 flex items-center gap-3">
          <input
            id="delta"
            v-model.number="settings.deltaPercent"
            type="range"
            min="1"
            max="20"
            step="1"
            class="w-full accent-brand"
          />
          <span class="num w-12 text-right text-sm">{{ settings.deltaPercent }}%</span>
        </div>
        <dl class="mt-3 grid gap-x-6 gap-y-1.5 rounded border border-line bg-paper px-4 py-3 text-xs sm:grid-cols-2">
          <div class="flex justify-between gap-3">
            <dt class="text-ink-muted">事前约定</dt>
            <dd class="text-ink">δ = {{ settings.deltaPercent }}%，在运行前确定</dd>
          </div>
          <div class="flex justify-between gap-3">
            <dt class="text-ink-muted">门槛单位</dt>
            <dd class="text-ink">无量纲（相对改善百分比，分母是次优模型的主指标）</dd>
          </div>
          <div class="flex justify-between gap-3">
            <dt class="text-ink-muted">主指标单位</dt>
            <dd class="text-ink">{{ metricUnit }}</dd>
          </div>
          <div class="flex justify-between gap-3">
            <dt class="text-ink-muted">写进结论的口径</dt>
            <dd class="text-ink">低于门槛只写「观察改善未达门槛」，不写「两者等价」</dd>
          </div>
        </dl>
      </section>

      <div class="mt-9 border-t border-line pt-5">
        <RouterLink
          v-if="prepared"
          to="/lab/models"
          class="inline-flex min-h-11 items-center justify-center rounded bg-brand-solid px-5 py-2.5 text-sm font-medium text-white transition-colors duration-150 hover:bg-brand-solid-hover"
        >
          下一步：选模型
        </RouterLink>
        <p v-else class="text-xs text-ink-subtle">请先补齐数据选择。</p>
      </div>
    </template>
  </section>
</template>
