# Voidmetric 2.5D Layered SVG Character Guide (`Google Flow — Nano Banana 3 SVG Editor`)

Voidmetric uses **2.5D Layered SVG Puppets inside Painted 3D Worlds + 3D Signature Props** (inspired by our 700K-view Mahoraga reel). Zero 3D humanoid uncanny valley, zero broken neck seams, instant mobile readability, and pixel-faithful anime likenesses.

---

## Part 1 — Creating Layered Character SVGs (`forge-puppet-svg` OR Google Flow `Nano Banana 3`)

### Option A — Single-Image AI Puppet + 100% Code-Driven Live Facial Expressions (`whatif_cli.py forge-puppet-svg`) *(Recommended Default)*

When creating a new episode character (e.g., Johnny Joestar, Asta, Gojo, Sukuna) — **generate ONLY ONE base image** (no extra expression images needed!):

1. **Generate Base A-Pose Character Image (Mahoraga 700K Stickman-Cartoon Anime Style):**
   - **Style Recipe:** Bold thick uniform black ink outlines (`#111018`), flat cel colors with zero soft gradients, oversized expressive geometric anime head (V-chin jawline + iconic hair/hat/eyewear), rounded-rectangle torso outfit, thin tube arms angled slightly outward in a clean **A-pose** (`~25°–35°` away from body with visible white armpit gap!) with rounded shoulder caps & simple cartoon ball hands, skinny straight stick legs with a clear gap between knees/boots, facing straight forward on a **pure solid `#FFFFFF` white background** with zero floor shadow or props.
2. **Run `whatif_cli.py forge-puppet-svg` (auto-blanks baked face for live code-driven expressions by default!):**
   ```bash
   python scripts/whatif_cli.py forge-puppet-svg \
     --input projects/<slug>/ref_pack/cast/<char_id>/base.png \
     --out-svg workspace-remotion/public/assets/characters/<char_id>/guest_master.svg \
     --debug-png projects/<slug>/ref_pack/cast/<char_id>/puppet_debug.png \
     --output projects/<slug>/ref_pack/cast/<char_id>/puppet_forge_report.json
   ```
   - Automatically keys out exterior background (preserving interior whites), detects exact anatomical **neck, shoulder, elbow, wrist, hip, knee, and foot pivots** (supporting oversized stickman-cartoon heads, bald scalp highlights like Saitama, capes/cloaks, and standard anime proportions!), emits **8 unbroken core layers (`leg_R`, `leg_L`, `arm_R`, `arm_L`, `torso`, separate `hand_R`, `hand_L`, `head`) + optional `cloak_back`**, builds seamless rounded shoulder capsules tucked behind clean torso corners (zero D-arc, zero elbow/knee break cuts!), **auto-samples `skin_color` + `eye_color` and blanks the baked static face into a spotless faceplate**, traces every layer via `vtracer`, and embeds `data-pivot-x/y`, `data-elbow-x/y`, `data-knee-x/y`, `data-hand-x/y`, `data-foot-x/y`, `data-code-face="1"`, and `data-face-x/y/w/h`!
   - **Smooth GPU Elbow & Knee Deformation (ZERO Broken Limbs!):** `puppet2d_core.ts` renders `arm_R`, `arm_L`, `leg_R`, `leg_L` on subdivided `PlaneGeometry(cardW, cardH, 32, 64)` meshes deformed live by the **C1 constant-width Quadratic Bézier arc bend shader** (`uBendOrigin`, `uBendAxis`, `uBendAngle`, `uBendRadius`, aligned to each joint bisector) synced automatically via `onBeforeRender` to `joints.elbowR/L.rotation.z` and `joints.kneeR/L.rotation.z` — zero S-wiggle, zero pinching, zero elbow/knee cuts, while separate `hand_R` / `hand_L` stay sub-millimeter locked to the bent wrists!
   - **Dynamic Acting APIs (`puppet2d_core.ts`):**
     - `puppet.setGaze(gx, gy)` (`-1..+1`) tracks eyes/pupils live toward fists, props, enemies, or camera!
     - `puppet.setHandPose("L" | "R", "default" | "open" | "point" | "fist" | "peace")` swaps separate hands live in the character's exact sampled `data-hand-color` (gloves or skin)!
     - `puppet.setSquash(sx, sy)` adds live anime squash-and-stretch elasticity anchored at planted feet (`y = 0`).
     - Articulated `joints.cloakBack` (`cloak_back`) sways & ripples with GPU wind-billow (`uWaveAmp`, `uWavePhase`) automatically during walks, shocks, and attacks!
   - **`puppet2d_core.ts` Code-Driven Live Face Engine (`drawProceduralFaceCanvas`):** Automatically renders all **10 expressions** (`neutral`, `deadpan`, `smirk`, `grin`, `serious`, `intense`, `shout`, `shock`, `wince`, `smug_closed`), natural `autoBlink`, live `talk` lip-sync, comic sweat drops on `shock`, and organic hand-inked power-eye effects (`codeFace: { powerEffect: "dark_determination" | "serious_shadow" | "glow" }`) purely in Canvas2D code at 30 fps — zero extra AI image calls!
   - *(Pass `--keep-baked-face` or `--expr-*` only if you explicitly want static baked/image-swapped expressions instead.)*
   - **Mandatory Fail-Closed Gate & Visual Check:** Run `python scripts/whatif_cli.py check-puppet-svg --svg workspace-remotion/public/assets/characters/<char_id>/guest_master.svg` (MUST PASS!) AND visually inspect `--debug-png` before rendering to confirm clean neck/shoulder/elbow/wrist/hip/knee pivots, spotless green `CODE_FACE` faceplate box, and zero cape/arm whiskers!

### Option B — Google Flow (`Nano Banana 3 SVG Editor`)

1. Open **Google Flow → Tools → Nano Banana 3 → SVG Editor** (*"Transform images into SVG layers"*).
2. Generate or upload a crisp bold-ink front-facing full-body/bust anime illustration of your character (e.g. Asta, Gojo, Sukuna, Law — plus any transformation state like Black Asta or Mahoraga).
3. Use **Nano Banana 3 SVG Editor** to split and name semantic `<g id="...">` groups cleanly inside the exported `.svg`:
   - **Required Articulation Groups (`DEFAULT_SVG_LAYER_SPECS`):**
     - `cloak_back` *(optional cape/wings/hood behind torso, parented to `torso`)*
     - `hair_back` *(back locks behind head, parented to `head`)*
     - `legs` *(or split `leg_L`, `leg_R`, parented to `hips` / `legL` / `legR`)*
     - `torso` *(jacket/shirt/hoodie body)*
     - `arm_R`, `arm_L` *(articulated shoulder-to-wrist sleeves/arms)*
     - `hand_R`, `hand_L` *(hands matching `handR` / `handL` 3D prop sockets)*
     - `head` *(faceplate silhouette + neck stem)*
     - **Expression Layers (optional per-state overlays):** `face_neutral`, `face_smirk`, `face_grin`, `face_serious`, `face_intense`, `face_shout`, `face_shock`, `face_wince`, `face_smug_closed`
     - `hair_front` *(front bangs framing eyes cleanly)*
   - **Form / Transformation Groups (optional):** pass custom `layerSpecs` with `form: "base" | "awakened" | "transformed"` so `puppet.setForm(...)` switches states mid-shot cleanly!
4. Export and save `.svg` files inside `workspace-remotion/public/assets/characters/`:
   - Locked Channel MC: `public/assets/characters/mc/mc_master.svg` (optional override; built-in Mahoraga MC fallback via `buildMCPuppet2D()` is always ready!)
   - Episode Guest(s): `public/assets/characters/<char_id>/guest_master.svg`
   - Register commercial/creative rights honestly in `projects/<slug>/ref_pack/manifest.json`.

---

## Part 2 — Loading, Lighting & Posing in `puppet2d_core.ts`

1. **Frame-0 Async Preload (for `.svg` files fetched via URL):**
   Await `loadGuestPuppet2D(staticFile("assets/characters/<char_id>/guest_master.svg"))` and `loadMCPuppet2D(...)` inside outer React `delayRender()` BEFORE mounting `<ThreeCanvas>` (same pattern as `.glb` props).
   For instant synchronous grayboxing/CastSheet renders or custom Canvas2D vector rigs, `buildMCPuppet2D()` and `buildGuestPuppet2D()` render immediately with zero network wait.
2. **Scene Lighting & GPU Emotional Drain (`makePuppetCardMat`):**
   - `world.ts` syncs `CHAR` (`shade.ts`) and `ANIME_LIGHT` (`anime_mat_core.ts`) every frame so every 2.5D puppet receives real 3D sun tint, side directional gradient, and rim highlights while keeping black ink outlines crisp.
   - Use **`puppet.setSaturation(0..1)`** (Mahoraga `0:48–0:55` horror greyscale drain!) and **`puppet.setTint(hex)`** smoothly in `cast.ts`.
3. **Camera Alignment (`faceCamera`):**
   - Call `puppet.faceCamera(cam)` inside `EpisodeCast.place(...)` so 2.5D character layers stay upright toward the camera during orbiting 3D camera moves.
4. **Stepped Sakuga Posing & Transformations:**
   - Call `puppet.setPose(pose, stepPuppetFrame(f, shotStart, 2) / 30)` for crisp animated holds on twos/threes (never stepping camera, captions, or audio).
   - Call `puppet.setExpr(expr, f / 30, false)` during narrator-only voiceover (`talk = true` ONLY when that exact character is speaking!).
5. **Attaching 3D Hero Props (`backSocket`, `handR`, `handL`):**
   - **Behind-the-head 3D artifacts** (Mahoraga's Dharma Wheel, halo rings, floating grimoire, spirit wings): attach directly to **`puppet.joints.backSocket`**!
   - **Held 3D weapons/relics** (Asta's Demon-Slayer Sword, Law's Kikoku, coffee mug): build bespoke multi-part 3D geometry in `world.ts` / props module and socket cleanly onto **`puppet.joints.handR`** / **`puppet.joints.handL`** via **`attachThroughGrip`** / **`attachToHand`** (`props3d_core.ts`), verified by `check-grips --require-grips`!
6. **2.5D Graphic VFX & HUD Cards:**
   - Use **`createComicImpactCard`**, **`createAnimeHUDCard`** (e.g., *NEURAL ADAPTATION LOG* slashing statuses to `DELETED`), and **`createSpeedLinesCard`** on layer `NOINK` alongside full 3D `vfx3d.ts` / `particles3d.ts` / `destruct3d.ts` world effects!

---

## Part 3 — Mandatory Stage 4 `CastSheet3D` Self-Critique Gate

Inspect all **7 plates (`f0..f6`)** of `CastSheet3D` before authoring `story.ts` / `world.ts`:
- [ ] **`f0`:** Clean feet grounding at `y = 0`, crisp ink readability across idle, power action, flipped punch, and desaturated state (`setSaturation(0.08)`).
- [ ] **`f1`:** Extreme face close-ups (`smirk` vs awakened `intense`), razor-clean SVG/vector linework, clear eyes/brows behind bangs.
- [ ] **`f2` & `f3`:** Locked Channel MC (`buildMCPuppet2D` / Nano Banana MC) and accurate guest-to-MC height ratio.
- [ ] **`f4` & `f5`:** All 8 expressions read unmistakably at mobile size with `talk = false`.
- [ ] **`f6`:** 3D held weapon/relic (`handR`/`handL`) and back props (`backSocket`) align cleanly without clipping through the character silhouette.
