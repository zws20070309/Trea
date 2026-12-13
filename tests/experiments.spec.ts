import { describe, expect, it } from 'vitest'
import {
  SALES_DATA_ID,
  SALES_DATA_SEED,
  SALES_DEFAULT_AMPLITUDE,
  SALES_GENERATOR_VERSION,
  benchmarkDatasets,
  generateSalesSeries,
  type SeriesPayload,
} from '@/data/benchmarks'
import {
  DEFAULT_EXPERIMENT_SPEC,
  EXPERIMENT_MODELS,
  ROLLING_EXPERIMENT_SPEC,
  SEASON_OFF_SPEC,
  createExperimentSpec,
} from '@/core/experiments/spec'
import type { ExperimentModelId } from '@/core/experiments/spec'
import {
  PAIRED_SEEDS,
  buildEvaluationPlan,
  compareExperimentRuns,
  estimateYoyIncrement,
  forecastModel,
  runExperiment,
  runPairedNoiseExperiment,
  runReplenishmentExperiment,
  runSeasonToggleExperiment,
  type ExperimentRun,
} from '@/core/experiments/runner'
import { SALES_EXPERIMENT_QUESTION, buildEvidence } from '@/core/experiments/evidence'

function modelRmse(run: ExperimentRun, id: ExperimentModelId): number {
  const model = run.models.find((entry) => entry.modelId === id)
  expect(model, `应有模型 ${id}`).toBeDefined()
  expect(model?.rmse).not.toBeNull()
  return model!.rmse!
}

function modelPoint(run: ExperimentRun, id: ExperimentModelId, month: number) {
  const model = run.models.find((entry) => entry.modelId === id)
  const index = run.months.indexOf(month)
  expect(model, `应有模型 ${id}`).toBeDefined()
  expect(index, `应有目标月 ${month}`).toBeGreaterThanOrEqual(0)
  const point = model!.points[index]
  expect(point).toBeDefined()
  return point!
}

function summaryOf(paired: ReturnType<typeof runPairedNoiseExperiment>, id: ExperimentModelId) {
  const found = paired.models.find((entry) => entry.modelId === id)
  expect(found, `应有模型 ${id}`).toBeDefined()
  return found!
}

/*
 * 数值验收说明：验收表按未舍入结果计算、再显示三位。测试用 toBeCloseTo(…, 3) 比较三位显示值，
 * 容差为 ±0.0005，比任务允许的 ±0.001 末位舍入误差更严；实现内部始终保留未舍入预测值。
 */
describe('销量 A 生成器（sales-60）', () => {
  it('固定种子复现前三条与既有数据集，且导出值未被改写', () => {
    const series = generateSalesSeries()
    expect(series.values).toHaveLength(60)
    expect(series.values.slice(0, 3)).toEqual([122.9, 131.7, 131.8])
    expect(series.generatorVersion).toBe(SALES_GENERATOR_VERSION)

    const dataset = benchmarkDatasets.find((entry) => entry.id === SALES_DATA_ID)
    expect(dataset).toBeDefined()
    const payload = dataset!.payload as SeriesPayload
    expect(payload.values).toEqual(series.values)
    expect(payload.horizon).toBe(12)
    expect(payload.unit).toBe('件')
  })

  it('关闭季节只改 A，噪声向量与期数逐项不变', () => {
    const seasonal = generateSalesSeries({ amplitude: SALES_DEFAULT_AMPLITUDE })
    const flat = generateSalesSeries({ amplitude: 0 })
    expect(flat.noise).toEqual(seasonal.noise)
    expect(flat.values).not.toEqual(seasonal.values)
    expect(flat.seed).toBe(SALES_DATA_SEED)
  })
})

describe('冻结实验配置', () => {
  it('默认配置冻结 48/12、种子、模型与阈值', () => {
    expect(DEFAULT_EXPERIMENT_SPEC.data.amplitude).toBe(9.5)
    expect(DEFAULT_EXPERIMENT_SPEC.data.seed).toBe(SALES_DATA_SEED)
    expect(DEFAULT_EXPERIMENT_SPEC.data.trainSize).toBe(48)
    expect(DEFAULT_EXPERIMENT_SPEC.data.testSize).toBe(12)
    expect(DEFAULT_EXPERIMENT_SPEC.protocol.targetStart).toBe(49)
    expect(DEFAULT_EXPERIMENT_SPEC.protocol.targetEnd).toBe(60)
    expect(DEFAULT_EXPERIMENT_SPEC.protocol.metric).toBe('RMSE')
    expect(DEFAULT_EXPERIMENT_SPEC.protocol.unit).toBe('件')
    expect(DEFAULT_EXPERIMENT_SPEC.models).toHaveLength(7)
    expect(DEFAULT_EXPERIMENT_SPEC.models.map((model) => model.id)).toEqual([
      'drift',
      'ols-trend',
      'holt',
      'naive',
      'mean',
      'last-year',
      'yoy-increment',
    ])
    expect(EXPERIMENT_MODELS.map((model) => model.id)).toEqual(
      DEFAULT_EXPERIMENT_SPEC.models.map((model) => model.id),
    )
    expect(DEFAULT_EXPERIMENT_SPEC.thresholds.visibleGap).toBe(1)
    expect(DEFAULT_EXPERIMENT_SPEC.thresholds.note).toContain('不是显著性阈值')
  })

  it('配置不可被就地修改，子实验保留父配置标识', () => {
    expect(Object.isFrozen(DEFAULT_EXPERIMENT_SPEC)).toBe(true)
    expect(Object.isFrozen(DEFAULT_EXPERIMENT_SPEC.data)).toBe(true)
    expect(Object.isFrozen(DEFAULT_EXPERIMENT_SPEC.models)).toBe(true)
    expect(SEASON_OFF_SPEC.data.amplitude).toBe(0)
    expect(SEASON_OFF_SPEC.variantOf).toBe(DEFAULT_EXPERIMENT_SPEC.specId)
    expect(SEASON_OFF_SPEC.changed).toContain('9.5 → 0')

    const custom = createExperimentSpec({ amplitude: 4 })
    expect(custom.data.amplitude).toBe(4)
    expect(DEFAULT_EXPERIMENT_SPEC.data.amplitude).toBe(9.5)
  })
})

describe('七法主实验（A=9.5，第 49–60 月）', () => {
  const run = runExperiment(DEFAULT_EXPERIMENT_SPEC)

  it('逐法 RMSE 对齐验收表', () => {
    const expected: [ExperimentModelId, number][] = [
      ['drift', 6.885],
      ['ols-trend', 6.943],
      ['holt', 9.016],
      ['naive', 10.326],
      ['mean', 45.962],
      ['last-year', 17.294],
      ['yoy-increment', 2.815],
    ]
    for (const [id, value] of expected) {
      expect(modelRmse(run, id)).toBeCloseTo(value, 3)
    }
  })

  it('运行记录含计划键、逐期预测与误差分解', () => {
    expect(run.runId).toBe(`run:${DEFAULT_EXPERIMENT_SPEC.specId}`)
    expect(run.planKey).toContain('train=1-48')
    expect(run.planKey).toBe(run.plan.planKey)
    expect(run.mode).toBe('annual')
    expect(run.unit).toBe('件')
    expect(run.plan.planKey).toContain('train=1-48')
    expect(run.plan.planKey).toContain('target=49-60')
    expect(run.plan.entries).toHaveLength(7 * 12)
    expect(run.plan.entries[0]?.key).toContain(run.plan.planKey)
    expect(buildEvaluationPlan(DEFAULT_EXPERIMENT_SPEC).entries).toHaveLength(84)
    expect(run.actual).toHaveLength(12)
    expect(run.actual[3]).toBe(208)

    const point = modelPoint(run, 'yoy-increment', 52)
    expect(point.signedError).toBeCloseTo(point.actual - point.predicted, 12)
    expect(point.absoluteError).toBeCloseTo(Math.abs(point.signedError), 12)
    expect(point.squaredError).toBeCloseTo(point.signedError ** 2, 10)

    for (const model of run.models) {
      expect(model.status).toBe('ok')
      expect(model.failureReason).toBeNull()
      expect(model.points).toHaveLength(12)
      expect(model.rmse).not.toBeNull()
      expect(model.mae).not.toBeNull()
    }
    expect(run.leaderboard[0]?.modelId).toBe('yoy-increment')
    expect(run.leaderboard.map((entry) => entry.rmse)).toEqual(
      [...run.leaderboard.map((entry) => entry.rmse)].sort((a, b) => a - b),
    )
    expect(run.failures).toEqual([])
  })

  it('第 52 月与第 57 月可手算复核', () => {
    const train = generateSalesSeries().values.slice(0, 48)
    expect(estimateYoyIncrement(train)).toBeCloseTo(18.780555, 5)

    const month52 = modelPoint(run, 'yoy-increment', 52)
    expect(month52.predicted).toBeCloseTo(209.5806, 4)
    expect(month52.actual).toBe(208)
    expect(month52.signedError).toBeCloseTo(-1.5806, 4)

    const drift57 = modelPoint(run, 'drift', 57)
    expect(drift57.predicted).toBeCloseTo(206.6617, 4)
    expect(drift57.actual).toBe(193.9)
    expect(drift57.signedError).toBeCloseTo(-12.7617, 4)
  })
})

describe('关闭季节（A=0，同一噪声）', () => {
  const toggle = runSeasonToggleExperiment()

  it('Holt 与其余对照按同一协议重算', () => {
    expect(toggle.seasonOff.spec.data.amplitude).toBe(0)
    expect(toggle.seasonal.spec.specId).toBe(DEFAULT_EXPERIMENT_SPEC.specId)
    expect(modelRmse(toggle.seasonOff, 'holt')).toBeCloseTo(2.042, 3)
    expect(modelRmse(toggle.seasonOff, 'drift')).toBeCloseTo(2.447, 3)
    expect(modelRmse(toggle.seasonOff, 'ols-trend')).toBeCloseTo(2.149, 3)
    expect(modelRmse(toggle.seasonOff, 'naive')).toBeCloseTo(10.833, 3)
    expect(modelRmse(toggle.seasonOff, 'last-year')).toBeCloseTo(17.302, 3)
    expect(modelRmse(toggle.seasonOff, 'yoy-increment')).toBeCloseTo(2.811, 3)
    // 指南 A=0 表的 Mean 46.934 实为 30 个种子的平均值；单条序列在此为 46.083，故不写入验收。
    expect(modelRmse(toggle.seasonOff, 'mean')).toBeCloseTo(46.083, 3)
  })

  it('并排对照只记录 A 的改动，A=9.5 结果可恢复', () => {
    expect(toggle.comparison.comparable).toBe(true)
    expect(toggle.comparison.sameTruth).toBe(false)
    expect(toggle.comparison.differences).toContain('生成参数 A：9.5 → 0')
    expect(toggle.comparison.rows).toHaveLength(7)
    expect(toggle.comparison.rows.find((row) => row.modelId === 'yoy-increment')?.delta)
      .toBeCloseTo(-0.0037, 3)

    const restored = runExperiment(DEFAULT_EXPERIMENT_SPEC)
    expect(restored.runId).toBe(toggle.seasonal.runId)
    expect(modelRmse(restored, 'drift')).toBeCloseTo(6.885, 3)
    expect(modelRmse(restored, 'holt')).toBeCloseTo(9.016, 3)
  })
})

describe('30 个噪声种子配对实验', () => {
  const paired = runPairedNoiseExperiment()

  it('种子范围含首尾，每个种子有/无季节共用噪声与协议', () => {
    expect(PAIRED_SEEDS).toHaveLength(30)
    expect(PAIRED_SEEDS[0]).toBe(20260304)
    expect(PAIRED_SEEDS[29]).toBe(20260333)
    expect(paired.perSeed).toHaveLength(30)
    expect(paired.perSeed[0]?.seed).toBe(20260304)
    expect(paired.perSeed[29]?.seed).toBe(20260333)
    for (const entry of paired.perSeed) {
      expect(entry.seasonal.months).toEqual(entry.seasonOff.months)
      expect(entry.seasonal.spec.data.seed).toBe(entry.seed)
      expect(entry.seasonOff.spec.data.seed).toBe(entry.seed)
      expect(entry.seasonal.spec.data.amplitude).toBe(9.5)
      expect(entry.seasonOff.spec.data.amplitude).toBe(0)
      expect(entry.seasonal.actual).not.toEqual(entry.seasonOff.actual)
      expect(entry.seasonal.plan.planKey).toContain(String(entry.seed))
      expect(entry.seasonal.models).toHaveLength(7)
      expect(entry.seasonOff.models).toHaveLength(7)
      for (const model of [...entry.seasonal.models, ...entry.seasonOff.models]) {
        expect(model.points).toHaveLength(12)
      }
    }
  })

  it('每条序列独立算 RMSE 后再平均，不池化', () => {
    expect(paired.method).toContain('不池化')
    expect(summaryOf(paired, 'yoy-increment').seasonalMeanRmse).toBeCloseTo(2.399, 3)
    expect(summaryOf(paired, 'yoy-increment').seasonOffMeanRmse).toBeCloseTo(2.404, 3)
    expect(summaryOf(paired, 'ols-trend').seasonalMeanRmse).toBeCloseTo(7.397, 3)
    expect(summaryOf(paired, 'ols-trend').seasonOffMeanRmse).toBeCloseTo(1.713, 3)
    expect(summaryOf(paired, 'drift').seasonalMeanRmse).toBeCloseTo(7.088, 3)
    expect(summaryOf(paired, 'drift').seasonOffMeanRmse).toBeCloseTo(2.577, 3)

    const manual =
      paired.perSeed.reduce((sum, entry) => sum + (entry.seasonal.models.find(
        (model) => model.modelId === 'yoy-increment',
      )?.rmse ?? Number.NaN), 0) / paired.perSeed.length
    expect(manual).toBeCloseTo(summaryOf(paired, 'yoy-increment').seasonalMeanRmse, 10)
  })

  it('最低次数与指南一致：有季节新对照二 30/30；无季节 OLS 22、Holt 4、Drift 3、新对照二 1', () => {
    expect(summaryOf(paired, 'yoy-increment').seasonalWins).toBe(30)
    expect(summaryOf(paired, 'ols-trend').seasonOffWins).toBe(22)
    expect(summaryOf(paired, 'holt').seasonOffWins).toBe(4)
    expect(summaryOf(paired, 'drift').seasonOffWins).toBe(3)
    expect(summaryOf(paired, 'yoy-increment').seasonOffWins).toBe(1)
    expect(summaryOf(paired, 'naive').seasonOffWins).toBe(0)
    expect(summaryOf(paired, 'mean').seasonOffWins).toBe(0)
    expect(summaryOf(paired, 'last-year').seasonOffWins).toBe(0)
  })
})

describe('年初一次订货 / 每月补货', () => {
  const replenish = runReplenishmentExperiment()

  it('同一销量与真值，只改变可用信息与决策时点', () => {
    expect(replenish.annual.actual).toEqual(replenish.rolling.actual)
    expect(replenish.annual.months).toEqual(replenish.rolling.months)
    expect(replenish.annual.mode).toBe('annual')
    expect(replenish.rolling.mode).toBe('rolling')
    expect(replenish.rolling.plan.entries.every((entry) => entry.horizon === 1)).toBe(true)
    expect(replenish.rolling.models.every((model) => model.points.length === 12)).toBe(true)
  })

  it('滚动末值/OLS/Drift 数值与名次反转可复核', () => {
    expect(modelRmse(replenish.rolling, 'naive')).toBeCloseTo(4.881, 3)
    expect(modelRmse(replenish.rolling, 'ols-trend')).toBeCloseTo(7.133, 3)
    expect(modelRmse(replenish.rolling, 'drift')).toBeCloseTo(4.613, 3)

    const naive = replenish.rows.find((row) => row.modelId === 'naive')
    const ols = replenish.rows.find((row) => row.modelId === 'ols-trend')
    expect(naive?.annualRank).toBe(5)
    expect(naive?.rollingRank).toBe(3)
    expect(ols?.annualRank).toBe(3)
    expect(ols?.rollingRank).toBe(4)
    expect(naive?.rankChanged).toBe(true)
    expect(ols?.rankChanged).toBe(true)
    expect(naive?.rmseChange).toBeLessThan(0)
    expect(ols?.rmseChange).toBeGreaterThan(0)
  })
})

describe('T04 改未来真值不影响已冻结预测', () => {
  const truth = generateSalesSeries().values

  /** 从第 fromMonth 期起只改未来真值；第 1…fromMonth−1 期（训练/历史）逐项保持原值 */
  function patchFutureTruth(
    values: number[],
    fromMonth: number,
    shift: (month: number) => number,
  ): number[] {
    return values.map((value, index) =>
      index + 1 >= fromMonth ? value + shift(index + 1) : value,
    )
  }

  function pointsOf(run: ExperimentRun, id: ExperimentModelId) {
    const model = run.models.find((entry) => entry.modelId === id)
    expect(model, `应有模型 ${id}`).toBeDefined()
    return new Map(model!.points.map((point) => [point.month, point]))
  }

  it('annual：第 49–60 月真值改变后七法预测逐点不变，RMSE 只随真值重算', () => {
    const original = runExperiment(DEFAULT_EXPERIMENT_SPEC, truth)
    expect(original.actual).toEqual(truth.slice(48, 60))
    const patchedTruth = patchFutureTruth(truth, 49, (month) => 40 + (month - 48) ** 2)
    const patched = runExperiment(DEFAULT_EXPERIMENT_SPEC, patchedTruth)

    expect(patched.spec.specId).toBe(original.spec.specId)
    expect(patched.months).toEqual(original.months)
    expect(patched.train).toEqual(original.train)
    expect(patched.train).toEqual(truth.slice(0, 48))
    expect(patched.actual).not.toEqual(original.actual)

    for (const model of original.models) {
      const other = patched.models.find((entry) => entry.modelId === model.modelId)
      expect(other, `应有模型 ${model.modelId}`).toBeDefined()

      const frozen = model.points.map((point) => point.predicted)
      expect(frozen).toHaveLength(12)
      expect(other!.points.map((point) => point.predicted)).toEqual(frozen)

      // 预测只由第 1–48 月训练段决定：同一训练段重算得到逐位相同的 12 期预测
      const again = forecastModel(model.modelId, original.train, 12, model.hyperparams)
      expect(again.ok).toBe(true)
      if (again.ok) expect(again.forecast).toEqual(frozen)

      // 指标随真值变化：同一份预测配上新真值重算 RMSE
      expect(other!.points.map((point) => point.actual)).toEqual(patched.actual)
      const manualRmse = Math.sqrt(
        other!.points.reduce((sum, point) => sum + (point.actual - point.predicted) ** 2, 0) /
          other!.points.length,
      )
      expect(other!.rmse).not.toBeNull()
      expect(other!.rmse).toBeCloseTo(manualRmse, 12)
      expect(Math.abs(other!.rmse! - model.rmse!)).toBeGreaterThan(1e-9)
    }

    // 同一生成参数却改动了真值：可以并排看数，但不能声称「可对照」
    const comparison = compareExperimentRuns(original, patched)
    expect(comparison.sameTruth).toBe(false)
    expect(comparison.comparable).toBe(false)
    expect(comparison.differences.join('｜')).toContain('同一生成参数下评测真值不同')
    for (const row of comparison.rows) {
      const before = original.models.find((model) => model.modelId === row.modelId)
      const after = patched.models.find((model) => model.modelId === row.modelId)
      expect(row.status).toBe('ok')
      expect(row.rmseA).toBeCloseTo(before!.rmse!, 12)
      expect(row.rmseB).toBeCloseTo(after!.rmse!, 12)
      expect(row.delta).toBeCloseTo(after!.rmse! - before!.rmse!, 12)
    }
  })

  it('rolling：每个预测只用当时可见数据，改第 t 月之后的真值不动第 49–t 月既有预测', () => {
    const original = runExperiment(ROLLING_EXPERIMENT_SPEC, truth)
    expect(original.mode).toBe('rolling')
    expect(original.months[0]).toBe(49)
    expect(original.months[11]).toBe(60)

    // 第 t 月的单步预测可以只用第 1…t−1 月重算出来：当时看不到第 t 月及以后的真值
    for (const model of original.models) {
      for (const point of model.points) {
        const visible = forecastModel(
          model.modelId,
          truth.slice(0, point.month - 1),
          1,
          model.hyperparams,
        )
        expect(visible.ok, `${model.modelId} 第 ${point.month} 月应可用历史窗口拟合`).toBe(true)
        if (visible.ok) expect(point.predicted).toBe(visible.forecast[0])
      }
    }

    for (const cut of [49, 52, 55, 58]) {
      const patched = runExperiment(
        ROLLING_EXPERIMENT_SPEC,
        patchFutureTruth(truth, cut + 1, (month) => (month - cut) * 30),
      )
      expect(patched.actual).not.toEqual(original.actual)

      for (const model of original.models) {
        const after = pointsOf(patched, model.modelId)
        for (const point of model.points) {
          if (point.month > cut) continue
          expect(after.get(point.month)?.predicted, `${model.modelId} 第 ${point.month} 月`).toBe(
            point.predicted,
          )
        }
      }

      // 末值对照：第 cut+1 月仍只用第 cut 月及更早的数据，第 cut+2 月才会读到被改动的真值
      const naiveBefore = pointsOf(original, 'naive')
      const naiveAfter = pointsOf(patched, 'naive')
      expect(naiveAfter.get(cut + 1)?.predicted).toBe(naiveBefore.get(cut + 1)?.predicted)
      expect(naiveAfter.get(cut + 2)?.predicted).not.toBe(naiveBefore.get(cut + 2)?.predicted)

      // 预测前缀冻结，但指标按新真值重算
      const naiveModelBefore = original.models.find((model) => model.modelId === 'naive')!
      const naiveModelAfter = patched.models.find((model) => model.modelId === 'naive')!
      expect(Math.abs(naiveModelAfter.rmse! - naiveModelBefore.rmse!)).toBeGreaterThan(1e-9)
    }
  })
})

describe('失败原因与非法输入', () => {
  it('训练期不足时返回明确原因，而不是补零或截断', () => {
    const holt = forecastModel('holt', [1], 12)
    expect(holt.ok).toBe(false)
    if (!holt.ok) expect(holt.reason).toContain('不足 2 期')

    const yoy = forecastModel('yoy-increment', new Array<number>(18).fill(1), 12)
    expect(yoy.ok).toBe(false)
    if (!yoy.ok) expect(yoy.reason).toContain('24 期')

    const lastYear = forecastModel('last-year', [1, 2, 3], 12)
    expect(lastYear.ok).toBe(false)
    if (!lastYear.ok) expect(lastYear.reason).toContain('12 期')

    const horizon = forecastModel('naive', [1, 2], 0)
    expect(horizon.ok).toBe(false)
    if (!horizon.ok) expect(horizon.reason).toContain('正整数')
  })

  it('序列短于评测终点时直接报错，不静默缩短评测', () => {
    expect(() => runExperiment(DEFAULT_EXPERIMENT_SPEC, new Array<number>(30).fill(1))).toThrow(
      RangeError,
    )
  })
})

describe('证据记录', () => {
  const toggle = runSeasonToggleExperiment()
  const evidence = buildEvidence({
    seasonal: toggle.seasonal,
    seasonOff: toggle.seasonOff,
    studentFields: { priorJudgment: '我原本选 Holt' },
  })

  it('含问题、版本、唯一改动与不做显著性的声明', () => {
    expect(evidence.question).toBe(SALES_EXPERIMENT_QUESTION)
    expect(evidence.version.generator).toContain(SALES_GENERATOR_VERSION)
    expect(evidence.runId).toBe(toggle.seasonal.runId)
    expect(evidence.controlRunId).toBe(toggle.seasonOff.runId)
    expect(evidence.change).toContain('9.5 → 0')
    expect(evidence.comparable).toBe(true)
    expect(evidence.sameTruth).toBe(false)
    expect(evidence.evidenceStrength).toBe('descriptive')
    expect(evidence.significance).toBe('not-tested')
    expect(evidence.limitations.length).toBeGreaterThanOrEqual(5)
    expect(evidence.limitations.join('')).toContain('未做显著性检验')
  })

  it('表格保留原始数值并生成展示行', () => {
    expect(evidence.table.rows).toHaveLength(7)
    expect(evidence.table.columns).toHaveLength(6)
    const yoy = evidence.table.rows.find((row) => row.modelId === 'yoy-increment')
    expect(yoy).toBeDefined()
    expect(yoy?.seasonalRmse).toBeCloseTo(2.815, 3)
    expect(yoy?.seasonOffRmse).toBeCloseTo(2.811, 3)
    expect(yoy?.delta).toBeCloseTo(-0.004, 3)
    expect(yoy?.cells[1]).toBe('2.815')
    expect(yoy?.cells[2]).toBe('2.811')
    expect(yoy?.seasonalRank).toBe(1)
    expect(yoy?.seasonOffRank).toBe(4)
  })

  it('对照图数据、关键数值与第 52/57 月读数齐全', () => {
    expect(evidence.figure.actual).toHaveLength(12)
    expect(evidence.figure.months[0]).toBe(49)
    expect(evidence.figure.series).toHaveLength(14)
    expect(evidence.keyNumbers.map((entry) => entry.label)).toContain('训练期平均同比增量 Δ')
    expect(evidence.keyNumbers.find((entry) => entry.label === '训练期平均同比增量 Δ')?.display)
      .toBe('18.780556 件')
    expect(evidence.monthChecks.map((check) => check.month)).toEqual([52, 57])

    const month52 = evidence.monthChecks.find((check) => check.month === 52)
    expect(month52?.actual).toBe(208)
    const yoy52 = month52?.rows.find((row) => row.modelId === 'yoy-increment')
    expect(yoy52?.predicted).toBeCloseTo(209.5806, 4)
    expect(yoy52?.signedError).toBeCloseTo(-1.5806, 4)

    const month57 = evidence.monthChecks.find((check) => check.month === 57)
    const drift57 = month57?.rows.find((row) => row.modelId === 'drift')
    expect(drift57?.predicted).toBeCloseTo(206.6617, 4)
    expect(month57?.actual).toBe(193.9)
  })

  it('学生填写字段保留原文，未填项为空', () => {
    expect(evidence.studentFields.priorJudgment).toBe('我原本选 Holt')
    expect(evidence.studentFields.changeBasis).toBe('')
    expect(evidence.studentFields.openQuestions).toBe('')
  })

  it('协议或种子不一致时标记不可直接比较，并列出差异', () => {
    const otherSeed = runExperiment(createExperimentSpec({ seed: 20260304 }))
    const mismatched = buildEvidence({ seasonal: toggle.seasonal, seasonOff: otherSeed })
    expect(mismatched.comparable).toBe(false)
    expect(mismatched.differences.some((line) => line.includes('噪声种子'))).toBe(true)
    expect(compareExperimentRuns(toggle.seasonal, otherSeed).comparable).toBe(false)
  })
})
