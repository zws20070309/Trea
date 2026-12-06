<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'

const props = withDefaults(
  defineProps<{
    value: number
    pad?: number
    duration?: number
    delay?: number
  }>(),
  { pad: 0, duration: 900, delay: 0 },
)

const el = ref<HTMLElement | null>(null)
const display = ref(format(0))
let raf = 0
let observer: IntersectionObserver | null = null
let started = false

function format(value: number): string {
  const rounded = Math.round(value)
  return props.pad ? String(rounded).padStart(props.pad, '0') : String(rounded)
}

function animate(): void {
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  if (reduce) {
    display.value = format(props.value)
    return
  }
  const start = performance.now() + props.delay
  const tick = (now: number): void => {
    const progress = Math.min(1, Math.max(0, (now - start) / props.duration))
    const eased = 1 - Math.pow(1 - progress, 3)
    display.value = format(eased * props.value)
    if (progress < 1) raf = requestAnimationFrame(tick)
  }
  raf = requestAnimationFrame(tick)
}

onMounted(() => {
  if (typeof IntersectionObserver === 'undefined') {
    display.value = format(props.value)
    return
  }
  observer = new IntersectionObserver(([entry]) => {
    if (!entry?.isIntersecting || started) return
    started = true
    observer?.disconnect()
    animate()
  })
  if (el.value) observer.observe(el.value)
})

onBeforeUnmount(() => {
  cancelAnimationFrame(raf)
  observer?.disconnect()
})
</script>

<template>
  <span ref="el" class="ticker">{{ display }}</span>
</template>

<style scoped>
.ticker {
  display: inline-block;
  font-variant-numeric: tabular-nums;
}
</style>
