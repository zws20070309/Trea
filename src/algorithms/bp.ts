import { mulberry32 } from '@/core/math/prng'

export interface BpSample {
  x: number
  y: number
}

export interface MlpWeights {
  w1: number[]
  b1: number[]
  w2: number[]
  b2: number
}

export class TinyMlp {
  readonly hidden: number
  weights: MlpWeights
  epoch = 0
  loss = 0

  private random: () => number

  constructor(hidden: number, seed: number) {
    this.hidden = hidden
    this.random = mulberry32(seed)
    this.weights = {
      w1: Array.from({ length: hidden }, () => (this.random() * 2 - 1) * 0.8),
      b1: Array.from({ length: hidden }, () => (this.random() * 2 - 1) * 0.3),
      w2: Array.from({ length: hidden }, () => (this.random() * 2 - 1) * 0.8),
      b2: 0,
    }
  }

  predict(x: number): number {
    const { w1, b1, w2, b2 } = this.weights
    let output = b2
    for (let index = 0; index < this.hidden; index++) {
      output += w2[index]! * Math.tanh(w1[index]! * x + b1[index]!)
    }
    return output
  }

  private trainSample(x: number, target: number, learningRate: number): number {
    const { w1, b1, w2 } = this.weights
    const hiddenValues: number[] = []
    let prediction = this.weights.b2
    for (let index = 0; index < this.hidden; index++) {
      const value = Math.tanh(w1[index]! * x + b1[index]!)
      hiddenValues.push(value)
      prediction += w2[index]! * value
    }
    const error = prediction - target
    const dOutput = 2 * error

    for (let index = 0; index < this.hidden; index++) {
      const h = hiddenValues[index]!
      const gradHidden = dOutput * w2[index]! * (1 - h * h)
      w2[index]! -= learningRate * dOutput * h
      w1[index]! -= learningRate * gradHidden * x
      b1[index]! -= learningRate * gradHidden
    }
    this.weights.b2 -= learningRate * dOutput
    return error * error
  }

  trainEpoch(samples: BpSample[], learningRate: number): number {
    let squared = 0
    for (const sample of samples) {
      squared += this.trainSample(sample.x, sample.y, learningRate)
    }
    this.epoch++
    this.loss = squared / Math.max(1, samples.length)
    return this.loss
  }

  curve(min: number, max: number, count: number): BpSample[] {
    return Array.from({ length: count }, (_, index) => {
      const x = min + ((max - min) * index) / Math.max(1, count - 1)
      return { x, y: this.predict(x) }
    })
  }
}

export function makeNonlinearData(): BpSample[] {
  const random = mulberry32(20261206)
  return Array.from({ length: 28 }, (_, index) => {
    const x = -1 + (2 * index) / 27
    const y = 0.7 * Math.sin(2.4 * x) + 0.25 * x + (random() - 0.5) * 0.08
    return { x, y }
  })
}

export function mlpLoss(model: TinyMlp, samples: BpSample[]): number {
  return (
    samples.reduce((sum, sample) => sum + (model.predict(sample.x) - sample.y) ** 2, 0) /
    Math.max(1, samples.length)
  )
}
