<script setup lang="ts">
import { RouterView, useRoute } from 'vue-router'
import SkipLink from './SkipLink.vue'
import TopBar from './TopBar.vue'
import StepRail from './StepRail.vue'

const route = useRoute()
</script>

<template>
  <SkipLink />
  <div class="flex min-h-dvh flex-col bg-paper">
    <TopBar />
    <div class="mx-auto flex w-full max-w-[1440px] flex-1 flex-col lg:flex-row">
      <StepRail v-if="route.path !== '/'" />
      <main
        id="main"
        tabindex="-1"
        class="min-w-0 flex-1 px-5 pt-6 pb-20 sm:px-8 lg:px-12 lg:pt-10"
      >
        <div class="mx-auto w-full max-w-[1100px]">
          <RouterView />
        </div>
      </main>
    </div>
  </div>
</template>
