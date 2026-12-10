# Voidmetric `v8.3` — Master Prompt (Codex / Gemini Tasks, Zero-Bridge High-ROI Flow)

Copy the block below into a **new** Codex or Gemini Tasks conversation. Fill in `[MODE]` and `[CHARACTER]`, attach any upfront study reference images or voiceover (or wait for the agent's Stage 3 `REFERENCE_REQUEST.md` checklist), and send.

**Your simple 2-step workflow:**
1. **In Codex / Gemini Tasks:** Paste this prompt -> it runs full-canon research, builds **100% pure code-drawn multi-angle characters** (`voidmetric_rig_core.ts`, matching `references/artstyle_reference_master.jpg`, zero image generators!), **original Shinkai/MAPPA anime 3D worlds** (`world_kit_core.ts`), Studio Sakuga Cel VFX, fast-cut `1.6–2.0 s` camera pacing, in-world explainer boards, subtitles, and fallback physical audio -> hands you **`episode_<slug>_pc_bundle.zip`** + copy-paste **Voice / SFX / BGM prompts**.
2. **On Your PC (`Voidmetric PC Render Studio v8.3`, `http://127.0.0.1:7860`):**
   - Drop the `.zip` into **Tab 1 (`Render Studio`)**
   - Generate voice (`Kokoro-82M`), SFX (`MOSS-SFX`), and music (`ACE-Step 1.5`) in **Tab 4 (`Local AI Audio`)** -> click **Inject into Episode** & re-master `-14.5 LUFS` (auto-updates provenance & re-seals sealed bundles!)
   - Click **Start PC Render** -> native **2K (`1440×2560`, 30 fps)** MP4 on your RTX 4060!

---

```text
Clone https://github.com/gad4523-maker/anime-whatif-3d-voidmetric.git and read SKILL.md completely. Run Voidmetric v8.3 (`cloud-1080p` Look-Check settings: EFFECT_MSAA=2, --gl=swangle, --concurrency=1).

MODE: [OVERNIGHT_AUTOPILOT | INTERACTIVE | FAST_REDO]
Topic: "What If You Woke Up With [CHARACTER]'s [POWER / ABILITY]?"
Series / canon source: [ANIME / MANGA TITLE]

HIGH-ROI WORKFLOW RULES (STRICT)
1. STAGES 1-2 — FULL-CANON LORE CHECK & 52-62 s VIRAL SCRIPT:
   - Follow references/LORE_SCRIPT_PACING_GUIDE.md. Fact-check full up-to-date Manga/Novel + Official Databooks + Canon Anime (exclude filler & fan myths; **all manga/novel spoilers are ALLOWED by default — NEVER ask about spoilers**) -> LORE_FACT_SHEET.md.
   - Trace exact spoken clauses to primary evidence and run check-script --strict with SCRIPT.md and LORE_FACT_SHEET.md before production.
   - Write a 52–62s (150–175 word) script. Open with a power-specific paradox in 16 words or fewer and two distinct visual changes by f84. Map every sentence to visible action and earn the final payoff through the canon mechanic.
   - Include:
     * `On-Screen Named Cast Roster` + **`On-Screen Signature Powers, Props & Visual Mechanics`** (lock exact canon visual appearance, materials, optical clarity, hand socket orientation, and key environmental nouns of EVERY signature ability/domain/weapon/prop!)
     * **Explicit Stage 3 Visual Reference & `ref_pack/` Gate:** Populate `projects/<slug>/ref_pack/REFERENCE_REQUEST.md`, `manifest.json`, and `cast/<char_id>/landmarks.json` (`references/REF_PACK_SPEC.md`), separating `link_only`/`private_study` research from `bake_allowed`/`release_allowed` files (`check-ref-pack --manifest ...`). BEFORE starting Stage 4, ALWAYS present the itemized request asking me for: (a) **Study References for Every Named Character & Outfit/Form Variant** (drawn 100% in code via `voidmetric_rig_core.ts` matching `references/artstyle_reference_master.jpg`), (b) **Signature Powers/VFX/Hand-Signs**, (c) **Held 3D Weapons & Hero Props**, (d) **All `3+` Anime Set Environments & Lighting Mood**, and (e) **Voiceover Audio** (NEVER ask about manga/novel spoilers — full canon spoilers are always allowed!). In `MODE: INTERACTIVE`, STOP at Stage 3 until I reply; in `MODE: OVERNIGHT_AUTOPILOT`, pause once at Stage 3 to ask unless I already attached refs or explicitly stated `"skip refs / use canon defaults"` (carrying unresolved commercial gates forward as `DRAFT` blockers).
     * Ready-to-copy-paste **Voidmetric Studio Tab 4 Prompts**:
       1) Clean Narrator Script (`Kokoro-82M` or rights-cleared recording — NEVER stock noncommercial `F5-TTS` weights in commercial releases; record chosen take in `voice/vo_takes.json`)
       2) 5–8 bespoke `MOSS-SoundEffect-v2.0` SFX prompts (with target cue filenames & timestamps)
       3) 1 bespoke `ACE-Step 1.5 Turbo` instrumental BGM prompt (with BPM & duration)
     * Adversarial Lore Audit `PASS` (0 supernatural effects in grounded episodes).

2. STAGE 3–4 — PURE CODE-DRAWN VERSATILE MULTI-ANGLE ANIME RIGS (`voidmetric_rig_core.ts`) + PAINTED 3D WORLD KIT (`world_kit_core.ts`):
   - **5 Mandatory v8.0 Character & World Rules (ZERO EXCEPTIONS):**
     (a) **Pure Code-Drawn Original Channel Artstyle (`references/artstyle_reference_master.jpg`, ZERO Image Generators!):** Author EVERY named character, crowd bystander, and monster as a declarative `CharacterSpec` in `voidmetric_rig_core.ts` matching [`references/artstyle_reference_master.jpg`](references/artstyle_reference_master.jpg) & [`references/voidmetric_v8_1_artstyle_proof.png`](references/voidmetric_v8_1_artstyle_proof.png): bold uniform `#0d0c12` black ink outlines, crisp flat cel fills (no muddy radial gradients!), `angular_mahoraga` V-chin default (or `oval`/`monster_horned`/`curse_skull` per character), layered back-hair tufts, almond anime eyes with catchlight dot + crisp L-nose, boxy patterned torso (`drawStar5`, straps, hoodies, armor), color-blocked filled sleeves, iconic round ball-ring hands (`ball` default + `fist`/`claw`), vertical filled trousers, and scalloped spurred or cuffed boots — NEVER copied wire-stickmen and NEVER AI-generated sliced PNGs! Use `drawExtraHead` / `drawExtraTorso` for iconic emblems, scars, or curse marks.
     (b) **Multi-Angle Front + True Side-Profile Planted IK (`drawCharacterFront` + `drawCharacterSide`):** Every sprint/walk/side-punch shot MUST use `drawCharacterSide` with planted 2-bone IK stride (zero foot-sliding!) and bespoke story poses (`stand`, `walk`, `sprint`, `panicSprint`, `sit`, `stomp`, `panic`, `pushup`, `reach`, `leap`, `punch`, `guard`).
     (c) **Micro-Acting Timing (`lidAt` + `strikeK` + `reactAt`):** Use `lidAt(f, seed, swaps)` for **4-frame shaped blinks** (`half -> shut -> shut -> half` + blink covering every expression swap, disabled on *"don't even blink"* beats), `strikeK(f, hitF)` for **4f wind-up -> 6f held coil -> 1-frame snap strikes**, and `reactAt(wordF)` so every hit/expression lands `0–3` frames BEFORE its spoken word!
     (d) **Multi-Character Crowd Pooling (`VoidmetricStage`) & Original Shinkai/MAPPA Anime 3D Worlds (`paint3d_core.ts`, `world_kit_core.ts`):** Stage unlimited characters/crowds via `this.stage.render(...)`. Match [`references/voidmetric_v8_2_anime_worlds_proof.png`](references/voidmetric_v8_2_anime_worlds_proof.png) — NEVER build flat grey boxes OR generic European storybook cottages (unless canon is medieval Europe). Build all 3+ set zones using `ANIME_LOOKS` (`anime_day`, `anime_sunset`, `anime_night`, `anime_domain`), 3-tone hard-cel clouds (`animeCloudHD`), modern Japanese concrete towers (`addAnimeTower`), sakura/emerald/pine trees (`addAnimeTree`), utility poles (`addUtilityPole`), vending machines (`createVendingMachine3D`), Torii gates (`addToriiGate`), HDR neon signs (`createAnimeNeonSign3D`), anime roads/sidewalks/tatami/craters, AND **unlit `NOINK` physical 3D in-world explainer boards** (`createExplainerBoard3D`, `createRetroTV3D`, `createStoreSign3D`)!
     (e) **Fast-Cut Pacing + 3D Signature Props:** Target **~1 fresh cut or `dollyPush(..., pushK(...))` push every `1.6–2.0 s`** (`25–35+` framings), 7-frame 15 Hz `KICKS`, flash-forward hook + 4-frame white flash, a **held 1-second comic/hype shock payoff**, and real 3D signature props (`props3d_core.ts`, `check-grips --require-grips`) when canon weapons/artifacts are held.
   - Render Stage 4 `CastSheet3D` (`f0..f6`: front/side/action/expression/monster versatility sheet) + graybox `EpisodeOpeningStrip3D` (`f0..f84`) before polish. [If MODE is INTERACTIVE, wait for approval; stop after 2 failed fix passes and report blockers.]

3. STAGE 5 — AUDIO SETUP (FOR 1-CLICK TAB 4 UPGRADE ON MY PC):
   - Copy the planned Twist silence window to `audio_cues.json`, run `check-script --strict`, and log selected takes in `voice/vo_takes.json` (hashed into `mastering.json`). Whenever VO changes, re-align words (`align-voice --script-text SCRIPT.md`) and re-run `sync-subtitles`, `check-beats`, and `replace-narration`.
   - If NO voiceover was uploaded yet: author exact word-timed beats + clean `subtitles_data.ts` & `shots.json`, configure `audio_cues.json`, and synthesize physical Node.js fallback SFX/music via `audio_studio.mjs` (`-14.5 LUFS`).

4. STAGE 6 — BESPOKE MULTI-ZONE WORLDS, REPRODUCIBLE EVALUATION & ANTI-TRIPOD CAMERA (ZERO HARDCODING):
   - Lock `PLAN.md` -> `check-blueprint` -> `init-episode --start-production`. (When updating existing workspaces, run `upgrade-engine --dry-run` first so authored episode files stay untouched.)
   - Author **3+ distinct set zones** matching `SCRIPT.md`, custom `makeLightPreset`, all 5 `ANIME_LIGHT` uniforms, multi-angle `runCamKeys` (`azimuth_span >= 42°`), `cInf: 10-15` with `focusOnPoint`, pure-primitive VFX in `world.vfxRoot`, seed-stable RNG (`hash01` — NEVER `Math.random()` or wall-clock state), and explicit `GRIP_LEDGER`.

5. STAGE 7 — FAIL-CLOSED GATES, INDEPENDENT REVIEW & VRAM-SAFE DELIVERY:
   - Pass ALL automated gates (`0` waivers): `npx tsc --noEmit`, `check-script --strict`, `check-ref-pack`, `check-blueprint`, `check-framing --scene --story-ts ... --plan ...`, `check-grips --require-grips --story-ts ... --remotion-root ...`, `check-camera --story-ts ...`, `check-determinism --story-ts ...`, and `check-beats --story-ts ... --shots-json ...`.
   - Render `EpisodeCastSheet3D` (`f0..f6`), `EpisodeOpeningStrip3D` (`f0..f84`), `EpisodeVfxCompare3D`, `EpisodeLookCheck3D` (`<= 16` tiles/sheet), and full-size face/hand/prop + `f-1/f/f+1` crop strips (`check-grips --export-crops-dir`) for an **independent Reviewer** running [`REVIEWER_PROMPT.md`](REVIEWER_PROMPT.md) (`out/reviewer-verdict.json`, `check-reviewer` — Builder MUST NOT self-approve; 2 failed fix passes -> stop and report blockers; if independent review or local PC 2K render is unavailable, deliver as labeled `DRAFT` via `package-pc --draft`).
   - Run RTX PC GPU workloads serially (`GPU_JOB_LOCK`, `<= 6.5 GiB` peak VRAM on 8 GB RTX 4060, `check-worker-parity` at `--concurrency 1` vs production workers, stepping down workers `4 -> 2 -> 1` before changing look, never substituting a cloud CPU MP4 for the native 2K master). Note `seal-episode` produces `seal_scope: "input_sealed"`; `release_approved: true` requires a passing `qa-audit --require-reviewer`.
```
