<script setup lang="ts">
/**
 * GalleryFolder — 作品截图的「文件夹摊开」交互。
 *
 * 收起：文件夹合上，只露出左上角的标签；展开：封面后仰、纸张抬起，
 * 六块占位从文件夹口部依次飞出，落成 2×3 的网格；再点一次按相反顺序收回。
 * 截图到位后，把 .gf__shot-fill 换成 <img> 即可，交互与布局不用改。
 */
import { ref } from 'vue'

defineProps({
  title: { type: String, default: '创作对话 · 组图 01' },
  hint: { type: String, default: '点一下文件夹' },
  items: { type: Array as () => string[], required: true },
})

const open = ref(false)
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
      <span class="gf__back" aria-hidden="true">
        <svg viewBox="0 0 235 121" fill="none" preserveAspectRatio="none">
          <path
            d="M14 7H74C78.5 7 82 9.5 85 13.5L90 18.5H220C227 18.5 233 24 233 31V109C233 116 227 121 220 121H15C8 121 2 115 2 108V18C2 12 7 7 14 7Z"
          />
        </svg>
      </span>
      <span class="gf__sheets" aria-hidden="true">
        <i v-for="n in 3" :key="n" :style="{ '--k': n }" />
      </span>
      <span class="gf__front" aria-hidden="true">
        <svg viewBox="0 0 235 121" fill="none" preserveAspectRatio="none">
          <rect x="1" y="18" width="233" height="103" rx="10" />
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
  width: 560px;
  height: 236px;
  padding: 0;
  border: 0;
  background: none;
  cursor: pointer;
  perspective: 900px;
}

/* 背板：左上角标签 + 合上时可以完全挡住纸张 */
.gf__back {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  height: 192px;
  pointer-events: none;
}

.gf__back svg {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}

.gf__back svg path {
  fill: var(--color-paper-3);
  stroke: var(--color-line-strong);
  stroke-width: 1.5;
}

.gf__sheets {
  position: absolute;
  left: 44px;
  right: 44px;
  bottom: 73px;
  height: 130px;
  opacity: 0;
  pointer-events: none;
  transition: opacity 300ms ease;
}

.gf.is-open .gf__sheets {
  opacity: 1;
}

.gf__sheets i {
  position: absolute;
  left: calc((var(--k) - 1) * 16px);
  right: calc((3 - var(--k)) * 16px);
  bottom: 0;
  height: 122px;
  border: 1px solid var(--color-line);
  background: var(--color-paper);
  transform: translateY(0) rotate(calc((var(--k) - 2) * 1.2deg));
  transition: transform 480ms cubic-bezier(0.22, 1.2, 0.36, 1);
  transition-delay: calc(var(--k) * 30ms);
}

.gf.is-open .gf__sheets i {
  transform: translateY(-14px) rotate(calc((var(--k) - 2) * 2.4deg));
}

.gf__front {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  height: 192px;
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

.gf__front svg rect {
  fill: var(--color-paper-3);
  stroke: var(--color-line-strong);
  stroke-width: 1.5;
}

.gf__label,
.gf__count {
  position: absolute;
  left: 34px;
  bottom: 38px;
  font-family: var(--font-mono);
  font-size: 11px;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: var(--color-ink-subtle);
}

.gf__count {
  left: auto;
  right: 36px;
  bottom: 35px;
  font-size: 17px;
  letter-spacing: 0;
  color: var(--color-ink-muted);
}

.gf__handle {
  position: absolute;
  left: 50%;
  bottom: 38px;
  width: 46px;
  height: 4px;
  margin-left: -23px;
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
    width: 320px;
    height: 152px;
  }

  .gf__front {
    height: 118px;
  }

  .gf__back {
    height: 118px;
  }

  .gf__sheets {
    left: 30px;
    right: 30px;
    bottom: 50px;
    height: 88px;
  }

  .gf__sheets i {
    left: calc((var(--k) - 1) * 12px);
    right: calc((3 - var(--k)) * 12px);
    height: 82px;
  }

  .gf.is-open .gf__sheets i {
    transform: translateY(-10px) rotate(calc((var(--k) - 2) * 2.4deg));
  }

  .gf__label,
  .gf__count {
    left: 24px;
    bottom: 26px;
    font-size: 10px;
  }

  .gf__count {
    left: auto;
    right: 26px;
    bottom: 24px;
    font-size: 15px;
  }

  .gf__handle {
    bottom: 26px;
    width: 34px;
    height: 3px;
    margin-left: -17px;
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
