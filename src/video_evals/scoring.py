from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path
import json
from typing import Any

from .models import EvalRun


def _score_bool(value: bool) -> float:
    return 100.0 if value else 0.0


def _score_1_to_5(value: int) -> float:
    return ((value - 1) / 4.0) * 100.0


def _average(values: list[float]) -> float:
    if not values:
        return 0.0
    return sum(values) / len(values)


@dataclass(slots=True)
class ScorecardConfig:
    weights: dict[str, float]
    min_cup_area_ratio_final: float
    min_beans_replaced_score: float
    required_failure_free_modes: set[str]

    @classmethod
    def load(cls, path: Path) -> "ScorecardConfig":
        raw = json.loads(path.read_text(encoding="utf-8"))
        return cls(
            weights=dict(raw["weights"]),
            min_cup_area_ratio_final=float(raw["hard_gates"]["min_cup_area_ratio_final"]),
            min_beans_replaced_score=float(raw["hard_gates"]["min_beans_replaced_score"]),
            required_failure_free_modes=set(raw["hard_gates"]["required_failure_free_modes"]),
        )


@dataclass(slots=True)
class RunEvaluation:
    run_id: str
    blocked: bool
    block_reasons: list[str]
    total_score: float
    category_scores: dict[str, float]
    efficiency: dict[str, Any]
    failure_modes: list[str]


DEFAULT_SCORECARD_PATH = Path(__file__).resolve().parents[2] / "configs" / "scorecard.json"


def transformation_accuracy_score(run: EvalRun) -> float:
    metric = run.metrics.transformation_accuracy
    cup_size_score = 100.0 if metric.cup_area_ratio_final >= 0.5 else metric.cup_area_ratio_final / 0.5 * 100.0
    return _average(
        [
            _score_bool(metric.is_scene_snowy),
            metric.beans_replaced_score * 100.0,
            _score_bool(metric.cup_present),
            cup_size_score,
            _score_1_to_5(metric.transition_smoothness_1_to_5),
        ]
    )


def temporal_consistency_score(run: EvalRun) -> float:
    metric = run.metrics.temporal_consistency
    penalty = 0.0
    penalty += 15.0 if metric.has_flicker else 0.0
    penalty += 15.0 if metric.has_shape_inconsistency else 0.0
    penalty += 15.0 if metric.has_sudden_jumps else 0.0
    return max(0.0, _score_1_to_5(metric.score_1_to_5) - penalty)


def transition_quality_score(run: EvalRun) -> float:
    metric = run.metrics.transition_quality
    return _average(
        [
            _score_1_to_5(metric.gradual_transition_1_to_5),
            _score_1_to_5(metric.smooth_object_morphs_1_to_5),
            _score_1_to_5(metric.visual_coherence_1_to_5),
        ]
    )


def product_salience_score(run: EvalRun) -> float:
    metric = run.metrics.product_salience
    return _average(
        [
            metric.cup_prominence_pct,
            _score_bool(metric.cup_is_main_focal_point),
        ]
    )


def visual_realism_score(run: EvalRun) -> float:
    metric = run.metrics.visual_realism
    base = _average(
        [
            _score_1_to_5(metric.lighting_consistency_1_to_5),
            _score_1_to_5(metric.object_coherence_1_to_5),
            _score_1_to_5(metric.texture_realism_1_to_5),
        ]
    )
    return max(0.0, base - metric.artifact_count * 7.5)


def aesthetic_score(run: EvalRun) -> float:
    metric = run.metrics.aesthetic
    return _average(
        [
            _score_1_to_5(metric.cinematic_quality_1_to_5),
            _score_1_to_5(metric.composition_1_to_5),
            _score_1_to_5(metric.emotional_impact_1_to_5),
        ]
    )


def evaluate_run(run: EvalRun, config: ScorecardConfig | None = None) -> RunEvaluation:
    config = config or ScorecardConfig.load(DEFAULT_SCORECARD_PATH)

    category_scores = {
        "transformation_accuracy": round(transformation_accuracy_score(run), 2),
        "temporal_consistency": round(temporal_consistency_score(run), 2),
        "product_salience": round(product_salience_score(run), 2),
        "transition_quality": round(transition_quality_score(run), 2),
        "visual_realism": round(visual_realism_score(run), 2),
        "aesthetic": round(aesthetic_score(run), 2),
    }

    total_score = 0.0
    for category, weight in config.weights.items():
        total_score += category_scores[category] * weight

    block_reasons: list[str] = []
    transformation = run.metrics.transformation_accuracy

    if not transformation.is_scene_snowy:
        block_reasons.append("scene_not_snowy")
    if not transformation.cup_present:
        block_reasons.append("cup_missing")
    if transformation.cup_area_ratio_final < config.min_cup_area_ratio_final:
        block_reasons.append("cup_too_small")
    if transformation.beans_replaced_score < config.min_beans_replaced_score:
        block_reasons.append("beans_not_fully_replaced")

    forbidden_failures = sorted(set(run.failure_modes).intersection(config.required_failure_free_modes))
    block_reasons.extend(forbidden_failures)

    return RunEvaluation(
        run_id=run.run_id,
        blocked=bool(block_reasons),
        block_reasons=sorted(set(block_reasons)),
        total_score=round(total_score, 2),
        category_scores=category_scores,
        efficiency={
            "latency_ms": run.metrics.efficiency.latency_ms,
            "cost_usd": run.metrics.efficiency.cost_usd,
            "success": run.metrics.efficiency.success,
        },
        failure_modes=run.failure_modes,
    )


def evaluate_runs(runs: list[EvalRun], config: ScorecardConfig | None = None) -> dict[str, Any]:
    config = config or ScorecardConfig.load(DEFAULT_SCORECARD_PATH)
    evaluations = [evaluate_run(run, config=config) for run in runs]

    if evaluations:
        total_scores = [item.total_score for item in evaluations]
        latencies = [item.efficiency["latency_ms"] for item in evaluations]
        costs = [item.efficiency["cost_usd"] for item in evaluations]
        successes = [1.0 if item.efficiency["success"] else 0.0 for item in evaluations]
    else:
        total_scores = []
        latencies = []
        costs = []
        successes = []

    aggregate = {
        "num_runs": len(evaluations),
        "avg_total_score": round(_average(total_scores), 2),
        "pass_rate_unblocked": round(_average([0.0 if item.blocked else 1.0 for item in evaluations]), 4),
        "success_rate": round(_average(successes), 4),
        "avg_latency_ms": round(_average(latencies), 2),
        "avg_cost_usd": round(_average(costs), 4),
        "blocked_runs": sum(1 for item in evaluations if item.blocked),
    }

    return {
        "config": {
            "weights": config.weights,
            "min_cup_area_ratio_final": config.min_cup_area_ratio_final,
            "min_beans_replaced_score": config.min_beans_replaced_score,
        },
        "aggregate": aggregate,
        "runs": [
            {
                "run_id": item.run_id,
                "blocked": item.blocked,
                "block_reasons": item.block_reasons,
                "total_score": item.total_score,
                "category_scores": item.category_scores,
                "efficiency": item.efficiency,
                "failure_modes": item.failure_modes,
            }
            for item in evaluations
        ],
    }
