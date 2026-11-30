<script setup lang="ts">
defineProps<{
  step: number
  title: string
  description: string
}>()
</script>

<template>
  <header class="border-b border-line pb-6">
    <p class="num text-xs tracking-wide text-ink-subtle">第 {{ step }} 步 / 共 5 步</p>
    <h1 class="mt-1.5 text-2xl font-semibold tracking-tight text-ink sm:text-[26px]">
      {{ title }}
    </h1>
    <p class="mt-2 max-w-[62ch] text-[15px] text-ink-muted">{{ description }}</p>
  </header>
</template>
