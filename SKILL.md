---
name: anime-whatif-3d-voidmetric
description: >-
  Zero-hardcoding pure-primitives production pipeline for ~60 s vertical 2K
  (local-2k via Voidmetric PC Render Studio) or 1080p (cloud-1080p fallback in
  Gemini Tasks) 30 fps 3D Anime/Manga "What If You Woke Up With [Character]'s
  Power?" shorts rendered in Three.js + Remotion. Zero hardcoded environments,
  camera angle presets, VFX classes, lighting dropdowns, prop builders, or
  music mood dropdowns — every world, shot, lighting, prop, and VFX is authored
  bespoke from pure low-level 3D primitives, while keeping optional reusable
  facial expressions and 26-bone humanoid character movements alongside custom
  posing. Enforces full-canon lore fact-checking, strict zero unreferenced
  named characters, locked Channel MC 3D rig, cel-shaded 3D anime rigs with
  .glb export, clean floating karaoke subtitles, anti-tripod camera
  verification, 9:16 frustum verification, PC `.zip` bundle export
  (`package-pc`), and full short_qa.py audits.
---

# Anime What-If 3D Short — Voidmetric `v6.5` Studio VRM, Texture Baker, Motion Forge & Commercial-Safe Local AI Audio Pipeline

## Overview

Produces viral **~60-second vertical 30 fps 3D Anime explainer Shorts** with **ZERO hardcoded presets** — every environment, texture, lighting mood, camera angle/path, character pose, prop, VFX shader, rigid-body destruction shatter, GPU particle burst, acoustic space, and physical/AI audio score is authored uniquely for the episode using pure low-level 3D & DSP primitives, backed by **Voidmetric PC Render Studio `v6.5`** (2K GPU Renderer + RTX AI 3D Asset Forge with Blender 4.5 UV Texture Baking + VRM Character Vault & Mixamo `.fbx`/`.bvh` -> `.vrma` Motion Studio + **Commercial-Safe Local RTX 4060 AI Audio Studio**).

**ONLY two channel-identity elements stay locked across episodes:**
1. **Recurring Channel MC 3D Rig** (`rig3d_mc.ts`)
2. **Clean Floating Karaoke Subtitle Renderer** (`Subtitles.tsx` — bundled OFL `Montserrat-Black.ttf`, crisp dark outline, karaoke highlight, NO black box, NO pop-up/bounce animation)

**Supported execution workflows:**
- **`gemini-to-pc` (PRIMARY — Build in Gemini Tasks / Codex, Render Native 2K on Local PC GPU):** Build Stages 1–6 in cloud (`cloud-1080p` profile: `EFFECT_MSAA = 2`, `--gl=swangle --concurrency=1` for fast Look-Check stills), package via `whatif_cli.py package-pc`, and drag-and-drop into **Voidmetric PC Render Studio** (`http://127.0.0.1:7860`) to render native **2K `1440×2560` @ `30 fps`** (`EFFECT_MSAA = 4`, `--gl=angle --concurrency=4`), mux `mix.wav`, render `EpisodeThumb`, and run `short_qa.py` locally.
- **`cloud-1080p` (Optional Cloud Self-Render Fallback):** Only if explicitly requested — uses `--gl=swangle --concurrency=1`, `EFFECT_MSAA = 2`, `/tmp/remotion-tmp`, and 300-frame resumable chunks (`whatif_cli.py render-cloud`).
- **`local-2k` (Direct Local GPU PC CLI):** Native `EpisodeShort2K` (`1440×2560`, `30 fps`), `--gl=angle --concurrency=4`, `EFFECT_MSAA = 4`, `F:/remotion-tmp`.

> [!IMPORTANT]
> **Zero-Hardcoding Pure-Primitives Architecture (`v6.0`):**
> This pack ships **NO** hardcoded rooms/environments, **NO** hardcoded camera angle presets, **NO** hardcoded VFX classes, **NO** hardcoded prop builders, **NO** closed lighting dropdowns, **NO** hardcoded reverb room dropdowns, and **NO** fixed music mood dropdowns. Every world, lighting mood, camera angle/path, prop, VFX, rigid-body shatter, acoustic space, and score is authored bespoke for the episode using pure primitives — while keeping **optional reusable facial expressions** (`rig3d_core.ts`, `vrm_core.ts`) and **optional reusable humanoid movements** (`anim3d_core.ts`, `.vrma` mocap clips) alongside custom posing (`createPose`):
> - **Painted Worlds & Ghibli/Shinkai Primitives (`env3d_core.ts`, `world_fx.ts`):** `hash01`, `makeEnvTex`, `cel`, `celTex`, `makePaintedMat` + **`createAnimeWaterMat`** (Voronoi cel water/caustics/foam), **`createWindGrassField`** (GPU-instanced wind-swept grass), **`createShinkaiCloudDeck`** (3-tone cumulus sky deck), **`createParametricTree`** (`@dgreenheck/ez-tree`), **`createMangaText3D`** & frame-0-safe **`createMangaTextPlane3D`** (`troika-three-text`), **`createAnimeMeshLine`** (`meshline`), plus `three-custom-shader-material`
> - **Lighting (`lights.ts`):** Open `makeLightPreset(customSpec)` + `Record<string, EpisodeLightPreset>`
> - **Camera Math (`cam3d_core.ts`):** `runCamKeys`, `glide`, `flowEase`, `pushK`, `dollyPush`, `zoomPush`, `rolledCam`, `applyImpactKicks15Hz`, `computeWhipVelUV`, `focusOnPoint`, `rackFocusPull`, `clampSafe916Dist`
> - **3D Anime Characters — Studio VRM 1.0/0.x Engine, Cel `.glb` Loader & Procedural Sculpting (`vrm_core.ts`, `asset3d.ts`, `rig3d_core.ts`):**
>   - **`v6.0` Studio VRM Character Engine (`vrm_core.ts`):** `loadVRMCharacter` & `loadVRMAnimation` (`@pixiv/three-vrm` + `@pixiv/three-vrm-animation`) with automatic `ANIME_LIGHT` MToon lighting sync (`syncLighting`), all 10 Voidmetric blendshape expressions + organic blinking + `talk = false` narrator safety (`setExpr`), live eye gaze (`setGaze` / `lookAtWorld`), right/left hand weapon sockets with finger-grip curl (`attachPropToHand`), real `.vrma` mocap playback (`playVrma`) + procedural acting (`applyProceduralActing`), and deterministic spring-bone stepping (`setFrame(f, fps)` across `--concurrency=4`)!
>   - **Universal Cel `.glb` Loader (`asset3d.ts`):** `loadAnimeGLB` / `loadMultiPartGLB` auto-converting rigid & skinned `.glb`s from `TripoSG`, `PartCrafter`, `UniRig`, or `Blender 4.5 LTS` into `ANIME_LIGHT`-synced cel-shaded meshes + smooth-normal ink outlines!
>   - **Procedural Anime Sculpting (`rig3d_core.ts`):** `makeAnimeMat` (2D SDF Face Shadow Threshold Map when `isFace: true` + Kajiya-Kay "Angel Ring" hair sheen when `isHair: true`), `addPart`, `loftRings`, `sculptCurveTube`, `sculptLimbGeo`, `buildHand3D`, `buildAnimeHead3D`, `createAnimeFaceController`
> - **Custom Pose Math, Closed-Form Two-Bone IK, Deterministic Spring-Bones & Optional 18 Movements (`anim3d_core.ts`, `props3d_core.ts`):** `createPose`, `applyPoseSnapshot`, `blendPoseSnapshots`, **`applyTwoBoneIK` / `applyFootLockIK` / `applyHandReachIK`** (zero foot-sliding!), **`bakeSpringChain`** (deterministic pre-baked hair/cape/coat physics with body colliders!), `applySecondarySway` + optional reusable clips (`evaluateAnimeMotion`, `applyAnimeMotion`, `blendAnimeMotions`) + `attachToHand`, `attachThroughGrip`
> - **3D Destruction, Rapier3D Rigid-Body Physics, Deterministic Quarks GPU Particles & Studio Sakuga Cel VFX (`destruct3d.ts`, `particles3d.ts`, `vfx3d.ts`, `sakuga_fx.tsx`):** **`createVoronoiFracture`** & **`createPlaneSlice`** (`@dgreenheck/three-pinata`), **`bakeRapierDestruction`** (bit-deterministic `@dimforge/rapier3d-compat` Rust/WASM rigid-body rubble!), **`runMeshCSG`** (`three-bvh-csg`), **`createDeterministicQuarksRig`** (Mulberry32-seeded `three.quarks` `billboard` / `stretched` / **`trail`** / **`mesh`** / `horizontal` + **`spriteStyle: "star" | "toon"`** ink-rimmed cel puffs & 4-point star sparkles, `turbulence`, `orbitSpeed`), **hard-edged quantized cel VFX shaders (`createToonVFXMat`)**, **Blender 4.5 Geometry Nodes / EEVEE Next sprite-sheet flipbook player (`createFlipbookVFX` + `voidmetric-ai-lab/blender_vfx_forge.py`)**, **swept 3D crescent slash arcs (`createSlashArcMesh`)**, **deterministic 3D branching lightning/reality-crack bolts (`createBranchingBoltRig`)**, `createCustomVFXMat`, `createLimbSmearRibbon`, `createAfterImageMat`, Kanada clumped radial wedges (`SpeedlineCue`), and angular `KiteBoltCue` + flying shards — **prefer sharp cel/ink VFX over fuzzy additive glows!**
> - **35mm Optical Finishing, Chromatic AO & Painterly Pass (`templates/engine/`):** Optional **`createChromaticAO`** (`n8ao` CC0 chromatic plum/indigo crevice AO via `USE_CHROMAO`), `InkPass`, 2-pass `LensBlur`, 6-level HDR `BloomEffect`, 16-tap `WhipBlur`, `ToneMappingEffect(NEUTRAL)`, `GradeEffect`, optional **`KuwaharaEffect`** (`KUWAHARA` anisotropic brushstroke pass), **`FilmOpticsEffect`** (3-scale warm 35mm halation, radial corner CA, C1 `tanh` highlight shoulder, ragged `SHOCKWAVES` refraction rings, luminance-enveloped film grain)
> - **Zero-Dependency Node.js Physical Audio Studio + `stable-ts` Forced Alignment (`templates/audio/*.mjs` + `align-voice --script-text` + `extract-events`):** 24 physical SFX primitives, Karplus-Strong/Helmholtz/modal physical scoring, `createSpaceIR` parametric room convolution, `1.9–3.0 kHz` voice-presence carving, Bark stand-out lift, pre-impact silence dips, `-14.5 LUFS / -1.1 dBTP` mastering, and `stable-ts` forced alignment against `SCRIPT.md`
> - **Local RTX GPU Asset Forge, UV Texture Baker & Mixamo Motion Studio (`forge-asset --bake-texture`, `convert-motion`, Voidmetric PC Render Studio `v6.5`):** Forge anime-textured 3D `.glb` props/characters (`TripoSG` / `PartCrafter` + automatic **Blender 4.5 LTS `1024px` Reference-Image UV Texture Baking**), auto-rig with `UniRig + Blender 4.5`, manage your **VRoid Studio `.vrm` Character Vault** (including locked `channel_mc.vrm`), convert **Mixamo `.fbx` / `.bvh` -> universal `.vrma`**, preview live offline with expressions & spring physics, and inject into any episode's `public/assets/` in 1 click!
> - **100% Commercial-Safe Local RTX 4060 AI Audio Studio (`forge-audio`, Voidmetric PC Render Studio `v6.5` Tab 4):** Generate studio narrator voiceovers (**`Kokoro-82M`**, Apache 2.0), 5-second zero-shot cloned voices (**`F5-TTS v1`**, MIT), 48 kHz bespoke sound effects (**`MOSS-SoundEffect-v2.0`**, Apache 2.0, stage-offloaded for 8 GB VRAM), and 48 kHz stereo anime soundtracks (**`ACE-Step 1.5 Turbo`**, MIT, CPU-offloaded for 8 GB VRAM) — all exported as 48 kHz 24-bit WAV with 1-click episode injection (`voice.wav` + `stable-ts` `words.json` alignment, `music.wav`, `sfx/*.wav`) and automatic `audio_studio.mjs` `-14.5 LUFS` mastering!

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

---

## Utility Scripts (`scripts/whatif_cli.py`)

All subcommands write structured JSON to `--output` and exit `1` on errors:

1. **`init-episode`** — Scaffolds an immediately compilable (`tsc --noEmit` = 0 errors, `check-camera` = `PASS`) zero-hardcoding episode workspace with all pure engine primitives, `filmoptics.ts`, locked `rig3d_mc.ts`, `Subtitles.tsx`, `CastSheet3D.tsx`, `LookCheck3D.tsx`, `EpisodeShort.tsx`, the zero-dependency Node.js Physical Audio Studio (`audio_studio.mjs`, `dsp_core.mjs`, `phys_sfx.mjs`, `phys_inst.mjs`, plus `mix_episode.py`), and doc templates.
2. **`align-voice`** — Converts uploaded voiceover (`.mp3`/`.wav`/`.m4a`) cleanly to 48 kHz 24-bit stereo `voice.wav` and extracts exact Whisper word-level timestamps (`words.json`).
3. **`check-framing`** — Mathematically checks every shot camera against exact 9:16 vertical frustum bounds (`halfWidth = D * tan(fov/2) * 0.5625`). Supports `"shot_type": "full_body" | "medium" | "closeup" | "insert"` (`allow_bottom_crop`).
4. **`check-camera`** — **Anti-Tripod Cinema Camera Gate** (`--story-ts` pre-render OR `--video` post-render). Enforces dynamic pacing (`median >= 0.85 px/f`, target `1.5–3.6 px/f`; `hold_pct <= 45%`; `bursts_per_10s >= 2.5`, target `4.5–7.6`) and flags any shot `>= 2.5 s` parked on a static tripod.
5. **`extract-events`** — Auto-extracts picture-locked `AUDIO_EVENTS`, `SHOCKWAVES`, and `IMPACT_FRAMES` directly from `story.ts` into `projects/<slug>/audio/events.json` so physical SFX and pre-impact silence dips lock cleanly to exact 30 fps animation frames with zero manual drift.
6. **`sync-subtitles`** & **`export-srt`** — Converts `words.json` into steady 1–3 word karaoke `subtitles_data.ts` & `.srt` with automatic orphan-word avoidance.
7. **`check-beats`** — Verifies visual impact cues land `0–4 frames` before their spoken punch word.
8. **`package-pc`** — Pure-Python `.zip` packager bundling `workspace-remotion` (including `mix.wav`, `shots.json`, `short_qa.py`, excluding `node_modules/` and caches) for **Voidmetric PC Render Studio**.
9. **`render-cloud`** — OOM-proof resumable 300-frame chunked 1080p CPU renderer (`--gl swangle --concurrency 1`) + lossless FFmpeg concat & audio mux.
10. **`qa-audit`** — Runs `scripts/short_qa.py` enforcing resolution/fps, `-16.5..-13.0 LUFS`, `0` black/frozen frames, `<= 5%` held frames.
11. **`forge-asset`** — Local RTX GPU Asset Forge bridge (`--mode triposg|partcrafter|unirig|full-rig --input <img_or_mesh> --out-glb <dest.glb> --bake-texture --optimize`) invoking local `TripoSG`, `PartCrafter`, **Blender 4.5 LTS Reference-Image UV Texture Baker**, `UniRig`, `Blender 4.5` Auto-Skin, and `gltf-transform`.
12. **`convert-motion`** — Local Mixamo `.fbx` / `.bvh` -> official VRM 1.0 `.vrma` motion converter (`--input clip.fbx --out-vrma clip.vrma --fps 30`) via headless Blender 4.5 LTS so any mocap clip retargets cleanly onto any `.vrm` anime character.
13. **`forge-audio`** — Commercial-safe local RTX 4060 AI Audio Studio bridge (`--engine kokoro|f5tts|moss-sfx|acestep --out-wav <dest.wav>`) generating 48 kHz 24-bit studio narrator voiceovers (`Kokoro-82M`), 5s cloned voices (`F5-TTS`), 48 kHz AI SFX (`MOSS-SoundEffect-v2.0`), and 48 kHz stereo BGM (`ACE-Step 1.5 Turbo`).
14. **`.glb` Rig Exporter:** `node scripts/export_rigs_glb.mjs --remotion-root ./workspace-remotion --slug <slug> --rigs mc:rig3d_mc.ts:buildMCRig3D:idle_casual,guest:rig3d_guest.ts:buildGuestRig3D:idle`

---

## Execution Modes

Every run operates in one of **3 modes** (default: `MODE: INTERACTIVE`):

| Mode | Human Pauses | Autonomous Self-Critique | Best For |
|---|---|---|---|
| **`MODE: INTERACTIVE`** *(default)* | **2 Gates:** pauses at **Stage 3** (Lore/Script/Cast Roster approval) AND **Stage 4** (3D Character approval) | Standard pre-gate inspection | Hands-on approval at script & character stages |
| **`MODE: OVERNIGHT_AUTOPILOT`** *(Sleep Mode)* | **0 pauses** if voiceover + refs are uploaded upfront *(or **1 pause** after Stage 3 ONLY to collect voiceover + refs for all listed named characters, then **0 pauses** Stages 4 → 7!)* | **STRICT Autonomous Gate Loops:** up to 2 visual self-critique + auto-fix passes on Stage 4 `CastSheet3D` (`f0..f5`) AND Stage 6 `LookCheck3D` (16 tiles) before zipping | Overnight hands-off runs — wake up to the finished PC `.zip` |
| **`MODE: FAST_REDO`** | **0 pauses** (reuses existing voiceover, script, and/or approved rigs) | **STRICT Autonomous Stage 6 Look-Check Loop** before zipping | Re-directing an existing episode nonstop into a fresh PC `.zip` |

> [!IMPORTANT]
> `MODE: OVERNIGHT_AUTOPILOT` and `MODE: FAST_REDO` NEVER skip visual verification — they save `preview_cast_sheet.jpg` + `preview_lookcheck_sheet.jpg` alongside `episode_<slug>_pc_bundle.zip`.

---

## Workflow (7 Mandatory Stages & Mode-Aware Gates — Voidmetric `v6.5`)

### Stage 1 — Topic Intake, Mode, Tone Alignment & `v6.5` 3D/Audio Asset Request
1. Confirm active mode (`INTERACTIVE`, `OVERNIGHT_AUTOPILOT`, or `FAST_REDO`).
2. Run `whatif_cli.py init-episode` (`--profile cloud-1080p --bootstrap-remotion` in cloud / Codex; `--profile local-2k` on local GPU PC).
3. **Strict Visual-Tone Integrity (Match the Source Anime's Reality!):** Record the source anime's exact visual reality in `LORE_FACT_SHEET.md` & `PLAN.md`. **NEVER** add fantasy magic halos, glowing energy auras, levitation, or sci-fi beams to grounded/non-supernatural anime (like *Dr. STONE*, *Death Note*, *Vinland Saga*, *Blue Lock*, *Haikyu!!*) — tell grounded stories through bespoke physical environments, realistic props, expressive character acting, and physical micro-FX (steam, chalk dust, rain, sparks) only when physically earned!
4. **3D Character Asset Priority Order (`v6.5` — Hunyuan 3D V3.6 `.glb` & `.vrm` First!):**
   - **Priority 1 — User-Uploaded `.glb` / `.vrm` Models (ALWAYS PREFERRED!):** If the user uploads **Hunyuan 3D V3.6 `.glb`** models (Multi-View `50k` or `Low-Mode`, `2K/4K PNG`, `Delighting ON`), downloaded **`.glb` / `.vrm`** rigs (Sketchfab / VRoid Hub / Booth / Blender), or **`.vrma`** motion clips, immediately copy them into `workspace-remotion/public/assets/` and **ALWAYS use those real models** via `loadAnimeGLB` (`asset3d_core.ts`) or `loadVRMCharacter` (`vrm_core.ts`) — **NEVER ignore or replace an uploaded `.glb`/`.vrm` with a procedural doll!**
   - **Priority 2 — Request Missing `.glb` / `.vrm` at Stage 1/3:** If the user hasn't uploaded the title character's `.glb`/`.vrm` yet, give them the exact **Hunyuan 3D V3.6 Multi-View Settings** (`3d.hunyuan.tencent.com` → `Model: 3D生成-V3.6`, `Mode: 图生低模 (Low-Mode)` or `高模生成` at **`50k`** [NEVER `2M`!], `Multi-View: ONLY Front (top-center) + Left-Side (middle-left) + Back (bottom-center)` — leave the 2 top 3/4 corners & right-side blank!, `Texture: ON`, `2K/4K`, `Delighting 去光处理: ON`, `Format: PNG`, `Seamless: OFF`, export **`.glb`**) or let them upload a downloaded `.vrm`/`.glb`.
   - **Priority 3 — Procedural `rig3d_core.ts` Fallback:** ONLY sculpt procedural `buildAnimeHead3D` rigs when the user provides 2D references WITHOUT a `.glb`/`.vrm` (and use `rig3d_mc.ts` for the locked Channel MC if no `channel_mc.vrm` is supplied).
5. **Audio Asset Request (`v6.5` Local AI Audio Studio + Physical DSP):**
   - Ask for (unless already uploaded upfront):
     - **Voiceover** (~52–62 s `.wav`/`.mp3`, target 150–175 words — user-recorded OR generated locally in **Voidmetric Studio `v6.5` Tab 4** via **`Kokoro-82M`** / **`F5-TTS v1`**).
     - Optional custom **48 kHz AI SFX** (`MOSS-SoundEffect-v2.0`) and **48 kHz Stereo Instrumental BGM** (`ACE-Step 1.5 Turbo`), which blend seamlessly with `audio_studio.mjs`.
   - Always give the user **5 custom `MOSS-SoundEffect-v2.0` SFX prompts** AND **1 custom `ACE-Step 1.5 Turbo` instrumental soundtrack prompt** tailored strictly to this episode's world and story beats.

### Stage 2 — Mandatory Full-Canon Lore & Power Fact-Checker Gate
> [!CAUTION]
> **NEVER restrict fact-checking to anime-only, and NEVER guess canon rules.**

1. **Official Canon Authority Hierarchy:**
   - **Tier 1 (Primary Canon):** Original source material (**Manga, Manhwa, Light Novels / Web Novels**), **Official Databooks / Fanbooks**, and **Author Q&As / Interviews**.
   - **Tier 2 (Canon Adaptation):** Canon Anime & Canon Movies (document both continuities whenever Manga and Anime diverge).
   - **Tier 3 (STRICTLY EXCLUDE unless requested):** Non-canon filler arcs, non-canon movies/OVAs, uncited fan wiki claims, and powerscaling myths.
2. Use live web search to verify every mechanic, cost, limitation, and feat, and fill `projects/<slug>/LORE_FACT_SHEET.md` (with chapter/databook/episode citations, unadapted manga/novel spoilers flagged, and What-If real-world extrapolations labeled separately from canon).

### Stage 3 — ~60s Viral Script, Retention Hook, Adversarial Lore Audit & Named-Cast Asset Lock (**GATE 1**)
1. Draft `projects/<slug>/SCRIPT.md` (**150–175 words**, **`52–62 s` target — NEVER exceed `65 s`!**). Design a fresh, natural viral beat arc tailored to the specific power and twist — avoid robotic gimmicks like forced standalone `"Wrong."` drops.
2. **First-3-Seconds Retention Hook Check (`f0–f90`):** Confirm that within the first `2.8 s`, the viewer immediately sees **2+ kinetic visual beats** (never a static medium standing shot or slow fade-in!) using physical macro detail, shallow-DOF rack focus, or immediate physical consequence matched to the anime's genre.
3. **Adversarial Lore Audit & Mandatory `On-Screen Named Cast Roster` Asset Gate (ZERO Unreferenced Named Characters!):**
   - Independently try to **disprove every factual claim** in `SCRIPT.md` against `LORE_FACT_SHEET.md` and official canon. Record `PASS` sign-off.
   - Fill out **`## On-Screen Named Cast Roster & 3D Model Sources`** in `SCRIPT.md` listing **EVERY** named canon anime/manga character appearing on screen and their exact 3D source (`Hunyuan 3D V3.6 .glb` | `Downloaded .vrm/.glb` | `Locked Channel MC` | `Procedural rig3d_core.ts`):
     - **If ANY extra named canon character appears beyond the title character**, you **MUST explicitly ask the user for a `.glb`/`.vrm` or reference images for EVERY SINGLE ONE of them at Stage 3 BEFORE Stage 4** (or let them depict those beats via props, cutaways, POV, silhouettes, or the title character alone).
     - **If the user ONLY supplied a `.glb`/`.vrm`/refs for the title character** (including in `MODE: OVERNIGHT_AUTOPILOT`!), **STRICTLY DO NOT invent or sculpt extra named canon anime characters from memory!**
4. **Stage 3 Mode Gate:**
   - **`MODE: INTERACTIVE`:** Present `LORE_FACT_SHEET.md`, flagged spoilers, `SCRIPT.md` (with `On-Screen Named Cast Roster`, 5 `MOSS-SFX` prompts, 1 `ACE-Step 1.5` instrumental BGM prompt, and Hunyuan 3D V3.6 settings if `.glb` is pending). **STOP and wait for approval + voiceover + `.glb`/`.vrm`/refs.**
   - **`MODE: OVERNIGHT_AUTOPILOT`:** If voiceover or character `.glb`/`.vrm`/refs are not yet uploaded, pause **ONCE** to collect them, then run **Stages 4 → 7 nonstop with ZERO further pauses**. If already uploaded upfront, lock the visible named cast strictly to uploaded assets and proceed nonstop through Stages 4 → 7.

### Stage 4 — 3D Cast & Imported `.GLB` / `.VRM` Showcase (**HARD STOP IN `INTERACTIVE` | AUTONOMOUS SELF-CRITIQUE IN `OVERNIGHT_AUTOPILOT`**)
> [!CAUTION]
> - **`MODE: INTERACTIVE`:** **HARD STOP BEFORE VIDEO CREATION** — Load/build all named characters, render turnaround + **head/face close-up** + cast lineup plates (`f0..f5`) via `CastSheet3D`, and get explicit user approval before Stage 5–7.
> - **`MODE: OVERNIGHT_AUTOPILOT`:** Execute a **strict autonomous visual self-critique loop (up to 2 fix iterations)** inspecting EVERY rendered `CastSheet3D` plate (including zoomed face close-up, grounding at `y = 0`, upright facing, cel shading, and height match vs `1.72 m` Channel MC), save `projects/<slug>/out/preview_cast_sheet.jpg`, and proceed straight to Stage 5.

1. **Channel MC:** Use `channel_mc.vrm` if supplied in `public/assets/`, otherwise reuse `rig3d_mc.ts` untouched.
2. **Loading Uploaded `.GLB` Models (Hunyuan 3D V3.6 / Downloaded Rigs — `asset3d_core.ts`):**
   - Copy every user-supplied `.glb` into `workspace-remotion/public/assets/<name>.glb`.
   - Load via `loadAnimeGLB(staticFile("assets/<name>.glb"), { targetHeight: 1.72, outlineWidth: 0.0045 })` — automatically converts Hunyuan's delighted PNG textures into `ANIME_LIGHT`-synced 3-band cel shading + smooth outlines, normalizes scale to meters, grounds feet cleanly at `y = 0`, and places `SkinnedMesh` rigs on layer `NOINK` so `InkPass` never draws ghost T-pose outlines!
   - Inspect orientation on `CastSheet3D`: if a downloaded `.glb` faces `-Z` or `±X`, rotate `asset.root.rotation.y` cleanly so front faces `+Z` toward the camera.
   - Verify **zero blank Frame 0**: ALWAYS preload all async `.glb`/`.vrm`/`.vrma` assets with `delayRender()` in the **outer React component BEFORE mounting `<ThreeCanvas>`**!
3. **Loading Uploaded `.VRM` + `.VRMA` Models (`vrm_core.ts`):**
   - Load via `loadVRMCharacter(staticFile("assets/<name>.vrm"), { targetHeight: 1.72 })` + `loadVRMAnimation(staticFile("assets/<clip>.vrma"))`. Call `vrm.syncLighting()`, `vrm.setExpr(expr, t)` (ALWAYS keep `talk = false` during off-screen narration!), and deterministic `vrm.setFrame(f, 30)`.
4. **Procedural Fallback (`rig3d_core.ts` — ONLY when no `.glb`/`.vrm` was supplied for a character):**
   - **NEVER** sculpt humanoid anime heads from plain spheres or circular rings — always use `buildAnimeHead3D({ archetype })` + `createAnimeFaceController()` + `makeAnimeMat({ isFace: true })` (sharp V-chin, upswept 3/4 jawline, real 3D nose & ears, 10 expressions, blinking, live `setGaze`, `talk = false` during narration, `sculptCurveTube` hair, `buildHand3D` 5-finger hands). Export `.glb` via `scripts/export_rigs_glb.mjs`.

### Stage 5 — Audio Mastering (`v6.5` Local AI Audio + Physical DSP) & Exact `stable-ts` Subtitle Sync
1. Keep the user's voiceover (`Kokoro-82M`, `F5-TTS v1`, or user recording) **100% untouched** — run `whatif_cli.py align-voice --script-text projects/<slug>/SCRIPT.md --engine auto` (`stable-ts` exact forced alignment against `SCRIPT.md` so anime names like Senku, Beerus, Kyoka Suigetsu, or Mahoraga NEVER misspell or drift!) to create 48 kHz 24-bit `voice.wav` + `words.json`.
2. Run `whatif_cli.py sync-subtitles --max-words 3` (orphan-free 1–3 word steady karaoke `subtitles_data.ts`) + `export-srt`.
3. Once `story.ts` timing is finalized (or updated in Stage 6), run `whatif_cli.py extract-events --story-ts src/videos/<slug>/story.ts --remotion-root ./workspace-remotion --output projects/<slug>/audio/events.json` so picture-locked `AUDIO_EVENTS`, `SHOCKWAVES`, and `IMPACT_FRAMES` snap cleanly to exact 30 fps frames!
4. Configure `projects/<slug>/audio/audio_cues.json` using user-provided / Tab 4 **`ACE-Step 1.5 Turbo` `music.wav`** + **`MOSS-SoundEffect-v2.0` `sfx_files`** (and/or bespoke Node.js physical synthesis via `phys_inst.mjs` & `phys_sfx.mjs` with parametric room IR `default_space`), then run `node projects/<slug>/audio/audio_studio.mjs` (or `python3 mix_episode.py`) to master `mix.wav` (`-14.5 LUFS`, true peak `<= -1.1 dBTP`) with automatic `1.9–3.0 kHz` voice-presence carving, Bark-band SFX stand-out lift, and pre-impact silence dips!

### Stage 6 — 100% Bespoke Painted 3D Worlds, Custom Lighting, Custom Camera Directing, `.GLB`/`.VRM` Acting & Zero-Clipping Look-Check Gate
1. **MANDATORY Frame-0 Async Preload Pattern (NEVER Render a Blank Frame 0!):**
   Whenever an episode uses `loadAnimeGLB`, `loadMultiPartGLB`, `loadVRMCharacter`, `loadVRMAnimation`, or `bakeRapierDestruction`, ALWAYS await ALL promises inside the **outer Remotion React component** using `delayRender()` / `continueRender()` and **only mount `<ThreeCanvas>` once `assets !== null`**:
   ```tsx
   const [handle] = useState(() => delayRender("load-voidmetric-v65-assets"));
   const [assets, setAssets] = useState<LoadedAssets | null>(null);
   useEffect(() => {
     let alive = true;
     Promise.all([
       loadAnimeGLB(staticFile("assets/hero.glb"), { targetHeight: 1.72 }),
       // loadVRMCharacter(...), bakeRapierDestruction(...)
     ]).then(([hero]) => {
       if (!alive) return;
       setAssets({ hero });
       continueRender(handle);
     }).catch((e) => cancelRender(e));
     return () => { alive = false; };
   }, [handle]);
   if (!assets) return null;
   return <ThreeCanvas ...><Scene assets={assets} /></ThreeCanvas>;
   ```
2. **100% Bespoke Painted 3D Worlds & Props (`env3d_core.ts`, `world_fx.ts`, `props3d_core.ts`):**
   - Author **every spatial location & hero prop uniquely for this episode** using `makePaintedMat` / `makeEnvTex` / `celTex` / `hash01` (plus `createAnimeWaterMat`, `createWindGrassField`, `createShinkaiCloudDeck`, `createParametricTree`, `createMangaTextPlane3D`) and socket held props via `attachToHand` / `attachPropToHand` / `attachPropToBone`.
   - **Painted Texture Craft (`mromidev` `textures.md` Principles):** Every major floor, wall, road, ground, or facade MUST carry a deterministic painted `CanvasTexture` (`hash01()`, NEVER `Math.random()` and NEVER flat untextured Play-Doh boxes!), bright sunlit albedos, **colored darks** (`L* >= 18`), thin warm-tinted seams (`~0.4×` albedo), 3-tone cumulus clouds, and wet-night reflections where appropriate.
3. **Bespoke 3-Act Custom Lighting & Full Character-to-World Integration (`lights.ts`, `world.ts`):**
   - Define custom episode lighting moods in `lights.ts` via `makeLightPreset({ ... })` shifting color temperature across acts!
   - Keep sunlit shadows bright & colorful (`shade/lit ≈ 0.46–0.52`), compress vivid sky gradient stops into `0°–26°` elevation, drive `sunDisc`, AND always sync ALL 5 `ANIME_LIGHT` uniforms (`uLightDir`, `uKeyColor`, `uAmbientTint`, `uRimTint`, `uRimBoost`) so `.glb`, `.vrm`, and procedural characters live INSIDE every lighting mood! Keep **`FilmOpticsEffect`** enabled at the end of `EffectComposer`.
4. **100% Custom Multi-Keyframe Camera Directing, Cinema DOF & Pacing (`cam3d_core.ts`, `WhipBlur`, `sakuga_fx.tsx`):**
   - **Custom Angles Every Shot — ZERO Static Tripods:** Chain `2–4` custom `CamKey` keyframes per 3–6 s shot via `runCamKeys(CAMS[id], f)` (targeting `4.5–7.5` moves per 10 s, median `1.5–3.6 px/f`). Use `dollyPush`/`zoomPush` + `pushK`, symmetric `glide` (`18–36 f`), `cut: true` on large reframes, `8–13 f` whips (16-tap `WhipBlur`), `±4°–8°` `rolledCam`, `applyImpactKicks15Hz`, and **`6–8 f` `XFADE`** crossfades on major act/location jumps!
   - **True Cinema DOF + `focusOnPoint` + Foreground Parallax:** Use `cInf: 0` on wides and rich bokeh **`cInf: 10–15`** on close-ups/mediums/inserts (NEVER weak `cInf: 2–3`!), locking sharp focus with **`focusDist: focusOnPoint(camAt(id, f), heroPos)`** whenever `cInf >= 8`!
   - **Genre-Matched Sakuga Punctuation:** On supernatural/action/thriller shorts, place `2–4` crisp `2–3 f` `IMPACT_FRAMES` / `HIT_STOPS` / `SPEEDLINES` / `KITE_BOLTS` / `SHOCKWAVES` rings (`0–2 f` before the punch word), `createLimbSmearRibbon`, `bakeRapierDestruction` rubble, and `createDeterministicQuarksRig` GPU sparks!
5. **Character Acting Across All 3 Rig Tiers (`.GLB`, `.VRM`, & Procedural `rig3d_core.ts`):**
   - **Hunyuan 3D / Downloaded `.GLB` (`asset3d_core.ts`):**
     - If rigged with embedded animations: drive deterministically via `asset.setFrame(f, 30)`.
     - If rigged without embedded clips: pose arms/head/spine cleanly per shot via `asset.poseBone("RightArm", rx, ry, rz)` / `asset.bones` and socket props via `asset.attachPropToBone("RightHand", prop)`.
     - If static unrigged `.glb`: keep alive on camera via `asset.applySubtleIdle(f, 30)` + expressive staging, turnaways, prop reveals, foreground parallax, and kinetic camera directing (`runCamKeys`)!
   - **VRM Characters (`vrm_core.ts`):** Drive via `playVrma` / `applyProceduralActing`, `setExpr(expr, t)` (`talk = false`!), `setGaze`/`lookAtWorld`, `attachPropToHand`, and `setFrame(f, 30)`.
   - **Procedural Rigs (`rig3d_core.ts` + `anim3d_core.ts`):** Custom 26-bone poses (`createPose`), `applyTwoBoneIK`/`applyFootLockIK`, `bakeSpringChain`, or optional 18 reusable motions (`applyAnimeMotion` / `blendAnimeMotions`), keeping `talk = false` during off-screen narration.
   - Always call `root.updateMatrixWorld(true)` BEFORE bone-locking VFX or smear ribbons via `bone.localToWorld(...)` on layer `NOINK`.
6. **Mandatory Automated Gates + 16-Tile Visual Look-Check:**
   - Pass ALL 4 checks BEFORE packaging: `npx tsc --noEmit` (`0` errors), `whatif_cli.py check-framing` (`PASS`), `whatif_cli.py check-camera --story-ts` (`PASS`), and `whatif_cli.py check-beats` (`PASS`).
   - Render all 16 frames of `EpisodeLookCheck3D` (`540×960`), tile into `preview_lookcheck_sheet.jpg`, and **visually inspect EVERY tile** — fix any blank frame-0, flipped/floating `.glb`, ghost T-pose outline, clipped limb, out-of-focus hero, untextured surface, or off-model detail!

### Stage 7 — Package `.zip` for Voidmetric PC Render Studio `v6.5` (Primary) & Final Delivery
1. **DEFAULT CLOUD / CODEX DELIVERY (Codex / Gemini Tasks → Voidmetric PC Render Studio `v6.5` — Native 2K GPU):**
   - Confirm `workspace-remotion/public/assets/` contains all used `.glb`/`.vrm`/`.vrma` files, `projects/<slug>/out/shots.json` exists, and mastered `projects/<slug>/audio/mix.wav` (`-14.5 LUFS`) exists.
   - Package cleanly via:
     ```bash
     python3 scripts/whatif_cli.py package-pc \
       --remotion-root ./workspace-remotion \
       --slug <slug> \
       --out-zip ./episode_<slug>_pc_bundle.zip \
       --output /tmp/pkg_pc.json
     ```
   - Verify `/tmp/pkg_pc.json` shows `contains_mastered_mix_wav: true`, `contains_shots_json: true`, and lists every `.glb`/`.vrm`/`.vrma` inside `bundled_3d_assets`!
   - Deliver `./episode_<slug>_pc_bundle.zip` + `preview_cast_sheet.jpg` + `preview_lookcheck_sheet.jpg` + concise QA summary for 1-click drag-and-drop native **2K (`1440×2560`, 30 fps, `EFFECT_MSAA=4`, `--gl=angle`)** rendering in **Voidmetric PC Render Studio `v6.5`** (`http://127.0.0.1:7860`).
2. **Optional Cloud Self-Render Fallback:** Only if user explicitly requests cloud MP4 render — run `whatif_cli.py render-cloud` (`300`-frame chunks, `--gl swangle --concurrency 1`) + `qa-audit --profile cloud-1080p`.
3. **Direct Local GPU PC CLI (`local-2k`):** `REMOTION_TMP=F:/remotion-tmp`, render `EpisodeShort2K` (`--crf=16 --gl=angle --concurrency=4`), mux AAC 256k, clean temp caches, run `qa-audit --profile local-2k`.

---

## Remote PC Bridge (`VOIDMETRIC_PC_URL` + `VOIDMETRIC_PC_TOKEN`) — Offload Heavy Work to the User's RTX 4060

**Step 0 of every run:** check whether the user's prompt (or env) contains `VOIDMETRIC_PC_URL` and `VOIDMETRIC_PC_TOKEN`. If both exist, run:

```bash
python3 scripts/remote_pc_bridge.py ping
```

- **Ping OK** -> use the remote RTX 4060 for the heavy steps below. **Never print or commit the token.**
- **Ping fails / variables absent** -> fall back to the normal `gemini-to-pc` flow (build in cloud, give the user the `package-pc` `.zip` to render locally). Say so plainly; never fake a remote result.

| Heavy step | Remote command (stdlib-only client) |
|---|---|
| List user's local `.zip` / `.glb` / `.vrm` | `python3 scripts/remote_pc_bridge.py pull-list [--query <name>]` |
| Pull a local `.zip` / `.glb` / `.vrm` from user's PC | `python3 scripts/remote_pc_bridge.py pull --path "<PC path>" --out <local_file>` (or `--name <file>`) |
| Narration (`Kokoro-82M` / `F5-TTS`) | `python3 scripts/remote_pc_bridge.py audio --engine kokoro --voice am_michael --text "<script>" --out projects/<slug>/voice/voice.wav` |
| AI SFX (`MOSS-SoundEffect-v2.0`) | `python3 scripts/remote_pc_bridge.py audio --engine moss-sfx --prompt "<bespoke sfx>" --duration 3.5 --out projects/<slug>/audio/sfx/<name>.wav` |
| BGM (`ACE-Step 1.5 Turbo`) | `python3 scripts/remote_pc_bridge.py audio --engine acestep --prompt "<bespoke score>" --duration 62 --out projects/<slug>/audio/music.wav` |
| Native 2K 30 fps render + QA | `python3 scripts/remote_pc_bridge.py render --zip <bundle>.zip --out-dir projects/<slug>/out` |

Rules: run `align-voice` (stable-ts) locally on the downloaded `voice.wav` as usual; one GPU job at a time (the PC returns HTTP 409 when busy — wait and retry); desktop GUI routes are blocked over the tunnel by design. The user starts the bridge with `Start_Remote_Bridge_ngrok.bat` on their PC (Cloudflare quick tunnels are blocked for Google-Agent with HTTP 403; ngrok is verified working) and keeps that window open. A 403 `Your request was blocked` means the tunnel provider blocked the agent, not the PC: tell the user and fall back to the local `package-pc` flow.
## Locked Technical & Channel Contracts

| Contract | Locked Rule |
|---|---|
| **Zero Hardcoding** | Every set, texture, lighting mood, camera angle/path, character pose, prop, VFX shader, and score is authored bespoke per episode from pure primitives |
| **3D Cast Priority (`v6.5`)** | Uploaded **Hunyuan 3D V3.6 `.glb` (`50k`/`Low-Mode`, Delighting ON, PNG 2K/4K)** & downloaded **`.vrm`/`.glb`** ALWAYS take priority over procedural dolls (`public/assets/` + `loadAnimeGLB` / `loadVRMCharacter`) |
| **Frame-0 Async Preload** | ALWAYS await `loadAnimeGLB`, `loadVRMCharacter`, `loadVRMAnimation`, and `bakeRapierDestruction` with `delayRender()` in the outer React component BEFORE mounting `<ThreeCanvas>` |
| **Skinned `NOINK` Rule** | All `VRM` and `SkinnedMesh` `.glb` meshes MUST stay on layer `NOINK` so `InkPass` never draws ghost T-pose outlines |
| **Channel MC Rig** | `channel_mc.vrm` (when supplied in `public/assets/`) or locked `templates/rigs3d/rig3d_mc.ts` |
| **Subtitles** | `Subtitles.tsx`: `66px` baseline (`height / 1920` scaled), bundled `Montserrat-Black.ttf`, crisp dark outline + karaoke highlight, **NO black box**, **NO bounce** |
| **9:16 Safe Frustum** | `halfWidth = D * tan(fov/2) * 0.5625`; `0` clipped heads/limbs/props (`check-framing` PASS) |
| **Anti-Tripod Camera** | `check-camera` PASS (`median >= 0.85 px/f`, `hold <= 45%`, `bursts >= 2.5/10s`, `0` static tripod shots) |
| **Cloud 1080p / Local 2K** | Cloud/Codex: `1080×1920`, `30 fps`, `EFFECT_MSAA = 2` (NEVER 0!), `--gl=swangle --concurrency=1`; Local PC: `1440×2560`, `30 fps`, `EFFECT_MSAA = 4`, `--gl=angle --concurrency=4`, `-14.5 LUFS` |

---

## Common Mistakes (Never Repeat!)

1. **NEVER Set `EFFECT_MSAA = 0` With `LensBlur` (100% Black Screen Bug!):** Always use `EFFECT_MSAA = 2` on CPU `swangle` and `EFFECT_MSAA = 4` on GPU.
2. **Blank Frame 0 When Loading `.GLB` / `.VRM`:** NEVER load `loadAnimeGLB` / `loadVRMCharacter` inside `<ThreeCanvas>` — ALWAYS `delayRender()` + await in the outer React component and only mount `<ThreeCanvas>` once assets are non-null!
3. **Ghost T-Pose Black Outlines Over Skinned `.GLB` / `.VRM`:** Keep every `VRM` and `SkinnedMesh` on layer `NOINK` (`asset3d_core.ts` and `vrm_core.ts` do this automatically — never reset their layer back to `0`!).
4. **Exporting `2M`-Polygon `.GLB` From Hunyuan 3D:** `2M` triangles freeze Three.js/Chromium! Always generate at **`50k`** (or **`图生低模` Low-Mode** / Retopo down to `30k–50k`) with **Delighting (`去光处理`) ON** and **PNG `2K`/`4K`**.
5. **Ignoring Uploaded `.GLB` / `.VRM` Models:** NEVER overwrite or ignore a user-supplied Hunyuan 3D `.glb` or downloaded `.vrm`/`.glb` by sculpting a procedural capsule doll in its place!
6. **OOM Crash on CPU Cloud Sandboxes:** Always use `--gl=swangle --concurrency=1` and 300-frame chunks (`render-cloud`) if cloud-rendering.
7. **Floating or Behind-the-Hand VFX:** Call `root.updateMatrixWorld(true)` first, attach via `bone.localToWorld(...)` / `attachPropToBone`, and place VFX strictly on layer `NOINK`.
8. **9:16 Edge Clipping & NaN Bloom Blackout:** Always pass `check-framing`, visually inspect all 16 tiles of `EpisodeLookCheck3D`, clamp `Math.pow(Math.max(0, x), exp)`, and never put `dispose={null}` on `<primitive object={fx.ink} />`.
9. **Phantom Lip-Sync & Static Tripod Cameras:** Keep `talk = false` during off-screen narration, chain `2–4` custom `CamKey` moves per shot via `runCamKeys`, and pass `check-camera`.
10. **Inventing Unreferenced Named Anime Characters From Memory:** ALWAYS list EVERY named canon character in Stage 3's `On-Screen Named Cast Roster`, ask for `.glb`/`.vrm`/refs for ALL of them before Stage 4, and showcase ALL of them in Stage 4 `CastSheet3D`.
11. **Paper-White Pasted-On Characters, Weak `cInf: 2–3` DOF, or Out-Of-Focus Heroes:** Always sync all 5 `ANIME_LIGHT` uniforms (`uLightDir`, `uKeyColor`, `uAmbientTint`, `uRimTint`, `uRimBoost`) in `world.ts`, use `cInf: 10–15` on CU/MS/Inserts (`0` on wides), and pass `focusDist: focusOnPoint(camAt(id, f), heroPos)` whenever `cInf >= 8`!

