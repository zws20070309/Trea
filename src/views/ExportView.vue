<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import StageHeader from '@/components/layout/StageHeader.vue'
import StageEmpty from '@/components/layout/StageEmpty.vue'
import { buildBundle, bundleToZip } from '@/core/export/bundle'
import { conclusionSentence, type Tone } from '@/core/export/markdown'
import { unitSummary } from '@/core/export/recompute'
import { useDataStore } from '@/stores/data'
import { useRunStore } from '@/stores/run'

const data = useDataStore()
const run = useRunStore()
const router = useRouter()

const tone = ref<Tone>('strict')
const downloadError = ref<string | null>(null)
const savedAt = ref<string | null>(null)

/** 与结论页、灵敏度入口共用同一判断；地址栏直达也走这里 */
const canExport = computed(() => run.canExport)
const record = computed(() => run.record)
/** 有上次运行但与当前设置不一致：只读展示，不提供下载 */
const readOnly = computed(() => run.stale && record.value !== null)

const sentence = computed(() => {
  if (!run.verdict) return ''
  return conclusionSentence(run.verdict, tone.value)
})

/** 导出包里的每个字段都只从这次运行的快照读取，不读实时数据页 */
const meta = computed(() => ({
  datasetName: record.value?.source.datasetName ?? '未命名数据',
  createdAt: record.value?.finishedAt || record.value?.startedAt || '',
  software: record.value?.config.software ?? '',
  dataSha256: record.value?.fingerprints.data ?? null,
}))

const files = computed(() => {
  if (!canExport.value || !run.result || !run.verdict || !record.value) return []
  return buildBundle(run.result, run.verdict, run.reasons, meta.value)
})

/** 侧栏版本信息：指纹待算与浏览器不支持要分开说，不能混成同一句 */
const cryptoAvailable = typeof globalThis.crypto?.subtle !== 'undefined'
const fingerprintState = computed(() => {
  const value = record.value?.fingerprints.data ?? null
  if (value) return { label: value, note: '原始数据（表头 + 清洗后行）的 SHA-256。', pending: false, unavailable: false }
  if (cryptoAvailable) {
    return {
      label: '待算',
      note: '运行完成时 SHA-256 还没算完（浏览器异步摘要）；重新运行后会带上。',
      pending: true,
      unavailable: false,
    }
  }
  return {
    label: '不可用',
    note: '当前浏览器不支持 Web Crypto，无法生成 SHA-256；导出包里的 data_sha256 为 null。',
    pending: false,
    unavailable: true,
  }
})

const coverageRows = computed(() =>
  (run.verdict?.coverage ?? []).map((item) => ({
    ...item,
    ratioText: Number.isFinite(item.ratio) ? `${Math.round(item.ratio * 100)}%` : '—',
  })),
)

const coverageComplete = computed(
  () => coverageRows.value.length > 0 && coverageRows.value.every((row) => row.ratio >= 1 && row.failed === 0),
)

/** 样张里的结果表按判定名次排，与结论页共用同一顺序 */
const sampleModels = computed(() => {
  const order = new Map((run.verdict?.ranks ?? []).map((item) => [item.familyId, item.rank]))
  return [...(run.result?.models ?? [])].sort(
    (a, b) => (order.get(a.familyId) ?? Number.MAX_SAFE_INTEGER) - (order.get(b.familyId) ?? Number.MAX_SAFE_INTEGER),
  )
})

const limits = computed(
  () => run.verdict?.steps.find((step) => step.stage === 'limits')?.detail ?? '—',
)

/** 待交付样张里的方法段：直接取这次运行生成的方法文件，不改写 */
const methodsExcerpt = computed(() => {
  const file = files.value.find((item) => item.name === 'methods.md')
  if (!file) return ''
  const text = file.content.trim()
  return text.length > 900 ? `${text.slice(0, 900)}…` : text
})

function formatTime(value: string | undefined): string {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString('zh-CN', { hour12: false })
}

function format(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—'
  return value.toFixed(4)
}

function download(name: string, content: string | Blob): void {
  try {
    const blob =
      typeof content === 'string'
        ? new Blob([content], { type: 'text/plain;charset=utf-8' })
        : content
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = name
    anchor.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
    downloadError.value = null
  } catch (cause) {
    // 下载失败只补一句说明，页面上的结论、样张与清单原样保留
    downloadError.value = cause instanceof Error ? cause.message : '下载失败，请重试。'
  }
}

function downloadZip(): void {
  // 下载处理函数再校验一次编号与有效性，防止地址栏直达或状态变化后拿到旧结果
  if (!canExport.value || files.value.length === 0) return
  download('whitebox-repro.zip', bundleToZip(files.value))
}

function checkAndSave(): void {
  downloadZip()
  if (!downloadError.value) {
    savedAt.value = new Date().toLocaleString('zh-CN', { hour12: false })
  }
}

function downloadFile(name: string): void {
  if (!canExport.value) return
  const file = files.value.find((item) => item.name === name)
  if (file) download(name, file.content)
}

function startOver(): void {
  // 换一份数据：草稿与完成记录一起清除
  data.clear()
  void router.push('/lab/data')
}
</script>

<template>
  <section class="stage-flow">
    <StageHeader
      :step="5"
      title="导出"
      description="导出的不是一张截图，而是一份能被别人独立复算的材料。左边是这一页最终交付的样子，右边是版本、覆盖与下载；整包只取同一次运行的快照。"
    />

    <template v-if="!canExport">
      <StageEmpty
        class="mt-8"
        title="当前设置尚未运行"
        hint="导出只接受与当前数据、清洗规则、模型池和参数一致且已完成的运行；旧结果不会被改名当成这一次的结论。"
        to="/lab/models"
        action="回到运行"
      />

      <section
        v-if="readOnly"
        class="mt-4 rounded border border-line bg-paper-2 p-5"
        aria-label="上次运行只读信息"
      >
        <p class="text-sm font-medium">上次运行 · 只读</p>
        <p class="mt-1 text-xs leading-relaxed text-ink-subtle">
          记录仍可查看，但不能下载；下面的清单只描述那份旧记录。
        </p>
        <dl class="mt-3 grid gap-x-6 gap-y-1.5 text-xs sm:grid-cols-2">
          <div class="flex justify-between gap-3">
            <dt class="text-ink-muted">数据</dt>
            <dd class="truncate text-ink">{{ record?.source.datasetName }}</dd>
          </div>
          <div class="flex justify-between gap-3">
            <dt class="text-ink-muted">完成时间</dt>
            <dd class="num text-ink">{{ formatTime(record?.finishedAt) }}</dd>
          </div>
          <div class="flex justify-between gap-3">
            <dt class="text-ink-muted">运行编号</dt>
            <dd class="truncate font-mono text-ink">{{ record?.runId }}</dd>
          </div>
          <div class="flex justify-between gap-3">
            <dt class="text-ink-muted">模型池</dt>
            <dd class="truncate text-ink">{{ record?.config.familyIds.join(' · ') }}</dd>
          </div>
        </dl>
        <p class="mt-3 text-xs leading-relaxed text-ink-subtle">
          这份记录仍可查看，但当前数据或参数已经变化，不能作为本次结论下载。重新运行后会生成新的运行编号与新包。
        </p>
      </section>

      <p v-if="run.notice" role="status" class="mt-4 rounded border border-equiv/40 bg-equiv-soft px-4 py-3 text-sm text-equiv">
        {{ run.notice }}
      </p>
    </template>

    <template v-else>
      <div class="mt-6 grid gap-8 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start">
        <div class="min-w-0">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <h2 class="text-base font-semibold tracking-tight">一页待交付样张</h2>
            <div class="flex flex-wrap gap-2" role="radiogroup" aria-label="结论文案语气">
              <label
                v-for="option in [
                  { value: 'strict', label: '严谨' },
                  { value: 'concise', label: '简洁' },
                  { value: 'plain', label: '口语' },
                ]"
                :key="option.value"
                class="inline-flex min-h-9 cursor-pointer items-center rounded border px-3 py-1 text-xs transition-colors duration-150"
                :class="tone === option.value ? 'border-brand bg-brand-soft text-brand' : 'border-line text-ink-muted'"
              >
                <input v-model="tone" type="radio" :value="option.value" class="sr-only" />
                {{ option.label }}
              </label>
            </div>
          </div>

          <article class="deliverable mt-3" aria-label="待交付样张">
            <header class="deliverable-head">
              <p class="deliverable-kicker num">WhiteBox · Result sheet</p>
              <h3 class="deliverable-title">{{ record?.source.datasetName }}</h3>
              <p class="num deliverable-meta">
                运行 <span class="font-mono">{{ record?.runId }}</span> · {{ formatTime(record?.finishedAt) }} ·
                {{ record?.config.software }}
              </p>
            </header>

            <section class="deliverable-block">
              <h4>结论</h4>
              <p class="deliverable-conclusion">{{ sentence }}</p>
            </section>

            <section class="deliverable-block">
              <h4>结果表</h4>
              <div class="overflow-x-auto">
                <table class="w-full border-collapse text-[12.5px]">
                  <caption class="sr-only">本次运行的结果表，含名次、主指标与覆盖</caption>
                  <thead>
                    <tr>
                      <th scope="col" class="border-b border-ink/20 py-1.5 pr-2 text-right font-medium">名次</th>
                      <th scope="col" class="border-b border-ink/20 py-1.5 pr-2 text-left font-medium">模型</th>
                      <th scope="col" class="border-b border-ink/20 py-1.5 pr-2 text-right font-medium">主指标</th>
                      <th scope="col" class="border-b border-ink/20 py-1.5 pr-2 text-right font-medium">RMSE</th>
                      <th scope="col" class="border-b border-ink/20 py-1.5 pr-2 text-right font-medium">MAE</th>
                      <th scope="col" class="border-b border-ink/20 py-1.5 text-right font-medium">覆盖</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr v-for="model in sampleModels" :key="model.familyId">
                      <td class="num border-b border-line py-1.5 pr-2 text-right">
                        {{ run.verdict?.ranks.find((item) => item.familyId === model.familyId)?.rank ?? '—' }}
                      </td>
                      <th scope="row" class="border-b border-line py-1.5 pr-2 text-left font-normal">
                        {{ model.familyLabel }}
                      </th>
                      <td class="num border-b border-line py-1.5 pr-2 text-right">{{ format(model.loss) }}</td>
                      <td class="num border-b border-line py-1.5 pr-2 text-right">{{ format(model.summary.rmse) }}</td>
                      <td class="num border-b border-line py-1.5 pr-2 text-right">{{ format(model.summary.mae) }}</td>
                      <td class="num border-b border-line py-1.5 text-right">
                        {{ model.completedFolds ?? model.folds.length }}/{{ model.plannedFolds ?? model.folds.length }}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <p class="num deliverable-note">单位：{{ run.result ? unitSummary(run.result.mode) : '—' }}</p>
            </section>

            <section class="deliverable-block">
              <h4>方法</h4>
              <pre class="deliverable-pre">{{ methodsExcerpt }}</pre>
            </section>

            <section class="deliverable-block">
              <h4>限制</h4>
              <p class="deliverable-note leading-relaxed">{{ limits }}</p>
            </section>

            <footer class="deliverable-foot num">
              本页由同一次运行生成；下载包里的表格、方法段落与这里一致。
            </footer>
          </article>
        </div>

        <aside class="min-w-0 space-y-5" aria-label="版本、覆盖与下载">
          <section class="rounded border border-line bg-paper p-4">
            <h2 class="text-sm font-medium">版本</h2>
            <dl class="mt-2.5 grid gap-x-4 gap-y-1.5 text-xs">
              <div class="flex justify-between gap-3">
                <dt class="shrink-0 text-ink-muted">运行编号</dt>
                <dd class="truncate font-mono text-ink">{{ record?.runId }}</dd>
              </div>
              <div class="flex justify-between gap-3">
                <dt class="shrink-0 text-ink-muted">完成时间</dt>
                <dd class="num text-ink">{{ formatTime(record?.finishedAt) }}</dd>
              </div>
              <div class="flex justify-between gap-3">
                <dt class="shrink-0 text-ink-muted">软件版本</dt>
                <dd class="text-ink">{{ record?.config.software }}</dd>
              </div>
              <div class="flex justify-between gap-3">
                <dt class="shrink-0 text-ink-muted">数据指纹</dt>
                <dd class="min-w-0 text-right">
                  <span
                    class="block truncate font-mono"
                    :class="fingerprintState.pending ? 'text-equiv' : fingerprintState.unavailable ? 'text-ink-subtle' : 'text-ink'"
                  >
                    {{ fingerprintState.label }}
                  </span>
                </dd>
              </div>
              <div class="flex justify-between gap-3">
                <dt class="shrink-0 text-ink-muted">清洗 / 设置指纹</dt>
                <dd class="truncate font-mono text-ink">
                  {{ record?.fingerprints.cleaning }} / {{ record?.fingerprints.settings }}
                </dd>
              </div>
            </dl>
            <p class="mt-2 text-[11px] leading-relaxed text-ink-subtle">{{ fingerprintState.note }}</p>
          </section>

          <section class="rounded border border-line bg-paper p-4">
            <div class="flex items-baseline justify-between gap-2">
              <h2 class="text-sm font-medium">覆盖</h2>
              <span class="text-[11px]" :class="coverageComplete ? 'text-win' : 'text-equiv'">
                {{ coverageComplete ? '全部完成' : '有失败单元' }}
              </span>
            </div>
            <p class="num mt-1 text-xs text-ink-subtle">
              计划 {{ run.verdict?.plannedUnits ?? 0 }} 个评测单元
            </p>
            <ul class="mt-2 space-y-1 text-xs">
              <li v-for="row in coverageRows" :key="row.familyId" class="flex justify-between gap-3">
                <span class="truncate text-ink-muted">{{ row.familyLabel }}</span>
                <span class="num shrink-0" :class="row.failed > 0 ? 'text-equiv' : 'text-ink'">
                  {{ row.completed }}/{{ row.planned }} · {{ row.ratioText }}
                </span>
              </li>
            </ul>
            <p v-if="!coverageComplete" class="mt-2 text-[11px] leading-relaxed text-equiv">
              覆盖不完整：导出包仍可核对已完成的单元，但不能把排名当成全量胜负；先回结论页看失败原因。
            </p>
          </section>

          <section class="rounded border border-line bg-paper p-4">
            <h2 class="text-sm font-medium">下载</h2>
            <button
              type="button"
              class="mt-2.5 w-full cursor-pointer rounded bg-brand-solid px-4 py-3 text-left text-sm font-medium text-white transition-colors duration-150 hover:bg-brand-solid-hover"
              @click="checkAndSave"
            >
              核对并保存
              <span class="mt-0.5 block text-[11px] font-normal opacity-80">
                先核对下面的清单，再下载复现包（zip）
              </span>
            </button>

            <ul class="mt-3 space-y-1 text-[11px] leading-relaxed text-ink-muted">
              <li>✓ 运行编号与当前设置一致</li>
              <li>{{ coverageComplete ? '✓' : '·' }} 覆盖：{{ coverageComplete ? '全部候选完成' : '有失败单元，只作描述性证据' }}</li>
              <li>{{ fingerprintState.unavailable ? '·' : fingerprintState.pending ? '·' : '✓' }} 数据指纹：{{ fingerprintState.label }}</li>
            </ul>

            <p v-if="savedAt" role="status" class="mt-2 text-[11px] text-win">
              已开始保存（{{ savedAt }}）；浏览器若拦截下载，请允许本站下载。
            </p>

            <div class="mt-3 grid gap-2 border-t border-line pt-3">
              <button
                type="button"
                class="inline-flex min-h-10 cursor-pointer items-center rounded border border-line-strong px-3 py-1.5 text-left text-xs transition-colors duration-150 hover:bg-paper-2"
                @click="downloadFile('metrics.md')"
              >
                结果表 Markdown
              </button>
              <button
                type="button"
                class="inline-flex min-h-10 cursor-pointer items-center rounded border border-line-strong px-3 py-1.5 text-left text-xs transition-colors duration-150 hover:bg-paper-2"
                @click="downloadFile('metrics.tex')"
              >
                LaTeX 表格（booktabs）
              </button>
              <button
                type="button"
                class="inline-flex min-h-10 cursor-pointer items-center rounded border border-line-strong px-3 py-1.5 text-left text-xs transition-colors duration-150 hover:bg-paper-2"
                @click="downloadFile('methods.md')"
              >
                方法段落
              </button>
            </div>

            <RouterLink
              to="/latex#tables"
              class="mt-3 inline-flex min-h-10 w-full items-center justify-center rounded border border-brand/50 px-3 text-xs text-brand transition-colors duration-150 hover:bg-brand-soft"
            >
              去第 04 章排版
            </RouterLink>

            <p v-if="downloadError" role="alert" class="mt-3 text-xs text-danger">
              下载没有开始：{{ downloadError }}。页面上的结论、样张与清单保持不变。
            </p>
          </section>

          <section class="rounded border border-line bg-paper-2 p-4">
            <h2 class="text-sm font-medium">复现边界</h2>
            <p class="mt-2 text-[11px] leading-relaxed text-ink-muted">
              复现包里的 <span class="font-mono">evaluate.py</span> 只从
              <span class="font-mono">predictions.csv</span>
              重算 RMSE / MAE / R²，并与导出的折指标比对，容差 1e-9。它不重跑模型、不依赖 numpy 或 pandas——
              证明的是「这三项指标可独立复算」，不是「模型可被 Python 复现」。导出块范围为
              <span class="font-mono">repeat=0, fold=0</span>。
            </p>
            <p class="mt-2 text-[11px] leading-relaxed text-ink-subtle">
              数据：{{ record?.source.datasetName }}（{{ record?.source.n }} 行进入计算）<br />
              文件清单：{{ files.map((file) => file.name).join(' · ') }}
            </p>
          </section>
        </aside>
      </div>

      <div class="mt-9 flex flex-wrap items-center gap-4 border-t border-line pt-5">
        <RouterLink to="/lab/verdict" class="text-sm text-brand hover:underline">回到结论</RouterLink>
        <button type="button" class="text-sm text-ink-muted hover:underline" @click="startOver">
          换一份数据
        </button>
      </div>
    </template>
  </section>
</template>

<style scoped>
.deliverable {
  border: 1px solid var(--color-line-strong);
  background: var(--color-paper);
  padding: 28px 30px 22px;
  box-shadow: 0 1px 0 var(--color-line);
}

.deliverable-head {
  padding-bottom: 14px;
  border-bottom: 1px solid var(--color-line);
}

.deliverable-kicker {
  font-family: var(--font-mono);
  font-size: 9.5px;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: var(--color-brand);
}

.deliverable-title {
  margin: 8px 0 0;
  font-family: var(--font-serif);
  font-size: 22px;
  font-weight: 600;
  line-height: 1.3;
  color: var(--color-ink);
}

.deliverable-meta {
  margin-top: 6px;
  font-size: 10.5px;
  line-height: 1.6;
  color: var(--color-ink-subtle);
  overflow-wrap: anywhere;
}

.deliverable-block {
  margin-top: 18px;
}

.deliverable-block h4 {
  margin: 0;
  font-size: 11px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--color-ink-subtle);
}

.deliverable-conclusion {
  margin-top: 7px;
  padding-left: 10px;
  border-left: 2px solid var(--color-brand);
  font-size: 13.5px;
  line-height: 1.75;
  color: var(--color-ink);
}

.deliverable-note {
  margin-top: 6px;
  font-size: 11px;
  line-height: 1.7;
  color: var(--color-ink-muted);
}

.deliverable-pre {
  margin: 7px 0 0;
  max-height: 220px;
  overflow: auto;
  padding: 10px 12px;
  border: 1px solid var(--color-line);
  background: var(--color-paper-2);
  font-family: var(--font-mono);
  font-size: 10.5px;
  line-height: 1.7;
  color: var(--color-ink-muted);
  white-space: pre-wrap;
}

.deliverable-foot {
  margin-top: 20px;
  padding-top: 10px;
  border-top: 1px solid var(--color-line);
  font-size: 10px;
  color: var(--color-ink-subtle);
}

@media (max-width: 560px) {
  .deliverable {
    padding: 20px 16px 16px;
  }

  .deliverable-title {
    font-size: 19px;
  }
}
</style>
