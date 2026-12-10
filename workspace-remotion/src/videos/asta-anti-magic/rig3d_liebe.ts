// Liebe 3D Anime Devil Rig (~1.50 m lean wiry build inside Five-Leaf Grimoire)
// Tailored strictly to ref_pack/approved_media/characters/liebe/*
import * as THREE from "three";
import {
  AnimeExpr,
  AnimeFaceLayout,
  AnimeRig3D,
  RigJoints,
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
  paintHairStrandTex,
  sculptCurveTube,
  sculptGarmentShell,
  sculptHairRibbon,
  sculptLimbGeo,
} from "./rig3d_core";

export function buildLiebeRig3D(opts: { expr?: AnimeExpr } = {}): AnimeRig3D {
  const root = new THREE.Group();
  root.name = "LiebeAnimeRig3D";

  const skinBase = "#f0dfd4";
  const skinShade = "#bda096";
  const skinInk = deriveInkColor(skinBase, "#1f101a", 0.45);
  const hairInk = deriveInkColor("#e2e2e6", "#23222b", 0.45);
  const darkInk = "#0c0810";

  const mSkin = makeAnimeMat({
    color: skinBase,
    shadowColor: skinShade,
    rimColor: "#ffece4",
    rimPower: 3.4,
    rimStrength: 0.34,
    specStrength: 0.05,
    sssColor: "#e67064",
    sssStrength: 0.20,
    outlineColor: skinInk,
  });

  const mDevilDark = makeAnimeMat({
    color: "#222026",
    shadowColor: "#110f14",
    rimColor: "#ff2344",
    rimPower: 2.8,
    rimStrength: 0.48,
    specStrength: 0.08,
    outlineColor: darkInk,
  });

  const mDevilCloak = makeAnimeMat({
    color: "#2a2730",
    shadowColor: "#141218",
    rimColor: "#9c485b",
    rimPower: 3.0,
    rimStrength: 0.36,
    specStrength: 0.0,
    outlineColor: darkInk,
  });

  const mVeinRed = makeAnimeMat({
    color: "#d91e3e",
    shadowColor: "#6e0a1a",
    rimColor: "#ff6680",
    rimPower: 2.4,
    rimStrength: 0.78,
    specStrength: 0.14,
    outlineColor: "#24040a",
  });

  const mHair = makeAnimeMat({
    color: "#ffffff",
    shadowColor: "#9da0ab",
    map: paintHairStrandTex({
      baseColor: "#e2e2e6",
      rootShadowColor: "#a0a3b0",
      tipColor: "#f2f2f5",
      highlightColor: "#ffffff",
      strandCount: 44,
      seed: 91,
    }),
    rimColor: "#ffffff",
    rimPower: 2.5,
    rimStrength: 0.56,
    specStrength: 0.14,
    specSize: 0.90,
    isHair: true,
    hairRingColor: "#ffffff",
    hairRingStrength: 0.44,
    hairRingShift: 0.08,
    outlineColor: hairInk,
  });

  const defaultExpr: AnimeExpr = opts.expr ?? "smirk";

  // Dark devil eye-sockets & vertical cheek-to-neck streaks matching liebe_front.png
  const drawLiebeMarks = (ctx: CanvasRenderingContext2D, _w: number, _h: number, L: AnimeFaceLayout) => {
    ctx.save();
    for (const s of [-1, 1] as const) {
      const ex = L.cx + s * L.eyeDx;
      ctx.fillStyle = "#17141d";
      // Jagged dark sclera/orbital shadow
      ctx.beginPath();
      ctx.ellipse(ex, L.eyeY, L.eyeW * 0.64, L.eyeH * 0.62, s * -0.14, 0, Math.PI * 2);
      ctx.fill();
      // Vertical black streak running down cheek toward jaw
      ctx.beginPath();
      ctx.moveTo(ex - L.eyeW * 0.12, L.eyeY + L.eyeH * 0.35);
      ctx.lineTo(ex + L.eyeW * 0.14, L.eyeY + L.eyeH * 0.35);
      ctx.lineTo(ex + s * L.eyeW * 0.08, L.eyeY + L.eyeH * 2.10);
      ctx.lineTo(ex - s * L.eyeW * 0.12, L.eyeY + L.eyeH * 2.05);
      ctx.closePath();
      ctx.fill();

      // Glowing crimson iris inside dark orbital socket
      ctx.fillStyle = "#c82438";
      ctx.beginPath();
      ctx.arc(ex, L.eyeY + 2, L.eyeW * 0.25, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#ff6880";
      ctx.beginPath();
      ctx.arc(ex, L.eyeY + 6, L.eyeW * 0.12, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#0b070e";
      ctx.beginPath();
      ctx.ellipse(ex, L.eyeY + 2, L.eyeW * 0.05, L.eyeH * 0.22, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(ex + s * 6, L.eyeY - 8, 5.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  };

  const faceCtrl = createAnimeFaceController({
    skinColor: skinBase,
    skinShade,
    irisColor: "#c82438",
    irisInnerColor: "#ff6e85",
    irisDarkColor: "#4a0814",
    browColor: "#222028",
    lashColor: "#14101a",
    expr: defaultExpr,
    eyeShape: "sharp_shonen",
    eyeScale: 1.0,
    eyeYFrac: 0.540,
    eyeSpacing: 1.02,
    eyeWidthScale: 1.04,
    eyeHeightScale: 0.96,
    eyeSlant: 0.30,
    irisScale: 0.88,
    browHeightOffset: -4,
    browThickness: 1.12,
    browSlantOffset: 0.22,
    mouthWidthScale: 1.08,
    cheekBlush: 0,
    blinkSeed: 53,
    customDraw: drawLiebeMarks,
  });

  const mFace = makeAnimeMat({
    color: "#ffffff",
    shadowColor: skinShade,
    map: faceCtrl.initialTex,
    rimColor: "#ffece4",
    rimPower: 3.6,
    rimStrength: 0.28,
    specStrength: 0.04,
    sssColor: "#e67064",
    sssStrength: 0.20,
    outlineColor: skinInk,
    isFace: true,
  });
  faceCtrl.attachMaterial(mFace);

  // ---- ~1.50 m Lean Wiry Devil Skeleton Hierarchy ----
  // Grounding: 0.795 - 0.020 - 0.360 - 0.360 - 0.055 = 0.000 m exact!
  const BASE_HIPS_Y = 0.795;
  const THIGH_LEN = 0.360;
  const SHIN_LEN = 0.360;
  const UPPER_ARM = 0.220;
  const FOREARM_LEN = 0.210;

  const hips = new THREE.Group();
  hips.position.set(0, BASE_HIPS_Y, 0);
  root.add(hips);

  const spine = new THREE.Group();
  spine.position.set(0, 0.058, 0);
  hips.add(spine);

  const chest = new THREE.Group();
  chest.position.set(0, 0.198, 0);
  spine.add(chest);

  const neck = new THREE.Group();
  neck.position.set(0, 0.188, 0);
  chest.add(neck);

  const head = new THREE.Group();
  head.position.set(0, 0.072, 0);
  neck.add(head);

  // Pelvis & tattered tunic hem
  addPart(
    hips,
    loftRings(
      [
        { y: -0.055, rx: 0.106, rz: 0.078 },
        { y: 0.015, rx: 0.112, rz: 0.082 },
        { y: 0.078, rx: 0.104, rz: 0.076 },
      ],
      22
    ),
    mDevilDark,
    { outline: 0.0038, name: "liebe_pelvis" }
  );
  addPart(
    hips,
    sculptGarmentShell(
      [
        { y: -0.120, rx: 0.140, rz: 0.100, foldAmp: 0.042, foldFreq: 9, hemWave: 0.028 },
        { y: 0.000, rx: 0.122, rz: 0.088, foldAmp: 0.020, foldFreq: 8 },
        { y: 0.075, rx: 0.110, rz: 0.080 },
      ],
      { rSegs: 30, openFrontAngle: 0.14, hemOpenExtra: 0.16, thickness: 0.0045 }
    ),
    mDevilCloak,
    { outline: 0.0034, name: "liebe_tattered_hem" }
  );

  // Torso (lean dark inner chest + bare upper collarbone V-opening + ragged upturned collar)
  addPart(
    spine,
    loftRings(
      [
        { y: -0.010, rx: 0.100, rz: 0.072 },
        { y: 0.160, rx: 0.106, rz: 0.076 },
        { y: 0.335, rx: 0.145, rz: 0.086 },
        { y: 0.388, rx: 0.098, rz: 0.072 },
      ],
      24
    ),
    mSkin,
    { outline: 0.0034, name: "liebe_chest_skin" }
  );
  addPart(
    spine,
    sculptGarmentShell(
      [
        { y: -0.015, rx: 0.112, rz: 0.082, foldAmp: 0.026, foldFreq: 8, hemWave: 0.016 },
        { y: 0.160, rx: 0.114, rz: 0.084, foldAmp: 0.014, foldFreq: 7 },
        { y: 0.320, rx: 0.156, rz: 0.096, hemWave: 0.014 },
        { y: 0.380, rx: 0.122, rz: 0.086 },
      ],
      { rSegs: 30, openFrontAngle: 0.42, hemOpenExtra: 0.12, thickness: 0.0048 }
    ),
    mDevilCloak,
    { outline: 0.0038, name: "liebe_cloak_torso" }
  );
  addPart(
    chest,
    sculptGarmentShell(
      [
        { y: 0.145, rx: 0.068, rz: 0.070 },
        { y: 0.215, rx: 0.088, rz: 0.084, hemWave: 0.012 },
      ],
      { rSegs: 24, openFrontAngle: 0.56, hemOpenExtra: -0.10, thickness: 0.0045 }
    ),
    mDevilCloak,
    { outline: 0.0032, name: "liebe_high_collar" }
  );

  // Seamless neck & sculpted sharp youthful devil head
  buildAnimeNeck3D(neck, head, mSkin, {
    headScale: 0.92,
    radiusScale: 0.96,
    neckOffsetZ: -0.018,
    collarFlare: 0.98,
    outline: 0.0030,
    outlineColor: skinInk,
  });

  buildAnimeHead3D(head, mFace, mSkin, {
    archetype: "shonen_male",
    scale: 0.92,
    widthScale: 0.96,
    jawSharpness: 1.06,
    faceLength: 0.95,
    foreheadHeight: 0.88,
    craniumDepth: 1.0,
    cheekWidth: 0.95,
    jawWidth: 0.92,
    jawHeight: 0.98,
    jawAngle: 1.04,
    chinWidth: 0.88,
    chinForward: 0.0,
    noseScale: 0.94,
    noseBridge: 1.02,
    browRidge: 1.0,
    earScale: 0.0, // custom long pointed devil ears sculpted right below!
    neckSocket: true,
    neckRadius: 0.96,
    outline: 0.0034,
    outlineColor: skinInk,
  });

  // Long pointed devil ears (x = +/- 0.088 -> +/- 0.165)
  for (const s of [-1, 1] as const) {
    addPart(
      head,
      sculptHairRibbon(
        [
          new THREE.Vector3(s * 0.082, 0.095, -0.006),
          new THREE.Vector3(s * 0.132, 0.104, -0.016),
          new THREE.Vector3(s * 0.172, 0.118, -0.032),
        ],
        (t) => 0.026 * (1 - t * 0.86),
        { curveSegs: 8, thickRatio: 0.34, ridgeCrest: 0.30, refNormal: new THREE.Vector3(0, 0.4, 1) }
      ),
      mSkin,
      { outline: 0.0024, name: s < 0 ? "devil_ear_R" : "devil_ear_L" }
    );
  }

  // Twin curved charcoal-black horns sweeping out & downward around temples
  for (const s of [-1, 1] as const) {
    addPart(
      head,
      sculptCurveTube(
        [
          new THREE.Vector3(s * 0.066, 0.168, 0.014),
          new THREE.Vector3(s * 0.116, 0.194, 0.036),
          new THREE.Vector3(s * 0.138, 0.156, 0.064),
          new THREE.Vector3(s * 0.114, 0.114, 0.084),
        ],
        (t) => { const r = 0.024 * (1 - t * 0.68); return [r, r]; },
        { tubularSegs: 14, radialSegs: 12 }
      ),
      mDevilDark,
      { outline: 0.0028, name: s < 0 ? "liebe_horn_R" : "liebe_horn_L" }
    );
  }

  // Ash-white crown cap & messy upward spikes
  addPart(
    head,
    loftRings(
      [
        { y: 0.148, rx: 0.090, rz: 0.098, zOff: -0.008 },
        { y: 0.184, rx: 0.088, rz: 0.098, zOff: -0.010 },
        { y: 0.214, rx: 0.070, rz: 0.082, zOff: -0.010 },
        { y: 0.232, rx: 0.036, rz: 0.044, zOff: -0.008 },
      ],
      26
    ),
    mHair,
    { outline: 0.0030, name: "liebe_hair_cap" }
  );

  const spikes: Array<{ pts: [number, number, number][]; w: number }> = [
    { pts: [[0.0, 0.214, 0.004], [0.008, 0.288, 0.004], [0.0, 0.336, -0.010]], w: 0.044 },
    { pts: [[-0.036, 0.204, 0.006], [-0.064, 0.274, 0.004], [-0.080, 0.308, -0.010]], w: 0.044 },
    { pts: [[0.036, 0.204, 0.006], [0.064, 0.274, 0.004], [0.080, 0.308, -0.010]], w: 0.044 },
    { pts: [[-0.062, 0.185, -0.008], [-0.118, 0.228, -0.028], [-0.145, 0.236, -0.045]], w: 0.042 },
    { pts: [[0.062, 0.185, -0.008], [0.118, 0.228, -0.028], [0.145, 0.236, -0.045]], w: 0.042 },
    { pts: [[0.0, 0.194, -0.050], [0.0, 0.252, -0.102], [0.004, 0.268, -0.130]], w: 0.048 },
    { pts: [[-0.042, 0.145, -0.060], [-0.066, 0.098, -0.096], [-0.056, 0.050, -0.104]], w: 0.038 },
    { pts: [[0.042, 0.145, -0.060], [0.066, 0.098, -0.096], [0.056, 0.050, -0.104]], w: 0.038 },
    // Short parted white front bangs framing eyes
    { pts: [[-0.048, 0.194, 0.044], [-0.056, 0.142, 0.086], [-0.050, 0.102, 0.086]], w: 0.024 },
    { pts: [[-0.010, 0.200, 0.052], [-0.006, 0.146, 0.094], [0.002, 0.104, 0.092]], w: 0.026 },
    { pts: [[0.038, 0.196, 0.048], [0.048, 0.144, 0.088], [0.052, 0.104, 0.084]], w: 0.024 },
  ];
  spikes.forEach((sp, i) => {
    addPart(
      head,
      sculptHairRibbon(
        sp.pts.map((p) => new THREE.Vector3(...p)),
        (t) => sp.w * (1 - Math.pow(t, 1.35) * 0.90),
        {
          curveSegs: 11,
          thickRatio: 0.42,
          ridgeCrest: 0.38,
          refNormal: new THREE.Vector3(sp.pts[0][0], 0.4, sp.pts[0][2] - 0.04).normalize(),
        }
      ),
      mHair,
      { outline: 0.0026, name: `liebe_spike_${i}` }
    );
  });

  // ---- Twin Jagged Bat-Like Devil Wings ----
  const wingL = new THREE.Group();
  const wingR = new THREE.Group();
  const makeWingMesh = (s: -1 | 1, wg: THREE.Group) => {
    wg.position.set(s * 0.078, 0.120, -0.082);
    chest.add(wg);
    const sh = new THREE.Shape();
    sh.moveTo(0, 0);
    sh.quadraticCurveTo(s * 0.22, 0.36, s * 0.50, 0.46);
    sh.quadraticCurveTo(s * 0.40, 0.24, s * 0.56, 0.10);
    sh.quadraticCurveTo(s * 0.40, 0.04, s * 0.48, -0.14);
    sh.quadraticCurveTo(s * 0.28, -0.08, s * 0.30, -0.24);
    sh.quadraticCurveTo(s * 0.16, -0.12, s * 0.12, -0.26);
    sh.lineTo(0, -0.10);
    sh.closePath();
    const wGeo = new THREE.ExtrudeGeometry(sh, {
      depth: 0.014,
      bevelEnabled: true,
      bevelThickness: 0.005,
      bevelSize: 0.005,
      bevelSegments: 2,
    });
    addPart(wg, wGeo, mDevilDark, {
      rot: [0.10, -s * 0.24, 0],
      outline: 0.0032,
      name: s < 0 ? "liebe_wing_R" : "liebe_wing_L",
    });
  };
  makeWingMesh(-1, wingR);
  makeWingMesh(1, wingL);

  // ---- Slender Spade-Tipped Devil Tail (3 articulated spring nodes) ----
  const tail0 = new THREE.Group();
  tail0.position.set(0, 0.010, -0.082);
  hips.add(tail0);
  addPart(
    tail0,
    sculptCurveTube(
      [
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(0.08, -0.12, -0.18),
        new THREE.Vector3(0.24, -0.18, -0.28),
        new THREE.Vector3(0.38, -0.10, -0.24),
      ],
      (t) => { const r = 0.014 * (1 - t * 0.45); return [r, r]; },
      { tubularSegs: 14, radialSegs: 10 }
    ),
    mDevilDark,
    { outline: 0.0024, name: "liebe_tail_stem" }
  );
  addPart(tail0, new THREE.ConeGeometry(0.032, 0.075, 4), mDevilDark, {
    pos: [0.40, -0.085, -0.22],
    rot: [0.4, 0.3, -1.2],
    scale: [1.0, 1.0, 0.35],
    outline: 0.0022,
    name: "liebe_tail_spade",
  });

  // ---- Arms (dark devil arms + crimson veins on right arm + clawed hands) ----
  const makeArm = (side: -1 | 1) => {
    const sh = new THREE.Group();
    sh.position.set(side * 0.168, 0.152, 0);
    chest.add(sh);

    const el = new THREE.Group();
    el.position.set(0, -UPPER_ARM, 0);
    sh.add(el);

    const wr = new THREE.Group();
    wr.position.set(0, -FOREARM_LEN, 0);
    el.add(wr);

    buildSkinnedLimb(
      [sh, el, wr],
      [UPPER_ARM, FOREARM_LEN],
      (t) => {
        const r = 0.034 - 0.010 * t;
        return [r, r * 0.94];
      },
      mDevilDark,
      { steps: 18, rSegs: 16, outline: 0.0030, name: side < 0 ? "liebe_arm_R" : "liebe_arm_L" }
    );
    if (side < 0) {
      addPart(
        sh,
        sculptCurveTube(
          [
            new THREE.Vector3(-0.016, -0.040, 0.026),
            new THREE.Vector3(0.014, -0.180, 0.028),
            new THREE.Vector3(-0.012, -0.340, 0.022),
          ],
          () => [0.0045, 0.0045],
          { tubularSegs: 12, radialSegs: 8 }
        ),
        mVeinRed,
        { outline: 0.0010, name: "liebe_right_arm_vein" }
      );
    }
    const hand = buildHand3D(side, mDevilDark, {
      scale: 0.90,
      claws: true,
      clawMat: mDevilDark,
      outline: 0.0022,
      outlineColor: darkInk,
    });
    wr.add(hand.root);
    return { sh, el, wr, hand };
  };
  const armR = makeArm(-1);
  const armL = makeArm(1);

  // ---- Legs (dark leggings + clawed devil feet grounded at exact y = 0.000!) ----
  const makeLeg = (side: -1 | 1) => {
    const th = new THREE.Group();
    th.position.set(side * 0.078, -0.020, 0);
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
        const r = 0.056 - 0.022 * t;
        return [r, r * 0.96];
      },
      mDevilDark,
      { steps: 20, rSegs: 18, outline: 0.0036, name: side < 0 ? "liebe_leg_R" : "liebe_leg_L" }
    );

    // Foot bottom at y = -0.055 => 0.795 - 0.020 - 0.360 - 0.360 - 0.055 = 0.000!
    addPart(
      an,
      loftRings(
        [
          { y: -0.055, rx: 0.042, rz: 0.098, zOff: 0.032 },
          { y: -0.032, rx: 0.040, rz: 0.088, zOff: 0.026 },
          { y: 0.015, rx: 0.035, rz: 0.045, zOff: 0.005 },
        ],
        16
      ),
      mDevilCloak,
      { outline: 0.0030, name: side < 0 ? "liebe_foot_R" : "liebe_foot_L" }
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
    extra: {
      tail_0: tail0,
      wing_L: wingL,
      wing_R: wingR,
    },
  };

  const { overlay, boneCount } = attachBoneVisualizer(joints);

  const setExpr = (expr: AnimeExpr | string, t = -1, talk = false) => {
    faceCtrl.setExpr(expr, t, talk, true);
  };
  const setGaze = (gx: number, gy: number) => {
    faceCtrl.setGaze(gx, gy);
  };

  const setPose = (pose: string, t = 0) => {
    const breath = Math.sin(t * 2.2) * 0.010;
    hips.position.set(0, BASE_HIPS_Y + breath, 0);
    hips.rotation.set(0, 0, 0);
    spine.rotation.set(0, 0, 0);
    chest.rotation.set(0, 0, 0);
    head.rotation.set(0, Math.sin(t * 1.1) * 0.05, 0);
    legL.th.rotation.set(0, 0, 0.04);
    legR.th.rotation.set(0, 0, -0.04);
    legL.kn.rotation.set(0, 0, 0);
    legR.kn.rotation.set(0, 0, 0);

    if (pose === "devil_grin") {
      setExpr("grin", t);
      spine.rotation.set(0.06, -0.14, 0);
      head.rotation.set(0.08, 0.16, 0.04);
      armR.sh.rotation.set(-0.42, 0.12, -0.32);
      armR.el.rotation.set(-0.68, 0, 0);
      armR.hand.setGesture("open");
      armL.sh.rotation.set(0.18, 0, 0.34);
      armL.el.rotation.set(-0.48, 0, 0);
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
      armR.sh.rotation.set(0.06, 0, -0.22);
      armR.el.rotation.set(-0.22, 0, 0);
      armR.hand.setGesture("relaxed");
      armL.sh.rotation.set(0.06, 0, 0.22);
      armL.el.rotation.set(-0.22, 0, 0);
      armL.hand.setGesture("relaxed");
    }
  };

  setPose("idle", 0);
  return {
    name: "LiebeAnimeRig3D",
    root,
    joints,
    handL: armL.hand,
    handR: armR.hand,
    setPose,
    setAction: (action: string, _p: number, t: number) => setPose(action, t),
    setExpr,
    setGaze,
    setXRayRig: (on: boolean) => applyXRayMode(root, overlay, on),
    getBoneCount: () => boneCount,
  };
}
