<script setup lang="ts">
import { useRouter } from 'vue-router'
import { samples } from '@/data/samples'
import { useDataStore } from '@/stores/data'

const router = useRouter()
const data = useDataStore()

const models = [
  {
    name: '线性回归',
    en: 'OLS',
    assumption: '每个特征的影响可以相加',
    good: '样本少也稳，系数能直接解释',
    bad: '真实关系弯曲时，会系统性地偏',
  },
  {
    name: 'k 近邻',
    en: 'kNN',
    assumption: '相似的样本，答案也相似',
    good: '不预设函数形状',
    bad: '高维失效，样本少了就靠不住',
  },
  {
    name: '回归树',
    en: 'CART',
    assumption: '答案可以按阈值一段段切开',
    good: '自动捕捉交互与非线性',
    bad: '换个样本就换棵树，外推很差',
  },
]

const highlights = [
  {
    title: '分歧地图',
    text: '不只比总分，还指出三条预测线在哪几行分叉、为什么分叉。',
  },
  {
    title: '敢说不知道',
    text: '证据不够时明确输出「无法区分」，并给出三条可执行的下一步。',
  },
  {
    title: '假设一变，结论还成立吗',
    text: '切换损失函数与离群点处理，看结论翻不翻转——这就是灵敏度分析。',
  },
]

function scrollToAssumptions(): void {
  document.getElementById('assumptions-title')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

function startSample(id: string): void {
  data.loadSample(id)
  void router.push('/data')
}
</script>

<template>
  <div>
    <section class="pt-2">
      <p class="text-xs tracking-[0.12em] text-ink-subtle uppercase">学习科研 · 模型判定</p>
      <h1 class="mt-3 text-[32px] leading-[1.18] font-semibold tracking-tight sm:text-[42px]">
        三个答案，<br class="sm:hidden" />到底该信哪个。
      </h1>
      <p class="mt-4 max-w-[62ch] text-[16px] text-ink-muted">
        同一份数据，三个模型给出三个答案。白箱不替你选「最准」的，它告诉你：在你的损失函数和验证协议下，哪个结论站得住，哪个只是噪声——并且能直接写进论文。
      </p>
      <div class="mt-7 flex flex-wrap items-center gap-3">
        <RouterLink
          to="/data"
          class="inline-flex min-h-11 items-center justify-center rounded bg-brand px-5 py-2.5 text-sm font-medium text-white transition-colors duration-150 hover:bg-brand-hover"
        >
          开始：导入数据
        </RouterLink>
        <button
          type="button"
          class="inline-flex min-h-11 items-center justify-center rounded border border-line-strong px-5 py-2.5 text-sm text-ink transition-colors duration-150 hover:bg-paper-2"
          @click="scrollToAssumptions"
        >
          先看三个模型的假设
        </button>
      </div>

      <div class="mt-7">
        <p class="text-xs text-ink-subtle">没有现成数据？直接用内置示例跑一遍：</p>
        <div class="mt-2.5 grid gap-2 sm:grid-cols-3">
          <button
            v-for="sample in samples"
            :key="sample.id"
            type="button"
            class="cursor-pointer rounded border border-line bg-paper p-3 text-left transition-colors duration-150 hover:border-brand hover:bg-brand-soft"
            @click="startSample(sample.id)"
          >
            <span class="block text-sm font-medium text-ink">{{ sample.name }}</span>
            <span class="mt-1 block text-xs leading-relaxed text-ink-muted">
              {{ sample.description }}
            </span>
          </button>
        </div>
      </div>
    </section>

    <section class="mt-14" aria-labelledby="assumptions-title">
      <div class="flex items-baseline justify-between gap-4">
        <h2 id="assumptions-title" class="text-lg font-semibold tracking-tight">分歧从哪来</h2>
        <p class="text-xs text-ink-subtle">不是数据有歧义，是假设不同</p>
      </div>
      <div class="mt-4 grid gap-px overflow-hidden rounded border border-line bg-line sm:grid-cols-3">
        <article v-for="m in models" :key="m.en" class="bg-paper p-5">
          <div class="flex items-baseline gap-2">
            <h3 class="text-[15px] font-medium text-ink">{{ m.name }}</h3>
            <span class="num text-[11px] text-ink-subtle">{{ m.en }}</span>
          </div>
          <p class="mt-3 text-sm text-ink">{{ m.assumption }}</p>
          <dl class="mt-4 space-y-2 text-[13px] leading-relaxed">
            <div class="flex gap-2">
              <dt class="shrink-0 text-win">强</dt>
              <dd class="text-ink-muted">{{ m.good }}</dd>
            </div>
            <div class="flex gap-2">
              <dt class="shrink-0 text-equiv">弱</dt>
              <dd class="text-ink-muted">{{ m.bad }}</dd>
            </div>
          </dl>
        </article>
      </div>
    </section>

    <section class="mt-14" aria-labelledby="highlights-title">
      <h2 id="highlights-title" class="text-lg font-semibold tracking-tight">它多做三件事</h2>
      <div class="mt-4 grid gap-4 sm:grid-cols-3">
        <div v-for="(h, i) in highlights" :key="h.title" class="rounded border border-line p-5">
          <p class="num text-xs text-ink-subtle">0{{ i + 1 }}</p>
          <h3 class="mt-2 text-[15px] font-medium">{{ h.title }}</h3>
          <p class="mt-1.5 text-[13px] leading-relaxed text-ink-muted">{{ h.text }}</p>
        </div>
      </div>
    </section>

    <p class="mt-12 border-t border-line pt-5 text-xs text-ink-subtle">
      v0.1.0：数据、模型、判定、导出全链路可用。内置三份示例数据，全部计算在本机完成，不上传任何数据。
    </p>
  </div>
</template>
