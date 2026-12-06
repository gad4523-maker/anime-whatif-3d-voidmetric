# Voidmetric `v6.5` — Master Prompt (Codex / Gemini Tasks, Zero-Bridge High-ROI Flow)

Copy the block below into a **new** Codex or Gemini Tasks conversation. Fill in `[MODE]` and `[CHARACTER]`, attach any upfront reference images or voiceover (or wait for the agent's Stage 3 `REFERENCE_REQUEST.md` checklist), and send.

**Your simple 2-step workflow:**
1. **In Codex / Gemini Tasks:** Paste this prompt -> it runs full-canon research, builds AI-sculpted 3D anime characters (full limbs, IK, spring cloth/hair, 10 live expressions!), bespoke worlds, Studio Sakuga Cel VFX, camera pacing, subtitles, and fallback physical audio -> hands you **`episode_<slug>_pc_bundle.zip`** + copy-paste **Voice / SFX / BGM prompts**.
2. **On Your PC (`Voidmetric PC Render Studio v6.5`, `http://127.0.0.1:7860`):**
   - Drop the `.zip` into **Tab 1 (`Render Studio`)**
   - Generate voice (`Kokoro-82M`), SFX (`MOSS-SFX`), and music (`ACE-Step 1.5`) in **Tab 4 (`Local AI Audio`)** -> click **Inject into Episode** & re-master `-14.5 LUFS` (auto-updates provenance & re-seals sealed bundles!)
   - Click **Start PC Render** -> native **2K (`1440×2560`, 30 fps)** MP4 on your RTX 4060!

---

```text
Clone https://github.com/gad4523-maker/anime-whatif-3d-voidmetric.git and read SKILL.md completely. Run Voidmetric v6.5 (`cloud-1080p` Look-Check settings: EFFECT_MSAA=2, --gl=swangle, --concurrency=1).

MODE: [OVERNIGHT_AUTOPILOT | INTERACTIVE | FAST_REDO]
Topic: "What If You Woke Up With [CHARACTER]'s [POWER / ABILITY]?"
Series / canon source: [ANIME / MANGA TITLE]

HIGH-ROI WORKFLOW RULES (STRICT)
1. STAGES 1-2 — FULL-CANON LORE CHECK & 52-62 s VIRAL SCRIPT:
   - Follow references/LORE_SCRIPT_PACING_GUIDE.md. Fact-check Manga/Novel + Official Databooks + Canon Anime (exclude filler & fan myths; flag unadapted spoilers) -> LORE_FACT_SHEET.md.
   - Trace exact spoken clauses to primary evidence and run check-script --strict with SCRIPT.md and LORE_FACT_SHEET.md before production.
   - Write a 52–62s (150–175 word) script. Open with a power-specific paradox in 16 words or fewer and two distinct visual changes by f84. Map every sentence to visible action and earn the final payoff through the canon mechanic.
   - Include:
     * `On-Screen Named Cast Roster` + **`On-Screen Signature Powers, Props & Visual Mechanics`** (lock exact canon visual appearance, materials, optical clarity, hand socket orientation, and key environmental nouns of EVERY signature ability/domain/weapon/prop!)
     * **Explicit Stage 3 Visual Reference & `ref_pack/` Gate:** Populate `projects/<slug>/ref_pack/REFERENCE_REQUEST.md`, `manifest.json`, and `cast/<char_id>/landmarks.json` (`references/REF_PACK_SPEC.md`), separating `link_only`/`private_study` research from `bake_allowed`/`release_allowed` files and labeling unshown angles as `inferred`/`unavailable` (`check-ref-pack --manifest ...`). BEFORE starting Stage 4 sculpting, ALWAYS present the itemized request asking me for: (a) **Every Named Character & Outfit/Form Variant at 4 angles** (Front, 3/4, 90° Side Profile jaw/nose/neck, Back hair/outfit — or cleared `.vrm`/`.glb`), (b) **Signature Powers/VFX/Hand-Signs**, (c) **Held Weapons & Hero Props**, (d) **All `3+` Set Environments & Lighting Mood**, and (e) **Voiceover Audio** + spoiler sign-off. In `MODE: INTERACTIVE`, STOP at Stage 3 until I reply; in `MODE: OVERNIGHT_AUTOPILOT`, pause once at Stage 3 to ask unless I already attached refs or explicitly stated `"skip refs / use canon defaults"` (carrying unresolved commercial gates forward as `DRAFT` blockers).
     * Ready-to-copy-paste **Voidmetric Studio Tab 4 Prompts**:
       1) Clean Narrator Script (`Kokoro-82M` or rights-cleared recording — NEVER stock noncommercial `F5-TTS` weights in commercial releases; record chosen take in `voice/vo_takes.json`)
       2) 5–8 bespoke `MOSS-SoundEffect-v2.0` SFX prompts (with target cue filenames & timestamps)
       3) 1 bespoke `ACE-Step 1.5 Turbo` instrumental BGM prompt (with BPM & duration)
     * Adversarial Lore Audit `PASS` (0 supernatural effects in grounded episodes).

2. STAGE 3–4 — HERO FIDELITY, STEPPED SAKUGA & VERIFIED HAND SOCKETS:
   - Use locked Channel MC (`rig3d_mc.ts`) + sculpt canonical 3D anime characters via `rig3d_core.ts` (`buildAnimeHead3D` customized per character's jaw/chin/cheek/forehead proportions from `ref_pack/`, `buildAnimeNeck3D` for zero profile neck gap, per-character eye/brow layout in `createAnimeFaceController`, 3D head-local SDF `makeAnimeMat`, `CHAR_LIGHT_CAMERA_BIAS`, `sculptHairRibbon`, `buildHand3D`, `applyTwoBoneIK`, `bakeSpringChain`). Step pose timing selectively (`stepPoseFrame` / `evaluateSteppedTracks` in `anim3d_core.ts`) — NEVER step camera, focus, captions, or audio.
   - Use original/cleared Blender hero props or cleared VRM 1.0 meshes ONLY for hero close-ups when they beat procedural quality under the same lens/lighting/expressions (`delayRender()` + `NOINK`); keep backgrounds lightweight. NEVER project `link_only` or `private_study` references in Texture Baker.
   - Socket ALL held weapons via `attachThroughGrip(hand, prop, { gripY, guardY, rot })` and handheld orbs/relics inside `hand.root` via `attachToHand(hand, prop, { pos, rot })` — and declare `GRIP_LEDGER` (explicit contact `[a..b)` intervals or `owner: "none"`) + solve dynamic contacts via `makeGripMatrix` + `solveGripTransform` + `evaluateGripContact` (`props3d_core.ts`, registered in `world.framingBindings(...).grips` for fail-closed `check-grips --require-grips`). Zero guessed world floats in `cast.ts`.
   - Render Stage 4 `CastSheet3D` (`f0..f6`: turnaround, front/3-4/profile face close-ups checking zero floating neck gap + character-accurate jaw/chin/eye proportions, 1.74m MC scale lineup, AND `f6` tight grip crop) and run graybox `EpisodeOpeningStrip3D` (`f0..f84`) before polish. [If MODE is INTERACTIVE, wait for approval; stop after 2 failed fix passes and report blockers.]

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
