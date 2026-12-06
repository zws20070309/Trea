import { describe, expect, it } from 'vitest'
import { FRAG, ridgeAspect, ridgeLineAt, type RidgeOpts } from '@/components/about/ink-ridges-core'

/** 在 0..1 的 uv x 上采样某条山脊的高度，返回起伏幅度 */
function amplitude(aspect: number, layer = 2): number {
  const opts: RidgeOpts = { n: 4, horizon: 0.62, seed: 7, aspect, shift: [0, 0] }
  let min = Infinity
  let max = -Infinity
  for (let i = 0; i <= 100; i++) {
    const h = ridgeLineAt(layer, i / 100, opts)
    if (h < min) min = h
    if (h > max) max = h
  }
  return max - min
}

describe('山脊：竖屏不应退化成平直灰带', () => {
  it('ridgeAspect 给窄画布设下限，宽画布保持原值', () => {
    // 竖屏手机：宽/高 约 0.6
    expect(ridgeAspect(0.6)).toBeCloseTo(1.9, 5)
    // 桌面：保持真实 aspect
    expect(ridgeAspect(2.4)).toBeCloseTo(2.4, 5)
    // 异常输入不产生 NaN
    expect(Number.isFinite(ridgeAspect(0))).toBe(true)
    expect(Number.isFinite(ridgeAspect(Number.NaN))).toBe(true)
  })

  it('竖屏的山脊起伏与桌面同量级', () => {
    const portrait = amplitude(0.6)
    const desktop = amplitude(2.4)

    // 竖屏至少保住桌面起伏的六成，且绝对值足以看出山形
    expect(portrait).toBeGreaterThan(desktop * 0.6)
    expect(portrait).toBeGreaterThan(0.02)
  })

  it('每条山脊在竖屏下都有可见起伏', () => {
    for (let layer = 0; layer < 4; layer++) {
      expect(amplitude(0.6, layer), `第 ${layer} 层山脊`).toBeGreaterThan(0.02)
    }
  })

  it('片元着色器使用 highp 整数，避免手机 16 位精度把噪声压成常数', () => {
    // GLSL ES 3.0 片元着色器的整数默认是 mediump（16 位）。
    // hashU 依赖 32 位乘法与溢出，16 位下会饱和成常数：
    // 山脊线变成水平灰带，太阳的毛边、云和颗粒全部消失。
    expect(FRAG).toMatch(/precision\s+highp\s+int\s*;/)
    expect(FRAG).toMatch(/uint\s+hashU\s*\(\s*highp\s+uvec2/)
  })
})

