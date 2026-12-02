import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { buildBundle, bundleToZip } from '@/core/export/bundle'
import { runComparison } from '@/core/validation/run'
import { decide } from '@/core/verdict/decide'
import { buildReasons } from '@/core/verdict/reasons'

function fixture() {
  const x: number[][] = []
  const y: number[] = []
  for (let i = 0; i < 60; i++) {
    x.push([i, Math.sin(i)])
    y.push(2 + 3 * i + 0.4 * Math.sin(i * 1.7))
  }

  const result = runComparison({
    mode: 'regression',
    x,
    y,
    familyIds: ['ols', 'tree'],
    repetitions: 2,
    folds: 5,
    seed: 99,
    mainMetric: 'rmse',
  })
  const verdict = decide(result)
  const reasons = buildReasons({ result, verdict, x, y })
  const files = buildBundle(result, verdict, reasons, {
    datasetName: '单元测试数据',
    createdAt: '2026-11-30T00:00:00.000Z',
    software: '白箱 test',
  })
  return { result, verdict, reasons, files }
}

function forecastFixture() {
  const y = Array.from({ length: 60 }, (_, i) => 120 + 1.6 * i + 9 * Math.sin((2 * Math.PI * i) / 12))
  const result = runComparison({
    mode: 'forecast',
    x: [],
    y,
    familyIds: ['naive', 'drift', 'mean'],
    repetitions: 1,
    folds: 5,
    seed: 5,
    mainMetric: 'rmse',
  })
  const verdict = decide(result)
  return buildBundle(result, verdict, [], {
    datasetName: '时序单元测试',
    createdAt: '2026-11-30T00:00:00.000Z',
    software: '白箱 test',
  })
}

const pythonAvailable = spawnSync('python', ['--version']).status === 0

describe('复现包', () => {
  it('包含全部必需文件', () => {
    const { files } = fixture()
    const names = files.map((file) => file.name).sort()
    expect(names).toEqual(
      [
        'README.txt',
        'evaluate.py',
        'fold_metrics.csv',
        'manifest.json',
        'methods.md',
        'metrics.md',
        'metrics.tex',
        'predictions.csv',
      ].sort(),
    )
  })

  it('结果表含结论、两两检验与组合参考行', () => {
    const { files } = fixture()
    const markdown = files.find((file) => file.name === 'metrics.md')!.content
    expect(markdown).toContain('## 结论')
    expect(markdown).toContain('## 结果表')
    expect(markdown).toContain('## 两两检验')
    expect(markdown).toContain('mean_of_fold_metrics')
    expect(markdown).toContain('## 局限性')
    expect(markdown).toContain('等权组合（参考）')
    expect(markdown).toContain('repeat=0, fold=0')
    expect(markdown).not.toContain('重算全部指标')
  })

  it('manifest 记录复现范围、数据指纹与判定证据', () => {
    const { result, verdict, reasons } = fixture()
    const files = buildBundle(result, verdict, reasons, {
      datasetName: '单元测试数据',
      createdAt: '2026-11-30T00:00:00.000Z',
      software: '白箱 test',
      dataSha256: 'abc123',
    })
    const manifest = JSON.parse(
      files.find((file) => file.name === 'manifest.json')!.content,
    ) as { recompute_scope: string; data_sha256: string; pairwise: unknown[]; reasons: unknown[] }
    expect(manifest.recompute_scope).toBe('repeat=0,fold=0')
    expect(manifest.data_sha256).toBe('abc123')
    expect(manifest.pairwise.length).toBeGreaterThan(0)
    expect(Array.isArray(manifest.reasons)).toBe(true)
  })

  it('恶意文件名不会注入 Markdown 结构', () => {
    const { result, verdict } = fixture()
    const files = buildBundle(result, verdict, [], {
      datasetName: '![p](https://audit.invalid/x.png) # report.csv',
      createdAt: '2026-11-30T00:00:00.000Z',
      software: '白箱 test',
    })
    const markdown = files.find((file) => file.name === 'metrics.md')!.content
    const manifest = files.find((file) => file.name === 'manifest.json')!.content
    expect(markdown).not.toContain('![p](https://audit.invalid')
    expect(markdown).toContain('\\!\\[p\\]\\(https://audit\\.invalid/x\\.png\\)')
    // manifest 保留原始文件名，供机器核对；展示层才做转义
    expect(JSON.parse(manifest).dataset).toBe('![p](https://audit.invalid/x.png) # report.csv')
  })

  it('时序结果表包含 MASE 与 MAPE 列', () => {
    const files = forecastFixture()
    const markdown = files.find((file) => file.name === 'metrics.md')!.content
    const latex = files.find((file) => file.name === 'metrics.tex')!.content
    expect(markdown).toContain('| MASE | MAPE |')
    expect(latex).toContain('MASE & MAPE')
  })

  it('预测行数与导出块匹配', () => {
    const { result, files } = fixture()
    const csv = files.find((file) => file.name === 'predictions.csv')!.content
    const rows = csv.trim().split('\n').slice(1)
    expect(rows).toHaveLength(result.exportBlock!.indices.length * result.models.length)
  })

  it('zip 以 PK 魔数开头且含中央目录', async () => {
    const { files } = fixture()
    const blob = bundleToZip(files)
    const bytes = new Uint8Array(await blob.arrayBuffer())
    expect(Array.from(bytes.slice(0, 4))).toEqual([0x50, 0x4b, 0x03, 0x04])
    const text = new TextDecoder().decode(bytes.slice(-22))
    expect(text.includes('PK')).toBe(true)
  })
})

describe('Python 交叉复算', () => {
  it.skipIf(!pythonAvailable)('evaluate.py 与导出指标在 1e-9 内一致', () => {
    const { files } = fixture()
    const dir = mkdtempSync(join(tmpdir(), 'whitebox-parity-'))
    try {
      for (const file of files) {
        writeFileSync(join(dir, file.name), file.content, 'utf8')
      }
      const run = spawnSync('python', ['evaluate.py'], { cwd: dir, encoding: 'utf8' })
      const output = `${run.stdout ?? ''}${run.stderr ?? ''}`
      expect(run.status, output).toBe(0)
      expect(output).toContain('通过')
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})
