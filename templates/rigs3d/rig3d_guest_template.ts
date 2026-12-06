// Voidmetric 3D Anime Guest Character Rig Template (Hoyoverse / Arc System Works Studio 3D Style)
// Duplicate & customize this file for each episode's iconic anime/manga character (e.g. Senku, Gojo, Sukuna, Goku, Aizen).
//
// MANDATORY ANIME ACCURACY, FACE, GARMENT & PROPORTION RULES:
// 1. ALWAYS use `buildAnimeHead3D()` + `createAnimeFaceController()` + `makeAnimeMat({ isFace: true })` from `rig3d_core.ts`
//    for humanoid anime characters! Never sculpt a head from plain circular rings or a sphere.
// 2. Use `customDraw` inside `createAnimeFaceController()` for signature facial markings (stone cracks, curses, scars)
//    so markings persist across ALL 10 live expressions + auto-blink + lip-flap.
// 3. Use `sculptHairRibbon` + `paintHairStrandTex` + `makeAnimeMat({ isHair: true })` for sharp beveled anime locks & bangs
//    over a scalp-hugging crown dome — zero spherical clumps, zero bald patches!
// 4. Use `sculptGarmentShell` + `paintClothFoldTex` + `deriveInkColor` for layered jackets, haori, skirts, belts & chromatic ink.
// 5. Eliminate bare ball-joints on elbows/knees/shoulders via `buildSkinnedLimb` or sculpted sleeve/collar bridges.
import * as THREE from "three";
import {
  AnimeExpr,
  AnimeRig3D,
  RigJoints,
  RingSpec,
  addPart,
  applyXRayMode,
  attachBoneVisualizer,
  buildAnimeHead3D,
  buildAnimeNeck3D,
  buildHand3D,
  buildSkinnedLimb,
  createAnimeFaceController,
  deriveInkColor,
  loftRings,
  makeAnimeMat,
  paintClothFoldTex,
  paintHairStrandTex,
  sculptGarmentShell,
  sculptHairRibbon,
  sculptLimbGeo,
} from "./rig3d_core";

export function buildGuestRig3D(opts?: { intense?: boolean; claws?: boolean; expr?: AnimeExpr }): AnimeRig3D {
  const root = new THREE.Group();
  root.name = "GuestAnimeRig3D";

  // Chromatic ink harmony (never harsh dead-black lines over warm peach skin or silver hair!)
  const skinInk = deriveInkColor("#f5d0b5", "#24101c", 0.42);
  const hairInk = deriveInkColor("#e6ecfa", "#212542", 0.48);
  const shirtInk = deriveInkColor("#eef0f6", "#1d2036", 0.38);
  const coatInk = deriveInkColor("#222940", "#0c0f1a", 0.30);

  const mSkin = makeAnimeMat({
    color: "#f5d0b5",
    shadowColor: "#c89074",
    rimColor: "#ffe8d6",
    rimPower: 3.4,
    rimStrength: 0.38,
    specStrength: 0.05,
    sssColor: "#f07254",
    sssStrength: 0.24,
    outlineColor: skinInk,
  });

  const defaultExpr: AnimeExpr = opts?.expr ?? (opts?.intense ? "snarl" : "smirk");
  // Customize per-character eye & brow layout from `ref_pack/` (never leave default generic face across characters!)
  const faceCtrl = createAnimeFaceController({
    skinColor: "#f5d0b5",
    skinShade: "#d49a7c",
    irisColor: opts?.intense ? "#d62cff" : "#2278ff",
    irisInnerColor: opts?.intense ? "#ff9eff" : "#8ee6ff",
    irisDarkColor: opts?.intense ? "#3b0652" : "#0b2458",
    browColor: "#1d1a26",
    expr: defaultExpr,
    eyeShape: "sharp_shonen",
    eyeScale: 1.0,
    eyeYFrac: 0.535, // balanced anime eye line (lower value raises eyes to reduce empty forehead!)
    eyeSpacing: 1.0,
    eyeWidthScale: 1.02,
    eyeHeightScale: 0.94,
    eyeSlant: 0.22, // positive = crisp tsurime outer lift; negative = softer tareme eyes
    irisScale: 0.92,
    lashWeight: 1.0,
    browHeightOffset: -4,
    browThickness: 1.0,
    mouthWidthScale: 0.96,
    cheekBlush: 0.35, // set 0 for cool/stoic characters; higher for youthful/warm leads
  });

  const mFace = makeAnimeMat({
    color: "#ffffff",
    shadowColor: "#cfa088",
    map: faceCtrl.initialTex,
    emissive: opts?.intense ? "#e058ff" : "#30b8ff",
    emissiveIntensity: opts?.intense ? 1.15 : 0.28,
    emissiveMap: faceCtrl.getEmissiveTexture(defaultExpr, false, [0, 0]),
    rimColor: "#ffe8d6",
    rimPower: 3.6,
    rimStrength: 0.30,
    specStrength: 0.04,
    sssColor: "#f07254",
    sssStrength: 0.24,
    outlineColor: skinInk,
    isFace: true,
  });
  faceCtrl.attachMaterial(mFace);

  const shirtTex = paintClothFoldTex({
    baseColor: "#eceef4",
    foldColor: "#c6cce0",
    seamColor: "#6e7898",
    buttons: 3,
    seed: 14,
  });
  const mShirt = makeAnimeMat({
    color: "#ffffff",
    shadowColor: "#aeb8d4",
    map: shirtTex,
    rimColor: "#ffffff",
    rimPower: 3.2,
    rimStrength: 0.32,
    specStrength: 0.0,
    outlineColor: shirtInk,
  });

  const coatTex = paintClothFoldTex({
    baseColor: "#242c44",
    foldColor: "#15192a",
    seamColor: "#0c0f1b",
    trimColor: "#4c6296",
    pocketFlaps: false,
    seed: 29,
  });
  const mCoat = makeAnimeMat({
    color: "#ffffff",
    shadowColor: "#5c6484",
    map: coatTex,
    rimColor: "#98acff",
    rimPower: 2.9,
    rimStrength: 0.44,
    specStrength: 0.0,
    outlineColor: coatInk,
  });

  const mCollar = makeAnimeMat({
    color: "#323b5a",
    shadowColor: "#171c2e",
    rimColor: "#b4c4ff",
    rimPower: 2.9,
    rimStrength: 0.48,
    specStrength: 0.0,
    outlineColor: coatInk,
  });

  const mPants = makeAnimeMat({
    color: "#1b2030",
    shadowColor: "#0c0e18",
    rimColor: "#7e8fd4",
    rimPower: 3.1,
    rimStrength: 0.38,
    specStrength: 0.0,
    outlineColor: "#0c0e18",
  });

  const mLeather = makeAnimeMat({
    color: "#1e1a24",
    shadowColor: "#0d0a12",
    rimColor: "#c4b6e0",
    rimPower: 3.4,
    rimStrength: 0.30,
    specStrength: 0.24,
    specSize: 0.91,
    outlineColor: "#0c0912",
  });

  const mGold = makeAnimeMat({
    color: "#e6b84c",
    shadowColor: "#8c5c1a",
    rimColor: "#fff2c2",
    rimPower: 2.5,
    rimStrength: 0.55,
    specStrength: 0.55,
    specSize: 0.88,
    metalness: 0.86,
    outlineColor: "#2b1c0a",
  });

  const hairTex = paintHairStrandTex({
    baseColor: "#e8eefc",
    rootShadowColor: "#9aa8cc",
    tipColor: "#d0dcf8",
    highlightColor: "#ffffff",
    strandCount: 44,
    seed: 21,
  });
  const mHairCrown = makeAnimeMat({
    color: "#e8eefc",
    shadowColor: "#95a4ca",
    rimColor: "#ffffff",
    rimPower: 2.5,
    rimStrength: 0.58,
    specStrength: 0.12,
    specSize: 0.90,
    isHair: true,
    hairRingColor: "#fff9f4",
    hairRingStrength: 0.44,
    hairRingShift: 0.08,
    outlineColor: hairInk,
  });
  const mHair = makeAnimeMat({
    color: "#ffffff",
    shadowColor: "#8e9fc6",
    map: hairTex,
    rimColor: "#ffffff",
    rimPower: 2.5,
    rimStrength: 0.62,
    specStrength: 0.16,
    specSize: 0.90,
    isHair: true,
    hairRingColor: "#fff9f4",
    hairRingStrength: 0.52,
    hairRingShift: 0.10,
    outlineColor: hairInk,
  });

  // ---- Sleek 7-Head-Tall Shonen Skeleton Hierarchy (~1.78 m) ----
  const hips = new THREE.Group();
  hips.position.set(0, 0.99, 0);
  root.add(hips);

  const spine = new THREE.Group();
  spine.position.set(0, 0.07, 0);
  hips.add(spine);

  const chest = new THREE.Group();
  chest.position.set(0, 0.27, 0);
  spine.add(chest);

  const neck = new THREE.Group();
  neck.position.set(0, 0.23, 0);
  chest.add(neck);

  const head = new THREE.Group();
  head.position.set(0, 0.095, 0);
  neck.add(head);

  // Pelvis trousers + Structured Belt + Brushed Gold Buckle
  const pelvisRings: RingSpec[] = [
    { y: -0.07, rx: 0.132, rz: 0.096 },
    { y: 0.01, rx: 0.138, rz: 0.100 },
    { y: 0.088, rx: 0.128, rz: 0.092 },
  ];
  addPart(hips, loftRings(pelvisRings, 24), mPants, { outline: 0.0046, name: "pelvis" });
  addPart(
    hips,
    loftRings(
      [
        { y: 0.056, rx: 0.133, rz: 0.096 },
        { y: 0.092, rx: 0.131, rz: 0.094 },
      ],
      26
    ),
    mLeather,
    { outline: 0.0036, name: "belt" }
  );
  addPart(hips, new THREE.BoxGeometry(0.052, 0.042, 0.014), mGold, {
    pos: [0, 0.074, 0.095],
    outline: 0.0026,
    name: "belt_buckle",
  });

  // Fitted Inner Shirt Torso (cleanly inset >=1.2 cm inside outer_coat wall so ZERO chest/back clipping occurs!)
  const torsoRings: RingSpec[] = [
    { y: -0.015, rx: 0.120, rz: 0.084 },
    { y: 0.18, rx: 0.114, rz: 0.080 },
    { y: 0.41, rx: 0.178, rz: 0.098 },
    { y: 0.485, rx: 0.128, rz: 0.082 },
  ];
  addPart(spine, loftRings(torsoRings, 28), mShirt, { outline: 0.0044, name: "inner_shirt" });

  // Open Tailored Shonen Coat Shell (`sculptGarmentShell`: strictly wrapped outside inner_shirt with solid cloth wall!)
  const coatShellGeo = sculptGarmentShell(
    [
      { y: -0.175, rx: 0.186, rz: 0.130, zOff: -0.008, foldAmp: 0.060, foldFreq: 8, hemWave: 0.012 },
      { y: -0.015, rx: 0.158, rz: 0.112, zOff: -0.004, foldAmp: 0.036, foldFreq: 8 },
      { y: 0.18, rx: 0.142, rz: 0.102, foldAmp: 0.018, foldFreq: 8 },
      { y: 0.41, rx: 0.205, rz: 0.125, foldAmp: 0.008, foldFreq: 6 },
      { y: 0.50, rx: 0.162, rz: 0.106 },
    ],
    { rSegs: 40, openFrontAngle: 0.72, hemOpenExtra: 0.34, thickness: 0.006 }
  );
  addPart(spine, coatShellGeo, mCoat, { outline: 0.0046, name: "outer_coat" });

  // Structured Asymmetric Open Coat Lapels & Upturned High Collar (thickness = 0.0048 -> solid sculpted brim!)
  const collarGeo = sculptGarmentShell(
    [
      { y: 0.205, rx: 0.080, rz: 0.080 },
      { y: 0.265, rx: 0.096, rz: 0.092, hemWave: 0.008 },
    ],
    { rSegs: 28, openFrontAngle: 0.78, hemOpenExtra: -0.18, thickness: 0.0048 }
  );
  addPart(chest, collarGeo, mCollar, { outline: 0.0038, name: "high_collar" });

  // Metallic twin collar pins
  for (const sgn of [-1, 1] as const) {
    addPart(chest, new THREE.CylinderGeometry(0.008, 0.008, 0.006, 10), mGold, {
      pos: [sgn * 0.062, 0.215, 0.072],
      rot: [Math.PI * 0.5, 0, sgn * 0.32],
      outline: 0.002,
    });
  }

  // Continuous anatomical anime neck flaring cleanly into chest/collar below and seating deeply inside skull base above (ZERO profile gap!)
  buildAnimeNeck3D(neck, head, mSkin, {
    headScale: 1.0,
    radiusScale: 1.0,
    neckOffsetZ: -0.020,
    collarFlare: 1.0,
    outline: 0.0034,
    outlineColor: skinInk,
  });

  // ---- STUDIO 3D ANIME HEAD (Customize archetype + jaw/chin/cheek/brow/nose proportions to match target character's ref_pack!) ----
  buildAnimeHead3D(head, mFace, mSkin, {
    archetype: "shonen_male",
    scale: 1.0,
    widthScale: 0.97,
    jawSharpness: 1.02,
    faceLength: 1.0,
    foreheadHeight: 0.91,
    craniumDepth: 1.0,
    cheekWidth: 0.98,
    jawWidth: 0.95,
    jawHeight: 1.0,
    jawAngle: 1.0,
    chinWidth: 0.94,
    chinForward: 0.0,
    noseScale: 0.98,
    noseBridge: 1.04,
    browRidge: 0.95,
    earScale: 1.0,
    neckSocket: true,
    outline: 0.0038,
    outlineColor: skinInk,
  });

  // ---- Sculpted Crown Cap (Curved Hairline framing natural forehead height!) + Layered Beveled Hair Ribbons ----
  const hairCapRings: RingSpec[] = [
    {
      y: 0.155,
      rx: 0.098,
      rz: 0.106,
      zOff: -0.009,
      // Front hairline arches cleanly behind upper bangs so bangs drape natural forehead with zero bald gap!
      yMod: (th) => (Math.sin(th) > 0 ? 0.026 * Math.sin(th) : -0.068 * Math.pow(-Math.sin(th), 0.9)),
    },
    { y: 0.190, rx: 0.097, rz: 0.108, zOff: -0.011 },
    { y: 0.220, rx: 0.082, rz: 0.094, zOff: -0.012 },
    { y: 0.240, rx: 0.052, rz: 0.062, zOff: -0.010 },
    { y: 0.250, rx: 0.014, rz: 0.018, zOff: -0.008 },
  ];
  addPart(head, loftRings(hairCapRings, 32), mHairCrown, { outline: 0.0036, name: "hair_crown_cap" });

  // Sweeping Layered Crown & Back Anime Hair Ribbons (natural flow & lush mass, zero thin stick antennas!)
  const crownRibbons: Array<{ pts: [number, number, number][]; w: number; forkAt?: number }> = [
    // Upper crown voluminous swept tufts arching outward/back
    { pts: [[-0.036, 0.224, -0.02], [-0.108, 0.264, -0.056], [-0.165, 0.250, -0.092]], w: 0.054 },
    { pts: [[-0.018, 0.234, -0.03], [-0.052, 0.286, -0.072], [-0.088, 0.294, -0.115]], w: 0.058 },
    { pts: [[0.000, 0.238, -0.035], [0.006, 0.294, -0.078], [0.014, 0.300, -0.122]], w: 0.062 },
    { pts: [[0.018, 0.234, -0.03], [0.052, 0.286, -0.072], [0.088, 0.294, -0.115]], w: 0.058 },
    { pts: [[0.036, 0.224, -0.02], [0.108, 0.264, -0.056], [0.165, 0.250, -0.092]], w: 0.054 },
    // Mid-side volume sweeping behind ears
    { pts: [[-0.068, 0.190, -0.01], [-0.122, 0.190, -0.036], [-0.148, 0.146, -0.068]], w: 0.048 },
    { pts: [[0.068, 0.190, -0.01], [0.122, 0.190, -0.036], [0.148, 0.146, -0.068]], w: 0.048 },
    // Fuller lower back & nape locks overlapping skull down behind neck collar
    { pts: [[-0.058, 0.150, -0.062], [-0.082, 0.098, -0.096], [-0.068, 0.026, -0.098]], w: 0.044 },
    { pts: [[-0.022, 0.144, -0.074], [-0.026, 0.086, -0.106], [-0.014, 0.014, -0.105]], w: 0.046 },
    { pts: [[0.022, 0.144, -0.074], [0.026, 0.086, -0.106], [0.014, 0.014, -0.105]], w: 0.046 },
    { pts: [[0.058, 0.150, -0.062], [0.082, 0.098, -0.096], [0.068, 0.026, -0.098]], w: 0.044 },
  ];
  crownRibbons.forEach((spec, i) => {
    const geo = sculptHairRibbon(
      spec.pts.map((p) => new THREE.Vector3(...p)),
      (t) => spec.w * (1 - Math.pow(t, 1.35) * 0.88),
      {
        curveSegs: 14,
        thickRatio: 0.42,
        ridgeCrest: 0.36,
        refNormal: new THREE.Vector3(spec.pts[0][0], 0.35, spec.pts[0][2] - 0.10).normalize(),
      }
    );
    addPart(head, geo, mHair, { outline: 0.0032, name: `hair_ribbon_${i}` });
  });

  // Layered Swept Front Fringe Bangs (staggered over upper forehead so ZERO hairline seam shows, parted cleanly above eyes!)
  const bangRibbons: Array<{ pts: [number, number, number][]; w: number; forkAt?: number }> = [
    { pts: [[-0.072, 0.226, 0.026], [-0.096, 0.180, 0.078], [-0.106, 0.122, 0.072]], w: 0.032 },
    { pts: [[-0.042, 0.234, 0.036], [-0.060, 0.190, 0.096], [-0.064, 0.138, 0.094]], w: 0.034 },
    { pts: [[-0.014, 0.238, 0.042], [-0.022, 0.194, 0.104], [-0.004, 0.138, 0.104]], w: 0.036, forkAt: 0.68 },
    { pts: [[0.018, 0.238, 0.042], [0.028, 0.192, 0.104], [0.038, 0.140, 0.100]], w: 0.034 },
    { pts: [[0.046, 0.232, 0.034], [0.068, 0.188, 0.094], [0.074, 0.134, 0.090]], w: 0.033 },
    { pts: [[0.072, 0.224, 0.026], [0.096, 0.178, 0.078], [0.104, 0.120, 0.072]], w: 0.032 },
    // Slim temple side-locks framing jawline cleanly while keeping sculpted ears visible!
    { pts: [[-0.088, 0.190, 0.026], [-0.102, 0.126, 0.062], [-0.078, 0.052, 0.066]], w: 0.022 },
    { pts: [[0.088, 0.190, 0.026], [0.102, 0.126, 0.062], [0.078, 0.052, 0.066]], w: 0.022 },
  ];
  bangRibbons.forEach((spec, i) => {
    const geo = sculptHairRibbon(
      spec.pts.map((p) => new THREE.Vector3(...p)),
      (t) => spec.w * (1 - Math.pow(t, 1.3) * 0.86),
      {
        curveSegs: 12,
        thickRatio: 0.34,
        ridgeCrest: 0.34,
        forkAt: spec.forkAt,
        forkSpread: 0.015,
        refNormal: new THREE.Vector3(spec.pts[0][0] * 0.35, 0.25, 1.0).normalize(),
      }
    );
    addPart(head, geo, mHair, { outline: 0.0026, name: `hair_bang_${i}` });
  });

  // ---- Seamless GPU-Skinned Sleeves (`buildSkinnedLimb`) + Shoulder Yoke + Cuffs + 3-Phalanx Hands! ----
  const makeArm = (side: -1 | 1) => {
    const sh = new THREE.Group();
    sh.position.set(side * 0.202, 0.195, 0);
    chest.add(sh);

    const el = new THREE.Group();
    el.position.set(0, -0.275, 0);
    sh.add(el);

    const wr = new THREE.Group();
    wr.position.set(0, -0.255, 0);
    el.add(wr);

    // Sculpted tailored shoulder yoke blending seamlessly from coat chest -> sleeve top (zero boxy step!)
    addPart(
      sh,
      loftRings(
        [
          { y: -0.058, rx: 0.050, rz: 0.048 },
          { y: -0.012, rx: 0.051, rz: 0.049, xOff: -side * 0.008 },
          { y: 0.022, rx: 0.036, rz: 0.038, xOff: -side * 0.026 },
        ],
        18
      ),
      mCoat,
      { outline: 0.0038, name: side < 0 ? "shoulder_cap_R" : "shoulder_cap_L" }
    );

    // Continuous GPU-skinned coat sleeve spanning shoulder -> elbow -> wrist with smooth fold bend!
    buildSkinnedLimb(
      [sh, el, wr],
      [0.275, 0.255],
      (t) => {
        if (t < 0.52) {
          const u = t / 0.52;
          const r = 0.049 - 0.009 * u;
          return [r, r * 0.94];
        }
        const u = (t - 0.52) / 0.48;
        const r = 0.040 + Math.sin(u * Math.PI) * 0.004 - 0.008 * u;
        return [r, r * 0.94];
      },
      mCoat,
      { steps: 22, rSegs: 20, outline: 0.0040, name: side < 0 ? "sleeve_R" : "sleeve_L" }
    );

    // Turned coat sleeve cuff covering wrist joint seam + slender bare skin wrist bridge!
    addPart(
      wr,
      loftRings(
        [
          { y: -0.008, rx: 0.034, rz: 0.031 },
          { y: 0.036, rx: 0.039, rz: 0.036 },
        ],
        18
      ),
      mCollar,
      { outline: 0.0034, name: side < 0 ? "wrist_cuff_R" : "wrist_cuff_L" }
    );
    addPart(wr, sculptLimbGeo(0.026, 0.025, 0.024, 0.025), mSkin, {
      pos: [0, 0.014, 0],
      outline: 0.0028,
      name: side < 0 ? "wrist_bridge_R" : "wrist_bridge_L",
    });

    const hand = buildHand3D(side, mSkin, { scale: 0.96, claws: !!opts?.claws });
    wr.add(hand.root);
    return { sh, el, wr, hand };
  };
  const armR = makeArm(-1);
  const armL = makeArm(1);

  // ---- Tailored Combat Slacks + Knee Guards + Lugged Sculpted Boots (Grounded at y = 0!) ----
  const makeLeg = (side: -1 | 1) => {
    const th = new THREE.Group();
    th.position.set(side * 0.096, -0.02, 0);
    hips.add(th);

    const kn = new THREE.Group();
    kn.position.set(0, -0.45, 0);
    th.add(kn);

    const an = new THREE.Group();
    an.position.set(0, -0.45, 0);
    kn.add(an);

    // Continuous GPU-skinned pant leg across thigh -> knee -> boot shaft
    buildSkinnedLimb(
      [th, kn, an],
      [0.45, 0.45],
      (t) => {
        if (t < 0.50) {
          const u = t / 0.50;
          const r = 0.072 - 0.020 * (u * u * (3 - 2 * u));
          return [r, r * 0.96];
        }
        const u = (t - 0.50) / 0.50;
        const r = 0.052 + Math.sin(u * Math.PI * 0.7) * 0.005 - 0.014 * u;
        return [r, r * 0.96];
      },
      mPants,
      { steps: 24, rSegs: 22, outline: 0.0044, name: side < 0 ? "trouser_R" : "trouser_L" }
    );

    // Boot cuff + sculpted combat boot + thick tread sole (bottom exact at y = -0.070 => world y = 0.000!)
    addPart(
      an,
      loftRings(
        [
          { y: -0.050, rx: 0.044, rz: 0.098, zOff: 0.028 },
          { y: -0.018, rx: 0.043, rz: 0.082, zOff: 0.018 },
          { y: 0.068, rx: 0.044, rz: 0.048, zOff: 0.002 },
          { y: 0.090, rx: 0.048, rz: 0.051, zOff: 0.002 },
        ],
        20
      ),
      mLeather,
      { outline: 0.0040, name: side < 0 ? "boot_R" : "boot_L" }
    );
    addPart(
      an,
      loftRings(
        [
          { y: -0.070, rx: 0.050, rz: 0.114, zOff: 0.036 },
          { y: -0.050, rx: 0.048, rz: 0.108, zOff: 0.033 },
        ],
        18
      ),
      mCollar,
      { outline: 0.0036, name: side < 0 ? "boot_sole_R" : "boot_sole_L" }
    );
    return { th, kn, an };
  };
  const legR = makeLeg(-1);
  const legL = makeLeg(1);

  const joints: RigJoints = {
    hips,
    spine,
    chest,
    neck,
    head,
    shoulderL: armL.sh,
    elbowL: armL.el,
    wristL: armL.wr,
    shoulderR: armR.sh,
    elbowR: armR.el,
    wristR: armR.wr,
    thighL: legL.th,
    kneeL: legL.kn,
    ankleL: legL.an,
    thighR: legR.th,
    kneeR: legR.kn,
    ankleR: legR.an,
  };

  const { overlay, boneCount } = attachBoneVisualizer(joints);

  const setExpr = (expr: AnimeExpr | string, t = -1, talk = false) => {
    faceCtrl.setExpr(expr, t, talk, true);
  };
  const setGaze = (gx: number, gy: number) => {
    faceCtrl.setGaze(gx, gy);
  };

  const setPose = (pose: string, t = 0) => {
    const breath = Math.sin(t * 2.4) * 0.016;
    hips.position.set(0, 0.99 + breath, 0);
    hips.rotation.set(0, 0, 0);
    spine.rotation.set(0, 0, 0);
    chest.rotation.set(0, 0, 0);
    head.rotation.set(0, Math.sin(t * 1.1) * 0.05, 0);
    legL.th.rotation.set(0, 0, 0.045);
    legR.th.rotation.set(0, 0, -0.045);
    legL.kn.rotation.set(0, 0, 0);
    legR.kn.rotation.set(0, 0, 0);

    if (pose === "power_point") {
      setExpr(opts?.intense ? "shout" : "grin", t);
      armR.sh.rotation.set(-1.35, 0.12, -0.22);
      armR.el.rotation.set(-0.26, 0, 0);
      armR.hand.setGesture("point_up");
      armL.sh.rotation.set(0.12, 0, 0.24);
      armL.el.rotation.set(-0.38, 0, 0);
      armL.hand.setGesture("fist");
    } else if (pose === "a_pose") {
      setExpr("neutral", -1);
      armR.sh.rotation.set(0, 0, -0.45);
      armR.el.rotation.set(0, 0, 0);
      armR.hand.setGesture("open");
      armL.sh.rotation.set(0, 0, 0.45);
      armL.el.rotation.set(0, 0, 0);
      armL.hand.setGesture("open");
    } else {
      setExpr(defaultExpr, t);
      armR.sh.rotation.set(0.06, 0, -0.15);
      armR.el.rotation.set(-0.20, 0, 0);
      armR.hand.setGesture("relaxed");
      armL.sh.rotation.set(0.06, 0, 0.15);
      armL.el.rotation.set(-0.20, 0, 0);
      armL.hand.setGesture("relaxed");
    }
  };

  const setAction = (action: string, _p: number, t: number) => {
    setPose(action, t);
  };

  setPose("idle", 0);
  return {
    name: "GuestAnimeRig3D",
    root,
    joints,
    handL: armL.hand,
    handR: armR.hand,
    setPose,
    setAction,
    setExpr,
    setGaze,
    setXRayRig: (on: boolean) => applyXRayMode(root, overlay, on),
    getBoneCount: () => boneCount,
  };
}
