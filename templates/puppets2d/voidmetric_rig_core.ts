// Voidmetric v8.1 — Pure Code-Drawn Original Channel Artstyle Multi-Angle Rig Engine (ZERO Image Generators!)
// Locked to the channel's official master reference (`references/artstyle_reference_master.jpg` — Mahoraga / Johnny Joestar flat-cel style):
//   - Bold uniform `#0d0c12` black ink outlines + razor-clean flat cel fills (zero muddy radial gradients!)
//   - Versatile anime heads (`angular_mahoraga` V-chin default, `oval` for Saitama, `sharp_shonen`, `square_jaw`, `round_cute`, `monster_horned`, `curse_skull`)
//   - Layered front + back hair locks peeking cleanly behind jaw/ears, detailed headgear (star beanie + silver horseshoe, headband, horns, halo wheel, blindfold)
//   - Boxy rounded-rect anime torso with crisp wardrobe patterns (`drawStar5`, straps, hoodies, zippers, armor plates, kimono wraps)
//   - Smooth filled color-blocked tube sleeves + iconic round cartoon ball-ring hands (`ball` default + `fist`, `point`, `open`, `grip`, `claw`)
//   - Clean vertical filled trousers + detailed scalloped-top anime boots with ankle strap & heel notch
//   - BOTH Front/3-4 AND true Side-Profile views with planted 2-bone IK stride (zero foot-sliding!)
//   - 14 expressions + 4-frame shaped blinks (`lidAt`), 1-frame snap strikes (`strikeK`), 0-3f anticipation (`reactAt`), unlimited crowd pooling (`VoidmetricStage`)!
// Design space: 640 x 1040 units (soles planted at y = 1005).
import * as THREE from "three";
import { NOINK } from "../bridge/ink";
import { cardShade, blobMaterial, CARD_K } from "../bridge/cardshade";

export const VM_INK = "#0d0c12";
export const VM_SKIN = "#f9d6b3";
const WHITE = "#ffffff";
const MOUTH_DARK = "#5e1c28";
const TONGUE = "#eb6e7c";
type P2 = [number, number];
type C3 = [number, number, number];

const SH_SKIN: C3 = [0.94, 0.85, 0.82];

const rad = (d: number) => (d * Math.PI) / 180;
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
const clamp01 = (x: number) => clamp(x, 0, 1);
const smooth = (x: number) => { const u = clamp01(x); return u * u * (3 - 2 * u); };
const lerp2 = (a: P2, b: P2, t: number): P2 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
const rotPts = (pts: P2[], a: number, cx: number, cy: number): P2[] =>
  pts.map(([x, y]) => [
    cx + (x - cx) * Math.cos(a) - (y - cy) * Math.sin(a),
    cy + (x - cx) * Math.sin(a) + (y - cy) * Math.cos(a),
  ]);
const rotAbout = (q: P2, a: number, c: P2): P2 => rotPts([q], a, c[0], c[1])[0];

export const mulHex = (c: string, m: C3) => {
  const n = parseInt(c.slice(1), 16);
  const ch = (v: number, k: number) => Math.min(255, Math.round(v * k)).toString(16).padStart(2, "0");
  return `#${ch((n >> 16) & 255, m[0])}${ch((n >> 8) & 255, m[1])}${ch(n & 255, m[2])}`;
};
export const shadeHex = (c: string, k: number) => mulHex(c, [k, k, k]);
export const mixHex = (a: string, b: string, t: number) => {
  const A = parseInt(a.slice(1), 16), B = parseInt(b.slice(1), 16);
  const ch = (s: number) => Math.round(((A >> s) & 255) * (1 - t) + ((B >> s) & 255) * t).toString(16).padStart(2, "0");
  return `#${ch(16)}${ch(8)}${ch(0)}`;
};
const hh = (i: number, s = 0) => { const v = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return v - Math.floor(v); };
const qVal = (v: number, n = 60) => Math.round(v * n) / n;

// ---------------- micro-acting timing helpers (mromidev motion.md) ----------------
const LID_CURVE = [0.5, 1, 1, 0.5];

/** 4-frame shaped blink (half / shut / shut / half every 0.6-2.2 s + automatic blink across expression swaps). */
export function lidAt(f: number, seed = 1, swaps: number[] = [], disable = false): number {
  if (disable) return 0;
  for (const sf of swaps) {
    const k = f - (sf - 1);
    if (k >= 0 && k < 4) return LID_CURVE[k];
  }
  let s = Math.round(-40 * hh(seed, 9));
  for (let n = 0; s <= f && n < 500; n++) {
    const k = f - s;
    if (k >= 0 && k < 4) return LID_CURVE[k];
    s += Math.round(18 + 50 * hh(seed * 31 + n, 13));
  }
  return 0;
}

/** Crisp 4f wind-up -> 6f held coil -> 1-frame snap strike (0 = coiled back, 1 = snapped impact!). */
export function strikeK(f: number, hitF: number, windup = 4, hold = 6): number {
  const n = f - hitF;
  if (n < -(windup + hold)) return 0.14;
  if (n < -hold) return 0.14 * (1 - smooth((n + windup + hold) / Math.max(1, windup)));
  if (n < 0) return 0;
  return 1;
}

/** Reaction timing helper: lands visual swaps `lead` frames (default 2f) BEFORE the aligned word frame! */
export const reactAt = (wordF: number, lead = 2) => Math.max(0, Math.round(wordF) - lead);

// ---------------- versatile character & monster spec ----------------
export type HeadShape = "angular_mahoraga" | "oval" | "sharp_shonen" | "square_jaw" | "round_cute" | "tall_stoic" | "monster_horned" | "curse_skull";
export type BuildKind = "heroic" | "lean" | "stout" | "kid" | "bulky_monster" | "lanky_curse";
export type HairStyle = "bald" | "spiky_shonen" | "swept_gojo" | "bob_psychic" | "curtain_bangs" | "long_flowing" | "messy_tuft" | "johnny_tufts" | "none";
export type HeadgearKind = "none" | "headband" | "beanie_stars" | "beanie_horseshoe" | "visor" | "blindfold" | "sunglasses" | "glasses" | "horns_demon" | "horns_oni" | "halo_wheel" | "crown";
export type FaceMarkKind = "none" | "scar_eye" | "curse_tattoos" | "forehead_crack" | "whiskers";
export type TorsoStyle = "jumpsuit" | "jacket_open" | "hoodie" | "johnny_stars" | "kimono_robe" | "armor_plate" | "suit_tie" | "monster_body";
export type PowerEyeEffect = "none" | "glow" | "serious_shadow" | "dark_determination" | "six_eyes" | "sharingan_ring";
export type HandPose = "ball" | "open" | "fist" | "point" | "grip" | "claw";

export type RigExpr =
  | "neutral"
  | "deadpan"
  | "sideeye"
  | "smirk"
  | "grin"
  | "serious"
  | "intense"
  | "shout"
  | "shock"
  | "nervous"
  | "wince"
  | "dazed"
  | "sad"
  | "smug_closed";

export type CharacterSpec = {
  id: string;
  build?: BuildKind;
  headShape?: HeadShape;
  ears?: "human" | "pointed" | "none";
  skin: string;
  ink?: string;
  eyeColor?: string;
  powerEyeColor?: string;
  powerEffect?: PowerEyeEffect;
  eyeStyle?: "mahoraga_anime" | "saitama_deadpan" | "monster_glow";
  hair?: string | null;
  hairStyle?: HairStyle;
  /** Optional layered back hair tufts peeking cleanly behind neck & jawline (signature Mahoraga/Johnny look!). */
  backHair?: boolean;
  headgear?: HeadgearKind;
  headgearColor?: string;
  headgearAccent?: string;
  marks?: FaceMarkKind;
  markColor?: string;
  torsoStyle?: TorsoStyle;
  torsoColor: string;
  innerShirtColor?: string;
  sleeveColor?: string;
  /** Optional 3-band color-blocked sleeve styling (e.g. Johnny Joestar's white-stars / blue / white-cuff sleeves!). */
  sleeveBandColor?: string;
  sleeveStarColor?: string;
  pantsColor: string;
  beltColor?: string | null;
  buckleColor?: string;
  collarColor?: string;
  accentColor?: string;
  gloveColor?: string;
  /** Default hand silhouette (`"ball"` matches artstyle_reference_master.jpg!). */
  defaultHand?: HandPose;
  bootColor: string;
  bootCuffColor?: string;
  bootStyle?: "scalloped_spur" | "cuffed" | "sneaker" | "claw";
  capeColor?: string | null;
  scarfColor?: string | null;
  tailColor?: string | null;
  fangs?: boolean;
  drawExtraHead?: (p: RigPen, cx: number, cy: number, rx: number, ry: number, side: boolean) => void;
  drawExtraTorso?: (p: RigPen, cx: number, topY: number, botY: number, tw: number, side: boolean) => void;
};

// ---------------- built-in example specs (exact artstyle_reference_master.jpg house style!) ----------------
export const SPEC_JOHNNY: CharacterSpec = {
  id: "johnny",
  build: "lean",
  headShape: "angular_mahoraga",
  ears: "human",
  skin: "#f9d6b3",
  eyeColor: "#338bd8",
  powerEyeColor: "#38f2ff",
  powerEffect: "dark_determination",
  eyeStyle: "mahoraga_anime",
  hair: "#efc45a",
  hairStyle: "johnny_tufts",
  backHair: true,
  headgear: "beanie_horseshoe",
  headgearColor: "#7abce3",
  headgearAccent: "#edf4fa",
  torsoStyle: "johnny_stars",
  torsoColor: "#eff5fa",
  collarColor: "#7abce3",
  accentColor: "#7abce3",
  sleeveColor: "#eff5fa",
  sleeveBandColor: "#7abce3",
  sleeveStarColor: "#3d70a6",
  pantsColor: "#1f293d",
  beltColor: null,
  gloveColor: "#f9d6b3",
  defaultHand: "ball",
  bootColor: "#7abce3",
  bootCuffColor: "#4f7fa8",
  bootStyle: "scalloped_spur",
};

export const SPEC_SAITAMA: CharacterSpec = {
  id: "saitama",
  build: "heroic",
  headShape: "oval",
  ears: "human",
  skin: "#f9d6b3",
  eyeColor: "#5c4a3a",
  powerEyeColor: "#e67e22",
  powerEffect: "serious_shadow",
  eyeStyle: "saitama_deadpan",
  hair: null,
  hairStyle: "bald",
  torsoStyle: "jumpsuit",
  torsoColor: "#f7d426",
  sleeveColor: "#f7d426",
  pantsColor: "#f7d426",
  beltColor: "#1a1820",
  buckleColor: "#f2c94c",
  collarColor: "#f5f4ee",
  gloveColor: "#e02c26",
  defaultHand: "ball",
  bootColor: "#e02c26",
  bootCuffColor: "#c8221e",
  bootStyle: "cuffed",
  capeColor: "#f5f4ee",
};

export const SPEC_GOJO: CharacterSpec = {
  id: "gojo",
  build: "lean",
  headShape: "angular_mahoraga",
  ears: "human",
  skin: "#fde5ce",
  eyeColor: "#3cd2ff",
  powerEyeColor: "#7cf4ff",
  powerEffect: "six_eyes",
  eyeStyle: "mahoraga_anime",
  hair: "#eef3fc",
  hairStyle: "swept_gojo",
  backHair: true,
  headgear: "blindfold",
  headgearColor: "#1b1c26",
  torsoStyle: "jacket_open",
  torsoColor: "#202434",
  innerShirtColor: "#171a26",
  sleeveColor: "#202434",
  pantsColor: "#1c202e",
  beltColor: null,
  collarColor: "#282d42",
  accentColor: "#e4c258",
  gloveColor: "#fde5ce",
  defaultHand: "ball",
  bootColor: "#1a1c26",
  bootStyle: "cuffed",
  capeColor: null,
};

export const SPEC_CRIMSON_TITAN: CharacterSpec = {
  id: "titan",
  build: "bulky_monster",
  headShape: "monster_horned",
  ears: "pointed",
  skin: "#be3446",
  eyeColor: "#ffe44d",
  powerEyeColor: "#ffae24",
  powerEffect: "glow",
  eyeStyle: "monster_glow",
  hair: null,
  hairStyle: "none",
  headgear: "horns_oni",
  headgearColor: "#f2dc9c",
  marks: "forehead_crack",
  markColor: "#3a1222",
  torsoStyle: "monster_body",
  torsoColor: "#be3446",
  sleeveColor: "#a2283a",
  pantsColor: "#3e1d2e",
  beltColor: "#281422",
  buckleColor: "#e8c252",
  accentColor: "#481f34",
  gloveColor: "#8e2234",
  defaultHand: "claw",
  bootColor: "#341828",
  bootStyle: "cuffed",
  fangs: true,
};

// ---------------- Canvas2D Pen (clean flat cel + uniform bold black ink!) ----------------
export class RigPen {
  g: CanvasRenderingContext2D;
  ink: string;
  rot: number[] | null = null;
  constructor(g: CanvasRenderingContext2D, ink = VM_INK) {
    this.g = g;
    this.ink = ink;
  }
  P(x: number, y: number): P2 {
    if (!this.rot) return [x, y];
    const [a, cx, cy, dx = 0, dy = 0] = this.rot;
    const c = Math.cos(a), s = Math.sin(a);
    return [cx + (x - cx) * c - (y - cy) * s + dx, cy + (x - cx) * s + (y - cy) * c + dy];
  }
  path(pts: P2[], close: boolean) {
    const g = this.g;
    g.beginPath();
    pts.forEach((p, i) => { const [x, y] = this.P(p[0], p[1]); if (i) g.lineTo(x, y); else g.moveTo(x, y); });
    if (close) g.closePath();
  }
  poly(pts: P2[], fill: string | null, ol = 10, col = this.ink) {
    const g = this.g;
    this.path(pts, true);
    if (fill) { g.fillStyle = fill; g.fill(); }
    if (ol > 0) { g.lineWidth = ol; g.strokeStyle = col; g.lineJoin = "round"; g.lineCap = "round"; g.stroke(); }
  }
  ell(cx: number, cy: number, rx: number, ry: number, fill: string | null, ol = 10, a0 = 0, a1 = 360, rotDeg = 0) {
    this.poly(ellPts(cx, cy, rx, ry, a0, a1, rotDeg), fill, ol);
  }
  stroke(pts: P2[], w: number, col = this.ink) {
    const g = this.g;
    g.lineCap = "round"; g.lineJoin = "round";
    this.path(pts, false); g.strokeStyle = col; g.lineWidth = w; g.stroke();
  }
  /** Clean flat-cel filled limb tube with uniform bold black outline + optional 3-segment color-blocking & stars! */
  tube(pts: P2[], w: number, fill: string, ol = 10, bandCol?: string, starCol?: string) {
    const g = this.g;
    g.lineCap = "round"; g.lineJoin = "round";
    this.path(pts, false); g.strokeStyle = this.ink; g.lineWidth = w + ol * 1.9; g.stroke();
    this.path(pts, false); g.strokeStyle = fill; g.lineWidth = w; g.stroke();
    if (bandCol && pts.length >= 5) {
      // Mid-sleeve solid color block (matches Johnny Joestar's light-blue forearm band!)
      const mid = pts.slice(Math.floor(pts.length * 0.28), Math.ceil(pts.length * 0.72));
      g.lineCap = "butt";
      this.path(mid, false); g.strokeStyle = this.ink; g.lineWidth = w + ol * 0.6; g.stroke();
      this.path(mid, false); g.strokeStyle = bandCol; g.lineWidth = w; g.stroke();
      // Crisp double cuff lines near wrist
      const wristA = pts[Math.max(0, pts.length - 3)], wristB = pts[pts.length - 1];
      const dx = wristB[0] - wristA[0], dy = wristB[1] - wristA[1], l = Math.hypot(dx, dy) || 1;
      const nx = (-dy / l) * (w * 0.5), ny = (dx / l) * (w * 0.5);
      const c1 = lerp2(wristA, wristB, 0.05), c2 = lerp2(wristA, wristB, 0.35);
      this.stroke([[c1[0] - nx, c1[1] - ny], [c1[0] + nx, c1[1] + ny]], ol * 0.55);
      this.stroke([[c2[0] - nx, c2[1] - ny], [c2[0] + nx, c2[1] + ny]], ol * 0.55);
      g.lineCap = "round";
    }
    if (starCol && pts.length >= 5) {
      const pTop = pts[Math.floor(pts.length * 0.14)];
      const pBot = pts[Math.floor(pts.length * 0.86)];
      drawStar5(this, pTop[0], pTop[1], w * 0.32, starCol);
      drawStar5(this, pBot[0], pBot[1], w * 0.30, starCol);
    }
  }
  arc(cx: number, cy: number, rx: number, ry: number, a0: number, a1: number, w: number, col = this.ink) {
    const pts: P2[] = [];
    for (let i = 0; i <= 20; i++) pts.push([cx + rx * Math.cos(rad(a0 + ((a1 - a0) * i) / 20)), cy + ry * Math.sin(rad(a0 + ((a1 - a0) * i) / 20))]);
    this.stroke(pts, w, col);
  }
  dot(cx: number, cy: number, r: number, fill = this.ink) {
    const [x, y] = this.P(cx, cy);
    this.g.beginPath(); this.g.arc(x, y, r, 0, Math.PI * 2); this.g.fillStyle = fill; this.g.fill();
  }
  clip(pts: P2[], fn: () => void) { const g = this.g; g.save(); this.path(pts, true); g.clip(); fn(); g.restore(); }
}

/** Crisp 5-point vector star helper (Johnny Joestar beanie/torso/sleeves, anime emblems, accents!). */
export function drawStar5(p: RigPen, cx: number, cy: number, R: number, fill: string, ol = 0, rotDeg = -90) {
  const pts: P2[] = [];
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? R : R * 0.42;
    const a = rad(rotDeg + i * 36);
    pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
  }
  p.poly(pts, fill, ol);
}

const ellPts = (cx: number, cy: number, rx: number, ry: number, a0 = 0, a1 = 360, rotDeg = 0, n = 40): P2[] => {
  const r = rad(rotDeg), pts: P2[] = [];
  for (let i = 0; i <= n; i++) {
    const a = rad(a0 + ((a1 - a0) * i) / n), x = rx * Math.cos(a), y = ry * Math.sin(a);
    pts.push([cx + x * Math.cos(r) - y * Math.sin(r), cy + x * Math.sin(r) + y * Math.cos(r)]);
  }
  return pts;
};
const rrect = (x0: number, y0: number, x1: number, y1: number, r: number, n = 6): P2[] => {
  const pts: P2[] = [];
  for (const [cx, cy, a] of [[x1 - r, y0 + r, -90], [x1 - r, y1 - r, 0], [x0 + r, y1 - r, 90], [x0 + r, y0 + r, 180]])
    for (let i = 0; i <= n; i++) pts.push([cx + r * Math.cos(rad(a + (90 * i) / n)), cy + r * Math.sin(rad(a + (90 * i) / n))]);
  return pts;
};
const curve = (a: P2, k: P2, b: P2, n = 12): P2[] => {
  const c: P2 = [2 * k[0] - (a[0] + b[0]) / 2, 2 * k[1] - (a[1] + b[1]) / 2], out: P2[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, s = 1 - t;
    out.push([s * s * a[0] + 2 * s * t * c[0] + t * t * b[0], s * s * a[1] + 2 * s * t * c[1] + t * t * b[1]]);
  }
  return out;
};
const ik2 = (hip: P2, ank: P2, l1: number, l2: number): P2 => {
  const dx = ank[0] - hip[0], dy = ank[1] - hip[1], d = clamp(Math.hypot(dx, dy), 1, l1 + l2 - 0.01);
  const A = Math.acos(clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1)), k = Math.atan2(dy, dx) - A;
  return [hip[0] + l1 * Math.cos(k), hip[1] + l1 * Math.sin(k)];
};

// ---------------- versatile anime head geometry (exact angular Mahoraga/Johnny V-chin + oval/monster!) ----------------
const headContour = (cx: number, cy: number, rx: number, ry: number, shape: HeadShape, side: boolean): P2[] => {
  if (shape === "angular_mahoraga" && !side) {
    // Signature Mahoraga / Johnny Joestar angular geometric anime jawline!
    return [
      [cx - rx * 0.96, cy - ry * 0.10],
      [cx - rx * 0.88, cy - ry * 0.72],
      [cx - rx * 0.42, cy - ry * 0.98],
      [cx + rx * 0.42, cy - ry * 0.98],
      [cx + rx * 0.88, cy - ry * 0.72],
      [cx + rx * 0.96, cy - ry * 0.10],
      [cx + rx * 0.88, cy + ry * 0.36],
      [cx, cy + ry * 1.06],
      [cx - rx * 0.88, cy + ry * 0.36],
    ];
  }
  const pts: P2[] = [];
  const N = 64;
  for (let i = 0; i < N; i++) {
    const t = (i / N) * Math.PI * 2;
    const c = Math.cos(t), s = Math.sin(t);
    let x = rx * c, y = ry * s;
    if (shape === "sharp_shonen" || shape === "angular_mahoraga") {
      if (s > 0) x *= 1 - 0.36 * (s ** 1.5);
      if (s > 0.72) y += ry * 0.09 * ((s - 0.72) / 0.28);
    } else if (shape === "square_jaw") {
      if (s > 0.15 && s < 0.75) x *= 1.06;
      if (s > 0.75) x *= 1 - 0.18 * ((s - 0.75) / 0.25);
    } else if (shape === "round_cute") {
      x *= 1.06; y *= 0.94;
    } else if (shape === "tall_stoic") {
      x *= 0.91; y *= 1.08;
      if (s > 0.1) x *= 1 - 0.26 * (s ** 1.5);
    } else if (shape === "monster_horned") {
      x *= 1.12;
      if (s > 0.1) x *= 1 - 0.16 * s;
      if (s < -0.3) y *= 0.92;
    } else if (shape === "curse_skull") {
      x *= s > 0.2 ? 0.78 : 1.08;
      if (s > 0.5) y += ry * 0.12 * (s - 0.5);
    } else {
      // "oval" — Saitama clean bald egg-oval
      if (s > 0) x *= 1 - 0.18 * (s ** 1.7);
      if (s < 0) x *= 1 + 0.03 * (-s);
    }
    if (side && c > 0.2) x += rx * 0.08 * (c - 0.2);
    pts.push([cx + x, cy + y]);
  }
  return pts;
};

// ---------------- iconic Mahoraga / Johnny cartoon ball-ring hands & detailed boots ----------------
const drawAnimeHand = (p: RigPen, x: number, y: number, r: number, col: string, pose: HandPose, angleRad = 0, ol = 8) => {
  const g = p.g;
  const saved = p.rot;
  const [wx, wy] = p.P(x, y);
  g.save();
  g.translate(wx, wy);
  g.rotate(angleRad + (saved ? saved[0] : 0));
  const lp = new RigPen(g, p.ink);
  if (pose === "ball" || pose === "grip") {
    // Exact signature artstyle_reference_master.jpg round ball hand with crisp inner crescent palm ring!
    lp.ell(0, 0, r * 0.98, r * 0.94, col, ol);
    lp.arc(0, 0, r * 0.56, r * 0.54, -145, 145, ol * 0.58);
  } else if (pose === "fist") {
    lp.poly(rrect(-r * 1.02, -r * 0.90, r * 1.02, r * 0.90, r * 0.44), col, ol);
    lp.stroke([[-r * 0.42, -r * 0.15], [r * 0.52, -r * 0.15]], ol * 0.62);
    lp.stroke([[-r * 0.12, -r * 0.15], [-r * 0.12, r * 0.46]], ol * 0.52);
    lp.stroke([[r * 0.24, -r * 0.15], [r * 0.24, r * 0.46]], ol * 0.52);
  } else if (pose === "point") {
    lp.ell(0, 0, r * 0.88, r * 0.82, col, ol);
    lp.poly(rrect(r * 0.2, -r * 0.34, r * 1.82, r * 0.28, r * 0.26), col, ol);
  } else if (pose === "claw") {
    lp.ell(0, 0, r * 0.95, r * 0.85, col, ol);
    for (const a of [-0.65, -0.2, 0.25, 0.7]) {
      const fx = Math.cos(a) * r * 1.65, fy = Math.sin(a) * r * 1.55;
      lp.poly([[Math.cos(a - 0.22) * r * 0.65, Math.sin(a - 0.22) * r * 0.65], [fx, fy], [Math.cos(a + 0.22) * r * 0.65, Math.sin(a + 0.22) * r * 0.65]], col, ol * 0.82);
    }
  } else {
    lp.ell(0, 0, r * 0.92, r * 0.82, col, ol);
    for (const a of [-0.6, -0.2, 0.2, 0.6]) {
      const fx = Math.cos(a) * r * 1.35, fy = Math.sin(a) * r * 1.35;
      lp.stroke([[Math.cos(a) * r * 0.55, Math.sin(a) * r * 0.55], [fx, fy]], r * 0.46 + ol * 1.1, p.ink);
      lp.stroke([[Math.cos(a) * r * 0.55, Math.sin(a) * r * 0.55], [fx, fy]], r * 0.42, col);
    }
  }
  g.restore();
};

const drawAnimeBoot = (
  p: RigPen,
  ank: P2,
  dir: number,
  bootCol: string,
  cuffCol: string,
  w: number,
  style: CharacterSpec["bootStyle"] = "scalloped_spur",
  ol = 9,
  pitchRad = 0,
) => {
  const [ax, ay] = ank;
  if (style === "scalloped_spur") {
    // Exact artstyle_reference_master.jpg scalloped cowboy/anime boot with ankle strap, tiny star & heel sole!
    const shaft: P2[] = rotPts([
      [ax - dir * w * 0.58, ay - w * 1.55],
      [ax - dir * w * 0.15, ay - w * 1.24],
      [ax + dir * w * 0.25, ay - w * 1.44],
      [ax + dir * w * 0.58, ay - w * 1.48],
      [ax + dir * w * 0.62, ay - w * 0.35],
      [ax + dir * w * 1.45, ay - w * 0.04],
      [ax + dir * w * 1.52, ay + w * 0.36],
      [ax - dir * w * 0.62, ay + w * 0.36],
    ], pitchRad, ax, ay);
    p.poly(shaft, bootCol, ol);
    // Heel sole line
    const solePts = rotPts([[ax - dir * w * 0.60, ay + w * 0.18], [ax + dir * w * 1.48, ay + w * 0.18]], pitchRad, ax, ay);
    p.stroke(solePts, ol * 0.65);
    // Diagonal ankle strap + tiny star spur!
    const strap = rotPts([
      [ax - dir * w * 0.60, ay - w * 0.28], [ax + dir * w * 0.72, ay - w * 0.56],
      [ax + dir * w * 0.78, ay - w * 0.28], [ax - dir * w * 0.60, ay - w * 0.04],
    ], pitchRad, ax, ay);
    p.poly(strap, cuffCol, ol * 0.68);
    const sp = rotAbout([ax - dir * w * 0.52, ay - w * 0.16], pitchRad, ank);
    drawStar5(p, sp[0], sp[1], w * 0.28, bootCol, ol * 0.45);
    return;
  }
  const pts: P2[] = rotPts([
    [ax - dir * w * 0.50, ay - w * 1.25],
    [ax + dir * w * 0.50, ay - w * 1.25],
    [ax + dir * w * 0.56, ay - w * 0.22],
    [ax + dir * w * 1.32, ay + w * 0.04],
    [ax + dir * w * 1.36, ay + w * 0.36],
    [ax - dir * w * 0.56, ay + w * 0.36],
  ], pitchRad, ax, ay);
  p.poly(pts, bootCol, ol);
  const cuff: P2[] = rotPts([
    [ax - dir * w * 0.58, ay - w * 1.38],
    [ax + dir * w * 0.58, ay - w * 1.38],
    [ax + dir * w * 0.56, ay - w * 1.02],
    [ax - dir * w * 0.56, ay - w * 1.02],
  ], pitchRad, ax, ay);
  p.poly(cuff, cuffCol, ol * 0.85);
};

// ---------------- almond Mahoraga/Johnny anime eyes & 14 expressions ----------------
const drawAnimeEye = (
  p: RigPen,
  spec: CharacterSpec,
  expr: RigExpr,
  x: number,
  y: number,
  u: number,
  side: number,
  look: number,
  lid: number,
  t: number,
) => {
  const ol = Math.max(4.0, 4.6 * u);
  const lx = x + look * 5.0 * u;
  const irisCol = (expr === "intense" || expr === "shout" || expr === "serious") && spec.powerEyeColor
    ? spec.powerEyeColor : (spec.eyeColor ?? "#338bd8");

  if (lid >= 1 && expr !== "wince" && expr !== "dazed") {
    p.stroke([[x - 14 * u, y + 1 * u], [x + 14 * u, y + 1 * u]], ol * 1.25);
    return;
  }
  if (expr === "wince") {
    p.stroke([[x + 9 * u * side, y - 8 * u], [x - 9 * u * side, y], [x + 9 * u * side, y + 8 * u]], ol * 1.3);
    return;
  }
  if (expr === "smug_closed" || expr === "grin") {
    p.arc(x, y + 4 * u, 12 * u, 7.5 * u, 200, 340, ol * 1.2);
    return;
  }
  if (expr === "dazed") {
    const s: P2[] = [];
    for (let k = 1; k < 16; k++) s.push([x + Math.cos(k * 0.9) * k * 0.78 * u, y + Math.sin(k * 0.9) * k * 0.78 * u]);
    p.stroke(s, ol * 0.9);
    return;
  }
  if (expr === "shock") {
    p.ell(x, y, 14.5 * u, 15.5 * u, WHITE, ol);
    p.dot(lx - side * 1.2 * u, y + 0.8 * u, 4.2 * u, p.ink);
    if (lid > 0) { p.ell(x, y, 14.5 * u, 15.5 * u, spec.skin, 0, 180, 360); p.stroke([[x - 14.5 * u, y], [x + 14.5 * u, y]], ol); }
    return;
  }
  if (spec.eyeStyle === "saitama_deadpan" && (expr === "deadpan" || expr === "neutral" || expr === "sideeye" || expr === "sad")) {
    const ry = lid > 0 ? 3.5 * u : (expr === "sideeye" || expr === "sad" ? 6.2 * u : 8.2 * u);
    p.ell(x, y, 12.2 * u, ry, WHITE, ol);
    p.dot(lx, y + (expr === "sad" ? 1.5 * u : 0), 3.3 * u, p.ink);
    if (expr === "sideeye" || expr === "sad" || lid > 0) {
      p.poly([[x - 14 * u, y - 10 * u], [x + 14 * u, y - 10 * u], [x + 14 * u, y - 2 * u], [x - 14 * u, y - 2 * u]], spec.skin, 0);
      p.stroke([[x - 13 * u, y - 2 * u], [x + 13 * u, y - 2 * u]], ol * 1.15);
    }
    return;
  }
  if (spec.eyeStyle === "monster_glow") {
    p.ell(x, y, 13.5 * u, lid > 0 ? 4 * u : 9.5 * u, irisCol, ol);
    p.ell(lx, y, 3.4 * u, lid > 0 ? 2.5 * u : 7.5 * u, p.ink, 0);
    return;
  }

  // Signature artstyle_reference_master.jpg almond anime eye: crisp white sclera, bold arched upper lash bar,
  // clean bottom rim, saturated iris + black pupil + single crisp white catchlight dot!
  const ry = lid > 0 ? 4.0 * u : 8.8 * u;
  const eyeShape: P2[] = [
    [x - 14.5 * u, y + 1 * u],
    [x - 7 * u, y - ry],
    [x + 7 * u, y - ry],
    [x + 14.5 * u, y + 1 * u],
    [x + 9 * u, y + ry * 0.72],
    [x - 9 * u, y + ry * 0.72],
  ];
  p.poly(eyeShape, WHITE, 0);
  p.clip(eyeShape, () => {
    const irR = expr === "nervous" ? 4.6 * u : 8.2 * u;
    p.dot(lx, y + 0.5 * u, irR, irisCol);
    if (spec.powerEffect === "sharingan_ring" && (expr === "intense" || expr === "serious")) {
      p.ell(lx, y + 0.5 * u, irR * 0.72, irR * 0.72, null, 2.2 * u);
    }
    p.dot(lx, y + 0.5 * u, irR * 0.52, p.ink);
    p.dot(lx - 3.0 * u, y - 2.6 * u, 2.5 * u, WHITE);
  });
  // Bold top eyelash bar + crisp bottom lid line
  p.stroke([[x - 15 * u, y + 0.5 * u], [x - 7 * u, y - ry], [x + 7 * u, y - ry], [x + 15 * u, y + 0.5 * u]], ol * 1.45);
  p.stroke([[x - 11 * u, y + ry * 0.72], [x + 11 * u, y + ry * 0.72]], ol * 0.72);

  if (spec.powerEffect === "dark_determination" && (expr === "intense" || expr === "shout")) {
    const flick = Math.sin(t * 28 + side) * 6 * u;
    p.poly([[lx - 5 * u, y], [lx + side * 19 * u + flick, y - 24 * u], [lx + 6 * u, y - 4 * u]], irisCol, 0);
  }
};

const drawAnimeFaceFront = (p: RigPen, spec: CharacterSpec, cx: number, cy: number, rx: number, ry: number, expr: RigExpr, facing: number, look: number, lid: number, talk: boolean, t: number, sweat: boolean) => {
  const u = (2 * rx) / 100;
  const fx = cx + 5 * u * facing;
  const ex = 21.5 * u, ey = cy + 1 * u;
  const effLook = expr === "sideeye" ? (look || 1.15) : look;

  const mc = spec.markColor ?? "#24192b";
  if (spec.marks === "scar_eye") p.stroke([[fx + ex - 3 * u, ey - 18 * u], [fx + ex + 4 * u, ey + 20 * u]], 3.8 * u, mc);
  else if (spec.marks === "curse_tattoos") {
    for (const s of [-1, 1]) {
      p.stroke([[fx + s * 30 * u, ey + 10 * u], [fx + s * 42 * u, ey + 15 * u]], 4.4 * u, mc);
      p.stroke([[fx + s * 28 * u, ey + 18 * u], [fx + s * 39 * u, ey + 23 * u]], 4.0 * u, mc);
    }
  } else if (spec.marks === "forehead_crack") {
    p.stroke([[cx, cy - ry * 0.65], [cx - 6 * u, cy - ry * 0.35], [cx + 5 * u, cy - ry * 0.12]], 4.4 * u, mc);
  }

  if (spec.headgear === "blindfold" && expr !== "intense") {
    p.poly(rrect(cx - rx * 1.02, ey - 16 * u, cx + rx * 1.02, ey + 14 * u, 8 * u), spec.headgearColor ?? "#1b1c26", 5.2 * u);
  } else {
    for (const side of [-1, 1]) {
      const x = fx + side * ex;
      drawAnimeEye(p, spec, expr, x, ey, u, side, effLook, lid, t);
      const by = ey - (expr === "shock" ? 21 : 14.5) * u;
      const bw = 5.4 * u;
      if (expr === "intense" || expr === "serious" || expr === "shout") {
        p.stroke([[x - side * 13 * u, by + 5 * u], [x + side * 13 * u, by - 4.5 * u]], bw * 1.12);
      } else if (expr === "sad" || expr === "nervous") {
        p.stroke([[x - side * 12 * u, by - 4 * u], [x + side * 12 * u, by + 4.5 * u]], bw);
      } else if (expr === "shock") {
        p.arc(x, by - 3 * u, 11 * u, 4.5 * u, 200, 340, bw);
      } else {
        // Signature slight determined tilt like Johnny Joestar!
        p.stroke([[x - side * 13 * u, by + 1.5 * u], [x + side * 13 * u, by - 2.0 * u]], bw * 0.96);
      }
    }
    if (spec.headgear === "glasses" || spec.headgear === "sunglasses") {
      const glassFill = spec.headgear === "sunglasses" ? "#1e2230" : "rgba(210,238,255,0.28)";
      for (const side of [-1, 1]) p.poly(rrect(fx + side * ex - 16 * u, ey - 12 * u, fx + side * ex + 16 * u, ey + 12 * u, 5 * u), glassFill, 3.8 * u);
      p.stroke([[fx - 5 * u, ey], [fx + 5 * u, ey]], 3.8 * u);
    }
  }

  // Exact crisp L-shaped anime nose tick from artstyle_reference_master.jpg!
  p.stroke([[fx + 2 * u, cy + 12 * u], [fx - 3.5 * u, cy + 23 * u], [fx + 4 * u, cy + 24.5 * u]], 3.6 * u);

  // Mouth
  const mx = fx, my = cy + 36 * u, mw = 5.0 * u;
  const openTalk = talk && Math.sin(t * 28) > 0.1;
  if (expr === "shout" || (expr === "intense" && openTalk)) {
    p.poly(rrect(mx - 19 * u, my - 9 * u, mx + 19 * u, my + 12 * u, 8 * u), MOUTH_DARK, 4.2 * u);
    p.poly(rrect(mx - 16 * u, my - 8 * u, mx + 16 * u, my - 2 * u, 2 * u), WHITE, 0);
    p.ell(mx, my + 7 * u, 11 * u, 4.5 * u, TONGUE, 0);
  } else if (expr === "shock") {
    p.ell(mx, my + 2 * u, 11.5 * u, 14.5 * u, MOUTH_DARK, 4.4 * u);
    p.ell(mx, my + 9 * u, 6.5 * u, 4 * u, TONGUE, 0);
  } else if (expr === "grin") {
    p.ell(mx, my - 3 * u, 16 * u, 11 * u, MOUTH_DARK, 4.2 * u, 0, 180);
    p.ell(mx, my - 3 * u, 15 * u, 4 * u, WHITE, 0, 0, 180);
  } else if (expr === "smirk") {
    p.arc(mx + 2 * u, my - 4 * u, 11 * u, 5.5 * u, 12, 150, mw);
  } else if (expr === "sad" || expr === "serious" || expr === "intense") {
    p.arc(mx, my + 5 * u, 10 * u, 4.5 * u, 200, 340, mw);
  } else if (expr === "wince" || expr === "nervous" || expr === "dazed") {
    const wpts: P2[] = [];
    for (let i = 0; i <= 10; i++) wpts.push([mx - 12 * u + i * 2.4 * u, my + 2.5 * u * Math.sin(i * 1.4)]);
    p.stroke(wpts, mw);
  } else if (openTalk) {
    p.ell(mx, my + 1 * u, 8.5 * u, 6.5 * u, MOUTH_DARK, 3.8 * u);
  } else {
    p.stroke([[mx - 12 * u, my], [mx + 12 * u, my]], mw);
  }
  if (spec.fangs && (expr === "shout" || expr === "grin" || expr === "intense" || expr === "serious")) {
    for (const s of [-10, 0, 10]) p.poly([[mx + (s - 3) * u, my - 4 * u], [mx + s * u, my + 5 * u], [mx + (s + 3) * u, my - 4 * u]], WHITE, 2.2 * u);
  }
  if (spec.hairStyle === "bald") {
    p.ell(cx - 22 * u, cy - 34 * u, 14 * u, 6.5 * u, "rgba(255,255,255,0.52)", 0, 0, 360, -26);
  }
  if (expr === "nervous" || expr === "shock" || sweat) {
    const sx = cx + 42 * u * (facing || 1), sy = cy - 20 * u;
    p.poly([[sx, sy - 11 * u], [sx + 6.5 * u, sy + 2 * u], [sx, sy + 8.5 * u], [sx - 6.5 * u, sy + 2 * u]], "#8dd4ff", 3.4 * u);
  }
};

const drawAnimeFaceSide = (p: RigPen, spec: CharacterSpec, hx: number, hy: number, rx: number, ry: number, expr: RigExpr, lid: number, talk: boolean, t: number, sweat: boolean) => {
  const u = (2 * rx) / 100;
  const ex = hx + 27 * u, ey = hy + 2 * u;
  if (spec.headgear === "blindfold" && expr !== "intense") {
    p.poly(rrect(hx - rx * 1.02, ey - 16 * u, hx + rx * 1.04, ey + 14 * u, 8 * u), spec.headgearColor ?? "#1b1c26", 5.2 * u);
  } else {
    drawAnimeEye(p, spec, expr, ex, ey, u, 1, 0.55, lid, t);
    const by = ey - (expr === "shock" ? 21 : 15) * u;
    if (expr === "intense" || expr === "serious" || expr === "shout") p.stroke([[ex - 11 * u, by - 4 * u], [ex + 12 * u, by + 5 * u]], 5.5 * u);
    else if (expr === "shock") p.arc(ex, by - 3 * u, 10 * u, 4 * u, 200, 340, 5 * u);
    else p.stroke([[ex - 10 * u, by], [ex + 10 * u, by]], 4.8 * u);
  }
  p.stroke([[hx + rx * 0.94, hy + 8 * u], [hx + rx * 1.12, hy + 18 * u], [hx + rx * 0.94, hy + 20 * u]], 4.4 * u);
  const mx = hx + 33 * u, my = hy + 33 * u;
  if (expr === "shock") p.ell(mx, my + 2 * u, 9 * u, 13 * u, MOUTH_DARK, 4.2 * u);
  else if (expr === "shout" || (talk && Math.sin(t * 28) > 0.1)) p.ell(mx, my + 1 * u, 10 * u, 8 * u, MOUTH_DARK, 4.2 * u);
  else if (expr === "serious" || expr === "intense") p.stroke([[mx - 9 * u, my + 2 * u], [mx + 8 * u, my - 1 * u]], 4.8 * u);
  else p.stroke([[mx - 8 * u, my], [mx + 7 * u, my]], 4.8 * u);
  if (spec.hairStyle === "bald") p.ell(hx - 12 * u, hy - 34 * u, 14 * u, 6.5 * u, "rgba(255,255,255,0.52)", 0, 0, 360, -24);
  if (expr === "nervous" || expr === "shock" || sweat) {
    const sx = hx - 26 * u, sy = hy - 22 * u;
    p.poly([[sx, sy - 11 * u], [sx + 6.5 * u, sy + 2 * u], [sx, sy + 8.5 * u], [sx - 6.5 * u, sy + 2 * u]], "#8dd4ff", 3.4 * u);
  }
};

// ---------------- layered back hair (peeks cleanly behind neck & jawline!) ----------------
const drawBackHair = (p: RigPen, spec: CharacterSpec, cx: number, cy: number, rx: number, ry: number, ol = 9) => {
  if (!spec.hair || !spec.backHair) return;
  const col = spec.hair;
  // Layered spiky hair tufts flanking the lower jaw & neck (signature Johnny Joestar / anime look!)
  for (const s of [-1, 1]) {
    const pts: P2[] = [
      [cx + s * rx * 0.55, cy + ry * 0.05],
      [cx + s * rx * 1.38, cy + ry * 0.25],
      [cx + s * rx * 1.12, cy + ry * 0.50],
      [cx + s * rx * 1.32, cy + ry * 0.80],
      [cx + s * rx * 0.88, cy + ry * 0.82],
      [cx + s * rx * 0.96, cy + ry * 1.18],
      [cx + s * rx * 0.42, cy + ry * 0.88],
    ];
    p.poly(pts, col, ol);
  }
};

// ---------------- versatile front anime hair & headgear ----------------
const drawHairAndGear = (p: RigPen, spec: CharacterSpec, cx: number, cy: number, rx: number, ry: number, side: boolean) => {
  const u = (2 * rx) / 100, top = cy - ry, ol = 9.0;
  const col = spec.hair;
  if (col && spec.hairStyle && spec.hairStyle !== "bald" && spec.hairStyle !== "none") {
    if (spec.hairStyle === "johnny_tufts") {
      // Swept blond cheek tufts peeking cleanly out below the beanie rim!
      for (const s of [-1, 1]) {
        const pts: P2[] = [
          [cx + s * rx * 0.65, top + 28 * u],
          [cx + s * rx * 1.24, top + 34 * u],
          [cx + s * rx * 1.48, top + 46 * u],
          [cx + s * rx * 1.14, top + 64 * u],
          [cx + s * rx * 0.88, top + 62 * u],
        ];
        p.poly(pts, col, ol * 0.92);
      }
      // Center forehead fringe lock
      p.poly([[cx - 22 * u, top + 24 * u], [cx + 22 * u, top + 24 * u], [cx - 4 * u, top + 40 * u]], col, ol * 0.8);
    } else if (spec.hairStyle === "spiky_shonen" || spec.hairStyle === "swept_gojo") {
      const tall = spec.hairStyle === "swept_gojo" ? 1.45 : 1.05;
      const pts: P2[] = [
        [cx - rx * 1.05, cy - ry * 0.10],
        [cx - rx * 1.30, top + 12 * u],
        [cx - rx * 0.85, top + 10 * u],
        [cx - rx * 0.88, top - 28 * u * tall],
        [cx - rx * 0.32, top - 4 * u],
        [cx - rx * 0.12, top - 44 * u * tall],
        [cx + rx * 0.24, top - 6 * u],
        [cx + rx * 0.65, top - 36 * u * tall],
        [cx + rx * 0.72, top + 6 * u],
        [cx + rx * 1.26, top + 10 * u],
        [cx + rx * 1.04, cy - ry * 0.08],
        [cx + rx * 0.52, top + 36 * u],
        [cx, top + 26 * u],
        [cx - rx * 0.52, top + 36 * u],
      ];
      p.poly(pts, col, ol);
    } else if (spec.hairStyle === "bob_psychic" || spec.hairStyle === "curtain_bangs" || spec.hairStyle === "long_flowing") {
      const drop = spec.hairStyle === "long_flowing" ? 1.25 : 0.42;
      const pts: P2[] = [
        [cx - rx * 1.16, cy + ry * drop],
        [cx - rx * 1.12, top + 18 * u],
        [cx - rx * 0.72, top - 14 * u],
        [cx, top - 18 * u],
        [cx + rx * 0.72, top - 14 * u],
        [cx + rx * 1.12, top + 18 * u],
        [cx + rx * 1.16, cy + ry * drop],
        [cx + rx * 0.78, cy - ry * 0.18],
        [cx + rx * 0.35, top + 34 * u],
        [cx, top + 20 * u],
        [cx - rx * 0.35, top + 34 * u],
        [cx - rx * 0.78, cy - ry * 0.18],
      ];
      p.poly(pts, col, ol);
    } else if (spec.hairStyle === "messy_tuft") {
      const pts: P2[] = [
        [cx - rx * 1.08, cy - ry * 0.05],
        [cx - rx * 0.96, top + 8 * u],
        [cx - rx * 0.45, top - 12 * u],
        [cx, top - 16 * u],
        [cx + rx * 0.45, top - 12 * u],
        [cx + rx * 0.96, top + 8 * u],
        [cx + rx * 1.08, cy - ry * 0.05],
        [cx + rx * 0.60, top + 36 * u],
        [cx + rx * 0.15, top + 24 * u],
        [cx - rx * 0.25, top + 38 * u],
        [cx - rx * 0.65, top + 28 * u],
      ];
      p.poly(pts, col, ol);
    }
  }

  // Headgear (exact Johnny Joestar star beanie + silver horseshoe, horns, visor, headband, halo wheel, crown!)
  const gc = spec.headgearColor ?? "#7abce3", ga = spec.headgearAccent ?? "#edf4fa";
  if (spec.headgear === "beanie_horseshoe" || spec.headgear === "beanie_stars") {
    // Dome crown
    const dome: P2[] = [];
    for (let i = 0; i <= 20; i++) {
      const a = Math.PI + (i / 20) * Math.PI;
      dome.push([cx + Math.cos(a) * rx * 1.06, top + 24 * u + Math.sin(a) * 62 * u]);
    }
    dome.push([cx + rx * 1.06, top + 34 * u], [cx - rx * 1.06, top + 34 * u]);
    p.poly(dome, gc, ol);
    p.clip(dome, () => {
      for (const [dx, dy] of [[-0.65, -2], [0, -24], [0.65, -2], [-0.35, -34], [0.35, -34]] as const) {
        drawStar5(p, cx + dx * rx, top + 14 * u + dy * u, 13 * u, ga);
      }
    });
    p.poly(dome, null, ol);
    // Curved folded beanie cuff band!
    const cuff: P2[] = [
      [cx - rx * 1.12, top + 20 * u],
      [cx, top + 2 * u],
      [cx + rx * 1.12, top + 20 * u],
      [cx + rx * 1.14, top + 46 * u],
      [cx, top + 26 * u],
      [cx - rx * 1.14, top + 46 * u],
    ];
    p.poly(cuff, gc, ol);
    for (const dx of [-0.72, -0.34, 0.34, 0.72]) drawStar5(p, cx + dx * rx, top + (Math.abs(dx) > 0.5 ? 28 : 19) * u, 11 * u, ga);
    // Iconic silver horseshoe emblem pinned dead-center on the beanie cuff!
    if (spec.headgear === "beanie_horseshoe" && !side) {
      const hy = top + 12 * u;
      p.arc(cx, hy, 22 * u, 24 * u, -25, 205, 19 * u, p.ink);
      p.arc(cx, hy, 22 * u, 24 * u, -25, 205, 11 * u, "#bfc8d4");
      for (const [dx, dy] of [[-22, -6], [-18, 12], [0, 23], [18, 12], [22, -6]] as const) p.dot(cx + dx * u, hy + dy * u, 2.2 * u, p.ink);
    }
  } else if (spec.headgear === "horns_demon" || spec.headgear === "horns_oni") {
    const hLen = spec.headgear === "horns_oni" ? 56 * u : 40 * u;
    for (const s of [-1, 1]) {
      p.poly([[cx + s * rx * 0.52, top + 18 * u], [cx + s * (rx * 0.95 + 16 * u), top - hLen], [cx + s * rx * 0.85, top + 34 * u]], gc, ol);
    }
  } else if (spec.headgear === "headband") {
    p.poly(rrect(cx - rx * 1.02, top + 16 * u, cx + rx * 1.02, top + 34 * u, 4 * u), gc, ol * 0.85);
    p.poly(rrect(cx - 22 * u, top + 18 * u, cx + 22 * u, top + 32 * u, 3 * u), "#d8dde6", 3.5 * u);
  } else if (spec.headgear === "visor") {
    p.poly(rrect(cx - rx * 1.02, top + 18 * u, cx + rx * 1.02, top + 38 * u, 6 * u), gc, ol * 0.88);
    if (side) p.poly([[cx + rx * 0.8, top + 24 * u], [cx + rx * 1.45, top + 32 * u], [cx + rx * 0.8, top + 38 * u]], shadeHex(gc, 0.8), ol * 0.8);
  } else if (spec.headgear === "halo_wheel") {
    const wy = top - 32 * u;
    p.ell(cx, wy, 44 * u, 16 * u, null, 8 * u);
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      p.dot(cx + Math.cos(a) * 48 * u, wy + Math.sin(a) * 18 * u, 6 * u, gc);
    }
  } else if (spec.headgear === "crown") {
    p.poly([
      [cx - 34 * u, top + 8 * u], [cx - 38 * u, top - 24 * u], [cx - 16 * u, top - 6 * u],
      [cx, top - 30 * u], [cx + 16 * u, top - 6 * u], [cx + 38 * u, top - 24 * u], [cx + 34 * u, top + 8 * u],
    ], gc, ol * 0.85);
  }
  if (spec.drawExtraHead) spec.drawExtraHead(p, cx, cy, rx, ry, side);
};

// ---------------- flowing cape strictly BEHIND legs & torso ----------------
const drawCapeBehind = (p: RigPen, col: string, tcx: number, neckY: number, hipY: number, tw: number, wind: number, ol: number, side: boolean) => {
  const sway = Math.sin(wind * 5.8) * 30 + wind * 22;
  const pts: P2[] = side
    ? [
        [tcx - tw * 0.2, neckY + 12],
        [tcx - tw * 1.45 - Math.abs(sway) * 0.8, neckY + 115],
        [tcx - tw * 1.85 - Math.abs(sway) * 1.35, hipY + 150],
        [tcx - tw * 0.55 - Math.abs(sway) * 0.45, hipY + 168],
        [tcx + tw * 0.1, hipY + 24],
      ]
    : [
        [tcx - tw * 0.94, neckY + 10],
        [tcx + tw * 0.94, neckY + 10],
        [tcx + tw * 1.36 + Math.max(10, sway), hipY + 128],
        [tcx + sway * 0.55, hipY + 144],
        [tcx - tw * 1.36 + Math.min(-10, sway * 0.7), hipY + 128],
      ];
  p.poly(pts, col, ol * 0.95);
};

// ---------------- boxy-rounded flat-cel torso wardrobe ----------------
const drawTorsoBody = (p: RigPen, spec: CharacterSpec, tcx: number, topY: number, botY: number, tw: number, ol: number, side: boolean) => {
  const th = botY - topY;
  // Crisp boxy-rounded rectangle matching artstyle_reference_master.jpg!
  const rounded = rrect(tcx - tw * 0.98, topY, tcx + tw * 0.98, botY, tw * 0.20);
  p.poly(rounded, spec.torsoColor, 0);
  p.clip(rounded, () => {
    if (spec.torsoStyle === "johnny_stars") {
      // Exact Johnny Joestar overall straps + horizontal mid-chest bar + blue 5-point stars!
      const bandC = spec.accentColor ?? "#7abce3", starC = spec.sleeveStarColor ?? "#3d70a6";
      p.poly(rrect(tcx - tw * 1.05, topY + th * 0.36, tcx + tw * 1.05, topY + th * 0.54, 0), bandC, 5.5);
      for (const s of [-1, 1]) {
        p.poly(rrect(tcx + s * tw * 0.44 - 14, topY - 4, tcx + s * tw * 0.44 + 14, topY + th * 0.42, 0), bandC, 5.5);
      }
      // Crisp 5-point stars on chest & lower hem!
      drawStar5(p, tcx, topY + th * 0.20, 14, starC);
      for (const s of [-1, 1]) drawStar5(p, tcx + s * tw * 0.78, topY + th * 0.20, 13, starC);
      for (const [dx, dy] of [
        [-0.76, 0.65], [-0.28, 0.72], [0.28, 0.72], [0.76, 0.65],
        [-0.78, 0.86], [-0.42, 0.92], [0, 0.64], [0, 0.84], [0.42, 0.92], [0.78, 0.86],
      ] as const) {
        drawStar5(p, tcx + dx * tw, topY + th * dy, 13, starC);
      }
    } else if (spec.torsoStyle === "jumpsuit") {
      p.stroke([[tcx, topY + 26], [tcx, botY - 40]], 4.5, shadeHex(spec.torsoColor, 0.62));
      if (spec.collarColor) {
        p.poly([[tcx - 36, topY - 4], [tcx + 36, topY - 4], [tcx + 26, topY + 34], [tcx - 26, topY + 34]], spec.collarColor, 5.5);
        for (const s of [-1, 1]) p.dot(tcx + s * 36, topY + 18, 12, p.ink);
        for (const s of [-1, 1]) p.dot(tcx + s * 36, topY + 18, 7.5, "#f0efe8");
      }
    } else if (spec.torsoStyle === "jacket_open") {
      p.poly([[tcx - tw * 0.34, topY], [tcx + tw * 0.34, topY], [tcx + tw * 0.26, botY], [tcx - tw * 0.26, botY]], spec.innerShirtColor ?? "#171a26", 5.5);
      if (spec.accentColor) for (let i = 0; i < 3; i++) p.dot(tcx + tw * 0.44, topY + 46 + i * 44, 6.5, spec.accentColor);
    } else if (spec.torsoStyle === "hoodie") {
      p.arc(tcx, topY + 14, tw * 0.46, 26, 10, 170, 6.5);
      for (const s of [-1, 1]) p.stroke([[tcx + s * 16, topY + 28], [tcx + s * 14, topY + 86]], 4.8, spec.accentColor ?? WHITE);
      if (spec.accentColor) p.poly(rrect(tcx - tw * 0.56, botY - 82, tcx + tw * 0.56, botY - 14, 14), spec.accentColor, 5);
    } else if (spec.torsoStyle === "kimono_robe") {
      p.stroke([[tcx - tw * 0.52, topY], [tcx + tw * 0.35, botY - 30]], 11, spec.collarColor ?? p.ink);
      p.stroke([[tcx + tw * 0.52, topY], [tcx - tw * 0.12, topY + th * 0.58]], 11, spec.collarColor ?? p.ink);
    } else if (spec.torsoStyle === "monster_body") {
      p.poly(rrect(tcx - tw * 0.78, topY + 26, tcx + tw * 0.78, topY + th * 0.48, 16), spec.accentColor ?? shadeHex(spec.torsoColor, 0.55), 6);
    }
    if (spec.beltColor) {
      p.poly(rrect(tcx - tw * 1.05, botY - 58, tcx + tw * 1.05, botY - 22, 6), spec.beltColor, 5.5);
      if (spec.buckleColor) p.poly(rrect(tcx - 24, botY - 62, tcx + 24, botY - 18, 6), spec.buckleColor, 5.5);
    }
  });
  p.poly(rounded, null, ol);
  // Crisp folded hoodie collar overlapping top of torso (signature Johnny Joestar / Mahoraga collar!)
  if (spec.torsoStyle === "johnny_stars" || spec.torsoStyle === "hoodie") {
    const colC = spec.collarColor ?? spec.accentColor ?? "#7abce3";
    p.poly([
      [tcx - tw * 0.56, topY - 18], [tcx - tw * 0.30, topY - 26], [tcx, topY + 18],
      [tcx + tw * 0.30, topY - 26], [tcx + tw * 0.56, topY - 18],
      [tcx + tw * 0.42, topY + 20], [tcx, topY + 34], [tcx - tw * 0.42, topY + 20],
    ], colC, ol * 0.85);
  }
  if (spec.drawExtraTorso) spec.drawExtraTorso(p, tcx, topY, botY, tw, side);
};

// ---------------- held props ----------------
export type RigProp =
  | null
  | "cabbageBag"
  | "doorknob"
  | "toothbrush"
  | "toothbrushBroken"
  | "controller"
  | "chalk"
  | "sword"
  | "phone"
  | ["punch", number];

const drawHeldProp = (p: RigPen, prop: RigProp, hx: number, hy: number, u: number) => {
  if (!prop || Array.isArray(prop)) return;
  if (prop === "doorknob") {
    p.stroke([[hx - 8 * u, hy], [hx + 18 * u, hy]], 5.5 * u, "#b89042");
    p.ell(hx + 22 * u, hy, 12 * u, 12 * u, "#f0c850", 4.5 * u);
  } else if (prop === "toothbrush") {
    p.stroke([[hx - 28 * u, hy - 14 * u], [hx + 14 * u, hy + 8 * u]], 10 * u, p.ink);
    p.stroke([[hx - 28 * u, hy - 14 * u], [hx + 14 * u, hy + 8 * u]], 6 * u, "#4aa8f0");
    p.poly(rrect(hx - 36 * u, hy - 24 * u, hx - 18 * u, hy - 12 * u, 2 * u), WHITE, 3.2 * u);
  } else if (prop === "toothbrushBroken") {
    p.stroke([[hx - 10 * u, hy - 4 * u], [hx + 10 * u, hy + 5 * u]], 9 * u, p.ink);
    p.stroke([[hx - 10 * u, hy - 4 * u], [hx + 10 * u, hy + 5 * u]], 5.5 * u, "#4aa8f0");
    for (const [dx, dy, r] of [[-26, -18, 5.2], [-18, -30, 4.0], [-32, -5, 3.8], [-22, 6, 3.4]] as const)
      p.dot(hx + dx * u, hy + dy * u, r * u, "#e8f4ff");
  } else if (prop === "cabbageBag") {
    p.poly([[hx - 28 * u, hy + 14 * u], [hx + 28 * u, hy + 14 * u], [hx + 32 * u, hy + 76 * u], [hx - 32 * u, hy + 76 * u]], "#fff7dc", 4.8 * u);
    p.ell(hx, hy + 38 * u, 20 * u, 18 * u, "#6ac450", 3.5 * u);
    p.poly(rrect(hx - 16 * u, hy + 46 * u, hx + 16 * u, hy + 64 * u, 3 * u), "#e03632", 2.5 * u);
    p.stroke([[hx - 16 * u, hy + 14 * u], [hx, hy], [hx + 16 * u, hy + 14 * u]], 4.2 * u);
  } else if (prop === "chalk") {
    p.stroke([[hx, hy], [hx + 20 * u, hy - 10 * u]], 8 * u, p.ink);
    p.stroke([[hx, hy], [hx + 20 * u, hy - 10 * u]], 4.5 * u, WHITE);
  } else if (prop === "sword") {
    p.poly([[hx + 4 * u, hy - 14 * u], [hx + 18 * u, hy - 135 * u], [hx + 4 * u, hy - 165 * u], [hx - 10 * u, hy - 135 * u]], "#d8e0ec", 5 * u);
    p.poly(rrect(hx - 20 * u, hy - 18 * u, hx + 20 * u, hy - 6 * u, 4 * u), "#e8c452", 4.2 * u);
  } else if (prop === "phone") {
    p.poly(rrect(hx - 12 * u, hy - 24 * u, hx + 12 * u, hy + 12 * u, 4 * u), "#2a3040", 4.0 * u);
    p.poly(rrect(hx - 8 * u, hy - 20 * u, hx + 8 * u, hy + 6 * u, 2 * u), "#78d8ff", 0);
  }
};

// ---------------- BUILD PROPORTIONS (calibrated to artstyle_reference_master.jpg!) ----------------
const BUILDS: Record<BuildKind, { rx: number; ry: number; tw: number; th: number; legH: number; armW: number; legW: number }> = {
  heroic: { rx: 94, ry: 112, tw: 96, th: 256, legH: 315, armW: 36, legW: 42 },
  lean: { rx: 90, ry: 112, tw: 92, th: 266, legH: 325, armW: 34, legW: 40 },
  stout: { rx: 98, ry: 108, tw: 116, th: 248, legH: 285, armW: 40, legW: 46 },
  kid: { rx: 96, ry: 102, tw: 76, th: 185, legH: 215, armW: 28, legW: 34 },
  bulky_monster: { rx: 108, ry: 112, tw: 140, th: 274, legH: 295, armW: 52, legW: 56 },
  lanky_curse: { rx: 88, ry: 118, tw: 76, th: 268, legH: 345, armW: 28, legW: 34 },
};

export type RigFrontOpts = {
  phase?: number;
  expr?: RigExpr;
  mode?: "stand" | "walk" | "run" | "sit" | "stomp" | "panic" | "pushup" | "reach" | "leap" | "guard" | "float";
  look?: number;
  blink?: boolean | number;
  talk?: boolean;
  t?: number;
  prop?: RigProp;
  tilt?: number;
  headTilt?: number;
  wind?: number;
  sweat?: boolean;
  light?: number;
  facing?: -1 | 0 | 1;
};

export function drawCharacterFront(p: RigPen, spec: CharacterSpec, opts: RigFrontOpts = {}) {
  const {
    phase = 0, expr = "neutral", mode = "stand", look = 0, blink = false, talk = false, t = 0,
    prop = null, tilt = 0, headTilt = 0, wind = 0.25, sweat = false, facing = 0,
  } = opts;
  const B = BUILDS[spec.build ?? "lean"];
  const lid = blink === true ? 1 : Number(blink) || 0;
  const two = Math.PI * 2, sole = 1005, cx = 320, ol = 9.5, u = (2 * B.rx) / 100;
  const sleeveCol = spec.sleeveColor ?? spec.torsoColor;
  const gloveCol = spec.gloveColor ?? spec.skin;
  const cuffCol = spec.bootCuffColor ?? shadeHex(spec.bootColor, 0.82);
  const defHand: HandPose = spec.defaultHand ?? "ball";

  if (mode === "pushup") {
    const down = 0.5 + 0.5 * Math.sin(two * phase);
    const bodyY = sole - 175 + down * 82;
    p.rot = null;
    p.tube([[195, bodyY + 18], [92, sole - 26]], B.legW * 0.9, spec.pantsColor, ol * 0.9);
    drawAnimeBoot(p, [84, sole - 18], -1, spec.bootColor, cuffCol, B.legW * 0.88, spec.bootStyle, ol * 0.85, rad(-18));
    p.rot = [rad(12 - down * 12), 295, bodyY];
    drawTorsoBody(p, spec, 295, bodyY - 58, bodyY + 58, B.tw * 1.12, ol, true);
    p.rot = null;
    const shP: P2 = [378, bodyY + 14], hdP: P2 = [398, sole - 18], elP: P2 = [355 - down * 48, (shP[1] + hdP[1]) / 2];
    p.tube(curve(shP, elP, hdP), B.armW * 0.95, sleeveCol, ol * 0.9, spec.sleeveBandColor, spec.sleeveStarColor);
    drawAnimeHand(p, hdP[0], hdP[1], B.armW * 0.72, gloveCol, defHand, rad(85), ol * 0.82);
    const hx = 472, hy = bodyY - 38;
    const hp = headContour(hx, hy, B.rx * 0.96, B.ry * 0.96, spec.headShape ?? "angular_mahoraga", true);
    p.poly(hp, spec.skin, ol);
    drawAnimeFaceSide(p, spec, hx, hy, B.rx * 0.96, B.ry * 0.96, expr, lid, talk, t, sweat);
    drawHairAndGear(p, spec, hx, hy, B.rx * 0.96, B.ry * 0.96, true);
    return;
  }

  const bob = mode === "walk" ? 14 * Math.cos(2 * two * phase) : mode === "run" ? 26 * Math.cos(2 * two * phase) : 0;
  const hipY = mode === "sit" ? sole - 88 : mode === "leap" ? sole - B.legH - 90 : sole - B.legH + bob;
  const torsoTop = hipY - B.th;
  const neckY = torsoTop - 16;
  const hc = neckY - B.ry * 0.92;

  // ---- flowing cape strictly BEHIND legs & torso! ----
  const sway = mode === "walk" ? 1.8 * Math.sin(two * phase) : mode === "run" ? 3.2 * Math.sin(two * phase) : 0;
  const A = tilt + sway;
  const tcx = cx + 6 * facing;
  if (spec.capeColor) {
    p.rot = A ? [rad(A), cx, hipY] : null;
    drawCapeBehind(p, spec.capeColor, tcx, neckY, hipY, B.tw, wind, ol, false);
    p.rot = null;
  }

  // ---- clean vertical filled trousers + detailed anime boots ----
  p.rot = null;
  if (mode === "sit") {
    for (const side of [-1, 1]) {
      const h: P2 = [cx + side * 38, hipY - 12], k: P2 = [cx + side * 84, hipY + 26], f: P2 = [cx + side * 106, sole - 26];
      p.tube(curve(h, k, f), B.legW, spec.pantsColor, ol);
      drawAnimeBoot(p, f, side, spec.bootColor, cuffCol, B.legW * 0.92, spec.bootStyle, ol * 0.9);
    }
  } else if (mode === "stomp") {
    const up = (1 - clamp01(phase)) * 155;
    p.tube([[cx - 42, hipY - 10], [cx - 46, sole - 24]], B.legW, spec.pantsColor, ol);
    drawAnimeBoot(p, [cx - 46, sole - 24], -1, spec.bootColor, cuffCol, B.legW * 0.94, spec.bootStyle, ol * 0.9);
    const rx = cx + 52, ry = sole - 24 - up;
    p.tube(curve([cx + 42, hipY - 10], [cx + 78, (hipY + ry) / 2 - up * 0.16], [rx, ry]), B.legW, spec.pantsColor, ol);
    drawAnimeBoot(p, [rx, ry], 1, spec.bootColor, cuffCol, B.legW * 0.94, spec.bootStyle, ol * 0.9);
  } else if (mode === "leap") {
    const lPts: [P2, P2, P2, number][] = [
      [[cx - 38, hipY - 10], [cx - 92, hipY + 95], [cx - 108, hipY + 195], -1],
      [[cx + 38, hipY - 10], [cx + 102, hipY + 75], [cx + 58, hipY + 170], 1],
    ];
    for (const [h, k, f, side] of lPts) {
      p.tube(curve(h, k, f), B.legW, spec.pantsColor, ol);
      drawAnimeBoot(p, f, side, spec.bootColor, cuffCol, B.legW * 0.94, spec.bootStyle, ol * 0.9, rad(side * 12));
    }
  } else {
    const liftH = mode === "run" ? 95 : mode === "walk" ? 54 : 0;
    for (const [side, ph] of [[-1, 0], [1, 0.5]] as const) {
      const up = Math.max(0, Math.sin(two * (phase + ph))) * liftH;
      const hx = cx + side * 42, fx = cx + side * 44, fy = sole - 24 - up;
      const kx = (hx + fx) / 2 + side * (3 + up * 0.16), ky = (hipY + fy) / 2 - up * 0.08;
      p.tube(curve([hx, hipY - 10], [kx, ky], [fx, fy]), B.legW, spec.pantsColor, ol);
      drawAnimeBoot(p, [fx, fy], side, spec.bootColor, cuffCol, B.legW * 0.94, spec.bootStyle, ol * 0.9);
    }
  }

  // ---- upper body ----
  p.rot = A ? [rad(A), cx, hipY] : null;
  const sh = (side: number): P2 => [tcx + side * (B.tw * 1.04), torsoTop + 34];
  const hang = (side: number, fwd: number): [P2, P2, P2] => {
    const S = sh(side);
    // Gentle outward curved tube sleeves matching artstyle_reference_master.jpg!
    return [S, [S[0] + side * 56, S[1] + 102], [S[0] + side * (102 - fwd * 14), S[1] + 226 - Math.abs(fwd) * 16]];
  };
  const sw = mode === "walk" || mode === "run" ? Math.sin(two * phase) : 0;
  type ArmD = { pts: [P2, P2, P2]; front: boolean; pose: HandPose; fistScale?: number };
  const arms: ArmD[] = [];

  if (mode === "panic") {
    for (const side of [-1, 1]) {
      const S = sh(side);
      arms.push({ pts: [S, [tcx + side * (B.tw * 1.65), S[1] + 12], [tcx + side * (B.rx * 1.12), hc + 18]], front: true, pose: defHand });
    }
  } else if (mode === "reach") {
    const SL = sh(-1);
    arms.push({ pts: [SL, [SL[0] - 90, SL[1] + 10], [SL[0] - 188, SL[1] - 6]], front: true, pose: defHand });
    arms.push({ pts: hang(1, 0), front: false, pose: defHand });
  } else if (mode === "guard") {
    for (const side of [-1, 1]) {
      const S = sh(side);
      arms.push({ pts: [S, [tcx + side * (B.tw * 1.18), S[1] + 75], [tcx + side * 38, S[1] + 24]], front: true, pose: "fist" });
    }
  } else if (mode === "sit" && prop === "controller") {
    for (const side of [-1, 1]) {
      const S = sh(side);
      arms.push({ pts: [S, [tcx + side * (B.tw * 1.15), S[1] + 92], [tcx + side * 34, S[1] + 110]], front: true, pose: "ball" });
    }
  } else if (Array.isArray(prop) && prop[0] === "punch") {
    const k = clamp01(prop[1]);
    arms.push({ pts: hang(-1, -0.4), front: false, pose: "fist" });
    const S = sh(1);
    const E = lerp2([S[0] + 68, S[1] + 38], [S[0] + 95, S[1] + 8], k);
    const Hd = lerp2([S[0] + 38, S[1] + 68], [S[0] + 205, S[1] - 12], k);
    arms.push({ pts: [S, E, Hd], front: true, pose: "fist", fistScale: 1 + 0.52 * k });
  } else if (prop === "doorknob" || prop === "toothbrush" || prop === "toothbrushBroken" || prop === "chalk" || prop === "sword" || prop === "phone") {
    arms.push({ pts: hang(-1, 0), front: false, pose: defHand });
    const S = sh(1);
    const hy = prop === "toothbrush" ? hc + 32 : S[1] + 44;
    arms.push({ pts: [S, [S[0] + 62, S[1] + 86], [S[0] + 88, hy]], front: true, pose: defHand });
  } else if (prop === "cabbageBag") {
    arms.push({ pts: hang(-1, 0), front: false, pose: defHand });
    const S = sh(1);
    arms.push({ pts: [S, [S[0] + 48, S[1] + 102], [S[0] + 76, S[1] + 200]], front: true, pose: defHand });
  } else if (mode === "leap") {
    for (const side of [-1, 1]) {
      const S = sh(side);
      arms.push({ pts: [S, [S[0] + side * 66, S[1] - 28], [S[0] + side * 124, S[1] - 96]], front: false, pose: "fist" });
    }
  } else {
    arms.push({ pts: hang(-1, -sw), front: false, pose: defHand });
    arms.push({ pts: hang(1, sw), front: false, pose: defHand });
  }

  const renderArm = (a: ArmD) => {
    const cPts = curve(a.pts[0], a.pts[1], a.pts[2], 14);
    p.tube(cPts, B.armW, sleeveCol, ol, spec.sleeveBandColor, spec.sleeveStarColor);
    const [ex, ey] = a.pts[1], [hx, hy] = a.pts[2];
    const ang = Math.atan2(hy - ey, hx - ex);
    drawAnimeHand(p, hx, hy, B.armW * 0.72 * (a.fistScale ?? 1), gloveCol, a.pose, ang, ol * 0.82);
  };

  for (const a of arms) if (!a.front) renderArm(a);
  drawTorsoBody(p, spec, tcx, torsoTop, hipY, B.tw, ol, false);

  for (const a of arms) if (a.front) {
    renderArm(a);
    drawHeldProp(p, prop, a.pts[2][0], a.pts[2][1], u);
  }
  if (prop === "controller") {
    const cx2 = tcx, cy2 = torsoTop + 145;
    p.poly(rrect(cx2 - 44, cy2 - 18, cx2 + 44, cy2 + 18, 12), "#343b4c", 6);
    p.dot(cx2 - 22, cy2, 7, "#88c0d0");
    p.dot(cx2 + 20, cy2 - 5, 5.5, "#e04440");
    p.dot(cx2 + 28, cy2 + 5, 5.5, "#f5d328");
  }

  // ---- back hair + neck + ears + crisp flat-cel anime head ----
  const Ah = A + headTilt;
  const [cpx, cpy] = rotAbout([cx, neckY], rad(A), [cx, hipY]);
  p.rot = Ah ? [rad(Ah), cx, neckY, cpx - cx, cpy - neckY] : null;
  drawBackHair(p, spec, cx, hc, B.rx, B.ry, ol * 0.92);
  // Clean trapezoidal neck
  p.poly([[cx - 24, neckY - 22], [cx + 24, neckY - 22], [cx + 28, neckY + 26], [cx - 28, neckY + 26]], mulHex(spec.skin, SH_SKIN), ol * 0.88);
  if (spec.ears !== "none") {
    for (const side of [-1, 1]) {
      const ex = cx + side * (B.rx * 0.94), ey = hc + 8;
      if (spec.ears === "pointed") p.poly([[ex - side * 8, ey - 18], [ex + side * 34, ey - 24], [ex + side * 4, ey + 18]], spec.skin, ol * 0.85);
      else p.ell(ex, ey, 16, 20, spec.skin, ol * 0.88);
    }
  }
  const hp = headContour(cx, hc, B.rx, B.ry, spec.headShape ?? "angular_mahoraga", false);
  p.poly(hp, spec.skin, 0);
  p.clip(hp, () => {
    if (spec.powerEffect === "serious_shadow" && (expr === "intense" || expr === "serious" || expr === "shout")) {
      const u2 = (2 * B.rx) / 100;
      p.poly([[cx - B.rx, hc - B.ry * 0.42], [cx + B.rx, hc - B.ry * 0.42], [cx + B.rx, hc + 2 * u2], [cx - B.rx, hc + 2 * u2]], "rgba(24,16,32,0.20)", 0);
      for (let i = -5; i <= 5; i++) p.stroke([[cx + i * 11 * u2, hc - B.ry * 0.36], [cx + i * 11 * u2, hc - 2 * u2]], 2.2 * u2, "rgba(24,16,32,0.38)");
    }
  });
  p.poly(hp, null, ol);
  drawAnimeFaceFront(p, spec, cx, hc, B.rx, B.ry, expr, facing, look, lid, talk, t, sweat);
  drawHairAndGear(p, spec, cx, hc, B.rx, B.ry, false);
  p.rot = null;
}

// ---------------- true side-profile with planted 2-bone IK stride ----------------
export type RigSideOpts = {
  phase?: number;
  expr?: RigExpr;
  mode?: "stand" | "walk" | "sprint" | "panicSprint" | "punch" | "charge";
  blink?: boolean | number;
  talk?: boolean;
  t?: number;
  pose?: number;
  stride?: number;
  wind?: number;
  sweat?: boolean;
  light?: number;
};

export function drawCharacterSide(p: RigPen, spec: CharacterSpec, opts: RigSideOpts = {}) {
  const {
    phase = 0, expr = "neutral", mode = "walk", blink = false, talk = false, t = 0,
    pose = 0, stride = 1, wind = 0.35, sweat = false,
  } = opts;
  const B = BUILDS[spec.build ?? "lean"];
  const lid = blink === true ? 1 : Number(blink) || 0;
  const two = Math.PI * 2, sole = 1005, ankY = sole - 22, cx = 320, ol = 9.5;
  const sleeveCol = spec.sleeveColor ?? spec.torsoColor;
  const gloveCol = spec.gloveColor ?? spec.skin;
  const cuffCol = spec.bootCuffColor ?? shadeHex(spec.bootColor, 0.82);
  const defHand: HandPose = spec.defaultHand ?? "ball";

  const legLen = B.legH - 12, l1 = legLen * 0.5, l2 = legLen * 0.5;
  type LegP = { ank: P2; pitch: number; near: boolean };
  const legs: LegP[] = [];
  let hipY = ankY - legLen * 0.99, lean = 0, nearFwd = 0;

  if (mode === "walk" || mode === "sprint" || mode === "panicSprint") {
    const fast = mode === "sprint" || mode === "panicSprint";
    const S = (fast ? 390 : 290) * stride, liftH = fast ? 115 : 54;
    const st = (ph: number) => {
      const c = (((phase + ph) % 1) + 1) % 1;
      if (c < 0.5) { const s = c / 0.5; return { x: S / 2 - S * s, h: 0, stance: true, s }; }
      const s = (c - 0.5) / 0.5;
      return { x: -S / 2 + S * s - (S / Math.PI) * Math.sin(2 * Math.PI * s), h: liftH * Math.sin(Math.PI * s), stance: false, s };
    };
    const nL = st(0), fL = st(0.5), stance = nL.stance ? nL : fL;
    const Leff = legLen * (1 - 0.04 * Math.sin(Math.PI * stance.s));
    hipY = ankY - Math.sqrt(Math.max(1, Leff * Leff - Math.min(stance.x * stance.x, Leff * Leff * 0.52)));
    for (const [L, near] of [[fL, false], [nL, true]] as const)
      legs.push({ ank: [cx + L.x, ankY - L.h], pitch: L.stance ? 0 : rad(34 * Math.sin(Math.PI * L.s) * (1 - 1.5 * L.s)), near });
    lean = (fast ? 16 : 4) + 3 * Math.cos(2 * two * phase);
    nearFwd = nL.x / (S / 2);
  } else if (mode === "punch") {
    hipY = ankY - legLen * 0.90;
    legs.push({ ank: [cx - legLen * 0.40, ankY], pitch: rad(-6), near: false }, { ank: [cx + legLen * 0.34, ankY], pitch: 0, near: true });
    lean = -8 + 25 * clamp01(pose);
  } else {
    legs.push({ ank: [cx - 12, ankY], pitch: 0, near: false }, { ank: [cx + 12, ankY], pitch: 0, near: true });
  }

  const torsoTop = hipY - B.th, neckY = torsoTop - 16, hc = neckY - B.ry * 0.90;
  // Cape behind legs in side profile too!
  if (spec.capeColor) {
    p.rot = lean ? [rad(lean), cx, hipY] : null;
    drawCapeBehind(p, spec.capeColor, cx, neckY, hipY, B.tw * 0.82, wind + (mode === "sprint" || mode === "panicSprint" ? 1.8 : 0), ol, true);
    p.rot = null;
  }

  for (const L of legs) {
    const hipP: P2 = [cx + (L.near ? 0 : -10), hipY - 8];
    const knee = ik2(hipP, L.ank, l1, l2);
    const pCol = L.near ? spec.pantsColor : shadeHex(spec.pantsColor, 0.80);
    const bCol = L.near ? spec.bootColor : shadeHex(spec.bootColor, 0.80);
    p.tube([hipP, knee, L.ank], B.legW * 0.96, pCol, ol);
    drawAnimeBoot(p, L.ank, 1, bCol, cuffCol, B.legW * 0.92, spec.bootStyle, ol * 0.9, L.pitch);
  }

  p.rot = lean ? [rad(lean), cx, hipY] : null;
  const S: P2 = [cx + 6, torsoTop + 36], aLen = 205;
  const swingArm = (ang: number): [P2, P2, P2] => {
    const e: P2 = [S[0] + Math.sin(ang) * aLen * 0.52, S[1] + Math.cos(ang) * aLen * 0.52];
    const a2 = ang + rad(32) * Math.sign(ang || 1);
    return [S, e, [e[0] + Math.sin(a2) * aLen * 0.48, e[1] + Math.cos(a2) * aLen * 0.48]];
  };

  let near: [P2, P2, P2], far: [P2, P2, P2] | null, handPose: HandPose = defHand, fistScale = 1;
  if (mode === "punch") {
    const k = clamp01(pose);
    near = [S, lerp2([S[0] - 62, S[1] + 54], [S[0] + 108, S[1] + 6], k), lerp2([S[0] - 96, S[1] + 22], [S[0] + 224, S[1] - 8], k)];
    far = [S, [S[0] - 32, S[1] + 66], [S[0] - 64, S[1] + 38]];
    handPose = "fist";
    fistScale = 1 + 0.5 * k;
  } else if (mode === "panicSprint") {
    const w = Math.sin(two * phase * 2);
    near = [S, [S[0] + 46, S[1] - 48 + w * 26], [S[0] + 84, S[1] - 108 - w * 32]];
    far = [S, [S[0] - 34, S[1] - 44 - w * 26], [S[0] - 66, S[1] - 98 + w * 32]];
  } else {
    const amp = mode === "sprint" ? 56 : 32;
    near = swingArm(rad(-amp) * nearFwd);
    far = mode !== "stand" ? swingArm(rad(amp) * nearFwd) : null;
    handPose = mode === "sprint" ? "fist" : defHand;
  }

  if (far) {
    p.tube(curve(far[0], far[1], far[2], 12), B.armW * 0.92, shadeHex(sleeveCol, 0.80), ol * 0.9);
    drawAnimeHand(p, far[2][0], far[2][1], B.armW * 0.68, shadeHex(gloveCol, 0.80), handPose, Math.atan2(far[2][1] - far[1][1], far[2][0] - far[1][0]), ol * 0.78);
  }
  drawTorsoBody(p, spec, cx, torsoTop, hipY, B.tw * 0.78, ol, true);
  p.tube(curve(near[0], near[1], near[2], 12), B.armW, sleeveCol, ol, spec.sleeveBandColor, spec.sleeveStarColor);
  drawAnimeHand(p, near[2][0], near[2][1], B.armW * 0.72 * fistScale, gloveCol, handPose, Math.atan2(near[2][1] - near[1][1], near[2][0] - near[1][0]), ol * 0.82);

  p.poly([[cx - 20, neckY - 20], [cx + 22, neckY - 20], [cx + 24, neckY + 26], [cx - 22, neckY + 26]], mulHex(spec.skin, SH_SKIN), ol * 0.88);
  const hx = cx + 8;
  const hp = headContour(hx, hc, B.rx * 0.96, B.ry, spec.headShape ?? "angular_mahoraga", true);
  p.poly(hp, spec.skin, ol);
  if (spec.ears !== "none") p.ell(hx - 14, hc + 10, 14, 20, spec.skin, ol * 0.85);
  drawAnimeFaceSide(p, spec, hx, hc, B.rx * 0.96, B.ry, expr, lid, talk, t, sweat);
  drawHairAndGear(p, spec, hx, hc, B.rx * 0.96, B.ry, true);
  p.rot = null;
}

// ---------------- pooled multi-character & FX staging ----------------
type PoolEntry = { cv: HTMLCanvasElement; tex: THREE.CanvasTexture; w: number; h: number };
export type PoolReq = { key: string; w: number; h: number; k: number; draw: (p: RigPen) => void; tex?: THREE.CanvasTexture };

const makeEntry = (w: number, h: number): PoolEntry => {
  const cv = document.createElement("canvas");
  cv.width = w; cv.height = h;
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  return { cv, tex, w, h };
};

export class CanvasPool {
  private live = new Map<string, PoolEntry>();
  private free: PoolEntry[] = [];
  private reqs: PoolReq[] = [];
  req(key: string, w: number, h: number, k: number, draw: (p: RigPen) => void) {
    const r: PoolReq = { key: `${w}x${h}|${key}`, w, h, k, draw };
    this.reqs.push(r);
    return r;
  }
  flush() {
    const want = new Map<string, PoolReq[]>();
    for (const r of this.reqs) { const l = want.get(r.key); if (l) l.push(r); else want.set(r.key, [r]); }
    for (const [key, e] of this.live) if (!want.has(key)) { this.live.delete(key); this.free.push(e); }
    for (const [key, rs] of want) {
      let e = this.live.get(key);
      if (!e) {
        const r = rs[0], i = this.free.findIndex((x) => x.w === r.w && x.h === r.h);
        e = i >= 0 ? this.free.splice(i, 1)[0] : makeEntry(r.w, r.h);
        const g = e.cv.getContext("2d")!;
        g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, e.w, e.h); g.setTransform(r.k, 0, 0, r.k, 0, 0);
        r.draw(new RigPen(g));
        e.tex.needsUpdate = true;
        this.live.set(key, e);
      }
      for (const r of rs) r.tex = e.tex;
    }
    this.reqs = [];
  }
}

const blankTex = (() => { const c = document.createElement("canvas"); c.width = c.height = 2; return new THREE.CanvasTexture(c); })();
export const RIG_SU = 0.00208;
const RIG_BODY = (() => { const g = new THREE.PlaneGeometry(640 * RIG_SU, 1040 * RIG_SU); g.translate(0, (1005 - 520) * RIG_SU, 0); return g; })();
const FX_CARD = new THREE.PlaneGeometry(1, 1);

export class PooledActor {
  mesh: THREE.Mesh; mat: THREE.MeshLambertMaterial; dmat: THREE.MeshDepthMaterial; r: PoolReq | null = null;
  constructor(parent: THREE.Object3D) {
    this.mat = cardShade(new THREE.MeshLambertMaterial({ map: blankTex, alphaTest: 0.5, side: THREE.DoubleSide }));
    this.mat.alphaToCoverage = false;
    this.dmat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: blankTex, alphaTest: 0.5, side: THREE.DoubleSide });
    this.mesh = new THREE.Mesh(RIG_BODY, this.mat);
    this.mesh.customDepthMaterial = this.dmat;
    this.mesh.onBeforeRender = (r) => { const rt = r.getRenderTarget(); CARD_K.uPx.value = (rt ? rt.height : r.domElement.height) / 1920; };
    this.mesh.castShadow = false; this.mesh.receiveShadow = true; this.mesh.visible = false;
    this.mesh.rotation.order = "YXZ"; this.mesh.renderOrder = 1; this.mesh.layers.set(NOINK);
    parent.add(this.mesh);
  }
  bind() { const t = this.r?.tex; if (t) { this.mat.map = t; this.dmat.map = t; } }
}

export class PooledFx {
  mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; soft: THREE.MeshBasicMaterial; blob: THREE.MeshBasicMaterial; r: PoolReq | null = null;
  constructor(parent: THREE.Object3D) {
    this.mat = new THREE.MeshBasicMaterial({ map: blankTex, alphaTest: 0.5, side: THREE.DoubleSide });
    this.mat.alphaToCoverage = false;
    this.soft = new THREE.MeshBasicMaterial({ map: blankTex, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    this.blob = blobMaterial(blankTex);
    this.mesh = new THREE.Mesh(FX_CARD, this.mat);
    this.mesh.visible = false; this.mesh.layers.set(NOINK);
    parent.add(this.mesh);
  }
  use(soft: boolean) { this.mesh.material = soft ? this.soft : this.mat; }
  bind() {
    const t = this.r?.tex;
    if (!t) return;
    if (this.r!.key.includes("|blob|")) {
      if (t.generateMipmaps) { t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; t.needsUpdate = true; }
      this.blob.map = t; this.mesh.material = this.blob; this.mesh.renderOrder = 0.5;
    } else {
      this.mat.map = t; this.soft.map = t; this.mesh.renderOrder = 0.8;
    }
  }
}

export type RigPlace = {
  spec: CharacterSpec;
  x: number; y: number; z: number;
  side?: boolean; mirror?: boolean; scale?: number; yaw?: number; roll?: number;
  front?: RigFrontOpts; sideOpts?: RigSideOpts;
  shadow?: boolean;
};

export type RigFxPlace = {
  key: string; cw: number; ch: number; draw: (p: RigPen) => void;
  x: number; y: number; z: number; w: number; h: number; flat?: boolean; rot?: number; soft?: boolean;
};

const fxContactShadow = (p: RigPen, col: string) => {
  const g = p.g; g.fillStyle = WHITE; g.fillRect(0, 0, 128, 128);
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [r, k] of [[0, 0], [0.34, 0.04], [0.55, 0.25], [0.75, 0.65], [1, 1]] as const) gr.addColorStop(r, mixHex(col, WHITE, k));
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
};
const fxTailShadow = (p: RigPen, col: string) => {
  const g = p.g; g.fillStyle = WHITE; g.fillRect(0, 0, 128, 256);
  g.save(); g.filter = "blur(9px)";
  const lg = g.createLinearGradient(0, 205, 0, 22);
  lg.addColorStop(0, mixHex(col, WHITE, 0.1)); lg.addColorStop(0.55, mixHex(col, WHITE, 0.35)); lg.addColorStop(1, mixHex(col, WHITE, 0.9));
  g.fillStyle = lg;
  g.beginPath(); g.moveTo(38, 205); g.bezierCurveTo(34, 120, 44, 48, 64, 28); g.bezierCurveTo(84, 48, 94, 120, 90, 205); g.closePath(); g.fill();
  g.restore();
};

const tierOf = (d: number): [number, number, number] =>
  d < 3.4 ? [1280, 2080, 2.0] : d < 6.8 ? [960, 1560, 1.5] : d < 16 ? [512, 832, 0.8] : [320, 520, 0.5];
const fkey = (o: object) => JSON.stringify(o, (_k, v) => (typeof v === "number" ? qVal(v) : v));

export class VoidmetricStage {
  private pool = new CanvasPool();
  private actors: PooledActor[] = [];
  private fxs: PooledFx[] = [];
  private frustum = new THREE.Frustum();
  private m4 = new THREE.Matrix4();
  private v = new THREE.Vector3();
  private sph = new THREE.Sphere();
  private right = new THREE.Vector3();

  constructor(private parent: THREE.Object3D) {}
  private actor(i: number) { while (this.actors.length <= i) this.actors.push(new PooledActor(this.parent)); return this.actors[i]; }
  private fx(i: number) { while (this.fxs.length <= i) this.fxs.push(new PooledFx(this.parent)); return this.fxs[i]; }

  render(places: RigPlace[], extraFx: RigFxPlace[], cam: THREE.PerspectiveCamera, sunDir: THREE.Vector3, actorShadow = false) {
    this.frustum.setFromProjectionMatrix(this.m4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    this.right.setFromMatrixColumn(cam.matrixWorld, 0);
    const fxAll: RigFxPlace[] = [...extraFx];

    let ai = 0;
    const usedA: PooledActor[] = [];
    for (const p of places) {
      const sc = p.scale ?? 1;
      if (!this.frustum.intersectsSphere(this.sph.set(this.v.set(p.x, p.y + 1.1 * sc, p.z), 3.6))) continue;
      const d = cam.position.distanceTo(this.v.set(p.x, p.y + 1.15 * sc, p.z)) / sc;
      const [w, h, k] = tierOf(d);
      const mir = !!(p.side && p.mirror);
      const sx = sunDir.dot(this.right) * (mir ? -1 : 1), sy = -sunDir.y;
      const light = Math.round(Math.atan2(sy, sx) / (Math.PI / 4)) * (Math.PI / 4);
      const a = this.actor(ai++);
      if (p.side) {
        const so: RigSideOpts = { ...(p.sideOpts ?? {}), light };
        a.r = this.pool.req(`S|${p.spec.id}|${fkey(so)}`, w, h, k, (pen) => drawCharacterSide(pen, p.spec, so));
      } else {
        const fo: RigFrontOpts = { ...(p.front ?? {}), light };
        a.r = this.pool.req(`F|${p.spec.id}|${fkey(fo)}`, w, h, k, (pen) => drawCharacterFront(pen, p.spec, fo));
      }
      a.mesh.visible = true;
      a.mesh.position.set(p.x, p.y, p.z);
      a.mesh.rotation.set(0, p.yaw ?? Math.atan2(cam.position.x - p.x, cam.position.z - p.z), p.roll ?? 0);
      a.mesh.scale.set(mir ? -sc : sc, sc, sc);
      a.mesh.castShadow = actorShadow;
      usedA.push(a);

      if (p.shadow !== false) {
        const hl = Math.hypot(sunDir.x, sunDir.z) || 1, ox = -sunDir.x / hl, oz = -sunDir.z / hl, rot = Math.atan2(-ox, -oz);
        const airFade = clamp(1 - Math.max(0, p.y) * 0.45, 0.35, 1);
        fxAll.push({ key: "blob|contact", cw: 128, ch: 128, draw: (pen) => fxContactShadow(pen, "#2f2c4a"), x: p.x + ox * 0.03 * sc, y: 0.022, z: p.z + oz * 0.03 * sc, w: 0.64 * sc * airFade, h: 0.46 * sc * airFade, flat: true, rot });
        if (!actorShadow && p.y < 0.45) {
          const el = Math.asin(clamp(sunDir.y, 0.14, 0.99));
          const len = clamp(1.55 / Math.tan(el), 0.55, 2.2) * sc, th = len + 0.52 * sc;
          fxAll.push({ key: "blob|tail", cw: 128, ch: 256, draw: (pen) => fxTailShadow(pen, "#5e5c82"), x: p.x + ox * 0.28 * th, y: 0.018, z: p.z + oz * 0.28 * th, w: 0.72 * sc, h: th, flat: true, rot });
        }
      }
    }
    for (let i = ai; i < this.actors.length; i++) this.actors[i].mesh.visible = false;

    let fi = 0;
    const usedF: PooledFx[] = [];
    for (const fx of fxAll) {
      if (!this.frustum.intersectsSphere(this.sph.set(this.v.set(fx.x, fx.y, fx.z), Math.max(fx.w, fx.h) + 1.5))) continue;
      const e = this.fx(fi++);
      e.r = this.pool.req(fx.key, fx.cw, fx.ch, 1, fx.draw);
      e.use(!!fx.soft);
      e.mesh.visible = true;
      e.mesh.position.set(fx.x, fx.y, fx.z);
      if (fx.flat) e.mesh.rotation.set(-Math.PI / 2, 0, fx.rot ?? 0);
      else { e.mesh.quaternion.copy(cam.quaternion); e.mesh.rotateZ(fx.rot ?? 0); }
      e.mesh.scale.set(fx.w, fx.h, 1);
      usedF.push(e);
    }
    for (let i = fi; i < this.fxs.length; i++) this.fxs[i].mesh.visible = false;

    this.pool.flush();
    for (const a of usedA) a.bind();
    for (const e of usedF) e.bind();
  }
}
