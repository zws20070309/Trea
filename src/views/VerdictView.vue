<script setup lang="ts">
import StageHeader from '@/components/layout/StageHeader.vue'

const states = [
  {
    label: '明确胜出',
    color: 'text-win',
    border: 'border-win',
    text: '最优模型经 Holm 校正后显著优于所有对手，且相对优势超过实用等价阈值。',
  },
  {
    label: '实用等价',
    color: 'text-equiv',
    border: 'border-equiv',
    text: '统计上可分，但差距小于阈值。若必须选，选更简单的那个。',
  },
  {
    label: '无法区分',
    color: 'text-unknown',
    border: 'border-unknown',
    text: '以当前样本量分不出高下。给出可信集合、所需样本量与组合预测的参考值。',
  },
]
</script>

<template>
  <section>
    <StageHeader
      :step="4"
      title="结论"
      description="这是唯一允许下判断的一页。结论只有三种，且必须附上证据：检验名、校正方式、效应大小。"
    />

    <div class="mt-8 space-y-3">
      <div v-for="s in states" :key="s.label" class="flex gap-4 rounded border border-line p-5">
        <span
          class="h-fit shrink-0 rounded-full border px-2.5 py-0.5 text-xs font-medium"
          :class="[s.color, s.border]"
        >
          {{ s.label }}
        </span>
        <p class="text-[13px] leading-relaxed text-ink-muted">{{ s.text }}</p>
      </div>
    </div>

    <p class="mt-6 text-xs text-ink-subtle">判定逻辑、解释规则与分歧地图将在 M4 / M5 接入。</p>
    <RouterLink to="/" class="mt-6 inline-block text-sm text-brand hover:underline">
      返回开始
    </RouterLink>
  </section>
</template>
