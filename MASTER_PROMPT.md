# Voidmetric `v6.5` — Master Prompt (Codex / Gemini Tasks, Zero-Bridge High-ROI Flow)

Copy the block below into a **new** Codex or Gemini Tasks conversation. Fill in `[MODE]` and `[CHARACTER]`, attach a voiceover or 2D references if you want (totally optional!), and send.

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
     * `On-Screen Named Cast Roster` (keep visible named cast tightly focused and accurate to canon!)
     * **Explicit Stage 3 Asset Request Checklist (in `MODE: INTERACTIVE`):** before moving to Stage 4, explicitly ask me to confirm spoilers/script AND attach any 2D reference images (or optional `.vrm`/`.glb`) for **every named guest character**, signature weapon/prop, world style, and narration `.wav`/`.mp3` (or confirm sculpting from canon refs + Tab 4 audio later)!
     * Ready-to-copy-paste **Voidmetric Studio Tab 4 Prompts**:
       1) Clean Narrator Script (`Kokoro-82M` or rights-cleared recording — do not use stock `F5-TTS` weights for commercial releases)
       2) 5–8 bespoke `MOSS-SoundEffect-v2.0` SFX prompts (with target cue filenames & timestamps)
       3) 1 bespoke `ACE-Step 1.5 Turbo` instrumental BGM prompt (with BPM & duration)
     * Adversarial Lore Audit `PASS`.

2. STAGE 3–4 — AI-SCULPTED 3D ANIME RIGS FIRST (DO NOT ASK ME FOR HUNYUAN/ACCURIG .GLBs):
   - Use locked Channel MC (`rig3d_mc.ts`) + sculpt canonical 3D anime characters via `rig3d_core.ts` (`buildAnimeHead3D`, `createAnimeFaceController`, `makeAnimeMat` SDF face + Angel Ring hair, `sculptCurveTube` layered hair, `buildHand3D` 5-finger hands, closed-form `applyTwoBoneIK`, `bakeSpringChain`).
   - Only use `loadAnimeGLB` / `loadVRMCharacter` if I explicitly attached a `.glb`/`.vrm` to this message (with outer `delayRender()` preload & `NOINK`).
   - Render Stage 4 `CastSheet3D` (`f0..f5`: turnaround, face close-ups, canon scale lineup vs 1.72m MC) and run autonomous visual self-critique (up to 2 iterations). [If MODE is INTERACTIVE, stop here + after Stage 3 for my approval; if OVERNIGHT_AUTOPILOT or FAST_REDO, proceed nonstop.]

3. STAGE 5 — AUDIO SETUP (FOR 1-CLICK TAB 4 UPGRADE ON MY PC):
   - Copy the planned Twist silence window to audio_cues.json and run check-script against the aligned words and locked plan when available.
   - If I uploaded a voiceover, align it via `align-voice --script-text SCRIPT.md` (`stable-ts`) and `sync-subtitles`.
   - If NO voiceover was uploaded yet: author exact word-timed beats + clean `subtitles_data.ts` & `shots.json`, configure `audio_cues.json` naming all Tab 4 SFX slots + `music.wav`, and synthesize physical Node.js fallback SFX/music via `audio_studio.mjs` so `-14.5 LUFS` `mix.wav` works immediately AND upgrades in 1 click when I inject real AI WAVs in PC Studio Tab 4!

4. STAGE 6 — BESPOKE WORLDS, STUDIO SAKUGA CEL VFX & ANTI-TRIPOD CAMERA (ZERO HARDCODING):
   - Before writing scene or story code, follow the camera and film look guide, lock the shot and beat table in `PLAN.md`, run `check-blueprint`, and run `init-episode --start-production`.
   - Build bespoke painted 3D sets (`makePaintedMat` + `hash01()`), custom lighting (`makeLightPreset` synced to all 5 `ANIME_LIGHT` uniforms), bespoke acting (`talk = false` during off-screen narration!), anti-tripod `runCamKeys` + `focusOnPoint` + `cInf: 10-15` bokeh + `XFADE`.
   - Upgrade visual punch with Studio Sakuga Cel VFX (`vfx3d_core.ts`, `particles3d_core.ts`, `destruct3d_core.ts`, `sakuga_fx.tsx`): layer `createToonVFXMat` (quantized cel bands + sharp ink rim), `createSlashArcMesh`, `createBranchingBoltRig`, `three.quarks` (`trail`/`mesh`/`stretched` + `star`/`toon` sprites), `Voronoi`/`Rapier3D` shatter, `HitStop`, `ImpactFrameCue`, and Kanada speed wedges — zero blurry generic blobs!

5. STAGE 7 — VERIFY & PACKAGE FOR LOCAL 2K PC RENDER:
   - Pass ALL checks: `npx tsc --noEmit`, `check-script --strict`, `check-framing --scene --story-ts ... --plan ...`, `check-camera --story-ts ...`, `check-determinism --story-ts ...`, `check-beats --story-ts ... --shots-json ...`, and inspect all `EpisodeLookCheck3D` tiles (`preview_lookcheck_sheet.jpg`), fixing any flaws (up to 2 iterations).
   - If full release inputs (`voice.wav`, commercial `provenance.json`, `out/hook-review.json`, `--release` lore URLs) are ready, run `seal-episode` then `package-pc`. When delivering from Cloud WITHOUT a full MP4 encode / final PC Tab 4 voiceover (`DO NOT CPU-render the MP4 in cloud!`), write `projects/<slug>/provenance.json` for your assets and export `./episode_<slug>_pc_bundle.zip` via `package-pc --draft` alongside `preview_cast_sheet.jpg`, `preview_lookcheck_sheet.jpg`, and the copy-paste **Tab 4 Voice / MOSS-SFX / ACE-Step BGM prompts**!
```
