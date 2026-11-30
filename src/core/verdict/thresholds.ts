/** 判定与解释规则的全部阈值。它们是产品约定，不是统计学定理，界面须可展开查看。 */
export const ALPHA = 0.05
export const DELTA = 0.05

export const RULES = {
  /** R1：每个参数至少对应的样本量（经验法则） */
  samplesPerParam: 10,
  /** R2：折间损失的标准差 / 均值 超过该值即视为不稳 */
  foldVariation: 0.3,
  /** R6：VIF 超过该值视为严重共线 */
  vif: 10,
  /** R7：Cook's D 的阈值倍数，D > 4/n */
  cooksMultiplier: 4,
  /** R8：时序初始训练窗口少于该点数视为不足 */
  minTrainWindow: 30,
} as const
