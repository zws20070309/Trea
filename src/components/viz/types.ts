export interface MetricItem {
  label: string
  value: string
}

export interface ParamRange {
  key: string
  label: string
  min: number
  max: number
  step: number
  value: number
  suffix?: string
}
