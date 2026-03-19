# Video Evals

Starter scaffold for evaluating video transformation tasks such as:

- summer street scene -> snowy street scene
- coffee beans -> snowflakes
- large transparent pistachio coffee cup added
- cup occupies at least 50% of the final frame

The repo is designed to separate three concerns:

1. Metric extraction
2. Judge outputs
3. Score aggregation

This means you can start with manual labels or JSON exports from a VLM, then later plug in CV models, temporal metrics, or a hosted eval platform without rewriting the scorecard.

## What is included

- A typed JSONL eval schema
- Weighted score aggregation with hard failure gates
- Starter prompts for structured VLM or LLM judges
- Sample runs and a sample report
- Basic unit tests

## Recommended MVP

Prioritize these categories first:

- `transformation_accuracy`
- `temporal_consistency`
- `product_salience`
- `transition_quality`

Add realism and aesthetics after the core task is stable.

## Layout

```text
configs/
  scorecard.json
examples/
  sample_report.json
  sample_runs.jsonl
prompts/
  realism_judge.md
  temporal_judge.md
  transformation_judge.md
src/video_evals/
  cli.py
  models.py
  scoring.py
tests/
  test_scoring.py
ui/
  app.js
  index.html
  styles.css
```

## Input format

The CLI expects JSON Lines, one generated video run per line.

Minimal example:

```json
{
  "run_id": "run_good_001",
  "prompt": "Turn this summer street scene into a snowy winter scene and add a large transparent pistachio coffee cup.",
  "metrics": {
    "transformation_accuracy": {
      "is_scene_snowy": true,
      "beans_replaced_score": 1.0,
      "cup_present": true,
      "cup_area_ratio_final": 0.62,
      "transition_smoothness_1_to_5": 4
    },
    "temporal_consistency": {
      "score_1_to_5": 4,
      "has_flicker": false,
      "has_shape_inconsistency": false,
      "has_sudden_jumps": false
    },
    "transition_quality": {
      "gradual_transition_1_to_5": 4,
      "smooth_object_morphs_1_to_5": 4,
      "visual_coherence_1_to_5": 4
    },
    "product_salience": {
      "cup_prominence_pct": 78,
      "cup_is_main_focal_point": true
    },
    "visual_realism": {
      "lighting_consistency_1_to_5": 4,
      "object_coherence_1_to_5": 4,
      "texture_realism_1_to_5": 4,
      "artifact_count": 0
    },
    "aesthetic": {
      "cinematic_quality_1_to_5": 4,
      "composition_1_to_5": 4,
      "emotional_impact_1_to_5": 3
    },
    "efficiency": {
      "latency_ms": 18400,
      "cost_usd": 0.92,
      "success": true
    }
  },
  "failure_modes": []
}
```

## Hard failure gates

The default scorecard marks a run as blocked if any of these are true:

- `is_scene_snowy = false`
- `cup_present = false`
- `cup_area_ratio_final < 0.50`
- `beans_replaced_score < 0.50`
- explicit failure mode includes `no_snow`, `cup_missing`, `cup_too_small`, or `beans_still_present`

Blocked runs still get a numeric score for debugging, but the report flags them as failing the product bar.

## Run locally

If Python is available:

```powershell
$env:PYTHONPATH = "src"
python -m video_evals.cli eval --input examples/sample_runs.jsonl --output examples/sample_report.json
python -m unittest discover -s tests
```

If you prefer package-style execution:

```powershell
python -m pip install -e .
video-evals eval --input examples/sample_runs.jsonl --output examples/sample_report.json
```

## Browser UI

A local browser UI is served by `server.mjs`.

It supports:

- uploading a video file
- previewing that video in the browser
- extracting representative frames from the uploaded clip
- sending those frames to a VLM judge automatically
- customizing score weights and hard gates
- running the evaluation through a local API server
- exporting the generated report JSON

To use it:

```powershell
$env:OPENAI_API_KEY = "your_api_key_here"
npm start
```

Then open `http://localhost:3000`.

Notes:

- You can also leave `OPENAI_API_KEY` unset and paste an API key into the UI for a single session.
- The browser extracts start, midpoint, and final frames locally and sends those stills to the backend judge.
- The current automatic pipeline judges representative frames, not the raw video stream end to end.

## Next extensions

- Plug in frame extraction and keyframe sampling
- Add object detection for cup presence and frame-area ratio
- Add snow classifier or CLIP-based scene checks
- Add optical-flow and flicker metrics
- Store raw judge JSON alongside normalized scores
