/** 确定性伪随机，取值约 [-1, 1]，用于内置示例的可复现噪声 */
function noise(seed: number): number {
  const x = Math.sin(seed * 12.9898) * 43758.5453
  return (x - Math.floor(x)) * 2 - 1
}

function buildForecastSeries(): string {
  const lines = ['月份,销量']
  for (let t = 1; t <= 60; t++) {
    const year = 2021 + Math.floor((t - 1) / 12)
    const month = ((t - 1) % 12) + 1
    const value = 120 + 1.6 * t + 9 * Math.sin((2 * Math.PI * t) / 12) + 3.2 * noise(t)
    lines.push(`${year}-${String(month).padStart(2, '0')},${value.toFixed(1)}`)
  }
  return lines.join('\n')
}

function buildRegression(): string {
  const lines = ['面积,房龄,距地铁,房间数,月租金']
  for (let i = 0; i < 48; i++) {
    const area = 45 + ((i * 37) % 85) + noise(i + 1) * 3
    const age = 1 + ((i * 7) % 25)
    const metro = 0.2 + ((i * 13) % 28) / 10
    // 房间数与面积高度相关，用于触发多重共线性提示
    const rooms = Math.max(1, Math.round(area / 28) + (i % 3 === 0 ? 1 : 0))
    const rent =
      20 + 0.09 * area - 0.35 * age - 0.8 * metro + 0.6 * rooms + 2.4 * noise(i + 101)
    lines.push(
      [area.toFixed(1), age, metro.toFixed(1), rooms, Math.max(8, rent).toFixed(1)].join(','),
    )
  }
  return lines.join('\n')
}

const MESSY = [
  '\uFEFF姓名,分数,备注,日期',
  '张三,88,"第一次,补考",2024-03-01',
  '李四,—,,2024-03-02',
  '王五,９２,"含""引号""",2024/3/5',
  '张三,88,"第一次,补考",2024-03-01',
  '赵六,77,只有三列',
  '孙七,abc,异常值,2024-04-01',
  '周八,75,正常,2024-04-02',
].join('\n')

export interface Sample {
  id: string
  name: string
  description: string
  csv: string
}

export const samples: Sample[] = [
  {
    id: 'forecast',
    name: '月度销量（时序）',
    description: '60 个月，趋势 + 季节 + 噪声',
    csv: buildForecastSeries(),
  },
  {
    id: 'regression',
    name: '租金（多元回归）',
    description: '48 套，含共线特征与离群点',
    csv: buildRegression(),
  },
  {
    id: 'messy',
    name: '脏数据（边界）',
    description: '缺失、重复、全角、错列、引号',
    csv: MESSY,
  },
]
