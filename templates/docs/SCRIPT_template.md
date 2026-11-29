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
| Channel MC | Recurring host | No | `rig3d_mc.ts` or supplied `channel_mc.vrm` | Locked | `f2`, `f3`, `f6` |
| [Canon character, if shown] | [Role] | Yes | [Verified visual refs + procedural rig, or user-supplied VRM/GLB] | [Locked once source is agreed] | [Turnaround, face, lineup, hand grips `f6`] |

## On-Screen Signature Powers & Visual Mechanics

Lock the canon visual mechanics of EVERY signature power, domain, transformation, or iconic weapon attack before Stage 4/6 so VFX never degrades into noisy blobs or stand-in boxes.

| Power / Technique | Canon visual geometry, rim & interior transparency | Activation gesture / Hand socket (`attachWeaponGrip` / `attachPalmProp`) | Visual reference status |
|---|---|---|---|
| [e.g., `ROOM` / `Domain` / `K-ROOM`] | [e.g., `createSpatialDomeRig`: crystal-clear interior + sharp luminous cyan spherical rim + floor cut ring; or sleek blade sheath aura] | [e.g., open `power_palm` orb expands outward -> `snap` for Shambles -> `attachWeaponGrip` combat_forward/thrust_aim] | [Canon ref verified or user ref requested] |

## Voidmetric v6.5 Local AI Audio Studio Prompts

### A. Bespoke 48 kHz MOSS-SFX Prompts
1. `[episode-specific_file].wav` — [Sound source, timing, texture, perspective and what to keep silent]

### B. Bespoke 48 kHz ACE-Step Instrumental Prompt
- [Episode-specific instruments, dynamics, space and silence around narration and the reveal]

## Stage 3 Gate — User Assets & Visual Reference Request
*(In `MODE: INTERACTIVE`, explicitly list and ask the user for ALL required references below BEFORE starting Stage 4 sculpting!)*
- [ ] **Spoilers & Script Approval:** Confirm which flagged unadapted manga/novel spoilers to keep vs. omit, and approve `SCRIPT.md`.
- [ ] **Named Character 2D Refs (or Optional `.vrm`/`.glb`):** List every named guest character + outfit/variant from `On-Screen Named Cast Roster` — ask user to attach 2D face/costume screenshots (or confirm canon sculpting via `rig3d_core.ts`).
- [ ] **Signature Powers, Domain (`ROOM`) / VFX & Prop Visual Refs:** List EVERY major ability/effect & held prop (e.g., spatial dome appearance, palm activation, weapon grip stance, vehicle/monster nouns) and ask the user to attach 2D reference screenshots/clips OR confirm the canon mechanics locked in `On-Screen Signature Powers & Visual Mechanics`.
- [ ] **World Locations & Set Zones:** Confirm the distinct set locations across Act 1 / Act 2 / Climax (never a single static plaza across the whole short!).
- [ ] **Narration Audio:** User attaches `.wav`/`.mp3` narration OR confirms `Kokoro-82M` / PC Tab 4 batch replacement later.
