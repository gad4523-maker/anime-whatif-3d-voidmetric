# Production contract examples

Use paths relative to the Remotion workspace. Episode-owned files live in `projects/<slug>/`. All artifact receipts are objects with `path` and the lower-case SHA-256 of the file bytes. The starter JSON is intentionally incomplete; copy actual values, never copy a PASS. Run `python scripts/whatif_cli.py check-production --help` from the production checkout.

## Inputs and canon references

- A `ref_pack/manifest.json` row requires `id`, an HTTPS `source`, exact `locator`, `canon_tier` (primary, licensed_anime, original, study), `provenance` (observed, inferred, missing), boolean `spoiler`, and `permitted_use` (link_only, private_study, bake_allowed, release_allowed). For featured character study use `view` values front, three_quarter, profile. Only explicitly bake/release-allowed refs can include a `file` receipt, and only with rights evidence. Add the project’s geometry scale/grip/optics notes to the ref record or the directed shot spec.
- `production.json` locks `mode`, `gate1` and `gate2` (boolean approval, approver and decision ref), a playable `animatic` receipt, `assets`, `shots`, and `opening_beats`. A featured asset needs its role, named ref IDs, `placeholder: false`, approved `source_asset` receipt, and `rights_evidence`. Exactly one is `locked_mc`. A `hero_prop` must declare boolean `interacts` (held or not). Draft modes don't clear missing approvals.
- Each shot needs the same type and value for its `shot_id` as the exported timeline, `asset_ids`, `action`, `new_information`, `camera_intent`, and `lighting_intent`. Each opening beat needs `shot_id`, exact `frame` ≤84, `subject`, `kind` (action/reveal/consequence/reaction), and distinct visible `before` and `after` states. Write at least two distinct events. Camera movement alone does not count.

## Grip ledger

Example for one shot lasting 90 frames with an original held prop transferred from a hand to the world. Use actual physical sample IDs, not the display names. Guard requirements are asset-specific; cap-clearance is not applicable to every shape.

```json
{
  "version": 1,
  "shots": [
    {"shot_id": 1, "intervals": [
      {"start": 0, "end": 30, "grips": [{"id": "sample-prop", "owner": "hand", "require_guard": false}]},
      {"start": 30, "end": 31, "grips": [{"id": "sample-prop", "owner": "world", "require_guard": false}]},
      {"start": 31, "end": 90, "grips": []}
    ]}
  ]
}
```

Intervals are half-open and tile every frame where the shot layer is active, including both layers in a dissolve. Use an explicitly empty grips array for a no-contact interval. An authored held prop may not “pass” using only empty rows. Resolve scene world matrices before recording contact. For new props see `GripContactSpec.propCapsules`; match the approved asset's geometry instead of guessing. Use the provided stepping helper for selected character poses only. To stabilize shot light, deliberately author `stageLightWeight: 1` when a world-fixed key is the intended look; old scenes are not silently changed.

## Independent render review

Write `out/visual-review.json` only after reviewing the actual frozen encode. Record distinct Builder and Reviewer identifiers, the sealed manifest `fingerprint`, actual `video_sha256`, `verdict`, muted opening review, and reviewed plate numbers 0–6. Every non-closed issue goes in findings and blocks release. `evidence` has separate receipts for `opening_playback` (playable video), `cast_sheet`, `face_crops`, `grip_crops`, and `look_check`. Set `barrier_compare` to `pass` with `barrier_pair` evidence when applicable; otherwise explain why it is not applicable in the review notes. This records identity rather than authenticating it; don't assign a different label to the same Builder.

For a local-2k candidate add `hardware` with actual `device_peak_mib`, `context_losses`, `workers`, and `backend`. Put the parity report in `evidence.worker_parity`. Compare actual full-resolution PNGs from independent 1-worker and production-worker runs using `scripts/worker_parity.py`. Include f0, at least two other frames, and worker boundaries and hero contacts where available. Re-review any changed input fingerprint or video hash and run the release audit again. Local GPU measurements still need the actual local environment.

### Binding approvals to exact content

Before each owner approval, run `check-production --gate-hash 1` or `check-production --gate-hash 2` with the normal workspace/slug/output flags. Record the printed `inputs_sha256` alongside the actual decision ref only after approval. Gate 1 covers the script, lore, reference manifest and voice choice. Gate 2 covers the CastSheet receipt and approved featured asset records and bytes. A new hash needs fresh approval. Computing a hash does not approve anything.
