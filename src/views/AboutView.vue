<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import FolderStack from '@/components/about/FolderStack.vue'
import InkRidges from '@/components/about/InkRidges.vue'
import NumberTicker from '@/components/about/NumberTicker.vue'

const seed = ref(7)
const sunColor = ref('')

function syncSunColor(): void {
  sunColor.value = getComputedStyle(document.documentElement)
    .getPropertyValue('--color-sun')
    .trim()
}

function changeRidge(): void {
  seed.value = 7 + Math.floor(Math.random() * 40)
}

onMounted(() => {
  syncSunColor()
  window.addEventListener('whitebox:theme', syncSunColor)
})

onBeforeUnmount(() => {
  window.removeEventListener('whitebox:theme', syncSunColor)
})
</script>

<template>
  <div class="about-page">
    <InkRidges
      :layers="4"
      :seed="seed"
      :horizon="0.62"
      :mist="0.6"
      :drift="0.05"
      :parallax="0.03"
      :paint-in="2600"
      :sun="true"
      :sun-color="sunColor"
      :scroll-depth="0.35"
      :glow="0.45"
      :clouds="0.35"
      :birds="5"
      :birds-every="14"
      :grain="0.3"
      class="about-hero"
    >
      <div class="about-hero-inner mx-auto max-w-[1440px] px-5 sm:px-8">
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
        <button type="button" class="about-ridge-btn" @click="changeRidge">
          换一片山脊 · seed {{ seed }}
        </button>
      </div>
    </InkRidges>

    <div class="mx-auto max-w-[1440px] px-5 py-10 sm:px-8 lg:py-14">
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

        <aside
          v-tilt="{
            max: 4,
            color: 'var(--color-beam-from)',
            colorTo: 'var(--color-beam-to)',
            beamWidth: 2.5,
            always: true,
          }"
          class="about-aside"
          aria-label="作品速览"
        >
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
              <dd class="num"><NumberTicker :value="25" /></dd>
            </div>
            <div>
              <dt>分类</dt>
              <dd class="num"><NumberTicker :value="7" :pad="2" /></dd>
            </div>
            <div>
              <dt>路线</dt>
              <dd class="num"><NumberTicker :value="4" :pad="2" /></dd>
            </div>
            <div>
              <dt>后端</dt>
              <dd class="num"><NumberTicker :value="0" :pad="2" /></dd>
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

      <section class="about-gallery">
        <p class="about-kicker">
          <span class="about-kicker-rule" aria-hidden="true" />
          Gallery / 作品截图
        </p>
        <h2 class="about-gallery-title">这里以后放截图。</h2>
        <p class="about-gallery-lede">
          现在还没有截图，所以先用一个会打开的文件夹占位——点它，三张纸散开；
          等真截图进来，把纸换成图即可，交互和布局都不用改。
        </p>
        <FolderStack title="算法画布截图 · 组图 01" hint="点一下文件夹" />
      </section>
    </div>
  </div>
</template>

<style scoped>
.about-page {
  background: var(--color-paper);
  color: var(--color-ink);
}

.about-hero {
  height: 78svh;
  min-height: 520px;
  width: 100%;
  border-bottom: 1px solid var(--color-line);
}

/* 文字压在山脊上时，用纸色柔光罩托住左上区域，深浅主题自动跟随 */
.about-hero::after {
  content: '';
  position: absolute;
  inset: 0;
  z-index: 2;
  pointer-events: none;
  background:
    linear-gradient(
      180deg,
      color-mix(in srgb, var(--color-paper) 62%, transparent) 0%,
      color-mix(in srgb, var(--color-paper) 26%, transparent) 32%,
      transparent 55%
    ),
    linear-gradient(
      90deg,
      color-mix(in srgb, var(--color-paper) 42%, transparent) 0%,
      color-mix(in srgb, var(--color-paper) 12%, transparent) 45%,
      transparent 65%
    );
}

.about-hero-inner {
  padding-top: clamp(64px, 9vw, 112px);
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
  background: currentColor;
  opacity: 0.65;
}

.about-title {
  margin-top: 14px;
  max-width: 18ch;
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
  max-width: 52ch;
  font-size: 15px;
  line-height: 1.8;
  color: var(--color-ink-muted);
  text-wrap: pretty;
}

.about-ridge-btn {
  margin-top: 26px;
  padding: 9px 16px;
  border-radius: 999px;
  cursor: pointer;
  font-family: var(--font-mono);
  font-size: 11px;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--color-ink);
  background: color-mix(in srgb, var(--color-paper) 72%, transparent);
  border: 1px solid color-mix(in srgb, var(--color-ink) 25%, transparent);
  backdrop-filter: blur(6px);
  transition:
    background-color 150ms ease,
    color 150ms ease;
}

.about-ridge-btn:hover {
  background: var(--color-ink);
  color: var(--color-paper);
}

.about-body {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 300px;
  gap: 64px;
  align-items: start;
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
  overflow: hidden;
  border: 1px solid var(--color-line);
  border-radius: 4px;
  background: var(--color-paper);
  padding: 20px;
  box-shadow: 0 18px 40px -36px color-mix(in srgb, var(--color-ink) 45%, transparent);
}

.about-aside > :not(.tilt-beam) {
  position: relative;
  z-index: 1;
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

.about-gallery {
  display: flex;
  flex-direction: column;
  align-items: center;
  margin-top: 64px;
  padding-top: 44px;
  border-top: 1px solid var(--color-line);
  text-align: center;
}

.about-gallery-title {
  margin-top: 14px;
  font-size: 26px;
  font-weight: 600;
  letter-spacing: -0.02em;
  color: var(--color-ink);
}

.about-gallery-lede {
  margin-top: 10px;
  margin-bottom: 8px;
  max-width: 46ch;
  font-size: 14px;
  line-height: 1.8;
  color: var(--color-ink-muted);
  text-wrap: pretty;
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

  .about-hero-inner {
    padding-top: 56px;
  }
}

@media (max-width: 560px) {
  .about-hero {
    min-height: 480px;
  }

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

  .about-gallery-title {
    font-size: 22px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .about-ridge-btn {
    backdrop-filter: none;
  }
}
</style>
