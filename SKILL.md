---
name: anime-whatif-3d-voidmetric
description: >-
   Zero-hardcoding pure-primitives 2.5D/3D production pipeline for ~60 s vertical 2K
   (local-2k via Voidmetric PC Render Studio) or 1080p (cloud-1080p fallback in
   Gemini Tasks) 30 fps Anime/Manga "What If You Woke Up With [Character]'s Power?"
   shorts rendered in Three.js + Remotion: pure code-drawn versatile 2D anime
   characters (`voidmetric_rig_core.ts`, flat-cel thick-ink artstyle locked to
   `references/artstyle_reference_master.jpg`, front/3-4 + side-profile planted
   2-bone IK, dynamic crowd pooling, ZERO image generators) lit inside original
   Shinkai/MAPPA painted Japanese anime 3D worlds (`paint3d_core.ts`,
   `world_kit_core.ts`, physical unlit `NOINK` explainer boards) with real 3D
   signature props (`props3d_core.ts`, `check-grips`).
   Enforces Stage 3 `ref_pack/` rights separation, independent Builder vs. Reviewer
   gates (`check-reviewer`), multi-worker pixel parity (`check-worker-parity`),
   <8 GB RTX VRAM discipline, and strict `input_sealed` vs `release_approved`
   manifest sealing.
---

# Anime What-If 2.5D/3D Short — Voidmetric `v8.3` Pure Code-Drawn Original Artstyle (`artstyle_reference_master.jpg`), Original Anime 3D Worlds & Local AI Audio Pipeline

## Overview

Produces viral **~60-second vertical 30 fps 2.5D Anime explainer Shorts** locked to our **official flat-cel thick-ink channel artstyle** ([`references/artstyle_reference_master.jpg`](references/artstyle_reference_master.jpg) & [`references/voidmetric_v8_1_artstyle_proof.png`](references/voidmetric_v8_1_artstyle_proof.png) — bold uniform `#0d0c12` black ink, crisp flat cel fills, angular V-chin or oval/monster anime heads with neck & ears, layered back-hair tufts, almond anime eyes with catchlight dot, boxy patterned torsos, color-blocked filled sleeves, round cartoon ball-ring hands, vertical filled trousers, and scalloped/cuffed boots — NEVER copied wire-stickmen and ZERO image generators for characters!) rendered via **`voidmetric_rig_core.ts`** inside **hand-painted cel-outlined 3D worlds (`paint3d_core.ts` + `world_kit_core.ts`)** with **physical unlit `NOINK` 3D in-world explainer boards**, **real 3D signature hero props**, fast-cut `1.6–2.0 s` camera rhythm, and **Voidmetric PC Render Studio** (2K GPU Renderer + Commercial-Safe Local RTX 4060 AI Audio Studio).

**ONLY two channel-identity elements stay locked across episodes:**
1. **Official Flat-Cel Thick-Ink Artstyle & Recurring Channel MC** ([`references/artstyle_reference_master.jpg`](references/artstyle_reference_master.jpg), `voidmetric_rig_core.ts` — pure code-drawn multi-angle Canvas2D characters with zero image generators)
2. **Clean Floating Karaoke Subtitle Renderer** (`Subtitles.tsx` — bundled OFL `Montserrat-Black.ttf`, crisp dark outline, karaoke highlight, NO black box, NO pop-up/bounce animation)

**Supported execution workflows:**
- **`gemini-to-pc` (PRIMARY — Build in Gemini Tasks / Codex, Render Native 2K on Local PC GPU):** Build Stages 1–6 in cloud (`cloud-1080p` profile: `EFFECT_MSAA = 2`, `--gl=swangle --concurrency=1` for fast Look-Check stills), package via `whatif_cli.py package-pc`, and drag-and-drop into **Voidmetric PC Render Studio** (`http://127.0.0.1:7860`) to render native **2K `1440×2560` @ `30 fps`** (`EFFECT_MSAA = 4`, `--gl=angle --concurrency=4`), mux `mix.wav`, render `EpisodeThumb`, and run `short_qa.py` locally.
- **`cloud-1080p` (Optional Cloud Self-Render Fallback):** Only if explicitly requested — uses `--gl=swangle --concurrency=1`, `EFFECT_MSAA = 2`, `/tmp/remotion-tmp`, and 300-frame resumable chunks (`whatif_cli.py render-cloud`).
- **`local-2k` (Direct Local GPU PC CLI):** Native `EpisodeShort2K` (`1440×2560`, `30 fps`), `--gl=angle --concurrency=4`, `EFFECT_MSAA = 4`, `F:/remotion-tmp`.

> [!IMPORTANT]
> **Zero-Hardcoding Pure-Primitives Architecture (`v8.3` — Pure Code-Drawn Original Anime Characters + Original Shinkai/MAPPA 3D Worlds):**
> This pack ships **NO** procedural 3D humanoid rigs, **NO** hardcoded rooms/environments, **NO** hardcoded camera presets, **NO** hardcoded VFX classes, **NO** closed lighting dropdowns, and **NO** fixed music mood dropdowns. Every character (`voidmetric_rig_core.ts`), anime world (`world_kit_core.ts`), lighting mood, camera angle/path, 3D hero prop, VFX, shatter, and score is authored bespoke in code from pure primitives with ZERO character image generators:
> - **Pure Code-Drawn Versatile Multi-Angle Character Rig Engine (`voidmetric_rig_core.ts` — PRIMARY DEFAULT, ZERO Image Generators!):**
>   - **Original Voidmetric Anime-Cartoon Identity (Versatile for ANY Character or Monster):** Declarative `CharacterSpec` (`headShape`: `oval | sharp_shonen | square_jaw | round_cute | tall_stoic | monster_horned | curse_skull`; `hairStyle`: `bald | spiky_shonen | swept_gojo | bob_psychic | curtain_bangs | long_flowing | messy_tuft`; `headgear`: `beanie_stars | headband | visor | blindfold | sunglasses | glasses | horns_demon | horns_oni | halo_wheel | crown`; `torsoStyle`: `jumpsuit | jacket_open | hoodie | kimono_robe | armor_plate | suit_tie | monster_body`; `marks`, `powerEffect`, plus `drawExtraHead` / `drawExtraTorso` hooks). Filled ink-outlined anime sleeves & trousers, 5-finger gloved hands, cuffed boots, real neck + ears — zero broken joints, zero AI flicker!
>   - **Full Front/3-4 + True Side-Profile Planted 2-Bone IK (`drawCharacterFront` + `drawCharacterSide`):** Eliminates stiff paper-doll cutouts and sliding feet; includes bespoke story poses (`stand`, `walk`, `run`, `sprint`, `panicSprint`, `sit`, `stomp`, `panic`, `pushup`, `reach`, `leap`, `punch`, `guard`, `float`, `charge`).
>   - **Micro-Acting Timing & Unlimited Crowd Pooling (`lidAt`, `strikeK`, `reactAt`, `VoidmetricStage`):** Exact **4-frame shaped blinks** (`half -> shut -> shut -> half` every `0.6–2.2 s` + automatic blink hiding every expression swap, toggleable OFF for *"don't even blink"* beats), **4f wind-up -> 6f held coil -> 1-frame snap strikes**, **0–3f anticipation** before aligned words, and dynamic `CanvasPool` / `PooledActor` / `PooledFx` staging for `1..30+` reacting heroes, bystanders, or monsters with tight contact shadows + sun-direction shadow tails!
> - **Original Shinkai/MAPPA Anime 3D World Kit & Unlit `NOINK` Explainer Boards (`paint3d_core.ts`, `world_kit_core.ts`, [`references/voidmetric_v8_2_anime_worlds_proof.png`](references/voidmetric_v8_2_anime_worlds_proof.png)):** **NO European storybook cottages or medieval cobblestones** (unless canon is medieval Europe!). Build authentic anime 3D worlds with `ANIME_LOOKS` (`anime_day`, `anime_sunset`, `anime_night`, `anime_domain`), 3-tone hard-cel Shinkai clouds (`animeCloudHD`), modern Japanese concrete towers with balconies & diagonal anime window glare (`addAnimeTower`, `animeFacadeHD`), sakura/emerald/pine foliage (`addAnimeTree`), utility poles (`addUtilityPole`), glowing vending machines (`createVendingMachine3D`), crimson Shinto Torii gates (`addToriiGate`), HDR vertical neon signs (`createAnimeNeonSign3D`), manga-cracked concrete craters (`craterHD`), `Batch` geometry merging, AND physical unlit `NOINK` 3D explainer boards (`createExplainerBoard3D`, `createRetroTV3D`, `createStoreSign3D`)!
> - **Fast-Cut Pacing & Camera Grammar (`cam3d_core.ts` + `story.ts`):** Target **~1 fresh cut or `dollyPush(..., pushK(...))` push every `1.6–2.0 s`** (`25–35+` framings per 60 s short), flash-forward hook + 4-frame white flash, 7-frame 15 Hz sign-alternating `KICKS`, thin-lens `dofAt` (`cInf = 10–16` on close-ups), and a **held 1-second comic/hype payoff** at the end!
> - **Legacy SVG Puppet Compatibility & 3D Prop Sockets (`puppet2d_core.ts`, `props3d_core.ts`, `asset3d.ts`):** Still supported when a user supplies an external layered SVG, plus `backSocket` / `attachThroughGrip` / `check-grips --require-grips` for real 3D signature weapons & artifacts!
> - **3D Destruction, Rapier3D Rigid-Body Physics, Deterministic Quarks GPU Particles & Studio Sakuga Cel VFX (Engine 1 Pure Code — [`references/VFX_DESTRUCTION_GUIDE.md`](references/VFX_DESTRUCTION_GUIDE.md) — `destruct3d.ts`, `particles3d.ts`, `vfx3d.ts`, `sakuga_fx.tsx`):** **`createVoronoiFracture`**, **`createPlaneSlice`** & **`createMultiSliceRig`** (`@dgreenheck/three-pinata`), **`bakeRapierDestruction`** (`@dimforge/rapier3d-compat` rigid-body rubble + optional cel ink `outline` + deterministic collision `impactEvents`), **`runMeshCSG`** (`three-bvh-csg`), **`createDeterministicQuarksRig`** (Mulberry32-seeded `three.quarks` `billboard` / `stretched` / **`trail`** (`WidthOverLength`) / **`mesh`** / `horizontal` + **procedural 4×4 `FrameOverLife` flipbooks** `cel_smoke_flipbook` & `cel_fire_flipbook` + `spark_needle` / `petal` / `star` / `toon` + `ApplyCollision` bounce + multi-`bursts` + `hdrBoost`), **vertex-displaced cel fireballs/plumes (`createVertexExplosionRig`)**, **beam cannons + helical coils (`createEnergyBeamRig`)**, **barrier/domain shells (`createEnergyShellMesh`)**, **ground crack decals & shock rings (`createShockwaveDecalRig`)**, **`createToonVFXMat`**, **`createFlipbookVFX`** (`hdrBoost` + `smoothBlend`), **`createSlashArcMesh`**, **kite-prism lightning (`createBranchingBoltRig`)**, `createLimbSmearRibbon`, `createAfterImageMat`, tracked Kanada wedges (`SpeedlineCue`), `KiteBoltCue`, **`SlashScreenCutCue`**, and `bw_chromatic` / `yutapon_wash` `IMPACT_FRAMES`!
> - **35mm Optical Finishing, Chromatic AO & Painterly Pass (`templates/engine/`):** Optional **`createChromaticAO`** (`n8ao` CC0 chromatic plum/indigo crevice AO via `USE_CHROMAO`), `InkPass`, 2-pass `LensBlur`, 6-level HDR `BloomEffect`, 16-tap `WhipBlur`, `ToneMappingEffect(NEUTRAL)`, `GradeEffect`, optional **`KuwaharaEffect`** (`KUWAHARA` anisotropic brushstroke pass), **`FilmOpticsEffect`** (3-scale warm 35mm halation, radial corner CA, C1 `tanh` highlight shoulder, ragged `SHOCKWAVES` refraction rings, luminance-enveloped film grain)
> - **Zero-Dependency Node.js Physical Audio Studio + `stable-ts` Forced Alignment (`templates/audio/*.mjs` + `align-voice --script-text` + `extract-events`):** 24 physical SFX primitives, Karplus-Strong/Helmholtz/modal physical scoring, `createSpaceIR` parametric room convolution, `1.9–3.0 kHz` voice-presence carving, Bark stand-out lift, pre-impact silence dips, `-14.5 LUFS ±0.5` mastering with `≤−1.50 dBTP` in the WAV and `≤−1.10 dBTP` in decoded AAC, and `stable-ts` forced alignment against `SCRIPT.md`
> - **Local RTX GPU 3D Prop Forge & UV Texture Baker (`forge-asset --bake-texture`, Voidmetric PC Render Studio `v8.3`):** Forge optional anime-textured 3D `.glb` **signature props & world setpieces** (`TripoSG` / `PartCrafter` + automatic **Blender 4.5 LTS `1024px` Reference-Image UV Texture Baking**) and inject into any episode's `public/assets/` alongside pure code-drawn `voidmetric_rig_core.ts` characters!
> - **Local RTX AI Audio Studio** supports Kokoro narration, MOSS-SFX, ACE-Step, and rights-cleared recordings. Record the actual weight revision, checksum, source, and license in episode provenance. Stock F5-TTS weights are restricted to noncommercial research. Tab 4 uses a staged update for narration, alignment, captions, and the mix.

---

## Dependencies

- **Built-in Web Search & Research Verification:** Required for Stage 2 (Canon Lore Fact-Check) and Stage 3 (Adversarial Lore Audit).
- **Cloud Linux Sandbox (`cloud-1080p`):** Debian 12 Linux, Node.js 18+, Python 3.11+ (`pip install numpy scipy pillow`), FFmpeg 5.1+.
- **Local GPU PC (`local-2k`):** Node.js 20+, Remotion + Three.js, FFmpeg, `uv` (`uv run`).

---

## Quick Start

```bash
git clone https://github.com/gad4523-maker/anime-whatif-3d-voidmetric.git
cd anime-whatif-3d-voidmetric

python3 scripts/whatif_cli.py init-episode \
  --slug <episode-slug> \
  --title "What If You Woke Up With <Character>'s Power?" \
  --remotion-root ./workspace-remotion \
  --profile cloud-1080p \
  --bootstrap-remotion \
  --output /tmp/init_ep.json

cd workspace-remotion && npm install && cd ..
pip install -q numpy scipy pillow
```

*(On local PC with `uv`, use `uv run` and `--profile local-2k`.)*

After voice alignment, lock `projects/<slug>/PLAN.md`, run `check-blueprint --plan ... --output ...`, and repeat the scaffold command with `--start-production`.

---

## Utility Scripts (`scripts/whatif_cli.py`)

All subcommands write structured JSON to `--output` and exit `1` on errors:

1. **`init-episode` / `check-blueprint`** — Prepare docs, engine primitives, audio, and CastSheet3D. Fill `PLAN.md`, validate the frame-locked directing table, and rerun `init-episode --start-production` to materialize the episode scene and story files.
2. **`align-voice`** — Converts uploaded voiceover (`.mp3`/`.wav`/`.m4a`) cleanly to 48 kHz 24-bit stereo `voice.wav` and extracts exact Whisper word-level timestamps (`words.json`).
3. **`check-framing` / `check-grips`** — Use `check-framing --story-ts --remotion-root --scene --plan` to project posed mesh bounds, eye and contact landmarks, and caption rectangles through both cameras in a dissolve (legacy `--shots-config` remains for static poses), and **`check-grips --story-ts --remotion-root`** to verify constraint-solved grip residuals (`<= 1 cm`), axis/roll angle (`<= 15°`), guard clearance, zero penetration, and hand-to-world ownership transfer continuity across every frame.
4. **`check-camera`** — **Anti-Tripod Cinema Camera Gate** (`--story-ts` pre-render OR `--video` post-render). Enforces dynamic pacing (`median >= 0.85 px/f`, target `1.5–3.6 px/f`; `hold_pct <= 45%`; `bursts_per_10s >= 2.5`, target `4.5–7.6`) and flags any shot `>= 2.5 s` parked on a static tripod.
5. **`extract-events`** — Auto-extracts picture-locked `AUDIO_EVENTS`, `SHOCKWAVES`, and `IMPACT_FRAMES` directly from `story.ts` into `projects/<slug>/audio/events.json` so physical SFX and pre-impact silence dips lock cleanly to exact 30 fps animation frames with zero manual drift.
6. **`sync-subtitles`** & **`export-srt`** — Converts `words.json` into steady 1–3 word karaoke `subtitles_data.ts` & `.srt` with automatic orphan-word avoidance.
7. **`check-script` / `check-beats`** — Audit spoken rhythm, locked cast, claim traceability and aligned pauses with `check-script --strict`. Use `check-beats --story-ts`, `--shots-json`, or `--check-pacing` to require two visual events by 2.8s and a maximum 4.5s visual gap. Legacy word-sync calls retain their existing verdicts.
8. **`package-pc`** — Pure-Python `.zip` packager bundling `workspace-remotion` (including `mix.wav`, `shots.json`, `short_qa.py`, excluding `node_modules/` and caches) for **Voidmetric PC Render Studio**.
9. **`render-cloud`** — OOM-proof resumable 300-frame chunked 1080p CPU renderer (`--gl swangle --concurrency 1`) + lossless FFmpeg concat & audio mux.
10. **`qa-audit`** — Runs the shared release verification and writes `qa-report.json`. Only `PASS` promotes the candidate. Follow [the episode qualification workflow](references/RELEASE_QUALIFICATION.md).
11. **Local RTX GPU 3D Prop Forge (`forge-asset`) & Commercial Audio Studio:** Forge optional **3D hero props/artifacts** (`.glb`, never humanoid characters) via `whatif_cli.py forge-asset`; run `forge-audio` / `batch-audio` in Voidmetric PC Render Studio Tab 4.
12. **Pure Code-Drawn Cast & World Kits Ready (`v8.3`):** `init-episode` installs `voidmetric_rig_core.ts`, `paint3d_core.ts`, and `world_kit_core.ts` directly into every episode (`whatif_cli.py upgrade-engine` keeps authored episode files `story.ts`, `world.ts`, `cast.ts` protected!). Legacy external `.svg` imports under `public/assets/characters/` remain supported if a user explicitly supplies one.

---

## Execution Modes

Every run operates in one of **3 modes** (default: `MODE: INTERACTIVE`):

| Mode | Human Pauses | Autonomous Self-Critique | Best For |
|---|---|---|---|
| **`MODE: INTERACTIVE`** *(default)* | **2 Gates:** pauses at **Stage 3** (Lore/Script/`REFERENCE_REQUEST.md` refs & VO ask) AND **Stage 4** (3D Character `CastSheet3D` approval) | Standard pre-gate inspection | Hands-on approval at script, reference images & character stages |
| **`MODE: OVERNIGHT_AUTOPILOT`** *(Sleep Mode)* | **0 pauses** if voiceover + refs are uploaded upfront *(or **1 pause** after Stage 3 ONLY to collect missing voiceover + `REFERENCE_REQUEST.md` visual refs for characters/powers/props/environments unless user explicitly says `"skip refs / use canon defaults"`, then **0 pauses** Stages 4 → 7!)* | **STRICT Autonomous Gate Loops:** up to 2 visual self-critique + auto-fix passes on Stage 4 `CastSheet3D` (`f0..f6`) AND Stage 6 `LookCheck3D` before zipping | Overnight hands-off runs — wake up to the finished PC `.zip` |
| **`MODE: FAST_REDO`** | **0 pauses** (reuses existing voiceover, script, and/or approved rigs) | **STRICT Autonomous Stage 6 Look-Check Loop** before zipping | Re-directing an existing episode nonstop into a fresh PC `.zip` |

> [!IMPORTANT]
> `MODE: OVERNIGHT_AUTOPILOT` and `MODE: FAST_REDO` NEVER skip visual verification — they save `preview_cast_sheet.jpg` + `preview_lookcheck_sheet.jpg` alongside `episode_<slug>_pc_bundle.zip`.

---

## Workflow (7 Mandatory Stages & Mode-Aware Gates — Voidmetric `v8.3`)

### Stage 1 — Topic Intake, Mode, Tone Alignment & `v8.3` Character/World/Audio Setup
1. Confirm active mode (`INTERACTIVE`, `OVERNIGHT_AUTOPILOT`, or `FAST_REDO`), and let the user know they can attach character/power/prop/environment reference screenshots upfront (or wait for the tailored Stage 3 `ref_pack/REFERENCE_REQUEST.md` itemized checklist once cast, props & sets are locked).
2. Run `whatif_cli.py init-episode` (`--profile cloud-1080p --bootstrap-remotion` in cloud / Codex; `--profile local-2k` on local GPU PC).
3. **Strict Visual-Tone Integrity (Match the Source Anime's Reality!):** Record the source anime's exact visual reality in `LORE_FACT_SHEET.md` & `PLAN.md`. **NEVER** add fantasy magic halos, glowing energy auras, levitation, or sci-fi beams to grounded/non-supernatural anime (like *Dr. STONE*, *Death Note*, *Vinland Saga*, *Blue Lock*, *Haikyu!!*) — tell grounded stories through bespoke physical environments, realistic props, expressive character acting, and physical micro-FX (steam, chalk dust, rain, sparks) only when physically earned!
4. **Pure Code-Drawn Versatile Character Rig Engine (`voidmetric_rig_core.ts` — ZERO Image Generators, ZERO 3D Humanoids!):**
   - **Priority 1 — Official Flat-Cel Thick-Ink `CharacterSpec` Rigs (`voidmetric_rig_core.ts` + `cast.ts`):** Match [`references/artstyle_reference_master.jpg`](references/artstyle_reference_master.jpg) and [`references/voidmetric_v8_1_artstyle_proof.png`](references/voidmetric_v8_1_artstyle_proof.png) 100% in code via declarative `CharacterSpec` (`headShape`, `hairStyle`, `headgear`, `torsoStyle`, `marks`, `powerEffect`, plus custom `drawExtraHead` / `drawExtraTorso` hooks for any anime hero, villain, or monster!). Render front/3-4 (`drawCharacterFront`) AND true side-profile planted 2-bone IK (`drawCharacterSide`), 4-frame `lidAt()` blinks, `strikeK()` 4f wind-up -> 6f coil -> 1f snap strikes, and `VoidmetricStage` crowd pooling for `1..30+` reacting actors — synchronous on frame 0 with zero external SVG fetch or AI flicker!
   - **Real 3D Hero Props & Optional Legacy SVG Compatibility:** Pair code-drawn characters with real **3D hero signature props** (`props3d_core.ts` / `asset3d.ts` on `NOINK`). Legacy `puppet2d_core.ts` remains available ONLY when a user explicitly supplies an external `.svg`. **NEVER sculpt procedural 3D humanoid bodies or ask for `.vrm` rigs!**
5. **Audio Asset Request & Studio Tab 4 Handoff (`v8.3` Physical DSP + Local AI Audio Studio Prompts):**
   - If the user already uploaded a **Voiceover** (`.wav`/`.mp3`, ~52–62 s, 150–175 words), align it with `align-voice --script-text`. If NOT uploaded yet, pause cleanly **at Stage 3** in `INTERACTIVE` (or use `Kokoro-82M` locally / clean timed cue tracks in `OVERNIGHT_AUTOPILOT` so the bundle builds cleanly for Tab 4 Voice injection!).
   - **ALWAYS output ready-to-copy-paste Tab 4 Prompts** inside `SCRIPT.md` and your delivery summary so the user can generate & 1-click inject studio audio locally on their PC:
     - Clean **Narrator Script text** for `Kokoro-82M` or a rights-cleared recording
     - **5–8 bespoke 48 kHz AI SFX prompts** (`MOSS-SoundEffect-v2.0`, filenames matching `audio_cues.json`)
     - **1 bespoke 48 kHz Stereo Instrumental BGM prompt** (`ACE-Step 1.5 Turbo`, including BPM & duration)
   - Also synthesize physical Node.js fallback WAVs in `audio/` via `audio_studio.mjs` so the packaged `.zip` already has a complete `-14.5 LUFS` `mix.wav` out of the box (and upgrades effortlessly when the user injects Tab 4 AI SFX/BGM on their PC!).

### Stage 2 — Mandatory Full-Canon Lore & Power Fact-Checker Gate

1. Follow the [lore, script and pacing guide](references/LORE_SCRIPT_PACING_GUIDE.md). Identify the original work, governing continuity, latest verified chapter/volume and adaptation cutoff. Search catalog metadata for leads, then open the works themselves.
2. Use Tier 1 original material, official databooks, and attributable author Q&As for claims about that continuity. Use Tier 2 official adaptations for what they establish and record divergences. Exclude Tier 3 filler and unsupported fan claims from the governing continuity.
3. In `LORE_FACT_SHEET.md`, record the primary locators, limits, and exceptions. Map exact spoken canon claims to evidence and keep conditional real-world consequences under their own inference IDs. **Channel Spoiler Policy (LOCKED):** All manga, light-novel, and manhwa spoilers are **ALLOWED by default** — use full up-to-date canon directly and **NEVER pause or ask the user about spoilers** (unless they explicitly ask for anime-only).

### Stage 3 — ~60s Viral Script, Retention Hook, Adversarial Lore Audit & Named-Cast Asset Lock (**GATE 1**)

1. Follow the [lore, script and pacing guide](references/LORE_SCRIPT_PACING_GUIDE.md). Draft 150–175 spoken words for 52–62s and a hard 65s cap after alignment (~2.4–3.4 words/sec overall across the episode, `3.3–4.1` words/sec inside active spoken segments excluding pauses). Get the paradox and a physical consequence into the opening sentence within 16 words. Plan two distinct kinetic frames in f0..f84.
2. Map every sentence to a visible action, with authored re-hooks around 6–10s apart and an earned reveal. Set `Twist silence` around the reveal. End on the payoff word. Use the [camera and film look guide](references/CAMERA_FILM_LOOK_GUIDE.md) to plan the visual handoff.
3. Try to disprove each factual clause against full canon continuity and review exceptions and translations. Update the claim matrix after any rewrite and record the adversarial audit `PASS`. Lock every visible named character and model source in `## On-Screen Named Cast Roster` using verified reference material.
4. Run `whatif_cli.py check-script --script-md SCRIPT.md --lore-md LORE_FACT_SHEET.md --strict --output script-draft-qa.json` before cast production or the first final voice pass.
5. **Stage 3 Mode Gate (MANDATORY Visual Reference & Asset Request via `ref_pack/REFERENCE_REQUEST.md`):**
   - Populate `projects/<slug>/ref_pack/REFERENCE_REQUEST.md`, `projects/<slug>/ref_pack/manifest.json`, and `projects/<slug>/ref_pack/cast/<char_id>/landmarks.json` (recording observed vs. inferred `front`, `three_quarter`, `profile`, and `back` views for every visible named character).
   - **`MODE: INTERACTIVE` (MANDATORY HARD ASK BEFORE STAGE 4!):**
     Present `LORE_FACT_SHEET.md`, `SCRIPT.md` (with `## On-Screen Named Cast Roster`, **`## On-Screen Signature Powers, Props & Visual Mechanics`**, ready-to-paste `Kokoro-82M` script, `MOSS-SFX` prompts, and `ACE-Step 1.5` instrumental BGM prompt), AND **paste the concrete item-by-item Visual Reference Request directly in chat BEFORE building anything in Stage 4**, asking the user for:
     - **1. Script & Cast Sign-Off (Do NOT Ask About Spoilers):** Confirm `SCRIPT.md` + locked `On-Screen Named Cast Roster` + `On-Screen Signature Powers, Props & Visual Mechanics`. (All manga/novel spoilers are automatically allowed — never ask whether to keep or omit spoilers!)
     - **2. Every Named Character & Outfit/Form Variant (Canon Visual Refs for `CharacterSpec`):** List **every visible named character, monster, and outfit/form variant** and ask the user to attach clean canon 2D reference screenshots (purely for canon color/hair/outfit/emblem accuracy when coding their `CharacterSpec` in `voidmetric_rig_core.ts` — ZERO image-generated puppets needed!), OR confirm using documented canon design.
     - **3. Signature Powers, Domains, Auras, Hand-Signs & Held Props Visual Refs:** List **every signature power/barrier/hand-sign AND every held weapon/relic/prop** locked in `On-Screen Signature Powers, Props & Visual Mechanics`, and ask the user to attach 2D reference screenshots/clips (guard/hilt/grip/optics) OR confirm the documented canon visual design!
     - **4. All `3+` Environments / Set Zones & Lighting Mood:** List **all `3+` distinct Act 1 / Act 2 / Climax set locations** and ask for 2D architecture/sky-mood screenshots OR confirm bespoke canon staging!
     - **5. Voiceover Audio Choice:** Ask them either to attach their recorded/generated `.wav`/`.mp3` narration, OR confirm generating via Tab 4 (`Kokoro-82M`) / proceeding with timed beats + fallback mix for later PC Studio replacement.
     **STOP and wait for their reply & uploads before moving to Stage 4.**
   - **`MODE: OVERNIGHT_AUTOPILOT`:** If the user uploaded voiceover + visual references upfront (or explicitly said `"skip refs / use canon defaults"`), run **Stages 1 → 7 nonstop with ZERO pauses** (labelling unshown angles `"inferred"`/`"unavailable"` in `landmarks.json`). Otherwise pause **once** at Stage 3 to present the itemized `REFERENCE_REQUEST.md` checklist + voiceover ask so the user can attach anything needed before Stage 4 sculpting!

### Stage 4 — Pure Code-Drawn `voidmetric_rig_core.ts` Cast & 3D Prop Showcase (**HARD STOP IN `INTERACTIVE` | AUTONOMOUS SELF-CRITIQUE IN `OVERNIGHT_AUTOPILOT`**)
> [!CAUTION]
> - **`MODE: INTERACTIVE`:** **HARD STOP BEFORE VIDEO CREATION** — Author all named `CharacterSpec` cast designs in `cast.ts` + any 3D signature props (`props3d_core.ts`), render all **7 plates (`f0..f6`)** via `CastSheet3D` (front/3-4/side-profile turnaround, extreme face close-ups, artstyle match check vs `references/artstyle_reference_master.jpg`, cast height lineup, 10 live expressions `f4..f5`, AND `f6` 4-phase side-profile planted 2-bone IK stride + prop alignment!), and get explicit user approval before Stage 5–7.
> - **`MODE: OVERNIGHT_AUTOPILOT`:** Execute a **strict autonomous visual self-critique loop (up to 2 fix iterations)** inspecting EVERY rendered `CastSheet3D` plate (`f0..f6`: bold `#0d0c12` thick ink, crisp flat-cel fills, recognizable canon silhouette/hair/headgear/outfit, accurate height proportions, clean side-profile planted feet, AND crisp expressions), save `projects/<slug>/out/preview_cast_sheet.jpg`, and proceed straight to Stage 5.

1. **Official Channel Artstyle & Cast Specs (`voidmetric_rig_core.ts` + `cast.ts`):**
   - Lock every character to [`references/artstyle_reference_master.jpg`](references/artstyle_reference_master.jpg) (uniform `#0d0c12` bold ink, crisp flat cel fills, angular V-chin or oval/monster anime head + neck + ears, layered back-hair tufts, almond anime eyes with catchlight dot, boxy patterned torso, color-blocked sleeves, round ball-ring hands, vertical filled trousers, scalloped/cuffed boots).
   - Export `HERO_SPEC` and `CAST_SPECS` from `cast.ts` so `CastSheet3D.tsx` renders your exact episode cast automatically with zero async SVG delays.
   - Pair with real 3D signature weapons/wheels/halos in `makeAnimeMat` / `props3d_core.ts` strictly on layer `NOINK`.

### Stage 5 — Audio Mastering (`v8.3` Local AI Audio + Physical DSP) & Exact `stable-ts` Subtitle Sync
1. Preserve the narrator's natural vocal timbre & timing (`Kokoro-82M` or a rights-cleared user recording) — run `whatif_cli.py align-voice --script-text projects/<slug>/SCRIPT.md --engine auto` (`stable-ts` exact forced alignment against `SCRIPT.md` using only the spoken block so production notes and prompt prose stay out of the alignment) to create 48 kHz 24-bit `voice.wav` + `words.json`. (`audio_studio.mjs` applies transparent 68 Hz rumble HPF + gentle sibilance/crest protection by default unless `"voice_untouched": true`.)
2. Audit the measured cue start, WPM and gaps with `check-script --words-json voice/words.json --cues-json audio/audio_cues.json`. Listen to pronunciations and intentional pauses, then run `whatif_cli.py sync-subtitles --max-words 3` (orphan-free 1–3 word steady karaoke `subtitles_data.ts`) + `export-srt`.
3. Once `story.ts` timing is finalized (or updated in Stage 6), run `whatif_cli.py extract-events --story-ts src/videos/<slug>/story.ts --remotion-root ./workspace-remotion --output projects/<slug>/audio/events.json` so picture-locked `AUDIO_EVENTS`, `SHOCKWAVES`, and `IMPACT_FRAMES` snap cleanly to exact 30 fps frames!
4. Configure `projects/<slug>/audio/audio_cues.json` **including `music_prompt`, `sfx_files`, `sfx_prompts`, and `acts.twist_silence_start_s` / `twist_silence_end_s`** (or `acts.silences`), so users can generate all missing AI BGM & SFX stems in **1 click** inside Tab 4 Batch Studio (or `whatif_cli.py batch-audio`), and run `node projects/<slug>/audio/audio_studio.mjs` (or `python3 mix_episode.py`) to master `mix.wav` (`-14.5 LUFS`, true peak `<= -1.1 dBTP`) with twist-silence automation on **both** AI `music.wav` and procedural scores, dual-band (`340 Hz` de-mud + `2.4 kHz` presence) voice carving, hero-to-bed SFX ducking, active-block SFX leveling, Bark-band stand-out lift, and pre-impact silence dips!

### Stage 6 — 100% Bespoke Original Anime 3D Worlds (`world_kit_core.ts`), Custom Lighting, Fast-Cut Camera Directing, `voidmetric_rig_core.ts` Acting & Zero-Clipping Look-Check Gate

Use the [release qualification workflow](references/RELEASE_QUALIFICATION.md) to bind actual scene evidence, compare deterministic playback, and collect look-check stills at optical and action peaks.

**Entry gate.** Follow the [camera and film look guide](references/CAMERA_FILM_LOOK_GUIDE.md). Before authoring `world.ts` or `story.ts`, lock every shot and beat in `PLAN.md`. Measure the staging and ray clearance, record 2–4 camera keys, eye position, FOV, focus and optics transitions, then pass `check-blueprint` and rerun `check-script --strict` with `--lore-md`, `--plan-md`, `--cues-json`, and aligned `--words-json` when available. Run `init-episode --start-production` once the blueprint is locked. Update the plan before changing locked timing or lens choices. This applies to every execution mode, including FAST_REDO.
1. **MANDATORY Frame-0 Async Preload Pattern (Only Needed for Optional `.GLB` Props / Rapier Physics — `voidmetric_rig_core.ts` Characters Are 100% Synchronous!):**
   Whenever an episode loads optional async assets (`loadAnimeGLB` for 3D signature props or `bakeRapierDestruction`), ALWAYS await ALL promises inside the **outer Remotion React component** using `delayRender()` / `continueRender()` and **only mount `<ThreeCanvas>` once `assets !== null`**:
   ```tsx
   const [handle] = useState(() => delayRender("load-voidmetric-v83-assets"));
   const [assets, setAssets] = useState<LoadedAssets | null>(null);
   useEffect(() => {
     let alive = true;
     Promise.all([
       loadAnimeGLB(staticFile("assets/props/weapon.glb")),
       // bakeRapierDestruction(...)
     ]).then(([weapon]) => {
       if (!alive) return;
       setAssets({ weapon });
       continueRender(handle);
     }).catch((e) => cancelRender(e));
     return () => { alive = false; };
   }, [handle]);
   if (!assets) return null;
   return <ThreeCanvas ...><Scene assets={assets} /></ThreeCanvas>;
   ```
2. **100% Bespoke Multi-Zone Painted 3D Worlds & True Hero Props (`env3d_core.ts`, `world_fx.ts`, `props3d_core.ts`):**
   - Author **at least 3 distinct spatial set zones / environments** across Act 1, Act 2, and Climax matching the locations described in `SCRIPT.md`'s Retention Map (**NEVER** leave all shots in one unchanging front-facing street/plaza!) and sculpt recognizable multi-part 3D hero props for EVERY concrete noun spoken in `SCRIPT.md` (vehicles, creatures, furniture, artifacts — NEVER plain cube crates!) using `makePaintedMat` / `makeEnvTex` / `celTex` / `hash01`.
   - **Zero Floating or Inverted Hand Props in `cast.ts`:** Attach ALL gripped weapons/handles strictly inside `hand.root` via **`attachThroughGrip(hand, prop, { gripY, guardY, rot })`** (updating `socket.rotation` per shot to match `Hand3D` axes so `+Y` blades always point outward past the forearm/thumb web — NEVER backward through the guard or thighs!) and attach ALL handheld items/orbs/fruits/relics inside `hand.root` via **`attachToHand(hand, prop, { pos, rot })`** — NEVER guess floating world coordinates near the chest or in mid-air!
   - **Painted Texture Craft (`mromidev` `textures.md` Principles):** Every major floor, wall, road, ground, or facade MUST carry a deterministic painted `CanvasTexture` (`hash01()`, NEVER `Math.random()` and NEVER flat untextured Play-Doh boxes!), bright sunlit albedos, **colored darks** (`L* >= 18`), thin warm-tinted seams (`~0.4×` albedo), 3-tone cumulus clouds, and wet-night reflections where appropriate.
3. **Bespoke 3-Act Custom Lighting & Full Character-to-World Integration (`lights.ts`, `world.ts`):**
   - Define custom episode lighting moods in `lights.ts` via `makeLightPreset({ ... })` shifting color temperature across acts!
   - Keep sunlit shadows bright & colorful (`shade/lit ≈ 0.46–0.52`), compress vivid sky gradient stops into `0°–26°` elevation, drive `sunDisc`, AND always sync ALL 5 `ANIME_LIGHT` uniforms (`uLightDir`, `uKeyColor`, `uAmbientTint`, `uRimTint`, `uRimBoost`) so `.glb`, `.vrm`, and procedural characters live INSIDE every lighting mood! Keep **`FilmOpticsEffect`** enabled at the end of `EffectComposer`.
4. **100% Custom Multi-Keyframe Camera Directing, Multi-Angle Variety, Cinema DOF & Pacing (`cam3d_core.ts`, `WhipBlur`, `sakuga_fx.tsx`):**
   - **Custom Angles Every Shot — ZERO Static Tripods OR 1-Spot Frontal Cones:** Chain `2–4` custom `CamKey` keyframes per 3–6 s shot via `runCamKeys(CAMS[id], f)` (`median >= 0.85 px/f`, `hold <= 45%`, `bursts >= 2.5/10s`) AND vary camera azimuths (`azimuth_span >= 42°` via 3/4, profile, OTS, low-angle, reverse shots) or stage across distinct set zones (`look_travel >= 2.8 m`)!
   - Fit the rolled 9:16 frustum with `compose916Framing`. Author `FRAMING_TARGETS` (including active handheld weapons/props & hero vehicles!), `OCCLUDERS`, and focus points from the same rig, set and prop coordinates. Include dissolve handles and add acting/prop/power extrema to `LOOK_CHECK_FRAMES`.
   - Drive optional visual envelopes via `opticsAt`, `gradeBlendAt`, and `lightBlendAt`. Use above-1.0 linear highlights for the anamorphic pass, and keep `EFFECT_MSAA >= 2` for depth effects.
   - **True Cinema DOF + `focusOnPoint` + Foreground Parallax:** Use `cInf: 0` on wides and rich bokeh **`cInf: 10–15`** on close-ups/mediums/inserts (NEVER weak `cInf: 2–3`!), locking sharp focus with **`focusDist: focusOnPoint(camAt(id, f), heroPos)`** whenever `cInf >= 8`!
   - **Genre-Matched Sakuga & Bespoke Canon VFX Punctuation:** Follow [`references/VFX_DESTRUCTION_GUIDE.md`](references/VFX_DESTRUCTION_GUIDE.md) — author every barrier/dome/aura/slash strictly from pure low-level primitives (`createEnergyShellMesh` with low `interiorAlpha` `0.00–0.04`, low `noiseOpacity` `0.04–0.12`, high `rimPower` `3.0–5.0`, `doubleSide: true`, plus `createCustomVFXMat` rim/floor rings so interior characters stay razor-clear; `createSlashArcMesh`; fine tapered `createBranchingBoltRig` `radius: 0.012–0.018`; `createShockwaveDecalRig`; `IMPACT_FRAMES`; `HIT_STOPS`; `SPEEDLINES`; `SlashScreenCutCue`; `SHOCKWAVES`), keeping every translucent VFX volume cleanly on layer `NOINK`.
5. **Character & Prop Acting (`voidmetric_rig_core.ts`, `props3d_core.ts`, `asset3d.ts`):**
   - **Pure Code-Drawn Versatile Rigs (`voidmetric_rig_core.ts` — Primary):** Drive `VoidmetricStage` (`stage.actor(spec, ...)` + `stage.fx(...)`) with `view: "front" | "side"`, full pose library (`stand`, `walk`, `run`, `sprint`, `panicSprint`, `sit`, `stomp`, `panic`, `pushup`, `reach`, `leap`, `punch`, `guard`, `float`, `charge`), `lidAt()` 4-frame blinks, `strikeK()` 4f/6f/1f snap strikes, `reactAt()` anticipation, `talk = false` during off-screen narration, and real-time `sunDir` shadow tails.
   - **Attached 3D Hero Props (`props3d_core.ts` / `asset3d.ts`):** Keep 3D signature weapons, halos, vehicles, and physical unlit explainer boards (`createExplainerBoard3D`, `createRetroTV3D`, `createStoreSign3D`) strictly on layer `NOINK` with `root.updateMatrixWorld(true)` before computing world coordinates.
6. **VO-Led Graybox Animatic & Mandatory Universal Episode Test Suite + Independent Reviewer Gate (Zero Waivers!):**
   - **Stage 3 `ref_pack/` Gate:** Populate `projects/<slug>/ref_pack/manifest.json` per [`references/REF_PACK_SPEC.md`](references/REF_PACK_SPEC.md) separating `link_only`/`private_study` research from `bake_allowed`/`release_allowed` files, tagging missing angles honestly as `inferred` or `unavailable`, and passing `whatif_cli.py check-ref-pack --manifest ...`. NEVER project `link_only` or `private_study` refs onto 3D textures/bakes (`server.py` enforces this too!).
   - **Graybox Animatic Check Before Polish:** Before heavy FX/shader polish, render a quick low-sample camera + `f0..f84` `EpisodeOpeningStrip3D` pass timed to the locked VO/beats so premise readability at `f0` and two distinct visual events by `f84` are proven early.
   - **Engine Upgrades Safely:** When syncing engine updates into an existing workspace, ALWAYS preview with `whatif_cli.py upgrade-engine --dry-run` first so authored episode files (`story.ts`, `world.ts`, `cast.ts`, `puppet2d_guest.ts`, `SCRIPT.md`, `PLAN.md`) are never overwritten.
   - Pass ALL automated gates BEFORE packaging: `npx tsc --noEmit` (`0` errors), `whatif_cli.py check-script --strict ...` (`PASS`), `whatif_cli.py check-ref-pack ...` (`PASS`), `whatif_cli.py check-blueprint ...` (`PASS`), `whatif_cli.py check-framing --scene --story-ts ... --plan ... --height ...` (`PASS` with all active hero props included in `FRAMING_TARGETS`), `whatif_cli.py check-grips --require-grips --story-ts ... --remotion-root ...` (`PASS` for all declared `framingBindings(...).grips` contacts + explicit `GRIP_LEDGER`), `whatif_cli.py check-camera --story-ts ...` (`PASS`), `whatif_cli.py check-determinism --story-ts ...` (`PASS`), and `whatif_cli.py check-beats --story-ts ... --shots-json ... --remotion-root ...` (`PASS`), plus `check-worker-parity` on PC before shipping a 2K release. The pacing report must show two distinct visual frames in `f0..f84`, a recognizable opening premise on frame 0, the approved Twist Silence, and a largest visual gap of `135f` or less. Declare meaningful nonverbal `VISUAL_BEATS` when an action does not change the shot.
   - **Independent Builder != Reviewer Visual Audit:** Freeze commit + inputs, then hand `EpisodeCastSheet3D` (`f0..f6`), `EpisodeOpeningStrip3D` (`f0..f84`), `EpisodeVfxCompare3D`, `EpisodeLookCheck3D` sheets (`<= 16` tiles/sheet), and full-size face/hand/prop + `f-1/f/f+1` crop strips (`check-grips --export-crops-dir`) to an **independent Reviewer** using [`REVIEWER_PROMPT.md`](REVIEWER_PROMPT.md) (the Builder NEVER approves their own candidate!). Record `out/reviewer-verdict.json` and pass `whatif_cli.py check-reviewer`. Stop after 2 failed fix passes and report blockers; if independent review is unavailable (or unresolved `INTERACTIVE` gates remain), deliver as `DRAFT` only (`package-pc --draft`). Record structured `{ shot, frame, expected, observed, severity, fix, resolved }` issues and verify every tile for:
     - **A. Hand Grips & Handheld Props:** Every gripped weapon sits below `guardY` with blade/tip aimed outward along the forearm movement (NEVER inverted downward or piercing body/guard), and every palm prop/orb/relic is parented inside `hand.root` (NEVER floating in front of chest/hips/air).
     - **B. Signature Ability & VFX Clarity:** Every power/domain/transformation/impact matches canon (`0` supernatural effects in grounded episodes); characters standing inside translucent barriers/domes stay crisp and unsmudged (low `interiorAlpha`/`noiseOpacity`, sharp perimeter/floor rim); VFX never draws ghost `InkPass` boxes.
     - **C. Script-to-Scene Asset Fidelity:** Every concrete noun spoken in `SCRIPT.md` has a sculpted multi-part 3D asset (zero plain cube stand-ins), and Act 1 / Act 2 / Climax clearly traverse `>= 3` distinct spatial zones / camera azimuths.
     - **D. Expressive Acting & Stepped Pacing:** Every shot has unique torso/limb/hand silhouette & gaze (`talk = false` during off-screen narration; `stepPoseFrame` holds cleanly without stepping camera/captions/audio).
     - **E. 9:16 Framing, Focus & Render Integrity:** Zero blank frame-0, zero flipped `.glb`, zero ghost T-pose lines, zero clipped heads/hands/weapons at screen edges, and crisp subject focus (`focusOnPoint`) when `cInf >= 8`.

### Stage 7 — Package `.zip` for Voidmetric PC Render Studio `v8.3` (Primary) & Final Delivery

`seal-episode` produces an **`input_sealed`** (`seal_scope: "input_sealed"`) manifest covering all workspace inputs, `engine_hashes`, `ref_pack`, and commercial `provenance.json` (while `qa-audit --require-reviewer` sets `release_approved: true` ONLY after an independent `out/reviewer-verdict.json` passes). Voidmetric PC Render Studio executes GPU stages serially under `GPU_JOB_LOCK` (`<= 6.5 GiB` VRAM ceiling on RTX 4060 8 GB, stepping workers `4 -> 2 -> 1` before reducing visual quality, and logging `out/gpu-telemetry.json`). Use `package-pc --draft` for Cloud handoff bundles or when any gate/review remains open; NEVER treat a cloud CPU MP4 as a substitute for the native 2K master.
1. **DEFAULT CLOUD / CODEX DELIVERY (Codex / Gemini Tasks → Voidmetric PC Render Studio `v8.3` — Native 2K GPU):**
   - Confirm `workspace-remotion/public/assets/` contains all used `.glb`/`.vrm`/`.vrma` files, `projects/<slug>/out/shots.json` exists, and mastered `projects/<slug>/audio/mix.wav` (`-14.5 LUFS`) exists.
   - Run `seal-episode` first if all release inputs (`voice.wav`, `provenance.json`, `out/hook-review.json`) are complete, then run `package-pc`; otherwise add `--draft` for pre-audio / pre-encode PC handoff:
     ```bash
     # When all release inputs are complete:
     python3 scripts/whatif_cli.py seal-episode \
       --remotion-root ./workspace-remotion --slug <slug> --profile local-2k \
       --output ./workspace-remotion/episode.json
     python3 scripts/whatif_cli.py package-pc \
       --remotion-root ./workspace-remotion --slug <slug> --profile local-2k \
       --out-zip ./episode_<slug>_pc_bundle.zip --output /tmp/pkg_pc.json
     # Or for pre-MP4 / pre-Tab-4 Cloud handoff:
     python3 scripts/whatif_cli.py package-pc --draft \
       --remotion-root ./workspace-remotion --slug <slug> \
       --out-zip ./episode_<slug>_pc_bundle.zip --output /tmp/pkg_pc.json
     ```
   - Verify `/tmp/pkg_pc.json` shows `contains_mastered_mix_wav: true`, `contains_shots_json: true`, and lists every `.glb`/`.vrm`/`.vrma` inside `bundled_3d_assets`!
   - Deliver `./episode_<slug>_pc_bundle.zip` + `preview_cast_sheet.jpg` + `preview_lookcheck_sheet.jpg` + **ready-to-paste `Tab 4 Local AI Audio` prompts** (`Kokoro-82M` narrator script, 5–8 bespoke `MOSS-SoundEffect-v2.0` SFX prompts, 1 bespoke `ACE-Step 1.5 Turbo` instrumental BGM prompt) + concise QA summary for 1-click drag-and-drop into **Voidmetric PC Render Studio `v8.3`** (`http://127.0.0.1:7860`: inject Tab 4 audio -> click **Start PC Render** for native **2K `1440×2560`, 30 fps**).
2. **Optional Cloud Self-Render Fallback:** Only if user explicitly requests cloud MP4 render — run `whatif_cli.py render-cloud` (`300`-frame chunks, `--gl swangle --concurrency 1`) + `qa-audit --profile cloud-1080p`.
3. **Direct Local GPU PC CLI (`local-2k`):** `REMOTION_TMP=F:/remotion-tmp`, render `EpisodeShort2K` (`--crf=16 --gl=angle --concurrency=4`), mux AAC 256k, clean temp caches, run `qa-audit --profile local-2k`.

---

## Locked Technical & Channel Contracts

| Contract | Locked Rule |
|---|---|
| **Zero Hardcoding** | Every set, texture, lighting mood, camera angle/path, character pose, prop, VFX shader, and score is authored bespoke per episode from pure primitives |
| **8 Non-Negotiable Rules** | Follow pipeline + Channel MC + clean karaoke; zero presets; Stage 3 `ref_pack/` (`check-ref-pack`) separating `link_only`/`private_study` from `bake_allowed`/`release_allowed`; reproducible seeded frames + `check-determinism` + `check-worker-parity`; Builder != Reviewer (`check-reviewer`, 2-pass stop); `check-grips --require-grips` + selective pose stepping; RTX 4060 `<= 6.5 GiB` VRAM serial execution; commercial rights provenance; private handoffs with zero unverified claims |
| **Pure Code-Drawn Cast (`v8.3`)** | **PRIMARY DEFAULT:** `voidmetric_rig_core.ts` (`CharacterSpec` + `VoidmetricStage`, locked flat-cel thick-ink artstyle in `references/artstyle_reference_master.jpg`) — front/3-4 + true side-profile planted 2-bone IK, `lidAt()` 4-frame blinks, `strikeK()` snaps, unlimited crowd pooling, ZERO image generators, synchronous on frame 0! Pair with real **3D hero signature props** (`props3d_core.ts` / `asset3d.ts` on `NOINK`). Zero procedural 3D humanoids! |
| **Original Anime 3D Worlds (`v8.3`)** | `paint3d_core.ts` + `world_kit_core.ts` (`ANIME_LOOKS`, `animeCloudHD`, `addAnimeTower`, `addAnimeTree`, `addUtilityPole`, `createVendingMachine3D`, `addToriiGate`, `createAnimeNeonSign3D`, `craterHD`, unlit `NOINK` `createExplainerBoard3D` / `createRetroTV3D` / `createStoreSign3D`). Never generic European medieval cottages unless canon demands Europe! |
| **Full-Canon Spoilers** | **ALL manga/novel/manhwa spoilers ALLOWED by default.** Always use full up-to-date canon directly and **NEVER pause or ask the user about spoilers** (unless they explicitly request anime-only) |
| **Narration and visual pacing** | Frame-timed opening consequence, recognizable frame-0 premise, two distinct visual events by `f84` (2.8s), Twist Silence window, `talk = false` for narrator-only speech, maximum 4.5s (`135f`) picture gap, verified runtime `52–62s` (`<= 65s`), and `vo_takes.json` provenance into `mastering.json` |
| **Frame-0 Async Preload** | `voidmetric_rig_core.ts` characters render synchronously on frame 0; whenever an episode loads optional async `.glb` props (`loadAnimeGLB`) or `bakeRapierDestruction`, ALWAYS await them with `delayRender()` in the outer React component BEFORE mounting `<ThreeCanvas>` |
| **NOINK Layer Rule** | All `voidmetric_rig_core.ts` actors/FX, physical explainer boards (`createExplainerBoard3D`, `createRetroTV3D`, `createStoreSign3D`), 2D comic/HUD cards, and 3D hero props MUST stay on layer `NOINK` so world `InkPass` never outlines transparent cards |
| **Artstyle Lock** | Official flat-cel thick-ink channel look locked to [`references/artstyle_reference_master.jpg`](references/artstyle_reference_master.jpg) and [`references/voidmetric_v8_1_artstyle_proof.png`](references/voidmetric_v8_1_artstyle_proof.png) |
| **Subtitles** | `Subtitles.tsx`: `66px` baseline (`height / 1920` scaled), bundled `Montserrat-Black.ttf`, crisp dark outline + karaoke highlight, **NO black box**, **NO bounce** |
| **9:16 Safe Frustum** | `halfWidth = D * tan(fov/2) * 0.5625`; `0` clipped heads/limbs/props (`check-framing` PASS) |
| **Anti-Tripod Camera** | `check-camera` PASS (`median >= 0.85 px/f`, `hold <= 45%`, `bursts >= 2.5/10s`, `0` static tripod shots) |
| **Cloud 1080p / Local 2K** | Cloud/Codex: `1080×1920`, `30 fps`, `EFFECT_MSAA = 2` (NEVER 0!), `--gl=swangle --concurrency=1`; Local PC: `1440×2560`, `30 fps`, `EFFECT_MSAA = 4`, `--gl=angle --concurrency=4`, `-14.5 LUFS` |

---

## Common Mistakes (Never Repeat!)

1. **NEVER Set `EFFECT_MSAA = 0` With `LensBlur` (100% Black Screen Bug!):** Always use `EFFECT_MSAA = 2` on CPU `swangle` and `EFFECT_MSAA = 4` on GPU.
2. **Blank Frame 0 When Loading `.GLB` / `.VRM`:** NEVER load `loadAnimeGLB` / `loadVRMCharacter` inside `<ThreeCanvas>` — ALWAYS `delayRender()` + await in the outer React component and only mount `<ThreeCanvas>` once assets are non-null!
3. **Ghost T-Pose Black Outlines Over Skinned `.GLB` / `.VRM`:** Keep every `VRM` and `SkinnedMesh` on layer `NOINK` (`asset3d_core.ts` and `vrm_core.ts` do this automatically — never reset their layer back to `0`!).
4. **Fuzzy Glow Blobs Instead of Cel Sakuga VFX:** Always layer **`createToonVFXMat`** (quantized core -> mid -> outer -> ink rim), **`createSlashArcMesh`**, **`createBranchingBoltRig`**, **`three.quarks`** (`trail`/`mesh`/`stretched` + `star`/`toon` sprites), `HitStop`, `ImpactFrameCue`, and Kanada speed wedges — NEVER lazy blurry additive spheres!
5. **Never Reintroduce Removed 3D Humanoids or External Character Image Generators:** Never ask for `.vrm` rigs, Mixamo `.vrma` mocap, `rig3d_core.ts` 3D character sculpting, or AI-generated character sprites — always draw characters 100% in code via `voidmetric_rig_core.ts` (`CharacterSpec` + `VoidmetricStage`, locked to `references/artstyle_reference_master.jpg`) paired with original anime 3D worlds (`world_kit_core.ts`) and real 3D signature props!
6. **OOM Crash on CPU Cloud Sandboxes:** Always use `--gl=swangle --concurrency=1` and 300-frame chunks (`render-cloud`) if cloud-rendering.
7. **Floating or Behind-the-Hand VFX:** Call `root.updateMatrixWorld(true)` first, attach via `bone.localToWorld(...)` / `attachPropToBone`, and place VFX strictly on layer `NOINK`.
8. **9:16 Edge Clipping & NaN Bloom Blackout:** Always pass `check-framing`, visually inspect every tile of `EpisodeLookCheck3D`, clamp `Math.pow(Math.max(0, x), exp)`, and never put `dispose={null}` on `<primitive object={fx.ink} />`.
9. **Phantom Lip-Sync & Static Tripod Cameras:** Keep `talk = false` during off-screen narration, chain `2–4` custom `CamKey` moves per shot via `runCamKeys`, and pass `check-camera`.
10. **Inventing Unlisted Surprise Cast Mid-Video:** ALWAYS list EVERY named canon character in Stage 3's `On-Screen Named Cast Roster`, verify their canonical look in `LORE_FACT_SHEET.md`, and showcase ALL of them in Stage 4 `CastSheet3D`.
11. **Paper-White Pasted-On Characters, Weak `cInf: 2–3` DOF, or Out-Of-Focus Heroes:** Always sync all 5 `ANIME_LIGHT` uniforms (`uLightDir`, `uKeyColor`, `uAmbientTint`, `uRimTint`, `uRimBoost`) in `world.ts`, use `cInf: 10–15` on CU/MS/Inserts (`0` on wides), and pass `focusDist: focusOnPoint(camAt(id, f), heroPos)` whenever `cInf >= 8`!
12. **Floating Handheld Props, Inverted Weapons, Cloudy Domains, Unsculpted Cubes, or Skipping Self-Tests:** NEVER position held weapons, orbs, or relics at floating world coordinates in `cast.ts` — ALWAYS use pure `attachThroughGrip(hand, prop, { gripY, guardY, rot })` + per-shot `socket.rotation` verification and `attachToHand(hand, prop, ...)`; check `CastSheet3D` `f6`; keep `interiorAlpha`/`noiseOpacity` near zero in `createEnergyShellMesh` when characters act inside translucent barriers; sculpt actual multi-part 3D models for every named script noun (zero box stand-ins); stage `3+` distinct set zones / camera azimuths; and NEVER skip inspecting EVERY `EpisodeLookCheck3D` sample (`shot entries + mids + ends + all VISUAL_BEATS`) before shipping!
13. **Sluggish Pacing, Lazy-Susan Drift, or Stiff Paper-Doll Acting (Viral Motion Grammar):** NEVER sweep cameras sideways continuously across flat holds or use jarring `3–6f` unblurred camera snaps! Follow the measured viral motion grammar: use **`cut: true` hard cuts** for big reframes (aim for a crisp visual cut or framing change every ~1.5–2.2s), **symmetric `18–30f` `glide()`** transitions for continuous moves, **continuous `dollyPush(..., pushK(f, f0, 0.0022..0.0032, 0.0065, 24))` push-ins** on holds with punch-word surges, and **7-frame 15 Hz sign-alternating kicks** on impacts (keep `grainAmount: 0.0` so ink stays razor-sharp and encodes cleanly). Animate characters smoothly **on ones (30fps)** — ZERO choppy `2s` holds, ZERO floaty sine-wave idle jiggle, ZERO rigid mirror-symmetric paper-doll stances! Use **`lidAt()` 4-frame shaped blinks** (`half / shut / shut / half` every `0.5–2.3s`), **`strikeEnvelope(f, hitFrame, 4, 6)`** (`4f` wind-up → `6f` held coil → **`1-frame` snap strike** landing 0–2f before the word), real **3D locomotion** (`5%` body bob + `1°→7°` forward lean + `10f` stride on run), subtle acting **`headLoll()`**, and tight contact pool + directional sun-tail ground shadows!
