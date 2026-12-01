export interface Step {
  path: string
  index: number
  label: string
  hint: string
}

export const steps: Step[] = [
  { path: '/lab/data', index: 1, label: '数据', hint: '确认列、缺失与异常' },
  { path: '/lab/goal', index: 2, label: '目标', hint: '声明损失与验证协议' },
  { path: '/lab/models', index: 3, label: '模型', hint: '选择 2–6 个候选' },
  { path: '/lab/verdict', index: 4, label: '结论', hint: '能不能下结论' },
  { path: '/lab/export', index: 5, label: '导出', hint: '表格与复现包' },
]
