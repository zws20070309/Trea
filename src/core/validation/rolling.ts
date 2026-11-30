export interface RollingSplit {
  trainEnd: number
  testIndex: number
}

/**
 * 滚动原点：扩展窗口，一步预测。训练段至少 10 个点。
 * 返回每一个测试点的切分，测试点严格在训练点之后。
 */
export function rollingOrigins(n: number, trainRatio = 0.7): RollingSplit[] {
  const initial = Math.max(10, Math.min(n - 1, Math.floor(n * trainRatio)))
  const splits: RollingSplit[] = []
  for (let testIndex = initial; testIndex < n; testIndex++) {
    splits.push({ trainEnd: testIndex, testIndex })
  }
  return splits
}
