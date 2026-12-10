# What If You Woke Up As Saitama? — Narration and Retention

Episode slug `saitama-one-punch` · 30 fps · 9:16

Target 150–175 spoken words over 52–62 seconds.

## Voiceover Script
```text
You wake up with infinite strength and immediately shatter your own apartment door.
Every casual tap cracks concrete.
Your morning toothbrush vaporizes into plastic dust.
Even a tiny sneeze bends the walls.
You sprint outside for the half-off cabbage sale, crossing three city blocks in a single step.
Then a Dragon-level monster drops straight onto the street and every pro hero freezes.
He fires a city-leveling blast straight at your face.
You do not even blink.
You throw one casual punch and the air pressure alone splits the clouds across the horizon.
No stamina drain.
No broken bones.
Zero effort.
Just a silent smoking crater where the threat used to stand.
That is the real curse of breaking your limiter.
When nothing on Earth can push you back, victory stops feeling like anything at all.
You survived a city-level monster without a scratch and your only real panic is that you still missed the supermarket sale.
```

## Beat & Retention Map

Hook word: shatter
Twist silence: 34.9..36.9

| Frame | Sentence | Canon claim or inference | Visible action | Retention purpose |
|---|---|---|---|---|
| 0 | 1 | C01, E01 | Zone 1 Apartment: Bald Saitama reaches for his apartment doorknob and shatters the wooden door into flying splinters at f61, recoiling in shock by f74 | Hook — paradox + 2 kinetic changes inside f0..f84 |
| 128 | 2 | E02 | Zone 1 Apartment: Saitama steps down with a deadpan look and cracks the concrete floor tile while holding his 3D ceramic coffee mug | Scale escalation — mundane fragility |
| 181 | 3 | E03 | Zone 1 Apartment: Close-up as his grip accidentally snaps his morning mug handle in a puff of ceramic dust | Visual gag beat |
| 266 | 4 | E04 | Zone 1 Apartment: Wind ripple bends apartment wall poster & cracks plaster behind his billowing cape | Re-hook — escalating everyday chaos |
| 328 | 5 | C02, E05 | Zone 2 Z-City Boulevard: Saitama sprints past anime storefronts with his 3D shopping bag, bounding across blocks in a massive dust trail | Location shift — Zone 1 -> Zone 2 |
| 473 | 6 | C03, E06 | Zone 2 Z-City Boulevard: Towering dark crimson Dragon-level Titan slams down onto the avenue as Channel MC freezes in terror | Re-hook — sudden high-stakes danger |
| 613 | 7 | C04 | Zone 3 Shattered Crater: Titan fires a blazing crimson-orange energy sphere straight at Saitama across the street | Climax confrontation |
| 702 | 8 | C05 | Zone 3 Shattered Crater: Extreme close-up on Saitama's deadpan "OK." face with billowing cape as fire washes harmlessly around him | Re-hook — comedic deadpan contrast |
| 732 | 9 | C06, C07 | Zone 3 Shattered Crater: Organic manga `serious_shadow` locks in, clenched fist snaps forward in a Serious Punch shockwave splitting the sky clouds | Peak sakuga payoff |
| 872 | 10 | C08 | Zone 3 Shattered Crater: Shockwave settles over glowing crater; Saitama lowers his fist with zero fatigue | Aftermath shift |
| 905 | 11 | C08 | Zone 3 Shattered Crater: Camera orbits low-angle around Saitama as Channel MC stares wide-eyed from the rim | Re-hook — zero-effort scale shock |
| 940 | 12 | C08 | Zone 3 Shattered Crater: Saitama glances down at his unmarked crimson glove | Setup for emotional turn |
| 967 | 13 | E07 | Zone 3 Shattered Crater: Smoking empty crater stretches wide as color drains toward greyscale | Twist silence entry |
| 1108 | 14 | C09 | Zone 4 Dusk Rooftop: Greyscale (`setSaturation(0.08)`) quiet wind; Saitama stands solitary with cape swaying slowly | Re-hook — the hidden curse |
| 1178 | 15 | C10 | Zone 4 Dusk Rooftop: Slow 3/4-to-profile orbit as Saitama stares down with hollow deadpan eyes over sunset Z-City | Emotional resonance |
| 1303 | 16 | C11, C12 | Zone 4 Supermarket Dusk: Color snaps back to 100% saturation as "SALE ENDED" sign flickers and Saitama erupts into full splayed-hand cartoon shock holding his empty grocery bag | Final comedic canon payoff on "sale" |

## On-Screen Named Cast Roster

| Character | Role | Named canon? | 3D model source | Asset status | CastSheet3D frames |
|---|---|---|---|---|---|
| Channel MC | Witness bystander / host | No | `puppet2d_mc.ts` (locked Mahoraga 700K style) | Locked | `f2`, `f3`, `f6` |
| Saitama | Protagonist (*One-Punch Man*) | Yes | `public/assets/characters/saitama/guest_master.svg` (9-layer unbroken GPU-bendable SVG + `data-code-face="1"`, `puppet2d_guest.ts`) | Locked | `f0`, `f1`, `f4..f6` |

## On-Screen Signature Powers, Props & Visual Mechanics

| Power / Technique / Prop | Canon visual geometry, optical clarity & materials | Activation gesture / Hand socket (`attachToHand` / `attachThroughGrip`) | Visual reference status |
|---|---|---|---|
| Serious Punch Atmospheric Shockwave | Blazing concentric crimson/gold shockwave rings + directional wind pressure waves + comic starburst + radial speed lines (pure physical air pressure, zero fantasy magic) | Clenched right `"fist"` (`setHandPose("R", "fist")`) + `serious_shadow` brow shadow | Canon verified (Ch. 36–37 / S1 Ep. 12) |
| 3D Ceramic Coffee Mug (`mug_grip`) | Multi-part cel-outlined white ceramic cylinder with D-handle + dark coffee meniscus + rising steam | Right hand `attachThroughGrip` (`handR.root`, Zone 1 apartment) | Procedural canon prop |
| 3D Supermarket Grocery Bag (`bag_grip`) | Multi-part cel-outlined kraft/plastic Z-City Bargain Mart bag with twin handles + green cabbage leaf peeking out | Left hand `attachThroughGrip` (`handL.root`, Zone 2 & Zone 4) | Procedural canon prop |
| Dragon-Level Street Titan | Sculpted multi-part cel-outlined 3D horned kaiju silhouette (obsidian armor plates, glowing crimson chest core & eyes, layered shockwave crater) | World opponent in Zone 2 & Zone 3 | Original episode threat |

## Voidmetric v6.5 Local AI Audio Studio Prompts

### A. Bespoke 48 kHz MOSS-SFX Prompts
1. `sfx_door_shatter.wav` — Crisp wooden apartment door exploding off metal hinges into splinters, punchy comic anime impact, dry interior room tail.
2. `sfx_tile_crack.wav` — Heavy stone concrete floor tile cracking cleanly under a single calm footstep, sharp brittle snap.
3. `sfx_sonic_dash.wav` — Explosive anime super-speed wind whoosh and street dust burst across concrete city blocks.
4. `sfx_titan_land.wav` — Colossal monster slamming into asphalt street with low sub-bass thud and scattering concrete rubble.
5. `sfx_energy_blast.wav` — Roaring plasma energy blast sweeping past steel and concrete, bright crackle with crisp cutoff.
6. `sfx_serious_punch.wav` — Cataclysmic atmospheric punch shockwave splitting the sky, tight bass drop followed by rushing high-altitude wind roar.
7. `sfx_sale_buzzer.wav` — Retro Japanese supermarket closing chime + comedic anime shock sting.

### B. Bespoke 48 kHz ACE-Step Instrumental Prompt
- High-energy anime hero guitar & brass pulse (136 BPM) opening with quirky playful pizzicato/percussion for mundane comedy, surging into thunderous orchestral brass + distorted rock riff during the monster clash, dropping to total silence during the 1.8 s Twist Silence, then quiet melancholic solo piano over dusk wind before a snappy comic brass stinger on the final word.

## Stage 3 Gate — User Assets & Visual Reference Request
- [x] `ref_pack/manifest.json` & `cast/saitama/landmarks.json` populated.
- [x] Saitama forged into verified 9-layer unbroken GPU-bendable SVG (`saitama_stickman.svg`, `check-puppet-svg PASS`).
- [x] User requested full autonomous RSI production run of *"What If You Woke Up As Saitama?"*.
