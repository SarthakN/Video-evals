You are evaluating a generated video for temporal consistency and transition quality.

Return strict JSON with this schema:

```json
{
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
  "notes": ["optional short observations"]
}
```

Evaluation rubric:

- `has_flicker`: true if objects or lighting pulse or flash unnaturally frame to frame.
- `has_shape_inconsistency`: true if the cup, snow, or major scene objects mutate in unstable ways.
- `has_sudden_jumps`: true if the transformation feels like a hard cut instead of a continuous edit.
- `gradual_transition_1_to_5`: rate whether winter appearance accumulates progressively.
- `smooth_object_morphs_1_to_5`: rate whether beans changing into snow is smooth rather than abrupt.
- `visual_coherence_1_to_5`: rate whether the transition remains believable and continuous.

Do not include any explanation outside JSON.
