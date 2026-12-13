<script setup lang="ts">
/**
 * EvidenceSheet — 一页可打印的实验记录。
 *
 * A4 纵向、白底墨字；对照图用灰阶实线/虚线区分，深浅主题下都按纸张处理；
 * 关键数值最多四行，留三行给学生写“原先判断 / 改变依据 / 仍待确认”。
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import type { EvidenceSheetData } from '@/components/latex/experiment-report'

const props = defineProps<{ data: EvidenceSheetData }>()
const emit = defineEmits<{ close: [] }>()

const closeRef = ref<HTMLButtonElement | null>(null)

interface ChartSeries {
  name: string
  path: string
  dash: string
  opacity: number
}

interface ChartTick {
  x: number
  y: number
  label: string
}

const DASHES = ['6 4', '2 4', '10 4 2 4', '4 3']

const chart = computed(() => {
  const figure = props.data.figure
  const width = 640
  const height = 220
  const pad = { left: 46, right: 14, top: 12, bottom: 30 }
  const finite = [...figure.actual, ...figure.series.flatMap((item) => item.points)]
    .filter((value): value is number => value !== null && Number.isFinite(value))
  const min = finite.length > 0 ? Math.min(...finite) : 0
  const max = finite.length > 0 ? Math.max(...finite) : 1
  const span = max - min || 1
  const count = Math.max(figure.actual.length, ...figure.series.map((item) => item.points.length), 2)
  const x = (index: number): number =>
    pad.left + (index / (count - 1)) * (width - pad.left - pad.right)
  const y = (value: number): number =>
    pad.top + (1 - (value - min) / span) * (height - pad.top - pad.bottom)

  const pathOf = (points: (number | null)[]): string => {
    const parts: string[] = []
    let drawing = false
    points.forEach((value, index) => {
      if (value === null || !Number.isFinite(value)) {
        drawing = false
        return
      }
      parts.push(`${drawing ? 'L' : 'M'}${x(index).toFixed(1)} ${y(value).toFixed(1)}`)
      drawing = true
    })
    return parts.join(' ')
  }

  const series: ChartSeries[] = figure.series.map((item, index) => ({
    name: item.name,
    path: pathOf(item.points),
    dash: DASHES[index % DASHES.length] ?? '4 3',
    opacity: Math.max(0.24, 0.66 - index * 0.14),
  }))

  const labelIndexes = [...new Set([0, Math.floor((count - 1) / 2), count - 1])]
  const xTicks: ChartTick[] = labelIndexes.map((index) => ({
    x: x(index),
    y: height - 10,
    label: String(figure.labels[index] ?? index + 1),
  }))
  const yTicks: ChartTick[] = [max, (max + min) / 2, min].map((value) => ({
    x: pad.left - 8,
    y: y(value) + 3,
    label: Math.abs(value) >= 100 ? value.toFixed(0) : value.toFixed(1),
  }))

  return {
    width,
    height,
    pad,
    actualPath: pathOf(figure.actual),
    series,
    xTicks,
    yTicks,
    baseline: height - pad.bottom,
    left: pad.left,
  }
})

const fillRows = computed(() => [
  {
    label: '原先判断',
    hint: '揭晓前，我认为哪条线更接近实际',
    text: props.data.notes.priorJudgment,
  },
  {
    label: '改变依据',
    hint: '哪个数值或图形让我改了判断',
    text: props.data.notes.changeBasis,
  },
  {
    label: '仍待确认',
    hint: '换什么数据或条件，需要重测',
    text: props.data.notes.openQuestions,
  },
])

const monthRows = computed(() =>
  props.data.monthChecks.flatMap((check) =>
    check.rows.slice(0, 3).map((row, index, rows) => ({
      key: `${check.month}-${row.name}`,
      month: check.month,
      actual: check.actual,
      span: rows.length,
      first: index === 0,
      name: row.name,
      predicted: row.predicted,
      signedError: row.signedError,
    })),
  ),
)

function close(): void {
  emit('close')
}

function onKeydown(event: KeyboardEvent): void {
  if (event.key === 'Escape') close()
}

function printSheet(): void {
  window.print()
}

onMounted(() => {
  document.addEventListener('keydown', onKeydown)
  document.body.classList.add('is-evidence-sheet-open')
  void nextTick(() => closeRef.value?.focus())
})

onBeforeUnmount(() => {
  document.removeEventListener('keydown', onKeydown)
  document.body.classList.remove('is-evidence-sheet-open')
})
</script>

<template>
  <Teleport to="body">
    <div class="ev" role="dialog" aria-modal="true" aria-labelledby="evidence-sheet-title">
      <div class="ev-bar">
        <p class="ev-bar-title">
          实验记录页 · A4 纵向
          <span>可在浏览器打印对话框里存为 PDF</span>
        </p>
        <div class="ev-bar-actions">
          <button ref="closeRef" type="button" class="ev-btn" @click="close">关闭</button>
          <button type="button" class="ev-btn is-primary" @click="printSheet">
            打印 / 存为 PDF
          </button>
        </div>
      </div>

      <article class="evidence-sheet">
        <header class="es-head">
          <div class="es-head-top">
            <p class="es-kicker">EVIDENCE SHEET / 实验记录</p>
            <p class="es-date num">{{ data.date }}</p>
          </div>
          <h2 id="evidence-sheet-title" class="es-question">{{ data.question }}</h2>
          <dl class="es-meta">
            <div>
              <dt>版本</dt>
              <dd>{{ data.version }}</dd>
            </div>
            <div>
              <dt>运行 ID</dt>
              <dd class="num">{{ data.runId }}</dd>
            </div>
            <div v-if="data.controlRunId">
              <dt>对照 ID</dt>
              <dd class="num">{{ data.controlRunId }}</dd>
            </div>
            <div>
              <dt>口径</dt>
              <dd>{{ data.protocol }}</dd>
            </div>
          </dl>
        </header>

        <p v-if="data.warning" class="es-warning">{{ data.warning }}</p>

        <section class="es-section">
          <h3>
            对照图数据
            <span>{{ data.figure.xLabel }} · {{ data.figure.yLabel }}（{{ data.figure.unit }}）</span>
          </h3>
          <svg
            class="es-chart"
            :viewBox="`0 0 ${chart.width} ${chart.height}`"
            role="img"
            :aria-label="`实际值与 ${chart.series.length} 条方法预测的对照折线图`"
          >
            <line
              :x1="chart.left"
              :y1="chart.baseline"
              :x2="chart.width - chart.pad.right"
              :y2="chart.baseline"
              class="es-axis"
            />
            <line
              :x1="chart.left"
              :y1="chart.pad.top"
              :x2="chart.left"
              :y2="chart.baseline"
              class="es-axis"
            />
            <g v-for="tick in chart.yTicks" :key="`y-${tick.label}`">
              <line
                :x1="chart.left"
                :y1="tick.y - 3"
                :x2="chart.width - chart.pad.right"
                :y2="tick.y - 3"
                class="es-grid"
              />
              <text :x="tick.x" :y="tick.y" class="es-tick" text-anchor="end">{{ tick.label }}</text>
            </g>
            <text
              v-for="tick in chart.xTicks"
              :key="`x-${tick.label}`"
              :x="tick.x"
              :y="tick.y"
              class="es-tick"
              text-anchor="middle"
            >{{ tick.label }}</text>
            <path
              v-for="item in chart.series"
              :key="item.name"
              :d="item.path"
              class="es-line"
              :stroke-dasharray="item.dash"
              :opacity="item.opacity"
            />
            <path :d="chart.actualPath" class="es-line is-actual" />
          </svg>
          <ul class="es-legend">
            <li class="is-actual"><span />实际值（实线）</li>
            <li v-for="item in chart.series" :key="`legend-${item.name}`">
              <span :style="{ borderTopStyle: 'dashed', opacity: item.opacity }" />
              {{ item.name }}
            </li>
          </ul>
          <p class="es-figure-note">
            实际值用实线；各方法为灰阶虚线，线型与深浅只用于区分，不表示好坏。图上的点都能回到训练段手算复核。
          </p>
        </section>

        <section class="es-section">
          <h3>关键数值 <span>最多四行，其余写进论文正文</span></h3>
          <table class="es-keys">
            <tbody>
              <tr v-for="item in data.keyNumbers.slice(0, 4)" :key="item.label">
                <th>{{ item.label }}</th>
                <td class="num">{{ item.value }}</td>
                <td>{{ item.note ?? '' }}</td>
              </tr>
            </tbody>
          </table>
        </section>

        <section v-if="data.monthChecks.length" class="es-section">
          <h3>单月核对 <span>单位：{{ data.unit }}</span></h3>
          <table class="es-months">
            <thead>
              <tr>
                <th>月份</th>
                <th>实际</th>
                <th>方法</th>
                <th>预测</th>
                <th>带符号误差</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in monthRows" :key="row.key">
                <td v-if="row.first" :rowspan="row.span" class="num">{{ row.month }}</td>
                <td v-if="row.first" :rowspan="row.span" class="num">
                  {{ row.actual.toFixed(1) }}
                </td>
                <td>{{ row.name }}</td>
                <td class="num">{{ row.predicted.toFixed(1) }}</td>
                <td class="num">
                  {{ row.signedError > 0 ? '+' : '' }}{{ row.signedError.toFixed(1) }}
                </td>
              </tr>
            </tbody>
          </table>
          <p class="es-figure-note">每期只列误差最小的三个方法；完整逐月对照在结果表脚注与实验室的单月核对里。</p>
        </section>

        <section class="es-section es-fill">
          <h3>我的记录 <span>先写判断，再写是什么改变了你</span></h3>
          <div v-for="row in fillRows" :key="row.label" class="es-fill-row">
            <p class="es-fill-label">
              <b>{{ row.label }}</b>
              <span>{{ row.hint }}</span>
            </p>
            <p v-if="row.text" class="es-fill-text">{{ row.text }}</p>
            <template v-else>
              <span class="es-rule" aria-hidden="true" />
              <span class="es-rule" aria-hidden="true" />
            </template>
          </div>
        </section>

        <footer class="es-foot">
          <div class="es-foot-limits">
            <p class="es-foot-kicker">限制</p>
            <ul>
              <li v-for="(item, index) in data.limitations" :key="index">{{ item }}</li>
            </ul>
          </div>
          <p class="es-foot-source">
            {{ data.sourceLabel }} · 白箱 · 只陈述本次算出的数值，不做显著性推断。
          </p>
        </footer>
      </article>
    </div>
  </Teleport>
</template>

<style scoped>
.ev {
  position: fixed;
  inset: 0;
  z-index: 90;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 14px;
  padding: 18px;
  overflow: auto;
  background: color-mix(in srgb, var(--color-ink) 58%, transparent);
}

.ev-bar {
  position: sticky;
  top: 0;
  z-index: 2;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px 20px;
  width: min(210mm, 100%);
  padding: 10px 14px;
  border: 1px solid var(--color-line);
  background: var(--color-paper);
}

.ev-bar-title {
  margin: 0;
  font-family: var(--font-mono);
  font-size: 11px;
  letter-spacing: 0.08em;
  color: var(--color-ink);
}

.ev-bar-title span {
  margin-left: 10px;
  color: var(--color-ink-subtle);
  letter-spacing: 0.02em;
}

.ev-bar-actions {
  display: flex;
  gap: 8px;
}

.ev-btn {
  min-height: 36px;
  padding: 0 14px;
  border: 1px solid var(--color-line-strong);
  border-radius: 3px;
  background: var(--color-paper);
  color: var(--color-ink-muted);
  font-size: 12px;
  transition:
    color 150ms ease,
    border-color 150ms ease,
    background-color 150ms ease;
}

.ev-btn:hover {
  color: var(--color-proof);
  border-color: var(--color-proof);
}

.ev-btn.is-primary {
  background: var(--color-brand-solid);
  border-color: var(--color-brand-solid);
  color: var(--color-paper);
}

.ev-btn.is-primary:hover {
  background: var(--color-brand-solid-hover);
  border-color: var(--color-brand-solid-hover);
  color: var(--color-paper);
}

/* A4 纵向：屏幕上也按纸的比例预览；内容多于一面时允许继续向下排 */
.evidence-sheet {
  width: min(210mm, 100%);
  min-height: min(297mm, calc((100vw - 40px) * 297 / 210));
  padding: 13mm 13mm 11mm;
  background: white;
  color: black;
  font-family: var(--font-serif);
  line-height: 1.6;
  box-shadow: 0 24px 60px -30px color-mix(in srgb, black 60%, transparent);
  print-color-adjust: exact;
  -webkit-print-color-adjust: exact;
}

.es-head-top {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
  padding-bottom: 4mm;
  border-bottom: 0.6mm solid black;
}

.es-kicker,
.es-date {
  margin: 0;
  font-family: var(--font-mono);
  font-size: 8.5pt;
  letter-spacing: 0.12em;
}

.es-date {
  letter-spacing: 0.04em;
  color: color-mix(in srgb, black 55%, white);
}

.es-question {
  margin: 5mm 0 3mm;
  font-size: 15pt;
  font-weight: 600;
  line-height: 1.45;
  letter-spacing: 0.01em;
}

.es-meta {
  display: grid;
  gap: 1.2mm;
  margin: 0;
  font-family: var(--font-sans);
  font-size: 8.5pt;
  line-height: 1.55;
}

.es-meta div {
  display: grid;
  grid-template-columns: 18mm minmax(0, 1fr);
  gap: 3mm;
}

.es-meta dt {
  color: color-mix(in srgb, black 52%, white);
}

.es-meta dd {
  margin: 0;
  overflow-wrap: anywhere;
}

.es-warning {
  margin: 4mm 0 0;
  padding: 2.2mm 3mm;
  border-left: 1mm solid black;
  background: color-mix(in srgb, black 6%, white);
  font-family: var(--font-sans);
  font-size: 8.5pt;
  line-height: 1.55;
}

.es-section {
  margin-top: 5mm;
  padding-top: 3mm;
  border-top: 0.25mm solid color-mix(in srgb, black 28%, white);
}

.es-section h3 {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 2px 8px;
  margin: 0 0 2.5mm;
  font-family: var(--font-sans);
  font-size: 9pt;
  font-weight: 600;
  letter-spacing: 0.04em;
}

.es-section h3 span {
  font-weight: 400;
  font-size: 7.6pt;
  letter-spacing: 0.02em;
  color: color-mix(in srgb, black 55%, white);
}

.es-chart {
  display: block;
  width: 100%;
  height: auto;
  max-height: 48mm;
  overflow: visible;
}

.es-axis {
  stroke: black;
  stroke-width: 1;
}

.es-grid {
  stroke: color-mix(in srgb, black 16%, white);
  stroke-width: 0.6;
}

.es-line {
  fill: none;
  stroke: black;
  stroke-width: 1.15;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.es-line.is-actual {
  stroke-width: 2.1;
}

.es-tick {
  fill: color-mix(in srgb, black 62%, white);
  font-family: var(--font-mono);
  font-size: 8px;
}

.es-legend {
  display: flex;
  flex-wrap: wrap;
  gap: 1mm 4mm;
  margin: 1.5mm 0 0;
  padding: 0;
  list-style: none;
  font-family: var(--font-sans);
  font-size: 7.6pt;
  color: color-mix(in srgb, black 70%, white);
}

.es-legend li {
  display: inline-flex;
  align-items: center;
  gap: 1.4mm;
}

.es-legend span {
  display: inline-block;
  width: 7mm;
  border-top: 0.5mm solid black;
}

.es-figure-note {
  margin: 1.6mm 0 0;
  font-family: var(--font-sans);
  font-size: 7.4pt;
  line-height: 1.5;
  color: color-mix(in srgb, black 55%, white);
}

.es-keys,
.es-months {
  width: 100%;
  border-collapse: collapse;
  border-top: 0.5mm solid black;
  border-bottom: 0.5mm solid black;
  font-family: var(--font-sans);
  font-size: 8.6pt;
  line-height: 1.45;
}

.es-keys th,
.es-keys td,
.es-months th,
.es-months td {
  padding: 1.5mm 2mm;
  text-align: left;
  vertical-align: top;
}

.es-keys th {
  width: 34mm;
  font-weight: 600;
}

.es-keys td:nth-child(2) {
  width: 30mm;
  font-size: 9.6pt;
  font-variant-numeric: tabular-nums;
}

.es-keys td:last-child {
  color: color-mix(in srgb, black 58%, white);
}

.es-keys tr + tr th,
.es-keys tr + tr td,
.es-months tbody tr + tr td {
  border-top: 0.2mm solid color-mix(in srgb, black 18%, white);
}

.es-months thead th {
  border-bottom: 0.25mm solid black;
  font-weight: 600;
  font-size: 8pt;
}

.es-months .num {
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.es-fill-row + .es-fill-row {
  margin-top: 3mm;
}

.es-fill-label {
  display: flex;
  align-items: baseline;
  gap: 3mm;
  margin: 0 0 1mm;
  font-family: var(--font-sans);
}

.es-fill-label b {
  font-size: 9pt;
  font-weight: 600;
}

.es-fill-label span {
  font-size: 7.6pt;
  color: color-mix(in srgb, black 55%, white);
}

.es-fill-text {
  margin: 0;
  font-size: 9.5pt;
  line-height: 1.9;
}

.es-rule {
  display: block;
  height: 6mm;
  border-bottom: 0.2mm solid color-mix(in srgb, black 40%, white);
  background-image: linear-gradient(
    to bottom,
    transparent calc(50% - 0.1mm),
    color-mix(in srgb, black 18%, white) calc(50% - 0.1mm),
    color-mix(in srgb, black 18%, white) calc(50% + 0.1mm),
    transparent calc(50% + 0.1mm)
  );
}

.es-foot {
  margin-top: 5mm;
  padding-top: 2.5mm;
  border-top: 0.5mm solid black;
  font-family: var(--font-sans);
}

.es-foot-kicker {
  margin: 0 0 1mm;
  font-size: 7.6pt;
  font-weight: 600;
  letter-spacing: 0.12em;
  color: color-mix(in srgb, black 58%, white);
}

.es-foot-limits ul {
  margin: 0;
  padding-left: 4mm;
  font-size: 7.6pt;
  line-height: 1.5;
  color: color-mix(in srgb, black 68%, white);
}

.es-foot-source {
  margin: 2mm 0 0;
  font-size: 7.4pt;
  letter-spacing: 0.02em;
  color: color-mix(in srgb, black 52%, white);
}

@media (max-width: 720px) {
  .ev {
    padding: 8px;
  }

  .evidence-sheet {
    padding: 16px 14px;
    min-height: 0;
  }

  .es-meta div {
    grid-template-columns: minmax(0, 1fr);
    gap: 0;
  }
}
</style>

<style>
/* 打印时只留下记录页；它是 Teleport 到 body 的兄弟节点，所以可以直接藏掉应用本体 */
body.is-evidence-sheet-open {
  overflow: hidden;
}

@page {
  size: A4 portrait;
  margin: 0;
}

@media print {
  body.is-evidence-sheet-open {
    overflow: visible;
  }

  body.is-evidence-sheet-open > #app {
    display: none !important;
  }

  body.is-evidence-sheet-open .ev {
    position: static;
    inset: auto;
    display: block;
    padding: 0;
    background: none;
    overflow: visible;
  }

  body.is-evidence-sheet-open .ev-bar {
    display: none !important;
  }

  body.is-evidence-sheet-open .evidence-sheet {
    width: auto;
    min-height: 0;
    padding: 12mm;
    box-shadow: none;
    background: white;
    color: black;
  }

  body.is-evidence-sheet-open .evidence-sheet * {
    print-color-adjust: exact;
    -webkit-print-color-adjust: exact;
  }
}
</style>
