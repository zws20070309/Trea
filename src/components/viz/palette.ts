import type { CategoryId } from '@/data/algorithms/types'

export interface Palette {
  paper: string
  paper2: string
  paper3: string
  ink: string
  muted: string
  subtle: string
  line: string
  lineStrong: string
  brand: string
  win: string
  equiv: string
  danger: string
  series: string[]
  category: Record<CategoryId, string>
}

type PaletteValues = Omit<Palette, 'series' | 'category'> & {
  series: string[]
  category: Record<CategoryId, string>
}

let snapshot: PaletteValues | null = null

export function hexToRgb(hex: string): [number, number, number] {
  const value = hex.replace('#', '')
  const full =
    value.length === 3
      ? value
          .split('')
          .map((char) => char + char)
          .join('')
      : value
  return [
    Number.parseInt(full.slice(0, 2), 16),
    Number.parseInt(full.slice(2, 4), 16),
    Number.parseInt(full.slice(4, 6), 16),
  ]
}

function values(): PaletteValues {
  if (snapshot) return snapshot
  const style = getComputedStyle(document.documentElement)
  const read = (name: string): string => style.getPropertyValue(name).trim()
  snapshot = {
    paper: read('--color-paper'),
    paper2: read('--color-paper-2'),
    paper3: read('--color-paper-3'),
    ink: read('--color-ink'),
    muted: read('--color-ink-muted'),
    subtle: read('--color-ink-subtle'),
    line: read('--color-line'),
    lineStrong: read('--color-line-strong'),
    brand: read('--color-brand'),
    win: read('--color-win'),
    equiv: read('--color-equiv'),
    danger: read('--color-danger'),
    series: [
      read('--color-s1'),
      read('--color-s2'),
      read('--color-s3'),
      read('--color-s4'),
      read('--color-s5'),
      read('--color-s6'),
    ],
    category: {
      optimization: read('--color-cat-opt'),
      evaluation: read('--color-cat-eval'),
      prediction: read('--color-cat-pred'),
      clustering: read('--color-cat-cluster'),
      graph: read('--color-cat-graph'),
      simulation: read('--color-cat-sim'),
      data: read('--color-cat-data'),
    },
  }
  return snapshot
}

/** 主题切换后清空快照，下一次绘制会重新解析 CSS 变量。 */
export function invalidatePalette(): void {
  snapshot = null
}

/**
 * Canvas 不能解析 CSS 变量，绘制前先把设计令牌解析成实际颜色。
 * 令牌集中在 main.css，组件与脚本中不出现硬编码色值。
 * 返回带 getter 的对象：场景在 setup 时取一次，主题切换后仍能读到新值。
 */
export function readPalette(): Palette {
  return {
    get paper() {
      return values().paper
    },
    get paper2() {
      return values().paper2
    },
    get paper3() {
      return values().paper3
    },
    get ink() {
      return values().ink
    },
    get muted() {
      return values().muted
    },
    get subtle() {
      return values().subtle
    },
    get line() {
      return values().line
    },
    get lineStrong() {
      return values().lineStrong
    },
    get brand() {
      return values().brand
    },
    get win() {
      return values().win
    },
    get equiv() {
      return values().equiv
    },
    get danger() {
      return values().danger
    },
    get series() {
      return values().series
    },
    get category() {
      return values().category
    },
  }
}
