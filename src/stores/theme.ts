import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { invalidatePalette } from '@/components/viz/palette'

type Theme = 'light' | 'dark'

const STORAGE_KEY = 'whitebox-theme'

function currentTheme(): Theme {
  return document.documentElement.classList.contains('dark') ? 'dark' : 'light'
}

export const useThemeStore = defineStore('theme', () => {
  const theme = ref<Theme>(typeof document === 'undefined' ? 'light' : currentTheme())
  const isDark = computed(() => theme.value === 'dark')
  let switching = false

  function apply(next: Theme): void {
    theme.value = next
    const root = document.documentElement
    root.classList.toggle('dark', next === 'dark')
    root.style.colorScheme = next
    try {
      localStorage.setItem(STORAGE_KEY, next)
    } catch {
      // 隐私模式下 localStorage 可能不可写，主题仍在当前会话生效
    }
    const paper = getComputedStyle(root).getPropertyValue('--color-paper').trim()
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', paper)
    invalidatePalette()
    window.dispatchEvent(new CustomEvent('whitebox:theme', { detail: next }))
  }

  function toggle(event?: MouseEvent): void {
    if (switching) return
    const root = document.documentElement
    const next: Theme = theme.value === 'dark' ? 'light' : 'dark'
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches

    if (typeof document.startViewTransition !== 'function' || reduce) {
      apply(next)
      return
    }

    const target = event?.currentTarget as HTMLElement | null
    const rect = target?.getBoundingClientRect()
    const x =
      event && event.clientX > 0
        ? event.clientX
        : rect
          ? rect.left + rect.width / 2
          : window.innerWidth - 56
    const y =
      event && event.clientY > 0
        ? event.clientY
        : rect
          ? rect.top + rect.height / 2
          : 40
    const radius = Math.hypot(
      Math.max(x, window.innerWidth - x),
      Math.max(y, window.innerHeight - y),
    )

    root.style.setProperty('--theme-x', `${x}px`)
    root.style.setProperty('--theme-y', `${y}px`)
    root.style.setProperty('--theme-r', `${radius}px`)
    root.classList.add('theme-transition')
    switching = true

    try {
      const transition = document.startViewTransition(() => apply(next))
      transition.finished.finally(() => {
        switching = false
        root.classList.remove('theme-transition')
      })
    } catch {
      switching = false
      root.classList.remove('theme-transition')
      apply(next)
    }
  }

  return { theme, isDark, toggle }
})
