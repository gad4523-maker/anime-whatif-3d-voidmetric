// Voidmetric v4.0 Pure Camera Math & Multi-Keyframe Interpolation Engine (ZERO Hardcoded Camera Angles!)
// Every shot's camera position, angle, height, lens FOV, roll, and path is authored 100% custom per episode
// as `{ pos, look, fov, roll }`. This module provides ONLY pure math/timing/DOF/whip-blur utilities.
export type V3 = [number, number, number];
export type CamState = { pos: V3; look: V3; fov: number; roll: number };
export type CamShotPartial = Partial<CamState> & { pos: V3; look: V3 };
export type CamKey = {
  /** Frame at which this camera keyframe begins */
  f: number;
  /** Symmetric smootherstep glide duration in frames (e.g. 18-36f smooth glide, 8-14f fast blurred whip) */
  dur?: number;
  /** Instant hard cut to this custom camera framing */
  cut?: boolean;
  /** Evaluates ANY custom camera state `{ pos, look, fov, roll }` at frame `f` */
  s: (f: number) => CamShotPartial;
};
export type DofState = { cInf: number; focusDist: number };

const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
const rad = Math.PI / 180;
const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const scale = (v: V3, k: number): V3 => [v[0] * k, v[1] * k, v[2] * k];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [
  a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0],
];
const unit = (v: V3): V3 => {
  const length = Math.hypot(...v);
  if (!(length > 0)) throw new RangeError("Camera direction must be non-zero");
  return scale(v, 1 / length);
};
const mix = (a: number, b: number, u: number) => a + (b - a) * u;
const lerp = (a: V3, b: V3, u: number) => add(a, add(b, a, -1), u);
const tanHalf = (fov: number) => Math.tan(fov * rad / 2);
const fovFromTan = (tangent: number) => 2 * Math.atan(tangent) / rad;

/** Matches PerspectiveCamera.lookAt() followed by rotateZ(roll). */
function cameraBasis(direction: V3, roll = 0) {
  const forward = unit(direction);
  let right = cross(forward, [0, 1, 0]);
  if (Math.hypot(...right) < 1e-10) right = [1, 0, 0];
  right = unit(right);
  const up = cross(right, forward);
  return {
    forward,
    right: add(scale(right, Math.cos(roll)), up, Math.sin(roll)),
    up: add(scale(up, Math.cos(roll)), right, -Math.sin(roll)),
  };
}

/** Symmetric C2 smootherstep curve (0 -> 1) */
export const glide = (u: number) => {
  const x = clamp01(u);
  return x * x * x * (x * (6 * x - 15) + 10);
};

/** Continuous non-stalling blend curve (keeps velocity non-zero at endpoints) */
export const flowEase = (u: number) => {
  const x = clamp01(u);
  return 0.45 * x + 0.55 * glide(x);
};

/**
 * 9:16 Vertical Safe Distance Math:
 * Returns minimum Z-distance for a subject of horizontal half-width `subjectHalfW` at a given `fovDeg`.
 */
export function clampSafe916Dist(subjectHalfW: number, fovDeg = 41, marginM = 0.22, aspect = 9 / 16): number {
  const tanHalfX = Math.tan(((fovDeg * Math.PI) / 180) * 0.5) * aspect;
  return (subjectHalfW + marginM) / Math.max(0.05, tanHalfX);
}

/**
 * Evaluates a multi-keyframe camera timeline for a shot (`runCamKeys(keys, f)`).
 * Chains ANY custom camera functions through smooth symmetric `glide()` transitions or hard cuts (`cut: true`).
 */
const fillCam = (c: CamShotPartial): CamState => ({ fov: 40, roll: 0, ...c });

const mixCam = (a: CamState, b: CamState, k: number): CamState => ({
  pos: [
    a.pos[0] + (b.pos[0] - a.pos[0]) * k,
    a.pos[1] + (b.pos[1] - a.pos[1]) * k,
    a.pos[2] + (b.pos[2] - a.pos[2]) * k,
  ],
  look: [
    a.look[0] + (b.look[0] - a.look[0]) * k,
    a.look[1] + (b.look[1] - a.look[1]) * k,
    a.look[2] + (b.look[2] - a.look[2]) * k,
  ],
  fov: a.fov + (b.fov - a.fov) * k,
  roll: a.roll + (b.roll - a.roll) * k,
});

export function runCamKeys(keys: CamKey[], f: number): CamState {
  let cur = fillCam(keys[0].s(f));
  for (let i = 1; i < keys.length; i++) {
    const k = keys[i];
    if (f < k.f) break;
    cur = k.cut ? fillCam(k.s(f)) : mixCam(cur, fillCam(k.s(f)), glide((f - k.f) / (k.dur ?? 24)));
  }
  return cur;
}

/**
 * Exponential push/pull factor since frame `f0` with optional soft-ramped surge (`punch` over `punchFrames`).
 */
export function pushK(f: number, f0: number, rate = 0.0026, punch = 0, punchFrames = 32): number {
  const x = Math.max(0, f - f0);
  let s = rate * x;
  if (punch > rate) {
    const steps = Math.min(Math.floor(x), punchFrames);
    for (let i = 0; i < steps; i++) {
      const env = Math.max(0, Math.min(1, (i + 0.5) / 8, (punchFrames - i - 0.5) / 8));
      s += (punch - rate) * env;
    }
  }
  return Math.exp(-s);
}

/** Scales camera-to-look distance by factor `k` (pure vector math for physical dolly push/pull). */
export function dollyPush(pos: V3, look: V3, k: number, rest: Partial<CamState> = {}): CamShotPartial {
  return {
    pos: [
      look[0] + (pos[0] - look[0]) * k,
      look[1] + (pos[1] - look[1]) * k,
      look[2] + (pos[2] - look[2]) * k,
    ],
    look,
    ...rest,
  };
}

/** Scales the lens image plane by `k` (inverse focal-length ratio). */
export function zoomPush(pos: V3, look: V3, fov: number, k: number, rest: Partial<CamState> = {}): CamShotPartial {
  return { pos, look, fov: Math.max(14, Math.min(78, fovFromTan(tanHalf(fov) * k))), ...rest };
}

/** Wraps any custom camera state generator with an additive roll offset (radians). */
export function rolledCam(base: (f: number) => CamShotPartial, roll: number): (f: number) => CamShotPartial {
  return (f: number) => {
    const c = base(f);
    return { ...c, roll: (c.roll ?? 0) + roll };
  };
}

/**
 * Crisp 7-frame sign-alternating 15 Hz impact recoil displacement on `[frame, strength]` hit cues.
 */
export function applyImpactKicks15Hz(cam: CamState, f: number, kicks: [number, number][]): CamState {
  let amplitude = 0;
  for (const [kf, strength] of kicks) {
    const j = Math.floor(f - kf);
    if (j >= 0 && j < 7) {
      const sign = j % 2 === 0 ? 1 : -1;
      amplitude += sign * Math.pow(1 - j / 7, 1.5) * strength;
    }
  }
  const direction = add(cam.look, cam.pos, -1);
  const distance = Math.hypot(...direction);
  if (!amplitude || !distance) return cam;
  const { right, up } = cameraBasis(direction, cam.roll);
  // A 720-wide 9:16 plate is 1280 px tall. Calibrate total displacement at the focus plane.
  const travel = (3 / 640) * tanHalf(cam.fov) * distance * amplitude;
  const offset = add(scale(right, 0.8 * travel), up, 0.6 * travel);
  return {
    ...cam,
    pos: add(cam.pos, offset, 0.35),
    look: add(cam.look, offset, -1),
    roll: cam.roll + amplitude * 0.004,
  };
}

/**
 * Smoothly shifts DOF `focusDist` between two depths (`u` in `0..1`) for rack-focus pulls.
 */
export function rackFocusPull(
  distFrom: number,
  distTo: number,
  u: number,
  opts: { pullStart?: number; pullEnd?: number; cInf?: number } = {}
): DofState {
  const a = opts.pullStart ?? 0.25;
  const b = opts.pullEnd ?? 0.65;
  const k = glide((clamp01(u) - a) / Math.max(1e-4, b - a));
  return {
    focusDist: distFrom + (distTo - distFrom) * k,
    cInf: opts.cInf ?? 12.5,
  };
}

/**
 * Exact view-axis DOF focus distance from `cam` onto any 3D world point `subjectPos`.
 * Keeps the hero subject razor-sharp under shallow cinema DOF even when `cam.look` aims past/above it.
 */
export function focusOnPoint(cam: CamState, subjectPos: V3): number {
  const fx = cam.look[0] - cam.pos[0];
  const fy = cam.look[1] - cam.pos[1];
  const fz = cam.look[2] - cam.pos[2];
  const fLen = Math.hypot(fx, fy, fz) || 1;
  const rx = subjectPos[0] - cam.pos[0];
  const ry = subjectPos[1] - cam.pos[1];
  const rz = subjectPos[2] - cam.pos[2];
  return Math.max(0.4, (rx * fx + ry * fy + rz * fz) / fLen);
}

export type FramingTarget = {
  name: string;
  center?: V3;
  size?: V3;
  min?: V3;
  max?: V3;
  eyes?: V3 | V3[];
  contact?: V3 | V3[];
  allowBottomCrop?: boolean;
};
export type FramingOccluder = { name: string; min: V3; max: V3 };
export type FramingTrack<T> = Partial<Record<number | string, readonly T[] | ((f: number) => readonly T[])>>;

type CompositionOptions = {
  /** World direction from camera toward the subject. */
  direction: V3;
  fovDeg: number;
  screenX?: number;
  screenY?: number;
  /** Place this world point (for example, eyes) at screenX/screenY. Defaults to box center. */
  anchor?: V3;
  /** NDC insets from the four edges. Each axis spans -1 to +1. */
  safe?: { left?: number; right?: number; bottom?: number; top?: number };
  roll?: number;
  near?: number;
  far?: number;
};

/** Composes a world-axis box at any supported lens, including its nearest corners under roll. */
export function compose916Framing(center: V3, size: V3, opts: CompositionOptions): CamState & { distance: number } {
  const { fovDeg, screenX = 0, screenY = 0, anchor = center, roll = 0, near = 0.12, far = 1200 } = opts;
  const { left: leftInset = 0, right: rightInset = 0, bottom: bottomInset = 0, top: topInset = 0 } = opts.safe ?? {};
  const left = -1 + leftInset, rightEdge = 1 - rightInset;
  const bottom = -1 + bottomInset, top = 1 - topInset;
  if (!(fovDeg > 0 && fovDeg < 180 && near > 0 && Number.isFinite(far) && far > near
    && left < screenX && screenX < rightEdge && bottom < screenY && screenY < top)
    || [...center, ...anchor, roll].some((v) => !Number.isFinite(v))
    || [...size, leftInset, rightInset, bottomInset, topInset].some((v) => !Number.isFinite(v) || v < 0)) {
    throw new RangeError("Invalid lens, box, or anchor outside the 9:16 composition safe area");
  }
  const { forward, right, up } = cameraBasis(opts.direction, roll);
  const ty = tanHalf(fovDeg), tx = ty * 9 / 16;
  let distance = near;
  let maxDistance = far;
  for (const x of [-0.5, 0.5]) {
    for (const y of [-0.5, 0.5]) {
      for (const z of [-0.5, 0.5]) {
        const corner: V3 = [center[0] + x * size[0], center[1] + y * size[1], center[2] + z * size[2]];
        const v = add(corner, anchor, -1);
        const cx = dot(v, right), cy = dot(v, up), depth = dot(v, forward);
        distance = Math.max(distance, near - depth,
          (cx / tx - rightEdge * depth) / (rightEdge - screenX),
          (left * depth - cx / tx) / (screenX - left),
          (cy / ty - top * depth) / (top - screenY),
          (bottom * depth - cy / ty) / (screenY - bottom));
        maxDistance = Math.min(maxDistance, far - depth);
      }
    }
  }
  distance += Math.max(1, distance) * 1e-6;
  if (distance > maxDistance) throw new RangeError("The 9:16 composition cannot fit between the clipping planes");
  const offset = add(scale(right, screenX * tx * distance), up, screenY * ty * distance);
  const pos = add(add(anchor, forward, -distance), offset, -1);
  return { pos, look: add(pos, forward, distance), fov: fovDeg, roll, distance };
}

/** Distance to move a projected subject back inside a rectangular dead zone, in NDC. */
export function compositionDeadZone(current: [number, number], desired: [number, number], halfSize: [number, number]): [number, number] {
  const dx = current[0] - desired[0], dy = current[1] - desired[1];
  return [
    Math.min(halfSize[0], Math.max(-halfSize[0], dx)) - dx,
    Math.min(halfSize[1], Math.max(-halfSize[1], dy)) - dy,
  ];
}

type MoveLens = { fov: number; roll?: number };
type MoveEndpoints = { from: CamState; to: CamState; ease?: (u: number) => number };

/** All move geometry and lens choices are supplied by the episode. Roll is in radians. */
export function orbitCam(
  center: V3, radius: number, azimuth: [number, number], height: [number, number], u: number,
  opts: MoveLens & { look?: V3; ease?: (u: number) => number },
): CamState {
  const t = (opts.ease ?? flowEase)(clamp01(u));
  const angle = mix(...azimuth, t);
  return {
    pos: add(center, [radius * Math.sin(angle), mix(...height, t), radius * Math.cos(angle)]),
    look: opts.look ?? center, fov: opts.fov, roll: opts.roll ?? 0,
  };
}

export function dutchPush(u: number, { from, to, ease = flowEase }: MoveEndpoints): CamState {
  return mixCam(from, to, ease(clamp01(u)));
}

/** Optical snap with optional physical travel and an authored response exponent. */
export function crashZoom(u: number, { from, to, exponent }: MoveEndpoints & { exponent: number }): CamState {
  const t = 1 - Math.pow(1 - clamp01(u), exponent);
  return { ...mixCam(from, to, t), fov: fovFromTan(mix(tanHalf(from.fov), tanHalf(to.fov), t)) };
}

export function lowAngleHero(target: V3, fromOffset: V3, toOffset: V3, u: number, lens: MoveLens): CamState {
  return { pos: add(target, lerp(fromOffset, toOffset, flowEase(u))), look: target, fov: lens.fov, roll: lens.roll ?? 0 };
}

/** Shoulder anchor and signed lateral offset are measured on the actual foreground rig. */
export function overShoulder(
  shoulder: V3, target: V3, offset: V3, lens: MoveLens,
): CamState {
  const { forward, right, up } = cameraBasis(add(target, shoulder, -1));
  const pos = add(add(add(shoulder, right, offset[0]), up, offset[1]), forward, offset[2]);
  return { pos, look: target, fov: lens.fov, roll: lens.roll ?? 0 };
}

export function macroInsertCam(
  target: V3, approach: V3, distances: [number, number], u: number, lens: MoveLens,
): CamState & { focusDist: number } {
  const pos = add(target, unit(approach), mix(...distances, flowEase(u)));
  const cam = { pos, look: target, fov: lens.fov, roll: lens.roll ?? 0 };
  return { ...cam, focusDist: Math.hypot(...add(target, pos, -1)) };
}

export function povCam(eye: V3, target: V3, lens: MoveLens): CamState {
  return { pos: eye, look: target, fov: lens.fov, roll: lens.roll ?? 0 };
}

/** Two authored ends and a lift vector define the crane arc and independently aimed reveal. */
export function craneRevealPull(u: number, { from, to, ease = flowEase, lift }: MoveEndpoints & { lift: V3 }): CamState {
  const t = ease(clamp01(u));
  const cam = mixCam(from, to, t);
  return { ...cam, pos: add(cam.pos, lift, 4 * t * (1 - t)) };
}

export function handheldBreath(cam: CamState, seconds: number, opts: {
  amplitude: V3; frequencyHz: V3; phase?: V3; aimFollow?: number; rollAmplitude?: number;
}): CamState {
  const { right, up, forward } = cameraBasis(add(cam.look, cam.pos, -1), cam.roll);
  const wave = (i: number) => Math.sin(seconds * 2 * Math.PI * opts.frequencyHz[i] + (opts.phase?.[i] ?? 0));
  const offset = add(add(scale(right, wave(0) * opts.amplitude[0]), up, wave(1) * opts.amplitude[1]), forward, wave(2) * opts.amplitude[2]);
  return { ...cam, pos: add(cam.pos, offset), look: add(cam.look, offset, opts.aimFollow ?? 0), roll: cam.roll + wave(2) * (opts.rollAmplitude ?? 0) };
}

/** Exact for the subject plane at target; preserves its projected height throughout the rail. */
export function dollyZoomVertigo(
  target: V3, startDist: number, endDist: number, baseFov: number, targetHeightM: number, u: number,
  opts: { approach?: V3; roll?: number } = {},
): CamState & { subjectHeightNdc: number } {
  if (!(startDist > 0 && endDist > 0 && baseFov > 0 && baseFov < 180 && targetHeightM > 0)) {
    throw new RangeError("A dolly zoom requires positive distances and subject height, and a valid starting lens");
  }
  const distance = mix(startDist, endDist, clamp01(u));
  const imageScale = startDist * tanHalf(baseFov);
  return {
    pos: add(target, unit(opts.approach ?? [0, 0, 1]), distance),
    look: target, fov: fovFromTan(imageScale / distance), roll: opts.roll ?? 0,
    subjectHeightNdc: targetHeightM / imageScale,
  };
}

/** Uniform Catmull–Rom. Parameter u follows the knots; supply a remap for arc-length timing. */
function splinePoint(points: readonly V3[], u: number): V3 {
  if (points.length < 2) throw new RangeError("A camera rail needs at least two points");
  const segment = clamp01(u) * (points.length - 1);
  const i = Math.min(Math.floor(segment), points.length - 2), t = segment - i;
  const b = points[i], c = points[i + 1];
  const a = points[i - 1] ?? add(b, add(b, c, -1));
  const d = points[i + 2] ?? add(c, add(c, b, -1));
  const tangent = add(c, a, -1);
  const quadratic = add(add(add(scale(a, 2), b, -5), c, 4), d, -1);
  const cubic = add(add(add(scale(a, -1), b, 3), c, -3), d);
  return add(b, add(add(tangent, quadratic, t), cubic, t * t), 0.5 * t);
}

export function splineCamPath(
  controlPts: readonly V3[], lookPtsOrTarget: readonly V3[] | V3, u: number,
  opts: MoveLens & { bank?: { gain: number; maxRoll: number } },
): CamState {
  const pos = splinePoint(controlPts, u);
  const look = typeof lookPtsOrTarget[0] === "number"
    ? lookPtsOrTarget as V3
    : splinePoint(lookPtsOrTarget as readonly V3[], u);
  let roll = opts.roll ?? 0;
  if (opts.bank && u > 0 && u < 1) {
    const step = Math.min(0.002, u, 1 - u);
    const before = add(pos, splinePoint(controlPts, u - step), -1);
    const after = add(splinePoint(controlPts, u + step), pos, -1);
    if (Math.hypot(...before) > 1e-9 && Math.hypot(...after) > 1e-9) {
      const a = unit(before), b = unit(after);
      const turn = Math.atan2(cross(a, b)[1], dot(a, b)) / step;
      roll += Math.min(opts.bank.maxRoll, Math.max(-opts.bank.maxRoll, turn * opts.bank.gain));
    }
  }
  return { pos, look, fov: opts.fov, roll };
}

/** Initial displacement with zero initial velocity, returning to rest without overshoot. */
export function critDampedOffset(f: number, f0: number, tauFrames: number, jumpPos: V3, jumpLook: V3): { pos: V3; look: V3 } {
  if (!(tauFrames > 0)) throw new RangeError("tauFrames must be positive");
  const t = (f - f0) / tauFrames;
  const weight = t < 0 ? 0 : (1 + t) * Math.exp(-t);
  return { pos: scale(jumpPos, weight), look: scale(jumpLook, weight) };
}

/**
 * Computes per-frame screen-space velocity `[vx, vy]` in UV units for the 16-tap GLSL `WhipBlur` pass.
 * Returns `[0, 0]` on normal glides and hard cuts; activates automatically on genuine fast whip pans.
 */
export function computeWhipVelUV(now: CamState, next: CamState, aspect = 9 / 16, frameSpan = 1): [number, number] {
  const f1x = now.look[0] - now.pos[0];
  const f1y = now.look[1] - now.pos[1];
  const f1z = now.look[2] - now.pos[2];
  const len1 = Math.hypot(f1x, f1y, f1z);
  if (len1 < 1e-9) return [0, 0];
  const d1x = f1x / len1, d1y = f1y / len1, d1z = f1z / len1;

  const f2x = next.look[0] - next.pos[0];
  const f2y = next.look[1] - next.pos[1];
  const f2z = next.look[2] - next.pos[2];
  const len2 = Math.hypot(f2x, f2y, f2z);
  if (len2 < 1e-9) return [0, 0];
  const d2x = f2x / len2, d2y = f2y / len2, d2z = f2z / len2;

  const posJump = Math.hypot(next.pos[0] - now.pos[0], next.pos[1] - now.pos[1], next.pos[2] - now.pos[2]);
  const dotFwd = Math.max(-1, Math.min(1, d1x * d2x + d1y * d2y + d1z * d2z));
  if (frameSpan <= 0 || posJump > 6.0 || dotFwd < 0.75) return [0, 0];

  const { forward, right, up } = cameraBasis([d2x, d2y, d2z], next.roll);
  const rel = add(now.look, next.pos, -1);
  const depth = dot(rel, forward);
  if (depth <= 0) return [0, 0];
  const viewportHeight = 2 * depth * tanHalf(next.fov);
  const uvX = dot(rel, right) / (viewportHeight * aspect * frameSpan);
  const uvY = dot(rel, up) / (viewportHeight * frameSpan);
  const mag = Math.hypot(uvX, uvY);
  if (mag < 0.062) return [0, 0];
  const scale = Math.min(0.15, mag * 0.5) / mag;
  return [uvX * scale, uvY * scale];
}
