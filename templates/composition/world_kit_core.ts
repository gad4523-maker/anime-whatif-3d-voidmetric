// Voidmetric v8.2 — Original Anime Cel-Outlined 3D World Kit (Shinkai / MAPPA / Shonen Worlds!)
// Replaces European storybook cottages with authentic modern Japanese & Shonen Anime 3D architecture:
//   - Flat-roofed Tokyo/Z-City concrete towers & apartment blocks (`addAnimeTower`, `addHouse` upgraded to anime style!)
//   - Sakura cherry-blossom & vivid cel-emerald foliage (`addAnimeTree` / `addVeg`)
//   - Iconic anime street landmarks: utility poles with powerlines (`addUtilityPole`), glowing vending machines (`addVendingMachine`),
//     crimson Shinto Torii shrine gates (`addToriiGate`), and glowing neon vertical anime signs (`addNeonSign`)!
//   - Shinkai/MAPPA anime sky & lighting palettes (`ANIME_LOOKS`: day / sunset / night / domain)
//   - Sleek unlit `NOINK` physical 3D explainer boards (`createExplainerBoard3D`, `createRetroTV3D`, `createStoreSign3D`)!
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { twoTone } from "../bridge/shade";
import { NOINK } from "../bridge/ink";
import {
  brick, rng, ctex, rep, animeFacadeHD, facadeHD, roofHD, stoneHD,
  grassHD, sidewalkHD, cobbleHD, roadHD, planksHD, beamHD, tatamiHD, craterHD,
  animeCloudHD, cloudHD, ANIME_CLOUD_PALS, vendingMachineTex,
} from "./paint3d_core";

export {
  brick, rng, ctex, rep, animeFacadeHD, facadeHD, roofHD, stoneHD,
  grassHD, sidewalkHD, cobbleHD, roadHD, planksHD, beamHD, tatamiHD, craterHD,
  animeCloudHD, cloudHD, ANIME_CLOUD_PALS, vendingMachineTex,
};
export const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

// ---------------- Original Voidmetric Anime Sky & Lighting Presets ----------------
export type AnimeLookPreset = {
  sky: { c: [string, string, string, string, string]; e: [number, number, number, number, number] };
  fog: string;
  fogNear: number;
  fogFar: number;
  sunCol: string;
  sunI: number;
  hemiSky: string;
  hemiGround: string;
  hemiI: number;
  lit: [number, number, number];
  shade: [number, number, number];
  lift: [number, number, number];
  sunDisc: string;
  cloudKey: "day" | "golden" | "night" | "domain";
};

export const ANIME_LOOKS: Record<"anime_day" | "anime_sunset" | "anime_night" | "anime_domain", AnimeLookPreset> = {
  anime_day: {
    // Vivid Makoto Shinkai cobalt-to-cyan anime daylight sky!
    sky: { c: ["#d8f3ff", "#93d8ff", "#4ca8f5", "#277be8", "#1856c8"], e: [0, 6, 16, 32, 60] },
    fog: "#ccebff", fogNear: 38, fogFar: 240,
    sunCol: "#fff8eb", sunI: 2.6, hemiSky: "#d8eeff", hemiGround: "#7482a8", hemiI: 1.05,
    lit: [1.02, 1.01, 0.99], shade: [0.46, 0.52, 0.72], lift: [0.04, 0.05, 0.08],
    sunDisc: "#fff6d6", cloudKey: "day",
  },
  anime_sunset: {
    // Dramatic shonen violet-magenta-gold anime sunset!
    sky: { c: ["#ffc266", "#ff7e66", "#d94f78", "#65388a", "#261c58"], e: [0, 7, 16, 30, 56] },
    fog: "#ffaa76", fogNear: 32, fogFar: 210,
    sunCol: "#ffbc78", sunI: 2.8, hemiSky: "#ffa882", hemiGround: "#48305a", hemiI: 0.92,
    lit: [1.08, 0.88, 0.72], shade: [0.36, 0.28, 0.56], lift: [0.05, 0.03, 0.08],
    sunDisc: "#ffe28a", cloudKey: "golden",
  },
  anime_night: {
    // Shibuya Incident / cyberpunk anime neon midnight!
    sky: { c: ["#34286b", "#221c52", "#15143b", "#0d0f2b", "#07081a"], e: [0, 8, 18, 34, 60] },
    fog: "#252054", fogNear: 28, fogFar: 185,
    sunCol: "#8cb8ff", sunI: 1.7, hemiSky: "#4c5c9c", hemiGround: "#1c1636", hemiI: 0.88,
    lit: [0.78, 0.86, 1.12], shade: [0.22, 0.24, 0.44], lift: [0.03, 0.04, 0.08],
    sunDisc: "#d2e4ff", cloudKey: "night",
  },
  anime_domain: {
    // High-contrast crimson/void shonen boss battle realm!
    sky: { c: ["#ff5e6c", "#b8244a", "#5c1438", "#280b26", "#100516"], e: [0, 8, 18, 34, 60] },
    fog: "#a42848", fogNear: 26, fogFar: 175,
    sunCol: "#ff9e82", sunI: 2.5, hemiSky: "#ff6678", hemiGround: "#2e1026", hemiI: 0.90,
    lit: [1.10, 0.76, 0.74], shade: [0.28, 0.16, 0.34], lift: [0.05, 0.02, 0.04],
    sunDisc: "#ffd8a8", cloudKey: "domain",
  },
};

// ---------------- shared cached two-tone materials ----------------
const mats = new Map<string, THREE.Material>();
export const lam = (key: string, make: () => THREE.MeshLambertMaterialParameters) => {
  let m = mats.get(key) as THREE.MeshLambertMaterial | undefined;
  if (!m) {
    m = twoTone(new THREE.MeshLambertMaterial(make()));
    mats.set(key, m);
  }
  return m;
};

const f32 = (a: THREE.BufferAttribute | THREE.InterleavedBufferAttribute) => {
  const out = new Float32Array(a.count * a.itemSize);
  for (let i = 0; i < a.count; i++) for (let k = 0; k < a.itemSize; k++) out[i * a.itemSize + k] = a.getComponent(i, k);
  return new THREE.Float32BufferAttribute(out, a.itemSize);
};

export const quad = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, u1 = 1, v1 = 1, u0 = 0, v0 = 0) => {
  const g = new THREE.BufferGeometry();
  const n = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(d, a)).normalize();
  g.setAttribute("position", new THREE.Float32BufferAttribute([a, b, c, a, c, d].flatMap((v) => [v.x, v.y, v.z]), 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute([0, 1, 2, 3, 4, 5].flatMap(() => [n.x, n.y, n.z]), 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute([u0, v0, u1, v0, u1, v1, u0, v0, u1, v1, u0, v1], 2));
  return g;
};

export const tri = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) => {
  const g = new THREE.BufferGeometry();
  const n = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a)).normalize();
  g.setAttribute("position", new THREE.Float32BufferAttribute([a, b, c].flatMap((v) => [v.x, v.y, v.z]), 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute([0, 1, 2].flatMap(() => [n.x, n.y, n.z]), 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, 1, 0, 0.5, 1], 2));
  return g;
};

export const boxGeo = (min: THREE.Vector3, max: THREE.Vector3, tile = 0, bottom = false) => {
  const [x0, y0, z0] = [min.x, min.y, min.z], [x1, y1, z1] = [max.x, max.y, max.z];
  const t = (a: number) => (tile ? a / tile : 1);
  const w = x1 - x0, h = y1 - y0, d = z1 - z0;
  const faces = [
    quad(V(x0, y0, z1), V(x1, y0, z1), V(x1, y1, z1), V(x0, y1, z1), t(w), t(h)),
    quad(V(x1, y0, z0), V(x0, y0, z0), V(x0, y1, z0), V(x1, y1, z0), t(w), t(h)),
    quad(V(x0, y0, z0), V(x0, y0, z1), V(x0, y1, z1), V(x0, y1, z0), t(d), t(h)),
    quad(V(x1, y0, z1), V(x1, y0, z0), V(x1, y1, z0), V(x1, y1, z1), t(d), t(h)),
    quad(V(x0, y1, z1), V(x1, y1, z1), V(x1, y1, z0), V(x0, y1, z0), t(w), t(d)),
  ];
  if (bottom) faces.push(quad(V(x0, y0, z0), V(x1, y0, z0), V(x1, y0, z1), V(x0, y0, z1), t(w), t(d)));
  return mergeGeometries(faces, false);
};

export const quadUp = (x0: number, x1: number, z0: number, z1: number, u: number, v: number, y = 0) => {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute([x0, y, z1, x1, y, z1, x1, y, z0, x0, y, z1, x1, y, z0, x0, y, z0], 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, u, 0, u, v, 0, 0, u, v, 0, v], 2));
  return g;
};

export class Batch {
  private g = new Map<THREE.Material, THREE.BufferGeometry[]>();
  add(geo: THREE.BufferGeometry, mat: THREE.Material, m?: THREE.Matrix4) {
    const src = geo.index ? geo.toNonIndexed() : geo;
    const x = new THREE.BufferGeometry();
    x.setAttribute("position", f32(src.attributes.position));
    if (src.attributes.normal) x.setAttribute("normal", f32(src.attributes.normal)); else x.computeVertexNormals();
    x.setAttribute("uv", src.attributes.uv ? f32(src.attributes.uv) : new THREE.Float32BufferAttribute(new Float32Array(src.attributes.position.count * 2), 2));
    if (m) x.applyMatrix4(m);
    const l = this.g.get(mat);
    if (l) l.push(x); else this.g.set(mat, [x]);
  }
  build(parent: THREE.Object3D, cast = true) {
    for (const [mat, list] of this.g) {
      const mesh = new THREE.Mesh(mergeGeometries(list, false), mat);
      mesh.castShadow = cast; mesh.receiveShadow = true; mesh.matrixAutoUpdate = false;
      parent.add(mesh);
    }
    this.g.clear();
  }
}

// ---------------- Anime Foliage: Sakura Cherry Blossoms, Vivid Cel Emerald & Shrine Cypress ----------------
const FOLIAGE_PALS: Record<"sakura" | "emerald" | "pine", [string, string, string]> = {
  sakura: ["#ffb8d2", "#ff94bc", "#d86b9a"],
  emerald: ["#62d458", "#42b846", "#277d3e"],
  pine: ["#3b8a62", "#286e4e", "#194a38"],
};
const animeLeafTex = (kind: "sakura" | "emerald" | "pine") => ctex("vmALeaf_" + kind, 256, 128, (g, r) => {
  const [top, mid, bot] = FOLIAGE_PALS[kind];
  // Crisp 3-band anime cel canopy gradient + clean blossom/leaf highlights
  g.fillStyle = top; g.fillRect(0, 0, 256, 44);
  g.fillStyle = mid; g.fillRect(0, 44, 256, 46);
  g.fillStyle = bot; g.fillRect(0, 90, 256, 38);
  for (let k = 0; k < 56; k++) {
    const x = r() * 256, y = 8 + r() * 110, rad = 4 + r() * 8;
    g.fillStyle = y < 56 ? "rgba(255,255,255,0.34)" : "rgba(20,16,38,0.16)";
    g.beginPath(); g.arc(x, y, rad, 0, Math.PI * 2); g.fill();
  }
});
const animeLeafMat = (kind: "sakura" | "emerald" | "pine") => lam("vmALeaf_" + kind, () => ({ map: animeLeafTex(kind) }));
const barkMat = () => lam("vmABark", () => ({ color: "#6a483c" }));
const lobeGeo = new THREE.SphereGeometry(1, 16, 12);
const trunkGeo = new THREE.CylinderGeometry(0.55, 0.95, 1, 10, 1, true).translate(0, 0.5, 0);
const yawQ = (a: number) => new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), a);

export const addAnimeTree = (b: Batch, kind: "sakura" | "emerald" | "pine" | "bush", x: number, y: number, z: number, h: number, seed: number) => {
  const r = rng(Math.abs(Math.floor(seed)) % 200000 + 7), U = (a: number, c: number) => a + (c - a) * r();
  const leaf = animeLeafMat(kind === "bush" ? "emerald" : kind), yaw = r() * 6.28;
  const put = (px: number, py: number, pz: number, rad: number, sy = 0.78) =>
    b.add(lobeGeo, leaf, new THREE.Matrix4().compose(V(x + px, y + py, z + pz), yawQ(r() * 6.28), V(rad, rad * sy, rad)));
  const trunk = (th: number, tr: number) =>
    b.add(trunkGeo, barkMat(), new THREE.Matrix4().compose(V(x, y - 0.1, z), yawQ(yaw), V(tr, th + 0.1, tr)));

  if (kind === "bush") {
    put(0, 0.42 * h, 0, 0.48 * h, 0.75);
    for (let i = 0; i < 3; i++) { const a = yaw + (i * 6.28) / 3; put(Math.cos(a) * 0.36 * h, 0.30 * h, Math.sin(a) * 0.36 * h, 0.34 * h, 0.75); }
    return;
  }
  if (kind === "pine") {
    trunk(0.24 * h, 0.05 * h);
    for (let i = 0; i < 4; i++) put(0, (0.34 + i * 0.18) * h, 0, (0.28 - i * 0.055) * h, 0.62);
    return;
  }
  // Wide sweeping anime sakura / cel-emerald canopy (wider & layered, NOT medieval lollipop sphere!)
  trunk(0.46 * h, 0.055 * h);
  const cy = 0.64 * h;
  put(0, cy + 0.06 * h, 0, 0.28 * h, 0.72);
  for (let i = 0; i < 5; i++) {
    const a = yaw + (i * 6.28) / 5 + U(-0.22, 0.22);
    put(Math.cos(a) * 0.26 * h, cy - 0.04 * h + U(-0.04, 0.05) * h, Math.sin(a) * 0.26 * h, U(0.19, 0.25) * h, 0.68);
  }
};

// Backwards-compatible alias
export const addVeg = (b: Batch, kind: "round" | "fat" | "bush", x: number, y: number, z: number, h: number, seed: number) =>
  addAnimeTree(b, kind === "bush" ? "bush" : kind === "fat" ? "sakura" : "emerald", x, y, z, h, seed);

// ---------------- Modern Japanese / Anime Concrete Apartment Blocks & City Towers ----------------
const ANIME_BLDGS = [
  { wall: "#e8ecf4", trim: "#c5cde0", glass: "#58b2f2", litGlass: "#ffe384", balcony: true },
  { wall: "#dce4f0", trim: "#b4bfd6", glass: "#4ca0e8", litGlass: "#ffd670", balcony: true },
  { wall: "#f2ece2", trim: "#d4cbbd", glass: "#64bef5", litGlass: "#ffe99e", balcony: true },
  { wall: "#c8d0e0", trim: "#9ea8be", glass: "#4292dc", litGlass: "#98e8ff", balcony: false },
  { wall: "#e2d6cc", trim: "#bfb0a4", glass: "#5eb0ea", litGlass: "#ffe07d", balcony: true },
];
const concRoofM = () => lam("vmAConcRoof", () => ({ map: roofHD("#96a0b4") }));
const parapetM = () => lam("vmAParapet", () => ({ map: stoneHD("vmAParaStone") }));
const metalDarkM = () => lam("vmAMetalDark", () => ({ color: "#2d3344" }));
const tankBlueM = () => lam("vmATankBlue", () => ({ color: "#4e92b8" }));

export const addAnimeTower = (
  b: Batch,
  x: number,
  z: number,
  yaw: number,
  w: number,
  d: number,
  h: number,
  si: number,
  y = 0,
  night = false,
) => {
  const st = { ...ANIME_BLDGS[si % ANIME_BLDGS.length], night };
  const m = new THREE.Matrix4().makeRotationY(yaw).setPosition(x, y, z);
  const front = lam(`vmATf${si}_${w}_${h}_${night ? 1 : 0}`, () => ({ map: animeFacadeHD(`f${si}_${w}_${h}`, w, h, st) }));
  const side = lam(`vmATs${si}_${h}_${night ? 1 : 0}`, () => ({ map: animeFacadeHD(`s${si}_${h}`, d, h, { ...st, balcony: false }) }));
  const hw = w / 2, hd = d / 2;

  b.add(quad(V(-hw, 0, hd), V(hw, 0, hd), V(hw, h, hd), V(-hw, h, hd)), front, m);
  b.add(quad(V(hw, 0, -hd), V(-hw, 0, -hd), V(-hw, h, -hd), V(hw, h, -hd)), side, m);
  b.add(quad(V(-hw, 0, -hd), V(-hw, 0, hd), V(-hw, h, hd), V(-hw, h, -hd)), side, m);
  b.add(quad(V(hw, 0, hd), V(hw, 0, -hd), V(hw, h, -hd), V(hw, h, hd)), side, m);
  // Flat Japanese concrete rooftop + raised perimeter parapet walls + rooftop access penthouse + water tank!
  b.add(quad(V(-hw, h, hd), V(hw, h, hd), V(hw, h, -hd), V(-hw, h, -hd), w / 4, d / 4), concRoofM(), m);
  b.add(boxGeo(V(-hw - 0.08, h, hd - 0.25), V(hw + 0.08, h + 0.72, hd + 0.08), 2), parapetM(), m);
  b.add(boxGeo(V(-hw - 0.08, h, -hd - 0.08), V(hw + 0.08, h + 0.72, -hd + 0.25), 2), parapetM(), m);
  b.add(boxGeo(V(-hw - 0.08, h, -hd), V(-hw + 0.25, h + 0.72, hd), 2), parapetM(), m);
  b.add(boxGeo(V(hw - 0.25, h, -hd), V(hw + 0.08, h + 0.72, hd), 2), parapetM(), m);
  // Concrete ground-floor plinth
  b.add(boxGeo(V(-hw - 0.08, -0.05, -hd - 0.08), V(hw + 0.08, 0.35, hd + 0.08), 2), parapetM(), m);
  // Rooftop stair penthouse & iconic anime rooftop water tank!
  const px = (si % 2 ? 1 : -1) * hw * 0.36;
  b.add(boxGeo(V(px - 1.1, h, -hd * 0.3 - 1.0), V(px + 1.1, h + 2.1, -hd * 0.3 + 1.0), 2), parapetM(), m);
  b.add(new THREE.CylinderGeometry(0.65, 0.65, 1.35, 12), tankBlueM(), m.clone().multiply(new THREE.Matrix4().makeTranslation(-px * 0.9, h + 1.1, -hd * 0.25)));
};

// Upgrade legacy `addHouse` callers automatically to clean anime concrete towers/blocks!
export const addHouse = (b: Batch, x: number, z: number, yaw: number, w: number, d: number, h: number, si: number, y = 0) =>
  addAnimeTower(b, x, z, yaw, w, d, h, si, y, false);

// ---------------- Iconic Japanese Anime Landmarks (Utility Poles, Vending Machines, Torii Gate, Neon Signs!) ----------------
/** Concrete Japanese utility pole with steel cross-arms & transformers (instant anime street silhouette!). */
export const addUtilityPole = (b: Batch, x: number, y: number, z: number, h = 7.4, yaw = 0) => {
  const m = new THREE.Matrix4().makeRotationY(yaw).setPosition(x, y, z);
  const poleM = lam("vmAPoleConc", () => ({ color: "#c2c6d2" }));
  b.add(new THREE.CylinderGeometry(0.11, 0.16, h, 10).translate(0, h / 2, 0), poleM, m);
  b.add(boxGeo(V(-1.15, h - 0.65, -0.08), V(1.15, h - 0.50, 0.08)), metalDarkM(), m);
  b.add(boxGeo(V(-0.92, h - 1.35, -0.07), V(0.92, h - 1.22, 0.07)), metalDarkM(), m);
  b.add(new THREE.CylinderGeometry(0.24, 0.24, 0.68, 10), lam("vmATransf", () => ({ color: "#768096" })), m.clone().multiply(new THREE.Matrix4().makeTranslation(0.32, h - 1.95, 0)));
};

/** Iconic crimson Shinto Torii Shrine Gate (perfect for JJK, Demon Slayer, Bleach, supernatural What-Ifs!). */
export const addToriiGate = (b: Batch, x: number, y: number, z: number, scale = 1.0, yaw = 0) => {
  const m = new THREE.Matrix4().compose(V(x, y, z), yawQ(yaw), V(scale, scale, scale));
  const redM = lam("vmToriiRed", () => ({ color: "#d62e2e" }));
  const capM = lam("vmToriiCap", () => ({ color: "#1c1a24" }));
  for (const s of [-1.75, 1.75]) {
    b.add(new THREE.CylinderGeometry(0.22, 0.26, 4.4, 12).translate(0, 2.2, 0), redM, m.clone().multiply(new THREE.Matrix4().makeTranslation(s, 0, 0)));
    b.add(new THREE.CylinderGeometry(0.30, 0.34, 0.55, 12).translate(0, 0.27, 0), capM, m.clone().multiply(new THREE.Matrix4().makeTranslation(s, 0, 0)));
  }
  b.add(boxGeo(V(-2.55, 3.55, -0.18), V(2.55, 3.85, 0.18)), redM, m); // nuki lower beam
  b.add(boxGeo(V(-2.95, 4.35, -0.26), V(2.95, 4.72, 0.26)), redM, m); // kasagi top beam
  b.add(boxGeo(V(-3.12, 4.72, -0.32), V(3.12, 4.92, 0.32)), capM, m); // black top cap
  b.add(boxGeo(V(-0.34, 3.82, -0.22), V(0.34, 4.42, 0.22)), capM, m); // center tablet
};

/** Glowing Japanese anime vending machine on the sidewalk (unlit NOINK front panel!). */
export function createVendingMachine3D(): THREE.Group {
  const g = new THREE.Group();
  const bodyM = lam("vmVendBody", () => ({ color: "#e6eaf2" }));
  const box = new THREE.Mesh(new THREE.BoxGeometry(1.05, 1.95, 0.72), bodyM);
  box.position.set(0, 0.975, 0); box.castShadow = true; box.receiveShadow = true;
  const front = new THREE.Mesh(
    new THREE.PlaneGeometry(0.98, 1.88),
    new THREE.MeshBasicMaterial({ map: vendingMachineTex(), color: 0xf6f6f6 }),
  );
  front.position.set(0, 0.975, 0.37);
  front.layers.set(NOINK);
  g.add(box, front);
  return g;
}

/** Glowing vertical anime neon signboard for Shibuya / city scenes (HDR color > 1.0 -> crisp BloomEffect glow!). */
export function createAnimeNeonSign3D(text: string, bgHex = "#ff2e6e", textHex = "#fff8d6", w = 0.85, h = 2.6): THREE.Mesh {
  const tex = ctex(`vmNeon_${text}_${bgHex}`, 160, 480, (g) => {
    g.fillStyle = bgHex; g.fillRect(0, 0, 160, 480);
    g.strokeStyle = "#ffffff"; g.lineWidth = 10; g.strokeRect(10, 10, 140, 460);
    g.fillStyle = textHex; g.font = "900 44px 'Arial Black', sans-serif"; g.textAlign = "center";
    const chars = text.toUpperCase().split("").slice(0, 7);
    chars.forEach((ch, i) => g.fillText(ch, 80, 78 + i * 56));
  });
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color(1.8, 1.8, 1.8), side: THREE.DoubleSide }),
  );
  m.layers.set(NOINK);
  return m;
}

// ---------------- Unlit NOINK Physical 3D In-World Anime Explainer Boards ----------------
export function createExplainerBoard3D(
  widthM: number,
  heightM: number,
  tex: THREE.Texture,
  standHeightM = 1.65,
): { group: THREE.Group; faceMat: THREE.MeshBasicMaterial } {
  const group = new THREE.Group();
  const frameM = lam("vmAnimeBoardFrame", () => ({ color: "#2d3344" }));
  const faceMat = new THREE.MeshBasicMaterial({ map: tex, color: 0xf4f4f4 });
  const face = new THREE.Mesh(new THREE.PlaneGeometry(widthM, heightM), faceMat);
  face.position.set(0, standHeightM, 0.06); face.layers.set(NOINK);
  const back = new THREE.Mesh(new THREE.BoxGeometry(widthM + 0.12, heightM + 0.12, 0.10), frameM);
  back.position.set(0, standHeightM, 0); back.castShadow = true; back.receiveShadow = true;
  group.add(face, back);
  for (const s of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.10, standHeightM + heightM * 0.45, 0.10), frameM);
    leg.position.set(s * widthM * 0.40, (standHeightM + heightM * 0.45) * 0.5, -0.05);
    leg.castShadow = true; group.add(leg);
  }
  return { group, faceMat };
}

export function createRetroTV3D(
  screenW: number,
  screenH: number,
  tex: THREE.Texture,
  centerY = 1.54,
): { group: THREE.Group; screenMat: THREE.MeshBasicMaterial } {
  const group = new THREE.Group();
  const tvCaseM = lam("vmAnimeMonitorCase", () => ({ color: "#2a2f40" }));
  const tvAntM = lam("vmAnimeAnt", () => ({ color: "#8e98ae" }));
  const screenMat = new THREE.MeshBasicMaterial({ map: tex, color: 0xf6f6f6 });
  const box = new THREE.Mesh(new THREE.BoxGeometry(screenW + 0.24, screenH + 0.24, 0.72), tvCaseM);
  box.position.set(0, centerY, -0.36); box.castShadow = true; box.receiveShadow = true;
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(screenW, screenH), screenMat);
  scr.position.set(0, centerY, 0.02); scr.layers.set(NOINK);
  for (const s of [-1, 1]) {
    const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.65, 8), tvAntM);
    ant.position.set(s * 0.28, centerY + screenH * 0.5 + 0.34, -0.30); ant.rotation.z = -s * 0.42;
    group.add(ant);
  }
  group.add(box, scr);
  return { group, screenMat };
}

export function createStoreSign3D(widthM: number, heightM: number, tex: THREE.Texture): { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial } {
  const mat = new THREE.MeshBasicMaterial({ map: tex, color: 0xf6f6f6 });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(widthM, heightM), mat);
  mesh.layers.set(NOINK);
  return { mesh, mat };
}
