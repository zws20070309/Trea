<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { algorithms } from '@/data/algorithms'
import ThemeToggle from './ThemeToggle.vue'

const route = useRoute()
const open = ref(false)
const isLab = computed(() => route.path.startsWith('/lab'))

const links = [
  { to: '/algorithms', label: '算法图鉴', match: '/algorithms' },
  { to: '/paths', label: '学习路径', match: '/paths' },
  { to: '/lab/data', label: '对比实验室', match: '/lab' },
  { to: '/latex', label: 'LaTeX 排版课', match: '/latex' },
]

watch(
  () => route.fullPath,
  () => {
    open.value = false
  },
)
</script>

<template>
  <header class="sticky top-0 z-30 border-b border-line bg-paper">
    <div
      class="flex items-center justify-between gap-4 px-5 py-3 sm:px-8"
      :class="isLab ? 'w-full' : 'mx-auto w-full max-w-[1440px]'"
    >
      <RouterLink
        to="/"
        class="group flex min-h-11 items-center gap-2.5"
        aria-label="白箱 · 数学建模算法图鉴，回到首页"
        title="回到首页"
      >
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
        <span class="site-brand-sub hidden text-sm text-ink-subtle lg:inline">数学建模算法图鉴</span>
        <span
          class="site-brand-pill hidden items-center gap-1 rounded-full border border-line px-2 py-0.5 text-[10px] text-ink-subtle transition-colors duration-150 group-hover:border-brand/40 group-hover:text-brand lg:inline-flex"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" class="h-3 w-3" aria-hidden="true">
            <path d="M3 10.5 12 3l9 7.5V21H3z" stroke-linejoin="round" />
            <path d="M9 21v-6h6v6" stroke-linejoin="round" />
          </svg>
          首页
        </span>
      </RouterLink>

      <nav aria-label="主导航" class="hidden items-center gap-1 md:flex">
        <RouterLink
          v-for="link in links"
          :key="link.to"
          :to="link.to"
          class="site-nav-link inline-flex min-h-11 items-center rounded px-3 text-sm transition-colors duration-150"
          :aria-current="route.path.startsWith(link.match) ? 'page' : undefined"
          :class="
            route.path.startsWith(link.match)
              ? 'font-medium text-brand'
              : 'text-ink-muted hover:bg-paper-2 hover:text-ink'
          "
        >
          {{ link.label }}
        </RouterLink>
        <span class="site-nav-count num ml-2 rounded-full border border-line px-2.5 py-0.5 text-[11px] text-ink-subtle">
          {{ algorithms.length }} 个算法
        </span>
      </nav>

      <div class="flex items-center gap-1">
        <RouterLink
          to="/about"
          class="inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded px-2 text-sm transition-colors duration-150"
          :class="
            route.path === '/about'
              ? 'font-medium text-brand'
              : 'text-ink-muted hover:bg-paper-2 hover:text-ink'
          "
          aria-label="关于作品"
          title="关于作品"
        >
          <svg
            class="h-4 w-4"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.6"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v18H6.5A2.5 2.5 0 0 1 4 18.5z" />
            <path d="M4 17.5A2.5 2.5 0 0 1 6.5 15H20" />
          </svg>
          <span class="hidden sm:inline">关于作品</span>
        </RouterLink>
        <ThemeToggle />
        <button
          type="button"
          class="inline-flex min-h-11 min-w-11 items-center justify-center rounded border border-line-strong md:hidden"
          :aria-expanded="open"
          aria-controls="mobile-nav"
          @click="open = !open"
        >
          <span class="sr-only">{{ open ? '关闭导航' : '打开导航' }}</span>
          <svg class="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">
            <path v-if="!open" d="M4 7h16M4 12h16M4 17h16" stroke-linecap="round" />
            <path v-else d="M6 6l12 12M18 6L6 18" stroke-linecap="round" />
          </svg>
        </button>
      </div>
    </div>

    <nav
      v-if="open"
      id="mobile-nav"
      aria-label="主导航"
      class="border-t border-line bg-paper px-5 pb-4 md:hidden"
    >
      <RouterLink
        v-for="link in links"
        :key="link.to"
        :to="link.to"
        class="flex min-h-11 items-center border-b border-line text-sm"
        :class="route.path.startsWith(link.match) ? 'font-medium text-brand' : 'text-ink-muted'"
      >
        {{ link.label }}
      </RouterLink>
      <RouterLink
        to="/about"
        class="flex min-h-11 items-center border-b border-line text-sm"
        :class="route.path === '/about' ? 'font-medium text-brand' : 'text-ink-muted'"
      >
        关于作品
      </RouterLink>
      <p class="num pt-3 text-xs text-ink-subtle">{{ algorithms.length }} 个算法 · 全部可视化</p>
    </nav>
  </header>
</template>

<style scoped>
.site-nav-link {
  position: relative;
  /* 四个入口后不再允许折行：词与词必须留在同一行 */
  white-space: nowrap;
}

.site-nav-link::after {
  content: '';
  position: absolute;
  left: 12px;
  right: 12px;
  bottom: 5px;
  height: 1px;
  background: var(--color-brand);
  transform: scaleX(0);
  transform-origin: left;
  transition: transform 160ms cubic-bezier(0.2, 0.8, 0.2, 1);
}

.site-nav-link:hover::after,
.site-nav-link[aria-current='page']::after {
  transform: scaleX(1);
}

/* 中等宽度先收间距、再收起装饰性计数，优先保住四个导航文字 */
@media (max-width: 1240px) {
  .site-nav-link {
    padding-left: 9px;
    padding-right: 9px;
  }

  .site-nav-count {
    display: none;
  }
}

@media (max-width: 900px) {
  .site-nav-link {
    padding-left: 6px;
    padding-right: 6px;
    font-size: 13px;
  }
}
</style>
