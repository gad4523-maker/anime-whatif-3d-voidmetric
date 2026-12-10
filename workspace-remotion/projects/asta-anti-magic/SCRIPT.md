# What If You Woke Up As Asta From Black Clover? — Narration and Retention

Episode slug `asta-anti-magic` · 30 fps · 9:16

Target 150–175 spoken words over 52–62 seconds. Use approximately 3.3–4.1 words per second in voiced runs and budget breath, visual time, and the reveal inside the runtime. The hard limit is 65 seconds.

## Voiceover Script
```text
You try your first spell, summon literally zero mana, then grab iron you cannot lift. Every peasant around you casts magic while your palms stay empty. One rare mutation blocks mana from ever dwelling inside Asta's body. That rusted Demon-Slayer Sword carries brutal iron weight dragging ordinary arms down. Without Asta's years of obsessive muscle training, your knees buckle. Even Wizard King Julius felt Asta's blade drain his magic dry. One full swing cleanly cleaves incoming spells apart. Most assume anti-magic power lives inside your own cursed blood. It never belonged to Asta, but belongs to Liebe, a devil sealed inside his grimoire. Only zero mana lets Liebe's black energy flow without draining you. Push into Black Form, while jagged anti-magic claws across half your body. No Mana Skin shields your muscles while devil energy shreds your stamina. Once Black Form fades, violent full-body recoil drops you flat. Earn Liebe's respect, or that grimoire stays dead iron. You never inherited a cheat code, only inherited Asta's grind.
```

## Beat & Retention Map

Hook word: zero mana
Twist silence: 28.54..29.42

| Frame | Sentence | Canon claim or inference | Visible action | Retention purpose |
|---|---|---|---|---|
| 0 | 1 | E01, C01, E02 | Channel MC extends both palms inside Hage Grimoire Tower as faint ash dust fizzles out with zero mana sparks, then grabs the Demon-Slayer hilt at f83 | Immediate opening paradox in f0..f84 establishing zero mana |
| 54 | 2 | C02 | Tattered five-leaf grimoire snaps open beside glowing peasant magic orbs in the tower while MC's palms stay dark and empty | Second distinct kinetic change inside f0..f84 showing social contrast |
| 215 | 3 | C03 | Cross-section shift into Asta's compact silhouette as golden mana streams bounce off and refuse to enter his body | Re-hook — biological mutation separates him from normal mages |
| 319 | 4 | C04, E03 | Demon-Slayer Sword emerges heavy from the grimoire, dragging MC's forearms downward so the rusted tip gouges the stone floor | Escalates physical stakes through weapon mass |
| 449 | 5 | C05, E04 | Split contrast in Black Bulls training yard: MC's knees buckle on cobbles while Asta performs rapid one-handed handstand push-ups | Re-hook — conditioning gap makes the sword deadly to an untrained body |
| 544 | 6 | C06 | Close-up on the anti-magic hilt pulsing dark crimson veins while ambient blue magic motes get siphoned dry | Proves Anti-Magic drains anyone who actually owns mana |
| 649 | 7 | C07 | Asta steps forward on the rocky battlefield and cleaves an incoming luminous spell projectile cleanly in half with jagged black-red arcs | Re-hook — weapon payoff shifts from burden to spell-negating power |
| 740 | 8 | E05 | Camera pushes toward Asta's glowing chest and blade as crimson-black veins pulse beneath the cloth, hinting at an inner bloodline power | Misdirection setup right before the twist |
| 856 | 9 | C08, C09 | Twist Silence hit: light snaps into the dark Grimoire Inner Void where grinning devil Liebe floats chained to the five-leaf pages | Re-hook — earned Twist reveal exposing Liebe as true source |
| 1003 | 10 | C10 | Black-crimson tendrils snake cleanly through zero-mana Asta's veins while repelling away from a glowing blue mage silhouette | Connects opening zero-mana mutation directly to Liebe's power |
| 1100 | 11 | C11 | Black Form erupts: jagged black-crimson Anti-Magic plates crawl over Asta's right arm and chest as one horn and wing snap outward | Re-hook — transformation visual climax |
| 1208 | 12 | C12 | Tight 3/4 view of Black Asta gritting his teeth as black arcs spark across unshielded muscle fibers with zero protective Mana Skin | Reveals hidden physical cost behind the power-up |
| 1318 | 13 | C13 | Black wing shatters into fading embers on the battlefield; Asta drops to one knee with trembling shoulders under violent recoil | Re-hook — transformation crash raises survival tension |
| 1415 | 14 | C14, E06 | Asta and Liebe clash fists inside the Grimoire Inner Void as equals, lighting the five-leaf emblem; cutting back to MC failing to budge dead iron | Proves partnership rather than free magic drives the grimoire |
| 1490 | 15 | E07 | Hero low-angle finale on rocky Clover battlefield: Asta hoists Demon-Slayer Sword over one shoulder beside taller Channel MC, wind sweeping Black Bulls cloak | Final word lands on "grind", answering the opening physical paradox |

## On-Screen Named Cast Roster

| Character | Role | Named canon? | 3D model source | Asset status | CastSheet3D frames |
|---|---|---|---|---|---|
| Channel MC | Recurring host / viewer stand-in (1.74 m) | No | `rig3d_mc.ts` | Locked | `f2`, `f3`, `f6` |
| Asta | Canon protagonist — Base and Black Asta half-demon toggle (1.55 m) | Yes | Procedural `rig3d_guest.ts` tailored to `ref_pack/cast/asta/landmarks.json` | Locked | `f0`, `f1`, `f2`, `f3`, `f4`, `f5`, `f6` |
| Liebe | Anti-Magic devil inside the five-leaf grimoire (~1.50 m) | Yes | Procedural `rig3d_liebe.ts` tailored to `ref_pack/cast/liebe/landmarks.json` | Locked | `f0`, `f1`, `f2`, `f3`, `f4`, `f5` |

## On-Screen Signature Powers, Props & Visual Mechanics

| Power / Technique / Prop | Canon visual geometry, optical clarity & materials | Activation gesture / Hand socket (`attachToHand` / `attachThroughGrip`) | Visual reference status |
|---|---|---|---|
| Demon-Slayer Sword (*Danma no Tsurugi*) | Multi-part weathered iron broadsword (~1.55 m): tapered fuller channel, chipped double-bevel edge, dark gunmetal crossguard with notched collar, wrapped leather grip, rounded pommel; crisp cel ink edges | `attachThroughGrip` in `hand.root` below `guardY` (`0.22 m`) with two-hand overhead/braced and one-hand shoulder-rest stances | Canon manga/anime design verified; user close-up refs requested |
| Five-Leaf Clover Grimoire | Tattered charcoal-black hardcover tome with embossed black five-leaf clover crest, crimson-black edge trim, hinged spine, and individually posed parchment pages | `attachToHand` / floating waist-grimoire pouch anchor with dynamic page-snap rig (`grimoire_snap`) | Canon manga/anime design verified; user refs requested |
| Anti-Magic Jagged Aura & Spell-Negation Slash | Pure-primitive cel VFX (`createToonVFXMat` + `createSlashArcMesh` + `createBranchingBoltRig` + `three.quarks` `trail`): razor-sharp obsidian-black core (`#0c0810`) + saturated crimson outer rim (`#ff2344`) on `NOINK`, zero blurry fog | Blade-edge emitter locked via `bone.localToWorld` along sword tip and forearm sweep | Canon optics locked; user VFX refs requested |
| Black Asta Half-Demon State & Recoil | Right-side jagged black energy plating (`customDraw` facial demon mark + crimson right iris), sculpted curved single right black horn, segmented jagged right wing, dissipating ember collapse | Toggleable form state on `rig3d_guest.ts` with `stepPoseFrame` on impact/burst peaks and `talk = false` during narration | Canon Ch. 97–98 design verified; user 4-angle refs requested |

## Voidmetric v6.5 Local AI Audio Studio Prompts

### A. Bespoke 48 kHz MOSS-SFX Prompts
1. `mana_fizzle_empty.wav` — Close dry acoustic fizzle of failed magic in a stone tower, brittle hollow air puff and dead dust settle, zero low-end boom, 48 kHz mono-centered transient.
2. `grimoire_snap_open.wav` — Crisp heavy leather-bound tome snapping open with rapid fluttering parchment pages and a dark low resonant chime, stone hall tail, 48 kHz stereo.
3. `greatsword_iron_drag_slam.wav` — Massive rusted iron broadsword dropping tip-first onto flagstones and scraping heavily across rough cobbles, metallic ring damped by weight, 48 kHz.
4. `mana_drain_hum.wav` — Eerie hollow vacuum-like energy siphon pulsing downward in pitch, dry black-static crackle pulling bright chimes into silence, 48 kHz stereo.
5. `antimagic_slash_negate.wav` — Heavy greatsword air-cleave colliding with crystalline magic energy, sharp black-lightning snap shattering a bright spell into silence, 48 kHz stereo.
6. `black_form_surge.wav` — Sudden jagged rush of dark wind, snapping bone-like plates, and aggressive crimson-black static crackling outward across one side, 48 kHz stereo.
7. `recoil_body_drop.wav` — Fading devil energy hiss snapping off into ragged breathing, armor-cloth thud, and knees hitting cracked stone in heavy exhaustion, 48 kHz.

### B. Bespoke 48 kHz ACE-Step Instrumental Prompt
- `134 BPM`, `62 seconds`, dark shonen fantasy orchestral rock instrumental in D minor: gritty bowed cello ostinato, palm-muted low electric guitar chugs, pounding taiko and tight cinematic snare hits, sharp brass swells during combat, carved 1.9–3.0 kHz midrange pocket for voiceover clarity, dramatic full-band cut at `30.8s..31.9s` Twist Silence before surging back with soaring hero strings and driving drums to a clean final hit at `60.5s`. Zero vocals.

## Stage 3 Gate — User Assets & Visual Reference Request
- [ ] **Stage 3 `ref_pack/manifest.json` & `landmarks.json` (`check-ref-pack`):** Populated under `projects/asta-anti-magic/ref_pack/` separating `link_only` primary canon refs from `release_allowed` procedural assets, with missing 2D views tagged honestly as `inferred`.
- [ ] **Spoilers & Script Approval:** Confirm whether to keep the Ep. 170 / Ch. 270 cutoff or include flagged `S01` (Spade Raid / Devil Union) or `S02` (Final Arc / Zetten) spoilers, and approve `SCRIPT.md`.
- [ ] **Named Characters & Outfit/Form Variants — 4 Angles (Front, 3/4, 90° Side Profile, Back):** Requesting user 2D references (or canon procedural sign-off) for Asta (Base), Black Asta (half-demon state), and Liebe.
- [ ] **Signature Powers, VFX, Weapons & Hero Props:** Requesting user 2D references (or canon procedural sign-off) for Anti-Magic jagged aura/slashes, Demon-Slayer Sword, and Five-Leaf Grimoire.
- [ ] **World Locations, `4` Set Zones & Lighting Mood:** Requesting user 2D references (or canon staging sign-off) for Hage Grimoire Tower, Black Bulls Courtyard, Grimoire Inner Void, and Clover Rocky Battlefield.
- [ ] **Narration Audio:** Requesting user `.wav`/`.mp3` voiceover upload or confirmation to generate via Tab 4 (`Kokoro-82M`).
