const LANCZOS = [
  0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313,
  -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6,
  1.5056327351493116e-7,
]

export function lnGamma(z: number): number {
  if (z < 0.5) {
    return Math.log(Math.PI / Math.sin(Math.PI * z)) - lnGamma(1 - z)
  }
  let value = z - 1
  let x = LANCZOS[0]!
  for (let i = 1; i < 9; i++) x += LANCZOS[i]! / (value + i)
  const t = value + 7.5
  return 0.5 * Math.log(2 * Math.PI) + (value + 0.5) * Math.log(t) - t + Math.log(x)
}

function betaContinuedFraction(a: number, b: number, x: number): number {
  const maxIterations = 300
  const epsilon = 3e-12
  const tiny = 1e-300

  const qab = a + b
  const qap = a + 1
  const qam = a - 1

  let c = 1
  let d = 1 - (qab * x) / qap
  if (Math.abs(d) < tiny) d = tiny
  d = 1 / d
  let h = d

  for (let m = 1; m <= maxIterations; m++) {
    const m2 = 2 * m

    let aa = (m * (b - m) * x) / ((qam + m2) * (a + m2))
    d = 1 + aa * d
    if (Math.abs(d) < tiny) d = tiny
    c = 1 + aa / c
    if (Math.abs(c) < tiny) c = tiny
    d = 1 / d
    h *= d * c

    aa = (-(a + m) * (qab + m) * x) / ((a + m2) * (qap + m2))
    d = 1 + aa * d
    if (Math.abs(d) < tiny) d = tiny
    c = 1 + aa / c
    if (Math.abs(c) < tiny) c = tiny
    d = 1 / d
    const delta = d * c
    h *= delta

    if (Math.abs(delta - 1) < epsilon) break
  }

  return h
}

export function incompleteBeta(a: number, b: number, x: number): number {
  if (x <= 0) return 0
  if (x >= 1) return 1
  const factor = Math.exp(
    lnGamma(a + b) - lnGamma(a) - lnGamma(b) + a * Math.log(x) + b * Math.log(1 - x),
  )
  if (x < (a + 1) / (a + b + 2)) {
    return (factor * betaContinuedFraction(a, b, x)) / a
  }
  return 1 - (factor * betaContinuedFraction(b, a, 1 - x)) / b
}

export function tCdf(t: number, df: number): number {
  if (!Number.isFinite(t)) return t > 0 ? 1 : 0
  const x = df / (df + t * t)
  const tail = 0.5 * incompleteBeta(df / 2, 0.5, x)
  return t >= 0 ? 1 - tail : tail
}

export function tTwoSidedP(t: number, df: number): number {
  if (!Number.isFinite(t)) return 0
  return Math.min(1, Math.max(0, 2 * (1 - tCdf(Math.abs(t), df))))
}

/** 双侧临界值：tCdf 的二分反解 */
export function tQuantile(probability: number, df: number): number {
  const target = 1 - (1 - probability) / 2
  let low = 0
  let high = 100
  for (let i = 0; i < 200; i++) {
    const mid = (low + high) / 2
    if (tCdf(mid, df) < target) low = mid
    else high = mid
  }
  return (low + high) / 2
}

function lowerGammaRegularized(a: number, x: number): number {
  if (x <= 0) return 0

  if (x < a + 1) {
    let ap = a
    let sum = 1 / a
    let term = sum
    for (let n = 1; n < 300; n++) {
      ap += 1
      term *= x / ap
      sum += term
      if (Math.abs(term) < Math.abs(sum) * 1e-13) break
    }
    return sum * Math.exp(-x + a * Math.log(x) - lnGamma(a))
  }

  const tiny = 1e-300
  let b = x + 1 - a
  let c = 1 / tiny
  let d = 1 / b
  let h = d
  for (let i = 1; i < 300; i++) {
    const an = -i * (i - a)
    b += 2
    d = an * d + b
    if (Math.abs(d) < tiny) d = tiny
    c = b + an / c
    if (Math.abs(c) < tiny) c = tiny
    d = 1 / d
    const delta = d * c
    h *= delta
    if (Math.abs(delta - 1) < 1e-13) break
  }
  return 1 - Math.exp(-x + a * Math.log(x) - lnGamma(a)) * h
}

/** 卡方分布上尾概率 */
export function chi2UpperP(statistic: number, df: number): number {
  if (df <= 0) return Number.NaN
  const value = 1 - lowerGammaRegularized(df / 2, statistic / 2)
  return Math.min(1, Math.max(0, value))
}
