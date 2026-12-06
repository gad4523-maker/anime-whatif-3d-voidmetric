# Voidmetric Pillar 4 — Studio-Grade 3D Anime Character Creation Guide (AI Agent Playbook & Upgrade Blueprint)

> **Scope:** Priority 1 **AI-Sculpted Procedural 3D Anime Rigs** (`templates/rigs3d/rig3d_core.ts`, `rig3d_guest_template.ts`, `anim3d_core.ts`, `props3d_core.ts`) for `anime-whatif-3d-voidmetric` — producing canonical, sharp-jawed, expressive 3D anime characters directly in Three.js TypeScript **with zero manual Blender/Hunyuan/AccuRIG overhead**, matching Hoyoverse (*Genshin Impact* / *Honkai: Star Rail*) & Arc System Works (*Guilty Gear Strive* / *DBFZ*) aesthetic principles while strictly preserving **Zero-Hardcoding Rules** and locked Channel MC (`rig3d_mc.ts`).

---

## Part 1 — Inventory: What Our Engine Already Has Today

Before writing a single line of character code, an AI agent MUST understand the exact primitives already shipped in `templates/rigs3d/` and the proven patterns from production episodes (`senku_ishigami_rig3d.ts`, `aizen-complete-hypnosis/captains.ts`):

### 1.1 Core Character Primitives (`rig3d_core.ts`, `anim3d_core.ts`, `props3d_core.ts`)
| Module | Exported Symbol | Current Capability |
|---|---|---|
| `rig3d_core.ts` | `makeAnimeMat(opts)` | 3-band cel GLSL shader (`lit` / `uShadowColor` / deep shadow), warm skin SSS terminator band (`sssColor`, `sssStrength`, `sssWidth`), procedural 256×256 Multi-Zone 2D SDF face shadow (`isFace: true`, `buildAnimeFaceSdfTex`), Kajiya-Kay "Angel Ring" hair sheen (`isHair: true`), optional view-space `matcapMap`, selective HDR `emissiveMap`, GPU skeletal skinning (`#ifdef USE_SKINNING`), chromatic `outlineColorMix`, and 5-uniform `ANIME_LIGHT` sync. |
| `rig3d_core.ts` | `addPart(parent, geo, mat, opts)` & `deriveInkColor` | Places meshes on layer `NOINK`, resolves chromatic harmonized ink (`opts.outlineColor ?? mat.userData.outlineColor ?? "#13091d"`), and attaches screen-space clamped smooth-normal inverted-hull outlines (`getHullMat` + Z-bias suppression). |
| `rig3d_core.ts` | `loftRings(rings, segs, opts)` | Multi-ring watertight lofter. `theta = PI/2` = front (`+Z`); `u = 0.5` maps centered & unmirrored (`1 - uCoord`) onto front chest/face; supports `shape(th)`, `mod(th)` (pleats/muscles), and `yMod(th)` (V-collars/ragged hems). |
| `rig3d_core.ts` | `sculptCurveTube(pts, radiusFn, opts)` | Catmull-Rom swept tapered tube with optional `flutes` (braids/cords) and `ridgeSharpness` (diamond cross-section). Maps `v = 0` at root -> `v = 1` at tip. |
| `rig3d_core.ts` | `sculptHairRibbon(pts, widthFn, opts)` | Parallel-transport (zero Frenet twist!) beveled crescent/diamond anime hair sheet with central Angel-Ring ridge, root-to-tip UVs (`v = 0..1`), and optional swallowtail `forkAt` tip split. |
| `rig3d_core.ts` | `sculptGarmentShell(rows, opts)` | Watertight open/closed drapery shell for jackets, haori, cloaks, collars & pleated skirts (`openFrontAngle`, `foldAmp`, `foldFreq`, `hemWave`, `hemOpenExtra`, plus real cloth `thickness` with automatic interior lining & stitched lapels/hems). |
| `rig3d_core.ts` | `paintHairStrandTex` / `paintClothFoldTex` | Deterministic `hash01`-seeded 512×512 painters calibrated 1:1 to hair ribbons (`v=0` root -> `v=1` tip, combed wisps, root shadow, ombré tips) and garments (drapery fold lines, seams, trim, pleats, buttons, pocket flaps, `customDraw`). |
| `rig3d_core.ts` | `sculptLimbGeo` / `buildSkinnedLimb` | Sculpted rigid limb segments (`sculptLimbGeo`) OR continuous multi-bone GPU `THREE.SkinnedMesh` limbs (`buildSkinnedLimb` with synchronized `NOINK` inverted hull attached directly inside `RigJoints`). |
| `rig3d_core.ts` | `buildHand3D(side, skinMat, opts)` | Sculpted anatomical palm (thenar/hypothenar pads) + 3-phalanx articulated 5-finger hand (`fingers[0..4][0..2]`, optional claws) with 9 expressive anime gestures (`open`, `fist`, `point_up`, `power_palm`, `relaxed`, `grip_staff`, `grip_blade`, `finger_gun`, `peace`). |
| `rig3d_core.ts` | `buildAnimeHead3D(parent, faceMat, skinMat, opts)` | 14-ring superellipse shield-head (`shonen_male`, `female_anime`, `muscular_boss`, `chibi_kid`), upswept side jawline, planar front UVs, sculpted 8-vertex multi-facet 3D nose, and sculpted helix/antihelix/concha 3D ears with chromatic ink defaults. |
| `rig3d_core.ts` | `paintAnimeFaceTex` / `paintAnimeEyeEmissiveTex` / `createAnimeFaceController` | Lazy-cached 1024×1024 jewel-eye painter (radial iris fiber spokes, mid-ring halo, outer lash feathers, lacrimal accent, brow furrows) supporting 10 expressions, deterministic blink, `talk` lip-flap (`0\|1\|2`), smooth `0.1`-step `setGaze(gx, gy)`, optional `getEmissiveTexture()`, and `customDraw`. |
| `rig3d_core.ts` | `attachBoneVisualizer` / `applyXRayMode` | Octahedral bone & joint sphere overlay inside `RigJoints` (`hips -> spine -> chest -> neck -> head`, `L/R` arms, `L/R` legs, plus `joints.extra`). |
| `anim3d_core.ts` | `createPose`, `applyPoseSnapshot`, `blendPoseSnapshots`, `applyTwoBoneIK`, `applyFootLockIK`, `applyHandReachIK`, `bakeSpringChain`, `applySecondarySway` | Custom 26-bone posing, 18 optional motion clips, closed-form law-of-cosines Two-Bone IK (zero foot-sliding), and deterministic Verlet spring chains with spherical body colliders. |
| `props3d_core.ts` | `attachToHand`, `attachThroughGrip`, `makeGripMatrix`, `solveGripTransform`, `evaluateGripContact` | Low-level `Hand3D` socket primitives (`wrist=[0,0,0]`, fingertips `-Y`, palm `+Z`, thumb `-side*X`, fist tunnel `[0,-0.062,+0.026]`, optional `guardY` clamp) + constraint-based `worldFromHand * handFromGrip * inverse(propFromGrip)` solver & contact evaluator for `check-grips`. |

### 1.2 Proven Production Craft Already Discovered in Workspace Rigs
From inspecting `senku_ishigami_rig3d.ts` and `aizen-complete-hypnosis/captains.ts`:
- **Root-to-Tip Painted Hair Textures (`senku_ishigami_rig3d.ts`):** Since `sculptCurveTube` maps `v = 0` (root) -> `v = 1` (tip), Canvas2D `y = h` is root and `y = 0` is tip — ideal for two-tone dyed hair (e.g., Senku's white -> mint -> seafoam tips) and root hairline shadows.
- **Double-Lined Open Garments (`captains.ts` + `senku_ishigami_rig3d.ts`):** Open haori coats, flared collars, and ragged skirts MUST have an **inner dark lining shell** (`BackSide` or offset `-0.003` inner rings) so underside camera angles never look hollow or paper-thin.
- **Open Front Coat Grid Surface (`haoriSurface` in `captains.ts`):** Evaluating rows `(y, w, d, openAngle, flare)` around `a in [open, 2π - open]` with sinusoidal folds produces authentic draped coats, cloaks, and jackets without box geometry.
- **Joint-Seam Bridges:** Adding a flared sleeve cap (`loftRings` overlapping shoulder) and a `wrist_bridge` cylinder inside `hand.root` hides rigid `THREE.Group` joint seams.
- **Tiered Outline Weights:** Thin lines (`0.0012–0.0024`) on hair strands, facial details, collars, and cords; medium-crisp lines (`0.0032–0.0046`) on torso, arms, legs, and outer coats.

---

## Part 2 — GitHub Research Blueprint (Hoyoverse / ArcSys 10/10 Techniques)

We audited open-source Three.js, NPR shader, SDF face, hair, and procedural rigging repositories on GitHub to identify the exact mathematical techniques that bridge our current procedural rigs to studio Hoyoverse/ArcSys quality:

| GitHub Repository | Core Technique Verified | How We Apply It in Voidmetric Pillar 4 |
|---|---|---|
| **[`img2threejs/img2threejs`](https://github.com/img2threejs/img2threejs)** & **`plugin-character`** | Staged code-only reconstruction (`blockout -> structural -> form -> material -> surface -> lighting -> rigging -> vision QA`), **geodesic skinning** for `SkinnedMesh` (weights travel through mesh topology, avoiding chest-to-arm pull), and **scalp-exposure hair contracts**. | Add staged self-critique checklist, zero-gap scalp shell rule, and `SkinnedMesh` / seamless joint-bridging options in `rig3d_core.ts`. |
| **[`ZaneAtega/Three-js-Anime-Shader`](https://github.com/ZaneAtega/Three-js-Anime-Shader)** | Browser Three.js + GLSL NPR pipeline inspired by *Genshin Impact* / *Wuthering Waves*: SDF face shadow evaluation, toon ramps, hair specular bands, and dual rim modes. | Calibrate GLSL face/hair shading math natively inside `rig3d_core.ts` (`ANIME_FRAG`). |
| **[`stalomeow/StarRailNPRShader`](https://github.com/stalomeow/StarRailNPRShader)** & **[`festivize/Blender-miHoYo-Shaders`](https://github.com/festivize/Blender-miHoYo-Shaders)** & **[`gabriel01913/GabrielToonShader`](https://github.com/gabriel01913/GabrielToonShader)** | **Warm skin SSS terminator band** along cel shadow edge; **selective HDR emissive/specular masks**; **fake-transparent front hair bangs** (so fierce eyebrows stay subtly readable behind hair bangs!); multi-band ramp lookup. | Upgrade `makeAnimeMat` with warm SSS terminator band (`sssColor`, `sssStrength`), `emissiveMap` for glowing anime eyes, and optional subtle bang alpha/brow bleed. |
| **[`akasaki1211/sdf_shadow_threshold_map`](https://github.com/akasaki1211/sdf_shadow_threshold_map)** | Multi-angle SDF face shadow interpolation baking ordered shadow masks across yaw angles into a single threshold map. | Upgrade `evalAnalyticFaceSdf` / procedural 512×512 baked multi-zone SDF face threshold generator (clean forehead hairline, brow shadow, nose triangle, cheek curve, V-chin break). |
| **[`ColinLeung-NiloCat/UnityURPToonLitShaderExample`](https://github.com/ColinLeung-NiloCat/UnityURPToonLitShaderExample)** & **[`pixiv/three-vrm`](https://github.com/pixiv/three-vrm) (`MToonMaterial`)** | Screen-space clamped inverted-hull outlines + `gl_Position.z` depth bias; **`outlineLightingMixFactor`** (tinting outlines partially with surface color so skin/white hair don't get harsh black edges); **view-space `matcapTexture`** highlights. | Add `outlineColorMix` (chromatic ink harmony) + screen-space outline thickness clamping in `getHullMat`, plus optional view-space MatCap specular for metals/eyes/hair. |
| **[`riel-gab/hairmesh`](https://github.com/riel-gab/hairmesh)** & **[`bandinopla/three-simplecloth`](https://github.com/bandinopla/three-simplecloth)** | Quad-ribbon hair strands built between rail curves with crisp center ridges & forked ends; vertex-masked cloth/skirt weighting. | Add `sculptHairRibbon` (beveled/crescent anime hair ribbons with forked tips) and `sculptGarmentShell` + `paintClothFoldTex` primitives to `rig3d_core.ts`. |

---

## Part 3 — Full Step-by-Step Guide (For Any AI Agent Building a 3D Anime Character)

Follow these **9 deterministic steps** in exact order inside `src/videos/<slug>/rig3d_guest.ts` (or a dedicated `src/videos/<slug>/<character>.ts` imported by `cast.ts`). **Never skip steps or sculpt heads from plain spheres.**

### Step 0 — Extract Canon Visual Spec (Before Writing Code)
From verified Manga/Databook/Anime references (and any user-supplied 2D sheets), lock down a concrete spec table:
1. **Canon Height & Proportions:**
   - Standard adult shonen/seinen male: `1.74–1.88 m` (reference Channel MC is `~1.72–1.74 m`).
   - Female anime lead: `1.58–1.70 m`; compact/kid: `1.25–1.45 m`; towering boss: `1.95–2.30 m`.
   - Choose `headArchetype`: `"shonen_male" | "female_anime" | "muscular_boss" | "chibi_kid" | "sleek_bishonen" | "angular_seinen" | "soft_youth" | "tall_elegant"` **and** customize continuous facial landmarks from `ref_pack/` (`faceLength`, `foreheadHeight`, `cheekWidth`, `jawWidth`, `jawAngle`, `chinWidth`, `chinForward`, `eyeYFrac`, `eyeSlant`, `irisScale`, `mouthWidthScale`, `cheekBlush`) — **NEVER** copy template defaults verbatim so two characters never share the same generic face!
2. **Exact Grounding Math (Mandatory `y = 0` Feet):**
   ```text
   hips.y = thighLen + shinLen + bootSoleDrop
   ```
   Example: `thighLen = 0.45`, `shinLen = 0.45`, `bootSoleDrop = 0.072` -> `hips.position.y = 0.972` (never float above `y = 0` or sink soles below `y = 0`!).
3. **5-Zone Silhouette & Color Spec (Zero Pure-Black / Grey Mud Shadows):**
   - **Skin:** Base hex + warm rose/terracotta `shadowColor` (shift hue toward red/plum, lower value ~20–25%, *never* grey!).
   - **Eyes:** Outer limbal dark ring, primary iris midtone, luminous lower iris inner tone, pupil shape, eye shape (`"sharp_shonen" | "wide_hero" | "narrow_cool" | "soft_female"`).
   - **Hair:** Root/base color, tip/gradient color, cool violet/slate `shadowColor`, Angel Ring specular tint.
   - **Outer Garment & Inner Layers:** At least 2–3 distinct silhouette layers (e.g., inner shirt/kosode -> sash/belt/vest -> outer coat/jacket/haori/skirt -> boots/shoes).
   - **Signature Face/Body Markings & Props:** Scars, tattoos, glasses, earrings, weapons, pouches.

---

### Step 1 — Define Harmonized Chromatic `makeAnimeMat` Materials
Construct every material at the top of the rig builder using chromatic shadow shifts and **material-appropriate speculars**:

```ts
// Chromatic outline ink helper (ArcSys / MToon harmony — automatic when passed to makeAnimeMat!)
const skinInk = deriveInkColor("#f5d0b5", "#24101c", 0.42);

// Skin & Face — warm SSS terminator scatter + procedural Multi-Zone 2D SDF face shadow!
const mSkin = makeAnimeMat({
  color: "#f5d0b5",
  shadowColor: "#c88a76", // warm coral-umber shadow, NEVER muddy grey
  rimColor: "#ffe8d6",
  rimPower: 3.4,
  rimStrength: 0.36,
  specStrength: 0.05,
  sssColor: "#f07254",
  sssStrength: 0.24,
  outlineColor: skinInk,
  isFace: true,
});

const mFace = makeAnimeMat({
  color: "#ffffff", // multiplied by 1024px jewel-eye painted face texture!
  shadowColor: "#cca08e",
  map: faceCtrl.initialTex,
  emissive: "#48b8ff",
  emissiveIntensity: 0.28, // optional selective iris HDR boost via emissiveMap!
  emissiveMap: faceCtrl.getEmissiveTexture("smirk", false, [0, 0]),
  rimColor: "#ffe8d6",
  rimPower: 3.6,
  rimStrength: 0.28,
  specStrength: 0.03,
  sssColor: "#f07254",
  sssStrength: 0.24,
  outlineColor: skinInk,
  isFace: true,
});

// Hair — ALWAYS set `isHair: true` for Kajiya-Kay anisotropic Angel Ring sheen!
const mHair = makeAnimeMat({
  color: "#ffffff", // multiplied by paintHairStrandTex(...) or explicit hex
  map: paintHairStrandTex({ baseColor: "#eef2fc", rootShadowColor: "#8b98bc", tipColor: "#cdd8f5", seed: 21 }),
  shadowColor: "#8e9cc4",
  rimColor: "#ffffff",
  rimPower: 2.6,
  rimStrength: 0.56,
  isHair: true,
  hairRingColor: "#fff8f0",
  hairRingStrength: 0.48,
  hairRingShift: 0.08,
  outlineColor: deriveInkColor("#eef2fc", "#212542", 0.48),
});

// Matte Anime Cloth — KEEP `specStrength: 0` (zero plastic sheen!)
const mCloth = makeAnimeMat({
  color: "#ffffff",
  map: paintClothFoldTex({ baseColor: "#242c44", foldColor: "#14182a", seamColor: "#0b0e18", trimColor: "#4c6296", pocketFlaps: true }),
  shadowColor: "#5c6484",
  rimColor: "#98acff",
  rimStrength: 0.40,
  specStrength: 0.0,
  outlineColor: deriveInkColor("#242c44", "#0c0f1a", 0.30),
});

// Metal / Gold / Armor — crisp specular + metalness reflection
const mMetal = makeAnimeMat({
  color: "#d4af5a",
  shadowColor: "#7e5d2c",
  specColor: "#fff8dc",
  specStrength: 0.48,
  specSize: 0.88,
  metalness: 0.55,
  outlineColor: "#2b1c0a",
});
```

**Outline Color Harmony Rule (ArcSys / MToon):**
Use `deriveInkColor(baseColor, darkTarget, mix)` or `outlineColorMix` on `makeAnimeMat` so pale skin and bright hair get harmonized dark chromatic ink automatically, reserving deep plum/ink (`#110a1a`) for dark coats and boots.

---

### Step 2 — Build the Hierarchical `RigJoints` Skeleton
Create nested `THREE.Group` nodes strictly matching `RigJoints` so `anim3d_core.ts` (`applyPoseSnapshot`, `applyTwoBoneIK`, `applyFootLockIK`, `applyHandReachIK`) and `attachBoneVisualizer` work automatically:

```text
root
 └─ hips (0, hipsY, 0)
     ├─ spine (0, 0.07, 0)
     │   └─ chest (0, 0.26, 0)
     │       ├─ neck (0, 0.21, 0)
     │       │   └─ head (0, 0.09, 0)
     │       ├─ shoulderL (+shoulderX, shoulderY, 0) -> elbowL (0, -upperArmLen, 0) -> wristL (0, -forearmLen, 0) -> handL.root
     │       └─ shoulderR (-shoulderX, shoulderY, 0) -> elbowR (0, -upperArmLen, 0) -> wristR (0, -forearmLen, 0) -> handR.root
     ├─ thighL (+hipX, -0.02, 0) -> kneeL (0, -thighLen, 0) -> ankleL (0, -shinLen, 0)
     └─ thighR (-hipX, -0.02, 0) -> kneeR (0, -thighLen, 0) -> ankleR (0, -shinLen, 0)
```

> **Optional Extra Spring Chains:** Add `coat_0..N`, `hair_back_0..N`, `scarf_0..N`, or `tail_0..N` into `joints.extra` so `attachBoneVisualizer` draws them in X-ray view and `bakeSpringChain` animates them deterministically!

---

### Step 3 — Build the Studio 3D Head, Seamless Neck & 10-Expression Face Controller
1. **Configure `createAnimeFaceController` first** (and bind `faceCtrl.attachMaterial(mFace)`):
   - Always pass character-accurate `skinColor`, `skinShade`, 3-stop iris palette (`irisColor`, `irisInnerColor`, `irisDarkColor`), `browColor`, `lashColor`, and `eyeShape`, PLUS per-character facial layout knobs tuned to `ref_pack/`: `eyeYFrac` (`~0.535`, lower values raise eyes and eliminate tall empty foreheads), `eyeSpacing`, `eyeWidthScale`, `eyeHeightScale`, `eyeSlant` (`+` tsurime vs `-` tareme), `irisScale`, `lashWeight`, `browHeightOffset`, `browThickness`, `browSlantOffset`, `mouthWidthScale`, `cheekBlush` (`0` for cold/stoic characters).
   - Use **`customDraw(ctx, w, h, L)`** for **every permanent face feature** (scars, stone cracks, cheek tattoos, facial hair, freckles, elder wrinkles) using `L.cx`, `L.eyeY`, `L.eyeDx`, `L.eyeW`, `L.eyeH`, `L.noseY`, `L.mouthY` so features survive across all 10 expressions and blinks!
2. **Sculpt the 3D Head (`buildAnimeHead3D`) & Continuous Neck (`buildAnimeNeck3D`):**
   - Tailor `{ archetype, scale, widthScale, jawSharpness, faceLength, foreheadHeight, craniumDepth, cheekWidth, jawWidth, jawHeight, jawAngle, chinWidth, chinForward, noseScale, noseBridge, browRidge, earScale, neckSocket: true, outline: 0.0036, outlineColor: skinInk }` (or `customRings`) directly to the character's canon silhouette rather than leaving generic sharp-V-chin defaults.
   - **MANDATORY Zero-Gap Neck Attachment:** ALWAYS build the neck with **`buildAnimeNeck3D(neck, head, mSkin, { headScale, radiusScale, outline: 0.0034, outlineColor: skinInk })`** (instead of short disconnected cylinders) alongside `neckSocket: true` (default) on `buildAnimeHead3D` so the neck column embeds cleanly up into the skull cranium and the occipital socket seals behind the jaw — zero air gap in 90° profile or upward tilts!
   - If the character wears glasses/visors/masks, curve the frame along the face (`z -= 0.39 * Math.abs(x) ** 1.5`, as proven in `captains.ts` L208) so frames hug the temples instead of floating flat.

---

### Step 4 — Sculpt Multi-Tier Anime Hair (Zero Scalp-Exposure Method)
Follow the strict 3-tier hair construction order (inspired by `img2threejs` + `riel-gab/hairmesh` + `senku_ishigami_rig3d.ts`):
1. **Tier 1 — Base Hair Shell (Zero Bald Spots):**
   - Sculpt a crown cap + rear occipital shell using `loftRings` or scalp-hugging spheres (matching forehead/temples/nape so **zero bare scalp peeks between spikes**).
   - Enable `isHair: true`, `paintHairStrandTex(...)`, and `outlineColor` harmonized via `deriveInkColor`!
2. **Tier 2 — Volume, Silhouette Locks & Forked Tips (`sculptHairRibbon`):**
   - Build crown, mid-depth, and nape locks using **`sculptHairRibbon(pts, widthFn, { curveSegs: 12, thickRatio: 0.32, ridgeCrest: 0.38, forkAt: 0.66 })`** (parallel-transport RMF frames eliminate curve twist while beveled crescent/diamond cross-sections catch the Kajiya-Kay Angel Ring cleanly along every lock!). Reserve `sculptCurveTube` for braids, coils, or thick cylindrical dreads.
3. **Tier 3 — Framing Front Bangs & Side-Locks (Eye Visibility Rule):**
   - Part front bangs *around* the eye corridors (`±0.025..0.095 m` in `X`, `z ~ 0.088–0.105 m` ahead of brow) so **eyes and eyebrows read clearly in 3/4 and front close-ups**!
   - Use thinner outlines (`outline: 0.0022–0.0030`) on thin bangs so close-ups stay delicate.

---

### Step 5 — Sculpt Layered Garments, Folds & Joint Seam Concealment
**Never put a flat tube or bare `SphereGeometry` ball-joint as the finished outfit.** Build clothing in physical layers from inside out:
1. **Inner Torso / Shirt (`spine`):** `loftRings` with anatomical taper + `paintClothFoldTex({ baseColor, foldColor, seamColor, buttons })` mapped centered at `u = 0.5`.
2. **Open Coats, Haori, Jackets, Collars & Pleated Skirts (`sculptGarmentShell`):**
   - Use **`sculptGarmentShell(rows, { openFrontAngle, foldAmp, foldFreq, hemWave, hemOpenExtra, thickness: 0.0055 })`** so open coats, upturned collars, and pleated skirts automatically get sinusoidal drapery folds, open V-fronts, and **solid inner lining wall thickness** (zero paper-thin edges!).
3. **Belts, Obis & Waist Sashes (`hips`):** Wrap waist transitions with sculpted `loftRings`, belt buckles (`metalness: 0.85`), and knotted sash tails, hiding the `spine`/`hips` seam cleanly.
4. **Seamless GPU-Skinned Sleeves/Trousers (`buildSkinnedLimb`) & Cuffs:**
   - Replace rigid exposed shoulder/elbow spheres on sleeveless limbs or tailored coats with **`buildSkinnedLimb([sh, el, wr], [upperLen, forearmLen], radiusFn, mat)`** + sculpted shoulder cap (`loftRings`) + flared wrist cuff (`wrist_bridge`)!
   - Sculpt multi-part boots (`loftRings` sole + boot shaft) whose bottom ring lands at exact `-shinLen - bootSoleDrop` -> world `y = 0.000`!

---

### Step 6 — Hands, Gripped Weapons & Palm Props (ZERO Floating or Inverted Props!)
1. Attach `buildHand3D(side, mSkin, { scale, claws, outline: 0.0022, outlineColor: skinInk })` to `wristL` and `wristR`.
2. **Signature Weapons / Handles:** Build along `+Y` (pommel `< 0`, grip centered around `y = 0..0.18`, guard/crossguard at `guardY`, blade/tip extending `+Y`) and attach strictly inside `hand.root` via **`attachThroughGrip(hand, prop, { gripY, guardY, rot })`** (`props3d_core.ts`, passing `guardY` so `gripY` always clamps below the guard!).
   - **Orienting Against `Hand3D` Axes (`wrist = [0,0,0]`):** fingertips extend along `-Y`, palm faces `+Z`, and closed fingers curl `+Z -> +Y`.
   - **Never flip a blade backward through the guard:** When a right/left arm pitches forward or across a chest/shoulder, verify the socket rotation each shot: for a `+Y` weapon, positive `rot[0]` (`~ +0.55` for a bent-elbow rest over the shoulder; `~ +Math.PI * 0.72..0.90` for a forward slash/thrust past the thumb-index web) points the blade outward, whereas negative `rot[0]` (`-0.8` with forward arm pitch) aims the blade straight backward into the leg! Adjust `socket.rotation` dynamically across shots and visually verify every stance in `CastSheet3D` `f6` and `EpisodeLookCheck3D`.
3. **Fruits, Energy Orbs, Cubes & Palm Props:** **NEVER** float held items at guessed world coordinates inside `cast.ts`! Parent every held item directly inside `hand.root` via **`attachToHand(hand, prop, { pos, rot })`** (e.g. `pos: [0, -0.068, 0.062]` on open `power_palm`), then pose the arm/wrist or call `applyTwoBoneIK` / `applyHandReachIK` / `applyFootLockIK` after `applyPoseSnapshot` + `rig.root.updateMatrixWorld(true)`.
4. **Constraint-Based Contact Verification (`solveGripTransform` / `evaluateGripContact` / `check-grips`):** Define owner, contact interval (`GRIP_LEDGER`, including `owner: "none"` intervals when unarmed), grip origin, palm/forward/roll axes, guard plane, and optional `applyScale` / multi-point `samplePointsLocal` / `forbiddenBoxes` in `GripContactSpec`. Call `solveGripTransform(spec)` after updating world matrices (`worldProp = worldFromHand * handFromGrip * inverse(propFromGrip)`), evaluate `evaluateGripContact(spec)` (finite position residual `<= 1 cm`, signed + unsigned axis/roll angle `<= 15°`, guard clearance, zero penetrations, mirrored-hand orthonormal basis, and smooth hand<->world transfer jump/axis/roll continuity), and register in `world.framingBindings(...).grips` for fail-closed `whatif_cli.py check-grips --require-grips` verification!
5. **Blender Hero Prop & Cleared VRM Policy:** Use TripoSG/PartCrafter only as rough blockouts; rebuild hero silhouettes, seams, and socket axes cleanly in Blender (use [`scripts/blender_hero_kit.py`](../scripts/blender_hero_kit.py) for headless Blender 4.5 starter head/shape-keys + 5-finger hands + `Socket_Hand_R_Grip`/`Socket_Hand_L_Grip` empties, exporting GLB with explicit origin/scale/axes) or use an original/cleared VRM 1.0 for recurring hero close-ups only when it beats `rig3d_core.ts` under the same lens, lighting, and expression panel. Keep backgrounds lightweight, respect `1K` atlas defaults (justified `2K` only after close-up A/B), and never project `link_only` or `private_study` refs.

---

### Step 7 — Posing, Stepped Sakuga Timing, Secondary Motion & Expression Discipline
1. **Default Stances & Selective Frame Stepping:** Implement `setPose(pose, t)` with breathing (`chest` + subtle `hipsY` sine wave) and head micro-motion, plus `"a_pose"` for Stage 4 X-ray inspection (`f0` panel 4). When authoring snappy anime combat or holds, use **`stepPoseFrame` / `evaluateSteppedTracks` / `evaluateAnticipationEase`** (`anim3d_core.ts`) anchored explicitly to shot start frame `a` (step body/face/hands independently on twos/threes or 2–3f burst ones, NEVER stepping camera, focus, captions, or audio!).
2. **Narration Safety (`talk = false`):** Inside `cast.ts` / `setPose`, **ALWAYS** keep `setExpr(expr, t, false)` during off-screen voiceover narration! Only pass `talk = true` when that exact character is speaking an on-screen quoted line.
3. **Live Eye Gaze & 3D Head-Local Lighting:** Drive `setGaze(gx, gy)` subtly toward props, opponents, or camera (`(-0.4..0.4, -0.2..0.2)`), tune `faceShadowSoftness` (`0.085` default) for full 3D head-local SDF shadow terminator wrap across front/3-4/profile views, use `CHAR_LIGHT_CAMERA_BIAS` (`0.32` default in `world.ts`) so world lighting remains dominant, and reuse `createAnimeFaceController` with its bounded 16-entry LRU cache (calling `.dispose()` cleanly).
4. **Spring Physics:** For long hair tails, capes, coat hems, or scarves, pre-bake deterministic Verlet chains in `useMemo` with `bakeSpringChain({ jointCount, totalFrames, sampleRoot, colliders })`.

---

### Step 8 — Mandatory Stage 4 `CastSheet3D` Visual Self-Critique Gate
Render all 7 plates (`f0..f6`) of `CastSheet3D` and visually verify every check before touching Stage 5/6:
- [ ] **`f0` (Guest 4-Panel Turnaround + X-Ray):** Clean grounding at `y = 0` on pedestal; zero bald back-of-head gap in panel 3; octahedral X-ray bones centered inside limbs/torso in panel 4.
- [ ] **`f1` (Extreme Face & 3/4 Profile Close-Up):** **ZERO floating/disconnected neck gap** behind the jaw or occiput in 90° profile; character-specific jaw/chin/cheek/eye/brow proportions matching `ref_pack/` (never a generic dorito-chin clone or oversized empty forehead); clean 3D nose & ears (no blobby outline); crystal-clear eyes & brows framed cleanly by bangs; warm shadow hue (no muddy grey).
- [ ] **`f2` & `f3` (MC Turnaround + Scale Lineup):** Guest height accurately scaled next to `~1.74 m` locked Channel MC; cohesive cel shading & outline weights between MC and Guest.
- [ ] **`f4` & `f5` (8 Live Expressions):** `smirk`, `grin`, `shout`, `shock`, `intense`, `snarl`, `pain`, `smug_closed` all read unmistakably from mobile distance, with `customDraw` scars/markings intact across all 8!
- [ ] **`f6` (Close-Up Hand Grips, Wrists & Held Props):** Every gripped sword/staff sits cleanly around the hilt *below* any guard (`tsuba`), curled fingers wrap around the handle without clipping through the guard, and active blades/fruits/palm orbs align naturally outward in combat & palm poses!
- [ ] **Export `.glb` Backup:** Verify `node scripts/export_rigs_glb.mjs ...` exports cleanly with zero NaN vertices.

---

## Part 4 — Pillar 4 Engine Upgrades (`rig3d_core.ts` & `rig3d_guest_template.ts` — Live in Repo)

All core upgrades bridging our AI-sculpted rigs toward **Hoyoverse / ArcSys 10/10 studio quality** are shipped directly inside `templates/rigs3d/rig3d_core.ts` and demonstrated in `templates/rigs3d/rig3d_guest_template.ts` (100% backward-compatible with locked `rig3d_mc.ts`):

1. **Shader & Chromatic Outlines (`makeAnimeMat`, `buildAnimeFaceSdfTex`, `getHullMat`, `deriveInkColor`, `addPart`):**
   - Warm Skin SSS Terminator Band (`sssColor`, `sssStrength`, `sssWidth`), 256×256 Multi-Zone 2D SDF Face Shadow Map (`buildAnimeFaceSdfTex`), Selective HDR `emissiveMap`, View-Space MatCap (`matcapMap`, `matcapStrength`), GPU skeletal skinning (`#ifdef USE_SKINNING`), chromatic `outlineColorMix`, screen-space thickness clamping, and `gl_Position.z` anti-artifact bias.
2. **Close-Up Head, Versatile Morphology, Seamless Neck & Smooth Gaze (`buildAnimeHead3D`, `buildAnimeNeck3D`, `paintAnimeFaceTex`, `paintAnimeEyeEmissiveTex`):**
   - 8 head archetypes + continuous 3D jaw/chin/cheek/forehead/brow/nose parameters (`faceLength`, `foreheadHeight`, `cheekWidth`, `jawWidth`, `jawAngle`, `chinWidth`, `chinForward`, `noseBridge`, `browRidge`, `customRings`) + per-character 2D eye/brow/mouth layout (`eyeYFrac`, `eyeSpacing`, `eyeWidthScale`, `eyeHeightScale`, `eyeSlant`, `irisScale`, `browHeightOffset`, `browThickness`, `mouthWidthScale`, `cheekBlush`), plus embedded `occiput_socket` + `buildAnimeNeck3D` so 90° profile views never disconnect head from neck, alongside 8-vertex nose, helix ears, radial iris fibers, feathered lashes, and `0.1`-step iris gaze tracking.
3. **Hair Ribbons, Thickened Garments & Deterministic Painters (`rig3d_core.ts`):**
   - `sculptHairRibbon` (parallel-transport beveled sheets + `forkAt`), `sculptGarmentShell` (open/closed pleated shells with solid wall thickness + inner lining), `paintHairStrandTex`, and `paintClothFoldTex`.
4. **Anatomical 3-Phalanx Hands (`buildHand3D`):**
   - Upgraded from 2 to **3 anatomical phalanges** per finger/thumb (`fingers[0..4][0..2]`) + palm thenar/hypothenar pads.
5. **Continuous Multi-Bone `SkinnedMesh` Limbs (`buildSkinnedLimb`):**
   - Smooth two/multi-bone `THREE.SkinnedMesh` + synchronized `NOINK` inverted-hull outlines attached straight inside `RigJoints` (`shoulder -> elbow -> wrist`, `thigh -> knee -> ankle`).
