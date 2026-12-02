export const EVALUATE_PY = `#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""白箱复现校验：只从 predictions.csv 重算 RMSE / MAE / R²，不重跑模型。

用法：
    python evaluate.py

校验对象：fold_metrics.csv 中 repeat=0、fold=0 那一行。
容差：1e-9（描述性指标）。
"""

import csv
import json
import math
import os
import sys

TOLERANCE = 1e-9


def rmse(truth, predicted):
    return math.sqrt(sum((t - p) ** 2 for t, p in zip(truth, predicted)) / len(truth))


def mae(truth, predicted):
    return sum(abs(t - p) for t, p in zip(truth, predicted)) / len(truth)


def r2(truth, predicted):
    mean = sum(truth) / len(truth)
    sse = sum((t - p) ** 2 for t, p in zip(truth, predicted))
    sst = sum((t - mean) ** 2 for t in truth)
    if sst < 1e-12:
        return float("nan")
    return 1 - sse / sst


def main():
    base = os.path.dirname(os.path.abspath(__file__))

    with open(os.path.join(base, "manifest.json"), encoding="utf-8") as handle:
        manifest = json.load(handle)

    groups = {}
    with open(os.path.join(base, "predictions.csv"), newline="", encoding="utf-8") as handle:
        for row in csv.DictReader(handle):
            model = row["model"]
            entry = groups.setdefault(model, {"truth": [], "predicted": []})
            entry["truth"].append(float(row["y_true"]))
            entry["predicted"].append(float(row["y_pred"]))

    expected = {}
    with open(os.path.join(base, "fold_metrics.csv"), newline="", encoding="utf-8") as handle:
        for row in csv.DictReader(handle):
            if row["repeat"] == "0" and row["fold"] == "0":
                expected[row["model"]] = row

    print("复现范围：%s" % manifest.get("recompute_scope", "unknown"))
    print("样本量：%s；主指标：%s；种子：%s" % (manifest.get("n"), manifest.get("main_metric"), manifest.get("seed")))
    print("")

    failed = False
    for model in sorted(groups):
        data = groups[model]
        record = expected.get(model)
        if record is None:
            print("[跳过] %s：fold_metrics.csv 中没有对应的 repeat=0, fold=0 行" % model)
            continue
        computed = {
            "rmse": rmse(data["truth"], data["predicted"]),
            "mae": mae(data["truth"], data["predicted"]),
            "r2": r2(data["truth"], data["predicted"]),
        }
        for key, value in computed.items():
            want = float(record[key])
            if math.isnan(value) or math.isnan(want):
                if math.isnan(value) and math.isnan(want):
                    print("OK   %-10s %-4s 复算 nan / 记录 nan / 差 NaN" % (model, key))
                else:
                    failed = True
                    print("FAIL %-10s %-4s 复算 %s / 记录 %s / 差 NaN" % (model, key, value, want))
                continue
            delta = abs(value - want)
            status = "OK  " if delta <= TOLERANCE else "FAIL"
            if delta > TOLERANCE:
                failed = True
            print("%s %-10s %-4s 复算 %.12f / 记录 %.12f / 差 %.2e" % (status, model, key, value, want, delta))

    print("")
    if failed:
        print("存在不一致：请检查导出是否被手工修改。")
        return 1
    print("通过：RMSE / MAE / R² 三项描述性指标的复算差值均在 1e-9 以内。")
    return 0


if __name__ == "__main__":
    sys.exit(main())
`
