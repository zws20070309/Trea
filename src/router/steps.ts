export interface Step {
  path: string
  index: number
  label: string
  hint: string
}

export const steps: Step[] = [
  { path: '/', index: 0, label: '开始', hint: '选示例或导入数据' },
  { path: '/data', index: 1, label: '数据', hint: '确认列、缺失与异常' },
  { path: '/goal', index: 2, label: '目标', hint: '声明损失与验证协议' },
  { path: '/models', index: 3, label: '模型', hint: '选择 2–6 个候选' },
  { path: '/verdict', index: 4, label: '结论', hint: '能不能下结论' },
  { path: '/export', index: 5, label: '导出', hint: '表格与复现包' },
]
