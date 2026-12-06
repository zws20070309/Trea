<script setup lang="ts">
import { computed, ref } from 'vue'
import { RouterView, useRoute, useRouter } from 'vue-router'
import SkipLink from './SkipLink.vue'
import SiteHeader from './SiteHeader.vue'
import SiteFooter from './SiteFooter.vue'
import StepRail from './StepRail.vue'

const route = useRoute()
const router = useRouter()
const isLab = computed(() => route.meta.lab === true)

/** 懒加载的页面要等分片到位才开始切换：这段时间给一条顶部细线，别让点击看起来没反应 */
const navigating = ref(false)
router.beforeEach(() => {
  navigating.value = true
})
router.afterEach(() => {
  navigating.value = false
})
router.onError(() => {
  navigating.value = false
})
</script>

<template>
  <SkipLink />
  <div class="nav-progress" :class="{ 'is-active': navigating }" aria-hidden="true" />

  <div class="flex min-h-dvh flex-col bg-paper">
    <SiteHeader />

    <div v-if="isLab" class="flex w-full flex-1 flex-col lg:flex-row">
      <div class="lg:w-60 lg:shrink-0 lg:border-r lg:border-line">
        <StepRail />
      </div>
      <main
        id="main"
        tabindex="-1"
        class="min-w-0 flex-1 px-5 pt-6 pb-20 sm:px-8 lg:px-10 lg:pt-10"
      >
        <div class="w-full max-w-[1440px]">
          <RouterView v-slot="{ Component, route }">
            <div :key="route.path" class="page-enter">
              <component :is="Component" />
            </div>
          </RouterView>
        </div>
      </main>
    </div>

    <main v-else id="main" tabindex="-1" class="flex-1">
      <RouterView v-slot="{ Component, route }">
        <div :key="route.path" class="page-enter">
          <component :is="Component" />
        </div>
      </RouterView>
    </main>

    <SiteFooter />
  </div>
</template>

<style scoped>
.nav-progress {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  z-index: 60;
  height: 2px;
  background: var(--color-brand);
  transform: scaleX(0);
  transform-origin: left center;
  opacity: 0;
  /* 收线要快；出线延迟 120ms，瞬时完成的跳转不会闪一下 */
  transition:
    transform 200ms ease,
    opacity 240ms ease;
}

.nav-progress.is-active {
  transform: scaleX(0.85);
  opacity: 1;
  transition:
    transform 420ms cubic-bezier(0.2, 0.8, 0.2, 1) 120ms,
    opacity 160ms ease 120ms;
}

@media (prefers-reduced-motion: reduce) {
  .nav-progress {
    display: none;
  }
}
</style>
