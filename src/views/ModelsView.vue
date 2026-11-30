<script setup lang="ts">
import StageHeader from '@/components/layout/StageHeader.vue'

const pools = [
  {
    mode: '解释（回归）',
    count: '4 选 2–4',
    items: ['线性回归 OLS', '岭回归 Ridge', 'k 近邻 kNN', '回归树 CART'],
  },
  {
    mode: '预测（时序）',
    count: '5 选 2–5',
    items: ['Naive 末值', 'Mean 均值', 'Drift 漂移', 'Holt 趋势', 'OLS 趋势'],
  },
]
</script>

<template>
  <section>
    <StageHeader
      :step="3"
      title="模型"
      description="候选模型只能从当前模式的模型池里选，默认三个。少于三个看不出分歧，多于六个读者抓不住重点。"
    />

    <div class="mt-8 grid gap-4 sm:grid-cols-2">
      <div v-for="p in pools" :key="p.mode" class="rounded border border-line p-5">
        <div class="flex items-baseline justify-between gap-3">
          <h2 class="text-sm font-medium">{{ p.mode }}</h2>
          <span class="num text-xs text-ink-subtle">{{ p.count }}</span>
        </div>
        <ul class="mt-3 space-y-1.5">
          <li v-for="item in p.items" :key="item" class="text-[13px] text-ink-muted">
            {{ item }}
          </li>
        </ul>
      </div>
    </div>

    <p class="mt-6 text-xs text-ink-subtle">模型选择与超参搜索将在 M2 / M3 接入。</p>
    <RouterLink to="/" class="mt-6 inline-block text-sm text-brand hover:underline">
      返回开始
    </RouterLink>
  </section>
</template>
