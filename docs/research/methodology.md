# 方法说明与出处

本文件记录代码里每一个统计选择的方法来源，供方法段落与答辩追问使用。

## 验证协议

**重复 K 折交叉验证**（解释模式）
- K=5，重复次数按样本量自适应（≤5000：10 次；>5000：5 次）。
- 超参数在训练折内部用内层交叉验证选择，测试折不参与任何统计量计算。
- 每个外层折独立选参；结果表报告出现次数最多的候选，并在多候选时标注「按折自选」。
- 聚合口径固定为 `mean_of_fold_metrics`：先算每折指标，再对折取均值，不做事后池化。
- 完全重复的行在画像阶段去除并显示去除数量；非完全重复的重复测量仍视为独立样本。

**滚动原点一步预测**（预测模式）
- 扩展窗口，初始训练段占 70%，逐点向前推进，每次只预测下一个观测值。
- Holt 的 α、β 在初始窗口以一步 SSE 网格搜索确定，之后固定。

## 检验

| 用途 | 方法 | 说明 |
|---|---|---|
| 回归模型两两比较 | Nadeau-Bengio 校正重采样 t 检验 | 交叉验证训练集重叠会低估方差，标准误加入 `1/F + n_test/n_train` 修正 |
| 时序模型两两比较 | Diebold-Mariano（Newey-West 方差） | 带宽 `floor(4·(N/100)^(2/9))`；嵌套模型比较偏保守，结果标注仅供参考 |
| 多重比较 | Holm-Bonferroni 逐步向下校正 | 控制族错误率 |
| 残差自相关 | Ljung-Box | 卡方上尾概率由不完全 Gamma 函数计算 |
| 异方差 | Breusch-Pagan | 残差平方对特征辅助回归，LM = n·R² |
| 共线性 | VIF | 对每个特征用其余特征回归，VIF = 1/(1−R²) |
| 强影响点 | Cook's D | D > 4/n 视为强影响 |

## 判定

可信集合 `C = {best} ∪ {m : p_holm ≥ α}`。

- `card(C) = 1` 且 `Δ ≥ δ` → 明确胜出
- `card(C) = 1` 且 `Δ < δ` → 实用等价
- `card(C) ≥ 2` → 无法区分

其中 `Δ = (μ_second − μ_best)/μ_second`。

诊断原因带 `severity`：R1、R6、R10 为高风险，R2、R4、R5、R7、R8、R9 为中风险。高风险表示可能影响结论的可解释性或稳定性，但**不改变**上面的三态判定；判定只看损失与检验，诊断用于限定解释边界。

## 已知局限（必须声明）

1. **选择偏差**：best 由同一批折选出，其优势存在轻微乐观偏差；用「重复间最优一致性」提示结论强度，校正重采样 t 只修正方差低估，不消除选择偏差。
2. **嵌套模型**：Naive 与 Drift 等嵌套比较下 DM 检验偏保守。
3. **独立同分布**：解释模式假设样本独立；分组或重复测量数据不适用随机 K 折。
4. **时序定参**：Holt 超参在初始窗口固定，可能低估自适应能力。
5. **kNN 抽样上限**：训练集超过 1000 时按等距抽样，以控制浏览器内计算量；该行为在模型卡片中标注。
6. **复现边界**：复现包中的 `evaluate.py` 只校验 repeat=0、fold=0 的 RMSE / MAE / R²，不重跑模型，也不包含折划分文件。

## 指标

- RMSE、MAE、R²（回归）
- MASE：分母为训练段一阶差分的平均绝对值（Hyndman & Koehler, 2006）；仅在预测模式的页面与导出表中展示
- MAPE：仅当目标值全部远离 0（`min|y| > 0.01·median|y|` 且无 0 值）时展示，否则显示「—」
- 不实现 AICc：kNN 与树不可比，且不参与判定

## 参考

- Bates, J. M., & Granger, C. W. J. (1969). The combination of forecasts. *Operational Research Quarterly*, 20(4), 451–468.
- Diebold, F. X., & Mariano, R. S. (1995). Comparing predictive accuracy. *Journal of Business & Economic Statistics*, 13(3), 253–263.
- Hansen, P. R., Lunde, A., & Nason, J. M. (2011). The model confidence set. *Econometrica*, 79(2), 453–497.
- Holm, S. (1979). A simple sequentially rejective multiple test procedure. *Scandinavian Journal of Statistics*, 6(2), 65–70.
- Hyndman, R. J., & Koehler, A. B. (2006). Another look at measures of forecast accuracy. *International Journal of Forecasting*, 22(4), 679–688.
- Nadeau, C., & Bengio, Y. (2003). Inference for the generalization error. *Machine Learning*, 52(3), 239–281.
- Timmermann, A. (2006). Forecast combinations. In *Handbook of Economic Forecasting*, Vol. 1, 135–196.
