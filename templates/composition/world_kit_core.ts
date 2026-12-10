// Voidmetric v5.0 — Reusable Hand-Painted 3D World Kit & Unlit NOINK In-World Explainer Boards!
// Eliminates flat untextured grey/brown boxes forever: provides `Batch` geometry merging, twoTone `lam()` materials,
// HD painted townhouses with 3D architectural relief (`addHouse`), smooth multi-lobe cartoon trees/bushes (`addVeg`),
// painted anime roads/tatami/craters, and physical unlit `NOINK` 3D explainer boards (`createExplainerBoard3D`,
// `createRetroTV3D`, `createStoreSign3D`) so side-sun lighting NEVER turns diagrams grey-blue!
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { twoTone } from "../bridge/shade";
import { NOINK } from "../bridge/ink";
import { brick, rng, ctex, rep, facadeHD, roofHD, stoneHD, grassHD, cobbleHD, planksHD, beamHD, cloudHD } from "./paint3d_core";

export { brick, rng, ctex, rep, facadeHD, roofHD, stoneHD, grassHD, cobbleHD, planksHD, beamHD, cloudHD };
export const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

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

// ---------------- painted anime floor & terrain textures ----------------
export const tatamiHD = () => ctex("vmTatamiHD", 512, 512, (g) => {
  g.fillStyle = "#c9be7e"; g.fillRect(0, 0, 512, 512);
  g.fillStyle = "rgba(120,108,52,0.12)";
  for (let y = 0; y < 512; y += 6) g.fillRect(0, y, 512, 2);
  g.strokeStyle = "#3c543e"; g.lineWidth = 18;
  g.strokeRect(9, 9, 238, 494); g.strokeRect(265, 9, 238, 494);
});

export const roadHD = () => ctex("vmRoadHD", 512, 512, (g, r) => {
  g.fillStyle = "#8a8d96"; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 650; i++) {
    g.fillStyle = r() < 0.5 ? "rgba(255,255,255,0.06)" : "rgba(35,38,48,0.08)";
    g.fillRect(r() * 512, r() * 512, 4 + r() * 8, 3 + r() * 6);
  }
  g.fillStyle = "#f2cf5c"; g.fillRect(28, 242, 180, 28); g.fillRect(280, 242, 180, 28);
});

export const craterHD = () => ctex("vmCraterHD", 512, 512, (g, r) => {
  g.fillStyle = "#b89f82"; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 120; i++) {
    g.fillStyle = r() < 0.5 ? "rgba(105,78,56,0.16)" : "rgba(235,216,188,0.14)";
    g.beginPath(); g.ellipse(r() * 512, r() * 512, 10 + r() * 34, 8 + r() * 24, r() * 3, 0, 7); g.fill();
  }
  g.strokeStyle = "rgba(70,50,38,0.28)"; g.lineWidth = 4;
  for (let i = 0; i < 14; i++) {
    let x = r() * 512, y = r() * 512;
    g.beginPath(); g.moveTo(x, y);
    for (let k = 0; k < 4; k++) { x += (r() - 0.5) * 90; y += (r() - 0.5) * 90; g.lineTo(x, y); }
    g.stroke();
  }
});

// ---------------- smooth cartoon vegetation ----------------
const LEAF = ["#5aa83c", "#4c9a37", "#69b545", "#55a243", "#3f8f3c"];
const leafTex = (i: number) => ctex("vmLeafHD" + i, 256, 128, (g, r) => {
  const base = new THREE.Color(LEAF[i]), top = base.clone().offsetHSL(0.012, 0.03, 0.08), bot = base.clone().offsetHSL(-0.015, 0.0, -0.08);
  const gr = g.createLinearGradient(0, 0, 0, 128);
  gr.addColorStop(0, "#" + top.getHexString()); gr.addColorStop(0.42, "#" + base.getHexString()); gr.addColorStop(1, "#" + bot.getHexString());
  g.fillStyle = gr; g.fillRect(0, 0, 256, 128);
  for (let k = 0; k < 46; k++) {
    const x = r() * 256, y = 10 + r() * 108, rad = 5 + r() * 9, light = y < 64 ? r() < 0.7 : r() < 0.25;
    for (const ox of [-256, 0, 256]) {
      g.strokeStyle = light ? "rgba(225,255,170,0.22)" : "rgba(20,70,30,0.2)"; g.lineWidth = 2.5; g.lineCap = "round";
      g.beginPath(); g.arc(x + ox, y + rad * 0.6, rad, Math.PI * 1.15, Math.PI * 1.85); g.stroke();
    }
  }
});
const leafMat = (i: number) => lam("vmLeafHD" + i, () => ({ map: leafTex(i) }));
const barkMat = () => lam("vmBarkHD", () => ({ color: "#8f5d3b" }));
const lobeGeo = new THREE.SphereGeometry(1, 16, 12);
const trunkGeo = new THREE.CylinderGeometry(0.6, 1, 1, 10, 1, true).translate(0, 0.5, 0);
const yawQ = (a: number) => new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), a);

export const addVeg = (b: Batch, kind: "round" | "fat" | "bush", x: number, y: number, z: number, h: number, seed: number) => {
  const r = rng(Math.abs(Math.floor(seed)) % 200000 + 7), U = (a: number, c: number) => a + (c - a) * r();
  const leaf = leafMat(Math.floor(r() * 4)), yaw = r() * 6.28;
  const put = (px: number, py: number, pz: number, rad: number, sy = 0.9) =>
    b.add(lobeGeo, leaf, new THREE.Matrix4().compose(V(x + px, y + py, z + pz), yawQ(r() * 6.28), V(rad, rad * sy, rad)));
  const trunk = (th: number, tr: number) =>
    b.add(trunkGeo, barkMat(), new THREE.Matrix4().compose(V(x, y - 0.1, z), yawQ(yaw), V(tr, th + 0.1, tr)));
  if (kind === "bush") {
    put(0, 0.45 * h, 0, 0.48 * h);
    for (let i = 0; i < 3; i++) { const a = yaw + (i * 6.28) / 3; put(Math.cos(a) * 0.38 * h, 0.32 * h, Math.sin(a) * 0.38 * h, 0.34 * h); }
    return;
  }
  const f = kind === "fat";
  trunk((f ? 0.4 : 0.48) * h, 0.055 * h);
  const cy = (f ? 0.58 : 0.64) * h;
  put(0, cy, 0, (f ? 0.29 : 0.26) * h);
  const n = f ? 5 : 4;
  for (let i = 0; i < n; i++) {
    const a = yaw + (i * 6.28) / n + U(-0.3, 0.3), dd = (f ? 0.22 : 0.18) * h;
    put(Math.cos(a) * dd, cy - 0.05 * h + U(-0.04, 0.04) * h, Math.sin(a) * dd, U(0.17, 0.22) * h);
  }
  put(U(-0.04, 0.04) * h, cy + 0.16 * h, U(-0.04, 0.04) * h, 0.18 * h);
};

// ---------------- painted 3D relief townhouses ----------------
type HouseStyle = { wall: string; shutter: string; roof: string; timber?: boolean; brick?: boolean };
const HOUSE_STYLES: HouseStyle[] = [
  { wall: "#ecdab2", shutter: "#3f6fb5", roof: "#d27a62" },
  { wall: "#d8a95f", shutter: "#2f6a43", roof: "#b8644f" },
  { wall: "#c47a5c", shutter: "#2f5f6a", roof: "#8f97a8" },
  { wall: "#efdcb8", shutter: "#2f5f6a", roof: "#c9775a", timber: true },
  { wall: "#ddbd78", shutter: "#5a3b2a", roof: "#d27a62" },
  { wall: "#cc9a6c", shutter: "#3f6fb5", roof: "#8e7aa0" },
  { wall: "#e2c49a", shutter: "#8c3b4a", roof: "#c9775a" },
  { wall: "#e3d2b8", shutter: "#2f6a43", roof: "#8f97a8", brick: true },
];
const roofMat = (col: string) => lam("vmRoof" + col, () => ({ map: roofHD(col, col === "#8f97a8"), side: THREE.DoubleSide }));
const trimM = () => lam("vmTrimStone", () => ({ color: "#efe3c8" }));
const plinthM = () => lam("vmPlinthHD", () => ({ map: stoneHD("vmCopeHD") }));

export const addHouse = (b: Batch, x: number, z: number, yaw: number, w: number, d: number, h: number, si: number, y = 0) => {
  const st = HOUSE_STYLES[si % HOUSE_STYLES.length];
  const m = new THREE.Matrix4().makeRotationY(yaw).setPosition(x, y, z);
  const front = lam(`vmHf${si}_${w}_${h}`, () => ({ map: facadeHD(`vmHf${si}_${w}_${h}`, w, h, { ...st, door: true }) }));
  const side = lam(`vmHs${si}_${h}`, () => ({ map: facadeHD(`vmHs${si}_${h}`, 8, h, st) }));
  const wall = lam("vmWall" + st.wall, () => ({ color: st.brick ? "#c8643f" : st.wall }));
  const hw = w / 2, hd = d / 2, rh = d * 0.36, o = 0.32;
  b.add(quad(V(-hw, 0, hd), V(hw, 0, hd), V(hw, h, hd), V(-hw, h, hd)), front, m);
  b.add(quad(V(hw, 0, -hd), V(-hw, 0, -hd), V(-hw, h, -hd), V(hw, h, -hd)), side, m);
  b.add(quad(V(-hw, 0, -hd), V(-hw, 0, hd), V(-hw, h, hd), V(-hw, h, -hd)), side, m);
  b.add(quad(V(hw, 0, hd), V(hw, 0, -hd), V(hw, h, -hd), V(hw, h, hd)), side, m);
  b.add(tri(V(-hw, h, -hd), V(-hw, h, hd), V(-hw, h + rh, 0)), wall, m);
  b.add(tri(V(hw, h, hd), V(hw, h, -hd), V(hw, h + rh, 0)), wall, m);
  const ru = (w + 2 * o) / 4, rv = Math.hypot(hd + o, rh) / 4, rm = roofMat(st.roof);
  b.add(quad(V(-hw - o, h - 0.22, hd + o), V(hw + o, h - 0.22, hd + o), V(hw + o, h + rh, 0), V(-hw - o, h + rh, 0), ru, rv), rm, m);
  b.add(quad(V(hw + o, h - 0.22, -hd - o), V(-hw - o, h - 0.22, -hd - o), V(-hw - o, h + rh, 0), V(hw + o, h + rh, 0), ru, rv), rm, m);
  b.add(boxGeo(V(-hw - 0.08, -0.05, -hd - 0.08), V(hw + 0.08, 0.45, hd + 0.08), 2), plinthM(), m);
  b.add(boxGeo(V(-hw - 0.14, h - 0.45, -hd - 0.16), V(hw + 0.14, h - 0.20, hd + 0.16), 2), trimM(), m);
  const cx = hw * 0.42 * (si % 2 ? 1 : -1);
  b.add(boxGeo(V(cx - 0.4, h + rh * 0.25, -hd * 0.35 - 0.4), V(cx + 0.4, h + rh + 1.0, -hd * 0.35 + 0.4), 2), lam("vmChim", () => ({ map: rep(brick(), 1, 1) })), m);
};

// ---------------- unlit NOINK physical 3D in-world explainer boards (linusscales Format 2!) ----------------
/** Physical 3D wooden easel / chalkboard with an unlit `NOINK` painted canvas face (never greyed out by side sun!). */
export function createExplainerBoard3D(
  widthM: number,
  heightM: number,
  tex: THREE.Texture,
  standHeightM = 1.65,
): { group: THREE.Group; faceMat: THREE.MeshBasicMaterial } {
  const group = new THREE.Group();
  const woodM = lam("vmWoodHD", () => ({ map: beamHD() }));
  const faceMat = new THREE.MeshBasicMaterial({ map: tex, color: 0xf0f0f0 });
  const face = new THREE.Mesh(new THREE.PlaneGeometry(widthM, heightM), faceMat);
  face.position.set(0, standHeightM, 0.06);
  face.layers.set(NOINK);
  const back = new THREE.Mesh(new THREE.BoxGeometry(widthM + 0.10, heightM + 0.10, 0.10), woodM);
  back.position.set(0, standHeightM, 0);
  back.castShadow = true; back.receiveShadow = true;
  group.add(face, back);
  for (const s of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.11, standHeightM + heightM * 0.45, 0.11), woodM);
    leg.position.set(s * widthM * 0.40, (standHeightM + heightM * 0.45) * 0.5, -0.05);
    leg.castShadow = true;
    group.add(leg);
  }
  return { group, faceMat };
}

/** Physical 3D Retro CRT TV with wooden cabinet, bunny ears & unlit `NOINK` screen! */
export function createRetroTV3D(
  screenW: number,
  screenH: number,
  tex: THREE.Texture,
  centerY = 1.54,
): { group: THREE.Group; screenMat: THREE.MeshBasicMaterial } {
  const group = new THREE.Group();
  const tvCaseM = lam("vmTvCase", () => ({ color: "#6d4834" }));
  const tvAntM = lam("vmTvAnt", () => ({ color: "#7f8896" }));
  const screenMat = new THREE.MeshBasicMaterial({ map: tex, color: 0xf4f4f4 });
  const box = new THREE.Mesh(new THREE.BoxGeometry(screenW + 0.24, screenH + 0.24, 0.85), tvCaseM);
  box.position.set(0, centerY, -0.42);
  box.castShadow = true; box.receiveShadow = true;
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(screenW, screenH), screenMat);
  scr.position.set(0, centerY, 0.02);
  scr.layers.set(NOINK);
  for (const s of [-1, 1]) {
    const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.72, 8), tvAntM);
    ant.position.set(s * 0.28, centerY + screenH * 0.5 + 0.36, -0.35);
    ant.rotation.z = -s * 0.45;
    group.add(ant);
  }
  group.add(box, scr);
  return { group, screenMat };
}

/** Physical unlit `NOINK` storefront sign / street banner board! */
export function createStoreSign3D(widthM: number, heightM: number, tex: THREE.Texture): { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial } {
  const mat = new THREE.MeshBasicMaterial({ map: tex, color: 0xf4f4f4 });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(widthM, heightM), mat);
  mesh.layers.set(NOINK);
  return { mesh, mat };
}
