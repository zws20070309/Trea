<script setup lang="ts">
function skip(event: MouseEvent): void {
  const main = document.getElementById('main')
  if (!main) return
  // hash 路由下 href="#main" 会被当成 /main 路由，必须阻止默认跳转
  event.preventDefault()
  main.focus()
  main.scrollIntoView({ block: 'start' })
}
</script>

<template>
  <a
    href="#main"
    class="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded focus:bg-brand-solid focus:px-4 focus:py-2 focus:text-sm focus:text-white"
    @click="skip"
  >
    跳到主要内容
  </a>
</template>
