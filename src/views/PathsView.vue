<script setup lang="ts">
import PathAtlas from '@/components/paths/PathAtlas.vue'
import { learningPaths } from '@/data/algorithms'

const totalStops = learningPaths.reduce((sum, route) => sum + route.steps.length, 0)
</script>

<template>
  <div class="mx-auto max-w-[1440px] px-5 py-10 sm:px-8 lg:py-14">
    <header class="path-hero">
      <div class="path-hero-top">
        <div class="min-w-0">
          <p class="path-kicker">
            <span class="path-kicker-rule" aria-hidden="true" />
            Learning paths / 学习路径
          </p>
          <h1 class="path-title">
            四条路线，<em>按任务</em>走，
            <br class="hidden sm:block" />而不是按算法名字走。
          </h1>
        </div>

        <dl class="path-stats" aria-label="路线统计">
          <div>
            <dt>路线</dt>
            <dd class="num">{{ String(learningPaths.length).padStart(2, '0') }}</dd>
          </div>
          <div>
            <dt>节点</dt>
            <dd class="num">{{ totalStops }}</dd>
          </div>
          <div>
            <dt>建议</dt>
            <dd class="path-stats-text">按顺序，可跳读</dd>
          </div>
        </dl>
      </div>

      <p class="path-intro">
        每条路线都从「你手上有什么」出发，而不是从算法名字出发。先补齐前置概念，再往里走；
        比赛里遇到具体题目，可以按索引直达任意一站。
      </p>
    </header>

    <PathAtlas class="mt-9" />
  </div>
</template>

<style scoped>
.path-hero {
  position: relative;
  padding-bottom: 26px;
  border-bottom: 1px solid var(--color-line);
}

.path-hero-top {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 40px;
}

.path-kicker {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.18em;
  text-transform: uppercase;
  color: var(--color-brand);
}

.path-kicker-rule {
  width: 26px;
  height: 1px;
  background: var(--color-brand);
  opacity: 0.65;
}

.path-title {
  margin-top: 14px;
  max-width: 22ch;
  font-size: clamp(30px, 3.6vw, 46px);
  font-weight: 600;
  line-height: 1.14;
  letter-spacing: -0.03em;
  color: var(--color-ink);
  text-wrap: balance;
}

.path-title em {
  font-family: var(--font-serif);
  font-style: normal;
  font-weight: 500;
  color: var(--color-brand);
  letter-spacing: 0;
}

.path-stats {
  display: flex;
  flex: none;
  gap: 30px;
  padding-bottom: 4px;
}

.path-stats dt {
  font-size: 9px;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: var(--color-ink-subtle);
}

.path-stats dd {
  margin-top: 5px;
  font-family: var(--font-serif);
  font-size: 26px;
  line-height: 1;
  color: var(--color-ink);
}

.path-stats dd.path-stats-text {
  font-family: var(--font-sans);
  font-size: 12px;
  line-height: 1.4;
  color: var(--color-ink-muted);
  white-space: nowrap;
}

.path-intro {
  margin-top: 18px;
  max-width: 72ch;
  font-size: 14.5px;
  line-height: 1.8;
  color: var(--color-ink-muted);
  text-wrap: pretty;
}

@media (max-width: 899px) {
  .path-hero-top {
    flex-direction: column;
    align-items: flex-start;
    gap: 20px;
  }

  .path-stats {
    gap: 24px;
  }

  .path-title {
    max-width: none;
  }
}

@media (max-width: 560px) {
  .path-stats {
    gap: 20px;
  }

  .path-stats dd {
    font-size: 22px;
  }

  .path-intro {
    font-size: 13.5px;
  }
}
</style>
