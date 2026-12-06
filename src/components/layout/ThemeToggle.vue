<script setup lang="ts">
import { storeToRefs } from 'pinia'
import { useThemeStore } from '@/stores/theme'

const theme = useThemeStore()
const { isDark } = storeToRefs(theme)
</script>

<template>
  <!-- 视觉参考 Xiumuzaidiao/Day-night-toggle-button (ISC)，按 56×24 重新绘制 -->
  <button
    type="button"
    role="switch"
    class="dn-toggle group relative inline-flex h-7 w-[60px] shrink-0 items-center justify-center rounded-full"
    :aria-checked="isDark"
    :aria-label="isDark ? '切换到日间模式' : '切换到夜间模式'"
    :title="isDark ? '切换到日间模式' : '切换到夜间模式'"
    @click="theme.toggle($event)"
  >
    <span class="dn-pill" :class="{ 'is-dark': isDark }" aria-hidden="true">
      <span class="dn-sky" />
      <span class="dn-halo dn-halo-1" />
      <span class="dn-halo dn-halo-2" />
      <span class="dn-clouds">
        <span v-for="i in 6" :key="i" class="dn-cloud" :class="`dn-cloud-${i}`" />
      </span>
      <span class="dn-stars">
        <span v-for="i in 6" :key="i" class="dn-star" :class="`dn-star-${i}`" />
      </span>
      <span class="dn-knob">
        <span class="dn-crater dn-crater-1" />
        <span class="dn-crater dn-crater-2" />
        <span class="dn-crater dn-crater-3" />
      </span>
    </span>
  </button>
</template>

<style scoped>
.dn-toggle {
  outline: none;
}

.dn-toggle::before {
  content: '';
  position: absolute;
  inset: -8px -4px;
}

.dn-pill {
  position: relative;
  display: block;
  width: 56px;
  height: 24px;
  overflow: hidden;
  border-radius: 999px;
  background: var(--switch-day-sky);
  border: 1px solid color-mix(in srgb, var(--color-ink) 12%, transparent);
  box-shadow:
    inset 0 1px 3px color-mix(in srgb, var(--color-ink) 22%, transparent),
    0 1px 1px color-mix(in srgb, var(--color-ink) 10%, transparent);
  transition:
    background-color 700ms cubic-bezier(0, 0.5, 1, 1),
    box-shadow 700ms ease;
}

.dn-toggle:focus-visible .dn-pill {
  box-shadow:
    0 0 0 1px var(--color-paper),
    0 0 0 2px color-mix(in srgb, var(--color-brand) 65%, transparent),
    inset 0 1px 3px color-mix(in srgb, var(--color-ink) 22%, transparent);
}

.dn-pill.is-dark {
  background: var(--switch-night-sky);
  border-color: color-mix(in srgb, var(--color-ink) 18%, transparent);
  box-shadow:
    0 0 0 1px color-mix(in srgb, var(--switch-cloud) 10%, transparent),
    inset 0 1px 3px color-mix(in srgb, var(--color-ink) 35%, transparent);
}

.dn-sky {
  position: absolute;
  inset: 0;
  background: linear-gradient(
    180deg,
    color-mix(in srgb, var(--switch-cloud) 12%, transparent),
    transparent 55%
  );
  opacity: 0.7;
  pointer-events: none;
}

.dn-halo {
  position: absolute;
  top: 50%;
  left: 11px;
  border-radius: 50%;
  background: color-mix(in srgb, var(--switch-cloud) 18%, transparent);
  transform: translate(-50%, -50%);
  transition:
    transform 1000ms cubic-bezier(0.56, 1.35, 0.52, 1),
    opacity 700ms ease;
  pointer-events: none;
}

.dn-halo-1 {
  width: 37px;
  height: 37px;
  opacity: 0.55;
}

.dn-halo-2 {
  width: 50px;
  height: 50px;
  opacity: 0.3;
}

.dn-pill.is-dark .dn-halo {
  transform: translate(calc(-50% + 34px), -50%);
  opacity: 0.12;
}

.dn-clouds,
.dn-stars {
  position: absolute;
  inset: 0;
  pointer-events: none;
}

.dn-clouds {
  transition:
    transform 900ms cubic-bezier(0.56, 1.35, 0.52, 1),
    opacity 500ms ease;
}

.dn-cloud {
  position: absolute;
  display: block;
  border-radius: 50%;
  background: var(--switch-cloud);
  box-shadow: 0 1px 2px color-mix(in srgb, var(--color-ink) 10%, transparent);
}

.dn-cloud-1 {
  right: -2px;
  bottom: 4px;
  width: 11px;
  height: 11px;
}

.dn-cloud-2 {
  right: 3px;
  bottom: -3px;
  width: 13px;
  height: 13px;
}

.dn-cloud-3 {
  right: 14px;
  bottom: -5px;
  width: 13px;
  height: 13px;
}

.dn-cloud-4 {
  right: 26px;
  bottom: -4px;
  width: 13px;
  height: 13px;
}

.dn-cloud-5 {
  right: 38px;
  bottom: -7px;
  width: 15px;
  height: 15px;
}

.dn-cloud-6 {
  right: 50px;
  bottom: -5px;
  width: 13px;
  height: 13px;
}

.dn-pill.is-dark .dn-clouds {
  transform: translateY(13px);
  opacity: 0;
}

.dn-stars {
  opacity: 0;
  transform: translateY(5px);
  transition:
    transform 900ms cubic-bezier(0.56, 1.35, 0.52, 1),
    opacity 700ms ease 120ms;
}

.dn-pill.is-dark .dn-stars {
  opacity: 1;
  transform: none;
}

.dn-star {
  position: absolute;
  display: block;
  background: var(--switch-star);
  clip-path: polygon(
    50% 0,
    61% 39%,
    100% 50%,
    61% 61%,
    50% 100%,
    39% 61%,
    0 50%,
    39% 39%
  );
  opacity: 0.9;
}

.dn-star-1 {
  top: 6px;
  left: 11px;
  width: 4px;
  height: 4px;
  animation: dn-twinkle 3.5s ease-in-out infinite;
}

.dn-star-2 {
  top: 13px;
  left: 27px;
  width: 3px;
  height: 3px;
  animation: dn-twinkle 4.1s 0.4s ease-in-out infinite;
}

.dn-star-3 {
  top: 8px;
  left: 40px;
  width: 3px;
  height: 3px;
  animation: dn-twinkle 3.1s 0.8s ease-in-out infinite;
}

.dn-star-4 {
  top: 16px;
  left: 16px;
  width: 3px;
  height: 3px;
  animation: dn-twinkle 5.3s 0.2s ease-in-out infinite;
}

.dn-star-5 {
  top: 5px;
  left: 33px;
  width: 2px;
  height: 2px;
  animation: dn-twinkle 4.7s 0.6s ease-in-out infinite;
}

.dn-star-6 {
  top: 17px;
  left: 46px;
  width: 2px;
  height: 2px;
  animation: dn-twinkle 4.2s 0.9s ease-in-out infinite;
}

.dn-knob {
  position: absolute;
  top: 2px;
  left: 2px;
  width: 18px;
  height: 18px;
  border-radius: 50%;
  background: var(--switch-day-sun);
  box-shadow:
    1px 2px 3px color-mix(in srgb, var(--color-ink) 35%, transparent),
    inset -2px -2px 2px -2px color-mix(in srgb, var(--color-ink) 45%, transparent),
    inset 2px 2px 2px -1px var(--switch-day-sun-hi);
  transform: translateX(0);
  transition:
    transform 1000ms cubic-bezier(0.56, 1.35, 0.52, 1),
    background-color 500ms ease,
    box-shadow 500ms ease;
}

.dn-pill.is-dark .dn-knob {
  background: var(--switch-night-moon);
  box-shadow:
    1px 2px 3px color-mix(in srgb, var(--color-ink) 45%, transparent),
    inset -2px -2px 2px -2px color-mix(in srgb, var(--color-ink) 50%, transparent),
    inset 1px 1px 2px -1px color-mix(in srgb, var(--switch-cloud) 70%, transparent);
  transform: translateX(34px);
}

.dn-crater {
  position: absolute;
  display: block;
  border-radius: 50%;
  background: var(--switch-night-crater);
  box-shadow: inset 0 1px 1px color-mix(in srgb, var(--color-ink) 35%, transparent);
  opacity: 0;
  transition: opacity 400ms ease 150ms;
}

.dn-crater-1 {
  top: 4px;
  left: 5px;
  width: 4px;
  height: 4px;
}

.dn-crater-2 {
  top: 10px;
  left: 3px;
  width: 6px;
  height: 6px;
}

.dn-crater-3 {
  top: 11px;
  left: 11px;
  width: 4px;
  height: 4px;
}

.dn-pill.is-dark .dn-crater {
  opacity: 1;
}

@media (hover: hover) {
  .dn-toggle:hover .dn-knob {
    transform: translateX(1px);
  }

  .dn-toggle:hover .dn-pill.is-dark .dn-knob {
    transform: translateX(33px);
  }

  .dn-toggle:hover .dn-clouds {
    transform: translateY(-1px);
  }

  .dn-pill.is-dark .dn-clouds {
    transform: translateY(13px);
  }

  .dn-toggle:hover .dn-star {
    animation-duration: 1.8s;
  }
}

@keyframes dn-twinkle {
  0%,
  100% {
    opacity: 0.35;
    transform: scale(0.75);
  }
  50% {
    opacity: 1;
    transform: scale(1);
  }
}

@media (prefers-reduced-motion: reduce) {
  .dn-pill,
  .dn-knob,
  .dn-clouds,
  .dn-stars,
  .dn-halo,
  .dn-crater {
    transition: none;
  }

  .dn-star {
    animation: none;
  }
}
</style>
