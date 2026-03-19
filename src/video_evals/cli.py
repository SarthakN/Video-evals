from __future__ import annotations

import argparse
import json
from pathlib import Path
import sys

from .models import load_runs_jsonl
from .scoring import DEFAULT_SCORECARD_PATH, ScorecardConfig, evaluate_runs


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description="Video eval scorecard CLI.")
    subparsers = parser.add_subparsers(dest="command", required=True)

    eval_parser = subparsers.add_parser("eval", help="Evaluate a JSONL file of video runs.")
    eval_parser.add_argument("--input", type=Path, required=True, help="Path to input JSONL.")
    eval_parser.add_argument("--output", type=Path, required=True, help="Path to output report JSON.")
    eval_parser.add_argument(
        "--scorecard",
        type=Path,
        default=DEFAULT_SCORECARD_PATH,
        help="Optional path to scorecard config JSON.",
    )

    validate_parser = subparsers.add_parser("validate", help="Validate a JSONL file without scoring.")
    validate_parser.add_argument("--input", type=Path, required=True, help="Path to input JSONL.")

    return parser


def cmd_eval(input_path: Path, output_path: Path, scorecard_path: Path) -> int:
    runs = load_runs_jsonl(input_path)
    config = ScorecardConfig.load(scorecard_path)
    report = evaluate_runs(runs, config=config)

    output_path.parent.mkdir(parents=True, exist_ok=True)
    output_path.write_text(json.dumps(report, indent=2), encoding="utf-8")
    print(f"Wrote report for {len(runs)} runs to {output_path}")
    return 0


def cmd_validate(input_path: Path) -> int:
    runs = load_runs_jsonl(input_path)
    print(f"Validated {len(runs)} runs from {input_path}")
    return 0


def main(argv: list[str] | None = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)

    try:
        if args.command == "eval":
            return cmd_eval(args.input, args.output, args.scorecard)
        if args.command == "validate":
            return cmd_validate(args.input)
        parser.error(f"Unknown command: {args.command}")
    except Exception as exc:
        print(f"Error: {exc}", file=sys.stderr)
        return 1

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
