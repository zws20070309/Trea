<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { storeToRefs } from 'pinia'
import { RouterLink, useRoute } from 'vue-router'
import FormulaBlock from '@/components/math/FormulaBlock.vue'
import MathText from '@/components/math/MathText.vue'
import MathFlowField from '@/components/latex/MathFlowField.vue'
import LatexPlayground from '@/components/latex/LatexPlayground.vue'
import LatexSectionNav from '@/components/latex/LatexSectionNav.vue'
import LatexChecklist from '@/components/latex/LatexChecklist.vue'
import LatexAgentPrompt from '@/components/latex/LatexAgentPrompt.vue'
import LatexReferenceList from '@/components/latex/LatexReferenceList.vue'
import LatexChapterAside from '@/components/latex/LatexChapterAside.vue'
import LatexLab from '@/components/latex/LatexLab.vue'
import LatexEvidencePanel from '@/components/latex/LatexEvidencePanel.vue'
import ReportTable from '@/components/evidence/ReportTable.vue'
import EvidenceSheet from '@/components/evidence/EvidenceSheet.vue'
import { reportTableToLatex, type ReportTableData } from '@/components/latex/report-table'
import {
  buildExampleEvidenceSheet,
  buildExampleReport,
  buildRunEvidenceSheet,
  buildRunReport,
  type EvidenceSheetData,
} from '@/components/latex/experiment-report'
import { useRunStore } from '@/stores/run'
import {
  agentPrompt,
  chapters,
  checklist,
  heroFlow,
  references,
  type Preset,
} from '@/data/latex/syllabus'

type SyllabusChapter = (typeof chapters)[number]

/**
 * 第 04 章优先读 run store 里最近一次完成的运行；没有记录时才用内置示例，
 * 并把“示例 / 本次运行 / 上次运行只读”写在标题与警告里，不冒充他人数据。
 */
const run = useRunStore()
const { record, result, stale } = storeToRefs(run)

const route = useRoute()
/** 首页实验完成态带过来的入口：#/latex?from=experiment，落地后落到第 04 章结果表 */
const fromExperiment = computed(() => route.query.from === 'experiment')

const report = computed<ReportTableData>(() => {
  const rec = record.value
  const res = result.value
  if (rec && rec.finishedAt !== '' && res && res.models.length > 0) {
    return buildRunReport(rec, res, stale.value)
  }
  return buildExampleReport()
})

const reportLatex = computed(() => reportTableToLatex(report.value))
const tableSource = ref(reportLatex.value)
const tablePresetActive = ref(true)
watch(reportLatex, (value) => {
  tableSource.value = value
  tablePresetActive.value = true
})

const sheet = computed<EvidenceSheetData>(() => {
  const rec = record.value
  const res = result.value
  if (rec && rec.finishedAt !== '' && res && res.models.length > 0) {
    return buildRunEvidenceSheet(rec, res, stale.value)
  }
  return buildExampleEvidenceSheet()
})

const sheetOpen = ref(false)
const resultHighlight = ref(false)
let highlightTimer = 0
let entryTimer = 0

function presetsFor(chapter: SyllabusChapter): Preset[] {
  if (chapter.id !== 'tables') return chapter.presets
  const label = report.value.source === 'run' ? '本次结果表' : '内置主实验结果表'
  return [{ label, mode: 'table', latex: reportLatex.value }, ...chapter.presets]
}

function onTableSource(value: string, presetIndex: number): void {
  tableSource.value = value
  tablePresetActive.value = presetIndex === 0
}

/** 首屏的“带到第 04 章”：滚到 tables 并把焦点交给结果表核对区 */
function bringToChapter(): void {
  const target = document.getElementById('tables')
  resultHighlight.value = true
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
  target?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' })
  window.clearTimeout(highlightTimer)
  highlightTimer = window.setTimeout(() => {
    resultHighlight.value = false
  }, 2400)
  void nextTick(() => {
    document.getElementById('latex-result-panel')?.focus({ preventScroll: true })
  })
}


const navChapters = computed(() =>
  chapters.map((chapter) => ({ id: chapter.id, index: chapter.index, title: chapter.title })),
)

/** 章与章错位：02、04、06 偏左，03、05 偏右，形成编辑式交替节奏 */
function alignOf(index: string): 'left' | 'right' {
  return index === '03' || index === '05' ? 'right' : 'left'
}

const steps = [
  { n: '01', text: '先跑通：装好环境，写出第一份能编译的文档。' },
  { n: '02', text: '排公式：编号、引用、多行对齐，先处理出现频率最高的三类式子。' },
  { n: '03', text: '排表与图：三线表、caption 位置、图表编号联动。' },
  { n: '04', text: '文献与检查：BibTeX、投稿模板，最后过一遍清单。' },
]

/** 首屏标题：逐字揭示，「证据」两字用朱砂红衬线强调 */
interface TitleChar {
  c: string
  a?: boolean
}
const heroLines: TitleChar[][] = [
  [{ c: '把' }, { c: '结' }, { c: '论' }, { c: '写' }, { c: '清' }, { c: '楚' }, { c: '，' }],
  [{ c: '把' }, { c: '证', a: true }, { c: '据', a: true }, { c: '排' }, { c: '整' }, { c: '齐' }, { c: '。' }],
]

/** 当前所在区块：首屏或某一章。驱动流场目标符号与右侧进度标尺 */
const activeId = ref('hero')
const activeChapter = computed(() => chapters.find((chapter) => chapter.id === activeId.value) ?? null)

/** 背景流场目标：首屏凝聚成 LaTeX，滚到哪一章就重新凝聚成那一章的数学符号 */
const flowTarget = computed(() => activeChapter.value?.flow ?? heroFlow)

const activeIndex = computed(() => activeChapter.value?.index ?? '00')

const rulerRef = ref<HTMLElement | null>(null)
const heroRef = ref<HTMLElement | null>(null)
const pageRef = ref<HTMLElement | null>(null)
const flowRef = ref<HTMLElement | null>(null)

let observer: IntersectionObserver | null = null
let frame = 0
let pageDocTop = 0

function measurePage(): void {
  const el = pageRef.value
  if (!el) return
  pageDocTop = el.getBoundingClientRect().top + window.scrollY
}

/**
 * 把流场钉在视口上：祖先 .page-enter 带着动画残留的 transform，会成为 position: fixed 的
 * 包含块，fixed 不可靠。这里用绝对定位 + 按 scrollY 平移，手动实现「固定背景」。
 */
function positionFlow(): void {
  const el = flowRef.value
  if (!el) return
  el.style.height = `${window.innerHeight}px`
  el.style.transform = `translateY(${(window.scrollY - pageDocTop).toFixed(2)}px)`
}

function updateRuler(): void {
  frame = 0
  const doc = document.documentElement
  const max = doc.scrollHeight - window.innerHeight
  const progress = max > 0 ? window.scrollY / max : 0
  rulerRef.value?.style.setProperty('--page', progress.toFixed(4))
  positionFlow()
}

function onScroll(): void {
  if (frame) return
  frame = requestAnimationFrame(updateRuler)
}

function onResize(): void {
  measurePage()
  positionFlow()
}

onMounted(() => {
  window.addEventListener('scroll', onScroll, { passive: true })
  window.addEventListener('resize', onResize, { passive: true })
  measurePage()
  positionFlow()
  updateRuler()
  // 挂载后再补一帧：等布局稳定与 ref 就绪，保证首屏就钉在视口上
  requestAnimationFrame(() => {
    measurePage()
    positionFlow()
  })

  observer = new IntersectionObserver(
    (entries) => {
      // 取视口中段命中、可见比例最高的区块作为当前区块
      const visible = entries
        .filter((entry) => entry.isIntersecting)
        .sort((a, b) => b.intersectionRatio - a.intersectionRatio)
      const top = visible[0]
      if (top?.target instanceof HTMLElement && top.target.dataset.zone) {
        activeId.value = top.target.dataset.zone
      }
    },
    { rootMargin: '-45% 0px -50% 0px', threshold: [0, 0.25, 0.5, 1] },
  )

  if (heroRef.value) observer.observe(heroRef.value)
  for (const chapter of chapters) {
    const el = document.getElementById(chapter.id)
    if (el) observer.observe(el)
  }

  // 从首页实验完成态进来：等路由的滚动复位和首帧布局结束，再滚到第 04 章并聚焦结果表
  if (fromExperiment.value) {
    entryTimer = window.setTimeout(bringToChapter, 160)
  }
})

onBeforeUnmount(() => {
  window.removeEventListener('scroll', onScroll)
  window.removeEventListener('resize', onResize)
  cancelAnimationFrame(frame)
  window.clearTimeout(highlightTimer)
  window.clearTimeout(entryTimer)
  observer?.disconnect()
})
</script>

<template>
  <div ref="pageRef" class="latex-page">
    <!-- 固定全屏背景流场：数学符号栅格化进网格，随指针尾迹漂移，滚动时切换目标并重新凝聚 -->
    <div ref="flowRef" class="flow-bg" aria-hidden="true">
      <MathFlowField :text="flowTarget" />
      <span class="flow-veil" />
    </div>

    <!-- 右侧校样进度标尺：像看样张时的读数尺，滚动时红线一路走到底 -->
    <aside ref="rulerRef" class="proof-ruler" aria-hidden="true">
      <div class="ruler-track">
        <span class="ruler-fill" />
        <span v-for="n in chapters.length" :key="n" class="ruler-tick" :style="{ '--at': n / chapters.length }" />
      </div>
      <span class="ruler-num num">{{ activeIndex }} / 06</span>
    </aside>

    <div class="latex-content">
      <!-- 首屏：整屏就是一张样张 -->
      <header ref="heroRef" class="hero" data-zone="hero">
        <span class="reg reg-tl" aria-hidden="true" />
        <span class="reg reg-tr" aria-hidden="true" />
        <span class="reg reg-bl" aria-hidden="true" />
        <span class="reg reg-br" aria-hidden="true" />

        <div v-scroll-fx class="hero-inner">
          <div class="hero-grid">
            <div class="hero-copy">
              <p class="hero-kicker">
                <span class="hero-kicker-rule" aria-hidden="true" />
                EVIDENCE / 证据 · LaTeX 排版课
              </p>

              <h1 class="hero-title">
                <span v-for="(line, li) in heroLines" :key="li" class="hero-line">
                  <span
                    v-for="(char, ci) in line"
                    :key="ci"
                    class="hero-char"
                    :class="{ 'is-accent': char.a }"
                    :style="{ '--i': li * 7 + ci }"
                  >{{ char.c }}</span>
                </span>
              </h1>

              <p class="hero-lede">
                这门课不从模板讲起，从一次实验的结果表讲起：列名带单位、数值统一舍入、脚注写清运行 ID。
                把证据排整齐之后，公式、三线表、图表与文献才有可核对的位置。
              </p>

              <div class="hero-actions">
                <button type="button" class="hero-primary" @click="bringToChapter">
                  {{ report.source === 'run' ? '带着本次结果去第 04 章' : '先看主实验结果表 · 带到第 04 章' }}
                  <span aria-hidden="true">→</span>
                </button>
                <RouterLink to="/lab/data" class="hero-secondary">回实验室跑一次</RouterLink>
              </div>

              <p class="hero-note">
                <template v-if="report.source === 'run'">
                  当前读的是最近一次完成记录：<code>{{ report.runId }}</code>
                </template>
                <template v-else>
                  当前没有本机运行记录：第 04 章先用首页主实验的固定种子数据，跑完会自动换成你的表。
                </template>
              </p>
            </div>

            <div class="hero-proof">
              <p class="hero-proof-kicker">
                <span class="hero-kicker-rule" aria-hidden="true" />
                RESULT / 三线表预览
              </p>
              <ReportTable :data="report" :max-rows="4" :max-columns="2" dense :show-meta="false" />
              <p class="hero-proof-foot">
                <span class="hero-proof-source">
                  {{ report.source === 'run' ? (report.stale ? '上次运行 · 只读' : '本次运行') : '内置主实验' }}
                </span>
                <code>{{ report.runId }}</code>
              </p>
            </div>
          </div>

          <p class="hero-cue">
            <span class="hero-cue-line" aria-hidden="true" />
            滚轮向下 · 逐章开印
          </p>
        </div>
      </header>

      <LatexSectionNav :chapters="navChapters" />

      <main class="latex-main">
        <section
          v-for="chapter in chapters"
          :id="chapter.id"
          :key="chapter.id"
          class="chapter"
          :class="`is-${alignOf(chapter.index)}`"
          :data-zone="chapter.id"
        >
          <!-- 背景符号簇：每章散落几个数学符号，随滚动以不同速度视差漂移 -->
          <div v-scroll-fx class="chapter-marks" aria-hidden="true">
            <span v-for="(mark, i) in chapter.marks" :key="i" class="mark">
              <FormulaBlock :latex="mark" />
            </span>
          </div>

          <header v-reveal class="chapter-head">
            <span v-scroll-fx class="chapter-index num" aria-hidden="true">{{ chapter.index }}</span>
            <div class="chapter-head-text">
              <h2 class="chapter-title">{{ chapter.title }}</h2>
              <p class="chapter-lede">{{ chapter.lede }}</p>
            </div>
            <span class="chapter-pagenum num" aria-hidden="true">
              {{ chapter.index }} / {{ String(chapters.length).padStart(2, '0') }}
            </span>
          </header>

          <!-- 从首页实验完成态进入：先说明这张表来自哪里，内置示例不冒充用户数据 -->
          <p v-if="chapter.id === 'tables' && fromExperiment" class="entry-note">
            <span class="entry-note-tag">来自首页实验</span>
            <span v-if="report.source === 'run'">
              已带到第 04 章：下面是本机最近一次完成记录，运行 ID <code>{{ report.runId }}</code>。
            </span>
            <span v-else>
              已带到第 04 章：本机还没有运行记录，下面这张表是首页主实验的内置固定种子结果（sales-60 · 种子 20260303），不是你的数据。
            </span>
          </p>

          <!-- 第 04 章先把本次结果表摆在正文前面：结果、源码与核对区一眼可见 -->
          <LatexEvidencePanel
            v-if="chapter.id === 'tables'"
            :data="report"
            :live-source="tableSource"
            :active="tablePresetActive"
            :class="{ 'is-highlight': resultHighlight }"
          />

          <div v-if="chapter.id === 'tables'" class="sheet-bar">
            <div class="sheet-bar-copy">
              <p class="sheet-bar-title">实验记录页 · A4 纵向</p>
              <p class="sheet-bar-note">
                问题、版本、对照图数据、四行关键数值，加三行手写区；白底墨字与灰阶图，可直接打印或存成 PDF。
              </p>
            </div>
            <button type="button" class="sheet-open" @click="sheetOpen = true">
              打开可打印记录页
            </button>
          </div>

          <!-- 正文 + 速查卡：正文靠一边，速查卡补上章页空着的另一半 -->
          <div class="chapter-split" :class="`is-${alignOf(chapter.index)}`">
            <div class="chapter-main">
              <div v-reveal class="chapter-text">
                <p v-for="(paragraph, i) in chapter.body" :key="i">
                  <MathText :text="paragraph" />
                </p>
              </div>
            </div>

            <LatexChapterAside
              v-reveal
              class="chapter-aside"
              kind="cheat"
              :chapter-index="chapter.index"
              :cheat="chapter.aside.cheat"
              :errors="chapter.aside.errors"
            />
          </div>

          <LatexAgentPrompt v-if="chapter.id === 'setup'" v-reveal :prompt="agentPrompt" />

          <!-- 文献样张：标题是「参考文献」，就得真的给出一份排好的文献表 -->
          <LatexReferenceList v-if="chapter.id === 'bibliography'" v-reveal :items="references" />

          <div v-reveal>
            <LatexPlayground
              :key="chapter.id === 'tables' ? report.runId : chapter.id"
              :presets="presetsFor(chapter)"
              :chapter-label="chapter.title"
              :baseline="chapter.id === 'tables' ? report : null"
              :baseline-index="0"
              :sync-source="chapter.id === 'tables'"
              @source-change="onTableSource"
            />
          </div>

          <!-- 常见坑 + 报错对照：报错原文就在坑的旁边，空着的半边放证据 -->
          <div
            v-if="chapter.pitfalls.length || chapter.practice"
            class="chapter-split"
            :class="`is-${alignOf(chapter.index)}`"
          >
            <div class="chapter-main">
              <div v-if="chapter.pitfalls.length" v-reveal class="chapter-block">
                <p class="sub-kicker">
                  <span class="sub-kicker-rule" aria-hidden="true" />
                  常见坑
                </p>
                <ul class="pitfall-list">
                  <li v-for="(pitfall, i) in chapter.pitfalls" :key="i">
                    <MathText :text="pitfall" />
                  </li>
                </ul>
              </div>

              <div v-if="chapter.practice" v-reveal class="chapter-block">
                <p class="sub-kicker">
                  <span class="sub-kicker-rule is-proof" aria-hidden="true" />
                  建模实战
                </p>
                <h3 class="practice-title">{{ chapter.practice.title }}</h3>
                <p v-for="(paragraph, i) in chapter.practice.body" :key="i">
                  <MathText :text="paragraph" />
                </p>
              </div>
            </div>

            <LatexChapterAside
              v-reveal
              class="chapter-aside"
              kind="errors"
              :chapter-index="chapter.index"
              :cheat="chapter.aside.cheat"
              :errors="chapter.aside.errors"
            />
          </div>

          <LatexChecklist
            v-if="chapter.id === 'final-check'"
            v-reveal
            :items="checklist"
            class="chapter-checklist"
          />
        </section>

        <!-- 收尾区 -->
        <footer v-reveal class="latex-outro">
          <p class="sub-kicker">
            <span class="sub-kicker-rule" aria-hidden="true" />
            Order / 建议顺序
          </p>
          <h2 class="outro-title">先跑通，再排公式，最后过清单。</h2>
          <ol class="outro-list">
            <li v-for="step in steps" :key="step.n">
              <span class="outro-n num">{{ step.n }}</span>
              <span>{{ step.text }}</span>
            </li>
          </ol>

          <div class="outro-actions">
            <RouterLink to="/algorithms" class="outro-primary">
              继续看算法图鉴
              <span aria-hidden="true">→</span>
            </RouterLink>
            <RouterLink to="/lab/export" class="outro-secondary">去对比实验室导出</RouterLink>
            <RouterLink to="/about" class="outro-secondary">回到作品介绍</RouterLink>
          </div>
        </footer>

        <!-- 动手实验：四个必须亲眼看到才能记住的要点，放在整门课的最后 -->
        <LatexLab v-reveal />
      </main>

      <!-- 记录页 Teleport 到 body，打印时只留这一页 -->
      <EvidenceSheet v-if="sheetOpen" :data="sheet" @close="sheetOpen = false" />
    </div>
  </div>
</template>

<style scoped>
.latex-page {
  position: relative;
  background: var(--color-paper);
  color: var(--color-ink);
  /* 页面里所有吸顶元素共用这两个值：顶栏下方的章节索引条 */
  --nav-top: 69px;
  --nav-height: 42px;
}

/* ---------- 固定背景流场 ---------- */

.flow-bg {
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  z-index: 0;
  pointer-events: none;
  will-change: transform;
  /* 流场是这页的肌理，但小字压在实墨格子上读不清；整体降一档，
     符号仍然可见，正文对比度回到可读区间。 */
  opacity: 0.42;
}

/* 纸色薄纱：压住流场里较实的格子，保证正文可读，同时保留符号肌理 */
.flow-veil {
  position: absolute;
  inset: 0;
  background: radial-gradient(
    ellipse 94% 94% at 50% 50%,
    color-mix(in srgb, var(--color-paper) 92%, transparent) 0%,
    color-mix(in srgb, var(--color-paper) 78%, transparent) 62%,
    color-mix(in srgb, var(--color-paper) 58%, transparent) 100%
  );
}

.latex-content {
  position: relative;
  z-index: 1;
}

/* ---------- 右侧校样进度标尺 ---------- */

.proof-ruler {
  position: fixed;
  top: 50%;
  right: clamp(10px, 1.6vw, 22px);
  z-index: 15;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  transform: translateY(-50%);
  pointer-events: none;
  --page: 0;
}

.ruler-track {
  position: relative;
  width: 1px;
  height: clamp(120px, 26vh, 220px);
  background: var(--color-line-strong);
}

.ruler-fill {
  position: absolute;
  top: 0;
  left: -1px;
  width: 3px;
  height: 100%;
  background: var(--color-proof);
  transform-origin: top;
  transform: scaleY(var(--page));
}

.ruler-tick {
  position: absolute;
  top: calc(var(--at) * 100%);
  left: -4px;
  width: 9px;
  height: 1px;
  background: var(--color-line-strong);
}

.ruler-num {
  font-family: var(--font-serif);
  font-size: 13px;
  color: var(--color-ink-subtle);
  writing-mode: vertical-rl;
  letter-spacing: 0.08em;
}

/* ---------- 首屏 ---------- */

.hero {
  position: relative;
  min-height: 100svh;
  display: flex;
  align-items: center;
  padding: clamp(72px, 12vh, 140px) clamp(20px, 6vw, 96px) clamp(56px, 10vh, 110px);
}

/* 四角套准十字：印刷品的套印标记 */
.reg {
  position: absolute;
  width: 18px;
  height: 18px;
  pointer-events: none;
  opacity: 0.5;
}

.reg::before,
.reg::after {
  content: '';
  position: absolute;
  background: var(--color-proof);
}

.reg::before {
  top: 8px;
  left: 0;
  width: 18px;
  height: 1px;
}

.reg::after {
  left: 8px;
  top: 0;
  width: 1px;
  height: 18px;
}

.reg-tl {
  top: clamp(84px, 14vh, 150px);
  left: clamp(14px, 2vw, 28px);
}

.reg-tr {
  top: clamp(84px, 14vh, 150px);
  right: clamp(14px, 2vw, 28px);
}

.reg-bl {
  bottom: clamp(20px, 4vh, 40px);
  left: clamp(14px, 2vw, 28px);
}

.reg-br {
  bottom: clamp(20px, 4vh, 40px);
  right: clamp(14px, 2vw, 28px);
}

.hero-inner {
  position: relative;
  z-index: 1;
  max-width: 1180px;
  margin: 0 auto;
  width: 100%;
  padding: clamp(22px, 3vw, 40px);
  border-left: 2px solid var(--color-proof);
  background: var(--color-paper);
  /* 滚离首屏时整体上移并淡出，交给下面的章节 */
  transform: translateY(calc(var(--v, 0) * 70px));
  opacity: calc(1 - max(0, var(--p, 0) - 0.35) * 1.9);
}

.hero-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.08fr) minmax(0, 0.92fr);
  gap: clamp(24px, 3.6vw, 56px);
  align-items: start;
}

.hero-copy {
  min-width: 0;
}

.hero-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  margin-top: clamp(22px, 3vw, 32px);
}

.hero-primary {
  display: inline-flex;
  min-height: 44px;
  align-items: center;
  gap: 8px;
  padding: 0 18px;
  border: 1px solid var(--color-proof);
  border-radius: 3px;
  background: var(--color-proof);
  color: var(--color-paper);
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  transition: background-color 160ms ease;
}

.hero-primary:hover {
  background: color-mix(in srgb, var(--color-proof) 86%, var(--color-ink));
}

.hero-primary span {
  transition: transform 160ms ease;
}

.hero-primary:hover span {
  transform: translateX(3px);
}

.hero-secondary {
  display: inline-flex;
  min-height: 44px;
  align-items: center;
  padding: 0 14px;
  border: 1px solid var(--color-line-strong);
  border-radius: 3px;
  color: var(--color-ink-muted);
  font-size: 13px;
  transition:
    color 150ms ease,
    border-color 150ms ease;
}

.hero-secondary:hover {
  color: var(--color-proof);
  border-color: var(--color-proof);
}

.hero-note {
  margin: 13px 0 0;
  font-family: var(--font-mono);
  font-size: 10.5px;
  line-height: 1.7;
  letter-spacing: 0.01em;
  color: var(--color-ink-subtle);
}

.hero-note code {
  font-size: 10.5px;
  color: var(--color-ink-muted);
  overflow-wrap: anywhere;
}

.hero-proof {
  min-width: 0;
  padding: 14px 16px 12px;
  border: 1px solid var(--color-line);
  background: var(--color-paper-2);
}

.hero-proof-kicker {
  display: inline-flex;
  align-items: center;
  gap: 9px;
  margin: 0 0 10px;
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: var(--color-proof);
}

.hero-proof-foot {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 4px 10px;
  margin: 9px 0 0;
  padding-top: 8px;
  border-top: 1px solid var(--color-line);
  font-family: var(--font-mono);
  font-size: 10px;
  color: var(--color-ink-subtle);
}

.hero-proof-foot code {
  font-size: 10px;
  color: var(--color-ink-muted);
  overflow-wrap: anywhere;
}

.hero-proof-source {
  padding: 1px 6px;
  border: 1px solid var(--color-line-strong);
  letter-spacing: 0.06em;
  color: var(--color-ink-muted);
}

/* ---------- 第 04 章：结果表下的记录页入口 ---------- */

/* 来自首页实验的落地提示：先说清数据来源，内置示例不冒充用户数据 */
.entry-note {
  position: relative;
  z-index: 1;
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 6px 10px;
  margin: 26px 0 0;
  padding: 10px 14px;
  border-left: 2px solid var(--color-proof);
  background: var(--color-proof-soft);
  font-size: 12px;
  line-height: 1.75;
  color: var(--color-ink-muted);
}

.entry-note-tag {
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.12em;
  color: var(--color-proof);
  white-space: nowrap;
}

.entry-note code {
  font-family: var(--font-mono);
  font-size: 11px;
  color: var(--color-ink-muted);
  overflow-wrap: anywhere;
}

.sheet-bar {
  position: relative;
  z-index: 1;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px 24px;
  margin-top: 14px;
  padding: 14px 18px;
  border: 1px dashed var(--color-line-strong);
  background: var(--color-paper-3);
}

.sheet-bar-copy {
  min-width: 0;
}

.sheet-bar-title {
  margin: 0;
  font-size: 12.5px;
  font-weight: 600;
  color: var(--color-ink);
}

.sheet-bar-note {
  margin: 5px 0 0;
  max-width: 68ch;
  font-size: 11.5px;
  line-height: 1.7;
  color: var(--color-ink-subtle);
}

.sheet-open {
  display: inline-flex;
  min-height: 40px;
  align-items: center;
  padding: 0 16px;
  border: 1px solid var(--color-ink);
  border-radius: 3px;
  background: var(--color-paper);
  color: var(--color-ink);
  font-size: 12px;
  cursor: pointer;
  transition:
    color 150ms ease,
    background-color 150ms ease;
}

.sheet-open:hover {
  background: var(--color-ink);
  color: var(--color-paper);
}

/* 点“带到第 04 章”后，结果表短暂亮一下，提示该看哪里 */
.is-highlight {
  animation: result-highlight 2.4s cubic-bezier(0.2, 0.8, 0.2, 1);
}

@keyframes result-highlight {
  0%,
  100% {
    box-shadow: none;
  }

  22% {
    box-shadow: 0 0 0 3px color-mix(in srgb, var(--color-proof) 42%, transparent);
  }

  70% {
    box-shadow: 0 0 0 2px color-mix(in srgb, var(--color-proof) 22%, transparent);
  }
}

.hero-kicker {
  display: inline-flex;
  align-items: center;
  gap: 12px;
  margin: 0;
  font-family: var(--font-mono);
  font-size: 11px;
  letter-spacing: 0.22em;
  text-transform: uppercase;
  color: var(--color-proof);
  animation: fade-rise 700ms cubic-bezier(0.16, 1, 0.3, 1) both;
}

.hero-kicker-rule {
  width: 34px;
  height: 1px;
  background: currentColor;
  opacity: 0.6;
  transform-origin: left;
  animation: line-draw 900ms cubic-bezier(0.16, 1, 0.3, 1) 120ms both;
}

.hero-title {
  margin: clamp(18px, 3vw, 34px) 0 0;
  font-size: clamp(36px, 5.4vw, 76px);
  font-weight: 600;
  line-height: 1.08;
  letter-spacing: -0.04em;
  color: var(--color-ink);
}

.hero-line {
  display: block;
}

.hero-char {
  display: inline-block;
  animation: char-rise 760ms cubic-bezier(0.16, 1, 0.3, 1) both;
  animation-delay: calc(var(--i) * 46ms + 240ms);
  /* 字符揭示时字距从宽收紧到正常，像排版时逐字落位 */
  letter-spacing: 0.28em;
  opacity: 0;
  animation-name: char-rise, char-tighten;
}

@keyframes char-tighten {
  from {
    letter-spacing: 0.34em;
  }

  to {
    letter-spacing: 0;
  }
}

.hero-char.is-accent {
  font-family: var(--font-serif);
  font-weight: 500;
  color: var(--color-proof);
  letter-spacing: 0;
}

.hero-lede {
  margin: clamp(22px, 3vw, 38px) 0 0;
  max-width: 46ch;
  font-size: clamp(15px, 1.35vw, 18px);
  line-height: 1.85;
  color: var(--color-ink-muted);
  text-wrap: pretty;
  animation: fade-rise 800ms cubic-bezier(0.16, 1, 0.3, 1) 900ms both;
}

.hero-cue {
  display: inline-flex;
  align-items: center;
  gap: 12px;
  margin: clamp(26px, 4vh, 48px) 0 0;
  font-family: var(--font-mono);
  font-size: 10.5px;
  letter-spacing: 0.2em;
  text-transform: uppercase;
  color: var(--color-ink-subtle);
  animation: fade-rise 800ms cubic-bezier(0.16, 1, 0.3, 1) 1200ms both;
}

.hero-cue-line {
  position: relative;
  width: 1px;
  height: 44px;
  background: var(--color-line-strong);
  overflow: hidden;
}

.hero-cue-line::after {
  content: '';
  position: absolute;
  top: 0;
  left: 0;
  width: 1px;
  height: 40%;
  background: var(--color-proof);
  animation: cue-run 2.1s cubic-bezier(0.65, 0, 0.35, 1) infinite;
}

/* ---------- 章节 ---------- */

.latex-main {
  position: relative;
  z-index: 1;
  max-width: 1440px;
  margin: 0 auto;
  padding: 0 clamp(20px, 4vw, 56px) 64px;
  /* 正文区回到纸面：背景符号只在首屏与版心两侧可见，不穿正文 */
  background: var(--color-paper);
}

.chapter {
  position: relative;
  padding: clamp(64px, 10vh, 128px) 0;
  border-top: 1px solid var(--color-line);
  /* 锚点跳转时，让章节标题落在吸顶索引条下方，而不是被它盖住 */
  scroll-margin-top: calc(var(--nav-top) + var(--nav-height) + 8px);
}

/* 背景符号簇 */
.chapter-marks {
  position: absolute;
  inset: 0;
  pointer-events: none;
  z-index: 0;
  overflow: hidden;
}

.mark {
  position: absolute;
  color: var(--color-ink);
  opacity: 0.06;
  line-height: 1;
  /* 各自以不同速度随滚动漂移：--depth 由下面的 nth-child 给出 */
  transform: translateY(calc(var(--v, 0) * var(--depth, 40px)))
    rotate(calc(var(--v, 0) * var(--spin, 6deg)));
  /* 呼吸：接近视口中心时更清晰，远离时退成水印 */
  --glow: clamp(0, calc(1 - (var(--v, 0) * 1.4 + 0.1) * 2), 1);
  opacity: calc(0.05 + var(--glow) * 0.09);
  will-change: transform;
}

.mark :deep(.math-display-wrap) {
  margin: 0;
}

.mark:nth-child(1) {
  top: 4%;
  right: 2%;
  font-size: clamp(120px, 19vw, 260px);
  --depth: 90px;
  --spin: 5deg;
}

.mark:nth-child(2) {
  top: 34%;
  left: -3%;
  font-size: clamp(80px, 12vw, 170px);
  --depth: -60px;
  --spin: -7deg;
}

.mark:nth-child(3) {
  top: 62%;
  right: 10%;
  font-size: clamp(96px, 15vw, 210px);
  --depth: 70px;
  --spin: 4deg;
}

.mark:nth-child(4) {
  top: 82%;
  left: 6%;
  font-size: clamp(64px, 9vw, 130px);
  --depth: -40px;
  --spin: -5deg;
}

.chapter-head {
  position: relative;
  z-index: 1;
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  gap: 18px 24px;
  align-items: start;
}

.chapter-index {
  display: block;
  font-family: var(--font-serif);
  font-size: clamp(72px, 13vw, 168px);
  line-height: 0.82;
  color: var(--color-paper-3);
  /* 编号比内容走得慢一点，滚过去时有拖拽感 */
  transform: translateY(calc(var(--v, 0) * -34px));
  will-change: transform;
  /* 印刷页码浮现：接近视口中心时由纸色水印渐显为朱砂红描边字 */
  --ink-ratio: clamp(0, calc((var(--v, 0) + 0.6) / 1.2), 1);
  color: color-mix(in srgb, var(--color-proof) calc(var(--ink-ratio) * 100%), var(--color-paper-3));
  opacity: calc(0.35 + var(--ink-ratio) * 0.65);
  transition: color 300ms ease, opacity 300ms ease;
}

.dark .chapter-index {
  color: var(--color-paper-2);
}

.chapter-head-text {
  min-width: 0;
  padding-top: 6px;
}

.chapter-title {
  position: relative;
  margin: 0;
  font-size: clamp(22px, 2.8vw, 34px);
  font-weight: 600;
  line-height: 1.24;
  letter-spacing: -0.02em;
  color: var(--color-ink);
  text-wrap: balance;
  padding-bottom: 14px;
}

/* 标题下方朱砂红刻度：滚动进入时从左侧展开，像校样上的标题规线 */
.chapter-title::after {
  content: '';
  position: absolute;
  left: 0;
  bottom: 0;
  width: 64px;
  height: 2px;
  background: var(--color-proof);
  transform: scaleX(0);
  transform-origin: left;
  transition: transform 700ms cubic-bezier(0.16, 1, 0.3, 1) 160ms;
}

.chapter-head.is-revealed .chapter-title::after,
.chapter-title:hover::after {
  transform: scaleX(1);
}

.chapter-lede {
  margin-top: 12px;
  max-width: 52ch;
  font-size: clamp(14.5px, 1.15vw, 16px);
  line-height: 1.85;
  color: var(--color-ink-muted);
  text-wrap: pretty;
}

.chapter-pagenum {
  font-family: var(--font-serif);
  font-size: 15px;
  color: var(--color-ink-subtle);
  padding-top: 10px;
}

.chapter-text {
  position: relative;
  z-index: 1;
  max-width: 68ch;
  margin-top: 30px;
}

.chapter-text p {
  margin: 0;
  font-size: 15px;
  line-height: 1.92;
  color: var(--color-ink-muted);
  text-wrap: pretty;
  /* 段落错峰揭示：按顺序依次淡入，形成阅读节奏 */
  opacity: 0;
  transform: translateY(12px);
  transition:
    opacity 600ms cubic-bezier(0.16, 1, 0.3, 1) var(--reveal-delay, 0ms),
    transform 600ms cubic-bezier(0.16, 1, 0.3, 1) var(--reveal-delay, 0ms);
}

.chapter-text.is-revealed p {
  opacity: 1;
  transform: none;
}

.chapter-text.is-revealed p:nth-child(2) {
  --reveal-delay: 90ms;
}

.chapter-text.is-revealed p:nth-child(3) {
  --reveal-delay: 180ms;
}

.chapter-text.is-revealed p:nth-child(4) {
  --reveal-delay: 270ms;
}

.chapter-text.is-revealed p:nth-child(5) {
  --reveal-delay: 360ms;
}

.chapter-text p + p {
  margin-top: 14px;
}

/* 章与章错位：左右交替，形成编辑式节奏 */
.chapter.is-left .chapter-text {
  margin-right: auto;
}

.chapter.is-right .chapter-text {
  margin-left: auto;
}

.chapter-block {
  position: relative;
  z-index: 1;
  margin-top: 36px;
  max-width: 72ch;
}

.chapter.is-left .chapter-block {
  margin-right: auto;
}

.chapter.is-right .chapter-block {
  margin-left: auto;
}

/* ---------- 正文 + 侧栏：两栏并排，补上章页空着的半边 ---------- */

.chapter-split {
  position: relative;
  z-index: 1;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 28px 48px;
  margin-top: 30px;
  align-items: start;
}

.chapter-split + .chapter-split {
  margin-top: 36px;
}

.chapter-split > * {
  min-width: 0;
}

/* 间距交给栅格，正文与坑列表都从顶部起排 */
.chapter-split .chapter-text,
.chapter-split .chapter-block {
  margin-top: 0;
  max-width: 68ch;
}

.chapter-main > .chapter-block + .chapter-block {
  margin-top: 36px;
}

/* 1180px 以上才并排：正文保持自己的 68ch 行宽，侧栏吃剩下的宽度 */
@media (min-width: 1180px) {
  .chapter-split {
    grid-template-columns: minmax(0, auto) minmax(0, 1fr);
  }

  .chapter-split.is-right {
    grid-template-columns: minmax(0, 1fr) minmax(0, auto);
  }

  .chapter-split.is-right .chapter-main {
    order: 2;
  }

  .chapter-split.is-right .chapter-aside {
    order: 1;
  }
}

.chapter-checklist {
  position: relative;
  z-index: 1;
  margin-top: 38px;
  max-width: none;
}

.sub-kicker {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  margin: 0 0 14px;
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: var(--color-ink-subtle);
}

.sub-kicker-rule {
  width: 18px;
  height: 1px;
  background: var(--color-line-strong);
}

.sub-kicker-rule.is-proof {
  background: var(--color-proof);
}

.sub-kicker:has(.is-proof) {
  color: var(--color-proof);
}

.pitfall-list {
  margin: 0;
  padding: 0;
  list-style: none;
}

.pitfall-list li {
  position: relative;
  padding-left: 18px;
  font-size: 13.5px;
  line-height: 1.8;
  color: var(--color-ink-muted);
}

.pitfall-list li + li {
  margin-top: 10px;
}

.pitfall-list li::before {
  content: '';
  position: absolute;
  left: 0;
  top: 0.72em;
  width: 8px;
  height: 1px;
  background: var(--color-proof);
}

.practice-title {
  margin: 0 0 12px;
  font-size: 16px;
  font-weight: 600;
  letter-spacing: -0.01em;
  color: var(--color-ink);
}

.chapter-block p {
  margin: 0;
  font-size: 13.5px;
  line-height: 1.85;
  color: var(--color-ink-muted);
  text-wrap: pretty;
}

/* ---------- 收尾区 ---------- */

.latex-outro {
  position: relative;
  z-index: 1;
  margin-top: clamp(56px, 8vw, 104px);
  padding-top: clamp(36px, 5vw, 56px);
  border-top: 1px solid var(--color-line);
}

.outro-title {
  margin: 14px 0 24px;
  max-width: 20ch;
  font-size: clamp(26px, 3.4vw, 40px);
  font-weight: 600;
  line-height: 1.18;
  letter-spacing: -0.03em;
  color: var(--color-ink);
  text-wrap: balance;
}

.outro-list {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px 32px;
  margin: 0 0 36px;
  padding: 0;
  list-style: none;
  max-width: 68ch;
}

.outro-list li {
  display: flex;
  gap: 14px;
  align-items: baseline;
  font-size: 14px;
  line-height: 1.75;
  color: var(--color-ink-muted);
}

.outro-n {
  flex: 0 0 auto;
  font-family: var(--font-mono);
  font-size: 11px;
  color: var(--color-proof);
}

.outro-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
  padding-top: 28px;
  border-top: 1px solid var(--color-line);
}

.outro-primary {
  display: inline-flex;
  min-height: 44px;
  align-items: center;
  gap: 6px;
  padding: 0 18px;
  border-radius: 3px;
  background: var(--color-brand-solid);
  color: var(--color-paper);
  font-size: 13px;
  font-weight: 500;
  transition: background-color 160ms ease;
}

.outro-primary:hover {
  background: var(--color-brand-solid-hover);
}

.outro-primary span {
  transition: transform 160ms ease;
}

.outro-primary:hover span {
  transform: translateX(3px);
}

.outro-secondary {
  display: inline-flex;
  min-height: 44px;
  align-items: center;
  padding: 0 14px;
  border: 1px solid var(--color-line-strong);
  border-radius: 3px;
  color: var(--color-ink-muted);
  font-size: 13px;
  transition:
    color 150ms ease,
    border-color 150ms ease;
}

.outro-secondary:hover {
  color: var(--color-proof);
  border-color: var(--color-proof);
}

/* ---------- 响应式 ---------- */

@media (max-width: 1023px) {
  .proof-ruler {
    display: none;
  }

  .hero-grid {
    grid-template-columns: minmax(0, 1fr);
  }

  .hero-proof {
    order: 2;
  }
}

@media (max-width: 768px) {
  .hero {
    padding-top: 88px;
  }

  .hero-inner {
    padding: 18px 14px;
  }

  .hero-title {
    font-size: clamp(30px, 9vw, 44px);
  }

  .hero-proof {
    padding: 12px;
  }

  .sheet-bar {
    padding: 12px 14px;
  }

  .sheet-open {
    width: 100%;
    justify-content: center;
  }

  .chapter-head {
    grid-template-columns: minmax(0, 1fr);
  }

  .chapter-index {
    font-size: clamp(64px, 20vw, 104px);
  }

  .chapter-pagenum {
    display: none;
  }

  .chapter-text,
  .chapter.is-left .chapter-text,
  .chapter.is-right .chapter-text,
  .chapter-block,
  .chapter.is-left .chapter-block,
  .chapter.is-right .chapter-block {
    margin-left: 0;
    margin-right: 0;
  }

  .outro-list {
    grid-template-columns: minmax(0, 1fr);
  }
}

/* ---------- 章节索引条：两端渐隐，提示可横向滑动 ---------- */
.lsn-list {
  mask-image: linear-gradient(
    90deg,
    transparent 0,
    black 16px,
    black calc(100% - 16px),
    transparent 100%
  );
}

/* 跳到章节时给吸顶栏留出空间 */
.chapter {
  scroll-margin-top: 120px;
}

/* 正文里的行内公式与正文同色，避免被流场压暗后与正文脱节 */
.chapter-text .katex,
.chapter-block .katex {
  color: var(--color-ink);
}

/* 正文：纸色晕边，只在小字压到格子上时起作用 */
/* 光晕颜色与纸张同色，白底上不可见；只有背后有实墨格子时才把字托出来。 */
.chapter-lede,
.chapter-text > p,
.chapter-block > p,
.pitfall-list > li {
  text-shadow:
    0 0 9px var(--color-paper),
    0 0 18px var(--color-paper);
}

/* ---------- 正文：一层柔和的纸色衬底 ---------- */
/* 像素流场会穿过正文列。这里在正文背后铺一块边缘柔化的纸色，
   让阅读区回到“纸面”，同时保留周围可见的符号肌理。 */
.chapter-text,
.chapter-block {
  position: relative;
  isolation: isolate;
}

.chapter-text::before,
.chapter-block::before {
  content: '';
  position: absolute;
  /* 右扩 28px 而不是 48px：右对齐章节的衬底会从版心右缘伸出，
     超过 4vw 的内边距就会把页面撑出一条横向滚动条。 */
  inset: -22px -28px;
  z-index: -1;
  pointer-events: none;
  background: var(--color-paper);
}

.chapter.is-right .chapter-text::before,
.chapter.is-right .chapter-block::before {
  background: var(--color-paper);
}

/* ---------- 滚动驱动：章节页码随视口缓慢漂移 ---------- */
/* 用 CSS 滚动时间线（Chrome/Edge 支持），不依赖脚本；
   不支持的浏览器直接看到静态页码，不影响可读性。 */
@supports (animation-timeline: view()) {
  .chapter-index {
    animation: lp-index-drift linear both;
    animation-timeline: view();
    animation-range: entry 0% cover 40%;
  }

  .chapter-pagenum {
    animation: lp-pagenum-drift linear both;
    animation-timeline: view();
    animation-range: entry 0% cover 30%;
  }
}

@keyframes lp-index-drift {
  from {
    transform: translateY(34px);
  }

  to {
    transform: none;
  }
}

@keyframes lp-pagenum-drift {
  from {
    transform: translateY(14px);
    opacity: 0.35;
  }

  to {
    transform: none;
    opacity: 1;
  }
}

/* 移动端：衬底收进版心，页面不产生横向滚动 */
@media (max-width: 768px) {
  .chapter-text::before,
  .chapter-block::before {
    inset: -18px -14px -18px -14px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .hero-char,
  .hero-kicker,
  .hero-kicker-rule,
  .hero-lede,
  .hero-cue,
  .hero-cue-line::after,
  .chapter-index,
  .chapter-pagenum,
  .is-highlight {
    animation: none;
  }

  .hero-inner,
  .chapter-index,
  .mark {
    transform: none;
    opacity: 1;
  }

  .mark {
    opacity: 0.06;
  }

  .hero-inner {
    opacity: 1;
  }
}
</style>
