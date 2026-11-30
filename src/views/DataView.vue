<script setup lang="ts">
import StageHeader from '@/components/layout/StageHeader.vue'
</script>

<template>
  <section>
    <StageHeader
      :step="1"
      title="数据"
      description="导入 CSV 或载入内置示例，确认每一列的类型、缺失情况与异常值。工具不会替你补齐缺失，也不会静默抽样。"
    />

    <div
      class="mt-8 rounded border border-dashed border-line-strong bg-paper-2 px-6 py-14 text-center"
    >
      <p class="text-sm text-ink-muted">数据层将在 M1 接入</p>
      <p class="mt-2 text-xs text-ink-subtle">
        CSV 编码探测（UTF-8 / GBK）· 分隔符识别 · 列类型推断 · 缺失与重复统计
      </p>
    </div>

    <RouterLink to="/" class="mt-6 inline-block text-sm text-brand hover:underline">
      返回开始
    </RouterLink>
  </section>
</template>
