import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const css = readFileSync(new URL('../src/styles/main.css', import.meta.url), 'utf8')

function token(name: string): string {
  const match = css.match(new RegExp(`--color-${name}:\\s*(#[0-9a-fA-F]{6})`))
  if (!match || !match[1]) {
    throw new Error(`token --color-${name} 未在 main.css 中定义`)
  }
  return match[1].toLowerCase()
}

function darkToken(name: string): string {
  const block = css.match(/\.dark\s*\{([\s\S]*?)\n\}/)
  const match = block?.[1]?.match(new RegExp(`--color-${name}:\\s*(#[0-9a-fA-F]{6})`))
  if (!match || !match[1]) {
    throw new Error(`暗色 token --color-${name} 未在 main.css 的 .dark 中定义`)
  }
  return match[1].toLowerCase()
}

function channel(value: number): number {
  const c = value / 255
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
}

function luminance(hex: string): number {
  const r = Number.parseInt(hex.slice(1, 3), 16)
  const g = Number.parseInt(hex.slice(3, 5), 16)
  const b = Number.parseInt(hex.slice(5, 7), 16)
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b)
}

function contrast(fg: string, bg: string): number {
  const a = luminance(fg)
  const b = luminance(bg)
  const hi = Math.max(a, b)
  const lo = Math.min(a, b)
  return (hi + 0.05) / (lo + 0.05)
}

const TEXT_ON_PAPER = [
  'ink',
  'ink-muted',
  'ink-subtle',
  'brand',
  'win',
  'equiv',
  'unknown',
  'danger',
  'proof',
] as const

const SERIES = ['s1', 's2', 's3', 's4', 's5', 's6'] as const

describe('设计令牌对比度', () => {
  it('正文类文本在白底上不低于 4.5:1', () => {
    const paper = token('paper')
    for (const name of TEXT_ON_PAPER) {
      const ratio = contrast(token(name), paper)
      expect(ratio, `--color-${name} 对比度 ${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(4.5)
    }
  })

  it('主按钮白字在主色上不低于 4.5:1', () => {
    const ratio = contrast('#ffffff', token('brand'))
    expect(ratio, `白字 / --color-brand 对比度 ${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(4.5)
  })

  it('主按钮悬停色白字不低于 4.5:1', () => {
    const ratio = contrast('#ffffff', token('brand-hover'))
    expect(ratio, `白字 / --color-brand-hover 对比度 ${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(4.5)
  })

  it('数据系列色在白底上不低于 3:1', () => {
    const paper = token('paper')
    for (const name of SERIES) {
      const ratio = contrast(token(name), paper)
      expect(ratio, `--color-${name} 对比度 ${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(3)
    }
  })

  it('六个数据系列色互不相同', () => {
    const values = SERIES.map(token)
    expect(new Set(values).size).toBe(SERIES.length)
  })

  it('暗色正文类文本在暗底上不低于 4.5:1', () => {
    const paper = darkToken('paper')
    for (const name of TEXT_ON_PAPER) {
      const ratio = contrast(darkToken(name), paper)
      expect(ratio, `暗色 --color-${name} 对比度 ${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(4.5)
    }
    expect(contrast(darkToken('accent'), paper)).toBeGreaterThanOrEqual(4.5)
  })

  it('暗色主按钮白字不低于 4.5:1', () => {
    expect(contrast('#ffffff', darkToken('brand-solid'))).toBeGreaterThanOrEqual(4.5)
    expect(contrast('#ffffff', darkToken('brand-solid-hover'))).toBeGreaterThanOrEqual(4.5)
  })

  it('暗色数据系列色在暗底上不低于 3:1', () => {
    const paper = darkToken('paper')
    for (const name of SERIES) {
      const ratio = contrast(darkToken(name), paper)
      expect(ratio, `暗色 --color-${name} 对比度 ${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(3)
    }
    const values = SERIES.map(darkToken)
    expect(new Set(values).size).toBe(SERIES.length)
  })
})
