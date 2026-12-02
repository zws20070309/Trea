<script setup lang="ts">
/**
 * FolderStack — 把 21st.dev/@0xUrvish/empty-testimonial 的「文件夹展开」交互
 * 移植成 Vue + CSS（原组件依赖 motion/react，本站是 Vue 3）。
 *
 * 保留了：三张纸的扇形展开位移/旋转、弹簧回弹手感、封面前倾 35deg、同一段
 * 文件夹 SVG 路径、点击整块切换。
 * 改掉的：原组件写死的浅灰与描边色换成站点 token（--color-paper-3 / --color-line），
 * 这样日间/夜间（.dark）自动跟随，不需要在组件里判断主题。
 */
import { ref } from 'vue'

defineProps({
  title: { type: String, default: '作品截图，后续补充' },
  hint: { type: String, default: '点一下文件夹' },
})

const open = ref(false)

interface PagePose {
  rot: number
  x: number
  y: number
  z: number
  d: number
}

/* 三个页面的最终姿态，数值照抄原组件的 open 目标 */
const pages: PagePose[] = [
  { rot: -8, x: -70, y: -75, z: 10, d: 0 },
  { rot: 1, x: 2, y: -95, z: 20, d: 40 },
  { rot: 9, x: 75, y: -80, z: 10, d: 80 },
]
</script>

<template>
  <div class="fs">
    <button
      type="button"
      class="fs__stage"
      :class="{ 'is-open': open }"
      :aria-expanded="open"
      :aria-label="title"
      @click="open = !open"
    >
      <!-- 三张纸 -->
      <span
        v-for="(p, i) in pages"
        :key="i"
        class="fs__page"
        :style="{
          '--rot': p.rot + 'deg',
          '--tx': p.x + 'px',
          '--ty': p.y + 'px',
          '--z': p.z,
          '--d': p.d + 'ms',
        }"
      >
        <span class="fs__page-inner">
          <i class="fs__bar fs__bar--wide" />
          <i v-for="n in 8" :key="n" class="fs__row">
            <i /><i />
          </i>
        </span>
      </span>

      <!-- 封面 -->
      <span class="fs__front">
        <svg viewBox="0 0 235 121" fill="none" preserveAspectRatio="none" aria-hidden="true">
          <path
            d="M104.615 0.350494L33.1297 0.838776C32.7542 0.841362 32.3825 0.881463 32.032 0.918854C31.6754 0.956907 31.3392 0.992086 31.0057 0.992096H31.0047C30.6871 0.99235 30.3673 0.962051 30.0272 0.929596C29.6927 0.897686 29.3384 0.863802 28.9803 0.866119L13.2693 0.967682H13.2527L13.2352 0.969635C13.1239 0.981406 13.0121 0.986674 12.9002 0.986237H9.91388C8.33299 0.958599 6.76052 1.22345 5.27423 1.76651H5.27325C4.33579 2.11246 3.48761 2.66213 2.7879 3.37393L2.49689 3.68839L2.492 3.69424C1.62667 4.73882 1.00023 5.96217 0.656067 7.27725C0.653324 7.28773 0.654065 7.29886 0.652161 7.30948C0.3098 8.62705 0.257231 10.0048 0.499817 11.3446L12.2147 114.399L12.2156 114.411L12.2176 114.423C12.6046 116.568 13.7287 118.508 15.3934 119.902C17.058 121.297 19.1572 122.056 21.3231 122.049V122.05H215.379C217.76 122.02 220.064 121.192 221.926 119.698V119.697C223.657 118.384 224.857 116.485 225.305 114.35L225.307 114.339L235.914 53.3798L235.968 53.1093L235.97 53.0985L235.971 53.0888C236.134 51.8978 236.044 50.685 235.705 49.5321C235.307 48.1669 234.63 46.9005 233.717 45.8144L233.383 45.4296C232.58 44.5553 231.614 43.8449 230.539 43.3398C229.311 42.7628 227.971 42.4685 226.616 42.4774H146.746C144.063 42.4705 141.423 41.8004 139.056 40.5263C136.691 39.2522 134.671 37.4127 133.175 35.1689L113.548 5.05948L113.544 5.05362L113.539 5.04776C112.545 3.65165 111.238 2.51062 109.722 1.72061C108.266 0.886502 106.627 0.422235 104.952 0.365143V0.364166L104.633 0.350494H104.615Z"
          />
        </svg>
        <span class="fs__grip">
          <i class="fs__dot" /><i class="fs__dot" />
        </span>
        <span class="fs__handle" />
      </span>
    </button>

    <p class="fs__caption">{{ hint }} · <b>{{ title }}</b></p>
  </div>
</template>

<style scoped>
.fs {
  display: flex; flex-direction: column; align-items: center; gap: 14px;
  /* 打开时纸片最高抬到 -95px，给上方留出这段空间，避免压住正文 */
  padding-top: 104px;
}

.fs__stage {
  position: relative; width: 320px; height: 208px; padding: 0;
  background: none; border: 0; cursor: pointer;
  perspective: 900px;
}

/* ── 三张纸 ── */
.fs__page {
  position: absolute; top: 8px; left: 50%; width: 128px; height: fit-content;
  margin-left: -64px; z-index: var(--z);
  transform: translate(0, 0) rotate(0deg);
  transition:
    transform 620ms cubic-bezier(.34, 1.56, .64, 1) var(--d),
    box-shadow 300ms ease;
}
.fs__stage.is-open .fs__page {
  transform: translate(var(--tx), var(--ty)) rotate(var(--rot));
}
.fs__page-inner {
  display: flex; flex-direction: column; gap: 8px;
  padding: 16px; border-radius: 12px;
  background: linear-gradient(to bottom, var(--color-paper), var(--color-paper-3));
  border: 1px solid var(--color-line);
  box-shadow: 0 10px 24px -12px color-mix(in oklab, var(--color-ink) 35%, transparent);
}
.fs__bar { display: block; height: 6px; border-radius: 999px; background: var(--color-paper-3); }
.fs__bar--wide { width: 100%; background: color-mix(in oklab, var(--color-line-strong) 55%, transparent); }
.fs__row { display: flex; gap: 8px; }
.fs__row i { flex: 1; height: 6px; border-radius: 999px; background: var(--color-paper-3); }

/* ── 封面 ── */
.fs__front {
  position: absolute; left: 0; right: 0; bottom: 0; z-index: 30;
  height: 176px; transform-origin: bottom center;
  transform: rotateX(0deg);
  transition: transform 560ms cubic-bezier(.34, 1.4, .64, 1);
  display: block;
}
.fs__stage.is-open .fs__front { transform: rotateX(-35deg); }

.fs__front svg {
  position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible;
}
.fs__front svg path {
  fill: var(--color-paper-3);
  stroke: var(--color-line-strong);
  stroke-width: 1.5;
}

.fs__grip {
  position: absolute; inset: 0; display: flex; flex-direction: column;
  align-items: center; justify-content: center; gap: 10px;
  padding-top: 32px; pointer-events: none;
}
.fs__grip .fs__dot {
  width: 10px; height: 10px; border-radius: 999px;
  background: color-mix(in oklab, var(--color-ink) 40%, transparent);
  display: inline-block; margin: 0 22px;
}
.fs__grip { flex-direction: row; flex-wrap: wrap; align-content: center; }
.fs__grip .fs__dot:nth-child(1), .fs__grip .fs__dot:nth-child(2) { order: 1; }
.fs__handle {
  order: 2; width: 36px; height: 4px; border-radius: 999px;
  background: color-mix(in oklab, var(--color-ink) 40%, transparent);
  margin-top: 10px; flex-basis: 100%;
}

.fs__caption { margin: 0; font-size: 12px; color: var(--color-ink-subtle); text-align: center; }
.fs__caption b { color: var(--color-ink-muted); font-weight: 500; }

@media (prefers-reduced-motion: reduce) {
  .fs__page, .fs__front { transition-duration: 1ms; transition-delay: 0ms; }
}
</style>
