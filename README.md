# `anime-whatif-3d-voidmetric` — Voidmetric `v6.5` Zero-Hardcoding 3D Anime, VRM Motion & Local AI Audio Studio Pack

Read [Production Workflow](references/PRODUCTION_WORKFLOW.md) first for the eight standing rules, real graybox/animatic evidence, independent review and private handoff. It supersedes older autonomous or release shortcuts.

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
- **Zero-Dependency Node.js Physical Audio Studio + Commercial-Safe Local AI Audio Studio (`templates/audio/*.mjs`, `whatif_cli.py forge-audio`, `align-voice --script-text`, `extract-events`):** 24 physical anime SFX primitives, Karplus-Strong/Helmholtz/modal physical scores, parametric synthetic room IR convolution (`createSpaceIR`), dynamic `1.9–3.0 kHz` voice-presence carving, `-14.5 LUFS / -1.1 dBTP` mastering, `stable-ts` exact forced alignment against `SCRIPT.md`, plus local RTX 4060 narration (`Kokoro-82M` or a rights-cleared recording; stock F5-TTS weights are noncommercial), 48 kHz AI SFX (`MOSS-SoundEffect-v2.0` Apache 2.0), and 48 kHz Stereo AI Soundtracks (`ACE-Step 1.5 Turbo` MIT) right inside **Voidmetric PC Render Studio `v6.5` Tab 4**!
- **Local RTX 4060 3D Forge, Blender 4.5 UV Texture Baker & VRM/Mixamo Motion Studio (`whatif_cli.py forge-asset`, `convert-motion`, `vrm_core.ts`, `asset3d_core.ts`):** Forge 3D `.glb` assets with `TripoSG` / `PartCrafter` + `1024px` Blender UV texture baking + `UniRig` auto-rigging, manage your VRoid `.vrm` vault and convert Mixamo `.fbx`/`.bvh` -> universal `.vrma` clips in **Voidmetric PC Render Studio `v6.5` Tabs 2 & 3**!
- **Strict Named-Character Reference Lock (`SKILL.md`, `SCRIPT_template.md`, `PLAN_template.md`):** Mandatory Stage 3 `On-Screen Named Cast Roster` — zero unreferenced named canon characters ever sculpted from memory.
- **Locked Channel Continuity:** Recurring Channel MC (`rig3d_mc.ts`) + `CHANNEL_BIBLE.md` + full-canon lore fact-checker (Manga/Manhwa/LN/Databooks + Canon Anime).

---

## Recommended Highest-ROI Workflow (`v6.5`)

1. **AI-Sculpted 3D Anime Characters (Default — Zero Manual Rigging Needed):**
   - Codex / Gemini Tasks sculpts canon anime characters in code (`rig3d_core.ts` + locked `rig3d_mc.ts` Channel MC) with sharp anime V-jaws, layered `sculptCurveTube` hair, 5-finger hands, 26-bone limbs, IK, spring cloth/hair physics, and **10 live facial expressions** — checked in Stage 4 `CastSheet3D`!
   - *(Optional: if you ever drop a `.vrm` or rigged `.glb` in voluntarily, it still loads automatically via `vrm_core.ts` / `asset3d_core.ts`.)*
2. **Studio Sakuga Cel VFX (`vfx3d_core.ts` + `particles3d_core.ts` + `destruct3d_core.ts`):**
   - Hard-edged quantized cel shaders (`createToonVFXMat`), 3D swept crescent slash arcs (`createSlashArcMesh`), jagged 3D lightning/crack bolts (`createBranchingBoltRig`), `three.quarks` (`trail` / `mesh` / `star` / `toon` sprites), `Voronoi` shatter & `Rapier3D` physics!
3. **Offline Local AI Audio + 2K PC Render (`Voidmetric PC Render Studio v6.5` — `http://127.0.0.1:7860`):**
   - Cloud delivers `episode_<slug>_pc_bundle.zip` + copy-paste **Voice / MOSS-SFX / ACE-Step BGM prompts**.
   - Generate your 48 kHz AI audio locally in **Tab 4**, click **Inject into Episode & Re-master**, and click **Start PC Render** for native **2K (`1440×2560`, 30 fps)**!

---

## Using This Pack Inside Codex / Gemini Tasks (Choose Your Mode!)

> **Fastest start:** copy the single fill-in-the-blanks prompt in [`MASTER_PROMPT.md`](MASTER_PROMPT.md). No bridge or manual 3D rigging needed — Codex builds everything into `episode_<slug>_pc_bundle.zip` for 1-click Tab 4 audio + 2K rendering on your PC.

### Mode 1: `OVERNIGHT_AUTOPILOT` (Unattended draft handoff)

```text
Clone my workflow pack from https://github.com/gad4523-maker/anime-whatif-3d-voidmetric.git
Read AGENTS.md, references/PRODUCTION_WORKFLOW.md and SKILL.md, then run Voidmetric v6.5 in MODE: OVERNIGHT_AUTOPILOT using `cloud-1080p` settings for Look-Check stills (EFFECT_MSAA=2, --gl=swangle, --concurrency=1).

Topic: "What If You Woke Up With [CHARACTER]'s Power?"

Rules:
- AI-SCULPTED 3D ANIME RIGS FIRST: Sculpt canonical characters with `rig3d_core.ts` (`buildAnimeHead3D`, `createAnimeFaceController`, `makeAnimeMat`, `sculptCurveTube`, `buildHand3D`, `applyTwoBoneIK`, `bakeSpringChain`) + locked `rig3d_mc.ts` (use `loadAnimeGLB` / `loadVRMCharacter` with outer `delayRender()` + `NOINK` only with approved, rights-cleared and pinned `.glb`/`.vrm` bytes).
- ZERO HARDCODING + STUDIO SAKUGA CEL VFX: Author bespoke painted 3D environments (`makePaintedMat`), custom lighting (`makeLightPreset` + 5-uniform `ANIME_LIGHT`), custom camera paths (`runCamKeys` + `focusOnPoint` + `cInf: 10-15` + `XFADE`), `talk = false` during narration, and sharp layered cel VFX (`createToonVFXMat`, `createSlashArcMesh`, `createBranchingBoltRig`, `three.quarks` `trail`/`mesh`/`star`/`toon`, `HitStop`, `ImpactFrameCue`).
- Follow the Production Workflow evidence and approval gates. Produce actual graybox/animatic and CastSheet f0..f6, inspect LookCheck, and run the implemented CLI gates. Unresolved requirements mean package-pc --draft. Do not CPU-render a substitute for the native 2K master.
```

### Mode 2: `INTERACTIVE` (Hands-On Approval at Script & Stage 4 3D Cast Showcase Gates)

```text
Clone my workflow pack from https://github.com/gad4523-maker/anime-whatif-3d-voidmetric.git
Read AGENTS.md, references/PRODUCTION_WORKFLOW.md and SKILL.md, then run Voidmetric v6.5 in MODE: INTERACTIVE using `cloud-1080p` settings for Look-Check stills (EFFECT_MSAA=2, --gl=swangle, --concurrency=1).

Topic: "What If You Woke Up With [CHARACTER]'s Power?"

Start at Stage 1 & Stage 2:
1. Run the Full-Canon Lore Fact-Checker (Manga/Manhwa/Light Novels + Official Databooks + Canon Anime — exclude filler/fan myths, flag unadapted spoilers) and draft LORE_FACT_SHEET.md + tight 52–62 s (150–175 words) SCRIPT.md with `On-Screen Named Cast Roster`, ready-to-paste Tab 4 prompts (Kokoro or rights-cleared voice script, 5 MOSS-SFX prompts, 1 ACE-Step 1.5 instrumental BGM prompt), and Adversarial Lore Audit. PAUSE for my approval / optional voiceover.
2. HARD STOP AT STAGE 4: Build canonical AI-sculpted rigs via `rig3d_core.ts` + locked `rig3d_mc.ts` (or load any uploaded `.vrm`/`.glb` via outer `delayRender()` + `NOINK`), render turnaround + head close-up + lineup plates (`f0..f6`), and SHOW ME before proceeding to Stages 5–7.
3. STAGE 5–6 BESPOKE CRAFT: Run `align-voice --script-text SCRIPT.md`, master `-14.5 LUFS` `mix.wav` via `audio_studio.mjs`, build bespoke painted sets, custom lighting, anti-tripod `runCamKeys` + `focusOnPoint`, and sharp Studio Sakuga Cel VFX. Pass `tsc --noEmit`, `check-framing`, `check-camera`, `check-beats`, and verify all Look-Check tiles.
4. STAGE 7 PC EXPORT: Package `episode_<slug>_pc_bundle.zip` via `whatif_cli.py package-pc` for 1-click Tab 4 audio injection + native 2K PC GPU rendering (DO NOT CPU-render in cloud!).
```

### Mode 3: `FAST_REDO` (Targeted revision)

```text
Clone my workflow pack from https://github.com/gad4523-maker/anime-whatif-3d-voidmetric.git
Read AGENTS.md, references/PRODUCTION_WORKFLOW.md and SKILL.md, then run Voidmetric v6.5 in MODE: FAST_REDO.
Reuse only previously approved unchanged artifacts by hash. Refresh evidence after staging/camera/asset changes, and follow the Production Workflow gates before making release claims.
```

---

## Production readiness and upgrade of existing episodes

Follow the [Production Workflow](references/PRODUCTION_WORKFLOW.md) for `check-production`, `upgrade-engine` dry-runs, lossless worker parity, and independent review. `seal-episode` freezes inputs; the final native encode is only qualified after the Reviewer signs that exact candidate and `qa-audit` passes again.

## Fast Native 2K Rendering on Your PC (`Voidmetric PC Render Studio`)

1. Export `episode_<slug>_pc_bundle.zip` via `whatif_cli.py seal-episode` + `package-pc` (or `package-pc --draft` if finalizing local AI audio / MP4 opening review on PC).
2. Open **Voidmetric PC Render Studio** (`http://127.0.0.1:7860`), drag & drop the `.zip`, optionally inject **Tab 4 Local AI Audio** (automatically updates commercial provenance & re-seals `episode.json`), and click **Start PC Render** — renders native **2K (`1440×2560`, 30 fps)** on local GPU (`EFFECT_MSAA = 4`, `--gl=angle`), muxes `mix.wav`, renders `EpisodeThumb`, and runs `qa-audit`.

---

## CLI Quick Reference

See the [lore, script and pacing guide](references/LORE_SCRIPT_PACING_GUIDE.md) for the staged checks and the aligned-audio and visual QA inputs.

```bash
python3 scripts/whatif_cli.py init-episode --slug <slug> --title "<Title>" --remotion-root ./workspace-remotion --profile cloud-1080p --bootstrap-remotion --output /tmp/init.json
python3 scripts/whatif_cli.py check-script --script-md ./workspace-remotion/projects/<slug>/SCRIPT.md --lore-md ./workspace-remotion/projects/<slug>/LORE_FACT_SHEET.md --strict --output /tmp/script-qa.json
python3 scripts/whatif_cli.py align-voice --fps 30 --input ./raw_voice.mp3 --wav-out ./workspace-remotion/projects/<slug>/voice/voice.wav --words-out ./workspace-remotion/projects/<slug>/voice/words.json --script-text ./workspace-remotion/projects/<slug>/SCRIPT.md
python3 scripts/whatif_cli.py sync-subtitles --fps 30 --max-words 3 --words-json ./workspace-remotion/projects/<slug>/voice/words.json --ts-out ./workspace-remotion/src/videos/<slug>/subtitles_data.ts --output /tmp/subs.json
# Complete PLAN.md after aligning the words, then unlock scene and story authoring.
python3 scripts/whatif_cli.py check-blueprint --plan ./workspace-remotion/projects/<slug>/PLAN.md --output /tmp/blueprint.json
python3 scripts/whatif_cli.py init-episode --slug <slug> --title "<Title>" --remotion-root ./workspace-remotion --start-production --output /tmp/production.json
python3 scripts/whatif_cli.py check-framing --scene --story-ts ./workspace-remotion/src/videos/<slug>/story.ts --remotion-root ./workspace-remotion --plan ./workspace-remotion/projects/<slug>/PLAN.md --height 1920 --output /tmp/framing.json
python3 scripts/whatif_cli.py check-camera --story-ts ./workspace-remotion/src/videos/<slug>/story.ts --remotion-root ./workspace-remotion --output /tmp/cam.json
python3 scripts/whatif_cli.py check-determinism --story-ts ./workspace-remotion/src/videos/<slug>/story.ts --remotion-root ./workspace-remotion --output /tmp/det.json
python3 scripts/whatif_cli.py extract-events --story-ts ./workspace-remotion/src/videos/<slug>/story.ts --remotion-root ./workspace-remotion --output ./workspace-remotion/projects/<slug>/audio/events.json
node ./workspace-remotion/projects/<slug>/audio/audio_studio.mjs
python3 scripts/whatif_cli.py check-beats --words-json ./workspace-remotion/projects/<slug>/voice/words.json --beats-json ./workspace-remotion/projects/<slug>/out/beats.json --fps 30 --story-ts ./workspace-remotion/src/videos/<slug>/story.ts --shots-json ./workspace-remotion/projects/<slug>/out/shots.json --remotion-root ./workspace-remotion --output /tmp/beats.json
python3 scripts/whatif_cli.py forge-asset --mode triposg --input ./ref.png --out-glb ./workspace-remotion/public/assets/hero.glb --bake-texture --optimize
python3 scripts/whatif_cli.py convert-motion --input ./mixamo_dash.fbx --out-vrma ./workspace-remotion/public/assets/dash.vrma --fps 30
python3 scripts/whatif_cli.py forge-audio --engine kokoro --text "What if you woke up with..." --voice am_michael --out-wav ./workspace-remotion/projects/<slug>/voice/voice.wav
# Preview / pre-render handoff bundle (before MP4 opening review or Tab 4 audio replacement):
python3 scripts/whatif_cli.py package-pc --draft --remotion-root ./workspace-remotion --slug <slug> --out-zip ./episode_<slug>_pc_bundle.zip --output /tmp/pkg.json
# Or, when all release inputs (provenance.json, out/hook-review.json, voice.wav) are complete:
python3 scripts/whatif_cli.py seal-episode --remotion-root ./workspace-remotion --slug <slug> --profile local-2k --output ./workspace-remotion/episode.json
python3 scripts/whatif_cli.py package-pc --remotion-root ./workspace-remotion --slug <slug> --profile local-2k --out-zip ./episode_<slug>_pc_bundle.zip --output /tmp/pkg.json
```
