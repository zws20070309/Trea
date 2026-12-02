<script setup lang="ts">
import { RouterLink } from 'vue-router'
</script>

<template>
  <div class="mx-auto max-w-[1440px] px-5 py-10 sm:px-8 lg:py-14">
    <header class="about-hero">
      <p class="about-kicker">
        <span class="about-kicker-rule" aria-hidden="true" />
        About / 关于作品
      </p>
      <h1 class="about-title">
        白箱，<em>把算法的黑箱拆开。</em>
      </h1>
      <p class="about-lede">
        一份面向数学建模学习者的算法图鉴：25 个常用算法，每一个都能播放、单步、调参数。
        公式、伪代码和动画使用同一份算法状态，再告诉你它什么时候会骗你。
      </p>
    </header>

    <div class="about-body">
      <article class="about-copy">
        <section>
          <h2>为什么做这件事</h2>
          <p>
            数学建模里最难的往往不是「找不到代码」，而是「不知道算法在做什么，也不知道它什么时候会失效」。
            很多资料把公式、实现和可视化拆成三份，学习者只能靠想象把它们拼起来。
          </p>
          <p>
            白箱把这三件事放回同一个页面：左边是可播放的 Canvas，右边是参数、指标与伪代码；
            动画不是预录视频，暂停、单步、重置、倍速都作用在真实的算法状态上。
          </p>
        </section>

        <section>
          <h2>里面有什么</h2>
          <p>
            25 个算法按任务分成 7 类，覆盖优化与搜索、评价与决策、预测与拟合、分类与聚类、
            图论与网络、仿真与随机、数据处理。每条学习路径从「你手上有什么」出发，而不是从算法名字出发。
          </p>
          <p>
            每个算法都写了适用与不适用、常见坑、复杂度与相关算法；对比实验室则用来回答另一个问题：
            同一份数据，几个模型到底该信哪个。
          </p>
        </section>

        <section>
          <h2>数据在哪里</h2>
          <p>
            没有后端、没有账号、没有第三方统计。CSV 与计算结果只在浏览器内处理；对比实验室的草稿
            写入本机 IndexedDB，刷新可以恢复，点「换一份数据」就会清除。
          </p>
        </section>

        <p class="about-note">
          这是作品介绍入口的第一版。更完整的作品叙事、截图与视觉设计会在后续补充。
        </p>
      </article>

      <aside class="about-aside" aria-label="作品速览">
        <span class="about-mark" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="0.7" stroke-linecap="round" stroke-linejoin="round">
            <path d="M3 8.5 12 3l9 5.5v7L12 21l-9-5.5z" />
            <path d="M3 8.5 12 14l9-5.5M12 14v7" />
          </svg>
        </span>

        <p class="about-aside-kicker">At a glance</p>
        <dl class="about-stats">
          <div>
            <dt>算法</dt>
            <dd class="num">25</dd>
          </div>
          <div>
            <dt>分类</dt>
            <dd class="num">07</dd>
          </div>
          <div>
            <dt>路线</dt>
            <dd class="num">04</dd>
          </div>
          <div>
            <dt>后端</dt>
            <dd class="num">00</dd>
          </div>
        </dl>

        <div class="about-actions">
          <RouterLink to="/algorithms" class="about-primary text-white">
            从算法图鉴开始
            <span aria-hidden="true">→</span>
          </RouterLink>
          <RouterLink to="/" class="about-secondary">回到首页</RouterLink>
        </div>
      </aside>
    </div>
  </div>
</template>

<style scoped>
.about-hero {
  max-width: 72ch;
  padding-bottom: 28px;
  border-bottom: 1px solid var(--color-line);
}

.about-kicker {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.18em;
  text-transform: uppercase;
  color: var(--color-brand);
}

.about-kicker-rule {
  width: 26px;
  height: 1px;
  background: var(--color-brand);
  opacity: 0.65;
}

.about-title {
  margin-top: 14px;
  font-size: clamp(32px, 4.2vw, 52px);
  font-weight: 600;
  line-height: 1.12;
  letter-spacing: -0.03em;
  color: var(--color-ink);
  text-wrap: balance;
}

.about-title em {
  font-family: var(--font-serif);
  font-style: normal;
  font-weight: 500;
  color: var(--color-brand);
  letter-spacing: 0;
}

.about-lede {
  margin-top: 18px;
  font-size: 15px;
  line-height: 1.8;
  color: var(--color-ink-muted);
  text-wrap: pretty;
}

.about-body {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 300px;
  gap: 64px;
  align-items: start;
  margin-top: 36px;
}

.about-copy {
  max-width: 72ch;
}

.about-copy section + section {
  margin-top: 28px;
}

.about-copy h2 {
  font-size: 15px;
  font-weight: 600;
  letter-spacing: -0.01em;
  color: var(--color-ink);
}

.about-copy p {
  margin-top: 8px;
  font-size: 14px;
  line-height: 1.85;
  color: var(--color-ink-muted);
  text-wrap: pretty;
}

.about-note {
  margin-top: 30px;
  padding-top: 16px;
  border-top: 1px dashed var(--color-line-strong);
  font-size: 12px !important;
  color: var(--color-ink-subtle) !important;
}

.about-aside {
  position: sticky;
  top: 96px;
  border: 1px solid var(--color-line);
  background: var(--color-paper);
  padding: 20px;
}

.about-mark {
  display: block;
  width: 72px;
  height: 72px;
  color: var(--color-brand);
  opacity: 0.16;
}

.about-mark svg {
  display: block;
  width: 100%;
  height: 100%;
}

.about-aside-kicker {
  margin-top: 14px;
  font-family: var(--font-mono);
  font-size: 9px;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: var(--color-ink-subtle);
}

.about-stats {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 18px 20px;
  margin-top: 16px;
  padding-top: 16px;
  border-top: 1px solid var(--color-line);
}

.about-stats dt {
  font-size: 9px;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: var(--color-ink-subtle);
}

.about-stats dd {
  margin-top: 4px;
  font-family: var(--font-serif);
  font-size: 26px;
  line-height: 1;
  color: var(--color-ink);
}

.about-actions {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-top: 22px;
  padding-top: 16px;
  border-top: 1px solid var(--color-line);
}

.about-primary {
  display: inline-flex;
  min-height: 44px;
  align-items: center;
  justify-content: center;
  gap: 6px;
  border-radius: 3px;
  background: var(--color-brand-solid);
  padding: 0 14px;
  font-size: 12px;
  font-weight: 500;
  transition: background-color 160ms ease;
}

.about-primary:hover {
  background: var(--color-brand-solid-hover);
}

.about-primary span {
  transition: transform 160ms ease;
}

.about-primary:hover span {
  transform: translateX(3px);
}

.about-secondary {
  display: inline-flex;
  min-height: 36px;
  align-items: center;
  justify-content: center;
  font-size: 12px;
  color: var(--color-ink-muted);
}

.about-secondary:hover {
  color: var(--color-brand);
}

@media (max-width: 1023px) {
  .about-body {
    grid-template-columns: minmax(0, 1fr);
    gap: 32px;
  }

  .about-aside {
    position: static;
    max-width: 420px;
  }
}

@media (max-width: 560px) {
  .about-title {
    font-size: 30px;
  }

  .about-lede {
    font-size: 14px;
  }

  .about-copy p {
    font-size: 13.5px;
  }

  .about-aside {
    max-width: none;
  }
}
</style>
