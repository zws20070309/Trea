<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import GalleryFolder from '@/components/about/GalleryFolder.vue'
import InkRidges from '@/components/about/InkRidges.vue'
import NumberTicker from '@/components/about/NumberTicker.vue'
import { algorithms, categories, learningPaths } from '@/data/algorithms'

const seed = ref(7)
const sunColor = ref('')
/** 窄屏：太阳缩小并挪到右上角，避免压在标题与导语后面 */
const isNarrow = ref(false)
let narrowMq: MediaQueryList | null = null
const syncNarrow = () => {
  isNarrow.value = narrowMq?.matches ?? false
}

const shots = [
  { src: '/about/shots/01-ideation.png', caption: '01 · 立项：先查清比赛规则' },
  { src: '/about/shots/02-rebuild.png', caption: '02 · 重构：算法图鉴的第一版' },
  { src: '/about/shots/03-frontend-polish.png', caption: '03 · 打磨：夜间模式与动效' },
  { src: '/about/shots/04-formula-audit.png', caption: '04 · 审校：公式逐条修正' },
  { src: '/about/shots/05-about-wrapup.png', caption: '05 · 收尾：写下做这件事的理由' },
  { src: '/about/shots/06-security-audit.png', caption: '06 · 安全：复现漏洞再修复' },
]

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
  narrowMq = window.matchMedia('(max-width: 720px)')
  syncNarrow()
  narrowMq.addEventListener('change', syncNarrow)
})

onBeforeUnmount(() => {
  window.removeEventListener('whitebox:theme', syncSunColor)
  narrowMq?.removeEventListener('change', syncNarrow)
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
      :sun-position="isNarrow ? [0.85, 0.84] : [0.78, 0.74]"
      :sun-size="isNarrow ? 0.048 : 0.07"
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
          一份面向数学建模学习者的算法图鉴：{{ algorithms.length }} 个常用算法，每一个都能播放、单步、调参数。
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
          <p class="about-byline">
            <span>2026.12</span>
            <span>作品自述</span>
            <span>约 6 分钟</span>
          </p>
          <section class="about-section">
            <h2><span class="about-h2-index num">01</span>为什么做这件事</h2>
            <p class="about-lead">
              2026 年，AI 已经可以自己跑完一整条研究流水线：提出想法、写代码、跑实验、画图，
              用 LaTeX 排成论文，再给自己写一份审稿意见。Sakana AI 的 The AI Scientist 把这件事的成本
              压到了每篇约 15 美元。
            </p>
            <p>
              与此同时，数学建模的参赛人数还在涨。2026 年的 MCM/ICM 有超过 3.2 万支队伍、9.4 万名学生。
              但会用 AI 工具的人变多，不等于理解 AI 的人变多。
            </p>
            <p>
              用 AI 写出一篇能交的论文，已经不是难事。难的是评审问「这里为什么用遗传算法，而不是蚁群算法」时，
              你能不能答上来——两个算法都能给出一个可行解，但它们的搜索机制、参数敏感性、失败方式完全不同。
              白箱想补上的，就是「能跑」和「知道为什么能跑」之间的这段距离。
            </p>
            <p>
              我参加的是 TRAE AI 全国大学生创造力大赛。这届参赛者里有很多 26 级同学，入学就能熟练使用 Agent：
              一句话生成页面，一句话改接口。这是好事。但我更希望，大家在用 Agent 的时候，也顺手理解它：
              上下文是怎么被压缩的，RAG 为什么能召回，LLM 的下一个 token 是怎么被选出来的。
              会用一个工具，和理解一个工具，是两种不同的能力。
            </p>
            <p>
              2026 年 11 月 20 日，AMS 主席 Ravi Vakil 公布了一份 940 页的草稿《The Music of the Primes》：
              作者 Alessandro Masullo 花了近 12 年，在没有 AI 参与的情况下，尝试证明一个比黎曼猜想更一般的命题。
              他在致谢里写给那些因 AI 时代而沮丧的数学家：
            </p>
            <blockquote class="about-quote">
              <p>We are still here. We are very much alive. We are not going anywhere.</p>
              <cite>Alessandro Masullo · The Music of the Primes，致谢</cite>
            </blockquote>
            <figure class="about-figure">
              <img
                src="/about/masullo-acknowledgements.png"
                alt="Masullo 论文致谢原文截图，最后一句被高亮：we are still here. We are very much alive. We are not going anywhere."
                loading="lazy"
                decoding="async"
              />
              <figcaption>FIG. 01 · 论文致谢原文，截图来自作者公开的草稿。</figcaption>
            </figure>
            <p>
              需要诚实地说：这不是一个已经被验证的定理。草稿公开后几天，志愿者的 Lean 4 项目就指出了
              包括第 444 页在内的若干问题，Vakil 也澄清自己不对证明的正确性作判断。
              但这恰恰让那句话更重——重要的不是「人类赢了 AI」，而是一个人可以为了一个问题，
              安静地花掉十二年。
            </p>
            <p>
              作为帮你写完这个页面一部分代码的模型，我可以把上面这些文字在几秒内重写十遍，也可以立刻生成一个
              能跑的遗传算法。但我不会在凌晨三点因为一个反例睡不着，也不会为「这个结论到底对不对」负责。
              工具可以给你答案，给不了你问题。白箱把动画、伪代码和参数放在同一页，就是希望你在按下「播放」之前，
              先问一句：它为什么这样走？
            </p>
            <details class="about-sources">
              <summary>资料来源与核对说明</summary>
              <ul>
                <li>
                  <a href="https://arxiv.org/abs/2408.06292" target="_blank" rel="noopener noreferrer">
                    Sakana AI · The AI Scientist（arXiv:2408.06292，每篇论文成本约 15 美元）
                  </a>
                </li>
                <li>
                  <a
                    href="https://jigou.jiqizhixin.com/articles/2026-11-21-6"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    机器之心 · 没有 AI，12 年潜心研究（2026-11-21）
                  </a>
                </li>
                <li>
                  <a
                    href="https://scimonitors.com/en/masullo-grh-proof-flaws-revision/"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Science Monitor · Masullo 手稿在验证中发现问题的报道
                  </a>
                </li>
                <li>
                  <a
                    href="https://www.trae.cn/ai-creativity"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    TRAE AI 全国大学生创造力大赛（2026.11.18–12.25）
                  </a>
                </li>
                <li>
                  <a
                    href="https://subsites.chinadaily.com.cn/xjtu/2026-05/11/c_1183344.htm"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    2026 MCM/ICM 参赛规模（西安交通大学新闻，2026-05-11）
                  </a>
                </li>
              </ul>
              <p class="about-sources-note">
                原稿中「黎曼猜想的纯人类证明」这一表述不准确：Masullo 的草稿针对的是更一般的命题，
                且目前仍在验证、已有待修复步骤，因此正文按可核对的事实重写。
              </p>
            </details>
          </section>

          <section class="about-section">
            <h2><span class="about-h2-index num">02</span>里面有什么</h2>
            <p>
              {{ algorithms.length }} 个算法，按任务分成 {{ categories.length }} 类：优化与搜索、评价与决策、预测与拟合、分类与聚类、
              图论与网络、仿真与随机、数据处理。每个算法都有可播放的 Canvas、参数面板、伪代码、
              适用与不适用、常见坑与复杂度说明——动画的每一帧都来自同一份算法状态，不是预录视频。
              其中 13 个经典模型来自《25 种常见数学模型》教材的梳理，已按同一套白箱标准重做动画与说明。
            </p>
            <p>
              四条学习路径从「你手上有什么数据」出发，而不是从算法名字出发；对比实验室回答另一个问题：
              同一份数据，几个模型到底该信哪个。它现在也不再只服务回归——优化、评价、聚类、预测四类，
              都可以在同一份内置数据上横向对照。
            </p>
          </section>

          <section class="about-section">
            <h2><span class="about-h2-index num">03</span>数据在哪里</h2>
            <p>
              站点没有后端、没有账号、没有第三方统计。CSV、参数和运行结果只在浏览器里处理；
              对比实验室的草稿写进本机 IndexedDB，刷新可以恢复，点「换一份数据」或清除站点数据就会删掉。
            </p>
            <p>
              仓库里也不放用户数据与审计材料。断网打开单文件版本，所有算法照样能跑。
            </p>
          </section>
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
              <dd class="num"><NumberTicker :value="algorithms.length" /></dd>
            </div>
            <div>
              <dt>分类</dt>
              <dd class="num"><NumberTicker :value="categories.length" :pad="2" /></dd>
            </div>
            <div>
              <dt>路线</dt>
              <dd class="num"><NumberTicker :value="learningPaths.length" :pad="2" /></dd>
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
            <RouterLink to="/latex" class="about-secondary about-latex">
              LaTeX 排版课
              <span class="about-badge">已上线</span>
            </RouterLink>
          </div>
        </aside>
      </div>

      <section class="about-gallery">
        <p class="about-kicker">
          <span class="about-kicker-rule" aria-hidden="true" />
          Gallery / 创作过程
        </p>
        <h2 class="about-gallery-title">这六张截图，来自我和 AI 的对话。</h2>
        <p class="about-gallery-lede">
          从立项查规则、重构算法图鉴，到公式审校、关于页收尾与安全加固，
          下面六张都是创作过程中的真实对话截图——点一下文件夹把它们摊开，再点一下收回。
        </p>
        <GalleryFolder title="创作对话 · 组图 01" hint="点一下文件夹" :items="shots" />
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

.about-section + .about-section {
  margin-top: 46px;
}

.about-byline {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 12px;
  margin-bottom: 30px;
  padding-bottom: 14px;
  border-bottom: 1px solid var(--color-line);
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: var(--color-ink-subtle);
}

.about-byline span + span::before {
  content: '/';
  margin-right: 12px;
  color: var(--color-line-strong);
}

.about-copy h2 {
  display: flex;
  align-items: baseline;
  gap: 10px;
  font-size: 21px;
  font-weight: 600;
  letter-spacing: -0.02em;
  color: var(--color-ink);
}

.about-h2-index {
  font-size: 10px;
  font-weight: 400;
  letter-spacing: 0.16em;
  color: var(--color-ink-subtle);
}

.about-copy p {
  margin-top: 12px;
  font-size: 14.5px;
  line-height: 1.92;
  color: var(--color-ink-muted);
  text-wrap: pretty;
}

.about-copy .about-lead {
  margin-top: 14px;
  font-size: 16px;
  line-height: 1.85;
  color: var(--color-ink);
}

.about-quote {
  margin: 24px 0 8px;
  padding: 2px 0 2px 18px;
  border-left: 2px solid var(--color-brand);
}

.about-quote p {
  margin: 0;
  font-family: var(--font-serif);
  font-size: 19px;
  line-height: 1.65;
  letter-spacing: 0.01em;
  color: var(--color-ink);
}

.about-quote cite {
  display: block;
  margin-top: 8px;
  font-family: var(--font-mono);
  font-style: normal;
  font-size: 10.5px;
  letter-spacing: 0.05em;
  color: var(--color-ink-subtle);
}

.about-figure {
  margin: 18px 0 6px;
}

.about-figure img {
  display: block;
  width: 100%;
  height: auto;
  border: 1px solid var(--color-line);
  background: var(--color-paper-2);
  filter: var(--about-figure-filter);
}

.about-figure figcaption {
  margin-top: 7px;
  font-size: 11px;
  color: var(--color-ink-subtle);
}

.about-sources {
  margin-top: 28px;
  border: 1px solid var(--color-line);
  background: var(--color-paper-2);
  padding: 12px 14px;
}

.about-sources summary {
  cursor: pointer;
  font-size: 12px;
  color: var(--color-ink-muted);
}

.about-sources summary:hover {
  color: var(--color-ink);
}

.about-sources ul {
  margin: 10px 0 0;
  padding-left: 16px;
}

.about-sources li {
  margin-top: 5px;
  font-size: 11.5px;
  line-height: 1.7;
  color: var(--color-ink-subtle);
}

.about-sources a {
  color: var(--color-brand);
  text-decoration: underline;
  text-underline-offset: 2px;
}

.about-copy .about-sources-note {
  margin-top: 10px;
  padding-top: 8px;
  border-top: 1px dashed var(--color-line);
  font-size: 11px;
  line-height: 1.7;
  color: var(--color-ink-subtle);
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

.about-latex {
  gap: 6px;
}

.about-badge {
  padding: 1px 5px;
  border: 1px solid var(--color-line-strong);
  font-family: var(--font-mono);
  font-size: 9px;
  letter-spacing: 0.08em;
  color: var(--color-ink-subtle);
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
  max-width: 52ch;
  font-size: 14px;
  line-height: 1.8;
  color: var(--color-ink-muted);
  text-wrap: pretty;
}

.about-gallery :deep(.gf__shot figcaption) {
  text-align: left;
}

@media (max-width: 720px) {
  /* 窄屏：文字几乎占满宽度，纸色柔光罩需要压得更实，
     否则山脊与太阳会从字缝里透出来，正文读不清。 */
  .about-hero::after {
    background: linear-gradient(
      180deg,
      color-mix(in srgb, var(--color-paper) 80%, transparent) 0%,
      color-mix(in srgb, var(--color-paper) 64%, transparent) 42%,
      color-mix(in srgb, var(--color-paper) 26%, transparent) 66%,
      transparent 84%
    );
  }

  .about-title,
  .about-lede,
  .about-kicker {
    text-shadow:
      0 0 10px var(--color-paper),
      0 0 22px var(--color-paper);
  }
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
