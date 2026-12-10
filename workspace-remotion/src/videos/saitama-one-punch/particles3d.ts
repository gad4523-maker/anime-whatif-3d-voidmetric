// Voidmetric v5.2 Deterministic `three.quarks` Shuriken GPU Particle, Procedural Flipbook & Trail Engine (MIT)
// Zero hardcoded VFX presets — build sparks, elongated blade clash needles, petals, multi-frame cel smoke/fire
// flipbooks (`FrameOverLife` + `uTileCount/vTileCount`), bouncing debris (`ApplyCollision`), or wispy ribbons
// purely from numeric parameters, wrapped with Mulberry32 deterministic seeding (`--concurrency=4` safe!).
import * as THREE from "three";
import {
  ApplyCollision,
  ApplyForce,
  BatchedRenderer,
  Bezier,
  CircleEmitter,
  ColorOverLife,
  ColorRange,
  ConeEmitter,
  ConstantValue,
  DonutEmitter,
  FrameOverLife,
  Gradient,
  IntervalValue,
  OrbitOverLife,
  ParticleSystem,
  PiecewiseBezier,
  PointEmitter,
  RenderMode,
  RotationOverLife,
  SizeOverLife,
  SphereEmitter,
  Vector3 as QVec3,
  Vector4 as QVec4,
  WidthOverLength,
  type Behavior,
  type Particle,
} from "three.quarks";
import { NOINK } from "../bridge/ink";
import { getGlowSpriteTex } from "./vfx3d";

export type QuarksSpriteStyle =
  | "glow"
  | "star"
  | "toon"
  | "spark_needle"
  | "petal"
  | "cel_smoke_flipbook"
  | "cel_fire_flipbook";

export type QuarksEmitterConfig = {
  shape?: "cone" | "sphere" | "donut" | "point" | "circle";
  /** Radius for cone/sphere/donut/circle emitters (default `0.35`). */
  radius?: number;
  /** Cone angle in radians (default `0.55`). */
  angle?: number;
  /** Donut tube radius (default `0.12`). */
  donutRadius?: number;
  /** Local emitter position offset. */
  position?: [number, number, number];
  /** Local emitter Euler rotation in radians. */
  rotation?: [number, number, number];
  /** Quarks render mode: `"billboard"`, `"stretched"`, `"trail"`, `"mesh"`, `"horizontal"`, `"vertical"`. */
  renderMode?: "billboard" | "stretched" | "trail" | "mesh" | "horizontal" | "vertical";
  /** Speed stretch factor when `renderMode === "stretched"` (default `0.32`). */
  speedFactor?: number;
  /** Trail ribbon length when `renderMode === "trail"` (default `12`). */
  trailLength?: number;
  /** Automatically taper trail ribbon width from head to tail (`WidthOverLength`, default `true` on trail mode). */
  taperTrail?: boolean;
  /** Optional 3D BufferGeometry when `renderMode === "mesh"` (e.g. Octahedron/Yutapon cube shard). */
  instancingGeometry?: THREE.BufferGeometry;
  /**
   * Built-in procedural sprite or 4x4 animated flipbook atlas:
   * `"glow"` | `"star"` | `"toon"` | `"spark_needle"` | `"petal"` | `"cel_smoke_flipbook"` | `"cel_fire_flipbook"`.
   */
  spriteStyle?: QuarksSpriteStyle;
  /** Optional custom atlas grid `[cols, rows]` when supplying your own sprite-sheet `texture`. */
  atlasGrid?: [number, number];
  /** Blend between flipbook frames smoothly over lifetime (`blendTiles`, default `false` for crisp cel hold). */
  blendTiles?: boolean;
  /** Dark ink color for `"toon"`, `"cel_smoke_flipbook"`, or `"cel_fire_flipbook"` (default `#0e081a`). */
  toonInkColor?: THREE.ColorRepresentation;
  /** Primary & secondary particle colors. */
  colorA?: THREE.ColorRepresentation;
  colorB?: THREE.ColorRepresentation;
  /** Fade-out tail / ink tint color at end of life. */
  colorEnd?: THREE.ColorRepresentation;
  /** HDR emission multiplier for additive bloom sparks/fire (`default 1.0`, try `1.6..2.4` for sharp bloom!). */
  hdrBoost?: number;
  /** Particle lifetime `[min, max]` seconds (default `[0.45, 0.95]`). */
  lifeRange?: [number, number];
  /** Initial speed `[min, max]` m/s (default `[2.0, 5.5]`). */
  speedRange?: [number, number];
  /** Initial size `[min, max]` meters (default `[0.06, 0.16]`). */
  sizeRange?: [number, number];
  /** Spin angular velocity range `[min, max]` rad/s (`RotationOverLife`). */
  spinRange?: [number, number];
  /** Swirl/vortex orbit speed around Y axis rad/s (`OrbitOverLife`). */
  orbitSpeed?: number;
  /** Seeded particle-local turbulence `{ freq, power }`. */
  turbulence?: { freq?: number; power?: number };
  /** Continuous particles emitted per second (default `45`; set `0` for pure burst). */
  rate?: number;
  /** Optional one-shot burst count at emitter `t = 0`. */
  burstCount?: number;
  /** Optional timed multi-burst schedule in local emitter seconds (`[{ time: 0.4, count: 36 }, ...]`). */
  bursts?: Array<{ time: number; count: number; interval?: number }>;
  /** Gravity / force vector `[fx, fy, fz]` (default `[0, -4.5, 0]`). */
  force?: [number, number, number];
  /** Optional floor bounce plane Y (`ApplyCollision`) so sparks/chunks ricochet physically off `floorY`! */
  floorBounceY?: number;
  /** Bounce restitution `[0..1]` when `floorBounceY` is set (default `0.45`). */
  bounce?: number;
  /** Additive HDR bloom blending (default `true`; auto `false` for `"toon"` & `"cel_smoke_flipbook"`). */
  additive?: boolean;
  /** Loop continuously (default `true`; set `false` for one-shot impact bursts). */
  looping?: boolean;
  /** Duration in seconds (default `3.0`). */
  duration?: number;
  /** World-space trails so moving emitters leave curving ribbons (default `true`). */
  worldSpace?: boolean;
  /** Custom sprite texture or flipbook atlas (overrides `spriteStyle`). */
  texture?: THREE.Texture;
};

export type DeterministicQuarksRig = {
  root: THREE.Group;
  batchRenderer: BatchedRenderer;
  systems: ParticleSystem[];
  /** Deterministically step or seek the entire GPU particle rig to exact frame `f` (100% `--concurrency=4` safe!). */
  setFrame: (f: number, fps?: number) => void;
  bakeThrough: (lastFrame: number, fps?: number) => void;
  dispose: () => void;
};

const _customSpriteCache = new Map<string, THREE.CanvasTexture>();

function seededTurbulence(freq: number, power: number): Behavior {
  const offsets = new WeakMap<Particle, {phase: number; last: QVec3}>();
  return {
    type: "VoidmetricTurbulence",
    initialize(p) { offsets.set(p, {phase: Math.random() * Math.PI * 2, last: new QVec3()}); },
    update(p) {
      const state = offsets.get(p);
      if (!state) return;
      const t = p.age * freq * Math.PI * 2;
      const a = state.phase;
      const sample = (phase: number) => (Math.sin(t + phase) * 0.6 + Math.sin(t * 1.71 + phase * 1.3) * 0.4) * power;
      p.position.sub(state.last);
      state.last.set(sample(a), sample(a + 2.1), sample(a + 4.2));
      p.position.add(state.last);
    },
    frameUpdate() {},
    reset() {},
    clone: () => seededTurbulence(freq, power),
    toJSON: () => ({type: "VoidmetricTurbulence", freq, power}),
  };
}

/** Crisp 4-point needle anime star sparkle / blade glint texture (`getAnimeStarTex`). */
export function getAnimeStarTex(color: THREE.ColorRepresentation = "#ffffff"): THREE.CanvasTexture {
  const c = new THREE.Color(color);
  const key = `star:${c.getHexString()}`;
  const cached = _customSpriteCache.get(key);
  if (cached) return cached;
  const cv = document.createElement("canvas");
  cv.width = cv.height = 256;
  const ctx = cv.getContext("2d")!;
  const cx = 128, cy = 128;
  const rgb = `${Math.round(c.r * 255)},${Math.round(c.g * 255)},${Math.round(c.b * 255)}`;

  const halo = ctx.createRadialGradient(cx, cy, 2, cx, cy, 78);
  halo.addColorStop(0.0, "rgba(255,255,255,0.95)");
  halo.addColorStop(0.22, `rgba(${rgb},0.65)`);
  halo.addColorStop(1.0, `rgba(${rgb},0)`);
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, 256, 256);

  const drawSpike = (rx: number, ry: number, fill: string) => {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.moveTo(cx, cy - ry);
    ctx.quadraticCurveTo(cx + rx * 0.14, cy - ry * 0.14, cx + rx, cy);
    ctx.quadraticCurveTo(cx + rx * 0.14, cy + ry * 0.14, cx, cy + ry);
    ctx.quadraticCurveTo(cx - rx * 0.14, cy + ry * 0.14, cx - rx, cy);
    ctx.quadraticCurveTo(cx - rx * 0.14, cy - ry * 0.14, cx, cy - ry);
    ctx.closePath();
    ctx.fill();
  };
  drawSpike(120, 118, `rgba(${rgb},0.85)`);
  drawSpike(94, 92, "#ffffff");

  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  _customSpriteCache.set(key, t);
  return t;
}

/** Hard-edged ink-rimmed anime cel puff / smoke / spirit splat sprite (`getToonCellTex`). */
export function getToonCellTex(
  color: THREE.ColorRepresentation = "#f4f6ff",
  inkColor: THREE.ColorRepresentation = "#120a1f"
): THREE.CanvasTexture {
  const c = new THREE.Color(color);
  const ink = new THREE.Color(inkColor);
  const key = `toon:${c.getHexString()}:${ink.getHexString()}`;
  const cached = _customSpriteCache.get(key);
  if (cached) return cached;
  const cv = document.createElement("canvas");
  cv.width = cv.height = 256;
  const ctx = cv.getContext("2d")!;
  const lobes: [number, number, number][] = [
    [128, 128, 72],
    [86, 118, 48],
    [168, 122, 46],
    [124, 84, 48],
    [122, 166, 44],
  ];
  ctx.fillStyle = `#${ink.getHexString()}`;
  for (const [x, y, r] of lobes) {
    ctx.beginPath();
    ctx.arc(x, y, r + 9, 0, Math.PI * 2);
    ctx.fill();
  }
  const sh = c.clone().multiplyScalar(0.76);
  ctx.fillStyle = `#${sh.getHexString()}`;
  for (const [x, y, r] of lobes) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = `#${c.getHexString()}`;
  for (const [x, y, r] of lobes) {
    ctx.beginPath();
    ctx.arc(x - 6, y - 8, r * 0.86, 0, Math.PI * 2);
    ctx.fill();
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  _customSpriteCache.set(key, t);
  return t;
}

/** Razor-sharp anime impact spark needle texture (`getSparkNeedleTex`) — far crisper than round dots on blade clashes! */
export function getSparkNeedleTex(color: THREE.ColorRepresentation = "#ffd866"): THREE.CanvasTexture {
  const c = new THREE.Color(color);
  const key = `needle:${c.getHexString()}`;
  const cached = _customSpriteCache.get(key);
  if (cached) return cached;
  const cv = document.createElement("canvas");
  cv.width = 64;
  cv.height = 256;
  const ctx = cv.getContext("2d")!;
  const rgb = `${Math.round(c.r * 255)},${Math.round(c.g * 255)},${Math.round(c.b * 255)}`;

  const grad = ctx.createRadialGradient(32, 128, 2, 32, 128, 124);
  grad.addColorStop(0.0, "#ffffff");
  grad.addColorStop(0.28, `rgba(${rgb}, 0.92)`);
  grad.addColorStop(1.0, `rgba(${rgb}, 0.0)`);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(32, 4);
  ctx.quadraticCurveTo(54, 128, 32, 252);
  ctx.quadraticCurveTo(10, 128, 32, 4);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.moveTo(32, 36);
  ctx.quadraticCurveTo(40, 128, 32, 220);
  ctx.quadraticCurveTo(24, 128, 32, 36);
  ctx.closePath();
  ctx.fill();

  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  _customSpriteCache.set(key, t);
  return t;
}

/** Asymmetric notched blossom / petal / energy feather sprite (`getPetalSpriteTex`)! */
export function getPetalSpriteTex(color: THREE.ColorRepresentation = "#ffb8df"): THREE.CanvasTexture {
  const c = new THREE.Color(color);
  const key = `petal:${c.getHexString()}`;
  const cached = _customSpriteCache.get(key);
  if (cached) return cached;
  const cv = document.createElement("canvas");
  cv.width = cv.height = 128;
  const ctx = cv.getContext("2d")!;
  const g = ctx.createLinearGradient(28, 16, 100, 114);
  g.addColorStop(0, "#ffffff");
  g.addColorStop(0.45, `#${c.getHexString()}`);
  g.addColorStop(1, `#${c.clone().multiplyScalar(0.68).getHexString()}`);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(64, 118);
  ctx.bezierCurveTo(18, 92, 16, 36, 46, 14);
  ctx.lineTo(64, 28);
  ctx.lineTo(82, 14);
  ctx.bezierCurveTo(112, 36, 110, 92, 64, 118);
  ctx.closePath();
  ctx.fill();
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  _customSpriteCache.set(key, t);
  return t;
}

/**
 * Procedural 512x512 4x4 Animated Cel Smoke Curl Flipbook (`getCelSmokeFlipbookTex`):
 * Animated frame-by-frame morphing ink-outlined smoke puffs across cells `0..15` (`FrameOverLife`)!
 */
export function getCelSmokeFlipbookTex(
  color: THREE.ColorRepresentation = "#e8eaf6",
  inkColor: THREE.ColorRepresentation = "#120a1f"
): THREE.CanvasTexture {
  const c = new THREE.Color(color);
  const ink = new THREE.Color(inkColor);
  const key = `smoke_fb:${c.getHexString()}:${ink.getHexString()}`;
  const cached = _customSpriteCache.get(key);
  if (cached) return cached;

  const cv = document.createElement("canvas");
  cv.width = cv.height = 512;
  const ctx = cv.getContext("2d")!;
  const cell = 128;
  const shCol = c.clone().multiplyScalar(0.72);
  const litHex = `#${c.getHexString()}`;
  const shHex = `#${shCol.getHexString()}`;
  const inkHex = `#${ink.getHexString()}`;

  for (let idx = 0; idx < 16; idx++) {
    const col = idx % 4;
    const row = Math.floor(idx / 4);
    const ox = col * cell + cell * 0.5;
    const oy = row * cell + cell * 0.5;
    const p = idx / 15;

    ctx.save();
    ctx.beginPath();
    ctx.rect(col * cell, row * cell, cell, cell);
    ctx.clip();

    // Organic expansion -> curl break -> dissolving smoke rings!
    const spread = 10 + p * 26;
    const lobeScale = p < 0.25 ? 0.55 + (p / 0.25) * 0.45 : Math.max(0.18, 1.0 - (p - 0.25) * 0.85);
    const lobes: [number, number, number][] = [];
    for (let k = 0; k < 5; k++) {
      const a = k * 1.2566 + p * 1.3;
      const rDist = spread * (0.55 + 0.35 * Math.sin(k * 2.1 + p * 3.0));
      const lr = (16 + 7 * Math.cos(k * 1.7)) * lobeScale;
      lobes.push([ox + Math.cos(a) * rDist, oy + Math.sin(a) * rDist - p * 8, lr]);
    }
    if (p < 0.55) lobes.push([ox, oy, 24 * lobeScale]);

    // Ink outline
    ctx.fillStyle = inkHex;
    for (const [lx, ly, lr] of lobes) {
      ctx.beginPath();
      ctx.arc(lx, ly, lr + 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
    // Shadow body
    ctx.fillStyle = shHex;
    for (const [lx, ly, lr] of lobes) {
      ctx.beginPath();
      ctx.arc(lx, ly, lr, 0, Math.PI * 2);
      ctx.fill();
    }
    // Highlight cel cap
    ctx.fillStyle = litHex;
    for (const [lx, ly, lr] of lobes) {
      ctx.beginPath();
      ctx.arc(lx - 2.4, ly - 3.2, lr * 0.82, 0, Math.PI * 2);
      ctx.fill();
    }

    // Center erode cutout during tail frames 7..15 for authentic hollow dissipating anime puff!
    if (p > 0.42) {
      ctx.globalCompositeOperation = "destination-out";
      const er = (p - 0.42) * 44;
      ctx.beginPath();
      ctx.arc(ox + 2, oy + 2, er, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalCompositeOperation = "source-over";
    }
    ctx.restore();
  }

  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  _customSpriteCache.set(key, t);
  return t;
}

/**
 * Procedural 512x512 4x4 Animated Cel Flame Tongue Flipbook (`getCelFireFlipbookTex`):
 * Sharp whipped flame licks morphing cleanly across cells `0..15` (`FrameOverLife`)!
 */
export function getCelFireFlipbookTex(
  coreColor: THREE.ColorRepresentation = "#fff6cf",
  outerColor: THREE.ColorRepresentation = "#ff5e1f",
  inkColor: THREE.ColorRepresentation = "#170614"
): THREE.CanvasTexture {
  const core = new THREE.Color(coreColor);
  const outer = new THREE.Color(outerColor);
  const ink = new THREE.Color(inkColor);
  const key = `fire_fb:${core.getHexString()}:${outer.getHexString()}:${ink.getHexString()}`;
  const cached = _customSpriteCache.get(key);
  if (cached) return cached;

  const cv = document.createElement("canvas");
  cv.width = cv.height = 512;
  const ctx = cv.getContext("2d")!;
  const cell = 128;

  for (let idx = 0; idx < 16; idx++) {
    const col = idx % 4;
    const row = Math.floor(idx / 4);
    const ox = col * cell + cell * 0.5;
    const oy = row * cell + cell * 0.64;
    const p = idx / 15;

    ctx.save();
    ctx.beginPath();
    ctx.rect(col * cell, row * cell, cell, cell);
    ctx.clip();

    const h = (76 - p * 28) * (p < 0.2 ? 0.5 + (p / 0.2) * 0.5 : 1.0);
    const w = (28 - p * 14) * (p < 0.2 ? 0.6 + (p / 0.2) * 0.4 : 1.0);
    const sway = Math.sin(p * 8.0) * 11;

    const drawTongue = (scale: number, oxS: number, oyS: number, fill: string) => {
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.moveTo(ox + oxS, oy + 14 * scale + oyS);
      ctx.bezierCurveTo(ox - w * 1.45 * scale + oxS, oy - h * 0.25 * scale + oyS, ox - w * 0.5 * scale + sway * 0.5 + oxS, oy - h * 0.72 * scale + oyS, ox + sway + oxS, oy - h * scale + oyS);
      ctx.bezierCurveTo(ox + w * 0.85 * scale + sway * 0.6 + oxS, oy - h * 0.55 * scale + oyS, ox + w * 1.35 * scale + oxS, oy - h * 0.12 * scale + oyS, ox + oxS, oy + 14 * scale + oyS);
      ctx.closePath();
      ctx.fill();
    };

    if (p < 0.92) {
      drawTongue(1.16, 0, 0, `#${ink.getHexString()}`);
      drawTongue(1.0, 0, 0, `#${outer.getHexString()}`);
      drawTongue(0.62, 0, 3, `#${core.getHexString()}`);
    }
    if (p > 0.35) {
      ctx.fillStyle = `#${core.getHexString()}`;
      ctx.beginPath();
      ctx.arc(ox + sway * 0.8, oy - h * 1.06 - (p - 0.35) * 26, Math.max(1.5, 6 * (1 - p)), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  _customSpriteCache.set(key, t);
  return t;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function toQVec4(c: THREE.ColorRepresentation, alpha = 1, boost = 1.0): QVec4 {
  const col = new THREE.Color(c);
  return new QVec4(col.r * boost, col.g * boost, col.b * boost, alpha);
}

function buildEmitterShape(cfg: QuarksEmitterConfig) {
  const r = cfg.radius ?? 0.35;
  switch (cfg.shape ?? "cone") {
    case "sphere":
      return new SphereEmitter({ radius: r, thickness: 0.85 });
    case "donut":
      return new DonutEmitter({ radius: r, donutRadius: cfg.donutRadius ?? 0.12 });
    case "point":
      return new PointEmitter();
    case "circle":
      return new CircleEmitter({ radius: r, thickness: 0.9 });
    case "cone":
    default:
      return new ConeEmitter({ radius: r, angle: cfg.angle ?? 0.55, thickness: 0.9 });
  }
}

/**
 * Create a 100% deterministic Remotion-safe `three.quarks` GPU particle rig on layer `NOINK`.
 * Supports procedural 4x4 animated `FrameOverLife` cel smoke/fire flipbooks, razor `spark_needle` clashes,
 * multi-time impact bursts (`bursts`), floor bounce collisions (`floorBounceY`), tapered trails (`WidthOverLength`),
 * and HDR bloom (`hdrBoost`)!
 */
export function createDeterministicQuarksRig(
  configs: QuarksEmitterConfig[],
  opts: { startFrame?: number; prewarmFrames?: number; seed?: number;
    emittersAt?: (frame: number, root: THREE.Group, emitters: readonly THREE.Object3D[]) => void } = {}
): DeterministicQuarksRig {
  const startFrame = opts.startFrame ?? 0;
  const prewarmFrames = opts.prewarmFrames ?? 0;
  const seed = opts.seed ?? 1337;

  const root = new THREE.Group();
  const batchRenderer = new BatchedRenderer();
  batchRenderer.layers.set(NOINK);
  root.add(batchRenderer);

  const noInkLayers = new THREE.Layers();
  noInkLayers.set(NOINK);

  const systems: ParticleSystem[] = [];
  const materials: THREE.Material[] = [];

  for (const cfg of configs) {
    const colA = new THREE.Color(cfg.colorA ?? "#38d8ff");
    const colB = new THREE.Color(cfg.colorB ?? "#ffffff");
    const colEnd = new THREE.Color(cfg.colorEnd ?? colA);
    const style = cfg.spriteStyle ?? "glow";
    const isFlipbook = style === "cel_smoke_flipbook" || style === "cel_fire_flipbook" || Boolean(cfg.atlasGrid);
    const [uTiles, vTiles] = cfg.atlasGrid ?? (style === "cel_smoke_flipbook" || style === "cel_fire_flipbook" ? [4, 4] : [1, 1]);
    const totalTiles = Math.max(1, uTiles * vTiles);

    const tex =
      cfg.texture ??
      (style === "star"
        ? getAnimeStarTex(colA)
        : style === "toon"
          ? getToonCellTex(colA, cfg.toonInkColor ?? "#120a1f")
          : style === "spark_needle"
            ? getSparkNeedleTex(colA)
            : style === "petal"
              ? getPetalSpriteTex(colA)
              : style === "cel_smoke_flipbook"
                ? getCelSmokeFlipbookTex(colA, cfg.toonInkColor ?? "#120a1f")
                : style === "cel_fire_flipbook"
                  ? getCelFireFlipbookTex(colB, colA, cfg.toonInkColor ?? "#170614")
                  : getGlowSpriteTex(colA));

    const useNormalBlend = cfg.additive === false || style === "toon" || style === "cel_smoke_flipbook";
    const hdr = useNormalBlend ? 1.0 : cfg.hdrBoost ?? 1.0;

    const mat = new THREE.MeshBasicMaterial({
      map: cfg.renderMode === "mesh" && !cfg.texture ? null : tex,
      color: cfg.renderMode === "mesh" ? colA : 0xffffff,
      transparent: true,
      depthWrite: cfg.renderMode === "mesh",
      blending: useNormalBlend ? THREE.NormalBlending : THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      toneMapped: hdr <= 1.01,
    });
    materials.push(mat);

    const [lMin, lMax] = cfg.lifeRange ?? [0.45, 0.95];
    const [spMin, spMax] = cfg.speedRange ?? [2.0, 5.5];
    const [szMin, szMax] = cfg.sizeRange ?? [0.06, 0.16];
    const fVec = cfg.force ?? [0, -4.5, 0];
    const forceMag = Math.hypot(fVec[0], fVec[1], fVec[2]);
    const forceDir =
      forceMag > 1e-5
        ? new QVec3(fVec[0] / forceMag, fVec[1] / forceMag, fVec[2] / forceMag)
        : new QVec3(0, -1, 0);

    const behaviors: any[] = [
      new SizeOverLife(
        isFlipbook
          ? new PiecewiseBezier([[new Bezier(0.65, 1.05, 1.15, 0.92), 0]])
          : new PiecewiseBezier([[new Bezier(1.0, 0.95, 0.55, 0.05), 0]])
      ),
      new ColorOverLife(
        new Gradient(
          [
            [new QVec3(colA.r * hdr, colA.g * hdr, colA.b * hdr), 0],
            [new QVec3(colEnd.r * hdr, colEnd.g * hdr, colEnd.b * hdr), 1],
          ],
          [
            [1, 0],
            [isFlipbook ? 0.92 : 0, 1],
          ]
        )
      ),
    ];

    if (isFlipbook && totalTiles > 1) {
      const m = totalTiles - 1;
      behaviors.push(new FrameOverLife(new PiecewiseBezier([[new Bezier(0, m * 0.35, m * 0.72, m), 0]])));
    }
    if (forceMag > 1e-5) {
      behaviors.push(new ApplyForce(forceDir, new ConstantValue(forceMag)));
    }
    if (cfg.floorBounceY !== undefined) {
      const fy = cfg.floorBounceY;
      behaviors.push(
        new ApplyCollision(
          {
            resolve(pos, normal) {
              if (pos.y < fy) {
                pos.y = fy;
                normal.set(0, 1, 0);
                return true;
              }
              return false;
            },
          },
          cfg.bounce ?? 0.45
        )
      );
    }
    if (cfg.spinRange) {
      behaviors.push(new RotationOverLife(new IntervalValue(cfg.spinRange[0], cfg.spinRange[1])));
    }
    if (cfg.orbitSpeed && Math.abs(cfg.orbitSpeed) > 1e-4) {
      behaviors.push(new OrbitOverLife(new ConstantValue(cfg.orbitSpeed)));
    }
    if (cfg.turbulence) {
      behaviors.push(seededTurbulence(cfg.turbulence.freq ?? 1.2, cfg.turbulence.power ?? 1.4));
    }
    if (cfg.renderMode === "trail" && cfg.taperTrail !== false) {
      behaviors.push(new WidthOverLength(new PiecewiseBezier([[new Bezier(1.0, 0.78, 0.34, 0.02), 0]])));
    }

    const rMode =
      cfg.renderMode === "stretched"
        ? RenderMode.StretchedBillBoard
        : cfg.renderMode === "trail"
          ? RenderMode.Trail
          : cfg.renderMode === "mesh"
            ? RenderMode.Mesh
            : cfg.renderMode === "horizontal"
              ? RenderMode.HorizontalBillBoard
              : cfg.renderMode === "vertical"
                ? RenderMode.VerticalBillBoard
                : RenderMode.BillBoard;

    const emitterSettings =
      cfg.renderMode === "trail"
        ? { startLength: new ConstantValue(cfg.trailLength ?? 12), followLocalOrigin: false }
        : cfg.renderMode === "mesh"
          ? {
              startRotationX: new IntervalValue(0, Math.PI * 2),
              startRotationY: new IntervalValue(0, Math.PI * 2),
              startRotationZ: new IntervalValue(0, Math.PI * 2),
            }
          : undefined;

    const burstsList = [
      ...(cfg.burstCount
        ? [{ time: 0, count: new ConstantValue(cfg.burstCount), cycle: 1, interval: 0.01, probability: 1 }]
        : []),
      ...(cfg.bursts ?? []).map((b) => ({
        time: Math.max(0, b.time),
        count: new ConstantValue(b.count),
        cycle: 1,
        interval: b.interval ?? 0.01,
        probability: 1,
      })),
    ];

    const ps = new ParticleSystem({
      duration: cfg.duration ?? 3.0,
      looping: cfg.looping ?? true,
      startLife: new IntervalValue(lMin, lMax),
      startSpeed: new IntervalValue(spMin, spMax),
      startSize: new IntervalValue(szMin, szMax),
      startColor: new ColorRange(toQVec4(colA, 1.0, hdr), toQVec4(colB, 1.0, hdr)),
      worldSpace: cfg.worldSpace ?? true,
      emissionOverTime: new ConstantValue(cfg.rate ?? 45),
      emissionBursts: burstsList,
      uTileCount: uTiles,
      vTileCount: vTiles,
      startTileIndex: new ConstantValue(0),
      blendTiles: cfg.blendTiles ?? false,
      shape: buildEmitterShape(cfg),
      material: mat,
      instancingGeometry: cfg.instancingGeometry,
      renderMode: rMode,
      rendererEmitterSettings: emitterSettings,
      speedFactor: cfg.renderMode === "stretched" ? cfg.speedFactor ?? 0.32 : 0,
      behaviors,
      layers: noInkLayers,
    });

    if (cfg.position) ps.emitter.position.set(...cfg.position);
    if (cfg.rotation) ps.emitter.rotation.set(...cfg.rotation);
    ps.emitter.layers.set(NOINK);
    root.add(ps.emitter);
    batchRenderer.addSystem(ps);
    systems.push(ps);
  }

  let curStep = -1;
  let currentFps = 0;
  let rng = mulberry32(seed);
  const emitters = systems.map((ps) => ps.emitter);
  type BufferFrame = {ranges: [number, number]; instances?: number;
    values: [string, THREE.TypedArray][]; index?: THREE.TypedArray};
  let baked: BufferFrame[][] | null = null;

  const applyEmitters = (step: number) => {
    opts.emittersAt?.(startFrame + step - prewarmFrames, root, emitters);
    root.updateWorldMatrix(true, true);
  };

  const stepOnce = (dt: number, step: number) => {
    applyEmitters(step);
    const origRand = Math.random;
    Math.random = rng;
    try {
      batchRenderer.update(dt);
      batchRenderer.traverse((o) => {
        o.layers.set(NOINK);
        o.frustumCulled = false;
      });
    } finally {
      Math.random = origRand;
    }
  };

  function reset(fps: number) {
    rng = mulberry32(seed);
    for (const ps of systems) ps.restart();
    curStep = -1;
    currentFps = fps;
  }

  function captureBuffers(): BufferFrame[] {
    return batchRenderer.batches.map(({geometry}) => {
      const instanced = geometry as THREE.InstancedBufferGeometry;
      const instances = instanced.isInstancedBufferGeometry ? instanced.instanceCount : undefined;
      const count = geometry.drawRange.count;
      const index = instances === undefined && geometry.index ? geometry.index.array.slice(0, count) : undefined;
      let vertexCount = 0;
      if (index) for (const i of index) vertexCount = Math.max(vertexCount, i + 1);
      return {ranges: [geometry.drawRange.start, count], instances, index,
        values: Object.entries(geometry.attributes).flatMap(([name, attribute]) => {
          if (!(attribute instanceof THREE.BufferAttribute)) return [];
          const active = attribute instanceof THREE.InstancedBufferAttribute ? instances : instances === undefined ? vertexCount : undefined;
          return active === undefined ? [] : [[name, attribute.array.slice(0, active * attribute.itemSize)]];
        })};
    });
  }

  function replay(frame: BufferFrame[]) {
    frame.forEach(({ranges, instances, index, values}, i) => {
      const {geometry} = batchRenderer.batches[i];
      geometry.setDrawRange(...ranges);
      if (instances !== undefined) (geometry as THREE.InstancedBufferGeometry).instanceCount = instances;
      if (index && geometry.index) {
        geometry.index.array.set(index);
        geometry.index.needsUpdate = true;
      }
      for (const [name, array] of values) {
        const attribute = geometry.getAttribute(name) as THREE.BufferAttribute;
        attribute.array.set(array);
        attribute.needsUpdate = true;
      }
    });
  }

  return {
    root,
    batchRenderer,
    systems,
    setFrame(f: number, fps = 30) {
      const targetStep = Math.round(f) - startFrame + prewarmFrames;
      if (targetStep < 0) {
        root.visible = false;
        return;
      }
      root.visible = true;
      if (baked) {
        if (fps !== currentFps || targetStep >= baked.length) throw new RangeError("Particle frame is outside the baked timeline");
        applyEmitters(targetStep);
        replay(baked[targetStep]);
        return;
      }
      if (!root.parent) return;
      if (targetStep < curStep || fps !== currentFps) reset(fps);
      if (targetStep === curStep) return;
      for (let i = curStep + 1; i <= targetStep; i++) stepOnce(1 / fps, i);
      curStep = targetStep;
    },
    bakeThrough(lastFrame, fps = 30) {
      const last = lastFrame - startFrame + prewarmFrames;
      if (!Number.isInteger(last) || last < 0 || !Number.isFinite(fps) || fps <= 0) throw new RangeError("Invalid particle bake range or FPS");
      const scratch = root.parent ? null : new THREE.Scene();
      scratch?.add(root);
      try {
        reset(fps);
        const frames: BufferFrame[][] = [];
        for (let i = 0; i <= last; i++) {
          stepOnce(1 / fps, i);
          frames.push(captureBuffers());
        }
        baked = frames;
      } finally {
        scratch?.remove(root);
      }
    },
    dispose() {
      for (const ps of systems) ps.dispose();
      for (const m of materials) m.dispose();
    },
  };
}
