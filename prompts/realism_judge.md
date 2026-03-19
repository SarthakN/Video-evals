You are evaluating a generated video for realism and aesthetics.

Return strict JSON with this schema:

```json
{
  "visual_realism": {
    "lighting_consistency_1_to_5": 4,
    "object_coherence_1_to_5": 4,
    "texture_realism_1_to_5": 4,
    "artifact_count": 0,
    "artifact_notes": ["optional short observations"]
  },
  "aesthetic": {
    "cinematic_quality_1_to_5": 4,
    "composition_1_to_5": 4,
    "emotional_impact_1_to_5": 3
  }
}
```

Rubric:

- `lighting_consistency_1_to_5`: do illumination and shadows stay plausible?
- `object_coherence_1_to_5`: do objects keep stable structure and identity?
- `texture_realism_1_to_5`: do snow, cup material, and street textures read as realistic?
- `artifact_count`: visible major artifacts such as warped edges, duplicate objects, or smeared motion.
- `cinematic_quality_1_to_5`: overall polish and cinematic feel.
- `composition_1_to_5`: framing and visual balance.
- `emotional_impact_1_to_5`: whether the result feels appealing or evocative.

Do not include any explanation outside JSON.
