<script setup lang="ts">
import StageHeader from '@/components/layout/StageHeader.vue'
</script>

<template>
  <section>
    <StageHeader
      :step="2"
      title="目标"
      description="先说清楚你要预测还是解释、更怕大错还是常错。同一个数据集，换个损失函数，最优模型就可能换人。"
    />

    <div class="mt-8 grid gap-4 sm:grid-cols-2">
      <div class="rounded border border-line p-5">
        <h2 class="text-sm font-medium">指定了时间列</h2>
        <p class="mt-2 text-[13px] leading-relaxed text-ink-muted">
          锁定<strong class="font-medium text-ink">预测模式</strong>：滚动原点、一步预测、扩展窗口，模型池切为时序模型。
        </p>
      </div>
      <div class="rounded border border-line p-5">
        <h2 class="text-sm font-medium">没有时间列</h2>
        <p class="mt-2 text-[13px] leading-relaxed text-ink-muted">
          锁定<strong class="font-medium text-ink">解释模式</strong>：重复 K 折交叉验证，模型池切为回归模型。
        </p>
      </div>
    </div>

    <p class="mt-6 text-xs text-ink-subtle">损失函数、验证协议与实用等价阈值将在 M4 接入。</p>
    <RouterLink to="/" class="mt-6 inline-block text-sm text-brand hover:underline">
      返回开始
    </RouterLink>
  </section>
</template>
