export interface OdePoint {
  t: number
  n: number
}

export function logisticDerivative(r: number, k: number, n: number): number {
  return r * n * (1 - n / Math.max(1e-9, k))
}

/** 用四阶 Runge-Kutta 解 logistic 方程 dN/dt = rN(1 − N/K) */
export function simulateLogistic(
  r: number,
  k: number,
  initial: number,
  tMax = 12,
  dt = 0.04,
): OdePoint[] {
  const points: OdePoint[] = [{ t: 0, n: initial }]
  let n = initial
  for (let t = 0; t < tMax; t += dt) {
    const k1 = logisticDerivative(r, k, n)
    const k2 = logisticDerivative(r, k, n + (dt / 2) * k1)
    const k3 = logisticDerivative(r, k, n + (dt / 2) * k2)
    const k4 = logisticDerivative(r, k, n + dt * k3)
    n += (dt / 6) * (k1 + 2 * k2 + 2 * k3 + k4)
    points.push({ t: t + dt, n })
  }
  return points
}

export interface Equilibrium {
  value: number
  derivative: number
  stable: boolean
}

/** Logistic 方程的解析解：N(t)=K/(1+(K/N₀−1)e^{−rt})，N₀=0 时恒为 0 */
export function logisticExact(r: number, k: number, initial: number, t: number): number {
  if (initial <= 0) return 0
  return k / (1 + (k / initial - 1) * Math.exp(-r * t))
}

/** 一维自治方程 dx/dt=f(x) 的平衡点与稳定性：f′(x*)<0 稳定，f′(x*)>0 不稳定 */
export function logisticEquilibria(r: number, k: number): Equilibrium[] {
  return [
    { value: 0, derivative: r, stable: r < 0 },
    { value: k, derivative: -r, stable: r > 0 },
  ]
}
