# Voidmetric Pillar 5 — Engine 1 Top-0.1% Anime VFX, Particles, Sakuga & Destruction Guide

> **Architecture Choice (Engine 1 — Pure Three.js / GLSL / `three.quarks` / `three-pinata` / `Rapier3D` / `SakugaOverlay`):**
> **Zero Blender, zero external pre-baked flipbook apps, zero broken cloud paths.** Every shader, particle atlas, destruction rig, energy beam, vertex-displaced explosion, slash ribbon, and impact frame is authored directly in deterministic TypeScript/GLSL, running 100% identically in cloud sandboxes (`swangle`) and local RTX 4060 2K GPU renders (`Voidmetric PC Render Studio`).

---

## Part 1 — Inventory & Honest Audit of Engine 1 Today

### 1.1 Existing Engine 1 Modules
| Module | Exported Primitives | Current Strength | Gap vs Top-0.1% (*Ufotable / MAPPA / Bleach TYBW*) |
|---|---|---|---|
| `templates/vfx/vfx3d_core.ts` | `setNoInkTree`, `NOISE_GLSL`, `getGlowSpriteTex`, `createCustomVFXMat`, `createLimbSmearRibbon`, `createAfterImageMat`, `createToonVFXMat`, `createSlashArcMesh`, `createBranchingBoltRig`, `createFlipbookVFX` | Clean `NOINK` isolation (prevents world `InkPass` outlining glow/energy); great cel erosion (`createToonVFXMat`) and limb smears. | Missing **vertex-displaced billowing cel fireball/smoke plumes** in GLSL, **beam/laser rigs** (`core + helical coils`), **stylized volumetric barrier/aura domes**, **ground shockwave/crater crack decals**, **smooth sub-frame HDR flipbook blending**, and `createBranchingBoltRig` uses blocky 4-sided `CylinderGeometry` prisms (seen in `vfx-showcase`). |
| `templates/vfx/particles3d_core.ts` | `getAnimeStarTex`, `getToonCellTex`, `createDeterministicQuarksRig` (`billboard`, `stretched`, `trail`, `mesh`, `horizontal`, `vertical`) | Mulberry32 deterministic seeking under parallel Remotion workers (`--concurrency=4`). | **Does NOT wire `uTileCount` / `vTileCount` / `FrameOverLife`** (so particles only show static sprites instead of animated frame-by-frame cel smoke/fire/slash flipbooks!), lacks **`EmitSubParticleSystem`** multi-stage bursts, lacks **`ApplyCollision`** ground spark bounce, lacks **sword-spark needle / blossom / ink-splatter sprites**, and lacks **multi-frame impact burst waves**. |
| `templates/vfx/destruct3d_core.ts` | `createVoronoiFracture`, `createPlaneSlice`, `runMeshCSG`, `bakeRapierDestruction` | Bit-deterministic `@dimforge/rapier3d-compat` WASM bake + `@dgreenheck/three-pinata` 3D/2.5D Voronoi + `three-bvh-csg`. | Flying shards lack **optional inverted-hull cel ink outlines** (unlined shards look foreign next to cel characters!), `createPlaneSlice` only supports **single-cut planes** (no multi-angle anime cleave cross-hatching), and `bakeRapierDestruction` doesn't emit **deterministic floor-collision impact events** for synced dust puffs & audio thuds. |
| `templates/composition/sakuga_fx.tsx` | `applyHitStop`, `impactFilterAt`, `SakugaOverlay` (`ImpactFrameCue`, `SpeedlineCue` Kanada wedges, `KiteBoltCue`, `flash`) | Real frame-freeze physics (`applyHitStop`), clumped unequal Kanada wedges, thick-thin-thick angular kite-bolts + flying shards. | Missing **Yutapon chromatic/ink-wash impact styles** (`"bw_chromatic"`, `"yutapon_wash"`), missing **razor screen-cut slash lines** (`SlashScreenCutCue`), and `SpeedlineCue` has static center/no spiral twist tracking. |
| `templates/engine/filmoptics.ts` | `FilmOpticsEffect` (`SHOCKWAVES` ragged refraction shockwaves, 3-scale halation, CA, grain) | Screen-space shockwaves bend real background + foreground refractively. | Needs documented timing coordination with `SHOCKWAVES`, `HIT_STOPS`, `IMPACT_FRAMES`, and 3D `createShockwaveDecalRig`. |

---

## Part 2 — Verified GitHub & Open-Source Research Blueprint (Engine 1 Stack)

Every technique below comes directly from inspected open-source WebGL / Three.js / VFX engineering repositories and installed `three.quarks` / `three-pinata` / `rapier3d` modules:

| Repository / Package | Key Engineering Technique | How Engine 1 Applies It (Zero External Apps) |
|---|---|---|
| **[`craftedbygc/stylized-webgl-components`](https://github.com/craftedbygc/stylized-webgl-components)** | Zero-baked-texture anime GLSL components: hard-edged stylized ripples, `gl_PointCoord` star sparkles, procedural energy boundaries without blur. | Guides procedural cel erosion borders, SDF shock rings, and crisp thresholded cutoff edges in `vfx3d_core.ts`. |
| **[`MRRengi/rng-vfx`](https://github.com/MRRengi/rng-vfx)** | Game VFX readability discipline: **3-stage silhouette separation** (telegraph/windup -> high-contrast impact peak -> lingering tail), strict Big/Medium/Small hierarchy, camera-distance readability. | Mandatory 3-beat staging contract in Step 1 below: never drop an isolated glowing sphere on frame 1 without windup + crisp ink contrast! |
| **[`Alchemist0823/three.quarks`](https://github.com/Alchemist0823/three.quarks)** *(installed in `package.json`)* | **`uTileCount` + `vTileCount` + `FrameOverLife`** (animates Canvas2D procedural sprite-sheet atlases frame-by-frame!), **`EmitSubParticleSystem`** (`Death`/`Birth` cascading spark trails), **`ApplyCollision`** (ground spark bounce), **`WidthOverLength`** (`Trail` taper), **`SizeBySpeed`**. | Generate **procedural 4×4 / 6×4 RGBA cel fire, smoke curl, and ink-splat sprite-sheet atlases in Canvas2D**, then animate every particle cleanly via `FrameOverLife` inside `particles3d_core.ts`! Zero Blender needed! |
| **[`achrefelouafi/LinearAbiltyCastingExtendedThreeJS`](https://github.com/achrefelouafi/LinearAbiltyCastingExtendedThreeJS)** | Pure Three.js + custom GLSL linear beams, casting rings, helical energy trails, and layered projectile core/sheath shaders. | Blueprint for `createEnergyBeamRig` (core cylinder + helical twisted UV scrolls + muzzle rings + impact bloom flare). |
| **[`SahilK-027/Lightning-VFX`](https://github.com/SahilK-027/Lightning-VFX)** | Procedural branching jagged bolts paired with ground fracture decals, dynamic sparks, and camera impact timing. | Upgrades `createBranchingBoltRig` from blocky 4-side cylinders to sharp **Ribbon/Kite-Cross-Section tapered jagged 3D splines** + paired `createShockwaveDecalRig` ground cracks. |
| **[`indieshade/Unity_Shader_Library_Zoroiscrying`](https://github.com/indieshade/Unity_Shader_Library_Zoroiscrying)** & **[`reeboolabs/reeboo-stylized-vfx-free`](https://github.com/reeboolabs/reeboo-stylized-vfx-free)** & **`WorldOfZero`** | **Vertex-displaced anime fireballs** (subdivided icosphere + 3D noise vertex extrusion + stepped cel color ramp + noise alpha erosion dissolve), **Genshin/ZZZ razor flare streaks**, **Yutapon cubes** stretched along velocity vector (`v = p_t - p_{t-1}`). | Blueprint for **`createVertexExplosionRig`** (pure Three.js GLSL vertex displacement + ink Fresnel + quantized fire-to-smoke dissolution!) and **velocity-aligned Yutapon debris cubes** (`RenderMode.Mesh` + `SizeBySpeed` / custom shader). |
| **[`dgreenheck/three-pinata`](https://github.com/dgreenheck/three-pinata)** + **[`dimforge/rapier3d`](https://github.com/dimforge/rapier3d)** + **[`gkjohnson/three-bvh-csg`](https://github.com/gkjohnson/three-bvh-csg)** *(installed)* | Keep shards at **10–45 per break** (`2.5D` mode for thin slabs/walls/glass!), ensure manifold closed inputs (`BoxGeometry` / extruded closed shapes / `loftRings`), sequential multi-plane slicing, and Rapier `convexHull` rigid-body collision tracks. | Upgrades `destruct3d_core.ts` with optional cel ink outlines on shards, `createMultiSliceRig` cross-hatch cleaves, and recorded ground collision `impactEvents` for dust puffs + audio sync! |

---

## Part 3 — Full Step-by-Step Guide (Authoring Top-0.1% Engine 1 VFX & Destruction)

Follow this **7-step workflow** when adding any combat clash, explosion, destruction, domain effect, or elemental power in `world_fx.ts`, `world.ts`, and `story.ts`:

### Step 1 — Plan the 3-Beat Sakuga Anatomy + Big / Medium / Small Hierarchy (`MRRengi` + `Sakuga`)
Every hero VFX shot MUST decompose into **3 readable temporal stages** (never a flat constant glow):
1. **Anticipation / Telegraph (`6–14 f`):** Inward implosion particles (`rate > 0`, negative radial speed or inward `OrbitOverLife`), charging rim light, sword draw glint (`getAnimeStarTex` / glowing blade edge), narrow Kanada speedlines winding up.
2. **Impact / Peak (`2–5 f`):** `applyHitStop(f, HIT_STOPS)` holds characters for `3–4` frames while **2–3 frame `IMPACT_FRAMES`** + `KITE_BOLTS` + `FilmOpticsEffect` `SHOCKWAVES` + 1-shot GPU spark burst fire on the exact contact frame!
3. **Erosion / Follow-Through (`18–45 f`):** Noise-eroded cel smoke clouds (`FrameOverLife` / `createVertexExplosionRig`), trailing `createLimbSmearRibbon` arcs (`12–18 f` dry brush bristles), settling `Rapier3D` rubble + drifting embers.

Apply **Big / Medium / Small (60 / 30 / 10) Contrast:**
- **Big:** Primary slash arc / beam / explosion core (`NOINK`, high contrast dark ink rim vs white-hot core).
- **Medium:** Orbiting helical ribbons, secondary `createToonVFXMat` energy shells, fracturing masonry slabs.
- **Small:** `40–100` stretched needle sparks (`spriteStyle: "spark_needle"`), angular ink shards, tiny floating embers/petals (`bms` distribution).

### Step 2 — Respect Layer `NOINK` & `BloomEffect` Threshold (`1.0`)
- Call `setNoInkTree(vfxRoot)` on **EVERY** particle system, ribbon, bolt, explosion dome, decal, and additive shader mesh so `InkPass` (layer `0`) NEVER draws dirty gray outlines around energy.
- **HDR Bloom Control:** `ShortTemplate.tsx` sets `BloomEffect` `luminanceThreshold = 1.0`. Multiply core colors by `1.4–2.6` (e.g. `col * 2.1`) **only** on inner hot cores/sparks/lightning centers; keep outer ink edges & dark smoke puffs below `0.85` so ink lines stay razor black against blooming cores!
- On **solid physical rubble** (`createVoronoiFracture`, `createPlaneSlice`, `bakeRapierDestruction`), attach cel toon materials + optional `outline: 0.004` (`NOINK` inverted hull OR keep shards on layer `0` if using painted world stone material so `InkPass` inks every broken fracture edge automatically!). Never add supernatural magic, energy domes, or glowing overlays to grounded realistic episodes.

### Step 3 — Use Procedural Animated Flipbooks in `three.quarks` (Zero Blender!)
Instead of static fuzzy dots (`getGlowSpriteTex`), drive `particles3d_core.ts` with procedural **Canvas2D 4×4 sprite-sheet generators** + `uTileCount: 4, vTileCount: 4, FrameOverLife`:
- **Animated Cel Smoke Puffs:** Morphing multi-lobe ink-rimmed smoke curls that billow and dissolve cleanly into wisps across cells `0..15`.
- **Animated Fire Licks / Plasma Tongues:** Twisted flame silhouettes that whip, split, and evaporate across life `0..1`.
- Pair parent explosion puffs with **`EmitSubParticleSystem`** (`SubParticleEmitMode.Death`) or staggered `bursts` so heavy smoke spawns secondary ember sparks cleanly.

### Step 4 — Build Volumetrics & Slashes in Pure 3D GLSL (`vfx3d_core.ts`)
- **Melee / Blade Combos:** Drive `createLimbSmearRibbon` from `bone.localToWorld(...)` (`root.updateMatrixWorld(true)` FIRST!) paired with angled `createSlashArcMesh` (`progress` snapping fast `0.0 -> 0.45` in `4 f`, then cel-eroding `0.45 -> 1.0` over `10 f`).
- **Beams & Energy Blasts:** Use `createEnergyBeamRig` (white-hot HDR core + cel-eroded outer sheath + dual helical orbiting ribbons + muzzle shock torus).
- **Explosions & Smoke Plumes:** Use `createVertexExplosionRig` (GLSL 3D FBM normal displacement pushing icosphere vertices outward into billowing cel blobs while fragment step-bands shade core yellow/white -> mid orange/magenta -> dark ink rim + FBM alpha dissolve!).
- **Aura Domes / Barriers / Energy Sheaths / Ground Impacts (Pure Low-Level Primitives):**
  - When authoring translucent spatial domes or barrier fields around characters via **`createEnergyShellMesh`**, explicitly tune its continuous optical parameters so interior faces/hair stay razor-clear while the outer boundary glows: keep **`interiorAlpha` near `0.00–0.04`**, **`noiseOpacity` low (`0.04–0.12`)**, high **`rimPower` (`3.0–5.0`)**, crisp **`rimAlpha` (`0.85–0.98`)**, **`doubleSide: true`**, and **`floorY`**. Parent episode VFX inside **`world.vfxRoot`** so **`EpisodeVfxCompare3D`** (`vfxDisabled`) can render clean paired VFX-ON vs. VFX-OFF face/contact reference plates! Pair barriers with a bespoke procedural ground/equatorial ring (`RingGeometry` + `createCustomVFXMat`) if the canon ability slices or outlines the floor. Note: `createEnergyShellMesh.update` preserves caller `mesh.scale` unless `pulseScale` is passed.
  - For **ability coatings around bespoke weapons or limbs** (aura blades, flames, arcs), compose custom cel shaders (`createCustomVFXMat`), tapered lofted sleeves, or ribbon trails parented directly inside the weapon/hand socket (`attachThroughGrip` / `attachToHand`), never detached world spheres.
  - For shockwaves and craters, pair **`createShockwaveDecalRig`** with fine-radius tapered **`createBranchingBoltRig`** (`radius: 0.012–0.018`, never oversized `0.03+` blocky pipe fences!).

### Step 5 — Stage Destruction (`destruct3d_core.ts`) with Clean Manifolds & Synced Collision Puffs
- Only pass **watertight manifold** meshes (`BoxGeometry`, `CylinderGeometry`, closed `loftRings`, CSG shapes) into `createVoronoiFracture` / `bakeRapierDestruction`.
- Use `mode: "2.5D"` + `fragmentCount: 16–32` for thin glass mirrors, doors, ice walls, and floors; `mode: "3D"` for boulders, pillars, and crates.
- Bake **`bakeRapierDestruction`** once inside `useMemo` / async scene init (await before mounting `<ThreeCanvas>` if async WASM hasn't warmed up!), pass scene `colliders` so rubble bounces off desks/stairs, and read **`rig.impactEvents`** to trigger `createShockwaveDecalRig` dust puffs + `audio_cues.json` concrete thud SFX on exact impact frames!
- For anime multi-slash **Cleave/Dismantle** moments, use **`createMultiSliceRig`** with 2–4 intersecting planes staggered by `2–4` frames, holding intact tension for `6` frames (`delayFrames`) before sliding & scattering!

### Step 6 — Lock Screen-Space Sakuga Frames (`sakuga_fx.tsx`) + `FilmOpticsEffect` + Camera Shake
On major hits (`IMPACT_FRAMES`), align all 4 layers to the **exact same frame `f_hit`**:
1. `HIT_STOPS`: `[{ f: f_hit, dur: 4 }]` -> wraps `animFrame = applyHitStop(f, HIT_STOPS)` around character acting + melee smears (NOT camera shake!).
2. `IMPACT_FRAMES`: `[{ f: f_hit, dur: 3, style: "bw_invert" | "bw_chromatic" | "yutapon_wash" }]`.
3. `KITE_BOLTS` + `SlashScreenCutCue` + `SPEEDLINES` (`kanada_wedges`).
4. `SHOCKWAVES` in `story.ts` + `applyImpactKicks15Hz` in `cam3d_core.ts`!

---

## Part 4 — Engine 1 Top-0.1% Upgrades (`vfx3d_core.ts`, `particles3d_core.ts`, `destruct3d_core.ts`, `sakuga_fx.tsx` — Live in Repo)

All Engine 1 VFX & Destruction upgrades are shipped natively in `templates/vfx/` & `templates/composition/sakuga_fx.tsx`:
1. **`templates/vfx/vfx3d_core.ts`:**
   - Upgraded **`createFlipbookVFX`** with `hdrBoost`, `toneMapped: false`, and `smoothBlend` sub-frame UV cross-fade interpolation.
   - Upgraded **`createBranchingBoltRig`** with anisotropic 6-side kite-diamond taper + `hdrBoost` white core + chromatic halo.
   - Added **`createVertexExplosionRig`** (GLSL 3D FBM vertex-displaced billowing fireball / cel smoke dome with stepped cel bands + dark ink Fresnel + noise dissolve).
   - Added **`createEnergyBeamRig`** (white-hot HDR core + scrolling plasma sheath + dual helical orbiting ribbons + muzzle shock torus).
   - Added **`createEnergyShellMesh`** (scrolling FBM barrier/domain dome with ink Fresnel border + `floorY` feathering).
   - Added **`createShockwaveDecalRig`** (radial jagged ground fracture decal + expanding cel shock ring on `NOINK`).
2. **`templates/vfx/particles3d_core.ts`:**
   - Upgraded **`spriteStyle`** with **`"spark_needle"`** (`getSparkNeedleTex`), **`"petal"`** (`getPetalSpriteTex`), **`"cel_smoke_flipbook"`** (`getCelSmokeFlipbookTex` 4×4 animated smoke curl atlas), and **`"cel_fire_flipbook"`** (`getCelFireFlipbookTex` 4×4 animated flame lick atlas), wired automatically to `uTileCount`, `vTileCount`, `blendTiles`, and **`FrameOverLife`**.
   - Added **`hdrBoost`**, multi-time **`bursts`**, **`floorBounceY`** (`ApplyCollision`), and automatic trail taper (`WidthOverLength`).
3. **`templates/vfx/destruct3d_core.ts`:**
   - Added optional **inverted-hull cel ink outlines** (`outline`, `outlineColor`) on fractured shards via `attachShardInkHull`.
   - Added **`createMultiSliceRig`** (multi-plane cross-hatch anime cleave slicing).
   - Extended **`bakeRapierDestruction`** with deterministic **`impactEvents`** (`{ frame, pos, speed }`) for synced dust puffs & audio thuds.
4. **`templates/composition/sakuga_fx.tsx`:**
   - Added **`"bw_chromatic"`** & **`"yutapon_wash"`** styles to `ImpactFrameCue` / `impactFilterAt` + radial Yutapon dry-brush wash overlay.
   - Added **`SlashScreenCutCue`** (razor diagonal blade cut flash across screen).
   - Added **`focusTrack`** & **`twistDeg`** to `SpeedlineCue`.
