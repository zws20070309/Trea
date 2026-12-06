import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const SRC_ROOT = fileURLToPath(new URL('../src', import.meta.url))

function walk(directory: string): string[] {
  const files: string[] = []
  for (const name of readdirSync(directory)) {
    const path = join(directory, name)
    if (statSync(path).isDirectory()) files.push(...walk(path))
    else files.push(path)
  }
  return files
}

const COLOR_LITERAL = /#[0-9a-fA-F]{3,8}\b/g

describe('设计令牌收口', () => {
  it('组件与脚本中不出现硬编码色值', () => {
    const offenders: string[] = []

    for (const file of walk(SRC_ROOT)) {
      if (!/\.(vue|ts)$/.test(file)) continue
      const text = readFileSync(file, 'utf8')
      for (const match of text.matchAll(COLOR_LITERAL)) {
        offenders.push(`${file.replace(SRC_ROOT, 'src')}: ${match[0]}`)
      }
    }

    expect(offenders, `请改用 main.css 中的设计令牌：\n${offenders.join('\n')}`).toEqual([])
  })
})
