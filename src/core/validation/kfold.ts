import { mulberry32, shuffleInPlace } from '@/core/math/prng'

export interface Fold {
  repeat: number
  fold: number
  train: number[]
  test: number[]
}

/**
 * 重复 K 折。每次重复重新打乱，保证折间不共享测试划分。
 * 随机性全部来自 seed，便于复现与导出。
 */
export function makeRepeatedFolds(
  n: number,
  k: number,
  repeats: number,
  seed: number,
): Fold[] {
  if (k < 2) throw new Error('K 至少为 2')
  if (n < k * 2) throw new Error(`样本量 ${n} 过小，无法做 ${k} 折交叉验证`)

  const random = mulberry32(seed)
  const folds: Fold[] = []

  for (let repeat = 0; repeat < repeats; repeat++) {
    const indices = Array.from({ length: n }, (_, index) => index)
    shuffleInPlace(indices, random)

    const sizes = new Array<number>(k).fill(Math.floor(n / k))
    for (let i = 0; i < n % k; i++) sizes[i] = sizes[i]! + 1

    let cursor = 0
    for (let fold = 0; fold < k; fold++) {
      const testSize = sizes[fold]!
      const test = indices.slice(cursor, cursor + testSize)
      cursor += testSize
      const testSet = new Set(test)
      const train: number[] = []
      for (let i = 0; i < n; i++) {
        const index = indices[i]!
        if (!testSet.has(index)) train.push(index)
      }
      folds.push({ repeat, fold, train, test })
    }
  }

  return folds
}
