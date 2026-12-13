<script setup lang="ts">
/**
 * 第 04 章的结果表面板：结构化表 + 可复制的 LaTeX 源码 + 逐格核对区。
 *
 * 核对区读取校样台当前源码（liveSource），所以手改副本里的原值/现值/位置
 * 会立刻反映出来，而不是只给一句“复制回去自己检查”。
 */
import { computed, onBeforeUnmount, ref } from 'vue'
import ReportTable from '@/components/evidence/ReportTable.vue'
import { reportTableToLatex, type ReportTableData } from '@/components/latex/report-table'
import { diffAgainstReport, parseTableSource } from '@/components/latex/table-source'

const props = withDefaults(
  defineProps<{
    data: ReportTableData
    /** 校样台当前源码；为空时退回生成源码 */
    liveSource: string
    /** 校样台是否停在“结果表”这个预设上 */
    active?: boolean
  }>(),
  { active: true },
)

const latexSource = computed(() => reportTableToLatex(props.data))
const source = computed(() =>
  props.active && props.liveSource ? props.liveSource : latexSource.value,
)
const diff = computed(() => diffAgainstReport(source.value, props.data))

interface CheckItem {
  label: string
  ok: boolean
  detail: string
}

const checks = computed<CheckItem[]>(() => {
  const parsed = parseTableSource(source.value)
  if (!parsed) {
    return [
      {
        label: '源码可解析',
        ok: false,
        detail: '没找到闭合的 array / tabular 环境，先补全 \\begin / \\end',
      },
    ]
  }

  const headerDiffs = diff.value.items.filter(
    (item) => item.kind === 'header' || item.kind === 'count',
  )
  const cellDiffs = diff.value.items.filter(
    (item) => item.kind === 'cell' || item.kind === 'label',
  )
  const noteDiffs = diff.value.items.filter((item) => item.kind === 'note')
  const digits = [...new Set(props.data.columns.map((column) => column.decimals ?? 3))].join(' / ')

  return [
    {
      label: '环境与列数',
      ok: parsed.columns.length === props.data.columns.length + 1,
      detail: `源码 ${parsed.columns.length} 列（含${props.data.stubLabel}列）/ 结果表 ${
        props.data.columns.length
      } 个指标列`,
    },
    {
      label: '表头与单位',
      ok: headerDiffs.length === 0,
      detail:
        headerDiffs.length === 0
          ? '列名与单位逐项一致'
          : `${headerDiffs.length} 处表头与结果表不同`,
    },
    {
      label: '数值与舍入',
      ok: cellDiffs.length === 0,
      detail:
        cellDiffs.length === 0
          ? `全部按 ${digits} 位小数的同一口径对齐`
          : `${cellDiffs.length} 处数值或行名被改动`,
    },
    {
      label: '脚注',
      ok: noteDiffs.length === 0,
      detail:
        noteDiffs.length === 0
          ? `数据口径、限制与运行 ID 共 ${props.data.footnotes.length} 条都在`
          : `${noteDiffs.length} 条脚注缺失或被改写`,
    },
    {
      label: '运行 ID',
      ok: source.value.includes(props.data.runId),
      detail: props.data.runId,
    },
  ]
})

const handEdits = computed(() => diff.value.items)

const copied = ref('')
let copyTimer = 0

async function copySource(): Promise<void> {
  try {
    await navigator.clipboard.writeText(latexSource.value)
    copied.value = '已复制结果表源码，可直接贴进论文'
  } catch {
    copied.value = '复制失败，请手动选中源码'
  }
  window.clearTimeout(copyTimer)
  copyTimer = window.setTimeout(() => {
    copied.value = ''
  }, 2600)
}

onBeforeUnmount(() => window.clearTimeout(copyTimer))
</script>

<template>
  <section id="latex-result-panel" class="lep" aria-labelledby="latex-result-heading" tabindex="-1">
    <header class="lep-head">
      <div>
        <p class="lep-kicker">
          <span class="lep-kicker-rule" aria-hidden="true" />
          RESULT / 第 04 章 · 先看结果，再排表
        </p>
        <h2 id="latex-result-heading" class="lep-title">{{ data.title }}</h2>
      </div>
      <p class="lep-badge" :class="`is-${data.source}`">
        {{ data.source === 'run' ? (data.stale ? '上次运行 · 只读' : '本次运行') : '内置主实验' }}
      </p>
    </header>

    <p v-if="data.warning" class="lep-warning">{{ data.warning }}</p>

    <dl class="lep-meta">
      <div>
        <dt>运行 ID</dt>
        <dd class="num">{{ data.runId }}</dd>
      </div>
      <div v-if="data.controlRunId">
        <dt>对照 ID</dt>
        <dd class="num">{{ data.controlRunId }}</dd>
      </div>
      <div>
        <dt>版本</dt>
        <dd>{{ data.version }}</dd>
      </div>
      <div>
        <dt>口径</dt>
        <dd>{{ data.protocol }}</dd>
      </div>
    </dl>

    <ReportTable :data="data" />

    <details class="lep-source" open>
      <summary>
        <span>LaTeX 源码 · booktabs 三线表</span>
        <button type="button" class="lep-copy" @click.stop="copySource">复制源码</button>
      </summary>
      <pre class="lep-code"><code>{{ latexSource }}</code></pre>
      <p class="lep-source-note">
        这份源码使用本站校样台支持的 tabular + booktabs 子集：顶线、栏目线、底线与
        <code>\multicolumn</code> 脚注。贴回下方校样台即可得到同一张表。
      </p>
    </details>

    <div class="lep-check">
      <p class="lep-check-title">
        核对区
        <span>{{ handEdits.length === 0 ? '校样台副本与结果表逐格一致' : `校样台副本已手改 ${handEdits.length} 处` }}</span>
      </p>
      <p v-if="!active" class="lep-inactive">
        当前校样台停在练习题预设上；切回“{{ data.source === 'run' ? '本次结果表' : '内置主实验结果表' }}”即可逐格核对。
      </p>
      <ul class="lep-checks">
        <li v-for="item in checks" :key="item.label" :class="item.ok ? 'is-ok' : 'is-off'">
          <span class="lep-check-mark" aria-hidden="true">{{ item.ok ? '✓' : '!' }}</span>
          <span class="lep-check-label">{{ item.label }}</span>
          <span class="lep-check-detail">{{ item.detail }}</span>
        </li>
      </ul>

      <div v-if="handEdits.length" class="lep-edits">
        <p class="lep-edit-title">手改清单 · 原值 / 现值 / 位置</p>
        <table class="lep-edit-table">
          <thead>
            <tr>
              <th>位置</th>
              <th>原值</th>
              <th>现值</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(item, index) in handEdits" :key="`${item.position}-${index}`">
              <td>{{ item.position }}</td>
              <td class="num">{{ item.original }}</td>
              <td class="num">{{ item.current }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p v-else class="lep-edit-ok">
        想试手改，就在下方校样台里改一个数字：这里会列出改动的行、列与原值，不覆盖结果表本身。
      </p>
    </div>

    <p v-if="copied" class="sr-only" role="status" aria-live="polite">{{ copied }}</p>
    <p v-if="copied" class="lep-copied">{{ copied }}</p>
  </section>
</template>

<style scoped>
.lep {
  position: relative;
  z-index: 1;
  margin-top: 28px;
  padding: 22px clamp(16px, 2.4vw, 30px) 24px;
  border: 1px solid var(--color-line);
  border-left: 2px solid var(--color-proof);
  background: var(--color-paper);
  scroll-margin-top: calc(var(--nav-top, 69px) + var(--nav-height, 42px) + 16px);
}

.lep:focus-visible {
  outline: 2px solid var(--color-brand);
  outline-offset: 2px;
}

.lep-head {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px 18px;
}

.lep-kicker {
  display: inline-flex;
  align-items: center;
  gap: 9px;
  margin: 0;
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: var(--color-proof);
}

.lep-kicker-rule {
  width: 18px;
  height: 1px;
  background: currentColor;
}

.lep-title {
  margin: 8px 0 0;
  font-size: clamp(19px, 2vw, 24px);
  font-weight: 600;
  letter-spacing: -0.02em;
  color: var(--color-ink);
}

.lep-badge {
  margin: 0;
  padding: 3px 9px;
  border: 1px solid var(--color-line-strong);
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.08em;
  color: var(--color-ink-muted);
  white-space: nowrap;
}

.lep-badge.is-run {
  border-color: var(--color-proof);
  color: var(--color-proof);
}

.lep-warning {
  margin: 14px 0 0;
  padding: 9px 12px;
  border-left: 2px solid var(--color-equiv);
  background: var(--color-equiv-soft);
  font-size: 12.5px;
  line-height: 1.7;
  color: var(--color-ink-muted);
}

.lep-meta {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(190px, 1fr));
  gap: 8px 22px;
  margin: 16px 0 18px;
  padding: 12px 0;
  border-top: 1px solid var(--color-line);
  border-bottom: 1px solid var(--color-line);
  font-size: 11.5px;
  line-height: 1.6;
}

.lep-meta div {
  display: grid;
  gap: 2px;
}

.lep-meta dt {
  font-family: var(--font-mono);
  font-size: 9.5px;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--color-ink-subtle);
}

.lep-meta dd {
  margin: 0;
  color: var(--color-ink-muted);
  overflow-wrap: anywhere;
}

.lep-source {
  margin-top: 20px;
  border: 1px solid var(--color-line);
  background: var(--color-paper-3);
}

.lep-source summary {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 14px;
  padding: 9px 12px;
  cursor: pointer;
  font-family: var(--font-mono);
  font-size: 10.5px;
  letter-spacing: 0.08em;
  color: var(--color-ink-muted);
  list-style: none;
}

.lep-source summary::-webkit-details-marker {
  display: none;
}

.lep-source summary::before {
  content: '▸';
  margin-right: 7px;
  color: var(--color-proof);
}

.lep-source[open] summary::before {
  content: '▾';
}

.lep-copy {
  padding: 4px 11px;
  border: 1px solid var(--color-line-strong);
  border-radius: 3px;
  background: var(--color-paper);
  color: var(--color-ink-muted);
  font-size: 11px;
  cursor: pointer;
}

.lep-copy:hover {
  color: var(--color-proof);
  border-color: var(--color-proof);
}

.lep-code {
  margin: 0;
  padding: 12px 14px;
  overflow-x: auto;
  border-top: 1px solid var(--color-line);
  background: var(--color-paper);
  font-family: var(--font-mono);
  font-size: 11px;
  line-height: 1.7;
  color: var(--color-ink);
  white-space: pre;
}

.lep-source-note {
  margin: 0;
  padding: 9px 14px 11px;
  border-top: 1px dashed var(--color-line);
  font-size: 11px;
  line-height: 1.7;
  color: var(--color-ink-subtle);
}

.lep-source-note code {
  font-family: var(--font-mono);
  color: var(--color-ink-muted);
}

.lep-check {
  margin-top: 20px;
  padding-top: 16px;
  border-top: 1px solid var(--color-line);
}

.lep-check-title {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 4px 12px;
  margin: 0 0 10px;
  font-size: 13px;
  font-weight: 600;
  color: var(--color-ink);
}

.lep-check-title span {
  font-family: var(--font-mono);
  font-size: 10.5px;
  font-weight: 400;
  letter-spacing: 0.02em;
  color: var(--color-ink-subtle);
}

.lep-inactive {
  margin: 0 0 10px;
  padding: 8px 11px;
  border-left: 2px solid var(--color-equiv);
  background: var(--color-equiv-soft);
  font-size: 11.5px;
  line-height: 1.7;
  color: var(--color-ink-muted);
}

.lep-checks {
  display: grid;
  gap: 6px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.lep-checks li {
  display: grid;
  grid-template-columns: 18px minmax(88px, auto) minmax(0, 1fr);
  align-items: baseline;
  gap: 8px;
  font-size: 12px;
  line-height: 1.65;
}

.lep-check-mark {
  display: inline-flex;
  width: 16px;
  height: 16px;
  align-items: center;
  justify-content: center;
  border: 1px solid currentColor;
  border-radius: 50%;
  font-size: 10px;
  line-height: 1;
}

.lep-checks li.is-ok .lep-check-mark {
  color: var(--color-win);
}

.lep-checks li.is-off .lep-check-mark {
  color: var(--color-danger);
}

.lep-check-label {
  color: var(--color-ink);
}

.lep-check-detail {
  color: var(--color-ink-muted);
  overflow-wrap: anywhere;
}

.lep-edits {
  margin-top: 14px;
  padding: 10px 12px;
  border: 1px solid var(--color-proof);
  background: var(--color-proof-soft);
}

.lep-edit-title {
  margin: 0 0 8px;
  font-size: 12px;
  font-weight: 600;
  color: var(--color-proof);
}

.lep-edit-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 11.5px;
  line-height: 1.6;
}

.lep-edit-table th,
.lep-edit-table td {
  padding: 4px 8px;
  border-bottom: 1px solid color-mix(in srgb, var(--color-proof) 24%, transparent);
  text-align: left;
  color: var(--color-ink-muted);
}

.lep-edit-table th {
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.08em;
  color: var(--color-proof);
}

.lep-edit-table td.num {
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.lep-edit-ok {
  margin: 10px 0 0;
  font-size: 11.5px;
  line-height: 1.7;
  color: var(--color-ink-subtle);
}

.lep-copied {
  margin: 12px 0 0;
  font-family: var(--font-mono);
  font-size: 10.5px;
  color: var(--color-win);
}

@media (max-width: 720px) {
  .lep {
    padding: 16px 13px 18px;
  }

  .lep-checks li {
    grid-template-columns: 18px minmax(0, 1fr);
  }

  .lep-check-detail {
    grid-column: 2;
  }
}
</style>
