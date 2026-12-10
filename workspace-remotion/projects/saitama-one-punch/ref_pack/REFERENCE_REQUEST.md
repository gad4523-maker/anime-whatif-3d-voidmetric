# What If You Woke Up As Saitama? — Stage 3 Visual Reference & Asset Request

Episode slug: `saitama-one-punch` · Fill every table below **BEFORE Stage 4 sculpting**, paste the request into chat, and attach or confirm each needed reference.

> **Reply shortcut:** Attach screenshots/images for any row (saved under `projects/saitama-one-punch/ref_pack/approved_media/` with `"permitted_use": "private_study"` — study-only lookdev refs are NEVER projected onto 3D textures or shipped in release ZIPs), OR reply `"use canon/procedural defaults"` for items you want sculpted directly from canon specs (with unshown angles marked honestly as `"inferred"` or `"unavailable"`).

---

## 1. Named Characters & Outfit / Form Variants (Single Base Image + Code-Driven Face + Unbroken GPU-Bendable Limbs)

List **every visible named character** and **every costume/form state** (e.g., Saitama base, Black Asta, Mahoraga).
- **Mandatory Rules:**
  1. **Viral Mahoraga 700K Stickman-Cartoon Style** by default (thick uniform `#111018` black ink, flat cel colors, clean A-pose on pure `#FFFFFF` background).
  2. **ONE base A-pose image ONLY — NEVER generate separate AI expression images!** All 10 expressions (`neutral`, `deadpan`, `smirk`, `grin`, `serious`, `intense`, `shout`, `shock`, `wince`, `smug_closed`), blinking, lip-sync, and power-eye effects (`dark_determination`, `serious_shadow`, `glow`) are rendered live in Canvas2D code (`drawProceduralFaceCanvas`).
  3. **Unbroken GPU-Bendable Limbs + Separate Hands Mandatory (NEVER break/cut arms at elbows or legs at knees!):** Run `whatif_cli.py forge-puppet-svg` (or **Google Flow Nano Banana 3 SVG Editor** with matching attributes) emitting unbroken `leg_R/L` with `data-knee-x/y`, unbroken `arm_R/L` with `data-elbow-x/y`, separate `hand_R/L`, `torso`, optional `cloak_back`, `head` with `data-code-face="1"`, and pass `whatif_cli.py check-puppet-svg --svg ...` + inspect `--debug-png`!

| Channel & Character | `[char_id]` | Single Base A-Pose Image / Forged Unbroken-Limb `.svg` (`public/assets/characters/`) | Code Face Power Effect (`glow` / `dark_determination` / `serious_shadow`) | Status |
|---|---|---|---|---|
| Channel MC (`mc`) | Locked `puppet2d_mc.ts` (Mahoraga 700K style / `mc_master.svg`) | — | `glow` | `release_allowed` (locked) |
| [Guest Character — Base Form] | [Single Mahoraga-style A-pose base image -> `forge-puppet-svg`] | [8-layer (+ optional `cloak_back`) SVG + `data-code-face="1"`] | [e.g., `serious_shadow` / `dark_determination` / `glow`] | [Needed / Attached / Auto-forge] |

---

## 2. Signature Powers, VFX, Domains, Auras & Hand-Signs

List **every supernatural power, barrier, aura, projectile, or hand-sign** appearing on screen. *(If the anime is grounded/non-supernatural, write `N/A — grounded episode, 0 supernatural FX`.)*

| Power / Technique / Hand-Sign | Optical Clarity, Shape & Colors Needed | Caster Pose / Hand Gesture | Status |
|---|---|---|---|
| [e.g., Spatial Field / Aura / Sign] | [Core clarity vs rim hue, ring layers, silhouette] | [Open palm / two-finger seal / finger flick] | [Needed / Attached / Canon default] |

---

## 3. Held Weapons, Relics & Hero Props (Close-Up Grip & Silhouette)

List **every held weapon, gadget, vehicle, creature, or hero prop** named in `SCRIPT.md`. Register grip geometry in `ref_pack/props/<prop_id>/socket.json`.

| Prop / Weapon Name | Guard / Hilt / Body Silhouette Reference Needed | Hand Socket Stance (`attachThroughGrip` / `attachToHand`) | Status |
|---|---|---|---|
| [e.g., Signature Blade / Relic] | [Guard/tsuba shape, blade wrap, material sheen] | [Right hand `combat` / left hand `power_palm`] | [Needed / Attached / Canon default] |

---

## 4. Environments, Set Zones & Lighting Mood (`3+` Distinct Locations)

List **all `3+` distinct set zones** across Act 1, Act 2, and Climax (never a single static plaza across the whole short).

| Act / Shot Zone | Location & Key Architectural / Prop Landmarks | Sky, Time-of-Day & Key-Light Palette Mood | Status |
|---|---|---|---|
| Zone 1 (Opening / Act 1) | [Place, floor, walls, skyline silhouettes] | [Twilight / neon / sunlit sky + shadow tint] | [Needed / Attached / Canon default] |
| Zone 2 (Escalation / Act 2) | [Place, elevation/corridor shift] | [Contrasting hue / directional key] | [Needed / Attached / Canon default] |
| Zone 3 (Reveal / Climax) | [Dramatic focal stage] | [Climax rim + impact grade] | [Needed / Attached / Canon default] |

---

## 5. Narration & Audio Choice

- **Voiceover (`.wav` / `.mp3`, ~52–62 s):** Attach a rights-cleared recording, OR confirm `Kokoro-82M` / Voidmetric PC Tab 4 batch injection later (`voice/vo_takes.json`).
- **Pronunciation / Timing Notes:** [List any Japanese/canon names, accented syllables, or deliberate Twist silence pauses.]
