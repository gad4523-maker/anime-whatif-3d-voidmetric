// Adult Gojo. Geometry and painted materials are original episode assets.
import * as THREE from "three";
import { fitGojoBlindfold } from "./episode_props";
import {
  AnimeExpr,
  AnimeRig3D,
  RigJoints,
  RingSpec,
  addPart,
  applyXRayMode,
  attachBoneVisualizer,
  buildAnimeHead3D,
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
  sculptCurveTube,
} from "./rig3d_core";

type GojoRig = AnimeRig3D & { disposeFace: () => void };
type HairLock = { points: [number, number, number][]; width: number; back?: boolean };

export function buildGuestRig3D(opts?: { intense?: boolean; expr?: AnimeExpr }): GojoRig {
  const root = new THREE.Group();
  root.name = "Gojo Satoru";

  const skinInk = deriveInkColor("#e2ac97", "#2e2037", 0.66);
  const hairInk = deriveInkColor("#d4dfef", "#444960", 0.66);
  const uniformInk = "#141523";
  const defaultExpr: AnimeExpr = opts?.expr ?? (opts?.intense ? "intense" : "smirk");
  const mSkin = makeAnimeMat({
    color: "#f5d7cf", shadowColor: "#bd8c91", rimColor: "#fff3f5", rimStrength: 0.28,
    specStrength: 0.035, sssColor: "#f38987", sssStrength: 0.26, outlineColor: skinInk,
  });
  const faceCtrl = createAnimeFaceController({
    skinColor: "#f5d7cf", skinShade: "#c8929b", irisColor: "#2a9ee9", irisInnerColor: "#83eaff",
    irisDarkColor: "#12365e", browColor: "#646279", lashColor: "#413953", maxCacheEntries: 16,
    eyeShape: "narrow_cool", eyeScale: 1.12, expr: defaultExpr, blinkSeed: 17,
  });
  const mFace = makeAnimeMat({
    color: "#ffffff", map: faceCtrl.initialTex, shadowColor: "#c39ca7", rimColor: "#fff6f2", rimStrength: 0.22,
    specStrength: 0.025, sssColor: "#ef8990", sssStrength: 0.24, outlineColor: skinInk,
    isFace: true, faceShadowSoftness: 0.085, emissive: "#77daff", emissiveIntensity: opts?.intense ? 0.28 : 0.09,
    emissiveMap: faceCtrl.getEmissiveTexture(defaultExpr),
  });
  faceCtrl.attachMaterial(mFace);

  const mCoat = makeAnimeMat({
    color: "#eff2ff", shadowColor: "#9292ad", rimColor: "#90a9e2", rimPower: 3.1, rimStrength: 0.26, specStrength: 0.0,
    map: paintClothFoldTex({ baseColor: "#34374d", foldColor: "#242638", seamColor: "#202133", seed: 23 }),
    outlineColor: uniformInk,
  });
  const mCollar = makeAnimeMat({
    color: "#383b54", shadowColor: "#242737", rimColor: "#a3b4e2", rimStrength: 0.26, specStrength: 0, outlineColor: uniformInk,
  });
  const mPants = makeAnimeMat({
    color: "#343749", shadowColor: "#242538", rimColor: "#8ca4d0", rimStrength: 0.24, specStrength: 0, outlineColor: uniformInk,
  });
  const mLeather = makeAnimeMat({
    color: "#242630", shadowColor: "#191c29", rimColor: "#929eb7", rimStrength: 0.22,
    specStrength: 0.16, specSize: 0.86, outlineColor: "#131625",
  });
  const baseHair = {
    shadowColor: "#a0acc6", rimColor: "#ffffff", rimPower: 3.0, rimStrength: 0.34, isHair: true,
    hairRingColor: "#f7f7ff", hairRingStrength: 0.27, hairRingShift: 0.05, outlineColor: hairInk,
  };
  const mHairCrown = makeAnimeMat({ ...baseHair, color: "#e5e9f6" });
  const mHair = makeAnimeMat({
    ...baseHair, color: "#ffffff", specStrength: 0.07,
    map: paintHairStrandTex({ baseColor: "#edf0fa", rootShadowColor: "#d0d9ee", tipColor: "#f5f7ff",
      highlightColor: "#ffffff", strandCount: 58, seed: 37 }),
  });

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

  // Slender closed uniform with a raised folded collar and a quiet asymmetric closure.
  addPart(hips, loftRings([
    { y: -0.096, rx: 0.134, rz: 0.098 }, { y: 0.006, rx: 0.141, rz: 0.103 },
    { y: 0.092, rx: 0.129, rz: 0.093 },
  ], 32), mPants, { outline: 0.0037, name: "trouser_waist" });
  addPart(spine, loftRings([
    { y: -0.145, rx: 0.155, rz: 0.112 }, { y: -0.112, rx: 0.164, rz: 0.114 },
    { y: 0.01, rx: 0.157, rz: 0.113 }, { y: 0.17, rx: 0.151, rz: 0.105 },
    { y: 0.30, rx: 0.183, rz: 0.122 }, { y: 0.403, rx: 0.215, rz: 0.122 },
    { y: 0.443, rx: 0.182, rz: 0.106 }, { y: 0.494, rx: 0.091, rz: 0.076 },
  ], 40), mCoat, { outline: 0.0041, name: "uniform_jacket" });
  addPart(chest, sculptGarmentShell([
    { y: 0.166, rx: 0.099, rz: 0.080 }, { y: 0.207, rx: 0.089, rz: 0.079 },
    { y: 0.268, rx: 0.085, rz: 0.074, zOff: -0.003 },
    { y: 0.319, rx: 0.091, rz: 0.083, zOff: -0.007, hemWave: 0.002 },
  ], { rSegs: 40, thickness: 0.006, openFrontAngle: 0.015 }), mCollar, {
    outline: 0.0031, name: "folded_high_collar",
  });
  const seam = [[0.012, 0.492, 0.075], [0.046, 0.432, 0.105], [0.052, 0.326, 0.119],
    [0.060, 0.176, 0.099], [0.070, -0.017, 0.105], [0.074, -0.125, 0.100]];
  addPart(spine, sculptCurveTube(seam.map((p) => new THREE.Vector3(p[0], p[1], p[2])),
    () => [0.0019, 0.0019], { tubularSegs: 24, radialSegs: 6 }), mCollar, { outline: 0, name: "hidden_placket_edge" });

  addPart(neck, loftRings([
    { y: -0.060, rx: 0.059, rz: 0.056, zOff: -0.009 },
    { y: 0.015, rx: 0.058, rz: 0.050, zOff: -0.015 },
    { y: 0.075, rx: 0.049, rz: 0.043, zOff: -0.012 },
    { y: 0.130, rx: 0.045, rz: 0.042, zOff: -0.005 },
    { y: 0.169, rx: 0.039, rz: 0.034, zOff: 0.003 },
  ], 28), mSkin, { outline: 0.0018, name: "neck" });
  buildAnimeHead3D(head, mFace, mSkin, {
    archetype: "shonen_male", widthScale: 0.91, jawSharpness: 1.12, noseScale: 0.94,
    earScale: 0.89, profileRelief: 1.16, outline: 0.0018, outlineColor: skinInk,
  });

  // Sculpt the hairline, crown and nape as a continuous closed cap under swept locks.
  addPart(head, loftRings([
    {
      y: 0.175, rx: 0.095, rz: 0.110, zOff: -0.009,
      yMod: (th) => Math.sin(th) > 0
        ? 0.017 * Math.sin(th) + Math.sin(th * 4 - 0.6) * 0.004
        : 0.097 * Math.sin(th),
    },
    { y: 0.210, rx: 0.090, rz: 0.108, zOff: -0.016 },
    { y: 0.241, rx: 0.078, rz: 0.098, zOff: -0.018 },
    { y: 0.264, rx: 0.058, rz: 0.078, zOff: -0.016 },
    { y: 0.286, rx: 0.014, rz: 0.031, zOff: -0.016 },
  ], 42), mHairCrown, { outline: 0.0013, name: "swept_hair_cap" });

  const locks: HairLock[] = [
    { points: [[-0.042,0.217,-0.058],[-0.110,0.252,-0.097],[-0.143,0.279,-0.124]], width: 0.041, back: true },
    { points: [[-0.028,0.241,-0.042],[-0.082,0.287,-0.102],[-0.108,0.320,-0.143]], width: 0.045, back: true },
    { points: [[-0.014,0.251,-0.055],[-0.027,0.310,-0.101],[-0.060,0.340,-0.131]], width: 0.048, back: true },
    { points: [[0.034,0.244,-0.057],[0.035,0.295,-0.112],[0.063,0.331,-0.139]], width: 0.050, back: true },
    { points: [[0.047,0.212,-0.059],[0.095,0.254,-0.107],[0.134,0.277,-0.143]], width: 0.044, back: true },
    { points: [[-0.051,0.206,-0.068],[-0.096,0.150,-0.099],[-0.118,0.134,-0.124]], width: 0.038, back: true },
    { points: [[-0.038,0.176,-0.078],[-0.061,0.117,-0.107],[-0.070,0.079,-0.090]], width: 0.032, back: true },
    { points: [[0.008,0.181,-0.090],[0.019,0.126,-0.118],[0.007,0.065,-0.103]], width: 0.036, back: true },
    { points: [[0.048,0.179,-0.075],[0.073,0.129,-0.096],[0.087,0.099,-0.105]], width: 0.039, back: true },
    { points: [[0.071,0.185,-0.039],[0.105,0.166,-0.066],[0.127,0.142,-0.075]], width: 0.029, back: true },
    { points: [[-0.075,0.184,0.004],[-0.110,0.210,0.026],[-0.141,0.229,-0.002]], width: 0.035 },
    { points: [[-0.063,0.216,0.022],[-0.100,0.253,0.044],[-0.144,0.265,0.033]], width: 0.047 },
    { points: [[-0.047,0.230,0.033],[-0.076,0.281,0.067],[-0.118,0.301,0.056]], width: 0.045 },
    { points: [[-0.021,0.237,0.046],[-0.035,0.297,0.071],[-0.080,0.332,0.056]], width: 0.048 },
    { points: [[0.001,0.243,0.052],[-0.008,0.303,0.067],[-0.014,0.351,0.045]], width: 0.050 },
    { points: [[0.024,0.246,0.047],[0.033,0.309,0.074],[0.026,0.351,0.055]], width: 0.046 },
    { points: [[0.038,0.222,0.053],[0.068,0.279,0.069],[0.078,0.324,0.045]], width: 0.046 },
    { points: [[0.060,0.212,0.043],[0.096,0.256,0.072],[0.123,0.283,0.062]], width: 0.045 },
    { points: [[0.072,0.189,0.030],[0.111,0.225,0.050],[0.148,0.245,0.020]], width: 0.036 },
    { points: [[0.074,0.177,0.025],[0.101,0.191,0.044],[0.126,0.188,0.046]], width: 0.026 },
    { points: [[-0.036,0.250,0.056],[-0.064,0.253,0.097],[-0.108,0.225,0.082]], width: 0.034 },
    { points: [[0.004,0.251,0.064],[-0.008,0.252,0.107],[-0.046,0.202,0.097]], width: 0.037 },
    { points: [[0.042,0.245,0.057],[0.045,0.230,0.103],[0.011,0.171,0.110]], width: 0.033 },
    { points: [[0.061,0.231,0.054],[0.071,0.218,0.092],[0.057,0.169,0.094]], width: 0.029 },
    { points: [[-0.013,0.230,0.076],[-0.029,0.204,0.106],[-0.072,0.169,0.100]], width: 0.029 },
    { points: [[0.019,0.225,0.071],[0.025,0.208,0.104],[-0.020,0.166,0.105]], width: 0.026 },
    { points: [[-0.058,0.213,0.045],[-0.084,0.202,0.079],[-0.109,0.175,0.062]], width: 0.027 },
    { points: [[0.092,0.213,-0.035],[0.101,0.232,-0.050],[0.123,0.229,-0.074]], width: 0.027, back: true },
    { points: [[-0.074,0.211,-0.051],[-0.098,0.235,-0.064],[-0.117,0.232,-0.084]], width: 0.027, back: true },
  ];
  locks.forEach(({ points, width, back }, i) => {
    const vectors = points.map((p) => new THREE.Vector3(...p));
    const outward = new THREE.Vector3(points[0][0] * 4, 0.45, back ? -1 : 1).normalize();
    const ribbon = sculptHairRibbon(vectors, (t) => width * (0.46 + Math.sin(Math.PI * t) * 0.34)
      * Math.pow(1.004 - t, 0.68), { curveSegs: 13, thickRatio: 0.46, ridgeCrest: 0.32, refNormal: outward });
    addPart(head, ribbon, mHair, { outline: 0.00115, name: "hair_lock_" + i });
  });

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

    // Sculpted tailored shoulder yoke blending seamlessly from coat chest -> sleeve top )zero boxy step!)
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

    const hand = buildHand3D(side, mSkin, { scale: 0.96, outline: 0.0018 });
    wr.add(hand.root);
    return { sh, el, wr, hand };
  };
  const armR = makeArm(-1);
  const armL = makeArm(1);

  // Tapered straight slacks and dark low-profile uniform shoes.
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
          { y: 0.025, rx: 0.044, rz: 0.052, zOff: 0.006 },
          { y: 0.052, rx: 0.046, rz: 0.051, zOff: 0.002 },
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
    const breath = Math.sin(t * 2.4) * 0.004;
    hips.position.set(0, 0.99 + breath, 0);
    hips.rotation.set(0, 0, 0);
    spine.rotation.set(0, 0, 0);
    chest.rotation.set(0, 0, 0);
    head.rotation.set(0, Math.sin(t * 1.1) * 0.05, 0);
    armL.wr.rotation.set(0, 0, 0);
    armR.wr.rotation.set(0, 0, 0);
    legL.th.rotation.set(0, 0, 0.035);
    legR.th.rotation.set(0, 0, -0.035);
    legL.kn.rotation.set(0, 0, 0);
    legR.kn.rotation.set(0, 0, 0);

    if (pose === "domain_sign") {
      setExpr("intense", t);
      armR.sh.rotation.set(-0.70, -0.12, -0.26);
      armR.el.rotation.set(-1.30, 0.22, 0.05);
      armR.wr.rotation.set(-0.40, 0.12, 0.28);
      armR.hand.setGesture("peace");
      armR.hand.fingers[2][0].rotation.z = -0.60;
      armR.hand.fingers[2][1].rotation.x = 0.19;
      armL.sh.rotation.set(0.10, 0, 0.16);
      armL.el.rotation.set(-0.12, 0, 0);
      armL.hand.setGesture("relaxed");
    } else if (pose === "power_point") {
      setExpr(opts?.intense ? "intense" : "smirk", t);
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
    name: "Gojo Satoru",
    disposeFace: () => faceCtrl.dispose(),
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

export function buildGojoBackupRig3D() {
  const scene = new THREE.Scene();
  scene.name = "Gojo Satoru - portable rig";
  const setPose = (pose: string, seconds: number) => {
    scene.clear();
    const rig = buildGuestRig3D();
    fitGojoBlindfold(rig);
    rig.setPose(pose, seconds);
    scene.add(rig.root);
    scene.updateMatrixWorld(true);
    const skins: THREE.SkinnedMesh[] = [];
    const outlineNodes: THREE.Object3D[] = [];
    rig.root.traverse((node) => {
      if (node.name.endsWith("_ink")) {
        outlineNodes.push(node);
      } else if (node instanceof THREE.Mesh) {
        if (node instanceof THREE.SkinnedMesh) skins.push(node);
        if (node.material instanceof THREE.ShaderMaterial) {
          const channel = node.material.uniforms.uEmissiveIntensity;
          const color = node.material.uniforms.uEmissive;
          if (channel?.value === 0) {
            color?.value.setRGB(0, 0, 0);
            channel.value = 1;
          }
        }
      }
    });
    // The live renderer expands inverted hulls in its vertex shader. The portable rig
    // keeps its physical surfaces and a conventional glTF joint hierarchy.
    outlineNodes.forEach((node) => node.removeFromParent());
    const triangleProbe = new THREE.Vector3();
    for (const mesh of skins) {
      const joints = mesh.geometry.getAttribute("skinIndex");
      const weights = mesh.geometry.getAttribute("skinWeight");
      const sampleVertices = [0, Math.floor(joints.count / 2), joints.count - 1];
      const before = sampleVertices.map((i) => mesh.getVertexPosition(i, new THREE.Vector3()).applyMatrix4(mesh.matrixWorld));

      mesh.skeleton.bones.slice(1).forEach((bone, i) => mesh.skeleton.bones[i].attach(bone));
      scene.add(mesh);
      mesh.position.set(0, 0, 0);
      mesh.quaternion.identity();
      mesh.scale.setScalar(1);
      for (let vertex = 0; vertex < joints.count; vertex++) {
        for (let channel = 0; channel < 4; channel++) {
          if (weights.getComponent(vertex, channel) === 0) joints.setComponent(vertex, channel, 0);
        }
      }
      scene.updateMatrixWorld(true);
      for (const [index, vertex] of sampleVertices.entries()) {
        const after = mesh.getVertexPosition(vertex, triangleProbe).applyMatrix4(mesh.matrixWorld);
        if (after.distanceTo(before[index]) > 0.00001) {
          throw new Error("Portable skin conversion displaced a vertex in " + mesh.name);
        }
      }
    }
  };
  return { root: scene, setPose };
}

