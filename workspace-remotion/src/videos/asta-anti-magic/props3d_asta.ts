// Bespoke Multi-Part Hero Props & Constraint-Solved Grip Specs for `asta-anti-magic`
// Modeled strictly from ref_pack/approved_media/props/{demon_slayer_sword,five_leaf_clover_grimoire,prop_attachment_poses}.png
import * as THREE from "three";
import { NOINK } from "../bridge/ink";
import {
  addPart,
  deriveInkColor,
  hash01,
  loftRings,
  makeAnimeMat,
  makeCanvasTex,
  RigJoints,
} from "./rig3d_core";
import { GripContactSpec, makeGripMatrix } from "./props3d_core";

export const DEMON_SLAYER_GRIP_Y = 0.11;
export const DEMON_SLAYER_GUARD_Y = 0.22;
export const DEMON_SLAYER_TIP_Y = 1.54;
export const GRIMOIRE_GRIP_Y = 0.06;
export const GRIMOIRE_GUARD_Y = 0.14;

export type AstaGripStanceId =
  | "sword_drag"
  | "sword_block"
  | "sword_shoulder"
  | "sword_slash"
  | "grimoire_hold";

export type GripLedgerEntry = {
  id: string;
  prop: "demon_slayer_sword" | "five_leaf_grimoire";
  stance: AstaGripStanceId;
  handSide: "R" | "L";
  gripOriginLocal: [number, number, number];
  handSocketPos: [number, number, number];
  handSocketRot: [number, number, number];
  guardY?: number;
  minGuardClearance: number;
};

export const ASTA_GRIP_LEDGER: Record<AstaGripStanceId, GripLedgerEntry> = {
  sword_drag: {
    id: "asta_demon_slayer_drag",
    prop: "demon_slayer_sword",
    stance: "sword_drag",
    handSide: "R",
    gripOriginLocal: [0, DEMON_SLAYER_GRIP_Y, 0],
    handSocketPos: [0, -0.062, 0.026],
    handSocketRot: [Math.PI * 0.56, 0.08, -0.18],
    guardY: DEMON_SLAYER_GUARD_Y,
    minGuardClearance: 0.035,
  },
  sword_block: {
    id: "asta_demon_slayer_block",
    prop: "demon_slayer_sword",
    stance: "sword_block",
    handSide: "R",
    gripOriginLocal: [0, DEMON_SLAYER_GRIP_Y, 0],
    handSocketPos: [0, -0.062, 0.026],
    handSocketRot: [-Math.PI * 0.42, 0, -Math.PI * 0.5],
    guardY: DEMON_SLAYER_GUARD_Y,
    minGuardClearance: 0.035,
  },
  sword_shoulder: {
    id: "asta_demon_slayer_shoulder",
    prop: "demon_slayer_sword",
    stance: "sword_shoulder",
    handSide: "R",
    gripOriginLocal: [0, DEMON_SLAYER_GRIP_Y, 0],
    handSocketPos: [0, -0.062, 0.026],
    handSocketRot: [Math.PI * 0.52, -0.14, 0.05],
    guardY: DEMON_SLAYER_GUARD_Y,
    minGuardClearance: 0.035,
  },
  sword_slash: {
    id: "asta_demon_slayer_slash",
    prop: "demon_slayer_sword",
    stance: "sword_slash",
    handSide: "R",
    gripOriginLocal: [0, DEMON_SLAYER_GRIP_Y, 0],
    handSocketPos: [0, -0.062, 0.026],
    handSocketRot: [Math.PI * 0.62, 0.0, 0.0],
    guardY: DEMON_SLAYER_GUARD_Y,
    minGuardClearance: 0.035,
  },
  grimoire_hold: {
    id: "asta_five_leaf_grimoire_hold",
    prop: "five_leaf_grimoire",
    stance: "grimoire_hold",
    handSide: "L",
    gripOriginLocal: [0, GRIMOIRE_GRIP_Y, 0],
    handSocketPos: [0.005, -0.055, 0.058],
    handSocketRot: [Math.PI * 0.16, 0.12, -0.08],
    guardY: GRIMOIRE_GUARD_Y,
    minGuardClearance: 0.025,
  },
};

function paintWeatheredIronTex(seed = 41): THREE.CanvasTexture {
  return makeCanvasTex(512, 512, (ctx, w, h) => {
    ctx.fillStyle = "#26282e";
    ctx.fillRect(0, 0, w, h);

    // Mottled dark patina & forged-iron blotches (matching demon_slayer_sword.png)
    for (let i = 0; i < 190; i++) {
      const rx = hash01(seed, i * 3 + 1) * w;
      const ry = hash01(seed, i * 3 + 2) * h;
      const rad = 10 + hash01(seed, i * 3 + 3) * 42;
      const light = hash01(seed, i * 5 + 7) > 0.48;
      ctx.fillStyle = light ? "rgba(92, 97, 108, 0.34)" : "rgba(18, 19, 24, 0.42)";
      ctx.beginPath();
      ctx.ellipse(rx, ry, rad * 0.7, rad * 1.35, hash01(seed, i) * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }

    // Fine rust/scratches along vertical fuller and bevels
    for (let i = 0; i < 120; i++) {
      const x1 = hash01(seed + 9, i * 4 + 1) * w;
      const y1 = hash01(seed + 9, i * 4 + 2) * h;
      const ang = (hash01(seed + 9, i * 4 + 3) - 0.5) * 0.8 + Math.PI * 0.5;
      const len = 12 + hash01(seed + 9, i * 4 + 4) * 56;
      ctx.strokeStyle = i % 3 === 0 ? "rgba(148, 154, 166, 0.36)" : "rgba(74, 48, 42, 0.30)";
      ctx.lineWidth = 1.2 + hash01(seed + 9, i * 2) * 1.6;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x1 + Math.cos(ang) * len, y1 + Math.sin(ang) * len);
      ctx.stroke();
    }
  });
}

function paintGrimoireCoverTex(seed = 83): THREE.CanvasTexture {
  return makeCanvasTex(512, 512, (ctx, w, h) => {
    ctx.fillStyle = "#2b191d";
    ctx.fillRect(0, 0, w, h);

    // Soot-black and oxblood leather distressing
    for (let i = 0; i < 160; i++) {
      const x = hash01(seed, i * 4 + 1) * w;
      const y = hash01(seed, i * 4 + 2) * h;
      const r = 12 + hash01(seed, i * 4 + 3) * 48;
      ctx.fillStyle = i % 2 === 0 ? "rgba(18, 14, 18, 0.42)" : "rgba(92, 34, 40, 0.30)";
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Frayed tan parchment edge wear
    ctx.strokeStyle = "#9b7e5c";
    ctx.lineWidth = 14;
    ctx.strokeRect(7, 7, w - 14, h - 14);

    // Recessed dark leather border line
    ctx.strokeStyle = "#160d10";
    ctx.lineWidth = 5;
    ctx.strokeRect(30, 30, w - 60, h - 60);

    // Embossed Five-Leaf Clover centered on front cover
    const cx = w * 0.5;
    const cy = h * 0.49;
    const leafAngles = [-Math.PI * 0.5, -Math.PI * 0.14, Math.PI * 0.22, Math.PI * 0.78, -Math.PI * 0.86];
    ctx.save();
    ctx.fillStyle = "#141015";
    ctx.strokeStyle = "#4d232a";
    ctx.lineWidth = 4;
    for (const a of leafAngles) {
      ctx.save();
      ctx.translate(cx + Math.cos(a) * 62, cy + Math.sin(a) * 62);
      ctx.rotate(a + Math.PI * 0.5);
      ctx.beginPath();
      ctx.moveTo(0, 34);
      ctx.bezierCurveTo(-48, 8, -44, -44, -6, -34);
      ctx.bezierCurveTo(0, -18, 0, -18, 6, -34);
      ctx.bezierCurveTo(44, -44, 48, 8, 0, 34);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
    // Clover stem
    ctx.beginPath();
    ctx.moveTo(cx - 5, cy + 14);
    ctx.quadraticCurveTo(cx - 10, cy + 78, cx - 28, cy + 124);
    ctx.lineTo(cx - 12, cy + 128);
    ctx.quadraticCurveTo(cx + 4, cy + 82, cx + 6, cy + 14);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  });
}

/**
 * Multi-part sculpted Demon-Slayer Sword (`Danma no Tsurugi`) aligned strictly along `+Y`:
 *   y = -0.05..0.00 : rounded heavy iron pommel
 *   y =  0.00..0.22 : cloth-wrapped grip (`DEMON_SLAYER_GRIP_Y = 0.11`)
 *   y =  0.22..0.265: notched gunmetal crossguard (`DEMON_SLAYER_GUARD_Y = 0.22`)
 *   y =  0.265..1.54: wide weathered broadsword blade with central fuller & swept tip
 */
export function buildDemonSlayerSword3D(opts: { antiMagicGlow?: boolean } = {}): THREE.Group {
  const sword = new THREE.Group();
  sword.name = "DemonSlayerSword3D";

  const ironTex = paintWeatheredIronTex(41);
  const mBladeDark = makeAnimeMat({
    color: "#ffffff",
    map: ironTex,
    shadowColor: "#14151a",
    rimColor: opts.antiMagicGlow ? "#ff2344" : "#8c96ab",
    rimPower: 2.6,
    rimStrength: opts.antiMagicGlow ? 0.72 : 0.36,
    specColor: "#d8dee9",
    specStrength: 0.35,
    specSize: 0.86,
    metalness: 0.68,
    outlineColor: "#0c0a10",
  });
  const mBevelEdge = makeAnimeMat({
    color: "#777c88",
    shadowColor: "#2d3039",
    rimColor: opts.antiMagicGlow ? "#ff3b58" : "#c8d0df",
    rimPower: 2.4,
    rimStrength: opts.antiMagicGlow ? 0.80 : 0.45,
    specColor: "#ffffff",
    specStrength: 0.45,
    specSize: 0.88,
    metalness: 0.75,
    outlineColor: "#111018",
  });
  const mGuard = makeAnimeMat({
    color: "#43464f",
    shadowColor: "#1a1c22",
    rimColor: "#a2aab8",
    rimPower: 2.8,
    rimStrength: 0.38,
    specStrength: 0.40,
    metalness: 0.72,
    outlineColor: "#0c0a10",
  });
  const mGripWrap = makeAnimeMat({
    color: "#221e21",
    shadowColor: "#0e0c0f",
    rimColor: "#6e6570",
    rimPower: 3.2,
    rimStrength: 0.24,
    specStrength: 0.04,
    outlineColor: "#09080c",
  });
  const mFuller = makeAnimeMat({
    color: "#121318",
    shadowColor: "#09090d",
    rimColor: opts.antiMagicGlow ? "#ff2344" : "#3b404d",
    rimPower: 3.0,
    rimStrength: opts.antiMagicGlow ? 0.65 : 0.18,
    specStrength: 0.15,
    outlineColor: "#08070b",
  });

  // 1. Pommel cap & bulbous counterweight
  addPart(
    sword,
    loftRings(
      [
        { y: -0.056, rx: 0.010, rz: 0.010 },
        { y: -0.044, rx: 0.028, rz: 0.028 },
        { y: -0.020, rx: 0.032, rz: 0.032 },
        { y: 0.002, rx: 0.021, rz: 0.021 },
      ],
      16
    ),
    mGuard,
    { outline: 0.0030, name: "pommel" }
  );

  // 2. Sculpted cloth-wrapped grip shaft (`y = 0.00..0.22`)
  addPart(
    sword,
    loftRings(
      [
        { y: 0.000, rx: 0.019, rz: 0.016 },
        { y: 0.060, rx: 0.020, rz: 0.017 },
        { y: 0.130, rx: 0.020, rz: 0.017 },
        { y: 0.215, rx: 0.021, rz: 0.018 },
      ],
      16
    ),
    mGripWrap,
    { outline: 0.0026, name: "hilt_grip" }
  );

  // Diagonal raised leather wrap bands around grip
  for (let i = 0; i < 8; i++) {
    const wy = 0.020 + i * 0.0235;
    addPart(sword, new THREE.TorusGeometry(0.0195, 0.0036, 8, 16), mGuard, {
      pos: [0, wy, 0],
      rot: [Math.PI * 0.5 + 0.26, 0, i * 0.35],
      outline: 0.0012,
      name: `hilt_wrap_${i}`,
    });
  }

  // 3. Crossguard (`guardY = 0.22`): flared bar + collar block + notched side tips
  addPart(
    sword,
    loftRings(
      [
        { y: 0.210, rx: 0.034, rz: 0.025 },
        { y: 0.238, rx: 0.165, rz: 0.026 },
        { y: 0.262, rx: 0.158, rz: 0.023 },
        { y: 0.276, rx: 0.095, rz: 0.020 },
      ],
      14
    ),
    mGuard,
    { outline: 0.0034, name: "crossguard" }
  );
  // Twin crossguard end-cap lugs matching notched ends in reference
  for (const sgn of [-1, 1] as const) {
    addPart(sword, new THREE.CylinderGeometry(0.019, 0.022, 0.044, 10), mGuard, {
      pos: [sgn * 0.156, 0.246, 0],
      rot: [0, 0, sgn * 0.18],
      scale: [0.85, 1.0, 0.72],
      outline: 0.0024,
      name: sgn < 0 ? "guard_lug_R" : "guard_lug_L",
    });
  }

  // 4. Massive Tapered Broadsword Blade Body (`y = 0.27..1.54`)
  // Built via diamond-bevel cross-sections using custom BufferGeometry for crisp cel blade planes & swept asymmetric tip!
  const bladeSegs: Array<{ y: number; halfW: number; thick: number; xOff: number }> = [
    { y: 0.268, halfW: 0.088, thick: 0.019, xOff: 0.0 },
    { y: 0.330, halfW: 0.112, thick: 0.020, xOff: 0.0 },
    { y: 0.620, halfW: 0.106, thick: 0.019, xOff: 0.0 },
    { y: 0.940, halfW: 0.099, thick: 0.018, xOff: 0.002 },
    { y: 1.240, halfW: 0.092, thick: 0.016, xOff: 0.006 },
    { y: 1.380, halfW: 0.064, thick: 0.012, xOff: 0.024 },
    { y: 1.485, halfW: 0.028, thick: 0.007, xOff: 0.048 },
    { y: 1.540, halfW: 0.002, thick: 0.002, xOff: 0.068 },
  ];

  // Build watertight beveled 6-vertex cross-section blade loft
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const ringVerts = 6;
  for (let r = 0; r < bladeSegs.length; r++) {
    const s = bladeSegs[r];
    const flatW = s.halfW * 0.66;
    const vCoord = (s.y - 0.268) / (1.54 - 0.268);
    // 6-point hexagonal blade section (sharp edges at +/-halfW, bevel flats at +/-flatW)
    const pts: [number, number, number][] = [
      [s.xOff - s.halfW, s.y, 0],
      [s.xOff - flatW, s.y, s.thick],
      [s.xOff + flatW, s.y, s.thick],
      [s.xOff + s.halfW, s.y, 0],
      [s.xOff + flatW, s.y, -s.thick],
      [s.xOff - flatW, s.y, -s.thick],
    ];
    for (let k = 0; k < ringVerts; k++) {
      positions.push(...pts[k]);
      uvs.push(k / ringVerts, vCoord);
    }
  }
  for (let r = 0; r < bladeSegs.length - 1; r++) {
    const a0 = r * ringVerts;
    const b0 = (r + 1) * ringVerts;
    for (let k = 0; k < ringVerts; k++) {
      const kn = (k + 1) % ringVerts;
      indices.push(a0 + k, b0 + k, b0 + kn);
      indices.push(a0 + k, b0 + kn, a0 + kn);
    }
  }
  const bladeGeo = new THREE.BufferGeometry();
  bladeGeo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  bladeGeo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  bladeGeo.setIndex(indices);
  bladeGeo.computeVertexNormals();
  addPart(sword, bladeGeo, mBladeDark, { outline: 0.0040, name: "blade_core" });

  // Brighter steel beveled cutting-edge strips along both blade sides
  for (const side of [-1, 1] as const) {
    const edgeGeo = new THREE.BoxGeometry(0.015, 0.96, 0.008);
    addPart(sword, edgeGeo, mBevelEdge, {
      pos: [side * 0.094, 0.78, 0],
      rot: [0, 0, -side * 0.022],
      outline: 0.0018,
      name: side < 0 ? "blade_edge_R" : "blade_edge_L",
    });
  }

  // Deep recessed central fuller channel on both faces
  addPart(sword, new THREE.BoxGeometry(0.026, 0.92, 0.041), mFuller, {
    pos: [0, 0.77, 0],
    outline: 0.0014,
    name: "blade_fuller",
  });

  // Optional Anti-Magic Crimson Edge Rim Glow (pure cel ribbons on NOINK)
  if (opts.antiMagicGlow) {
    const mGlow = new THREE.MeshBasicMaterial({
      color: new THREE.Color("#ff2344").multiplyScalar(2.4),
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide,
    });
    for (const side of [-1, 1] as const) {
      const arc = new THREE.Mesh(new THREE.BoxGeometry(0.006, 1.08, 0.004), mGlow);
      arc.position.set(side * 0.104, 0.82, 0);
      arc.rotation.z = -side * 0.022;
      arc.layers.set(NOINK);
      sword.add(arc);
    }
  }

  return sword;
}

/**
 * Multi-part Five-Leaf Clover Grimoire:
 * Hinged front/back charcoal-oxblood leather covers with embossed five-leaf clover crest + fanned parchment pages.
 */
export function buildFiveLeafGrimoire3D(
  opts: { openAmount?: number; auraGlow?: boolean } = {}
): THREE.Group {
  const book = new THREE.Group();
  book.name = "FiveLeafGrimoire3D";

  const openT = THREE.MathUtils.clamp(opts.openAmount ?? 0.65, 0, 1);
  const coverTex = paintGrimoireCoverTex(83);

  const mCover = makeAnimeMat({
    color: "#ffffff",
    map: coverTex,
    shadowColor: "#140b0e",
    rimColor: opts.auraGlow ? "#ff2344" : "#804d56",
    rimPower: 2.8,
    rimStrength: opts.auraGlow ? 0.65 : 0.30,
    specStrength: 0.08,
    outlineColor: "#0c070a",
  });
  const mPages = makeAnimeMat({
    color: "#dcd2bc",
    shadowColor: "#9c8f78",
    rimColor: "#fff8eb",
    rimPower: 3.4,
    rimStrength: 0.25,
    specStrength: 0.0,
    outlineColor: deriveInkColor("#dcd2bc", "#261b12", 0.45),
  });
  const mSpine = makeAnimeMat({
    color: "#291519",
    shadowColor: "#12090b",
    rimColor: "#6d3b43",
    rimPower: 3.0,
    rimStrength: 0.26,
    outlineColor: "#0c070a",
  });

  const w = 0.17;
  const h = 0.23;
  const coverThick = 0.009;
  const halfAngle = openT * 0.92;

  // Center spine (`y = 0..h`, centered vertically around gripY = 0.06..0.14)
  const pivot = new THREE.Group();
  pivot.position.set(0, 0.11, 0);
  book.add(pivot);

  addPart(pivot, new THREE.CylinderGeometry(0.018, 0.018, h, 12), mSpine, {
    outline: 0.0028,
    name: "grimoire_spine",
  });
  for (const ry of [-0.075, 0, 0.075]) {
    addPart(pivot, new THREE.CylinderGeometry(0.021, 0.021, 0.012, 12), mSpine, {
      pos: [0, ry, 0],
      outline: 0.0014,
    });
  }

  // Left & Right hinged covers + page blocks
  for (const sgn of [-1, 1] as const) {
    const wing = new THREE.Group();
    wing.rotation.y = sgn * halfAngle;
    pivot.add(wing);

    addPart(wing, new THREE.BoxGeometry(w, h, coverThick), mCover, {
      pos: [sgn * (w * 0.5 + 0.006), 0, -0.014],
      outline: 0.0028,
      name: sgn < 0 ? "cover_R" : "cover_L",
    });
    addPart(wing, new THREE.BoxGeometry(w * 0.92, h * 0.92, 0.018), mPages, {
      pos: [sgn * (w * 0.48 + 0.005), 0, -0.002],
      outline: 0.0020,
      name: sgn < 0 ? "pages_R" : "pages_L",
    });
  }

  // Fanned fluttering center pages when open
  if (openT > 0.15) {
    for (let p = -1; p <= 1; p++) {
      addPart(pivot, new THREE.BoxGeometry(w * 0.88, h * 0.88, 0.003), mPages, {
        pos: [p * 0.028, 0.004, 0.018 + (1 - Math.abs(p)) * 0.012],
        rot: [0, p * 0.34, 0],
        outline: 0.0012,
        name: `fanned_page_${p + 1}`,
      });
    }
  }

  return book;
}

/** Build a constraint-solved GripContactSpec for `check-grips` and runtime `solveGripTransform`. */
export function createAstaGripContactSpec(
  stance: AstaGripStanceId,
  joints: Pick<RigJoints, "spine" | "thighR" | "thighL" | "head">,
  hand: THREE.Object3D,
  prop: THREE.Object3D,
  owner: "hand" | "world" | "released" = "hand"
): GripContactSpec {
  const entry = ASTA_GRIP_LEDGER[stance];
  const coreBodyMeshes: THREE.Object3D[] = [];
  if (entry.prop === "demon_slayer_sword") {
    for (const rootObj of [joints.spine, joints.head, joints.thighR, joints.thighL]) {
      rootObj.traverse((obj) => {
        if (
          (obj as THREE.Mesh).isMesh &&
          !obj.userData?.isOutline &&
          (obj.name === "tunic_torso" || obj.name === "anime_head_mesh" || obj.name === "pelvis")
        ) {
          coreBodyMeshes.push(obj);
        }
      });
    }
  }
  const forbiddenBoxes = coreBodyMeshes.length ? coreBodyMeshes : undefined;

  return {
    id: entry.id,
    hand,
    prop,
    owner,
    handFromGrip: makeGripMatrix(entry.handSocketPos, entry.handSocketRot),
    propFromGrip: makeGripMatrix(entry.gripOriginLocal, [0, 0, 0]),
    guardY: entry.guardY,
    minGuardClearance: entry.minGuardClearance,
    posToleranceM: 0.01,
    angleToleranceDeg: 15.0,
    maxTransferJumpM: 0.02,
    samplePointsLocal:
      entry.prop === "demon_slayer_sword"
        ? [
            [0, DEMON_SLAYER_GRIP_Y, 0],
            [0, DEMON_SLAYER_GUARD_Y, 0],
            [0, 0.48, 0],
            [0, 0.96, 0],
          ]
        : [[0, GRIMOIRE_GRIP_Y, 0]],
    forbiddenBoxes,
  };
}

/** Build a constraint-solved GripContactSpec when Channel MC grips the Demon-Slayer Sword. */
export function createMcGripContactSpec(
  stance: Exclude<AstaGripStanceId, "grimoire_hold">,
  joints: Pick<RigJoints, "hips" | "spine" | "chest" | "head">,
  hand: THREE.Object3D,
  prop: THREE.Object3D,
  owner: "hand" | "world" | "released" = "hand"
): GripContactSpec {
  const entry = ASTA_GRIP_LEDGER[stance];
  const coreBodyMeshes: THREE.Object3D[] = [];
  for (const joint of [joints.hips, joints.spine, joints.chest, joints.head]) {
    for (const child of joint.children) {
      if ((child as THREE.Mesh).isMesh && !child.userData?.isOutline) {
        coreBodyMeshes.push(child);
      }
    }
  }
  return {
    id: `mc_demon_slayer_${stance.replace("sword_", "")}`,
    hand,
    prop,
    owner,
    handFromGrip: makeGripMatrix(entry.handSocketPos, entry.handSocketRot),
    propFromGrip: makeGripMatrix(entry.gripOriginLocal, [0, 0, 0]),
    guardY: entry.guardY,
    minGuardClearance: entry.minGuardClearance,
    posToleranceM: 0.01,
    angleToleranceDeg: 15.0,
    maxTransferJumpM: 0.02,
    samplePointsLocal: [
      [0, DEMON_SLAYER_GRIP_Y, 0],
      [0, DEMON_SLAYER_GUARD_Y, 0],
      [0, 0.48, 0],
      [0, 0.96, 0],
    ],
    forbiddenBoxes: coreBodyMeshes.length ? coreBodyMeshes : undefined,
  };
}
