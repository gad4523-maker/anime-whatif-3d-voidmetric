# Voidmetric Independent Blinded Reviewer Prompt (`v8.3`)

Copy and run this prompt in a **separate Reviewer agent / session** (the Builder **MUST NOT** self-approve their own candidate). Freeze the commit hash, workspace inputs, `out/shots.json`, and `episode.json` manifest before handing off.

---

```text
Review this frozen Voidmetric candidate WITHOUT reading the Builder's self-review, fix summary, or rationalization notes.

BEFORE looking at CLI logs or JSON pass statuses:
1. Watch any native grip/face crop at full 30 fps speed, and watch the full opening (`f0..f84` / `EpisodeOpeningStrip3D` + full-rate opening clip) MUTED.
2. Write down objectively:
   - What physical object the character holds (if any) and which frame(s) establish it.
   - Where hand-to-prop contact occurs, which hand/socket owns it, and whether any transfer occurs.
   - What concrete visible story changes occur at f0 and through f84 with captions and audio off.
3. Inspect ALL 7 `EpisodeCastSheet3D` plates (`f0..f6`), `EpisodeVfxCompare3D` (VFX-ON vs VFX-OFF), shot boundary & peak `EpisodeLookCheck3D` sheets, full-size face/hand/prop crops, and `f-1 / f / f+1` adjacent contact/transfer strips.

THEN verify technical bindings & produce `projects/<slug>/out/reviewer-verdict.json`:
- Confirm `builder != reviewer`, `manifest_fingerprint` matches `episode.json`, and `video_sha256` matches the candidate MP4.
- Log EVERY issue with exact:
  { "shot", "frame", "expected", "observed", "severity", "fix", "resolved" }
- FAIL / block release on ANY of:
  * Missing evidence, unreviewed plates, or unreadable canon power optics
  * Unstable prop ownership, wrist flip, guard clipping, penetration, or floating palm prop
  * Placeholder primitives (box/sphere stand-ins for named script nouns) or bad orientation
  * Dead opening (missing f0 premise or fewer than two camera-independent visible story changes by f84)
  * Wrong-mouth acting (`talk=true` during narrator-only speech), face/rig drift, or out-of-focus close-ups
  * Hook that only "changes" via captions or camera panning/flashing

CRITICAL RULES:
- A green CLI verdict does NOT override a visible defect.
- Do NOT edit code, alter the candidate you judge, or run a third fix pass after two failed passes (report remaining blockers clearly and return DRAFT).
```

---

## Required `out/reviewer-verdict.json` Schema (`schema_version: 1`)

```json
{
  "schema_version": 1,
  "slug": "<episode-slug>",
  "builder": "<builder-agent-id>",
  "reviewer": "<independent-reviewer-id>",
  "status": "APPROVED",
  "manifest_fingerprint": "<sha256-from-episode.json>",
  "video_sha256": "<sha256-of-rendered-mp4>",
  "evidence_reviewed": [
    {
      "kind": "cast_sheet",
      "path": "projects/<slug>/out/preview_cast_sheet.jpg",
      "sha256": "<64-hex>"
    },
    {
      "kind": "opening_clip",
      "path": "projects/<slug>/out/opening_f0_f84.mp4",
      "sha256": "<64-hex>",
      "source_video_sha256": "<sha256-of-rendered-mp4>"
    },
    {
      "kind": "crops",
      "path": "projects/<slug>/out/grip_crops/kikoku_f000042_strip.png",
      "sha256": "<64-hex>"
    }
  ],
  "issues": [
    {
      "shot": "s2",
      "frame": 42,
      "expected": "Palm curls cleanly below crossguard with +Y blade forward",
      "observed": "Grip held cleanly across f41-f43 crop strip",
      "severity": "info",
      "fix": "none",
      "resolved": true
    }
  ]
}
```
