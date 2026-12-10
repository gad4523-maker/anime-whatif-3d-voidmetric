# {{EPISODE_TITLE}} — Narration and Retention

Episode slug `{{EPISODE_SLUG}}` · 30 fps · 9:16

Target 150–175 spoken words over 52–62 seconds. Use approximately 3.3–4.1 words per second in voiced runs and budget breath, visual time, and the reveal inside the runtime. The hard limit is 65 seconds.

## Voiceover Script
```text
[Write only the words the narrator will read.]
```

## Beat & Retention Map

Hook word: [One to three contiguous words from the opening consequence]
Twist silence: [start_s..end_s]

| Frame | Sentence | Canon claim or inference | Visible action | Retention purpose |
|---|---|---|---|---|
| [Start frame] | [1-based sentence number] | [C01, E01, or narrative connective with its purpose] | [Observable action the audience can understand with sound off] | [What changes, what question opens, or what pays off] |

- Open on the paradox and its immediate physical consequence in 16 words or fewer. Plan at least two distinct kinetic action frames or cuts in `PLAN.md` within f0–f84. Begin on the image and premise. Skip greetings and stock openers such as “Ever wondered…”.
- Map every spoken sentence to what the audience sees. Add another row when two actions share a sentence. Let a familiar consequence establish the scale, then use the power’s actual rules to change the stakes. Mark genuine changes in the viewer’s question as `Re-hook — ...` roughly every 6–10 seconds.
- Earn the reveal through the mechanic and what the viewer has already seen. Align `Twist silence` to `acts.twist_silence_start_s` and `acts.twist_silence_end_s` in `audio/audio_cues.json`, or the corresponding `acts.silences` window. Give the audience the discovery through action. Skip standalone “Wrong.” reversals.
- Resolve the opening question with a last spoken word that lands on the image. Omit the outro CTA. Update frame estimates after word alignment.

## On-Screen Named Cast Roster

Lock the exact on-screen names and their asset sources before building. Add every visible named character and record who will appear in CastSheet3D. A character mentioned only in narration needs no model. Delete any unused placeholder row.

| Character | Role | Named canon? | 3D model source | Asset status | CastSheet3D frames |
|---|---|---|---|---|---|
| Channel MC | Recurring host | No | `puppet2d_mc.ts` (or Nano Banana 3 `mc_master.svg`) | Locked | `f2`, `f3`, `f6` |
| [Canon character, if shown] | [Role] | Yes | [Nano Banana 3 layered `.svg` + `puppet2d_guest.ts` vector fallback] | [Locked once source is agreed] | `f0`, `f1`, `f4..f6` |

## On-Screen Signature Powers, Props & Visual Mechanics

Lock the canon visual mechanics of EVERY signature power, barrier/domain, transformation, iconic weapon grip, and named environmental prop before Stage 4/6 so VFX never degrades into noisy blobs or primitive stand-in boxes.

| Power / Technique / Prop | Canon visual geometry, optical clarity & materials | Activation gesture / Hand socket (`attachToHand` / `attachThroughGrip`) | Visual reference status |
|---|---|---|---|
| [e.g., Spatial Field / Aura / Weapon Form] | [e.g., crystal-clear interior + sharp glowing spherical/floor rim (`createEnergyShellMesh` with low `interiorAlpha`/`noiseOpacity`), cel blade coating, or multi-part sculpted vehicle/weapon] | [e.g., open `power_palm` emitter -> `snap` / combat finger curl -> `attachThroughGrip` below `guardY` with shot-specific forward `rot`] | [Canon ref verified or user ref requested] |

## Voidmetric v6.5 Local AI Audio Studio Prompts

### A. Bespoke 48 kHz MOSS-SFX Prompts
1. `[episode-specific_file].wav` — [Sound source, timing, texture, perspective and what to keep silent]

### B. Bespoke 48 kHz ACE-Step Instrumental Prompt
- [Episode-specific instruments, dynamics, space and silence around narration and the reveal]

## Stage 3 Gate — User Assets & Visual Reference Request
*(Populate `projects/{{EPISODE_SLUG}}/ref_pack/REFERENCE_REQUEST.md` + paste this itemized ask into chat BEFORE starting Stage 4 sculpting! In `MODE: INTERACTIVE`, ALWAYS wait for the user's reply; in `OVERNIGHT_AUTOPILOT`, pause once at Stage 3 unless user already supplied refs or opted to `"skip refs / use canon defaults"`.)*
- [ ] **Stage 3 `ref_pack/manifest.json` & `landmarks.json` (`check-ref-pack`):** Populate `projects/{{EPISODE_SLUG}}/ref_pack/REFERENCE_REQUEST.md`, `manifest.json`, and `cast/<char_id>/landmarks.json` (`references/REF_PACK_SPEC.md`) separating `link_only`/`private_study` lookdev refs (`approved_media/`) from `bake_allowed`/`release_allowed` files, and mark unshown angles honestly as `inferred` or `unavailable`.
- [ ] **Script & Cast Approval (No Spoiler Ask):** Approve `SCRIPT.md` and `On-Screen Named Cast Roster` (all manga/novel spoilers are ALLOWED by default — never ask about spoilers). In unattended runs without human sign-off, record unresolved gates as explicit `DRAFT` blockers (`never infer approval`).
- [ ] **Named Characters & Outfit/Form Variants (`cast_specs.ts` / `voidmetric_rig_core.ts`):** List every named character + form state from `On-Screen Named Cast Roster` — ask user to attach clean canon 2D study reference screenshots (for exact hair/color/outfit fidelity when coding `CharacterSpec` in `cast_specs.ts` matching `references/artstyle_reference_master.jpg`, ZERO image generators!), OR confirm using documented canon design.
- [ ] **Signature Powers, VFX, Hand-Signs, Weapons & Hero Props:** List EVERY supernatural power/domain/hand-sign (`0` supernatural FX in grounded episodes!) AND every held weapon/prop (`props/<prop_id>/socket.json`) and ask the user to attach 2D reference screenshots/clips OR confirm the canon mechanics locked in `On-Screen Signature Powers, Props & Visual Mechanics`.
- [ ] **World Locations, `3+` Set Zones & Lighting Mood:** List all `3+` Act 1 / Act 2 / Climax environments and ask the user to attach 2D location/color-mood screenshots OR confirm bespoke canon world staging!
- [ ] **Narration Audio:** User attaches rights-cleared `.wav`/`.mp3` narration OR confirms `Kokoro-82M` / PC Tab 4 batch replacement later (record chosen take in `voice/vo_takes.json`; stock noncommercial `F5-TTS` weights are blocked for commercial releases).
