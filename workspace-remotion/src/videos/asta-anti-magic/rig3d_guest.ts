// Asta 3D Anime Rig (1.55 m compact athletic shonen build — Base + Black Asta half-demon toggle)
// Tailored strictly to ref_pack/approved_media/characters/asta/* and asta_black/*
import * as THREE from "three";
import {
  AnimeExpr,
  AnimeFaceLayout,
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
  sculptCurveTube,
  sculptGarmentShell,
  sculptHairRibbon,
  sculptLimbGeo,
} from "./rig3d_core";
import { attachToHand, attachThroughGrip } from "./props3d_core";
import {
  ASTA_GRIP_LEDGER,
  AstaGripStanceId,
  buildDemonSlayerSword3D,
  buildFiveLeafGrimoire3D,
  DEMON_SLAYER_GUARD_Y,
  DEMON_SLAYER_GRIP_Y,
} from "./props3d_asta";

export type AstaRigOpts = {
  blackForm?: boolean;
  intense?: boolean;
  expr?: AnimeExpr;
  withSword?: boolean;
  withGrimoire?: boolean;
  grimoireOpen?: number;
};

export interface AstaAnimeRig3D extends AnimeRig3D {
  setBlackForm: (on: boolean) => void;
  setSwordStance: (stance: Exclude<AstaGripStanceId, "grimoire_hold"> | "none") => void;
  setGrimoireHeld: (held: boolean) => void;
  swordSocket?: THREE.Group;
  grimoireSocket?: THREE.Group;
  swordProp?: THREE.Group;
  grimoireProp?: THREE.Group;
}

export function buildGuestRig3D(opts: AstaRigOpts = {}): AstaAnimeRig3D {
  const root = new THREE.Group();
  root.name = "AstaAnimeRig3D";

  let isBlack = Boolean(opts.blackForm ?? opts.intense);

  // Chromatic harmonized ink palette matching Black Clover reference sheet
  const skinBase = "#f3cab0";
  const skinShade = "#c6896f";
  const skinInk = deriveInkColor(skinBase, "#24101c", 0.42);
  const ashHairInk = deriveInkColor("#c8c6ba", "#242228", 0.46);
  const darkHairInk = "#110d16";
  const clothDarkInk = "#0b0c12";
  const creamInk = deriveInkColor("#e5dfd1", "#2b2420", 0.40);
  const blackAntiInk = "#120912";

  const mSkin = makeAnimeMat({
    color: skinBase,
    shadowColor: skinShade,
    rimColor: "#ffe8d6",
    rimPower: 3.4,
    rimStrength: 0.36,
    specStrength: 0.05,
    sssColor: "#f07254",
    sssStrength: 0.24,
    outlineColor: skinInk,
  });

  const mAntiSkin = makeAnimeMat({
    color: "#1a1720",
    shadowColor: "#0c0810",
    rimColor: "#ff2344",
    rimPower: 2.6,
    rimStrength: 0.72,
    specStrength: 0.16,
    specSize: 0.90,
    outlineColor: blackAntiInk,
  });

  const mAntiVein = makeAnimeMat({
    color: "#e62242",
    shadowColor: "#6e0a1a",
    rimColor: "#ff5c77",
    rimPower: 2.2,
    rimStrength: 0.85,
    specStrength: 0.15,
    outlineColor: "#24040a",
  });

  const defaultExpr: AnimeExpr = opts.expr ?? (isBlack ? "snarl" : "grin");

  // Paint custom emerald eyes + optional Black Asta crimson right eye & wavy cheek demon mark
  const drawAstaFaceDetails = (ctx: CanvasRenderingContext2D, w: number, h: number, L: AnimeFaceLayout) => {
    if (!isBlack) return;
    ctx.save();
    // 1. Wavy black demon mark curving down Asta's RIGHT cheek (-X = L.cx - L.eyeDx side in Canvas2D)
    const rx = L.cx - L.eyeDx;
    const ry = L.eyeY;
    ctx.fillStyle = "#17141d";
    ctx.beginPath();
    ctx.moveTo(rx - L.eyeW * 0.28, ry + L.eyeH * 0.25);
    ctx.bezierCurveTo(
      rx - L.eyeW * 0.56,
      ry + L.eyeH * 0.85,
      rx - L.eyeW * 0.05,
      ry + L.eyeH * 1.45,
      rx - L.eyeW * 0.36,
      ry + L.eyeH * 2.20
    );
    ctx.lineTo(rx - L.eyeW * 0.12, ry + L.eyeH * 2.26);
    ctx.bezierCurveTo(
      rx + L.eyeW * 0.20,
      ry + L.eyeH * 1.45,
      rx - L.eyeW * 0.28,
      ry + L.eyeH * 0.85,
      rx - L.eyeW * 0.04,
      ry + L.eyeH * 0.28
    );
    ctx.closePath();
    ctx.fill();

    // Dark shadow ring & crimson iris tint over Asta's RIGHT eye only
    ctx.fillStyle = "rgba(20, 14, 24, 0.42)";
    ctx.beginPath();
    ctx.ellipse(rx, ry, L.eyeW * 0.62, L.eyeH * 0.62, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#c91e3a";
    ctx.beginPath();
    ctx.arc(rx, ry + 2, L.eyeW * 0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ff6882";
    ctx.beginPath();
    ctx.arc(rx, ry + 6, L.eyeW * 0.13, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#0e0810";
    ctx.beginPath();
    ctx.ellipse(rx, ry + 2, L.eyeW * 0.06, L.eyeH * 0.24, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(rx - 8, ry - 8, 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    void w;
    void h;
  };

  const faceCtrl = createAnimeFaceController({
    skinColor: skinBase,
    skinShade,
    irisColor: "#42b656",
    irisInnerColor: "#9ef79e",
    irisDarkColor: "#144720",
    browColor: "#242228",
    lashColor: "#1a171f",
    expr: defaultExpr,
    eyeShape: "wide_hero",
    eyeScale: 1.04,
    eyeYFrac: 0.542,
    eyeSpacing: 1.03,
    eyeWidthScale: 1.05,
    eyeHeightScale: 1.04,
    eyeSlant: 0.16,
    irisScale: 0.94,
    lashWeight: 1.06,
    browHeightOffset: -3,
    browThickness: 1.24,
    browSlantOffset: 0.14,
    mouthWidthScale: 0.98,
    cheekBlush: 0.12,
    blinkSeed: 17,
    customDraw: drawAstaFaceDetails,
  });

  const mFace = makeAnimeMat({
    color: "#ffffff",
    shadowColor: skinShade,
    map: faceCtrl.initialTex,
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

  const tunicTex = paintClothFoldTex({
    baseColor: "#e5dfd1",
    foldColor: "#bfb6a5",
    seamColor: "#756a5c",
    buttons: 0,
    seed: 19,
  });
  const mTunic = makeAnimeMat({
    color: "#ffffff",
    shadowColor: "#b8ae9c",
    map: tunicTex,
    rimColor: "#fff8ed",
    rimPower: 3.2,
    rimStrength: 0.30,
    specStrength: 0.0,
    outlineColor: creamInk,
  });

  const jacketTex = paintClothFoldTex({
    baseColor: "#2a334a",
    foldColor: "#181e2e",
    seamColor: "#0e121e",
    trimColor: "#48567a",
    pocketFlaps: false,
    seed: 33,
  });
  const mJacket = makeAnimeMat({
    color: "#ffffff",
    shadowColor: "#1a2133",
    map: jacketTex,
    rimColor: "#8ca0cf",
    rimPower: 3.0,
    rimStrength: 0.38,
    specStrength: 0.0,
    outlineColor: clothDarkInk,
  });

  const mantleTex = paintClothFoldTex({
    baseColor: "#22242a",
    foldColor: "#13151a",
    seamColor: "#0a0b0e",
    trimColor: "#d4a848",
    pocketFlaps: false,
    seed: 55,
  });
  const mMantle = makeAnimeMat({
    color: "#ffffff",
    shadowColor: "#14161b",
    map: mantleTex,
    rimColor: "#7b8294",
    rimPower: 2.9,
    rimStrength: 0.38,
    specStrength: 0.0,
    outlineColor: clothDarkInk,
  });

  const mHeadband = makeAnimeMat({
    color: "#212228",
    shadowColor: "#101116",
    rimColor: "#6e7382",
    rimPower: 3.0,
    rimStrength: 0.34,
    specStrength: 0.0,
    outlineColor: clothDarkInk,
  });

  const mGold = makeAnimeMat({
    color: "#d4a848",
    shadowColor: "#825918",
    rimColor: "#fff0ba",
    rimPower: 2.5,
    rimStrength: 0.50,
    specStrength: 0.45,
    specSize: 0.88,
    metalness: 0.80,
    outlineColor: "#2b1c0a",
  });

  const mRedCord = makeAnimeMat({
    color: "#c42c38",
    shadowColor: "#6d141b",
    rimColor: "#ff7c88",
    rimPower: 3.0,
    rimStrength: 0.36,
    specStrength: 0.04,
    outlineColor: "#2e080c",
  });

  const mLeather = makeAnimeMat({
    color: "#664c3a",
    shadowColor: "#38281e",
    rimColor: "#b89a82",
    rimPower: 3.2,
    rimStrength: 0.28,
    specStrength: 0.14,
    outlineColor: "#21150e",
  });

  const mPants = makeAnimeMat({
    color: "#252e45",
    shadowColor: "#141928",
    rimColor: "#7082ad",
    rimPower: 3.1,
    rimStrength: 0.34,
    specStrength: 0.0,
    outlineColor: clothDarkInk,
  });

  const mBootDark = makeAnimeMat({
    color: "#2a2b30",
    shadowColor: "#131418",
    rimColor: "#8a8e9c",
    rimPower: 3.3,
    rimStrength: 0.28,
    specStrength: 0.14,
    outlineColor: clothDarkInk,
  });

  const mBootToe = makeAnimeMat({
    color: "#dedbd4",
    shadowColor: "#a29e95",
    rimColor: "#ffffff",
    rimPower: 3.4,
    rimStrength: 0.28,
    specStrength: 0.06,
    outlineColor: creamInk,
  });

  const ashHairTex = paintHairStrandTex({
    baseColor: "#c8c6ba",
    rootShadowColor: "#8d8b80",
    tipColor: "#dedcd2",
    highlightColor: "#f7f5ef",
    strandCount: 46,
    seed: 27,
  });
  const mHairAsh = makeAnimeMat({
    color: "#ffffff",
    shadowColor: "#8d8b80",
    map: ashHairTex,
    rimColor: "#f8f6ef",
    rimPower: 2.6,
    rimStrength: 0.52,
    specStrength: 0.14,
    specSize: 0.90,
    isHair: true,
    hairRingColor: "#fffdf8",
    hairRingStrength: 0.44,
    hairRingShift: 0.08,
    outlineColor: ashHairInk,
  });

  const blackHairTex = paintHairStrandTex({
    baseColor: "#1e1e24",
    rootShadowColor: "#0e0d12",
    tipColor: "#2d2a36",
    highlightColor: "#635c75",
    strandCount: 44,
    seed: 67,
  });
  const mHairBlack = makeAnimeMat({
    color: "#ffffff",
    shadowColor: "#0d0b10",
    map: blackHairTex,
    rimColor: "#ff2344",
    rimPower: 2.8,
    rimStrength: 0.56,
    specStrength: 0.14,
    specSize: 0.90,
    isHair: true,
    hairRingColor: "#e67387",
    hairRingStrength: 0.34,
    hairRingShift: 0.08,
    outlineColor: darkHairInk,
  });

  // ---- Compact Stocky 1.55 m Skeleton Hierarchy ----
  // Grounding: hipsY (0.835) + thighY (-0.020) - thigh (0.375) - shin (0.375) - soleBottom (-0.065) = 0.000 m exact!
  const BASE_HIPS_Y = 0.835;
  const THIGH_LEN = 0.375;
  const SHIN_LEN = 0.375;
  const UPPER_ARM = 0.228;
  const FOREARM_LEN = 0.215;

  const hips = new THREE.Group();
  hips.position.set(0, BASE_HIPS_Y, 0);
  root.add(hips);

  const spine = new THREE.Group();
  spine.position.set(0, 0.060, 0);
  hips.add(spine);

  const chest = new THREE.Group();
  chest.position.set(0, 0.210, 0);
  spine.add(chest);

  const neck = new THREE.Group();
  neck.position.set(0, 0.195, 0);
  chest.add(neck);

  const head = new THREE.Group();
  head.position.set(0, 0.075, 0);
  neck.add(head);

  // ---- Pelvis, Off-White Tunic Skirt, Brown Belt, Gold Buckle & Left-Hip Grimoire Pouch ----
  addPart(
    hips,
    loftRings(
      [
        { y: -0.065, rx: 0.126, rz: 0.092 },
        { y: 0.012, rx: 0.132, rz: 0.096 },
        { y: 0.082, rx: 0.124, rz: 0.090 },
      ],
      24
    ),
    mPants,
    { outline: 0.0042, name: "pelvis" }
  );
  // Lower tunic tail flaring cleanly over hips
  addPart(
    hips,
    sculptGarmentShell(
      [
        { y: -0.110, rx: 0.148, rz: 0.106, foldAmp: 0.024, foldFreq: 8, hemWave: 0.008 },
        { y: 0.010, rx: 0.138, rz: 0.100, foldAmp: 0.012, foldFreq: 8 },
        { y: 0.080, rx: 0.128, rz: 0.094 },
      ],
      { rSegs: 28, openFrontAngle: 0.12, hemOpenExtra: 0.14, thickness: 0.0045 }
    ),
    mTunic,
    { outline: 0.0036, name: "tunic_skirt" }
  );
  // Brown leather belt & gold buckle
  addPart(
    hips,
    loftRings(
      [
        { y: 0.044, rx: 0.134, rz: 0.097 },
        { y: 0.082, rx: 0.132, rz: 0.095 },
      ],
      24
    ),
    mLeather,
    { outline: 0.0034, name: "belt" }
  );
  addPart(hips, new THREE.BoxGeometry(0.048, 0.040, 0.014), mGold, {
    pos: [0, 0.063, 0.096],
    outline: 0.0024,
    name: "belt_buckle",
  });
  // Left-hip grimoire leather pouch (+X side!)
  addPart(hips, new THREE.BoxGeometry(0.046, 0.125, 0.092), mLeather, {
    pos: [0.145, -0.028, 0.006],
    rot: [0, 0, -0.10],
    outline: 0.0028,
    name: "grimoire_pouch",
  });
  addPart(hips, new THREE.BoxGeometry(0.050, 0.042, 0.096), mLeather, {
    pos: [0.146, 0.022, 0.006],
    rot: [0, 0, -0.10],
    outline: 0.0022,
    name: "grimoire_pouch_flap",
  });

  // ---- Torso: Off-White Tunic + Navy Cropped Open Jacket + Black Bulls Gold-Trimmed Cape Mantle ----
  addPart(
    spine,
    loftRings(
      [
        { y: -0.012, rx: 0.120, rz: 0.084 },
        { y: 0.155, rx: 0.126, rz: 0.088 },
        { y: 0.345, rx: 0.172, rz: 0.098 },
        { y: 0.415, rx: 0.126, rz: 0.082 },
      ],
      28
    ),
    mTunic,
    { outline: 0.0040, name: "tunic_torso" }
  );

  // Navy cropped open-front jacket
  addPart(
    spine,
    sculptGarmentShell(
      [
        { y: 0.085, rx: 0.148, rz: 0.104, foldAmp: 0.018, foldFreq: 6 },
        { y: 0.220, rx: 0.156, rz: 0.108, foldAmp: 0.010, foldFreq: 6 },
        { y: 0.355, rx: 0.184, rz: 0.112 },
        { y: 0.422, rx: 0.144, rz: 0.098 },
      ],
      { rSegs: 32, openFrontAngle: 0.64, hemOpenExtra: 0.18, thickness: 0.0052 }
    ),
    mJacket,
    { outline: 0.0040, name: "cropped_jacket" }
  );

  // Upturned dark jacket collar framing neck
  addPart(
    chest,
    sculptGarmentShell(
      [
        { y: 0.165, rx: 0.076, rz: 0.078 },
        { y: 0.222, rx: 0.092, rz: 0.090, hemWave: 0.007 },
      ],
      { rSegs: 26, openFrontAngle: 0.72, hemOpenExtra: -0.15, thickness: 0.0048 }
    ),
    mJacket,
    { outline: 0.0034, name: "jacket_collar" }
  );

  // Black Bulls cropped shoulder cape/mantle (with gold trim edge, red cord & clasp, back hood & V-notch)
  const mantleBackGroup = new THREE.Group();
  mantleBackGroup.name = "mantle_back_spring";
  chest.add(mantleBackGroup);

  addPart(
    mantleBackGroup,
    sculptGarmentShell(
      [
        { y: 0.015, rx: 0.212, rz: 0.138, zOff: -0.010, foldAmp: 0.016, foldFreq: 8 },
        { y: 0.105, rx: 0.204, rz: 0.132, zOff: -0.006, foldAmp: 0.010, foldFreq: 8 },
        { y: 0.178, rx: 0.136, rz: 0.102 },
      ],
      { rSegs: 34, openFrontAngle: 0.44, hemOpenExtra: 0.18, thickness: 0.0055 }
    ),
    mMantle,
    { outline: 0.0040, name: "black_bulls_mantle" }
  );
  // Gold bottom trim band hugging mantle rim
  addPart(
    mantleBackGroup,
    sculptGarmentShell(
      [
        { y: 0.010, rx: 0.214, rz: 0.140, zOff: -0.010, foldAmp: 0.016, foldFreq: 8 },
        { y: 0.025, rx: 0.211, rz: 0.138, zOff: -0.009, foldAmp: 0.015, foldFreq: 8 },
      ],
      { rSegs: 34, openFrontAngle: 0.44, hemOpenExtra: 0.18, thickness: 0.0040 }
    ),
    mGold,
    { outline: 0.0018, name: "mantle_gold_trim" }
  );
  // Draped mantle hood at rear collar
  addPart(
    mantleBackGroup,
    loftRings(
      [
        { y: 0.095, rx: 0.090, rz: 0.055, zOff: -0.105 },
        { y: 0.145, rx: 0.110, rz: 0.068, zOff: -0.112 },
        { y: 0.188, rx: 0.096, rz: 0.060, zOff: -0.092 },
      ],
      20
    ),
    mMantle,
    { outline: 0.0032, name: "mantle_hood" }
  );
  // Gold clasp on right collarbone + red cord + Black Bulls left-chest insignia
  addPart(chest, new THREE.CylinderGeometry(0.018, 0.018, 0.010, 14), mGold, {
    pos: [-0.072, 0.132, 0.106],
    rot: [Math.PI * 0.44, 0, -0.22],
    outline: 0.0022,
    name: "mantle_clasp",
  });
  addPart(
    chest,
    sculptCurveTube(
      [new THREE.Vector3(-0.072, 0.132, 0.110), new THREE.Vector3(0.010, 0.095, 0.122), new THREE.Vector3(0.088, 0.115, 0.114)],
      () => [0.0045, 0.0045],
      { tubularSegs: 12, radialSegs: 8 }
    ),
    mRedCord,
    { outline: 0.0014, name: "mantle_red_cord" }
  );
  // Gold Black Bulls bull-head emblem plaque on left chest (+X)
  addPart(chest, new THREE.CylinderGeometry(0.028, 0.022, 0.008, 6), mGold, {
    pos: [0.095, 0.088, 0.128],
    rot: [Math.PI * 0.42, 0.25, 0],
    outline: 0.0018,
    name: "black_bulls_emblem",
  });

  // ---- Seamless Anatomical Neck (ZERO gap in 90° profile or upward tilt!) ----
  buildAnimeNeck3D(neck, head, mSkin, {
    headScale: 0.96,
    radiusScale: 1.06,
    neckOffsetZ: -0.018,
    collarFlare: 1.06,
    outline: 0.0034,
    outlineColor: skinInk,
  });

  // ---- Studio 3D Youthful Shonen Head (calibrated to asta_front & asta_right_profile) ----
  buildAnimeHead3D(head, mFace, mSkin, {
    archetype: "shonen_male",
    scale: 0.96,
    widthScale: 1.01,
    jawSharpness: 0.96,
    faceLength: 0.93,
    foreheadHeight: 0.87,
    craniumDepth: 1.0,
    cheekWidth: 1.04,
    jawWidth: 0.99,
    jawHeight: 0.98,
    jawAngle: 0.96,
    chinWidth: 0.98,
    chinForward: -0.004,
    noseScale: 0.92,
    noseBridge: 0.95,
    browRidge: 0.95,
    earScale: 1.02,
    neckSocket: true,
    neckRadius: 1.05,
    outline: 0.0036,
    outlineColor: skinInk,
  });

  // ---- Wide Black Headband with Left-Temple Gold Emblem + Rear Knot & Trailing Ties ----
  addPart(
    head,
    loftRings(
      [
        { y: 0.132, rx: 0.099, rz: 0.107, zOff: -0.006 },
        { y: 0.168, rx: 0.101, rz: 0.110, zOff: -0.007 },
      ],
      32
    ),
    mHeadband,
    { outline: 0.0028, name: "headband_band" }
  );
  // Gold Black Bulls emblem on left temple of headband (+X)
  addPart(head, new THREE.CylinderGeometry(0.014, 0.011, 0.007, 6), mGold, {
    pos: [0.068, 0.150, 0.088],
    rot: [Math.PI * 0.48, 0.62, 0],
    outline: 0.0014,
    name: "headband_emblem",
  });
  // Rear headband knot & twin spring-ready tie tails
  addPart(head, new THREE.SphereGeometry(0.018, 12, 10), mHeadband, {
    pos: [0, 0.144, -0.116],
    scale: [1.1, 0.9, 0.85],
    outline: 0.0020,
    name: "headband_knot",
  });
  const hbTailL = new THREE.Group();
  hbTailL.position.set(0.014, 0.140, -0.118);
  head.add(hbTailL);
  addPart(
    hbTailL,
    sculptHairRibbon(
      [new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.028, -0.042, -0.022), new THREE.Vector3(0.042, -0.088, -0.028)],
      (t) => 0.015 * (1 - t * 0.72),
      { curveSegs: 8, thickRatio: 0.25, ridgeCrest: 0.20, refNormal: new THREE.Vector3(0, 0, -1) }
    ),
    mHeadband,
    { outline: 0.0018, name: "headband_tail_L" }
  );
  const hbTailR = new THREE.Group();
  hbTailR.position.set(-0.014, 0.140, -0.118);
  head.add(hbTailR);
  addPart(
    hbTailR,
    sculptHairRibbon(
      [new THREE.Vector3(0, 0, 0), new THREE.Vector3(-0.026, -0.045, -0.024), new THREE.Vector3(-0.036, -0.092, -0.030)],
      (t) => 0.015 * (1 - t * 0.72),
      { curveSegs: 8, thickRatio: 0.25, ridgeCrest: 0.20, refNormal: new THREE.Vector3(0, 0, -1) }
    ),
    mHeadband,
    { outline: 0.0018, name: "headband_tail_R" }
  );

  // ---- Hair Crown Shell + Radial Ash-Silver Spikes (Right half switches dark in Black Form!) ----
  const rightHairMeshes: THREE.Mesh[] = [];
  const registerHairMesh = (mesh: THREE.Mesh, isRightSide: boolean) => {
    if (isRightSide) rightHairMeshes.push(mesh);
  };

  // Crown shell above headband (zero bare scalp gaps behind ears or nape!)
  addPart(
    head,
    loftRings(
      [
        {
          y: 0.140,
          rx: 0.097,
          rz: 0.106,
          zOff: -0.010,
          yMod: (th) => (Math.sin(th) > 0.15 ? 0.012 : -0.055 * Math.pow(Math.max(0, -Math.sin(th)), 0.85)),
        },
        { y: 0.185, rx: 0.095, rz: 0.105, zOff: -0.011 },
        { y: 0.216, rx: 0.076, rz: 0.088, zOff: -0.011 },
        { y: 0.236, rx: 0.042, rz: 0.050, zOff: -0.009 },
      ],
      28
    ),
    mHairAsh,
    { outline: 0.0032, name: "hair_crown_cap" }
  );

  // Radial upward/outward Asta spikes (with explicit side flag so right-side turns jet-black in Black Form!)
  const crownSpikes: Array<{ pts: [number, number, number][]; w: number; rightSide: boolean }> = [
    // Center top iconic upward curl spike
    { pts: [[0.0, 0.215, 0.004], [0.006, 0.285, 0.008], [-0.012, 0.332, -0.004]], w: 0.042, rightSide: false },
    // Right-side upward & outward spikes (-X)
    { pts: [[-0.032, 0.206, 0.010], [-0.056, 0.278, 0.012], [-0.072, 0.312, 0.002]], w: 0.046, rightSide: true },
    { pts: [[-0.058, 0.192, 0.002], [-0.114, 0.246, -0.004], [-0.146, 0.264, -0.016]], w: 0.048, rightSide: true },
    { pts: [[-0.076, 0.170, -0.010], [-0.138, 0.198, -0.028], [-0.168, 0.196, -0.042]], w: 0.044, rightSide: true },
    { pts: [[-0.068, 0.155, -0.042], [-0.125, 0.168, -0.078], [-0.148, 0.148, -0.105]], w: 0.044, rightSide: true },
    { pts: [[-0.034, 0.192, -0.045], [-0.064, 0.248, -0.088], [-0.082, 0.266, -0.118]], w: 0.048, rightSide: true },
    // Left-side upward & outward spikes (+X)
    { pts: [[0.032, 0.206, 0.010], [0.056, 0.278, 0.012], [0.072, 0.312, 0.002]], w: 0.046, rightSide: false },
    { pts: [[0.058, 0.192, 0.002], [0.114, 0.246, -0.004], [0.146, 0.264, -0.016]], w: 0.048, rightSide: false },
    { pts: [[0.076, 0.170, -0.010], [0.138, 0.198, -0.028], [0.168, 0.196, -0.042]], w: 0.044, rightSide: false },
    { pts: [[0.068, 0.155, -0.042], [0.125, 0.168, -0.078], [0.148, 0.148, -0.105]], w: 0.044, rightSide: false },
    { pts: [[0.034, 0.192, -0.045], [0.064, 0.248, -0.088], [0.082, 0.266, -0.118]], w: 0.048, rightSide: false },
    // Rear crown center spike
    { pts: [[0.0, 0.200, -0.055], [0.0, 0.256, -0.105], [0.004, 0.270, -0.136]], w: 0.050, rightSide: false },
    // Lower nape spikes below headband knot
    { pts: [[-0.068, 0.125, -0.032], [-0.108, 0.106, -0.058], [-0.124, 0.078, -0.070]], w: 0.034, rightSide: true },
    { pts: [[-0.042, 0.118, -0.066], [-0.058, 0.084, -0.098], [-0.052, 0.048, -0.106]], w: 0.036, rightSide: true },
    { pts: [[0.042, 0.118, -0.066], [0.058, 0.084, -0.098], [0.052, 0.048, -0.106]], w: 0.036, rightSide: false },
    { pts: [[0.068, 0.125, -0.032], [0.108, 0.106, -0.058], [0.124, 0.078, -0.070]], w: 0.034, rightSide: false },
  ];
  crownSpikes.forEach((spec, i) => {
    const geo = sculptHairRibbon(
      spec.pts.map((p) => new THREE.Vector3(...p)),
      (t) => spec.w * (1 - Math.pow(t, 1.35) * 0.90),
      {
        curveSegs: 11,
        thickRatio: 0.44,
        ridgeCrest: 0.40,
        refNormal: new THREE.Vector3(spec.pts[0][0], 0.45, spec.pts[0][2] - 0.05).normalize(),
      }
    );
    const m = addPart(head, geo, mHairAsh, { outline: 0.0028, name: `asta_spike_${i}` });
    registerHairMesh(m, spec.rightSide);
  });

  // Short front bangs peeking beneath headband, cleanly framing eyes & thick brows!
  const frontBangs: Array<{ pts: [number, number, number][]; w: number; rightSide: boolean }> = [
    { pts: [[-0.074, 0.146, 0.066], [-0.092, 0.114, 0.076], [-0.084, 0.074, 0.072]], w: 0.024, rightSide: true },
    { pts: [[-0.042, 0.150, 0.084], [-0.050, 0.126, 0.096], [-0.046, 0.098, 0.095]], w: 0.026, rightSide: true },
    { pts: [[-0.012, 0.152, 0.092], [-0.010, 0.126, 0.104], [-0.002, 0.096, 0.103]], w: 0.028, rightSide: true },
    { pts: [[0.020, 0.152, 0.090], [0.028, 0.126, 0.102], [0.036, 0.098, 0.100]], w: 0.026, rightSide: false },
    { pts: [[0.050, 0.148, 0.080], [0.062, 0.122, 0.092], [0.066, 0.094, 0.088]], w: 0.025, rightSide: false },
    { pts: [[0.074, 0.146, 0.066], [0.092, 0.114, 0.076], [0.084, 0.074, 0.072]], w: 0.024, rightSide: false },
  ];
  frontBangs.forEach((spec, i) => {
    const geo = sculptHairRibbon(
      spec.pts.map((p) => new THREE.Vector3(...p)),
      (t) => spec.w * (1 - Math.pow(t, 1.25) * 0.88),
      {
        curveSegs: 10,
        thickRatio: 0.36,
        ridgeCrest: 0.34,
        refNormal: new THREE.Vector3(spec.pts[0][0] * 0.3, 0.25, 1.0).normalize(),
      }
    );
    const m = addPart(head, geo, mHairAsh, { outline: 0.0022, name: `asta_bang_${i}` });
    registerHairMesh(m, spec.rightSide);
  });

  // ---- Black Asta Half-Demon Overlay Groups (Single Right Horn, Right Wing, Anti-Magic Right Arm/Chest) ----
  const blackFormParts: THREE.Object3D[] = [];

  // Single curved ram horn curling out & forward from Asta's RIGHT temple (-X)
  const hornMesh = addPart(
    head,
    sculptCurveTube(
      [
        new THREE.Vector3(-0.072, 0.165, 0.016),
        new THREE.Vector3(-0.112, 0.188, 0.042),
        new THREE.Vector3(-0.128, 0.156, 0.076),
        new THREE.Vector3(-0.106, 0.116, 0.094),
      ],
      (t) => { const r = 0.022 * (1 - t * 0.65); return [r, r]; },
      { tubularSegs: 14, radialSegs: 12 }
    ),
    mAntiSkin,
    { outline: 0.0028, name: "black_asta_horn" }
  );
  blackFormParts.push(hornMesh);

  // Jagged single RIGHT wing sprouting from right shoulder blade (-X, -Z)
  const wingGroup = new THREE.Group();
  wingGroup.position.set(-0.085, 0.125, -0.095);
  chest.add(wingGroup);
  blackFormParts.push(wingGroup);

  const wingShape = new THREE.Shape();
  wingShape.moveTo(0, 0);
  wingShape.quadraticCurveTo(-0.24, 0.42, -0.58, 0.56);
  wingShape.quadraticCurveTo(-0.46, 0.30, -0.66, 0.14);
  wingShape.quadraticCurveTo(-0.48, 0.06, -0.56, -0.14);
  wingShape.quadraticCurveTo(-0.34, -0.08, -0.36, -0.28);
  wingShape.quadraticCurveTo(-0.20, -0.14, -0.14, -0.30);
  wingShape.lineTo(0, -0.12);
  wingShape.closePath();

  const wingGeo = new THREE.ExtrudeGeometry(wingShape, {
    depth: 0.016,
    bevelEnabled: true,
    bevelThickness: 0.006,
    bevelSize: 0.006,
    bevelSegments: 2,
  });
  addPart(wingGroup, wingGeo, mAntiSkin, {
    rot: [0.12, 0.24, 0.08],
    outline: 0.0034,
    name: "black_asta_wing",
  });

  // Anti-Magic jagged shoulder/chest tendrils overlapping right side of mantle/chest
  const chestTendril = addPart(
    chest,
    sculptCurveTube(
      [
        new THREE.Vector3(-0.165, 0.145, 0.030),
        new THREE.Vector3(-0.095, 0.115, 0.098),
        new THREE.Vector3(-0.018, 0.075, 0.118),
      ],
      (t) => { const r = 0.022 * (1 - t * 0.72); return [r, r]; },
      { tubularSegs: 10, radialSegs: 10 }
    ),
    mAntiSkin,
    { outline: 0.0022, name: "black_asta_chest_tendril" }
  );
  blackFormParts.push(chestTendril);

  // ---- Arms: Navy Rolled Sleeves + Cream Rolled Cuffs + Muscular Forearms + 3-Phalanx Hands ----
  const rightArmSkinMeshes: THREE.Mesh[] = [];
  const rightArmVeinMeshes: THREE.Mesh[] = [];

  const makeArm = (side: -1 | 1) => {
    const sh = new THREE.Group();
    sh.position.set(side * 0.194, 0.162, 0);
    chest.add(sh);

    const el = new THREE.Group();
    el.position.set(0, -UPPER_ARM, 0);
    sh.add(el);

    const wr = new THREE.Group();
    wr.position.set(0, -FOREARM_LEN, 0);
    el.add(wr);

    // Shoulder cap
    addPart(
      sh,
      loftRings(
        [
          { y: -0.050, rx: 0.048, rz: 0.046 },
          { y: -0.008, rx: 0.049, rz: 0.047, xOff: -side * 0.008 },
          { y: 0.022, rx: 0.034, rz: 0.036, xOff: -side * 0.022 },
        ],
        16
      ),
      mJacket,
      { outline: 0.0034, name: side < 0 ? "shoulder_cap_R" : "shoulder_cap_L" }
    );

    // Upper sleeve down to elbow (`sculptLimbGeo` extends from y=0 down to y=-len!)
    addPart(sh, sculptLimbGeo(UPPER_ARM * 0.96, 0.047, 0.044, 0.040), mJacket, {
      outline: 0.0036,
      name: side < 0 ? "upper_sleeve_R" : "upper_sleeve_L",
    });

    // Rolled cream cuff just below elbow
    addPart(
      el,
      loftRings(
        [
          { y: -0.045, rx: 0.045, rz: 0.043 },
          { y: 0.015, rx: 0.048, rz: 0.046 },
        ],
        18
      ),
      mTunic,
      { outline: 0.0030, name: side < 0 ? "rolled_cuff_R" : "rolled_cuff_L" }
    );

    // Muscular bare forearm (`sculptLimbGeo(len, rTop, rMid, rBot)` from y=0 down to y=-FOREARM_LEN!)
    const forearmMesh = addPart(el, sculptLimbGeo(FOREARM_LEN, 0.040, 0.037, 0.027), mSkin, {
      outline: 0.0030,
      name: side < 0 ? "forearm_R" : "forearm_L",
    });

    const hand = buildHand3D(side, mSkin, { scale: 0.94, outline: 0.0022, outlineColor: skinInk });
    wr.add(hand.root);

    if (side < 0) {
      rightArmSkinMeshes.push(forearmMesh);
      hand.root.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh && !obj.userData.isOutline) {
          rightArmSkinMeshes.push(obj as THREE.Mesh);
        }
      });
      // Crimson Anti-Magic lightning vein ribbon wrapping right forearm
      const vein = addPart(
        el,
        sculptCurveTube(
          [
            new THREE.Vector3(-0.022, -0.035, 0.030),
            new THREE.Vector3(0.018, -0.105, 0.032),
            new THREE.Vector3(-0.012, -0.180, 0.024),
          ],
          () => [0.0055, 0.0055],
          { tubularSegs: 10, radialSegs: 8 }
        ),
        mAntiVein,
        { outline: 0.0012, name: "black_asta_arm_vein" }
      );
      rightArmVeinMeshes.push(vein);
    }

    return { sh, el, wr, hand };
  };
  const armR = makeArm(-1);
  const armL = makeArm(1);

  // ---- Compact Stocky Trousers + Cuffed Charcoal Boots w/ Cream Laced Toe-Caps (Grounded y = 0.000!) ----
  const makeLeg = (side: -1 | 1) => {
    const th = new THREE.Group();
    th.position.set(side * 0.092, -0.020, 0);
    hips.add(th);

    const kn = new THREE.Group();
    kn.position.set(0, -THIGH_LEN, 0);
    th.add(kn);

    const an = new THREE.Group();
    an.position.set(0, -SHIN_LEN, 0);
    kn.add(an);

    buildSkinnedLimb(
      [th, kn, an],
      [THIGH_LEN, SHIN_LEN],
      (t) => {
        if (t < 0.5) {
          const u = t / 0.5;
          const r = 0.072 - 0.018 * (u * u * (3 - 2 * u));
          return [r, r * 0.96];
        }
        const u = (t - 0.5) / 0.5;
        const r = 0.054 + Math.sin(u * Math.PI * 0.7) * 0.005 - 0.012 * u;
        return [r, r * 0.96];
      },
      mPants,
      { steps: 22, rSegs: 20, outline: 0.0040, name: side < 0 ? "trouser_R" : "trouser_L" }
    );

    // Charcoal boot cuff & ankle shaft
    addPart(
      an,
      loftRings(
        [
          { y: -0.044, rx: 0.045, rz: 0.092, zOff: 0.025 },
          { y: -0.010, rx: 0.044, rz: 0.076, zOff: 0.016 },
          { y: 0.072, rx: 0.046, rz: 0.048, zOff: 0.002 },
          { y: 0.098, rx: 0.053, rz: 0.054, zOff: 0.002 },
        ],
        20
      ),
      mBootDark,
      { outline: 0.0036, name: side < 0 ? "boot_R" : "boot_L" }
    );
    // Light cream-grey rounded toe cap (iconic Asta boot look!)
    addPart(
      an,
      loftRings(
        [
          { y: -0.046, rx: 0.043, rz: 0.042, zOff: 0.088 },
          { y: -0.022, rx: 0.040, rz: 0.036, zOff: 0.082 },
          { y: -0.005, rx: 0.024, rz: 0.020, zOff: 0.072 },
        ],
        16
      ),
      mBootToe,
      { outline: 0.0024, name: side < 0 ? "boot_toe_R" : "boot_toe_L" }
    );
    // Chunky sole bottom exact at y = -0.065 => world y = 0.835 - 0.020 - 0.375 - 0.375 - 0.065 = 0.000!
    addPart(
      an,
      loftRings(
        [
          { y: -0.065, rx: 0.049, rz: 0.112, zOff: 0.036 },
          { y: -0.045, rx: 0.047, rz: 0.106, zOff: 0.033 },
        ],
        18
      ),
      mBootDark,
      { outline: 0.0032, name: side < 0 ? "boot_sole_R" : "boot_sole_L" }
    );

    return { th, kn, an };
  };
  const legR = makeLeg(-1);
  const legL = makeLeg(1);

  // ---- Optional Attached Hero Props (`attachThroughGrip` / `attachToHand`) ----
  let swordProp: THREE.Group | undefined;
  let swordSocket: THREE.Group | undefined;
  if (opts.withSword) {
    swordProp = buildDemonSlayerSword3D({ antiMagicGlow: isBlack });
    const entry = ASTA_GRIP_LEDGER.sword_block;
    swordSocket = attachThroughGrip(armR.hand, swordProp, {
      gripY: DEMON_SLAYER_GRIP_Y,
      guardY: DEMON_SLAYER_GUARD_Y,
      pos: entry.handSocketPos,
      rot: entry.handSocketRot,
    });
  }

  let grimoireProp: THREE.Group | undefined;
  let grimoireSocket: THREE.Group | undefined;
  if (opts.withGrimoire) {
    grimoireProp = buildFiveLeafGrimoire3D({
      openAmount: opts.grimoireOpen ?? 0.72,
      auraGlow: isBlack,
    });
    const entry = ASTA_GRIP_LEDGER.grimoire_hold;
    grimoireSocket = attachToHand(armL.hand, grimoireProp, {
      pos: entry.handSocketPos,
      rot: entry.handSocketRot,
      name: "grimoire_hand_socket",
    });
  }

  // ---- Form Toggle Helper (Base Asta <-> Black Asta) ----
  const setBlackForm = (on: boolean) => {
    isBlack = on;
    for (const obj of blackFormParts) obj.visible = on;
    for (const m of rightHairMeshes) m.material = on ? mHairBlack : mHairAsh;
    for (const m of rightArmSkinMeshes) m.material = on ? mAntiSkin : mSkin;
    for (const v of rightArmVeinMeshes) v.visible = on;
    faceCtrl.setExpr(on ? "snarl" : defaultExpr, -1, false, true);
  };
  setBlackForm(isBlack);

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
    extra: {
      headband_tail_L: hbTailL,
      headband_tail_R: hbTailR,
      mantle_back: mantleBackGroup,
      wing_R: wingGroup,
    },
  };

  const { overlay, boneCount } = attachBoneVisualizer(joints);

  const setExpr = (expr: AnimeExpr | string, t = -1, talk = false) => {
    faceCtrl.setExpr(expr, t, talk, true);
  };
  const setGaze = (gx: number, gy: number) => {
    faceCtrl.setGaze(gx, gy);
  };

  const setSwordStance = (stance: Exclude<AstaGripStanceId, "grimoire_hold"> | "none") => {
    if (!swordSocket) return;
    if (stance === "none") {
      swordSocket.visible = false;
      return;
    }
    swordSocket.visible = true;
    const entry = ASTA_GRIP_LEDGER[stance];
    swordSocket.position.set(...entry.handSocketPos);
    swordSocket.rotation.set(...entry.handSocketRot);
  };

  const setGrimoireHeld = (held: boolean) => {
    if (grimoireSocket) grimoireSocket.visible = held;
  };

  const setPose = (pose: string, t = 0) => {
    const breath = Math.sin(t * 2.5) * 0.012;
    hips.position.set(0, BASE_HIPS_Y + breath, 0);
    hips.rotation.set(0, 0, 0);
    spine.rotation.set(0, 0, 0);
    chest.rotation.set(0, 0, 0);
    neck.rotation.set(0, 0, 0);
    head.rotation.set(0, Math.sin(t * 1.1) * 0.04, 0);
    armR.wr.rotation.set(0, 0, 0);
    armL.wr.rotation.set(0, 0, 0);
    legL.th.rotation.set(0, 0, 0.045);
    legR.th.rotation.set(0, 0, -0.045);
    legL.kn.rotation.set(0, 0, 0);
    legR.kn.rotation.set(0, 0, 0);
    legL.an.rotation.set(0, 0, 0);
    legR.an.rotation.set(0, 0, 0);

    if (pose === "sword_shoulder") {
      setExpr(isBlack ? "snarl" : "grin", t);
      setSwordStance("sword_shoulder");
      spine.rotation.set(0.02, -0.08, 0);
      head.rotation.set(-0.02, 0.08, 0);
      armR.sh.rotation.set(-1.12, -0.18, -0.52);
      armR.el.rotation.set(-1.68, 0, 0.14);
      armR.wr.rotation.set(0.18, 0, 0);
      armR.hand.setGesture("grip_blade");
      armL.sh.rotation.set(0.14, 0, 0.24);
      armL.el.rotation.set(-0.55, 0, 0);
      armL.hand.setGesture("fist");
      legL.th.rotation.set(-0.06, -0.08, 0.12);
      legL.kn.rotation.set(0.08, 0, 0);
      legR.th.rotation.set(0.06, 0.08, -0.12);
      legR.kn.rotation.set(0.08, 0, 0);
    } else if (pose === "sword_block") {
      setExpr("intense", t);
      setSwordStance("sword_block");
      hips.position.y = BASE_HIPS_Y - 0.06;
      spine.rotation.set(0.14, 0, 0);
      head.rotation.set(-0.10, 0, 0);
      armR.sh.rotation.set(-0.92, 0.34, -0.18);
      armR.el.rotation.set(-0.88, 0, 0.22);
      armR.wr.rotation.set(0.12, 0, 0);
      armR.hand.setGesture("grip_blade");
      armL.sh.rotation.set(-0.88, -0.34, 0.18);
      armL.el.rotation.set(-0.92, 0, -0.22);
      armL.hand.setGesture("grip_blade");
      legL.th.rotation.set(-0.22, -0.14, 0.18);
      legL.kn.rotation.set(0.36, 0, 0);
      legR.th.rotation.set(0.18, 0.14, -0.18);
      legR.kn.rotation.set(0.28, 0, 0);
    } else if (pose === "sword_drag") {
      setExpr("snarl", t);
      setSwordStance("sword_drag");
      hips.position.y = BASE_HIPS_Y - 0.08;
      spine.rotation.set(0.22, -0.22, 0);
      head.rotation.set(-0.14, 0.22, 0);
      armR.sh.rotation.set(-0.42, 0.14, -0.26);
      armR.el.rotation.set(-0.34, 0, 0);
      armR.hand.setGesture("grip_blade");
      armL.sh.rotation.set(-0.56, -0.34, 0.12);
      armL.el.rotation.set(-0.48, 0, 0);
      armL.hand.setGesture("grip_blade");
      legL.th.rotation.set(-0.34, -0.16, 0.18);
      legL.kn.rotation.set(0.56, 0, 0);
      legR.th.rotation.set(0.28, 0.16, -0.18);
      legR.kn.rotation.set(0.34, 0, 0);
    } else if (pose === "sword_slash") {
      setExpr("shout", t);
      setSwordStance("sword_slash");
      hips.position.y = BASE_HIPS_Y - 0.05;
      spine.rotation.set(0.14, 0.34, 0);
      chest.rotation.set(0.06, 0.22, 0);
      head.rotation.set(-0.06, -0.38, 0);
      armR.sh.rotation.set(-0.95, 0.38, -0.24);
      armR.el.rotation.set(-0.24, 0, 0);
      armR.hand.setGesture("grip_blade");
      armL.sh.rotation.set(0.22, 0.14, 0.38);
      armL.el.rotation.set(-0.62, 0, 0);
      armL.hand.setGesture("fist");
      legL.th.rotation.set(-0.26, -0.16, 0.16);
      legL.kn.rotation.set(0.42, 0, 0);
      legR.th.rotation.set(0.24, 0.16, -0.16);
      legR.kn.rotation.set(0.26, 0, 0);
    } else if (pose === "grimoire_hold") {
      setExpr("serious", t);
      setGrimoireHeld(true);
      armL.sh.rotation.set(-0.68, -0.14, 0.18);
      armL.el.rotation.set(-0.92, 0, 0);
      armL.wr.rotation.set(0.32, 0.42, 0.12);
      armL.hand.setGesture("power_palm");
      armR.sh.rotation.set(0.08, 0, -0.16);
      armR.el.rotation.set(-0.28, 0, 0);
      armR.hand.setGesture("fist");
    } else if (pose === "recoil_drop") {
      setExpr("pain", t);
      hips.position.y = BASE_HIPS_Y - 0.30;
      spine.rotation.set(0.28, 0.04, 0);
      head.rotation.set(-0.20, -0.06, 0.04);
      armL.sh.rotation.set(-0.34, 0.14, 0.28);
      armL.el.rotation.set(-0.75, 0, 0);
      armL.hand.setGesture("open");
      armR.sh.rotation.set(-0.48, -0.10, -0.24);
      armR.el.rotation.set(-0.26, 0, 0);
      armR.hand.setGesture("open");
      legL.th.rotation.set(-1.12, -0.14, 0.16);
      legL.kn.rotation.set(1.36, 0, 0);
      legR.th.rotation.set(0.24, 0.12, -0.12);
      legR.kn.rotation.set(1.52, 0, 0);
    } else if (pose === "power_point") {
      setExpr(isBlack ? "shout" : "grin", t);
      armR.sh.rotation.set(-1.26, 0.14, -0.22);
      armR.el.rotation.set(-0.28, 0, 0);
      armR.hand.setGesture("point_up");
      armL.sh.rotation.set(0.14, 0, 0.26);
      armL.el.rotation.set(-0.44, 0, 0);
      armL.hand.setGesture("fist");
    } else if (pose === "a_pose") {
      setExpr("neutral", -1);
      armR.sh.rotation.set(0, 0, -0.46);
      armR.el.rotation.set(0, 0, 0);
      armR.hand.setGesture("open");
      armL.sh.rotation.set(0, 0, 0.46);
      armL.el.rotation.set(0, 0, 0);
      armL.hand.setGesture("open");
    } else {
      setExpr(defaultExpr, t);
      armR.sh.rotation.set(0.08, 0, -0.18);
      armR.el.rotation.set(-0.24, 0, 0);
      armR.hand.setGesture("fist");
      armL.sh.rotation.set(0.08, 0, 0.18);
      armL.el.rotation.set(-0.24, 0, 0);
      armL.hand.setGesture("relaxed");
    }
  };

  const setAction = (action: string, _p: number, t: number) => {
    setPose(action, t);
  };

  setPose(opts.withSword ? "sword_block" : opts.withGrimoire ? "grimoire_hold" : "idle", 0);
  return {
    name: "AstaAnimeRig3D",
    root,
    joints,
    handL: armL.hand,
    handR: armR.hand,
    swordSocket,
    grimoireSocket,
    swordProp,
    grimoireProp,
    setBlackForm,
    setSwordStance,
    setGrimoireHeld,
    setPose,
    setAction,
    setExpr,
    setGaze,
    setXRayRig: (on: boolean) => applyXRayMode(root, overlay, on),
    getBoneCount: () => boneCount,
  };
}

export const buildAstaRig3D = buildGuestRig3D;
