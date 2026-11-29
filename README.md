# `anime-whatif-3d-voidmetric` — Voidmetric `v6.5` Zero-Hardcoding 3D Anime, VRM Motion & Local AI Audio Studio Pack

A 100% zero-hardcoding, end-to-end production workflow pack and AI agent skill for creating **~60-second vertical 30 fps 3D Anime "What If You Woke Up With [Character]'s Power?" Shorts** in Three.js + Remotion — built for the **Gemini Tasks / Codex → Local PC Render Studio `v6.5` (`1440×2560` 2K GPU + RTX AI 3D Forge + VRM Motion Studio + Local Commercial-Safe AI Audio Studio)** pipeline with **3 Execution Modes** (`INTERACTIVE`, `OVERNIGHT_AUTOPILOT`, and `FAST_REDO`).

---

## `v6.5` Zero-Hardcoding Pure-Primitives Architecture (Studio VRM + UV Texture Baker + Rapier3D/Quarks + Local Commercial-Safe AI Audio Studio)

**Zero hardcoded creative presets.** No preset rooms, no hardcoded camera angle wrappers, no preset VFX classes, no preset prop builders, no closed lighting dropdowns, no hardcoded reverb room dropdowns, and no fixed music mood dropdowns. Every world, lighting mood, camera angle/path, prop, destruction shatter, VFX, acoustic space, and score is authored 100% bespoke from pure low-level 3D & DSP primitives — while keeping **optional reusable facial expressions** and **18 optional biomechanically tuned 26-bone character movements** alongside custom posing (`createPose`):

- **Painted Worlds & Ghibli/Shinkai Primitives (`env3d_core.ts`, `world_fx_core.ts`):** `hash01`, `makeEnvTex`, `cel`, `celTex`, `makePaintedMat` + **`createAnimeWaterMat`** (Voronoi cel water/caustics/foam), **`createWindGrassField`** (GPU-instanced wind-swept backlit grass), **`createShinkaiCloudDeck`** (3-tone cumulus sky deck), **`createParametricTree`** (`@dgreenheck/ez-tree`), **`createMangaText3D`** (`troika-three-text` 3D manga SFX/equations), **`createAnimeMeshLine`** (`meshline`), and `three-custom-shader-material`.
- **Open Custom Lighting Factory (`lights.ts` + `world.ts`):** `makeLightPreset(customSpec)` + open `Record<string, EpisodeLightPreset>` with HDR sun disc/halo sky shader and full 5-uniform `ANIME_LIGHT` sync (`uLightDir`, `uKeyColor`, `uAmbientTint`, `uRimTint`, `uRimBoost`) so 3D characters live inside every custom lighting mood.
- **Pure Camera Math & Anti-Tripod Engine (`cam3d_core.ts` + `whipblur.ts` + `whatif_cli.py check-camera`):** `runCamKeys`, `glide`, `flowEase`, `pushK`, `dollyPush`, `zoomPush`, `rolledCam`, `applyImpactKicks15Hz`, `computeWhipVelUV` (16-tap GLSL `WhipBlur`), `focusOnPoint`, `rackFocusPull`, `clampSafe916Dist`.
- **Hoyoverse/ArcSys 3D Anime Sculpting, Two-Bone IK, Deterministic Spring-Bones & Optional VRM (`rig3d_core.ts`, `anim3d_core.ts`, `vrm_core.ts`, `props3d_core.ts`):** `makeAnimeMat` with **analytic 2D SDF Face Shadow Threshold Map** (`isFace: true`) + **Kajiya-Kay "Angel Ring" anisotropic hair highlight** (`isHair: true`), 14-ring superellipse shield-head (`buildAnimeHead3D`), `createAnimeFaceController` (10 optional expressions + organic blink + `setGaze` + `customDraw`), closed-form **`applyTwoBoneIK` / `applyFootLockIK` / `applyHandReachIK`** (zero foot-sliding!), **`bakeSpringChain`** (deterministic hair/cape/coat physics with body colliders), optional 18 humanoid movements, optional **`@pixiv/three-vrm`** `.vrm`/`.vrma` loader, and pure hand sockets (`attachToHand`, `attachThroughGrip`).
- **3D Destruction, Voronoi Shatter, Sword Plane Slicing, CSG & Sakuga Smears (`destruct3d_core.ts`, `vfx3d_core.ts`, `sakuga_fx.tsx`):** **`createVoronoiFracture`** & **`createPlaneSlice`** (`@dgreenheck/three-pinata`), **`runMeshCSG`** (`three-bvh-csg`), `@dimforge/rapier3d-compat`, `three.quarks`, `createCustomVFXMat`, **`createLimbSmearRibbon`**, **`createAfterImageMat`**, Kanada clumped radial wedges, and thick-thin-thick angular `KiteBoltCue` chains + flying shards!
- **35mm Optical Finishing, Chromatic AO & Optional Painterly Pass (`templates/engine/` + `ShortTemplate.tsx`):** Optional **`createChromaticAO`** (`n8ao` CC0 violet/plum crevice AO via `USE_CHROMAO`), `InkPass` → 2-pass `LensBlur` → 6-level HDR `BloomEffect` → 16-tap `WhipBlur` → `ToneMappingEffect(NEUTRAL)` → `GradeEffect` → optional **`KuwaharaEffect`** (`KUWAHARA` painterly brush pass) → **`FilmOpticsEffect`** (warm 3-scale 35mm halation, center-sharp corner CA, C1 `tanh` highlight roll-off, ragged `SHOCKWAVES` refraction rings, luminance-enveloped film grain) → `SakugaOverlay` → `Subtitles.tsx`.
- **Zero-Dependency Node.js Physical Audio Studio + Commercial-Safe Local AI Audio Studio (`templates/audio/*.mjs`, `whatif_cli.py forge-audio`, `align-voice --script-text`, `extract-events`):** 24 physical anime SFX primitives, Karplus-Strong/Helmholtz/modal physical scores, parametric synthetic room IR convolution (`createSpaceIR`), dynamic `1.9–3.0 kHz` voice-presence carving, `-14.5 LUFS / -1.1 dBTP` mastering, `stable-ts` exact forced alignment against `SCRIPT.md`, PLUS 100% commercial-safe local RTX 4060 AI Voice (`Kokoro-82M` Apache 2.0 + `F5-TTS v1` MIT), 48 kHz AI SFX (`MOSS-SoundEffect-v2.0` Apache 2.0), and 48 kHz Stereo AI Soundtracks (`ACE-Step 1.5 Turbo` MIT) right inside **Voidmetric PC Render Studio `v6.5` Tab 4**!
- **Local RTX 4060 3D Forge, Blender 4.5 UV Texture Baker & VRM/Mixamo Motion Studio (`whatif_cli.py forge-asset`, `convert-motion`, `vrm_core.ts`, `asset3d_core.ts`):** Forge 3D `.glb` assets with `TripoSG` / `PartCrafter` + `1024px` Blender UV texture baking + `UniRig` auto-rigging, manage your VRoid `.vrm` vault and convert Mixamo `.fbx`/`.bvh` -> universal `.vrma` clips in **Voidmetric PC Render Studio `v6.5` Tabs 2 & 3**!
- **Strict Named-Character Reference Lock (`SKILL.md`, `SCRIPT_template.md`, `PLAN_template.md`):** Mandatory Stage 3 `On-Screen Named Cast Roster` — zero unreferenced named canon characters ever sculpted from memory.
- **Locked Channel Continuity:** Recurring Channel MC (`rig3d_mc.ts`) + `CHANNEL_BIBLE.md` + full-canon lore fact-checker (Manga/Manhwa/LN/Databooks + Canon Anime).

---

## Recommended 3D Character Asset Workflow (`v6.5`)

1. **Hunyuan 3D V3.6 (`3d.hunyuan.tencent.com` → Multi-View Mode):**
   - Generate a clean 3-view A-pose sheet (`Front | Side | Back`), upload **ONLY 3 slots** (**Front** top-center, **Left-Side** middle-left, **Back** bottom-center — leave top corners & right-side blank!).
   - Settings: **`3D生成 - V3.6`**, **`图生低模` (Low-Mode)** or **`高模生成` at `50k`** *(NEVER `2M`!)*, **Texture: ON**, **`2K` or `4K`**, **Delighting (`去光处理`): ON**, **Format: `PNG`**, **Seamless: OFF** → export **`.glb`**.
2. **Downloaded Studio Rigs (Sketchfab / VRoid Hub / Booth.pm / MMD → Blender):**
   - Drop **`.vrm`** into **Tab 3 (`VRM & Motion Studio`)** or **`.glb`** into **Tab 2 (`RTX AI Asset Forge`)** (or upload directly into Codex / Gemini Tasks!).
3. **Local AI Audio (`Voidmetric PC Render Studio v6.5` Tab 4 — 100% Commercial-Safe MIT / Apache 2.0):**
   - Voiceover: **`Kokoro-82M`** / **`F5-TTS v1`** | 48 kHz AI SFX: **`MOSS-SoundEffect-v2.0`** | 48 kHz Stereo BGM: **`ACE-Step 1.5 Turbo`**.

---

## Using This Pack Inside Codex / Gemini Tasks (Choose Your Mode!)

> **Fastest start:** copy the single fill-in-the-blanks prompt in [`MASTER_PROMPT.md`](MASTER_PROMPT.md). It covers all 7 stages and offloads audio + 2K rendering to your PC through the Remote PC Bridge (`scripts/remote_pc_bridge.py`, tunnel via ngrok). The three mode prompts below are the shorter manual variants.

### Mode 1: `OVERNIGHT_AUTOPILOT` (Upload `.glb`/`.vrm` + Voiceover & Wake Up to the Ready PC `.zip`)

```text
Clone my workflow pack from https://github.com/gad4523-maker/anime-whatif-3d-voidmetric.git
Read SKILL.md completely and run Voidmetric v6.5 in MODE: OVERNIGHT_AUTOPILOT using `cloud-1080p` settings for Look-Check stills (EFFECT_MSAA=2, --gl=swangle, --concurrency=1).

Topic: "What If You Woke Up With [CHARACTER]'s Power?"

Rules:
- PRIORITY 1 REAL 3D MODELS: Copy every `.glb` (Hunyuan 3D V3.6 / downloaded) and `.vrm`/`.vrma` file I uploaded straight into `workspace-remotion/public/assets/` and load them via `loadAnimeGLB` (`asset3d_core.ts`) or `loadVRMCharacter` (`vrm_core.ts`) — NEVER ignore or replace my uploaded `.glb`/`.vrm` with a procedural doll!
- FRAME-0 ASYNC PRELOAD & NOINK SAFETY: Await ALL `loadAnimeGLB` / `loadVRMCharacter` / `bakeRapierDestruction` promises with `delayRender()` in the outer React component BEFORE mounting `<ThreeCanvas>` (zero blank Frame 0!), and keep all VRM / SkinnedMesh rigs on layer `NOINK`.
- ZERO HARDCODING: Author 100% bespoke painted 3D environments (`makePaintedMat`), custom lighting (`makeLightPreset` + 5-uniform `ANIME_LIGHT` sync), custom camera paths (`runCamKeys` + `focusOnPoint`), bespoke character acting (`poseBone` / `setFrame` / `applySubtleIdle` / `playVrma` / `createPose`), custom props, and bespoke 3D VFX tailored strictly to this anime's visual reality (zero fantasy magic auras on grounded anime!).
- ZERO UNREFERENCED NAMED CHARACTERS: Strictly cap visible named canon characters ONLY to characters whose `.glb`/`.vrm`/refs I provided (plus locked Channel MC and unnamed extras).
- If I already uploaded my `.glb`/`.vrm` + voiceover: run Stages 1 -> 7 completely nonstop with ZERO pauses (if not yet uploaded, pause ONCE after Stage 3 with the 52–62 s script + Named Cast Roster + 5 MOSS-SFX prompts + 1 ACE-Step BGM prompt, then run Stages 4 -> 7 nonstop!).
- Run autonomous visual self-critique & auto-fix loops (up to 2 iterations) on BOTH Stage 4 `CastSheet3D` (`f0..f5`, checking face close-up, grounding, orientation & scale) AND Stage 6 `EpisodeLookCheck3D` (16 tiles), pass `tsc --noEmit`, `check-framing`, `check-camera --story-ts`, and `check-beats`, and deliver `episode_<slug>_pc_bundle.zip` via `package-pc` (confirming all `.glb`/`.vrm` assets & `mix.wav` are inside — DO NOT CPU-render the video in the cloud!).
```

### Mode 2: `INTERACTIVE` (Hands-On Approval at Script & Stage 4 3D Cast Showcase Gates)

```text
Clone my workflow pack from https://github.com/gad4523-maker/anime-whatif-3d-voidmetric.git
Read SKILL.md completely and run Voidmetric v6.5 in MODE: INTERACTIVE using `cloud-1080p` settings for Look-Check stills (EFFECT_MSAA=2, --gl=swangle, --concurrency=1).

Topic: "What If You Woke Up With [CHARACTER]'s Power?"

Start at Stage 1 & Stage 2:
1. Run the Full-Canon Lore Fact-Checker (Manga/Manhwa/Light Novels + Official Databooks + Canon Anime — exclude filler/fan myths, flag unadapted spoilers) and draft LORE_FACT_SHEET.md + tight 52–62 s (150–175 words) SCRIPT.md with an explicit `On-Screen Named Cast Roster & 3D Model Sources` + 5 MOSS-SFX prompts + 1 ACE-Step 1.5 instrumental BGM prompt + Adversarial Lore Audit.
2. ZERO UNREFERENCED NAMED CHARACTERS: Explicitly ask me for `.glb` (Hunyuan 3D V3.6 `50k`/Low-Mode, Delighting ON, PNG) / `.vrm` models (or refs) for EVERY named canon character in the roster + voiceover before Stage 4! PAUSE for my approval & uploads.
3. HARD STOP AT STAGE 4: Copy my uploaded `.glb`/`.vrm` models into `public/assets/`, load them via `loadAnimeGLB` / `loadVRMCharacter` with outer `delayRender()` preloading (NEVER replace uploaded `.glb`/`.vrm` with procedural dolls!), render turnaround + head close-up + lineup plates (`f0..f5`), and SHOW ME before proceeding to Stages 5–7.
4. STAGE 5–6 BESPOKE CRAFT: Run `align-voice --script-text SCRIPT.md` (`stable-ts`), master `-14.5 LUFS` `mix.wav` via `audio_studio.mjs`, build bespoke painted 3D sets, custom lighting (`ANIME_LIGHT` synced), anti-tripod `runCamKeys` + `focusOnPoint` + `cInf: 10–15` bokeh + `XFADE`, and character acting (`talk = false` during narration). Pass `tsc --noEmit`, `check-framing`, `check-camera`, `check-beats`, and visually verify all 16 Look-Check tiles.
5. STAGE 7 PC EXPORT: Package via `python3 scripts/whatif_cli.py package-pc` (verifying `bundled_3d_assets` + `mix.wav`) for native 2K GPU rendering in Voidmetric PC Render Studio v6.5 (DO NOT CPU-render in cloud!).
```

### Mode 3: `FAST_REDO` (Re-Direct an Existing Episode Nonstop Into a Fresh PC `.zip`)

```text
Clone my workflow pack from https://github.com/gad4523-maker/anime-whatif-3d-voidmetric.git
Read SKILL.md completely and run Voidmetric v6.5 in MODE: FAST_REDO.
Reuse the uploaded voiceover, script, and approved `.glb`/`.vrm` 3D character models in `public/assets/`, rebuild the worlds, custom lighting, custom camera directing (`runCamKeys` + `focusOnPoint`), bespoke acting, and bespoke VFX strictly following v6.5 zero-hardcoding craft (with outer `delayRender()` preloading & `NOINK` skinned safety), pass `tsc --noEmit`, `check-framing`, `check-camera`, `check-beats`, visually inspect all 16 Look-Check tiles, and package `episode_<slug>_pc_bundle.zip` via `package-pc` with ZERO pauses!
```

---

## Fast Native 2K Rendering on Your PC (`Voidmetric PC Render Studio`)

1. Export `episode_<slug>_pc_bundle.zip` via `whatif_cli.py package-pc`.
2. Open **Voidmetric PC Render Studio** (`http://127.0.0.1:7860`), drag & drop the `.zip`, and click **Start PC Render** — renders native **2K (`1440×2560`, 30 fps)** on local GPU (`EFFECT_MSAA = 4`, `--gl=angle`), muxes `mix.wav`, renders `EpisodeThumb`, and runs `short_qa.py`.

---

## CLI Quick Reference

```bash
python3 scripts/whatif_cli.py init-episode --slug <slug> --title "<Title>" --remotion-root ./workspace-remotion --profile cloud-1080p --bootstrap-remotion --output /tmp/init.json
python3 scripts/whatif_cli.py align-voice --input ./raw_voice.mp3 --wav-out ./workspace-remotion/projects/<slug>/voice/voice.wav --words-out ./workspace-remotion/projects/<slug>/voice/words.json
python3 scripts/whatif_cli.py sync-subtitles --words-json ./workspace-remotion/projects/<slug>/voice/words.json --ts-out ./workspace-remotion/src/videos/<slug>/subtitles_data.ts --output /tmp/subs.json
python3 scripts/whatif_cli.py check-framing --shots-config ./shots_framing.json --output /tmp/framing.json
python3 scripts/whatif_cli.py check-camera --story-ts ./workspace-remotion/src/videos/<slug>/story.ts --remotion-root ./workspace-remotion --output /tmp/cam.json
python3 scripts/whatif_cli.py extract-events --story-ts ./workspace-remotion/src/videos/<slug>/story.ts --remotion-root ./workspace-remotion --output ./workspace-remotion/projects/<slug>/audio/events.json
node ./workspace-remotion/projects/<slug>/audio/audio_studio.mjs
python3 scripts/whatif_cli.py check-beats --words-json ./workspace-remotion/projects/<slug>/voice/words.json --beats-json ./beats.json --output /tmp/beats.json
python3 scripts/whatif_cli.py forge-asset --mode triposg --input ./ref.png --out-glb ./workspace-remotion/public/assets/hero.glb --bake-texture --optimize
python3 scripts/whatif_cli.py convert-motion --input ./mixamo_dash.fbx --out-vrma ./workspace-remotion/public/assets/dash.vrma --fps 30
python3 scripts/whatif_cli.py forge-audio --engine kokoro --text "What if you woke up with..." --voice am_michael --out-wav ./workspace-remotion/projects/<slug>/voice/voice.wav
python3 scripts/whatif_cli.py package-pc --remotion-root ./workspace-remotion --slug <slug> --out-zip ./episode_<slug>_pc_bundle.zip --output /tmp/pkg.json
```
