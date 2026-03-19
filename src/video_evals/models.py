from __future__ import annotations

from dataclasses import dataclass, field
from pathlib import Path
import json
from typing import Any


def _require_range(name: str, value: float, minimum: float, maximum: float) -> None:
    if not minimum <= value <= maximum:
        raise ValueError(f"{name} must be between {minimum} and {maximum}; got {value}")


def _require_score_1_to_5(name: str, value: int) -> None:
    if value not in {1, 2, 3, 4, 5}:
        raise ValueError(f"{name} must be an integer in 1..5; got {value}")


@dataclass(slots=True)
class TransformationAccuracy:
    is_scene_snowy: bool
    beans_replaced_score: float
    cup_present: bool
    cup_area_ratio_final: float
    transition_smoothness_1_to_5: int

    def validate(self) -> None:
        _require_range("beans_replaced_score", self.beans_replaced_score, 0.0, 1.0)
        _require_range("cup_area_ratio_final", self.cup_area_ratio_final, 0.0, 1.0)
        _require_score_1_to_5("transition_smoothness_1_to_5", self.transition_smoothness_1_to_5)


@dataclass(slots=True)
class TemporalConsistency:
    score_1_to_5: int
    has_flicker: bool
    has_shape_inconsistency: bool
    has_sudden_jumps: bool

    def validate(self) -> None:
        _require_score_1_to_5("temporal_consistency.score_1_to_5", self.score_1_to_5)


@dataclass(slots=True)
class TransitionQuality:
    gradual_transition_1_to_5: int
    smooth_object_morphs_1_to_5: int
    visual_coherence_1_to_5: int

    def validate(self) -> None:
        _require_score_1_to_5("gradual_transition_1_to_5", self.gradual_transition_1_to_5)
        _require_score_1_to_5("smooth_object_morphs_1_to_5", self.smooth_object_morphs_1_to_5)
        _require_score_1_to_5("visual_coherence_1_to_5", self.visual_coherence_1_to_5)


@dataclass(slots=True)
class ProductSalience:
    cup_prominence_pct: float
    cup_is_main_focal_point: bool

    def validate(self) -> None:
        _require_range("cup_prominence_pct", self.cup_prominence_pct, 0.0, 100.0)


@dataclass(slots=True)
class VisualRealism:
    lighting_consistency_1_to_5: int
    object_coherence_1_to_5: int
    texture_realism_1_to_5: int
    artifact_count: int = 0

    def validate(self) -> None:
        _require_score_1_to_5("lighting_consistency_1_to_5", self.lighting_consistency_1_to_5)
        _require_score_1_to_5("object_coherence_1_to_5", self.object_coherence_1_to_5)
        _require_score_1_to_5("texture_realism_1_to_5", self.texture_realism_1_to_5)
        if self.artifact_count < 0:
            raise ValueError(f"artifact_count must be non-negative; got {self.artifact_count}")


@dataclass(slots=True)
class Aesthetic:
    cinematic_quality_1_to_5: int
    composition_1_to_5: int
    emotional_impact_1_to_5: int

    def validate(self) -> None:
        _require_score_1_to_5("cinematic_quality_1_to_5", self.cinematic_quality_1_to_5)
        _require_score_1_to_5("composition_1_to_5", self.composition_1_to_5)
        _require_score_1_to_5("emotional_impact_1_to_5", self.emotional_impact_1_to_5)


@dataclass(slots=True)
class Efficiency:
    latency_ms: int
    cost_usd: float
    success: bool

    def validate(self) -> None:
        if self.latency_ms < 0:
            raise ValueError(f"latency_ms must be non-negative; got {self.latency_ms}")
        if self.cost_usd < 0:
            raise ValueError(f"cost_usd must be non-negative; got {self.cost_usd}")


@dataclass(slots=True)
class Metrics:
    transformation_accuracy: TransformationAccuracy
    temporal_consistency: TemporalConsistency
    transition_quality: TransitionQuality
    product_salience: ProductSalience
    visual_realism: VisualRealism
    aesthetic: Aesthetic
    efficiency: Efficiency

    def validate(self) -> None:
        self.transformation_accuracy.validate()
        self.temporal_consistency.validate()
        self.transition_quality.validate()
        self.product_salience.validate()
        self.visual_realism.validate()
        self.aesthetic.validate()
        self.efficiency.validate()


@dataclass(slots=True)
class EvalRun:
    run_id: str
    prompt: str
    metrics: Metrics
    failure_modes: list[str] = field(default_factory=list)
    metadata: dict[str, Any] = field(default_factory=dict)

    def validate(self) -> None:
        if not self.run_id.strip():
            raise ValueError("run_id must not be empty")
        if not self.prompt.strip():
            raise ValueError("prompt must not be empty")
        self.metrics.validate()

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "EvalRun":
        metrics = data["metrics"]
        run = cls(
            run_id=data["run_id"],
            prompt=data["prompt"],
            metrics=Metrics(
                transformation_accuracy=TransformationAccuracy(**metrics["transformation_accuracy"]),
                temporal_consistency=TemporalConsistency(**metrics["temporal_consistency"]),
                transition_quality=TransitionQuality(**metrics["transition_quality"]),
                product_salience=ProductSalience(**metrics["product_salience"]),
                visual_realism=VisualRealism(**metrics["visual_realism"]),
                aesthetic=Aesthetic(**metrics["aesthetic"]),
                efficiency=Efficiency(**metrics["efficiency"]),
            ),
            failure_modes=list(data.get("failure_modes", [])),
            metadata=dict(data.get("metadata", {})),
        )
        run.validate()
        return run


def load_runs_jsonl(path: Path) -> list[EvalRun]:
    runs: list[EvalRun] = []
    with path.open("r", encoding="utf-8") as handle:
        for index, line in enumerate(handle, start=1):
            stripped = line.strip()
            if not stripped:
                continue
            try:
                runs.append(EvalRun.from_dict(json.loads(stripped)))
            except Exception as exc:
                raise ValueError(f"Invalid record on line {index}: {exc}") from exc
    return runs
