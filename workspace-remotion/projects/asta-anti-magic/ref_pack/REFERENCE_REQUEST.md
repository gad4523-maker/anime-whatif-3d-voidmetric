# What If You Woke Up As Asta From Black Clover? — Stage 3 Visual Reference & Asset Request

Episode slug: `asta-anti-magic` · Fill every table below **BEFORE Stage 4 sculpting**, paste the request into chat, and attach or confirm each needed reference.

> **Reply shortcut:** Attach screenshots/images for any row (saved under `projects/asta-anti-magic/ref_pack/approved_media/` with `"permitted_use": "private_study"` — study-only lookdev refs are NEVER projected onto 3D textures or shipped in release ZIPs), OR reply `"use canon/procedural defaults"` for items you want sculpted directly from canon specs (with unshown angles marked honestly as `"inferred"` or `"unavailable"`).

---

## 1. Named Characters & Outfit / Form Variants (4 Angles Mandatory)

Record `ref_pack/cast/<char_id>/landmarks.json` (`front`, `three_quarter`, `profile`, `back`) so facial landmarks (`faceLength`, `foreheadHeight`, `jawWidth`, `jawAngle`, `chinWidth`, `eyeSlant`, `irisScale`, collar/neck fit) match the exact character instead of generic defaults.

| Character & Variant | Front Face / Bust | 3/4 Angle | 90° Side Profile (jaw/nose/neck) | Full-Body / Back Hair & Outfit | Status (`uploaded` / `link_only` / `canon_default`) |
|---|---|---|---|---|---|
| Channel MC (`mc`) | Locked `rig3d_mc.ts` | Locked `rig3d_mc.ts` | Locked `rig3d_mc.ts` | Locked `rig3d_mc.ts` | `release_allowed` (locked, 1.74 m) |
| Asta — Base Form (`asta`) | Wide determined emerald eyes, thick angled brows, spiky ash-silver bangs, black headband with red star/cross | Compact stocky youth cheeks (`1.55 m`), short muscular neck, Black Bulls cropped half-cloak collar | Youthful short nose tip, firm jawline, zero neck-to-occiput gap, headband knot & nape spikes | Black Bulls gold-trimmed shoulder mantle, red cord, dark tunic/belt, grimoire pouch on left hip, chunky dark boots | Needed — attach 4 angles or confirm canon procedural default |
| Asta — Black Asta Half-Demon Form (`asta_black`) | Right eye crimson slit glow, black jagged demon mark crossing right cheek/temple | Single curved black horn above right temple, right shoulder encased in jagged black Anti-Magic plating | Horn curve silhouette, jagged collar energy spike, seamless black-to-skin seam | Asymmetrical jagged single right black wing sprouting from right shoulder blade | Needed — attach 4 angles or confirm canon procedural default |
| Liebe (`liebe`) | Ash-white messy hair, crimson slit devil eyes, sharp grin, black demon forehead marks | Slender shorter devil silhouette (`~1.50 m`), pointed ears, two curved dark horns | Sharp pointed nose/chin profile, bat-like pointed ear, high collar torn cloak | Torn dark ragged sleeveless tunic/cloak, slender black devil tail with spade/arrow tip | Needed — attach 4 angles or confirm canon procedural default |

---

## 2. Signature Powers, VFX, Domains, Auras & Hand-Signs

| Power / Technique / Effect | Optical Clarity, Shape & Colors Needed | Caster Pose / Hand Gesture | Status |
|---|---|---|---|
| Anti-Magic Jagged Aura & Spell-Negation Slash | Razor-sharp obsidian-black core (`#0c0810`) + saturated crimson outer rim (`#ff2344`) on `NOINK`; swirling black-red arcs & crisp crescent slash wakes with zero blurry cloudy fog | Blade-edge emission locked to sword tip & forearm arc (`bone.localToWorld`) | Needed — attach VFX refs or confirm canon procedural optics |
| Black Asta Half-Body Plating & Recoil Shatter | Tight jagged geometric armor-like Anti-Magic plates hugging right arm/shoulder/wing, shattering cleanly into embers on recoil | Right-arm surge stance -> knee-drop recoil collapse | Needed — attach refs or confirm canon procedural optics |
| Five-Leaf Grimoire Ejection & Mana-Drain Siphon | Dark crimson-black aura pulse snapping open the book, sucking bright blue/gold ambient mana motes inward into black static | Open-book waist-pouch float -> hilt draw | Needed — attach refs or confirm canon procedural optics |

---

## 3. Held Weapons, Relics & Hero Props (Close-Up Grip & Silhouette)

| Prop / Weapon Name | Guard / Hilt / Body Silhouette Reference Needed | Hand Socket Stance (`attachThroughGrip` / `attachToHand`) | Status |
|---|---|---|---|
| Demon-Slayer Sword (*Danma no Tsurugi*) | Massive (~1.55 m) weathered dark-iron broadsword: wide flat fuller blade with chipped worn edges, notched gunmetal crossguard, wrapped hilt, heavy rounded pommel | `attachThroughGrip` inside `hand.root` below `guardY` (`0.22 m`) — two-hand heavy drag, braced block, and one-hand shoulder-rest stances | Needed — attach hilt/guard/blade refs or confirm canon procedural spec |
| Five-Leaf Clover Grimoire | Tattered charcoal-black hardcover tome, embossed black five-leaf clover crest, weathered crimson-black trim, hinged spine & fanning pages | `attachToHand` (left hand open-palm read) + waist pouch mount | Needed — attach close-up refs or confirm canon procedural spec |

---

## 4. Environments, Set Zones & Lighting Mood (`4` Distinct Locations)

| Act / Shot Zone | Location & Key Architectural / Prop Landmarks | Sky, Time-of-Day & Key-Light Palette Mood | Status |
|---|---|---|---|
| Zone 1 (Opening / Act 1) | Hage Village Grimoire Tower Interior — cracked limestone flagstones, tall arched gothic stained/stone windows, elevated grimoire wall shelves | Cool dusty morning stone interior with warm golden shaft from high tower window + faint glowing peasant magic motes | Needed — attach refs or confirm canon staging |
| Zone 2 (Conditioning / Act 1–2) | Black Bulls Hideout Courtyard & Training Yard — rough cobbles, timber beams, chipped stone training weights, weathered banner post | Crisp sunlit afternoon golden-warm key light + vibrant blue-slate shadows (`shade/lit ~ 0.48`) | Needed — attach refs or confirm canon staging |
| Zone 3 (Twist Silence Reveal / Act 2–3) | Grimoire Inner Void / Mind-Space — dark obsidian-violet floor plane, floating giant five-leaf pages, broken dark chains | High-contrast void key with sharp crimson-white rim light separating Liebe and Asta cleanly from dark background | Needed — attach refs or confirm canon staging |
| Zone 4 (Combat & Climax / Act 2–3) | Clover Magic Knight Rocky Battlefield — scarred canyon earth, shattered stone pillars, dust debris | Dramatic storm-amber dusk sky with cool slate fill and high-contrast crimson-black Anti-Magic rim accents | Needed — attach refs or confirm canon staging |

---

## 5. Narration & Audio Choice

- **Voiceover (`.wav` / `.mp3`, ~52–62 s):** Attach a rights-cleared recording, OR confirm `Kokoro-82M` (`am_michael`, speed `1.08`) / Voidmetric PC Tab 4 batch injection later (`voice/vo_takes.json`).
- **Pronunciation / Timing Notes:** `Asta` (`AH-stah`), `Liebe` (`LEE-beh`), `Danma no Tsurugi` (only in notes; spoken script says `Demon-Slayer Sword`), `Hage` (`HAH-geh`), and `Twist silence: 30.8..31.9` right before *"It never belonged to Asta—it belongs to Liebe..."*.
