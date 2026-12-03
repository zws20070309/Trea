<script setup lang="ts">
/**
 * GalleryFolder — 作品截图的「文件夹摊开」交互。
 *
 * 收起：六张截图缩在文件夹里；展开：封面前倾、纸张抬起，六块占位从文件夹
 * 口部依次飞出，落成 2×3 的网格；再点一次按相反顺序收回。
 * 截图到位后，把 .gf__shot-fill 换成 <img> 即可，交互与布局不用改。
 */
import { ref } from 'vue'

defineProps({
  title: { type: String, default: '创作对话 · 组图 01' },
  hint: { type: String, default: '点一下文件夹' },
  items: { type: Array as () => string[], required: true },
})

const open = ref(true)
</script>

<template>
  <div class="gf" :class="{ 'is-open': open }">
    <button
      type="button"
      class="gf__folder"
      :aria-expanded="open"
      :aria-label="open ? '收起截图' : '摊开截图'"
      @click="open = !open"
    >
      <span class="gf__sheets" aria-hidden="true">
        <i v-for="n in 3" :key="n" :style="{ '--k': n }" />
      </span>
      <span class="gf__front" aria-hidden="true">
        <svg viewBox="0 0 235 121" fill="none" preserveAspectRatio="none">
          <path
            d="M104.615 0.350494L33.1297 0.838776C32.7542 0.841362 32.3825 0.881463 32.032 0.918854C31.6754 0.956907 31.3392 0.992086 31.0057 0.992096H31.0047C30.6871 0.99235 30.3673 0.962051 30.0272 0.929596C29.6927 0.897686 29.3384 0.863802 28.9803 0.866119L13.2693 0.967682H13.2527L13.2352 0.969635C13.1239 0.981406 13.0121 0.986674 12.9002 0.986237H9.91388C8.33299 0.958599 6.76052 1.22345 5.27423 1.76651H5.27325C4.33579 2.11246 3.48761 2.66213 2.7879 3.37393L2.49689 3.68839L2.492 3.69424C1.62667 4.73882 1.00023 5.96217 0.656067 7.27725C0.653324 7.28773 0.654065 7.29886 0.652161 7.30948C0.3098 8.62705 0.257231 10.0048 0.499817 11.3446L12.2147 114.399L12.2156 114.411L12.2176 114.423C12.6046 116.568 13.7287 118.508 15.3934 119.902C17.058 121.297 19.1572 122.056 21.3231 122.049V122.05H215.379C217.76 122.02 220.064 121.192 221.926 119.698V119.697C223.657 118.384 224.857 116.485 225.305 114.35L225.307 114.339L235.914 53.3798L235.968 53.1093L235.97 53.0985L235.971 53.0888C236.134 51.8978 236.044 50.685 235.705 49.5321C235.307 48.1669 234.63 46.9005 233.717 45.8144L233.383 45.4296C232.58 44.5553 231.614 43.8449 230.539 43.3398C229.311 42.7628 227.971 42.4685 226.616 42.4774H146.746C144.063 42.4705 141.423 41.8004 139.056 40.5263C136.691 39.2522 134.671 37.4127 133.175 35.1689L113.548 5.05948L113.544 5.05362L113.539 5.04776C112.545 3.65165 111.238 2.51062 109.722 1.72061C108.266 0.886502 106.627 0.422235 104.952 0.365143V0.364166L104.633 0.350494H104.615Z"
          />
        </svg>
        <span class="gf__label">创作截图</span>
        <span class="gf__count num">{{ items.length }}</span>
        <span class="gf__handle" />
      </span>
    </button>

    <p class="gf__caption">{{ hint }} · <b>{{ title }}</b></p>

    <div class="gf__reveal" :class="{ 'is-open': open }">
      <div class="gf__reveal-inner">
        <div class="gf__grid">
          <figure
            v-for="(item, index) in items"
            :key="item"
            class="gf__shot"
            :style="{ '--i': index }"
          >
            <span
              class="gf__shot-fill"
              :style="{ '--tone': `var(--color-s${(index % 6) + 1})` }"
              aria-hidden="true"
            />
            <figcaption>{{ item }}</figcaption>
          </figure>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.gf {
  display: flex;
  flex-direction: column;
  align-items: center;
  width: 100%;
}

/* ── 文件夹 ── */
.gf__folder {
  position: relative;
  width: 300px;
  height: 168px;
  padding: 0;
  border: 0;
  background: none;
  cursor: pointer;
  perspective: 900px;
}

.gf__sheets {
  position: absolute;
  left: 30px;
  right: 30px;
  bottom: 52px;
  height: 92px;
  opacity: 0;
  pointer-events: none;
  transition: opacity 300ms ease;
}

.gf.is-open .gf__sheets {
  opacity: 1;
}

.gf__sheets i {
  position: absolute;
  left: calc((var(--k) - 1) * 12px);
  right: calc((3 - var(--k)) * 12px);
  bottom: 0;
  height: 86px;
  border: 1px solid var(--color-line);
  background: var(--color-paper);
  transform: translateY(0) rotate(calc((var(--k) - 2) * 1.2deg));
  transition: transform 480ms cubic-bezier(0.22, 1.2, 0.36, 1);
  transition-delay: calc(var(--k) * 30ms);
}

.gf.is-open .gf__sheets i {
  transform: translateY(-10px) rotate(calc((var(--k) - 2) * 2.4deg));
}

.gf__front {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  height: 132px;
  transform-origin: bottom center;
  transform: rotateX(0deg);
  transition: transform 520ms cubic-bezier(0.34, 1.3, 0.64, 1);
}

.gf.is-open .gf__front {
  transform: rotateX(-32deg);
}

.gf__front svg {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}

.gf__front svg path {
  fill: var(--color-paper-3);
  stroke: var(--color-line-strong);
  stroke-width: 1.5;
}

.gf__label,
.gf__count {
  position: absolute;
  left: 24px;
  bottom: 26px;
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: var(--color-ink-subtle);
}

.gf__count {
  left: auto;
  right: 26px;
  bottom: 24px;
  font-size: 15px;
  letter-spacing: 0;
  color: var(--color-ink-muted);
}

.gf__handle {
  position: absolute;
  left: 50%;
  bottom: 26px;
  width: 34px;
  height: 3px;
  margin-left: -17px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--color-ink) 28%, transparent);
}

.gf__caption {
  margin: 12px 0 0;
  font-size: 12px;
  color: var(--color-ink-subtle);
  text-align: center;
}

.gf__caption b {
  color: var(--color-ink-muted);
  font-weight: 500;
}

/* ── 展开网格 ── */
.gf__reveal {
  display: grid;
  grid-template-rows: 0fr;
  width: 100%;
  transition: grid-template-rows 560ms cubic-bezier(0.2, 0.8, 0.2, 1);
}

.gf__reveal.is-open {
  grid-template-rows: 1fr;
}

.gf__reveal-inner {
  overflow: hidden;
  min-height: 0;
}

.gf__grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 14px;
  padding-top: 26px;
}

.gf__shot {
  margin: 0;
  padding: 0;
  opacity: 0;
  transform: translateY(-26px) scale(0.72);
  transform-origin: 50% 0;
  transition:
    transform 620ms cubic-bezier(0.22, 1.1, 0.36, 1),
    opacity 320ms ease;
  transition-delay: calc((5 - var(--i)) * 28ms);
}

.gf__reveal.is-open .gf__shot {
  opacity: 1;
  transform: none;
  transition-delay: calc(var(--i) * 45ms);
}

.gf__shot-fill {
  display: block;
  aspect-ratio: 16 / 10;
  border: 1px solid var(--color-line);
  background:
    linear-gradient(
      135deg,
      color-mix(in srgb, var(--tone) var(--about-shot-tint), var(--color-paper-2)) 0%,
      color-mix(in srgb, var(--tone) calc(var(--about-shot-tint) * 0.45), var(--color-paper-3)) 100%
    );
}

.gf__shot figcaption {
  margin-top: 7px;
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.06em;
  color: var(--color-ink-subtle);
}

@media (max-width: 720px) {
  .gf__grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .gf__folder {
    width: 264px;
    height: 152px;
  }

  .gf__front {
    height: 118px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .gf__reveal,
  .gf__shot,
  .gf__front,
  .gf__sheets i {
    transition-duration: 1ms;
    transition-delay: 0ms;
  }
}
</style>
