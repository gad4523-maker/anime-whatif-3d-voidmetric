# Voidmetric `v6.5` — Master Prompt (Codex / Gemini Tasks, Zero-Bridge High-ROI Flow)

Read [Production Workflow](references/PRODUCTION_WORKFLOW.md) first for the eight standing rules, real graybox/animatic evidence, independent review and private handoff. It supersedes older autonomous or release shortcuts.

Copy the block below into a **new** Codex or Gemini Tasks conversation. Fill in `[MODE]` and `[CHARACTER]`, attach a voiceover or 2D references if you want (totally optional!), and send.

**Your simple 2-step workflow:**
1. **In Codex / Gemini Tasks:** Paste this prompt -> it runs full-canon research, builds AI-sculpted 3D anime characters (full limbs, IK, spring cloth/hair, 10 live expressions!), bespoke worlds, Studio Sakuga Cel VFX, camera pacing, subtitles, and fallback physical audio -> hands you **`episode_<slug>_pc_bundle.zip`** + copy-paste **Voice / SFX / BGM prompts**.
2. **On Your PC (`Voidmetric PC Render Studio v6.5`, `http://127.0.0.1:7860`):**
   - Drop the `.zip` into **Tab 1 (`Render Studio`)**
   - Generate voice (`Kokoro-82M`), SFX (`MOSS-SFX`), and music (`ACE-Step 1.5`) in **Tab 4 (`Local AI Audio`)** -> click **Inject into Episode** & re-master `-14.5 LUFS` (auto-updates provenance & re-seals sealed bundles!)
   - Click **Start PC Render** -> native **2K (`1440×2560`, 30 fps)** MP4 on your RTX 4060!

---

```text
Use the approved checkout. Read AGENTS.md, references/PRODUCTION_WORKFLOW.md and SKILL.md. Run Voidmetric v6.5 (`cloud-1080p` Look-Check settings: EFFECT_MSAA=2, --gl=swangle, --concurrency=1).

MODE: [OVERNIGHT_AUTOPILOT | INTERACTIVE | FAST_REDO]
Topic: "What If You Woke Up With [CHARACTER]'s [POWER / ABILITY]?"
Series / canon source: [ANIME / MANGA TITLE]

HIGH-ROI WORKFLOW RULES (STRICT)
1. STAGES 1-2 — FULL-CANON LORE CHECK & 52-62 s VIRAL SCRIPT:
   - Follow references/LORE_SCRIPT_PACING_GUIDE.md. Fact-check Manga/Novel + Official Databooks + Canon Anime (exclude filler & fan myths; flag unadapted spoilers) -> LORE_FACT_SHEET.md.
   - Trace exact spoken clauses to primary evidence and run check-script --strict with SCRIPT.md and LORE_FACT_SHEET.md before production.
   - Complete the Stage 3 ref_pack (including source locators and rights) and production contract, keeping inferred views and review-only material separate from bake inputs.
   - Write a 52–62s (150–175 word) script. Open with a power-specific paradox in 16 words or fewer and two distinct visual changes by f84. Map every sentence to visible action and earn the final payoff through the canon mechanic.
   - Include:
     * `On-Screen Named Cast Roster` + **`On-Screen Signature Powers, Props & Visual Mechanics`** (lock exact canon visual appearance, materials, optical clarity, hand socket orientation, and key environmental nouns of EVERY signature ability/domain/weapon/prop!)
     * **Explicit Stage 3 Asset Request Checklist (in `MODE: INTERACTIVE`):** before moving to Stage 4, explicitly ask me to confirm spoilers/script AND attach any 2D reference images (or optional `.vrm`/`.glb`) for **every named guest character**, **every signature power, barrier/domain, and handheld weapon stance**, major concrete script props/set locations, and narration `.wav`/`.mp3` (or confirm sculpting/building from canon refs + Tab 4 audio later)!
     * Ready-to-copy-paste **Voidmetric Studio Tab 4 Prompts**:
       1) Clean Narrator Script (`Kokoro-82M` or rights-cleared recording — do not use stock `F5-TTS` weights for commercial releases)
       2) 5–8 bespoke `MOSS-SoundEffect-v2.0` SFX prompts (with target cue filenames & timestamps)
       3) 1 bespoke `ACE-Step 1.5 Turbo` instrumental BGM prompt (with BPM & duration)
     * Adversarial Lore Audit `PASS`.

2. STAGE 3–4 — AI-SCULPTED 3D ANIME RIGS & VERIFIED HAND SOCKETS FIRST (DO NOT ASK ME FOR HUNYUAN/ACCURIG .GLBs):
   - Use locked Channel MC (`rig3d_mc.ts`) + sculpt canonical 3D anime characters via `rig3d_core.ts` (`buildAnimeHead3D`, `createAnimeFaceController`, `makeAnimeMat` SDF face + Angel Ring hair, `sculptHairRibbon`, `buildHand3D` 5-finger hands, closed-form `applyTwoBoneIK`, `bakeSpringChain`).
   - Socket ALL held weapons via `attachThroughGrip(hand, prop, { gripY, guardY, rot })` and handheld orbs/relics inside `hand.root` via `attachToHand(hand, prop, { pos, rot })` — or solve dynamic contacts/ownership (`"hand"`/`"world"`) via `makeGripMatrix` + `solveGripTransform` + `evaluateGripContact` (`props3d_core.ts`, registered in `world.framingBindings(...).grips` for `check-grips`) — ZERO guessed world-space chest/air floats in `cast.ts`!
   - Use `loadAnimeGLB` / `loadVRMCharacter` only for approved, rights-cleared and pinned inputs (with outer `delayRender()` preload & `NOINK`). Preserve locked MC identity and retain the source/hash.
   - Render all seven CastSheet3D plates (f0..f6), with full-size face/hand/prop crops and real graybox playback for the opening and hardest contact. In INTERACTIVE stop after Stages 3 and 4. Never treat unattended or FAST_REDO as authorization. No independent Reviewer verdict means DRAFT only.

3. STAGE 5 — AUDIO SETUP (FOR 1-CLICK TAB 4 UPGRADE ON MY PC):
   - Copy the planned Twist silence window to audio_cues.json and run check-script against the aligned words and locked plan when available.
   - If I uploaded a voiceover, align it via `align-voice --script-text SCRIPT.md` (`stable-ts`) and `sync-subtitles`.
   - If NO voiceover was uploaded yet: author exact word-timed beats + clean `subtitles_data.ts` & `shots.json`, configure `audio_cues.json` naming all Tab 4 SFX slots + `music.wav`, and synthesize physical Node.js fallback SFX/music via `audio_studio.mjs` so `-14.5 LUFS` `mix.wav` works immediately AND upgrades in 1 click when I inject real AI WAVs in PC Studio Tab 4!

4. STAGE 6 — BESPOKE MULTI-ZONE WORLDS, PURE-PRIMITIVE CANON VFX & ANTI-TRIPOD CAMERA (ZERO HARDCODING):
   - First render and review a full low-res animatic with guide/final VO; choose purposeful holds and camera moves according to visible story changes, not motion alone.
   - Before writing scene or story code, follow the camera and film look guide, lock the shot and beat table in `PLAN.md`, run `check-blueprint`, and run `init-episode --start-production`.
   - Build **3+ distinct set zones** matching `SCRIPT.md` (`makePaintedMat` + `hash01()`, bespoke multi-part 3D props for EVERY concrete noun in `SCRIPT.md` — ZERO cube stand-ins or 1-plaza loops!), custom lighting (`makeLightPreset` synced to all 5 `ANIME_LIGHT` uniforms), bespoke non-repetitive acting (`talk = false` during off-screen narration!), and varied multi-angle `runCamKeys` (`azimuth_span >= 42°` or distinct set zones `>= 2.8m`, `focusOnPoint` + `cInf: 10-15` bokeh + `XFADE`), placing all active handheld/hero props inside `FRAMING_TARGETS`.
   - Author accurate canon VFX (`vfx3d_core.ts`, `particles3d_core.ts`, `destruct3d_core.ts`, `sakuga_fx.tsx`) inside `world.vfxRoot` purely from low-level primitives: configure `createEnergyShellMesh` with low `interiorAlpha` (`0.00–0.04`), low `noiseOpacity` (`0.04–0.12`), high `rimPower` (`3.0–5.0`), and `doubleSide: true` whenever characters stay inside translucent barriers/domes (NEVER murky spheres obscuring faces!), author bespoke `createCustomVFXMat` rims/sheaths on `hand`/`weapon` sockets, `createSlashArcMesh`, slender `createBranchingBoltRig` (`radius: 0.012-0.018`), `three.quarks`, `Voronoi`/`Rapier3D`, `HitStop`, `ImpactFrameCue`, and Kanada speed wedges!

5. STAGE 7 — MANDATORY FULL-EPISODE TEST SUITE & VISUAL AUDIT BEFORE PACKAGING:
   - Pass ALL automated gates (`0` waivers): `npx tsc --noEmit`, `check-script --strict`, `check-blueprint`, `check-framing --scene --story-ts ... --plan ...`, `check-grips --story-ts ... --remotion-root ...`, `check-camera --story-ts ...`, `check-determinism --story-ts ...`, `check-beats --story-ts ... --shots-json ...`.
   - Render `EpisodeCastSheet3D` (`f0..f6` including tight `f6` grip crop), `EpisodeOpeningStrip3D` (`f0..f84`), `EpisodeVfxCompare3D` (paired VFX-ON vs VFX-OFF barrier clarity check), AND EVERY `EpisodeLookCheck3D` sample (automatically covering shot boundaries AND all `VISUAL_BEATS` frames across every shot!) into readable montage sheets (`<= 16` tiles/sheet) and visually inspect EVERY tile for: (a) hand grips below guards + outward tip direction + zero floating world props, (b) canon ability/domain optical clarity & accuracy, (c) bespoke sculpted props for every spoken script noun + `3+` distinct set zones, (d) varied shot poses + `talk = false` off-screen lip-sync, (e) zero frame-0 blanks, ghost T-pose lines, edge clipping, or soft focus. Fix EVERY defect and re-render `LookCheck3D` BEFORE packaging!
   - If full production input evidence passes `check-production` and all seal prerequisites, run `seal-episode` then `package-pc`. A sealed ZIP freezes inputs, not final approval. After the native master is reviewed independently, re-run `qa-audit` for that exact video and verdict. When delivering from Cloud WITHOUT a full MP4 encode / final PC Tab 4 voiceover (`DO NOT CPU-render the MP4 in cloud!`), write `projects/<slug>/provenance.json` for your assets and export `./episode_<slug>_pc_bundle.zip` via `package-pc --draft` alongside `preview_cast_sheet.jpg`, `preview_lookcheck_sheet*.jpg`, and the copy-paste **Tab 4 Voice / MOSS-SFX / ACE-Step BGM prompts**!
```
