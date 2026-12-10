<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import katex from 'katex'
import 'katex/dist/katex.min.css'
import type { Preset } from '@/data/latex/syllabus'
import { renderDocumentPreview } from '@/lib/latex-document'

const props = withDefaults(
  defineProps<{
    presets: Preset[]
    /** 用于无障碍标签，说明这是哪一章的校样台 */
    chapterLabel: string
    defaultIndex?: number
  }>(),
  { defaultIndex: 0 },
)

/** 源码（用户实际输入）与待渲染源码（防抖后）分开，避免每次按键都跑一遍 KaTeX */
const source = ref(props.presets[props.defaultIndex]?.latex ?? '')
const debounced = ref(source.value)
const activeIndex = ref(props.defaultIndex)

let timer = 0
watch(source, (value) => {
  window.clearTimeout(timer)
  timer = window.setTimeout(() => {
    debounced.value = value
  }, 120)
})

onBeforeUnmount(() => window.clearTimeout(timer))

const mode = computed(() => props.presets[activeIndex.value]?.mode ?? 'formula')

const stats = computed(() => {
  const lines = source.value.split('\n').length
  return { lines, chars: source.value.length }
})

interface RenderResult {
  ok: boolean
  html: string
  message: string
  /** 渲染来源：table 模式用 HTML 三线表（可控制线宽），document 模式是排版预览，其余用 KaTeX */
  kind: 'katex' | 'table' | 'document' | 'error'
}

/** 转义单元格文本，避免 v-html 注入 */
function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

/** 清理单元格里的 LaTeX 命令：\text{X} 取 X，其余反斜杠命令去掉，保留纯文本 */
function cleanCell(raw: string): string {
  let s = raw.trim()
  s = s.replace(/\\text\{([^}]*)\}/g, (_, g) => g)
  s = s.replace(/\\[a-zA-Z]+/g, '')
  return s.trim()
}

interface ParsedTable {
  /** 列对齐：l / c / r */
  cols: string[]
  /** 表头行（第一条 \hline 之后） */
  header: string[][]
  /** 数据行（第二条 \hline 之后） */
  rows: string[][]
  hasTop: boolean
  hasMid: boolean
  hasBottom: boolean
}

/**
 * 解析 LaTeX array 环境。提取列对齐、按 \hline 分组为表头与数据行。
 * KaTeX 无法控制线宽，所以 table 模式用 HTML 渲染标准三线表。
 */
function parseArray(text: string): ParsedTable | null {
  const begin = text.match(/\\begin\{array\}\{([^}]*)\}/)
  if (!begin) return null
  const colSpec = begin[1] ?? ''
  const cols = colSpec.split('').filter((c) => 'lcr'.includes(c))

  const endIdx = text.indexOf('\\end{array}')
  if (endIdx === -1) return null
  const body = text.slice(begin.index! + begin[0].length, endIdx)

  // 按 \\ 分割行；String.raw 里的 \\ 是两个反斜杠字符
  const rawLines = body.split(/\\\\/).map((l) => l.trim()).filter((l) => l.length > 0)

  const header: string[][] = []
  const rows: string[][] = []
  let hlineCount = 0
  let inHeader = false
  let inData = false

  for (const line of rawLines) {
    // 处理 \hline：可能独占一行，也可能 \hline 后同行跟着内容（如 \hline 模型 & RMSE & MAE）
    if (line === '\\hline' || line.startsWith('\\hline')) {
      hlineCount++
      // 去掉 \hline 前缀，保留同行剩余内容
      const rest = line.replace(/^\\hline\s*/, '').trim()
      if (hlineCount === 1) {
        inHeader = true
        if (rest) header.push(rest.split('&').map(cleanCell))
      } else if (hlineCount === 2) {
        inHeader = false
        inData = true
        if (rest) rows.push(rest.split('&').map(cleanCell))
      } else if (rest) {
        rows.push(rest.split('&').map(cleanCell))
      }
      continue
    }
    if (inHeader) header.push(line.split('&').map(cleanCell))
    else if (inData) rows.push(line.split('&').map(cleanCell))
  }

  if (header.length === 0 && rows.length === 0) return null

  return {
    cols,
    header,
    rows,
    hasTop: hlineCount >= 1,
    hasMid: hlineCount >= 2,
    hasBottom: hlineCount >= 3,
  }
}

/** 用 HTML 渲染标准三线表：顶线/底线 1.5pt，栏目线 0.5pt */
function renderThreeLine(parsed: ParsedTable): string {
  const align = (col: string | undefined) =>
    col === 'l' ? 'left' : col === 'r' ? 'right' : 'center'

  const ths = parsed.header
    .flat()
    .map((cell, i) => `<th style="text-align:${align(parsed.cols[i])}">${escapeHtml(cell || '—')}</th>`)
    .join('')

  const trs = parsed.rows
    .map(
      (row) =>
        `<tr>${row
          .map((cell, i) => `<td style="text-align:${align(parsed.cols[i])}">${escapeHtml(cell || '—')}</td>`)
          .join('')}</tr>`,
    )
    .join('')

  return `<table class="pg-threeline"><thead><tr>${ths}</tr></thead><tbody>${trs}</tbody></table>`
}

/** KaTeX 不是完整 LaTeX 引擎，所以按模式分档：公式与表格交给 KaTeX，文档只给结构骨架 */
const result = computed<RenderResult>(() => {
  const text = debounced.value.trim()
  if (!text) return { ok: false, html: '', message: '还没写东西，左边敲几行试试。', kind: 'error' }

  if (mode.value === 'document') {
    return { ok: true, html: renderDocumentPreview(text).html, message: '', kind: 'document' }
  }

  // table 模式：优先解析为标准三线表（HTML 可控线宽），解析失败回退 KaTeX
  if (mode.value === 'table') {
    const parsed = parseArray(text)
    if (parsed && (parsed.header.length > 0 || parsed.rows.length > 0)) {
      return { ok: true, html: renderThreeLine(parsed), message: '', kind: 'table' }
    }
  }

  try {
    // 先用 throwOnError 做一次校验：未定义的命令（如 \toprule）在
    // throwOnError: false 下只会渲染成红字、不带错误节点，必须靠这里抛出才能识别
    katex.renderToString(text, {
      displayMode: true,
      throwOnError: true,
      strict: false,
      trust: false,
    })
    // 校验通过后再正式渲染，用户输入一律不授信
    const html = katex.renderToString(text, {
      displayMode: true,
      throwOnError: false,
      strict: false,
      trust: false,
      output: 'htmlAndMathml',
    })
    if (!html) {
      return { ok: false, html: '', message: '渲染结果为空，检查一下内容。', kind: 'error' }
    }
    return { ok: true, html, message: '', kind: 'katex' }
  } catch {
    return { ok: false, html: '', message: '渲染失败，检查括号与环境是否配对，或命令是否拼写正确。', kind: 'error' }
  }
})

const lineRows = computed(() => source.value.split('\n').map((_, i) => i + 1))

const editorEl = ref<HTMLTextAreaElement | null>(null)
const gutterEl = ref<HTMLElement | null>(null)
const activeLine = ref(1)

function syncScroll(): void {
  const editor = editorEl.value
  const gutter = gutterEl.value
  if (!editor || !gutter) return
  gutter.scrollTop = editor.scrollTop
}

function trackCaret(): void {
  const editor = editorEl.value
  if (!editor) return
  const before = editor.value.slice(0, editor.selectionStart)
  activeLine.value = before.split('\n').length
}

/** 无障碍播报区：复制结果与渲染失败都用它提示，不依赖视觉反馈 */
const announce = ref('')
let announceTimer = 0

function speak(text: string): void {
  window.clearTimeout(announceTimer)
  announce.value = text
  announceTimer = window.setTimeout(() => {
    announce.value = ''
  }, 2400)
}

function selectPreset(index: number): void {
  if (index === activeIndex.value) return
  activeIndex.value = index
  source.value = props.presets[index]?.latex ?? ''
  sweeping.value = true
  speak('已载入预设：' + (props.presets[index]?.label ?? ''))
}

function reset(): void {
  source.value = props.presets[activeIndex.value]?.latex ?? ''
  speak('已重置为当前预设')
}

async function copySource(): Promise<void> {
  try {
    await navigator.clipboard.writeText(source.value)
    speak('已复制源码')
  } catch {
    speak('复制失败，请手动选择文本')
  }
}

/** 「换版」动效：朱砂红遮罩从左扫到右，只在切换预设时触发 */
const sweeping = ref(false)
function onSweepEnd(): void {
  sweeping.value = false
}
</script>

<template>
  <figure class="pg" :aria-label="`${chapterLabel} · 校样台`">
    <figcaption class="pg-bar">
      <div class="pg-presets" role="group" aria-label="载入预设片段">
        <button
          v-for="(preset, index) in presets"
          :key="preset.label"
          type="button"
          class="pg-chip"
          :class="index === activeIndex ? 'is-active' : ''"
          :aria-pressed="index === activeIndex"
          @click="selectPreset(index)"
        >
          {{ preset.label }}
        </button>
      </div>
      <div class="pg-actions">
        <button type="button" class="pg-btn" @click="copySource">复制源码</button>
        <button type="button" class="pg-btn" @click="reset">重置</button>
      </div>
    </figcaption>

    <p class="pg-rule" aria-hidden="true">
      <span class="pg-rule-label">main.tex</span>
      <span class="pg-rule-stat num">
        行 {{ stats.lines }} · 字符 {{ stats.chars }} ·
        {{ result.ok ? (mode === 'document' ? '排版预览' : '已渲染') : '待修正' }}
      </span>
    </p>

    <div class="pg-body" :class="`is-${mode}`">
      <div class="pg-editor">
        <div ref="gutterEl" class="pg-gutter" aria-hidden="true">
          <span class="pg-gutter-inner">
            <span
              v-for="num in lineRows"
              :key="num"
              class="pg-gutter-no"
              :class="{ 'is-hot': num === activeLine }"
            >{{ num }}</span>
          </span>
        </div>
        <label class="sr-only" :for="`pg-source-${chapterLabel}`">LaTeX 源码</label>
        <textarea
          :id="`pg-source-${chapterLabel}`"
          ref="editorEl"
          v-model="source"
          class="pg-source"
          spellcheck="false"
          autocomplete="off"
          autocapitalize="off"
          @scroll="syncScroll"
          @keyup="trackCaret"
          @click="trackCaret"
        />
      </div>

      <div class="pg-gutter-line" aria-hidden="true" />

      <div class="pg-proof">
        <p class="pg-proof-label">
          <span>样张</span>
          <span v-if="mode === 'document'" class="pg-proof-note">
            按源码结构排出的样张；插图与文献条目是占位，完整文档需本地编译
          </span>
        </p>

        <div
          class="pg-proof-inner"
          :class="{
            'is-error': !result.ok && mode !== 'document',
            'is-doc': mode === 'document',
          }"
        >
          <template v-if="mode === 'document'">
            <div class="pg-doc-host" v-html="result.html" />
          </template>

          <template v-else-if="result.ok">
            <span v-if="result.kind === 'table'" class="pg-table" v-html="result.html" />
            <span v-else class="pg-katex" v-html="result.html" />
          </template>

          <template v-else>
            <p class="pg-error">{{ result.message }}</p>
          </template>
        </div>
      </div>

      <div class="pg-sweep" :class="{ 'is-sweeping': sweeping }" aria-hidden="true" @animationend="onSweepEnd" />
    </div>

    <p class="sr-only" role="status" aria-live="polite">{{ announce }}</p>
  </figure>
</template>

<style scoped>
.pg {
  margin: 0;
  border: 1px solid var(--color-line);
  background: var(--color-paper);
}

.pg-bar {
  /* 工具栏吸在章节索引条下方：滚动校样台时按钮始终完整可见，
     不会滑到索引条（z-index: 20）后面被裁掉。 */
  position: sticky;
  top: calc(var(--nav-top, 69px) + var(--nav-height, 42px));
  z-index: 5;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px 16px;
  padding: 10px 14px;
  border-bottom: 1px solid var(--color-line);
  background: var(--color-paper-2);
  /* 吸顶后与下方源码之间留一道极浅的投影，界线更清楚 */
  box-shadow: 0 6px 12px -12px var(--color-ink);
}

.pg-presets {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.pg-chip {
  padding: 4px 10px;
  border: 1px solid var(--color-line-strong);
  border-radius: 3px;
  background: var(--color-paper);
  color: var(--color-ink-muted);
  font-family: var(--font-mono);
  font-size: 11px;
  transition:
    color 150ms ease,
    border-color 150ms ease,
    background-color 150ms ease;
}

.pg-chip:hover {
  color: var(--color-ink);
  border-color: var(--color-ink-subtle);
}

.pg-chip.is-active {
  color: var(--color-paper);
  border-color: var(--color-proof);
  background: var(--color-proof);
}

.pg-actions {
  display: flex;
  gap: 8px;
}

.pg-btn {
  padding: 5px 12px;
  border: 1px solid var(--color-line-strong);
  border-radius: 3px;
  background: var(--color-paper);
  color: var(--color-ink-muted);
  font-size: 12px;
  transition:
    color 150ms ease,
    border-color 150ms ease;
}

.pg-btn:hover {
  color: var(--color-proof);
  border-color: var(--color-proof);
}

.pg-rule {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin: 0;
  padding: 6px 14px;
  border-bottom: 1px solid var(--color-line);
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.08em;
  color: var(--color-ink-subtle);
  text-transform: uppercase;
}

.pg-rule-label::before {
  content: '';
  display: inline-block;
  width: 8px;
  height: 1px;
  margin-right: 8px;
  background: var(--color-proof);
  vertical-align: middle;
}

.pg-rule-stat {
  text-transform: none;
  letter-spacing: 0.02em;
}

.pg-body {
  position: relative;
  display: grid;
  /* 三个子元素：源码 / 中缝 / 样张。中缝必须显式占 1px 轨道，
     否则样张会被挤到第二行、中缝线被拉成一大块色带。 */
  grid-template-columns: minmax(0, 4fr) 1px minmax(0, 6fr);
}

/* 文档档的源码是主角（长骨架），样张只是结构清单：源码栏放宽，避免右半空一大片 */
.pg-body.is-document {
  grid-template-columns: minmax(0, 6fr) 1px minmax(0, 4fr);
}

.pg-gutter-line {
  position: relative;
  width: 1px;
  background: var(--color-proof);
}

.pg-gutter-line::before,
.pg-gutter-line::after {
  content: '';
  position: absolute;
  left: -3px;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--color-proof);
}

.pg-gutter-line::before {
  top: -4px;
}

.pg-gutter-line::after {
  bottom: -4px;
}

/* 中缝两端的套准点缓慢呼吸，像校样上的两个定位标 */
.pg-gutter-line::before,
.pg-gutter-line::after {
  animation: lp-gutter-pulse 4.8s ease-in-out infinite;
}

.pg-gutter-line::after {
  animation-delay: -2.4s;
}

@keyframes lp-gutter-pulse {
  0%,
  100% {
    opacity: 0.45;
    transform: scale(0.82);
  }

  50% {
    opacity: 1;
    transform: scale(1);
  }
}

.pg-editor {
  display: flex;
  min-width: 0;
  background: var(--color-paper-3);
}

.pg-gutter {
  flex: 0 0 auto;
  overflow: hidden;
  padding: 14px 8px 14px 14px;
  text-align: right;
  background: var(--color-paper-3);
  border-right: 1px solid var(--color-line);
}

.pg-gutter-inner {
  display: block;
  font-family: var(--font-mono);
  font-size: 11.5px;
  line-height: 1.75;
  color: var(--color-ink-subtle);
  font-variant-numeric: tabular-nums;
}

.pg-gutter-no {
  display: block;
  transition: color 120ms ease;
}

/* 光标所在行：行号转为朱砂红，像校样上的批注位 */
.pg-gutter-no.is-hot {
  color: var(--color-proof);
}

.pg-source {
  flex: 1 1 auto;
  min-width: 0;
  padding: 14px 14px;
  border: 0;
  background: transparent;
  color: var(--color-ink);
  font-family: var(--font-mono);
  font-size: 11.5px;
  line-height: 1.75;
  resize: vertical;
  min-height: 280px;
  tab-size: 2;
}

.pg-source:focus-visible {
  outline: 2px solid var(--color-brand);
  outline-offset: -2px;
}

.pg-proof {
  display: flex;
  flex-direction: column;
  min-width: 0;
  background: var(--color-paper);
}

.pg-proof-label {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 4px 12px;
  margin: 0;
  padding: 10px 14px;
  border-bottom: 1px solid var(--color-line);
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: var(--color-ink-subtle);
}

.pg-proof-label span:first-child::before {
  content: '';
  display: inline-block;
  width: 8px;
  height: 1px;
  margin-right: 8px;
  background: var(--color-proof);
  vertical-align: middle;
}

.pg-proof-note {
  text-transform: none;
  letter-spacing: 0.02em;
  color: var(--color-ink-subtle);
}

.pg-proof-inner {
  padding: 18px 16px;
  min-height: 280px;
  display: flex;
  align-items: center;
  justify-content: center;
}

/* 文档样张从上往下读：顶对齐，和左侧源码同起，不再悬在中间留白 */
.pg-proof-inner.is-doc {
  align-items: flex-start;
}

.pg-proof-inner.is-error {
  background: var(--color-proof-soft);
}

.pg-katex {
  display: block;
  width: 100%;
  overflow-x: auto;
  overflow-y: hidden;
  text-align: center;
}

/* 窄于容器时居中，宽于容器时从左边开始滚动：
   width:max-content + min-width:100% 才能真正做到「左端可达」，
   否则 text-align:center 会让超宽公式向左溢出、滚不回去。 */
.pg-katex :deep(.katex-display) {
  margin: 0;
  width: max-content;
  min-width: 100%;
}

.pg-katex :deep(.katex) {
  font-size: 1.12em;
}

/* 样张公式：面板很宽，公式按视口放大到与版面相称，
   而不是缩在中间留一大片白。 */
@media (min-width: 769px) {
  .pg-katex :deep(.katex) {
    font-size: clamp(1.3em, 1.15vw + 0.82em, 1.95em);
  }
}

/* 标准三线表：顶线、底线 1.5pt 粗，栏目线 0.5pt 细，无竖线 */
.pg-table {
  display: block;
  width: 100%;
  overflow-x: auto;
}

.pg-table :deep(.pg-threeline) {
  border-collapse: collapse;
  width: 100%;
  border-top: 1.5pt solid var(--color-ink);
  border-bottom: 1.5pt solid var(--color-ink);
  font-size: 13px;
  line-height: 1.6;
}

.pg-table :deep(.pg-threeline thead th) {
  border-bottom: 0.5pt solid var(--color-ink-subtle);
  padding-top: 8px;
  padding-bottom: 7px;
  font-weight: 500;
  color: var(--color-ink-subtle);
  white-space: nowrap;
}

.pg-table :deep(.pg-threeline tbody td) {
  padding-top: 6px;
  padding-bottom: 6px;
  color: var(--color-ink-muted);
  white-space: nowrap;
  /* 数字用等宽字形，列与列才对得齐 */
  font-variant-numeric: tabular-nums;
}

/* ---------- 文档档：把源码排成一张样张 ----------
   这些节点来自 v-html，没有 scoped 属性，所以一律走 :deep()。 */
.pg-doc-host {
  width: 100%;
}

.pg-doc-host :deep(.pg-doc) {
  width: 100%;
}

.pg-doc-host :deep(.pg-doc-preamble) {
  margin: 0 0 12px;
  padding: 8px 10px;
  border: 1px dashed var(--color-line);
  font-family: var(--font-mono);
  font-size: 10.5px;
  line-height: 1.7;
  color: var(--color-ink-subtle);
  overflow-wrap: anywhere;
}

.pg-doc-host :deep(.pg-doc-sheet) {
  padding: 22px 24px 26px;
  border: 1px solid var(--color-line-strong);
  background: var(--color-paper);
  font-family: var(--font-serif);
  font-size: 13.5px;
  line-height: 1.85;
  color: var(--color-ink);
  text-align: left;
}

.pg-doc-host :deep(.pg-doc-p) {
  margin: 0 0 10px;
}

.pg-doc-host :deep(.pg-doc-title) {
  margin-bottom: 18px;
  text-align: center;
}

.pg-doc-host :deep(.pg-doc-title-text) {
  margin: 0;
  font-size: 19px;
  font-weight: 600;
  line-height: 1.4;
  letter-spacing: 0.02em;
  text-align: center;
}

.pg-doc-host :deep(.pg-doc-author),
.pg-doc-host :deep(.pg-doc-date) {
  margin: 6px 0 0;
  font-size: 12.5px;
  color: var(--color-ink-muted);
}

.pg-doc-host :deep(.pg-doc-h2) {
  margin: 18px 0 8px;
  font-size: 15.5px;
  font-weight: 600;
}

.pg-doc-host :deep(.pg-doc-h3) {
  margin: 14px 0 6px;
  font-size: 14px;
  font-weight: 600;
}

.pg-doc-host :deep(.pg-doc-h4) {
  margin: 12px 0 6px;
  font-size: 13.5px;
  font-weight: 600;
}

.pg-doc-host :deep(.pg-doc-num) {
  margin-right: 8px;
  font-family: var(--font-mono);
  font-size: 12px;
  color: var(--color-proof);
}

.pg-doc-host :deep(.pg-doc-abstract) {
  margin: 14px 0;
  padding: 12px 14px;
  border-left: 2px solid var(--color-proof);
  background: var(--color-paper-2);
}

.pg-doc-host :deep(.pg-doc-abstract-title) {
  margin: 0 0 6px;
  font-family: var(--font-mono);
  font-size: 10.5px;
  letter-spacing: 0.14em;
  color: var(--color-proof);
}

.pg-doc-host :deep(.pg-doc-abstract .pg-doc-p:last-child) {
  margin-bottom: 0;
}

.pg-doc-host :deep(.pg-doc-center) {
  text-align: center;
}

.pg-doc-host :deep(.pg-doc-list) {
  margin: 8px 0 10px;
  padding-left: 20px;
}

.pg-doc-host :deep(.pg-doc-list li) {
  margin: 4px 0;
}

.pg-doc-host :deep(.pg-doc-figure) {
  margin: 14px 0;
}

.pg-doc-host :deep(.pg-doc-image) {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 120px;
  margin: 0 auto;
  padding: 14px;
  border: 1px dashed var(--color-line-strong);
  background: var(--color-paper-2);
}

.pg-doc-host :deep(.pg-doc-image.is-inline) {
  display: inline-flex;
  flex-direction: row;
  gap: 6px;
  min-height: 0;
  margin: 0;
  padding: 2px 6px;
  vertical-align: middle;
}

.pg-doc-host :deep(.pg-doc-image-tag) {
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.12em;
  color: var(--color-proof);
}

.pg-doc-host :deep(.pg-doc-image code) {
  font-family: var(--font-mono);
  font-size: 11.5px;
  color: var(--color-ink-muted);
  overflow-wrap: anywhere;
}

.pg-doc-host :deep(.pg-doc-caption) {
  margin: 8px 0 0;
  font-size: 12.5px;
  line-height: 1.7;
  color: var(--color-ink-muted);
  text-align: center;
}

.pg-doc-host :deep(.pg-doc-eq) {
  position: relative;
  margin: 12px 0;
  padding: 4px 44px 4px 0;
  overflow-x: auto;
}

.pg-doc-host :deep(.pg-doc-eq .katex-display) {
  margin: 0;
}

.pg-doc-host :deep(.pg-doc-eq-num) {
  position: absolute;
  top: 50%;
  right: 0;
  transform: translateY(-50%);
  font-family: var(--font-mono);
  font-size: 12px;
  color: var(--color-ink-subtle);
}

.pg-doc-host :deep(.pg-doc-toc) {
  margin: 14px 0;
  padding: 12px 14px;
  border: 1px solid var(--color-line);
}

.pg-doc-host :deep(.pg-doc-toc-title) {
  margin: 0 0 8px;
  font-family: var(--font-mono);
  font-size: 10.5px;
  letter-spacing: 0.14em;
  color: var(--color-proof);
}

.pg-doc-host :deep(.pg-doc-toc ol) {
  margin: 0;
  padding: 0;
  list-style: none;
}

.pg-doc-host :deep(.pg-doc-toc li) {
  display: flex;
  gap: 10px;
  padding: 3px 0;
  font-size: 13px;
}

.pg-doc-host :deep(.pg-doc-toc li.is-l2) {
  padding-left: 16px;
}

.pg-doc-host :deep(.pg-doc-toc li.is-l3) {
  padding-left: 32px;
}

.pg-doc-host :deep(.pg-doc-toc-num) {
  flex: 0 0 auto;
  min-width: 22px;
  font-family: var(--font-mono);
  font-size: 11.5px;
  color: var(--color-proof);
}

.pg-doc-host :deep(.pg-doc-bib) {
  margin-top: 18px;
}

.pg-doc-host :deep(.pg-doc-bib-list) {
  margin: 8px 0 0;
  padding: 0;
  list-style: none;
}

.pg-doc-host :deep(.pg-doc-bib-list li) {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 4px 8px;
  padding: 5px 0;
  border-bottom: 1px dashed var(--color-line);
  font-size: 12.5px;
}

.pg-doc-host :deep(.pg-doc-bib-list code) {
  font-family: var(--font-mono);
  font-size: 11.5px;
  color: var(--color-ink-muted);
}

.pg-doc-host :deep(.pg-doc-cite) {
  font-family: var(--font-mono);
  font-size: 12px;
  color: var(--color-proof);
}

.pg-doc-host :deep(.pg-doc-note) {
  margin: 6px 0 0;
  font-size: 12px;
  line-height: 1.7;
  color: var(--color-ink-subtle);
}

.pg-doc-host :deep(.pg-doc-unresolved) {
  padding: 0 3px;
  border: 1px solid var(--color-proof);
  font-family: var(--font-mono);
  font-size: 11.5px;
  color: var(--color-proof);
}

.pg-doc-host :deep(.pg-doc-raw) {
  margin: 12px 0;
  padding: 10px 12px;
  border: 1px dashed var(--color-line-strong);
  background: var(--color-paper-2);
}

.pg-doc-host :deep(.pg-doc-raw-tag) {
  display: inline-block;
  margin-bottom: 6px;
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.1em;
  color: var(--color-proof);
}

.pg-doc-host :deep(.pg-doc-raw pre) {
  margin: 0;
  overflow-x: auto;
  font-family: var(--font-mono);
  font-size: 11.5px;
  line-height: 1.7;
  color: var(--color-ink-muted);
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.pg-doc-host :deep(.pg-doc-break) {
  margin: 14px 0;
  border: 0;
  border-top: 1px dashed var(--color-line-strong);
}

.pg-error {
  margin: 0;
  max-width: 42ch;
  font-size: 13px;
  line-height: 1.7;
  color: var(--color-proof);
  text-align: left;
}

.pg-sweep {
  position: absolute;
  inset: 0;
  z-index: 4;
  pointer-events: none;
  background: color-mix(in srgb, var(--color-proof) 16%, transparent);
  transform: scaleX(0);
  transform-origin: left center;
}

.pg-sweep.is-sweeping {
  animation: pg-sweep 320ms cubic-bezier(0.2, 0.8, 0.2, 1) both;
}

@keyframes pg-sweep {
  from {
    transform: scaleX(0);
    opacity: 1;
  }

  60% {
    transform: scaleX(1);
    opacity: 1;
  }

  to {
    transform: scaleX(1);
    opacity: 0;
  }
}

@media (max-width: 768px) {
  .pg-body,
  .pg-body.is-document {
    grid-template-columns: minmax(0, 1fr);
    /* 单列时中缝转为 1px 横向分隔 */
    grid-template-rows: auto 1px auto;
  }

  .pg-gutter-line {
    width: auto;
    height: 1px;
    background: var(--color-proof);
  }

  .pg-gutter-line::before {
    top: -4px;
    left: -4px;
  }

  .pg-gutter-line::after {
    bottom: -4px;
    left: -4px;
  }

  .pg-source,
  .pg-proof-inner {
    min-height: 220px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .pg-sweep {
    animation: none;
    opacity: 0;
  }

  .pg-gutter-line::before,
  .pg-gutter-line::after {
    animation: none;
    opacity: 0.6;
    transform: none;
  }

  .pg-chip,
  .pg-btn {
    transition: none;
  }
}
</style>
