import { describe, expect, it } from 'vitest'
import { readdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import katex from 'katex'

const vizDir = fileURLToPath(new URL('../src/components/viz/', import.meta.url))

const files = readdirSync(vizDir)
  .filter((name) => name.endsWith('Viz.vue') && name !== 'HeroViz.vue')
  .sort()

interface Parsed {
  name: string
  source: string
  lines: string[]
  assignments: number[]
}

/** 从 `:pseudocode="[...]"` 中取出字符串数组（源文件里的 `\\` 还原成 `\`） */
function parsePseudocode(source: string): string[] | null {
  const block = /:pseudocode="\[([\s\S]*?)\]"/.exec(source)
  if (!block) return null
  const lines: string[] = []
  const stringLiteral = /'([^']*)'/g
  let match: RegExpExecArray | null
  while ((match = stringLiteral.exec(block[1]!)) !== null) {
    lines.push(match[1]!.replace(/\\\\/g, '\\'))
  }
  return lines
}

/** 提取所有 `codeLine.value = ...` 语句里的数字常量 */
function parseAssignments(source: string): number[] {
  const values: number[] = []
  const statement = /codeLine\.value\s*=\s*(?:\n\s*)?([^\n]+)/g
  let match: RegExpExecArray | null
  while ((match = statement.exec(source)) !== null) {
    for (const number of match[1]!.matchAll(/(?<![\w.])(\d+)(?![\w.])/g)) {
      values.push(Number(number[1]))
    }
  }
  return values
}

const parsed: Parsed[] = files.map((name) => {
  const source = readFileSync(`${vizDir}${name}`, 'utf8')
  return {
    name,
    source,
    lines: parsePseudocode(source) ?? [],
    assignments: parseAssignments(source),
  }
})

describe('Viz 伪代码与高亮', () => {
  it('覆盖除 HeroViz 外的全部可视化组件', () => {
    expect(parsed).toHaveLength(38)
  })

  it('每个组件都有伪代码数组', () => {
    for (const item of parsed) {
      expect(item.lines.length, item.name).toBeGreaterThan(0)
    }
  })

  it('每个组件至少有一个 codeLine.value 赋值', () => {
    for (const item of parsed) {
      expect(item.assignments.length, item.name).toBeGreaterThan(0)
    }
  })

  it('所有高亮下标都在伪代码行数范围内', () => {
    for (const item of parsed) {
      for (const index of item.assignments) {
        expect(index, `${item.name}: codeLine=${index}`).toBeGreaterThanOrEqual(0)
        expect(index, `${item.name}: codeLine=${index}`).toBeLessThan(item.lines.length)
      }
    }
  })

  it('每个 $...$ 片段都能被 KaTeX 解析', () => {
    for (const item of parsed) {
      for (const line of item.lines) {
        const inlineMath = /\$([^$]+)\$/g
        let match: RegExpExecArray | null
        while ((match = inlineMath.exec(line)) !== null) {
          expect(
            () =>
              katex.renderToString(match![1]!, {
                throwOnError: true,
                strict: false,
              }),
            `${item.name}: ${line}`,
          ).not.toThrow()
        }
      }
    }
  })
})
