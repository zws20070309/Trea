<script setup lang="ts">
import StageHeader from '@/components/layout/StageHeader.vue'

const items = [
  { name: '结果表', desc: 'Markdown 与 LaTeX（booktabs），可直接贴进论文。' },
  { name: '一句话结论', desc: '严谨 / 简洁 / 口语三档语气，含检验名与效应大小。' },
  { name: '方法段落', desc: '协议、检验、α、δ、聚合口径，以及四条局限声明。' },
  { name: '复现包', desc: 'manifest、折索引、预测值、指标表，附纯标准库 evaluate.py。' },
]
</script>

<template>
  <section>
    <StageHeader
      :step="5"
      title="导出"
      description="导出的不是一张截图，而是一份能被别人独立复算的材料。evaluate.py 只重算指标，不重跑模型。"
    />

    <div class="mt-8 grid gap-px overflow-hidden rounded border border-line bg-line sm:grid-cols-2">
      <div v-for="item in items" :key="item.name" class="bg-paper p-5">
        <h2 class="text-sm font-medium">{{ item.name }}</h2>
        <p class="mt-1.5 text-[13px] leading-relaxed text-ink-muted">{{ item.desc }}</p>
      </div>
    </div>

    <p class="mt-6 text-xs text-ink-subtle">导出功能将在 M6 接入。</p>
    <RouterLink to="/" class="mt-6 inline-block text-sm text-brand hover:underline">
      返回开始
    </RouterLink>
  </section>
</template>
