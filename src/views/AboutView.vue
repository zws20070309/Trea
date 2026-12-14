<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import GalleryFolder from '@/components/about/GalleryFolder.vue'
import InkRidges from '@/components/about/InkRidges.vue'
import NumberTicker from '@/components/about/NumberTicker.vue'
import { algorithms, categories, learningPaths } from '@/data/algorithms'
import shotIdeation from '@/assets/about/shots/01-ideation.png'
import shotRebuild from '@/assets/about/shots/02-rebuild.png'
import shotPolish from '@/assets/about/shots/03-frontend-polish.png'
import shotFormula from '@/assets/about/shots/04-formula-audit.png'
import shotWrapup from '@/assets/about/shots/05-about-wrapup.png'
import shotSecurity from '@/assets/about/shots/06-security-audit.png'
import acknowledgements from '@/assets/about/masullo-acknowledgements.png'

const seed = ref(7)
const sunColor = ref('')
/** 窄屏：太阳缩小并挪到右上角，避免压在标题与导语后面 */
const isNarrow = ref(false)
let narrowMq: MediaQueryList | null = null
const syncNarrow = () => {
  isNarrow.value = narrowMq?.matches ?? false
}

/** 六张过程图走 src 资源导入：单文件构建会把它们内联成 base64，断网打开也不破图 */
const shots = [
  { src: shotIdeation, caption: '01 · 立项：先查清比赛规则' },
  { src: shotRebuild, caption: '02 · 重构：从 25 到 38 个算法' },
  { src: shotPolish, caption: '03 · 打磨：让每个页面都能读' },
  { src: shotFormula, caption: '04 · 审校：公式逐条修正' },
  { src: shotWrapup, caption: '05 · 收尾：写下做这件事的理由' },
  { src: shotSecurity, caption: '06 · 安全与可信：先复现再修复' },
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
          它不是又一个算法合集，而是一间可以反复跑、反复被反驳的实验室：
          同一份数据，先选方法，再让误差表和复核结果说话。
        </p>

        <RouterLink to="/" class="about-choice">
          <span class="about-choice-kicker">真实的选择 · 不是演示</span>
          <strong>重做那次让我答不上来的比较</strong>
          <span class="about-choice-note">
            回到首页，带着同一份销量数据先押一个方法，再看复算结果怎样反驳你。
          </span>
          <span class="about-choice-go" aria-hidden="true">→</span>
        </RouterLink>

        <p class="about-hero-links">
          <RouterLink to="/latex">看证据怎样排进论文</RouterLink>
          <span aria-hidden="true">/</span>
          <RouterLink to="/algorithms">先看算法图鉴</RouterLink>
        </p>
      </div>

      <button
        type="button"
        class="about-seed"
        :aria-label="`换一片山脊，当前种子 ${seed}`"
        title="换一片山脊"
        @click="changeRidge"
      >
        <span class="about-seed-icon" aria-hidden="true">↻</span>
        <span class="about-seed-text num">seed {{ String(seed).padStart(2, '0') }}</span>
      </button>
    </InkRidges>

    <div class="mx-auto max-w-[1440px] px-5 py-10 sm:px-8 lg:py-14">
      <div class="about-body">
        <article class="about-copy">
          <p class="about-byline">
            <span>2026.12</span>
            <span>作品自述</span>
            <span>约 7 分钟</span>
          </p>

          <section class="about-section">
            <h2><span class="about-h2-index num">01</span>美赛那一刻</h2>
            <p class="about-lead">
              2026 年美赛最后一天凌晨四点，队友指着论文里的“遗传算法”问我：为什么不是蚁群？
            </p>
            <p>
              我背得出两者的流程，却答不上来哪一个更适合当时那份数据。那一刻我才承认：
              我一直在“把模型跑通”，没有在“为选择举证”。
            </p>
            <p>
              白箱从这个问题开始——不是再写一个算法百科，而是让每个方法都留下能被复核的痕迹：
              改哪个参数、看哪条曲线、什么时候不能下结论。
            </p>
          </section>

          <section class="about-section">
            <h2><span class="about-h2-index num">02</span>因一次错误重构</h2>
            <p>
              第一版的图鉴把动画、参数和公式分别写在三个文件里。改一个公式要同步三处，
              漏一处，画布上讲的和正文写的就不是一回事。
            </p>
            <p>
              真正让我推倒重来的是 AHP：三阶矩阵我用了 0.58 的 RI，四阶却仍沿用同一个值，
              于是本该判为不一致的矩阵被放行。错误不在代码，而在“数值只出现在幻灯片里，没有人核对”。
            </p>
            <p>
              后来所有公式、参数、画布都从同一份状态派生：AHP 按阶数查表，模糊评价的端点改成肩形，
              差分方程不再把长周期误判成混沌。重构不是为了好看，是让错误无处藏身。
            </p>
          </section>

          <section class="about-section">
            <h2><span class="about-h2-index num">03</span>同学怎样使用</h2>
            <p>
              有人从“从数据到第一个模型”这条路走进 PCA，再一路点到回归；有人在对比实验室里换掉自己的
              CSV，看同一套协议能不能推翻原来的选择；也有人只拿 LaTeX 课第 04 章的结果表和核对区，
              把数字贴进论文。
            </p>
            <p>
              反馈里最有用的不是“动画好看”，而是“这里我还是只能背结论”。这句话直接改掉了几页的结构：
              先给可操作的动作，再给能核对的数值，最后才给解释。
            </p>
          </section>

          <section class="about-section">
            <h2><span class="about-h2-index num">04</span>仍未解决的问题</h2>
            <p>
              真实调研数据仍然不够：销量序列是固定种子的合成数据，能演示机制，不能替代你手上的样本。
              这里的“证据”目前只到描述性比较，没有显著性检验，也不承诺库存收益。
            </p>
            <p>
              单文件离线版要把图片一起内联，体积和首屏速度仍然是取舍；{{ algorithms.length }} 个算法里，
              还有一些边界只能靠文字说明，没找到合适的可视化。下一步想做的，是把“换一份数据后结论是否还成立”
              变成每个算法的默认动作，而不是一个藏在角落的按钮。
            </p>
          </section>

          <blockquote class="about-tool-quote">
            <p class="about-tool-label">工具引语 · 模型自述</p>
            <p>
              作为帮你写完这个页面一部分代码的模型，我可以把上面这些文字在几秒内重写十遍，
              也可以立刻生成一个能跑的遗传算法。但我不会在凌晨三点因为一个反例睡不着，
              也不会为“这个结论到底对不对”负责。工具可以给你答案，给不了你问题。
            </p>
            <cite>本页部分代码与文案由模型生成，经作者逐条核对与改写</cite>
          </blockquote>

          <details class="about-notes">
            <summary>
              创作札记 · 为什么在 AI 时代还要做一间白箱
              <span>约 5 分钟 · 含 AI 与数学史的长讨论</span>
            </summary>
            <div class="about-notes-body">
              <p>
                2026 年，AI 已经可以自己跑完一整条研究流水线：提出想法、写代码、跑实验、画图，
                用 LaTeX 排成论文，再给自己写一份审稿意见。Sakana AI 的 The AI Scientist 把这件事的成本
                压到了每篇约 15 美元。
              </p>
              <p>
                与此同时，数学建模的参赛人数还在涨。2026 年的 MCM/ICM 有超过 3.2 万支队伍、9.4 万名学生。
                但会用 AI 工具的人变多，不等于理解 AI 的人变多。
              </p>
              <p>
                用 AI 写出一篇能交的论文，已经不是难事。难的是评审问“这里为什么用遗传算法，而不是蚁群算法”时，
                你能不能答上来——两个算法都能给出一个可行解，但它们的搜索机制、参数敏感性、失败方式完全不同。
                白箱想补上的，就是“能跑”和“知道为什么能跑”之间的这段距离。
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
                  :src="acknowledgements"
                  alt="Masullo 论文致谢原文截图，最后一句被高亮：we are still here. We are very much alive. We are not going anywhere."
                  loading="eager"
                  decoding="async"
                />
                <figcaption>FIG. 01 · 论文致谢原文，截图来自作者公开的草稿。</figcaption>
              </figure>
              <p>
                需要诚实地说：这不是一个已经被验证的定理。草稿公开后几天，志愿者的 Lean 4 项目就指出了
                包括第 444 页在内的若干问题，Vakil 也澄清自己不对证明的正确性作判断。
                但这恰恰让那句话更重——重要的不是“人类赢了 AI”，而是一个人可以为了一个问题，
                安静地花掉十二年。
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
                    <a href="https://www.trae.cn/ai-creativity" target="_blank" rel="noopener noreferrer">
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
            </div>
          </details>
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
            <RouterLink to="/" class="about-primary text-white">
              重做那次比较
              <span aria-hidden="true">→</span>
            </RouterLink>
            <RouterLink to="/latex" class="about-secondary">
              把证据排进论文
              <span class="about-badge">第 04 章</span>
            </RouterLink>
            <RouterLink to="/algorithms" class="about-secondary">从算法图鉴开始</RouterLink>
            <RouterLink to="/" class="about-secondary">回到首页</RouterLink>
          </div>
        </aside>
      </div>

      <section class="about-gallery">
        <!-- 线上路径 public/about/shots 原图保留，不随离线内联删除；这里只导入副本 -->
        <p class="about-kicker">
          <span class="about-kicker-rule" aria-hidden="true" />
          Gallery / 创作过程
        </p>
        <h2 class="about-gallery-title">这六张过程卡，记录白箱的两次重构。</h2>
        <p class="about-gallery-lede">
          从立项查规则、把 25 个算法扩到 38 个，到公式审校、关于页收尾与安全加固，
          下面六张是创作过程记录卡——点一下文件夹把它们摊开，再点一下收回。
        </p>
        <GalleryFolder title="创作过程 · 组图 01" hint="点一下文件夹" :items="shots" />
        <p class="about-gallery-note">
          线上版本仍保留 public/about 下的原图；单文件版把同一组图内联进 HTML，断网打开也不会破图。
        </p>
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
  position: relative;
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
  position: relative;
  z-index: 3;
  padding-top: clamp(64px, 9vw, 112px);
  padding-bottom: 72px;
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

/* 第一屏的真实选择：不是“了解更多”，而是带着数据去做一次比较 */
.about-choice {
  position: relative;
  display: grid;
  gap: 5px;
  max-width: 560px;
  margin-top: 24px;
  padding: 16px 54px 16px 18px;
  border: 1px solid color-mix(in srgb, var(--color-ink) 24%, transparent);
  border-left: 3px solid var(--color-brand);
  background: color-mix(in srgb, var(--color-paper) 84%, transparent);
  backdrop-filter: blur(6px);
  transition:
    background-color 160ms ease,
    border-color 160ms ease;
}

.about-choice:hover {
  background: var(--color-paper);
  border-color: var(--color-brand);
}

.about-choice-kicker {
  font-family: var(--font-mono);
  font-size: 9.5px;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: var(--color-brand);
}

.about-choice strong {
  font-size: clamp(18px, 2vw, 23px);
  font-weight: 600;
  line-height: 1.35;
  letter-spacing: -0.01em;
  color: var(--color-ink);
}

.about-choice-note {
  max-width: 44ch;
  font-size: 12.5px;
  line-height: 1.7;
  color: var(--color-ink-muted);
}

.about-choice-go {
  position: absolute;
  right: 18px;
  top: 50%;
  transform: translateY(-50%);
  font-size: 20px;
  color: var(--color-brand);
  transition: transform 160ms ease;
}

.about-choice:hover .about-choice-go {
  transform: translate(3px, -50%);
}

.about-hero-links {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 10px;
  margin-top: 16px;
  font-size: 12px;
  color: var(--color-ink-subtle);
}

.about-hero-links a {
  color: var(--color-ink-muted);
  text-decoration: underline;
  text-decoration-color: color-mix(in srgb, var(--color-ink-subtle) 40%, transparent);
  text-underline-offset: 3px;
}

.about-hero-links a:hover {
  color: var(--color-brand);
}

/* 换山按钮缩到图角，只留种子号 */
.about-seed {
  position: absolute;
  right: clamp(12px, 1.6vw, 22px);
  bottom: clamp(12px, 1.6vw, 22px);
  z-index: 3;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 9px;
  border: 1px solid color-mix(in srgb, var(--color-ink) 20%, transparent);
  background: color-mix(in srgb, var(--color-paper) 72%, transparent);
  color: var(--color-ink-subtle);
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.08em;
  cursor: pointer;
  backdrop-filter: blur(4px);
  transition:
    color 150ms ease,
    border-color 150ms ease;
}

.about-seed:hover {
  color: var(--color-ink);
  border-color: var(--color-ink-subtle);
}

.about-seed-icon {
  font-size: 12px;
  line-height: 1;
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

/* 模型自述单独标成工具引语，不与作者叙述混在一起 */
.about-tool-quote {
  margin: 40px 0 0;
  padding: 18px 20px;
  border: 1px solid var(--color-line);
  border-left: 3px solid var(--color-line-strong);
  background: var(--color-paper-2);
}

.about-tool-label {
  margin: 0 0 10px !important;
  font-family: var(--font-mono) !important;
  font-size: 9.5px !important;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: var(--color-ink-subtle) !important;
}

.about-tool-quote p {
  margin: 0;
  font-family: var(--font-serif);
  font-size: 15px;
  line-height: 1.85;
  color: var(--color-ink);
}

.about-tool-quote cite {
  display: block;
  margin-top: 10px;
  font-family: var(--font-mono);
  font-style: normal;
  font-size: 10px;
  letter-spacing: 0.04em;
  color: var(--color-ink-subtle);
}

.about-notes {
  margin-top: 34px;
  border: 1px solid var(--color-line);
  background: var(--color-paper-2);
}

.about-notes summary {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 4px 14px;
  padding: 13px 16px;
  cursor: pointer;
  font-size: 13px;
  font-weight: 600;
  color: var(--color-ink);
  list-style: none;
}

.about-notes summary::-webkit-details-marker {
  display: none;
}

.about-notes summary::before {
  content: '▸';
  margin-right: 8px;
  color: var(--color-brand);
}

.about-notes[open] summary::before {
  content: '▾';
}

.about-notes summary span {
  font-family: var(--font-mono);
  font-size: 9.5px;
  font-weight: 400;
  letter-spacing: 0.04em;
  color: var(--color-ink-subtle);
}

.about-notes-body {
  padding: 4px 18px 18px;
  border-top: 1px dashed var(--color-line);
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
  margin-top: 20px;
  border: 1px solid var(--color-line);
  background: var(--color-paper);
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
  gap: 6px;
  font-size: 12px;
  color: var(--color-ink-muted);
}

.about-secondary:hover {
  color: var(--color-brand);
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

.about-gallery-note {
  margin-top: 18px;
  font-family: var(--font-mono);
  font-size: 9.5px;
  line-height: 1.7;
  letter-spacing: 0.02em;
  color: var(--color-ink-subtle);
}

.about-gallery-note code {
  font-size: 9.5px;
  color: var(--color-ink-muted);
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

  .about-choice {
    padding: 14px 44px 14px 14px;
  }

  .about-choice-go {
    right: 14px;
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
    height: auto;
    min-height: 600px;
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

  .about-choice strong {
    font-size: 17px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .about-seed {
    backdrop-filter: none;
  }

  .about-choice,
  .about-choice-go {
    transition: none;
  }
}
</style>
