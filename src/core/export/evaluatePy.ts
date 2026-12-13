export const EVALUATE_PY = `#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""白箱复现校验：先核对清单，再从 predictions.csv 复算 RMSE / MAE / R²。

不重跑模型，也不做跨语言重新训练：脚本只读取复现包内的清单、预测与折指标。

用法：
    python evaluate.py

清单：manifest.json 的 recompute 段（预期模型、评测键、行标识、真值、预测数量、参考指标与口径）。
对象：fold_metrics.csv 中 repeat=0、fold=0 的那一行。
容差：1e-9（描述性指标）。

任何意外模型、缺行、重复键、空预测、错真值、非有限值都会以非零码退出并说明原因。
"""

import csv
import json
import math
import os
import sys

TOLERANCE = 1e-9
REQUIRED_COLUMNS = ("row_id", "model", "y_true", "y_pred")
REQUIRED_METRICS = ("rmse", "mae", "r2")
SST_EPS = 1e-12
MAX_SAMPLES = 4


class BundleError(Exception):
    """复现包不满足清单约定。"""


def fail(message):
    raise BundleError(message)


def read_json(path):
    try:
        with open(path, encoding="utf-8") as handle:
            return json.load(handle)
    except OSError as error:
        fail("无法读取 %s：%s" % (os.path.basename(path), error))
    except ValueError as error:
        fail("%s 不是合法 JSON：%s" % (os.path.basename(path), error))


def read_csv(path):
    try:
        with open(path, newline="", encoding="utf-8") as handle:
            reader = csv.DictReader(handle)
            if reader.fieldnames is None:
                fail("%s 是空文件，缺少表头" % os.path.basename(path))
            return list(reader.fieldnames), list(reader)
    except OSError as error:
        fail("无法读取 %s：%s" % (os.path.basename(path), error))


def as_number(raw, where):
    try:
        return float(raw)
    except (TypeError, ValueError):
        fail("%s 不是数值：%r" % (where, raw))


def optional_number(raw, where):
    if raw is None:
        return None
    if isinstance(raw, str) and not raw.strip():
        return None
    return as_number(raw, where)


def is_finite(value):
    return not math.isnan(value) and not math.isinf(value)


def has_number(value):
    return value is not None and is_finite(value)


def load_checklist(manifest):
    """读取并核对 recompute 清单本身；清单缺失或自相矛盾时直接失败。"""
    recompute = manifest.get("recompute")
    if not isinstance(recompute, dict):
        fail("manifest.json 缺少 recompute 清单：请用当前版本重新导出复现包")

    keys = recompute.get("keys")
    if not isinstance(keys, list) or not keys or not all(isinstance(item, str) for item in keys):
        fail("清单 keys 缺失或格式错误：无法确定评测键")

    models = recompute.get("models")
    if not isinstance(models, list) or not models:
        fail("清单 models 为空：无法核对预期模型")
    if not all(isinstance(item, str) and item for item in models):
        fail("清单 models 含非法条目：%r" % (models,))
    if len(set(models)) != len(models):
        fail("清单 models 自身重复：%s" % ", ".join(models))

    row_ids = recompute.get("row_ids")
    if not isinstance(row_ids, list) or not row_ids:
        fail("清单 row_ids 为空：无法核对行覆盖")
    normalized_rows = []
    for item in row_ids:
        if isinstance(item, bool) or not isinstance(item, int):
            fail("清单 row_ids 含非整数条目：%r" % (item,))
        normalized_rows.append(item)
    if len(set(normalized_rows)) != len(normalized_rows):
        fail("清单 row_ids 自身重复，不能作为唯一键")

    truth_values = recompute.get("y_true")
    if not isinstance(truth_values, list) or len(truth_values) != len(normalized_rows):
        fail("清单 y_true 与 row_ids 长度不一致")
    truth_by_row = {}
    for row_id, value in zip(normalized_rows, truth_values):
        if isinstance(value, bool) or not isinstance(value, (int, float)):
            fail("清单真值格式错误：row_id=%s" % (row_id,))
        number = float(value)
        if not is_finite(number):
            fail("清单真值为非有限数：row_id=%s" % (row_id,))
        truth_by_row[row_id] = number

    counts = recompute.get("counts")
    if not isinstance(counts, dict):
        fail("清单 counts 缺失：无法核对预测数量")
    expected_predictions = len(models) * len(normalized_rows)
    if (
        counts.get("rows") != len(normalized_rows)
        or counts.get("models") != len(models)
        or counts.get("predictions") != expected_predictions
    ):
        fail("清单 counts 与 models / row_ids 自相矛盾：%r" % (counts,))

    metrics = recompute.get("metrics")
    if not isinstance(metrics, list) or not metrics:
        fail("清单 metrics 缺失：无法核对指标口径")
    metric_keys = set()
    for item in metrics:
        if not isinstance(item, dict):
            fail("清单 metrics 条目格式错误：%r" % (item,))
        for field in ("key", "label", "unit", "aggregation"):
            value = item.get(field)
            if not isinstance(value, str) or not value:
                fail("清单 metrics 条目缺少 %s：%r" % (field, item))
        metric_keys.add(item["key"])
    for key in REQUIRED_METRICS:
        if key not in metric_keys:
            fail("清单 metrics 缺少 %s 口径" % key)

    aggregation = recompute.get("aggregation")
    if not isinstance(aggregation, str) or not aggregation:
        fail("清单 aggregation 缺失：无法核对聚合口径")

    reference = recompute.get("reference")
    if not isinstance(reference, list) or not reference:
        fail("清单 reference 缺失：无法核对参考指标")
    reference_by_model = {}
    for item in reference:
        if not isinstance(item, dict):
            fail("清单 reference 条目格式错误：%r" % (item,))
        model = item.get("model")
        if not isinstance(model, str) or not model:
            fail("清单 reference 条目缺少 model")
        if model in reference_by_model:
            fail("清单 reference 条目重复：model=%s" % model)
        reference_by_model[model] = item
    missing_reference = [model for model in models if model not in reference_by_model]
    if missing_reference:
        fail("清单缺少参考指标：%s" % ", ".join(missing_reference))

    return {
        "models": models,
        "row_ids": normalized_rows,
        "truth_by_row": truth_by_row,
        "counts": counts,
        "metrics": metrics,
        "aggregation": aggregation,
        "reference": reference_by_model,
        "keys": keys,
        "scope": recompute.get("scope") or "unknown",
        "scope_label": recompute.get("scope_label") or "",
    }


def load_predictions(path, checklist):
    """核对键集合、唯一性、真值一致、数值有限与覆盖范围，返回 model × row_id 的预测表。"""
    models = checklist["models"]
    row_ids = checklist["row_ids"]
    truth_by_row = checklist["truth_by_row"]
    fieldnames, rows = read_csv(path)

    missing_columns = [name for name in REQUIRED_COLUMNS if name not in fieldnames]
    if missing_columns:
        fail("predictions.csv 缺少列：%s" % ", ".join(missing_columns))

    expected_total = len(models) * len(row_ids)
    if not rows:
        fail("预测为空：predictions.csv 只有表头，没有任何预测行（应核对 %d 条）" % expected_total)

    allowed_models = set(models)
    allowed_rows = set(row_ids)
    predictions = {}
    key_counts = {}

    for line, row in enumerate(rows, start=2):
        model = (row.get("model") or "").strip()
        raw_row_id = (row.get("row_id") or "").strip()
        if model not in allowed_models:
            fail("意外模型：第 %d 行 model=%r 不在清单（%s）内" % (line, model, ", ".join(models)))
        try:
            row_id = int(raw_row_id)
        except (TypeError, ValueError):
            fail("行标识不是整数：第 %d 行 row_id=%r" % (line, raw_row_id))
        if row_id not in allowed_rows:
            fail("意外的行标识：第 %d 行 row_id=%s 不在清单内" % (line, row_id))

        y_true = as_number(row.get("y_true"), "第 %d 行 y_true" % line)
        y_pred = as_number(row.get("y_pred"), "第 %d 行 y_pred" % line)
        if not is_finite(y_true):
            fail("非有限真值：model=%s row_id=%s y_true=%r" % (model, row_id, row.get("y_true")))
        if not is_finite(y_pred):
            fail("非有限预测：model=%s row_id=%s y_pred=%r" % (model, row_id, row.get("y_pred")))

        declared = truth_by_row[row_id]
        if y_true != declared:
            fail(
                "真值不一致：model=%s row_id=%s 文件 %.12g / 清单 %.12g"
                % (model, row_id, y_true, declared)
            )

        key = (model, row_id)
        key_counts[key] = key_counts.get(key, 0) + 1
        if key_counts[key] == 1:
            predictions[key] = y_pred

    duplicated = sorted(key for key, count in key_counts.items() if count > 1)
    if duplicated:
        sample = "；".join(
            "model=%s, row_id=%s 出现 %d 次" % (model, row_id, key_counts[(model, row_id)])
            for model, row_id in duplicated[:MAX_SAMPLES]
        )
        fail(
            "重复键：%s（共 %d 个）；已核对 %d 行 / 应核对 %d 行"
            % (sample, len(duplicated), len(rows), expected_total)
        )

    missing_models = []
    missing_rows = []
    for model in models:
        lacking = [row_id for row_id in row_ids if (model, row_id) not in predictions]
        if len(lacking) == len(row_ids):
            missing_models.append(model)
        elif lacking:
            missing_rows.append((model, lacking))
    if missing_models:
        fail(
            "缺少模型：%s 在 predictions.csv 中没有预测（已核对 %d 条 / 应核对 %d 条）"
            % (", ".join(missing_models), len(rows), expected_total)
        )
    if missing_rows:
        model, lacking = missing_rows[0]
        fail(
            "缺行：model=%s 缺少 row_id %s（共 %d 行）；已核对 %d 条 / 应核对 %d 条"
            % (
                model,
                ", ".join(str(item) for item in lacking[:MAX_SAMPLES]),
                len(lacking),
                len(rows),
                expected_total,
            )
        )

    if len(rows) != expected_total:
        fail("行数不匹配：已核对 %d 条 / 应核对 %d 条" % (len(rows), expected_total))

    return predictions


def truth_is_constant(checklist):
    values = [checklist["truth_by_row"][row_id] for row_id in checklist["row_ids"]]
    mean = sum(values) / len(values)
    sst = sum((value - mean) ** 2 for value in values)
    return sst < SST_EPS


def load_reference(path, checklist, constant_truth):
    """核对参考指标存在、有限，并与清单记录一致。"""
    fieldnames, rows = read_csv(path)
    required = ("model", "repeat", "fold", "rmse", "mae", "r2")
    missing_columns = [name for name in required if name not in fieldnames]
    if missing_columns:
        fail("fold_metrics.csv 缺少列：%s" % ", ".join(missing_columns))

    actual = {}
    for row in rows:
        if (row.get("repeat") or "").strip() == "0" and (row.get("fold") or "").strip() == "0":
            actual[(row.get("model") or "").strip()] = row

    reference = {}
    for model in checklist["models"]:
        declared = checklist["reference"][model]
        record = actual.get(model)
        if record is None:
            fail("参考指标缺失：fold_metrics.csv 中没有 model=%s 的 repeat=0, fold=0 行" % model)
        if not declared.get("found"):
            fail("参考指标缺失：清单标记 model=%s 没有 repeat=0, fold=0 记录" % model)

        entry = {}
        for key in REQUIRED_METRICS:
            recorded = optional_number(record.get(key), "fold_metrics.csv %s.%s" % (model, key))
            declared_value = optional_number(
                declared.get(key), "manifest.json reference %s.%s" % (model, key)
            )
            if key == "r2" and constant_truth:
                if has_number(recorded) or has_number(declared_value):
                    fail(
                        "R² 不适用却记录了数值：真值常量时 model=%s 的 R² 应为 null" % model
                    )
                entry[key] = None
                continue
            if not has_number(recorded):
                fail(
                    "参考指标非有限或缺失：fold_metrics.csv %s.%s=%r"
                    % (model, key, record.get(key))
                )
            if not has_number(declared_value):
                fail("清单参考指标非有限或缺失：model=%s %s" % (model, key))
            if abs(recorded - declared_value) > TOLERANCE:
                fail(
                    "清单与 fold_metrics.csv 不一致：model=%s %s 清单 %.12g / 文件 %.12g"
                    % (model, key, declared_value, recorded)
                )
            entry[key] = recorded
        reference[model] = entry

    return reference


def rmse(truth, predicted):
    return math.sqrt(sum((t - p) ** 2 for t, p in zip(truth, predicted)) / len(truth))


def mae(truth, predicted):
    return sum(abs(t - p) for t, p in zip(truth, predicted)) / len(truth)


def r2(truth, predicted):
    mean = sum(truth) / len(truth)
    sse = sum((t - p) ** 2 for t, p in zip(truth, predicted))
    sst = sum((t - mean) ** 2 for t in truth)
    if sst < SST_EPS:
        return float("nan")
    return 1 - sse / sst


def main():
    base = os.path.dirname(os.path.abspath(__file__))

    try:
        manifest = read_json(os.path.join(base, "manifest.json"))
        checklist = load_checklist(manifest)
        predictions = load_predictions(os.path.join(base, "predictions.csv"), checklist)
        constant_truth = truth_is_constant(checklist)
        reference = load_reference(os.path.join(base, "fold_metrics.csv"), checklist, constant_truth)
    except BundleError as error:
        print("失败：%s" % error)
        return 1

    print("复现范围：%s；%s" % (checklist["scope"], checklist["scope_label"]))
    print(
        "样本量：%s；主指标：%s；种子：%s；聚合口径：%s"
        % (manifest.get("n"), manifest.get("main_metric"), manifest.get("seed"), checklist["aggregation"])
    )
    print(
        "指标单位：%s"
        % "；".join("%s=%s" % (item["label"], item["unit"]) for item in checklist["metrics"])
    )
    print(
        "评测键：%s；模型 %d 个；行 %d 行"
        % (
            "×".join(checklist["keys"]),
            len(checklist["models"]),
            len(checklist["row_ids"]),
        )
    )
    print("")

    truth = [checklist["truth_by_row"][row_id] for row_id in checklist["row_ids"]]
    failed = False
    for model in checklist["models"]:
        predicted = [predictions[(model, row_id)] for row_id in checklist["row_ids"]]
        computed = {
            "rmse": rmse(truth, predicted),
            "mae": mae(truth, predicted),
            "r2": r2(truth, predicted),
        }
        for key in REQUIRED_METRICS:
            value = computed[key]
            want = reference[model][key]
            if key == "r2" and constant_truth:
                print(
                    "不适用 %-10s R²   真值常量（%d 行），复算与记录均无可用值，跳过比对"
                    % (model, len(truth))
                )
                continue
            if not is_finite(value):
                failed = True
                print("FAIL %-10s %-4s 复算值为非有限数：%r" % (model, key, value))
                continue
            if not has_number(want):
                failed = True
                print("FAIL %-10s %-4s 参考值为非有限数：%r" % (model, key, want))
                continue
            delta = abs(value - want)
            status = "OK  " if delta <= TOLERANCE else "FAIL"
            if delta > TOLERANCE:
                failed = True
            print(
                "%s %-10s %-4s 复算 %.12f / 记录 %.12f / 差 %.2e"
                % (status, model, key, value, want, delta)
            )

    print("")
    if failed:
        print("失败：复算值与 fold_metrics.csv 不一致，请检查导出是否被手工修改。")
        return 1

    total = len(checklist["models"]) * len(checklist["row_ids"])
    print(
        "已核对 %d 条预测 / 应核对 %d 条；模型 %d 个、行 %d 行全部覆盖"
        % (total, total, len(checklist["models"]), len(checklist["row_ids"]))
    )
    print("通过：清单核对与复算全部一致（容差 %g）。" % TOLERANCE)
    return 0


if __name__ == "__main__":
    sys.exit(main())
`
