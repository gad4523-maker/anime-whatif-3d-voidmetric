# `anime-whatif-3d-voidmetric` — Voidmetric `v8.1` Pure Code-Drawn Original Anime-Cartoon Rigs, Hand-Painted 3D Worlds & Local AI Audio Pack

A 100% original, zero-image-generator-character production pipeline for creating **~60-second vertical 30 fps 2.5D Anime "What If You Woke Up With [Character]'s Power?" Shorts** in Three.js + Remotion: locked to our **official flat-cel thick-ink channel artstyle** ([`references/artstyle_reference_master.jpg`](references/artstyle_reference_master.jpg) | [`references/voidmetric_v8_1_artstyle_proof.png`](references/voidmetric_v8_1_artstyle_proof.png)) drawn **100% in Canvas2D code (`voidmetric_rig_core.ts`)** with **front/3-4 + true side-profile planted 2-bone IK stride**, **unlimited crowd pooling (`VoidmetricStage`)**, **hand-painted 3D storybook worlds (`paint3d_core.ts`, `world_kit_core.ts`)**, **unlit `NOINK` physical 3D explainer boards**, **real 3D signature hero props**, and **Voidmetric PC Render Studio (`1440×2560` 2K GPU + Commercial-Safe Local AI Audio)**.

---

## `v8.1` Core Architecture (Pure Code-Drawn Multi-Angle Rigs + Hand-Painted 3D World Kit + Fast-Cut Explainer Grammar)

- **Pure Code-Drawn Original Channel Artstyle (`templates/puppets2d/voidmetric_rig_core.ts` — ZERO Image Generators!):** Bold uniform `#0d0c12` black ink + flat cel fills matching [`references/artstyle_reference_master.jpg`](references/artstyle_reference_master.jpg). Supports ANY anime hero, bystander, or monster via declarative `CharacterSpec` (`angular_mahoraga` V-chin default, `oval`, `sharp_shonen`, `square_jaw`, `monster_horned`, `curse_skull`; layered back-hair tufts, star beanie + horseshoe, blindfold, horns, halo wheel; boxy patterned torsos with `drawStar5`; color-blocked filled sleeves; iconic round ball-ring hands + fists/claws; scalloped spurred or cuffed boots), **both `drawCharacterFront` AND `drawCharacterSide` with planted 2-bone IK**, **4-frame shaped blinks (`lidAt`)**, **1-frame snap strikes (`strikeK`)**, **0–3f anticipation (`reactAt`)**, and **unlimited crowd pooling (`VoidmetricStage`)**.
- **Original Shinkai/MAPPA Anime 3D World Kit & Unlit `NOINK` Explainer Boards (`paint3d_core.ts`, `world_kit_core.ts`, [`references/voidmetric_v8_2_anime_worlds_proof.png`](references/voidmetric_v8_2_anime_worlds_proof.png)):** Authentic Japanese/Shonen anime worlds — ZERO European storybook cottages or flat grey boxes! Ships `ANIME_LOOKS` (`anime_day`, `anime_sunset`, `anime_night`, `anime_domain`), 3-tone hard-cel Shinkai clouds (`animeCloudHD`), modern concrete apartment towers with balcony rails & diagonal anime window glare (`addAnimeTower`), sakura/emerald/pine foliage (`addAnimeTree`), concrete utility poles (`addUtilityPole`), glowing vending machines (`createVendingMachine3D`), crimson Shinto Torii gates (`addToriiGate`), HDR glowing neon signs (`createAnimeNeonSign3D`), manga-cracked concrete craters (`craterHD`), AND physical unlit `NOINK` 3D boards (`createExplainerBoard3D`, `createRetroTV3D`, `createStoreSign3D`).
- **Open Custom Lighting Factory (`lights.ts` + `world.ts`):** `makeLightPreset(customSpec)` + open `Record<string, EpisodeLightPreset>` with HDR sun disc/halo sky shader and full 5-uniform `ANIME_LIGHT` sync (`uLightDir`, `uKeyColor`, `uAmbientTint`, `uRimTint`, `uRimBoost`) so 3D characters live inside every custom lighting mood.
- **Pure Camera Math & Anti-Tripod Engine (`cam3d_core.ts` + `whipblur.ts` + `whatif_cli.py check-camera`):** `runCamKeys`, `glide`, `flowEase`, `pushK`, `dollyPush`, `zoomPush`, `rolledCam`, `applyImpactKicks15Hz`, `computeWhipVelUV` (16-tap GLSL `WhipBlur`), `focusOnPoint`, `rackFocusPull`, `clampSafe916Dist`.
- **2.5D Nano Banana 3 Layered SVG Puppets & Graphic VFX (`puppet2d_core.ts`, `puppet2d_mc.ts`, `puppet2d_guest_template.ts`, `anime_mat_core.ts`, `props3d_core.ts`):** Splits semantic `<g id="...">` layers exported from **Google Flow Nano Banana 3 SVG Editor** onto articulated Three.js joints on layer `NOINK`, shaded cleanly by `CHAR` + `ANIME_LIGHT` (`makePuppetCardMat`) with GPU saturation drain (`setSaturation`), form switches (`setForm`), 9 live expressions, comic starbursts (`createComicImpactCard`), HUD logs (`createAnimeHUDCard`), radial speed lines (`createSpeedLinesCard`), plus 3D prop sockets (`backSocket`, `attachToHand`, `attachThroughGrip`). Zero procedural 3D humanoids!
- **3D Destruction, Voronoi Shatter, Sword Plane Slicing, CSG & Sakuga Smears (`destruct3d_core.ts`, `vfx3d_core.ts`, `sakuga_fx.tsx`):** **`createVoronoiFracture`** & **`createPlaneSlice`** (`@dgreenheck/three-pinata`), **`runMeshCSG`** (`three-bvh-csg`), `@dimforge/rapier3d-compat`, `three.quarks`, `createCustomVFXMat`, **`createLimbSmearRibbon`**, **`createAfterImageMat`**, Kanada clumped radial wedges, and thick-thin-thick angular `KiteBoltCue` chains + flying shards!
- **35mm Optical Finishing, Chromatic AO & Optional Painterly Pass (`templates/engine/` + `ShortTemplate.tsx`):** Optional **`createChromaticAO`** (`n8ao` CC0 violet/plum crevice AO via `USE_CHROMAO`), `InkPass` → 2-pass `LensBlur` → 6-level HDR `BloomEffect` → 16-tap `WhipBlur` → `ToneMappingEffect(NEUTRAL)` → `GradeEffect` → optional **`KuwaharaEffect`** (`KUWAHARA` painterly brush pass) → **`FilmOpticsEffect`** (warm 3-scale 35mm halation, center-sharp corner CA, C1 `tanh` highlight roll-off, ragged `SHOCKWAVES` refraction rings, luminance-enveloped film grain) → `SakugaOverlay` → `Subtitles.tsx`.
- **Zero-Dependency Node.js Physical Audio Studio + Commercial-Safe Local AI Audio Studio (`templates/audio/*.mjs`, `whatif_cli.py forge-audio`, `align-voice --script-text`, `extract-events`):** 24 physical anime SFX primitives, Karplus-Strong/Helmholtz/modal physical scores, parametric synthetic room IR convolution (`createSpaceIR`), dynamic `1.9–3.0 kHz` voice-presence carving, `-14.5 LUFS / -1.1 dBTP` mastering, `stable-ts` exact forced alignment against `SCRIPT.md`, PLUS 100% commercial-safe local RTX 4060 AI Voice (`Kokoro-82M` Apache 2.0 + `F5-TTS v1` MIT), 48 kHz AI SFX (`MOSS-SoundEffect-v2.0` Apache 2.0), and 48 kHz Stereo AI Soundtracks (`ACE-Step 1.5 Turbo` MIT) right inside **Voidmetric PC Render Studio `v6.5` Tab 4**!
- **Local RTX 4060 3D Prop Forge (`whatif_cli.py forge-asset`, `asset3d_core.ts`):** Optional 3D hero signature props (wheels, swords, artifacts) converted cleanly to `ANIME_LIGHT` cel shading.
- **Strict Named-Character Reference Lock (`SKILL.md`, `SCRIPT_template.md`, `PLAN_template.md`):** Mandatory Stage 3 `REFERENCE_REQUEST.md` + `landmarks.json` before Stage 4!
- **Locked Channel Continuity:** Recurring 2.5D Channel MC (`puppet2d_mc.ts` — Mahoraga 700K style) + `CHANNEL_BIBLE.md` + full-canon lore fact-checker.

---

## Recommended Highest-ROI Workflow (`v7.0`)

1. **Google Flow Nano Banana 3 Layered SVG Characters + Locked MC (`puppet2d_core.ts`, `puppet2d_mc.ts`, `puppet2d_guest.ts`):**
   - Split characters in **Nano Banana 3 SVG Editor** (`cloak_back`, `hair_back`, `legs`, `torso`, `arm_L/R`, `hand_L/R`, `head`, `face_<expr>`, `hair_front`), save to `public/assets/characters/`, or run immediately with `buildGuestPuppet2D()` / `buildMCPuppet2D()` vector fallbacks — verified in Stage 4 `CastSheet3D` (`f0..f6`)!
2. **Studio Sakuga Cel VFX (`vfx3d_core.ts` + `particles3d_core.ts` + `destruct3d_core.ts`):**
   - Hard-edged quantized cel shaders (`createToonVFXMat`), 3D swept crescent slash arcs (`createSlashArcMesh`), jagged 3D lightning/crack bolts (`createBranchingBoltRig`), `three.quarks` (`trail` / `mesh` / `star` / `toon` sprites), `Voronoi` shatter & `Rapier3D` physics!
3. **Offline Local AI Audio + 2K PC Render (`Voidmetric PC Render Studio v6.5` — `http://127.0.0.1:7860`):**
   - Cloud delivers `episode_<slug>_pc_bundle.zip` + copy-paste **Voice / MOSS-SFX / ACE-Step BGM prompts**.
   - Generate your 48 kHz AI audio locally in **Tab 4**, click **Inject into Episode & Re-master**, and click **Start PC Render** for native **2K (`1440×2560`, 30 fps)**!

---

## Using This Pack Inside Codex / Gemini Tasks (Choose Your Mode!)

> **Fastest start:** copy the single fill-in-the-blanks prompt in [`MASTER_PROMPT.md`](MASTER_PROMPT.md). No bridge or manual 3D rigging needed — Codex builds everything into `episode_<slug>_pc_bundle.zip` for 1-click Tab 4 audio + 2K rendering on your PC.

### Mode 1: `OVERNIGHT_AUTOPILOT` (Nonstop Stages 1 → 7 Into Ready PC `.zip`)

```text
Clone my workflow pack from https://github.com/gad4523-maker/anime-whatif-3d-voidmetric.git
Read SKILL.md completely and run Voidmetric v6.5 in MODE: OVERNIGHT_AUTOPILOT using `cloud-1080p` settings for Look-Check stills (EFFECT_MSAA=2, --gl=swangle, --concurrency=1).

Topic: "What If You Woke Up With [CHARACTER]'s Power?"

Rules:
- 2.5D LAYERED SVG CHARACTERS: Author characters cleanly via Google Flow Nano Banana 3 SVG Editor layered `.svg` exports (`puppet2d_core.ts` + locked `puppet2d_mc.ts` + `puppet2d_guest.ts`) with real 3D signature props attached to `backSocket`/`handR`/`handL`. Zero procedural 3D humanoids!
- ZERO HARDCODING + STUDIO SAKUGA CEL VFX: Author bespoke painted 3D environments (`makePaintedMat`), custom lighting (`makeLightPreset` + 5-uniform `ANIME_LIGHT`), custom camera paths (`runCamKeys` + `focusOnPoint` + `cInf: 10-15` + `XFADE`), `talk = false` during narration, and sharp layered cel VFX (`createToonVFXMat`, `createSlashArcMesh`, `createBranchingBoltRig`, `three.quarks` `trail`/`mesh`/`star`/`toon`, `HitStop`, `ImpactFrameCue`).
- Run Stages 1 -> 7 completely nonstop with ZERO pauses. Execute visual self-critique loops (up to 2 iterations) on Stage 4 `CastSheet3D` (`f0..f5`) AND Stage 6 `EpisodeLookCheck3D` samples, pass `tsc --noEmit`, `check-framing`, `check-camera --story-ts`, and `check-beats`, and deliver `episode_<slug>_pc_bundle.zip` via `package-pc` PLUS copy-paste Tab 4 prompts (Narrator script, 5–8 MOSS-SFX prompts, 1 ACE-Step BGM prompt). Do NOT CPU-render the MP4 in cloud!
```

### Mode 2: `INTERACTIVE` (Hands-On Approval at Script & Stage 4 3D Cast Showcase Gates)

```text
Clone my workflow pack from https://github.com/gad4523-maker/anime-whatif-3d-voidmetric.git
Read SKILL.md completely and run Voidmetric v6.5 in MODE: INTERACTIVE using `cloud-1080p` settings for Look-Check stills (EFFECT_MSAA=2, --gl=swangle, --concurrency=1).

Topic: "What If You Woke Up With [CHARACTER]'s Power?"

Start at Stage 1 & Stage 2:
1. Run the Full-Canon Lore Fact-Checker (Manga/Manhwa/Light Novels + Official Databooks + Canon Anime — exclude filler/fan myths, flag unadapted spoilers) and draft LORE_FACT_SHEET.md + tight 52–62 s (150–175 words) SCRIPT.md with `On-Screen Named Cast Roster`, ready-to-paste Tab 4 prompts (Kokoro/F5-TTS script, 5 MOSS-SFX prompts, 1 ACE-Step 1.5 instrumental BGM prompt), and Adversarial Lore Audit. PAUSE for my approval / optional voiceover.
2. HARD STOP AT STAGE 4: Build 2.5D SVG characters via `puppet2d_core.ts` + locked `puppet2d_mc.ts` (Nano Banana 3 SVG layers or vector fallback) + 3D props on `backSocket`/`handR`/`handL`, render `CastSheet3D` (`f0..f6`), and SHOW ME before proceeding to Stages 5–7.
3. STAGE 5–6 BESPOKE CRAFT: Run `align-voice --script-text SCRIPT.md`, master `-14.5 LUFS` `mix.wav` via `audio_studio.mjs`, build bespoke painted sets, custom lighting, anti-tripod `runCamKeys` + `focusOnPoint`, and sharp Studio Sakuga Cel VFX. Pass `tsc --noEmit`, `check-framing`, `check-camera`, `check-beats`, and verify all Look-Check tiles.
4. STAGE 7 PC EXPORT: Package `episode_<slug>_pc_bundle.zip` via `whatif_cli.py package-pc` for 1-click Tab 4 audio injection + native 2K PC GPU rendering (DO NOT CPU-render in cloud!).
```

### Mode 3: `FAST_REDO` (Re-Direct an Existing Episode Nonstop Into a Fresh PC `.zip`)

```text
Clone my workflow pack from https://github.com/gad4523-maker/anime-whatif-3d-voidmetric.git
Read SKILL.md completely and run Voidmetric v6.5 in MODE: FAST_REDO.
Reuse the uploaded voiceover, script, and existing character assets, rebuild the worlds, custom lighting, custom camera directing (`runCamKeys` + `focusOnPoint`), bespoke acting, and layered Studio Sakuga Cel VFX strictly following v6.5 zero-hardcoding craft, pass `tsc --noEmit`, `check-framing`, `check-camera`, `check-beats`, visually inspect all Look-Check tiles, and package `episode_<slug>_pc_bundle.zip` via `package-pc` + Tab 4 SFX/BGM prompts with ZERO pauses!
```

---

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
