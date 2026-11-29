# Voidmetric `v6.5` — Master Prompt (Gemini Tasks / Codex)

Copy the block below into a **new** Gemini Tasks / Codex task. Fill in the 5 `[BRACKETS]`, attach your files, and send.

**Before you send (on your PC):**
1. Run `Launch_Voidmetric_Studio.bat`, then `Start_Remote_Bridge_ngrok.bat` (Cloudflare quick tunnels are blocked by Google-Agent; ngrok works).
2. Copy the `VOIDMETRIC_PC_URL` + `VOIDMETRIC_PC_TOKEN` it prints into the prompt. Close the bridge window when the run is done.
3. Attach: character `.glb` / `.vrm` files (Hunyuan 3D V3.6 `50k`, rigged via AccuRIG if you want body acting), optional 2D refs, optional voiceover `.wav`.

---

```text
Clone https://github.com/gad4523-maker/anime-whatif-3d-voidmetric.git and read SKILL.md completely. Run Voidmetric v6.5.

MODE: [OVERNIGHT_AUTOPILOT | INTERACTIVE | FAST_REDO]
Topic: "What If You Woke Up With [CHARACTER]'s [POWER / ABILITY]?"
Series / canon source: [ANIME / MANGA TITLE]

VOIDMETRIC_PC_URL=[paste]
VOIDMETRIC_PC_TOKEN=[paste]

STEP 0 — REMOTE PC BRIDGE
Run `python3 scripts/remote_pc_bridge.py ping`.
- If it returns my RTX 4060, use the bridge for pulling local PC files (`pull-list` / `pull` if I referenced a PC path instead of uploading), voiceover, SFX, BGM, and the final 2K render.
- If it fails, say so plainly and fall back to building the `package-pc` .zip for me to render locally. Never fake a remote result. Never print or commit the token.

STAGES 1-7 (follow SKILL.md; do not skip gates for the chosen MODE)
1. Full-canon lore fact-check (manga/novel + official databooks + canon anime; no filler or fan myths; flag unadapted spoilers) -> LORE_FACT_SHEET.md.
2. 52-62 s (150-175 words) SCRIPT.md: hook in 2 s, escalating beats, strong ending line. Include the On-Screen Named Cast Roster with each character's exact 3D source, 5 bespoke SFX prompts, 1 instrumental BGM prompt, and the adversarial lore audit.
3. 3D MODELS (PRIORITY 1): copy every uploaded .glb/.vrm/.vrma into workspace-remotion/public/assets/ and load via loadAnimeGLB / loadVRMCharacter. Never replace an uploaded model with a procedural doll. Only characters whose model/refs I supplied may appear by name (plus locked Channel MC and unnamed extras). If a model is missing, ask me - do not invent one.
4. Stage 4 CAST SHEET: turnaround + face close-up + lineup (f0..f5); self-critique face, grounding at y=0, facing, scale; fix up to 2 iterations. (INTERACTIVE: stop and show me here.)
5. AUDIO via the bridge, one GPU job at a time (HTTP 409 = busy, wait and retry):
   - Narration: `remote_pc_bridge.py audio --engine kokoro` (or f5tts if I supplied a voice reference) -> voice.wav, then run `align-voice` (stable-ts) locally for word timing.
   - SFX: the 5 prompts with `--engine moss-sfx`.
   - BGM: `--engine acestep`, duration to match the script.
   - Master to -14.5 LUFS mix.wav with audio_studio.mjs. If I uploaded a voiceover, use it instead of generating one.
6. CRAFT (zero hardcoding): bespoke painted 3D environments, custom lighting synced with ANIME_LIGHT, anti-tripod camera paths (runCamKeys + focusOnPoint, bokeh, XFADE), character acting via poseBone / setFrame / playVrma / applySubtleIdle (talk = false during narration), bespoke props and VFX true to this anime's world. For unrigged .glb models, say so and use applySubtleIdle + camera work - do not pretend limbs are animated.
7. QA + RENDER: pass tsc --noEmit, check-framing, check-camera, check-beats; inspect all 16 Look-Check tiles; then run `package-pc` and
   `python3 scripts/remote_pc_bridge.py render --zip <bundle>.zip --out-dir projects/<slug>/out`
   to render native 2K 30 fps on my PC and download the MP4, thumbnail and QA sheets. Do NOT CPU-render in the cloud.

RULES
- Autonomous: no pauses except the gates my MODE requires.
- Honesty: report any step that failed or was skipped, and any model, texture or rig problem you noticed. Don't claim a check passed unless you ran it.
- Final message: file paths of the MP4 / thumbnail / QA sheets, the bridge jobs used, and any known issues.
```

---

### Notes
- The bridge only works while your PC, Studio, and the ngrok window are all running. Closing the ngrok window cuts external access immediately.
- Studio must have been restarted after the v6.5 token update; a 404 on `/api/remote/ping` means the old server is still running.
- Desktop-GUI routes (VRoid/Blender/Explorer) are intentionally blocked over the tunnel.
