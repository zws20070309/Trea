<script setup lang="ts">
import { computed, watch } from 'vue'
import StageHeader from '@/components/layout/StageHeader.vue'
import { prepareData, protocolFor } from '@/core/prepare'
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

function onSeedChange(event: Event): void {
  const input = event.target as HTMLInputElement
  settings.setSeed(Number(input.value))
  input.value = String(settings.seed)
}
</script>

<template>
  <section>
    <StageHeader
      :step="2"
      title="目标"
      description="先说清楚你要预测还是解释、更怕大错还是常错。同一个数据集，换个损失函数，最优模型就可能换人。"
    />

    <div v-if="!data.dataset" class="mt-8 rounded border border-dashed border-line-strong bg-paper-2 px-6 py-12 text-center">
      <p class="text-sm text-ink-muted">还没有载入数据。</p>
      <RouterLink to="/lab/data" class="mt-3 inline-block text-sm text-brand hover:underline">
        先去选数据
      </RouterLink>
    </div>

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
        <legend class="text-sm font-medium">主指标：排序与判定的依据</legend>
        <div class="mt-3 grid gap-3 sm:grid-cols-2">
          <label class="flex cursor-pointer gap-3 rounded border p-4" :class="settings.mainMetric === 'rmse' ? 'border-brand' : 'border-line'">
            <input v-model="settings.mainMetric" type="radio" value="rmse" class="mt-1 h-4 w-4 accent-brand" />
            <span>
              <span class="block text-sm text-ink">RMSE</span>
              <span class="mt-1 block text-xs leading-relaxed text-ink-muted">
                更怕「偶尔错得很离谱」时用它，大误差会被平方放大。
              </span>
            </span>
          </label>
          <label class="flex cursor-pointer gap-3 rounded border p-4" :class="settings.mainMetric === 'mae' ? 'border-brand' : 'border-line'">
            <input v-model="settings.mainMetric" type="radio" value="mae" class="mt-1 h-4 w-4 accent-brand" />
            <span>
              <span class="block text-sm text-ink">MAE</span>
              <span class="mt-1 block text-xs leading-relaxed text-ink-muted">
                只关心「平均差多少」时用它，对离群点不敏感。
              </span>
            </span>
          </label>
        </div>
        <p class="mt-2 text-xs text-ink-subtle">
          换个指标，排序可能就变——这正是需要在论文里声明损失函数的原因。
        </p>
      </fieldset>

      <div class="mt-8 grid gap-6 sm:grid-cols-2">
        <div>
          <label for="delta" class="text-sm font-medium">实用等价阈值 δ</label>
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
          <p class="mt-2 text-xs leading-relaxed text-ink-subtle">
            差距小于该比例时，即使统计显著也判为「实用等价」。运行后再改，结论页会标记过期，需要重新运行。
          </p>
        </div>

        <div class="rounded border border-line bg-paper-2 p-4">
          <h2 class="text-sm font-medium">验证协议</h2>
          <p v-if="prepared && protocol" class="num mt-2 text-[13px] leading-relaxed text-ink-muted">
            {{ prepared.mode === 'forecast' ? '滚动原点 · 一步预测 · 训练占 70%' : `${protocol.repetitions} 次重复 × ${protocol.folds} 折` }}
            <br />
            样本 {{ prepared.y.length }}
            <span v-if="prepared.dropped > 0"> · 丢弃 {{ prepared.dropped }} 行缺失或无法解析</span>
            <span v-if="prepared.merged > 0"> · 合并 {{ prepared.merged }} 个重复时间点（取均值）</span>
            <span v-if="prepared.y.length > 5000"> · 已启用大样本降档</span>
          </p>
          <p v-else class="mt-2 text-[13px] text-equiv">
            当前选择不足以构成有效数据集，请回到数据页检查目标列与特征列。
          </p>
          <div class="mt-3 flex flex-wrap items-center gap-2">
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
          </div>
          <p class="mt-2 text-xs leading-relaxed text-ink-subtle">
            种子决定折划分；把它写进论文或复现包，别人才能复算。
          </p>
        </div>
      </div>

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
