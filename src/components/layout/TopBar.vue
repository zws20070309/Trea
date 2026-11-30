<template>
  <header class="border-b border-line bg-paper">
    <div class="mx-auto flex max-w-[1440px] items-center justify-between gap-4 px-5 py-3 sm:px-8">
      <RouterLink to="/" class="flex min-h-11 items-center gap-2.5">
        <svg
          class="h-6 w-6 text-brand"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="1.6"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="M3 8.5 12 3l9 5.5v7L12 21l-9-5.5z" />
          <path d="M3 8.5 12 14l9-5.5M12 14v7" />
        </svg>
        <span class="text-[17px] font-semibold tracking-tight text-ink">白箱</span>
        <span class="hidden text-sm text-ink-subtle sm:inline">可审计的模型选择</span>
      </RouterLink>
      <div class="flex items-center gap-3 text-xs text-ink-subtle">
        <span class="rounded-full border border-line px-2.5 py-0.5">学习科研</span>
        <span class="num hidden sm:inline">v0.1.0</span>
      </div>
    </div>
  </header>
</template>
