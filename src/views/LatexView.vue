<script setup lang="ts">
import { RouterLink } from 'vue-router'

const chapters = [
  {
    index: '01',
    title: '从零搭一份论文骨架',
    note: 'documentclass、宏包、章节、页边距，先让文档能编译，再谈好看。',
  },
  {
    index: '02',
    title: '公式、编号与多行对齐',
    note: 'align / cases / matrix 的常见坑，以及为什么公式总在页面边缘断行。',
  },
  {
    index: '03',
    title: '三线表、图与子图',
    note: 'booktabs 三线表、caption 位置、subfigure 并排，以及图表编号联动。',
  },
  {
    index: '04',
    title: '参考文献与投稿模板',
    note: 'BibTeX、GB/T 7714 与美赛模板的差异，交稿前必须检查的几件事。',
  },
]

const sample = String.raw`\documentclass[12pt]{article}
\usepackage{amsmath, booktabs}
\begin{document}
\begin{equation}
  \min_{x \in \mathbb{R}^n} f(x)
  = \sum_{i=1}^{n}\left(x_i^2 - 10\cos(2\pi x_i) + 10\right)
\end{equation}
\end{document}`
</script>

<template>
  <div class="mx-auto max-w-[1100px] px-5 py-12 sm:px-8 lg:py-16">
    <p class="inline-flex items-center gap-2.5 font-mono text-[10px] tracking-[0.18em] text-brand uppercase">
      <span class="h-px w-6 bg-current opacity-60" aria-hidden="true" />
      LaTeX / 排版课
    </p>
    <h1 class="mt-4 max-w-[22ch] text-[32px] leading-[1.12] font-semibold tracking-[-0.03em] text-balance sm:text-[42px]">
      把公式排对，<em class="font-serif font-medium text-brand not-italic">比写对更重要。</em>
    </h1>
    <p class="mt-4 max-w-[68ch] text-[15px] leading-[1.85] text-pretty text-ink-muted">
      这里会放一套面向数学建模论文的 LaTeX 最小教程：从第一份能编译的文档，到公式、三线表、
      图表、参考文献和投稿模板。现在先把入口和目录搭好，内容随后补。
    </p>

    <div class="mt-8 grid gap-5 lg:grid-cols-[0.95fr_1.05fr]">
      <div class="overflow-hidden rounded border border-line bg-paper-2">
        <div class="flex items-center justify-between border-b border-line px-4 py-2.5">
          <span class="font-mono text-[10px] tracking-[0.12em] text-ink-subtle uppercase">main.tex</span>
          <span class="rounded-full border border-line-strong px-2 py-0.5 font-mono text-[9px] tracking-[0.08em] text-ink-subtle">
            示例
          </span>
        </div>
        <pre class="overflow-x-auto p-4 font-mono text-[11.5px] leading-[1.75] text-ink-muted"><code>{{ sample }}</code></pre>
      </div>

      <div class="rounded border border-line bg-paper p-5">
        <p class="font-mono text-[10px] tracking-[0.16em] text-ink-subtle uppercase">Syllabus</p>
        <ul class="mt-3 divide-y divide-line">
          <li v-for="chapter in chapters" :key="chapter.index" class="flex gap-4 py-3">
            <span class="num pt-0.5 font-mono text-[11px] text-ink-subtle">{{ chapter.index }}</span>
            <div class="min-w-0">
              <p class="flex flex-wrap items-baseline gap-x-2 text-[14px] font-medium text-ink">
                {{ chapter.title }}
                <span class="rounded-full border border-line-strong px-1.5 py-px font-mono text-[9px] font-normal tracking-[0.06em] text-ink-subtle">
                  筹备中
                </span>
              </p>
              <p class="mt-1 text-[12.5px] leading-relaxed text-ink-muted">{{ chapter.note }}</p>
            </div>
          </li>
        </ul>
      </div>
    </div>

    <div class="mt-8 flex flex-wrap items-center gap-3 border-t border-line pt-6">
      <RouterLink
        to="/about"
        class="inline-flex min-h-10 items-center gap-1 rounded border border-line-strong px-4 text-sm text-ink transition-colors hover:bg-paper-2"
      >
        返回作品介绍
      </RouterLink>
      <RouterLink to="/algorithms" class="text-sm text-brand hover:underline">
        先去算法图鉴看看 →
      </RouterLink>
    </div>
  </div>
</template>
