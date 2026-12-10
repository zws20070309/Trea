export type CategoryId =
  | 'optimization'
  | 'evaluation'
  | 'prediction'
  | 'clustering'
  | 'graph'
  | 'simulation'
  | 'data'

export type Difficulty = '入门' | '进阶' | '挑战'

export interface Category {
  id: CategoryId
  label: string
  en: string
  blurb: string
  /** 对应 main.css 里的分类色令牌，只用于图形与标记，不用于正文 */
  colorVar: string
  glyph: string
}

export interface AlgorithmStep {
  title: string
  text: string
}

export interface AlgorithmMeta {
  id: string
  name: string
  en: string
  category: CategoryId
  tagline: string
  summary: string
  difficulty: Difficulty
  tags: string[]
  /** 核心公式的 LaTeX 源码，由 KaTeX 渲染；多行需放在 aligned / gathered / cases 环境里 */
  formula: string
  steps: AlgorithmStep[]
  pseudocode: string[]
  complexity: { time: string; space: string; note: string }
  useCases: string[]
  avoid: string[]
  pitfalls: string[]
  related: string[]
  featured?: boolean
  lab?: { label: string; to: string }
}
