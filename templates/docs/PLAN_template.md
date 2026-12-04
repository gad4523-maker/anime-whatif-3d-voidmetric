# Shot Plan — {{EPISODE_TITLE}}

Episode slug `{{EPISODE_SLUG}}` · 30 fps · 9:16

Total frames: [Exact frame count from the aligned voiceover or timed script]

Describe the episode’s visual reality and the main changes in scale, light, and movement.

## Shot-by-Shot Cinematography & Action Blueprint

Complete this table after voice alignment and before authoring `world.ts`, `story.ts`, or their shot-specific code. Use one row per shot. Put every visual beat in the appropriate row.

| Shot ID | Frame Range [a..b] | Word/Beat Anchor | Action | Shot Scale & 9:16 Placement | Camera Lens & Motion Keys | DOF Focus & Blur | Foreground Parallax & Sightlines | Lighting Transition & Grade |
|---|---|---|---|---|---|---|---|---|
| [Stable ID] | [a..b, inclusive start and exclusive end] | [word NAME @ spokenFrame -> actionFrame] | [Who does what, when, and what must be legible] | [medium; eyes=x,y; subtitle=clear; headroom, lead room and camera-safe crop] | [keys=a,k2; fov=deg,deg; move=trajectory and key aims; peak=Npx/f; roll=min..maxdeg] | [cInf=N; focus=focusOnPoint named world point] | [foreground=element at measured positions and extrema; sightlines=clear named eyes and contact points] | [light=custom makeLightPreset name; XFADE=N; grade=authored grade and transition; cues=Sakuga/optics envelopes] |

## Fill and lock the plan

- Use contiguous integer `a..b` ranges from frame 0 through the total. Use `word NAME @ spokenFrame -> actionFrame` for a word from `voice/words.json`, or `beat NAME @ beatFrame -> actionFrame` for a timed nonverbal beat. Separate multiple cues with `<br>`. Visual action leads its anchor by 0–3 frames.
- Carry the script’s visible consequences into the blueprint. Give the opening two distinct kinetic changes by f84 and keep picture punctuation within 135 frames across the timeline. Record a real action or reveal within a held shot. A second label for the same frame does not add a second event.
- Start the placement cell with `full_body`, `medium`, `closeup`, or `insert`. Record the planned eye point as `eyes=x,y` in NDC, or `eyes=n/a` if the shot has no hero eyes. Aim toward the upper-third line, for example `eyes=0.22,0.28`. Use `subtitle=clear` on mediums and closeups and keep eyes above `y=-0.35`. Record the left/right/top clearances and any intentional bottom crop.
- List two to four ordered `keys` starting at `a`, with one shared vertical `fov` or a value per key. Add camera position/aim or the caller-authored motion parameters, durations and relative offsets under `move`. Specify peak speed in px/frame on a 720×1280 plate and the roll or roll range in degrees. Use `focus=rackFocusPull A -> B` with the pull frames and both targets, or `cInf=0; focus=off` when deep focus is deliberate.
- Measure foreground bounds and critical eye/contact coordinates at their extremes and through dissolve handles. Record exact placement, parallax direction, and which rays have clearance. If there are no blockers, use `foreground=none` and identify the critical points with `sightlines=clear ...`.
- Name each shot’s bespoke `makeLightPreset` entry, set `XFADE=0` for a cut, and record grade and optics start/peak/end frames for any animated cue. Sketch or calculate camera poses, project the planned boxes, and check eye/contact rays before building the first set.
- Run `check-blueprint --plan ... --output ...`, then rerun `init-episode --start-production`. Follow the `references/CAMERA_FILM_LOOK_GUIDE.md` in the skill repository. Revise the plan and regenerate its directing data before implementing timing or lens changes.

## Review before render

- [ ] **Stage 3 `ref_pack/` & Rights (`check-ref-pack`):** `ref_pack/manifest.json` separates `link_only`/`private_study` refs from `bake_allowed`/`release_allowed` files; missing views are marked `inferred`/`unavailable`; commercial `provenance.json` & `voice/vo_takes.json` verified.
- [ ] **Cast & Hero Grips (`check-grips --require-grips`):** Cast matches the verified canon roster. `CastSheet3D` (`f0..f6`) shows grounded rigs, scale, 3D head-local face SDF (`faceShadowSoftness`), AND tight `f6` close-up hand/grip clearance (`attachThroughGrip` / `attachToHand` or `solveGripTransform` + `evaluateGripContact` + explicit `GRIP_LEDGER` even when `owner: "none"`).
- [ ] **VFX & Grounding Rules:** Translucent fields/barriers live in `world.vfxRoot` with clear interiors (`createEnergyShellMesh` low `interiorAlpha`/`noiseOpacity` + crisp Fresnel rim) verified by `EpisodeVfxCompare3D`; zero supernatural VFX in grounded episodes; bespoke sculpted hero props replace any plain primitive cubes across `>= 3` distinct set zones / camera azimuths.
- [ ] **Stepped Performance & Deterministic Evaluation:** All async assets finish loading before `ThreeCanvas` mounts; physics/springs pre-baked offline; seeded randomness (`hash01` — zero `Math.random()`); optional stepped poses use `stepPoseFrame` / `evaluateSteppedTracks` (never stepping camera, focus, captions, or audio); `talk = false` during narrator-only speech.
- [ ] **Framing, Lighting & Parity:** Shadows retain colour (`CHAR_LIGHT_CAMERA_BIAS`), all 5 `ANIME_LIGHT` uniforms synced; camera (`azimuth_span >= 42°`), beat sync, TypeScript, `check-grips`, `check-determinism`, `check-framing --scene --story-ts --plan` (including every active hero prop in `framingBindings`), and `check-worker-parity` (1 vs production workers, same GL backend) pass.
- [ ] **Independent Builder != Reviewer Gate (`check-reviewer`):** Render & freeze commit/inputs; independent Reviewer inspects `EpisodeCastSheet3D` (`f0..f6`), `EpisodeOpeningStrip3D` (`f0..f84`), `EpisodeVfxCompare3D`, `EpisodeLookCheck3D`, and full-size face/hand/prop crops, issuing `out/reviewer-verdict.json` (`release_approved: true` only after passing `qa-audit --require-reviewer`; otherwise deliver labeled `DRAFT`; stop after 2 failed fix passes).
