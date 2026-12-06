export interface KnapsackItem {
  name: string
  weight: number
  value: number
}

export interface KnapsackResult {
  table: number[][]
  chosen: number[]
  best: number
}

export function knapsack(items: KnapsackItem[], capacity: number): KnapsackResult {
  const rows = items.length + 1
  const table: number[][] = Array.from({ length: rows }, () =>
    new Array<number>(capacity + 1).fill(0),
  )

  for (let row = 1; row < rows; row++) {
    const item = items[row - 1]!
    for (let weight = 0; weight <= capacity; weight++) {
      const skip = table[row - 1]![weight]!
      if (item.weight > weight) {
        table[row]![weight] = skip
      } else {
        table[row]![weight] = Math.max(
          skip,
          table[row - 1]![weight - item.weight]! + item.value,
        )
      }
    }
  }

  const chosen: number[] = []
  let weight = capacity
  for (let row = items.length; row > 0; row--) {
    if (table[row]![weight]! !== table[row - 1]![weight]!) {
      chosen.push(row - 1)
      weight -= items[row - 1]!.weight
    }
  }
  chosen.reverse()

  return { table, chosen, best: table[items.length]![capacity]! }
}

export const sampleItems: KnapsackItem[] = [
  { name: '帐篷', weight: 2, value: 3 },
  { name: '水', weight: 3, value: 4 },
  { name: '食物', weight: 4, value: 5 },
  { name: '相机', weight: 5, value: 6 },
  { name: '药品', weight: 1, value: 2 },
]
