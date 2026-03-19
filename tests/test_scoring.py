from __future__ import annotations

from pathlib import Path
import sys
import unittest


ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "src"
if str(SRC) not in sys.path:
    sys.path.insert(0, str(SRC))

from video_evals.models import EvalRun, load_runs_jsonl  # noqa: E402
from video_evals.scoring import DEFAULT_SCORECARD_PATH, ScorecardConfig, evaluate_run, evaluate_runs  # noqa: E402


class ScoringTests(unittest.TestCase):
    def setUp(self) -> None:
        self.config = ScorecardConfig.load(DEFAULT_SCORECARD_PATH)
        self.sample_path = ROOT / "examples" / "sample_runs.jsonl"
        self.runs = load_runs_jsonl(self.sample_path)

    def test_sample_file_loads(self) -> None:
        self.assertEqual(3, len(self.runs))
        self.assertTrue(all(isinstance(run, EvalRun) for run in self.runs))

    def test_good_run_is_not_blocked(self) -> None:
        result = evaluate_run(self.runs[0], self.config)
        self.assertFalse(result.blocked)
        self.assertGreaterEqual(result.total_score, 75.0)

    def test_borderline_run_is_blocked_for_cup_size(self) -> None:
        result = evaluate_run(self.runs[1], self.config)
        self.assertTrue(result.blocked)
        self.assertIn("cup_too_small", result.block_reasons)

    def test_failed_run_has_multiple_block_reasons(self) -> None:
        result = evaluate_run(self.runs[2], self.config)
        self.assertTrue(result.blocked)
        self.assertIn("scene_not_snowy", result.block_reasons)
        self.assertIn("cup_missing", result.block_reasons)
        self.assertIn("beans_not_fully_replaced", result.block_reasons)

    def test_aggregate_summary_counts_blocked_runs(self) -> None:
        report = evaluate_runs(self.runs, self.config)
        self.assertEqual(3, report["aggregate"]["num_runs"])
        self.assertEqual(2, report["aggregate"]["blocked_runs"])


if __name__ == "__main__":
    unittest.main()
