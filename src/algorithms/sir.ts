export interface SirPoint {
  day: number
  s: number
  i: number
  r: number
}

export interface SirResult {
  points: SirPoint[]
  peakDay: number
  peakInfected: number
  r0: number
  finalSusceptible: number
}

export function simulateSir(beta: number, gamma: number, days = 160): SirResult {
  const dt = 0.1
  let s = 0.99
  let i = 0.01
  let r = 0
  const points: SirPoint[] = [{ day: 0, s, i, r }]
  let peakDay = 0
  let peakInfected = i

  for (let step = 0; step < days / dt; step++) {
    const newInfections = beta * s * i * dt
    const recoveries = gamma * i * dt
    s -= newInfections
    i += newInfections - recoveries
    r += recoveries
    s = Math.max(0, s)
    i = Math.max(0, i)
    r = Math.max(0, r)
    const day = (step + 1) * dt
    if (Math.abs(day - Math.round(day)) < 1e-9) {
      points.push({ day: Math.round(day), s, i, r })
      if (i > peakInfected) {
        peakInfected = i
        peakDay = Math.round(day)
      }
    }
  }

  return {
    points,
    peakDay,
    peakInfected,
    r0: beta / Math.max(1e-9, gamma),
    finalSusceptible: s,
  }
}
