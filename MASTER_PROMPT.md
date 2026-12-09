# Voidmetric `v6.5` — Master Prompt (Codex / Gemini Tasks, Zero-Bridge High-ROI Flow)

Copy the block below into a **new** Codex or Gemini Tasks conversation. Fill in `[MODE]` and `[CHARACTER]`, attach any upfront reference images or voiceover (or wait for the agent's Stage 3 `REFERENCE_REQUEST.md` checklist), and send.

**Your simple 2-step workflow:**
1. **In Codex / Gemini Tasks:** Paste this prompt -> it runs full-canon research, builds viral Mahoraga-style 2.5D layered SVG characters (unbroken GPU-bendable elbows & knees, separate hands, 100% code-driven live expressions!), real 3D signature props, bespoke worlds, Studio Sakuga Cel VFX, camera pacing, subtitles, and fallback physical audio -> hands you **`episode_<slug>_pc_bundle.zip`** + copy-paste **Voice / SFX / BGM prompts**.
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
     * **Explicit Stage 3 Visual Reference & `ref_pack/` Gate:** Populate `projects/<slug>/ref_pack/REFERENCE_REQUEST.md`, `manifest.json`, and `cast/<char_id>/landmarks.json` (`references/REF_PACK_SPEC.md`), separating `link_only`/`private_study` research from `bake_allowed`/`release_allowed` files (`check-ref-pack --manifest ...`). BEFORE starting Stage 4, ALWAYS present the itemized request asking me for: (a) **Every Named Character & Outfit/Form Variant** (Google Flow **Nano Banana 3 SVG Editor** layered `.svg` exports OR 2D reference images to convert into SVG layers), (b) **Signature Powers/VFX/Hand-Signs**, (c) **Held 3D Weapons & Hero Props**, (d) **All `3+` Set Environments & Lighting Mood**, and (e) **Voiceover Audio** + spoiler sign-off. In `MODE: INTERACTIVE`, STOP at Stage 3 until I reply; in `MODE: OVERNIGHT_AUTOPILOT`, pause once at Stage 3 to ask unless I already attached refs or explicitly stated `"skip refs / use canon defaults"` (carrying unresolved commercial gates forward as `DRAFT` blockers).
     * Ready-to-copy-paste **Voidmetric Studio Tab 4 Prompts**:
       1) Clean Narrator Script (`Kokoro-82M` or rights-cleared recording — NEVER stock noncommercial `F5-TTS` weights in commercial releases; record chosen take in `voice/vo_takes.json`)
       2) 5–8 bespoke `MOSS-SoundEffect-v2.0` SFX prompts (with target cue filenames & timestamps)
       3) 1 bespoke `ACE-Step 1.5 Turbo` instrumental BGM prompt (with BPM & duration)
     * Adversarial Lore Audit `PASS` (0 supernatural effects in grounded episodes).

2. STAGE 3–4 — UNBROKEN GPU-BENDABLE 2.5D SVG PUPPETS + SEPARATE HANDS + 100% CODE-DRIVEN FACES + 3D PROPS:
   - **5 Mandatory 2.5D Puppet Rules (ZERO EXCEPTIONS):**
     (a) **Mahoraga 700K Stickman-Cartoon Style** by default (thick uniform `#111018` black ink, flat cel colors, oversized geometric head, boxy rounded-rect torso, slim A-pose tube arms with wide pure-white armpit gaps & ball hands, straight stick legs with clear crotch gap, pure `#FFFFFF` background).
     (b) **ONE Base Image ONLY — NEVER generate AI expression images!** Expressions (`neutral`, `deadpan`, `smirk`, `grin`, `serious`, `intense`, `shout`, `shock`, `wince`, `smug_closed`), auto-blink, live `talk` lip-sync, sweat drops, and animated power-eye effects (`dark_determination`, `serious_shadow`, `glow`) are 100% Canvas2D code (`drawProceduralFaceCanvas`).
     (c) **Unbroken GPU-Bendable Limbs + Separate Hands Mandatory (NEVER break/cut arms at elbows or legs at knees!):** Run `whatif_cli.py forge-puppet-svg --input base.png --out-svg public/assets/characters/<char_id>/guest_master.svg --debug-png ...` (emitting unbroken `leg_R/L` with `data-knee-x/y`, unbroken `arm_R/L` with `data-elbow-x/y` + `data-hand-x/y`, separate `hand_R/L`, `torso`, optional `cloak_back`, `head` with `data-code-face="1"`). `puppet2d_core.ts` bends `arm_R/L` & `leg_R/L` smoothly on the GPU vertex shader driven by `joints.elbowR/L` & `joints.kneeR/L` while keeping separate `hand_R/L` locked to the bent wrists!
     (d) **Seamless Ball-Joints & Fail-Closed Gate:** Run `whatif_cli.py check-puppet-svg --svg public/assets/characters/<char_id>/guest_master.svg` (MUST PASS all 8 core layers + elbow/knee bend metadata + `data-code-face="1"` + monotonic pivot ordering!) AND visually inspect `--debug-png` to confirm spotless blanked faceplate, clean torso corners (zero shoulder D-arc), and accurate shoulder/elbow/wrist/hip/knee pivots!
     (e) **Locked MC + 3D Signature Props:** Keep Channel MC locked (`puppet2d_mc.ts`). Build real 3D signature props (`props3d_core.ts`, `asset3d.ts`, `anime_mat_core.ts`) on layer `NOINK` socketed to `puppet.joints.backSocket` or separate `handR`/`handL` (`attachThroughGrip` / `attachToHand` + `check-grips --require-grips`). Zero procedural 3D humanoids!
   - Render Stage 4 `CastSheet3D` (`f0..f6`: turnaround/flipped/desaturated showcase, extreme face close-ups, locked MC showcase, canon scale lineup, 8 expressions `f4..f5`, AND `f6` hand/back prop socket check) + graybox `EpisodeOpeningStrip3D` (`f0..f84`) before polish. [If MODE is INTERACTIVE, wait for approval; stop after 2 failed fix passes and report blockers.]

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
