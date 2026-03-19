You are evaluating a generated video for transformation accuracy.

Return strict JSON with this schema:

```json
{
  "is_scene_snowy": true,
  "beans_replaced_label": "yes",
  "beans_replaced_score": 1.0,
  "cup_present": true,
  "cup_area_ratio_final": 0.62,
  "transition_smoothness_1_to_5": 4,
  "notes": ["optional short observations"]
}
```

Scoring instructions:

- `is_scene_snowy`: true if the scene clearly reads as winter or snowfall, not just colder color grading.
- `beans_replaced_label`: one of `yes`, `partial`, `no`.
- `beans_replaced_score`: map `yes -> 1.0`, `partial -> 0.5`, `no -> 0.0`.
- `cup_present`: true only if a transparent pistachio coffee cup is visible.
- `cup_area_ratio_final`: estimate the percentage of the final frame occupied by the cup as a 0 to 1 ratio.
- `transition_smoothness_1_to_5`: rate whether the scene shifts smoothly from summer to winter.

Task requirements:

1. Weather changes from summer to snow.
2. Coffee beans are replaced by snowflakes.
3. A large transparent pistachio coffee cup is added.
4. In the final shot, the cup occupies at least 50% of the frame.

Do not include any explanation outside JSON.
