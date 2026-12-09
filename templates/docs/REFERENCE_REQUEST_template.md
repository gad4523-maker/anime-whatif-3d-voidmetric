# {{EPISODE_TITLE}} — Stage 3 Visual Reference & Asset Request

Episode slug: `{{EPISODE_SLUG}}` · Fill every table below **BEFORE Stage 4 sculpting**, paste the request into chat, and attach or confirm each needed reference.

> **Reply shortcut:** Attach screenshots/images for any row (saved under `projects/{{EPISODE_SLUG}}/ref_pack/approved_media/` with `"permitted_use": "private_study"` — study-only lookdev refs are NEVER projected onto 3D textures or shipped in release ZIPs), OR reply `"use canon/procedural defaults"` for items you want sculpted directly from canon specs (with unshown angles marked honestly as `"inferred"` or `"unavailable"`).

---

## 1. Named Characters & Outfit / Form Variants (4 Angles Mandatory)

List **every visible named character** and **every costume/form state** (e.g., blindfold on/off, Black Form, Mahoraga transformation). Provide either **Google Flow Nano Banana 3 SVG Editor** layered `.svg` exports (`cloak_back`, `hair_back`, `legs`, `torso`, `arm_L/R`, `hand_L/R`, `head`, `face_<expr>`, `hair_front`) OR clean 2D reference art to split into Nano Banana 3 SVG layers (`puppet2d_core.ts`). Record view/source provenance in `ref_pack/cast/<char_id>/landmarks.json`.

| Channel & Character | `[char_id]` | Nano Banana 3 layered `.svg` attached (`public/assets/characters/`) OR 2D concept art to convert | Front / 3/4 / Back / Expressions | `uploaded` / `canon_default` |
|---|---|---|---|---|---|
| Channel MC (`mc`) | Locked `puppet2d_mc.ts` (Mahoraga 700K style / `mc_master.svg`) | — | — | `release_allowed` (locked) |
| [Guest Character — Base Form] | [Nano Banana 3 `.svg` or 2D concept image + palette] | [Base + eye/mouth expressions] | [Awakened/transformed layers if any] | [Needed / Attached / Canon vector fallback] |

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
