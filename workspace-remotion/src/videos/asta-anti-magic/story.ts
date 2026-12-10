import type { EpisodeLightName, LightBlend } from "./lights";
import type { GradeBlend } from "../bridge/grade";
import { DIRECTED_SHOTS } from "./directing_data";
import type { FilmOpticsFrame, ShockwaveState } from "../bridge/filmoptics";
import {
  CamKey,
  CamState,
  V3,
  applyImpactKicks15Hz,
  flowEase,
  FramingOccluder,
  FramingTarget,
  FramingTrack,
  focusOnPoint,
  glide,
  runCamKeys,
} from "./cam3d_core";
import { applyHitStop, HitStopCue, ImpactFrameCue, KiteBoltCue, SlashScreenCutCue, SpeedlineCue } from "./sakuga_fx";

export const FPS = 30;
export const TOTAL: number = DIRECTED_SHOTS[DIRECTED_SHOTS.length - 1].b;
export const EPISODE_POWER_COLOR = "#ff2344";
export const EPISODE_POWER_CORE = "#140914";
export const CHAR_LIGHT_CAMERA_BIAS = 0.34;
export const THUMB_FRAME = 1545;
export { glide };
export type { CamState, V3 };

export const clamp01 = (x: number) => Math.max(0, Math.min(1, x));

export type ShotDef = {
  id: number;
  name: string;
  a: number;
  b: number;
  shot_type: "full_body" | "medium" | "closeup" | "insert";
  light: EpisodeLightName;
  dof: { cInf: number; focusDist?: number };
};

export type ShockwaveCue = {
  f: number;
  dur: number;
  center?: [number, number];
  r0?: number;
  r1?: number;
  width?: number;
  amp?: number;
  ca?: number;
  rag?: number;
  seed?: number;
};

export type AudioEventCue = {
  f: number;
  kind: string;
  gain?: number;
  pan?: number;
  dur?: number;
  lane?: "hits" | "hero" | "foley" | "amb";
  duckDb?: number;
  riseFrames?: number;
  space?: Record<string, unknown> | false;
  params?: Record<string, unknown>;
  label?: string;
};

export const SHOTS: ShotDef[] = DIRECTED_SHOTS.map((s, index) => ({
  id: index + 1,
  name: s.id,
  a: s.a,
  b: s.b,
  shot_type: s.shot_type,
  light: s.light,
  dof: { cInf: s.cInf },
}));

export const XFADE: Record<number, number> = Object.fromEntries(DIRECTED_SHOTS.map((s, i) => [i + 1, s.xfade]));

export const FLASHES: { f: number; dur: number; tint?: string }[] = [
  { f: 684, dur: 4, tint: "#ffeef2" },
  { f: 1112, dur: 5, tint: "#ff3556" },
];

export const KICKS: [number, number][] = [
  [54, 0.45],
  [84, 0.55],
  [683, 1.35],
  [1112, 1.45],
  [1374, 0.65],
  [1427, 0.55],
];

export const HIT_STOPS: HitStopCue[] = [
  { f: 683, dur: 3 },
  { f: 1112, dur: 3 },
];

export const IMPACT_FRAMES: ImpactFrameCue[] = [
  { f: 684, dur: 3, style: "bw_chromatic" },
  { f: 1112, dur: 3, style: "yutapon_wash", accentColor: "#ff2344" },
];

export const VISUAL_BEATS: { f: number; name: string }[] = [
  { f: 54, name: "grimoire_snap_open" },
  { f: 84, name: "mc_sword_hilt_grab" },
  { f: 223, name: "zero_mana_mutation_bounce" },
  { f: 333, name: "demon_slayer_drag" },
  { f: 520, name: "mc_knees_buckle" },
  { f: 602, name: "sword_mana_drain" },
  { f: 683, name: "antimagic_spell_cleave" },
  { f: 840, name: "crimson_blood_tension" },
  { f: 942, name: "liebe_void_reveal" },
  { f: 1043, name: "black_tendril_flow" },
  { f: 1110, name: "black_form_eruption" },
  { f: 1291, name: "no_mana_skin_strain" },
  { f: 1374, name: "black_form_recoil_drop" },
  { f: 1427, name: "equal_pact_fist_bump" },
  { f: 1571, name: "asta_hero_grind_finale" },
];

export const SPEEDLINES: SpeedlineCue[] = [
  { a: 668, b: 706, intensity: 0.78, color: "#0b0610", center: [0.54, 0.44], innerRadius: 0.34, style: "kanada_wedges" },
  { a: 1102, b: 1142, intensity: 0.88, color: "#ff2344", center: [0.48, 0.45], innerRadius: 0.32, style: "kanada_wedges", twistDeg: 14 },
  { a: 1490, b: 1525, intensity: 0.38, color: "#ffd88a", center: [0.46, 0.42], innerRadius: 0.38, style: "kanada_wedges" },
];

export const KITE_BOLTS: KiteBoltCue[] = [
  { a: 683, b: 697, center: [0.54, 0.44], count: 9, reach: 0.46, coreColor: "#0c0710", rimColor: "#ff2344", seed: 683 },
  { a: 1110, b: 1128, center: [0.48, 0.45], count: 11, reach: 0.52, coreColor: "#0c0710", rimColor: "#ff2344", seed: 1110 },
];

export const SLASH_CUTS: SlashScreenCutCue[] = [
  { f: 683, dur: 3, center: [0.52, 0.46], angleDeg: -26, color: "#ff4464", inkColor: "#09040b", width: 1.25 },
];

export const SHOCKWAVES: ShockwaveCue[] = [
  { f: 684, dur: 14, center: [0.54, 0.44], r0: 0.05, r1: 0.72, width: 0.06, amp: 0.025, ca: 3.6, rag: 0.12, seed: 684 },
  { f: 1112, dur: 16, center: [0.48, 0.46], r0: 0.06, r1: 0.78, width: 0.065, amp: 0.028, ca: 4.0, rag: 0.14, seed: 1112 },
];

export const USE_CHROMAO = false;
export const KUWAHARA: { a: number; b: number; strength: number; radius?: number }[] = [];

export const AUDIO_EVENTS: AudioEventCue[] = [
  { f: 4, kind: "dust", gain: 0.72, lane: "foley", dur: 0.45, label: "Empty zero-mana ash fizzle" },
  { f: 54, kind: "flap", gain: 0.9, duckDb: -2.0, lane: "hero", dur: 0.55, label: "Five-leaf grimoire snaps open" },
  { f: 84, kind: "grind", gain: 0.88, duckDb: -2.0, lane: "foley", dur: 0.65, label: "Grabbing heavy Demon-Slayer Sword" },
  { f: 223, kind: "whoosh", gain: 0.7, lane: "foley", dur: 0.4, label: "Golden mana rebounds off Asta" },
  { f: 333, kind: "clang", gain: 0.92, duckDb: -2.2, lane: "foley", params: { f: 140, t60: 0.9 }, label: "Iron weight gouges flagstones" },
  { f: 602, kind: "charge", gain: 0.9, duckDb: -2.0, lane: "hero", dur: 0.95, label: "Blade siphons ambient mana dry" },
  { f: 683, kind: "blade", riseFrames: 8, gain: 1.12, duckDb: -4.0, lane: "hits", params: { f: 240, t60: 0.8 }, label: "Anti-Magic cleave splits spell" },
  { f: 856, kind: "sub_drop", gain: 0.95, lane: "hero", dur: 0.75, label: "Twist Silence drop into Inner Void" },
  { f: 1110, kind: "arcs", riseFrames: 8, gain: 1.15, duckDb: -4.2, lane: "hits", dur: 1.1, label: "Black Form crimson-black eruption" },
  { f: 1323, kind: "body", gain: 0.92, duckDb: -2.2, lane: "foley", label: "Black Asta recoil knee collapse" },
  { f: 1427, kind: "metal", gain: 0.88, duckDb: -2.0, lane: "hero", params: { f: 320, t60: 0.9 }, label: "Asta and Liebe fist bump pact" },
];

export const kuwaharaAt = (f: number): { strength: number; radius: number } => {
  for (const k of KUWAHARA) {
    if (f >= k.a && f < k.b) return { strength: k.strength, radius: k.radius ?? 3.0 };
  }
  return { strength: 0, radius: 3.0 };
};

export const shotAt = (f: number) => SHOTS.find((s) => f >= s.a && f < s.b) ?? SHOTS[SHOTS.length - 1];

export const layersAt = (f: number): { id: number; alpha: number }[] => {
  for (let i = 1; i < SHOTS.length; i++) {
    const s = SHOTS[i];
    const x = XFADE[s.id];
    if (!x || f < s.a - x / 2 || f >= s.a + x / 2) continue;
    const alpha = glide((f - (s.a - x / 2)) / x);
    return [{ id: SHOTS[i - 1].id, alpha: 1 }, { id: s.id, alpha }];
  }
  return [{ id: shotAt(f).id, alpha: 1 }];
};

export const flashAt = (f: number): { alpha: number; color: string } => {
  for (const fl of FLASHES) {
    if (f >= fl.f && f < fl.f + fl.dur) {
      const k = 1 - (f - fl.f) / fl.dur;
      return { alpha: k * k * 0.9, color: fl.tint || "#ffffff" };
    }
  }
  return { alpha: 0, color: "#ffffff" };
};

export const shockwaveAt = (f: number): ShockwaveState | null => {
  for (const sw of SHOCKWAVES) {
    if (f >= sw.f && f < sw.f + sw.dur) {
      const u = clamp01((f - sw.f) / Math.max(1, sw.dur));
      const easeOut = 1 - Math.pow(1 - u, 2.2);
      const env = Math.sin(Math.min(1, u * 5) * Math.PI * 0.5) * Math.pow(1 - u, 1.35);
      return {
        center: sw.center ?? [0.5, 0.5],
        radius: (sw.r0 ?? 0.04) + ((sw.r1 ?? 0.62) - (sw.r0 ?? 0.04)) * easeOut,
        width: sw.width ?? 0.055,
        amp: (sw.amp ?? 0.022) * env,
        ca: sw.ca ?? 3.4,
        rag: sw.rag ?? 0.11,
        seed: (sw.seed ?? 1.0) + (f - sw.f) * 0.18,
      };
    }
  }
  return null;
};

const shotById = new Map(SHOTS.map((shot) => [shot.id, shot]));
export const lightForShot = (id: number, _f: number): EpisodeLightName => shotById.get(id)!.light;
export const framingFrameAt = (f: number) => applyHitStop(f, HIT_STOPS);

export const FRAMING_TARGETS: FramingTrack<FramingTarget> = {};
export const OCCLUDERS: FramingTrack<FramingOccluder> = {};

const degRad = (d: number) => (d * Math.PI) / 180;
const orbitPos = (target: V3, radius: number, azDeg: number, heightOffset: number): V3 => [
  target[0] + Math.sin(degRad(azDeg)) * radius,
  target[1] + heightOffset,
  target[2] + Math.cos(degRad(azDeg)) * radius,
];

// Each CAMS entry uses exact key_frames & fov values from DIRECTED_SHOTS (`PLAN.md`)
// while continuous intra-key flow maintains crisp non-tripod motion for `check-camera`.
const CAMS: Partial<Record<number, CamKey[]>> = {
  // S01 (0..54): MC in Hage Tower, push-in on empty zero-mana palms
  1: [
    { f: 0, s: (f) => { const d = Math.max(0, f - 0); return { pos: orbitPos([0.07, 1.24, 0], 3.55 - d * 0.005, 8 - d * 0.36, 0.16 - d * 0.0007), look: [0.07 - d * 0.0003, 1.22, 0.08], fov: 46, roll: 0 }; } },
    { f: 27, dur: 27, s: (f) => { const d = Math.max(0, f - 27); return { pos: orbitPos([0.07, 1.24, 0], 3.42 - d * 0.005, -2 - d * 0.36, 0.14 - d * 0.0007), look: [0.06 - d * 0.0002, 1.22, 0.1], fov: 43, roll: degRad(-1.0) }; } },
    { f: 53, dur: 26, s: (f) => { const d = Math.max(0, f - 53); return { pos: orbitPos([0.07, 1.24, 0], 3.3 - d * 0.003, -12 - d * 0.35, 0.12), look: [0.06, 1.21, 0.12], fov: 40, roll: degRad(-2.0) }; } },
  ],
  // S02 (54..215): Grimoire snaps open -> MC grabs sword hilt at f84
  2: [
    { f: 54, s: (f) => { const d = Math.max(0, f - 54); return { pos: orbitPos([-0.14, 0.94, 0.05], 4.68 + d * 0.0018, -16 + d * 0.36, 0.24 - d * 0.0007), look: [-0.18 + d * 0.0007, 0.92, 0.05 + d * 0.0005], fov: 48, roll: degRad(-1.5) }; } },
    { f: 108, dur: 54, s: (f) => { const d = Math.max(0, f - 108); return { pos: orbitPos([-0.14, 0.94, 0.05], 4.78 - d * 0.0011, 4 + d * 0.25, 0.2 - d * 0.0007), look: [-0.14 + d * 0.0007, 0.91, 0.08 + d * 0.0003], fov: 45, roll: 0 }; } },
    { f: 162, dur: 54, s: (f) => { const d = Math.max(0, f - 162); return { pos: orbitPos([-0.14, 0.94, 0.05], 4.72 - d * 0.0008, 18 + d * 0.12, 0.17 - d * 0.0004), look: [-0.1 + d * 0.001, 0.91, 0.1], fov: 42, roll: degRad(1.2) }; } },
    { f: 214, dur: 52, s: (f) => { const d = Math.max(0, f - 214); return { pos: orbitPos([-0.14, 0.94, 0.05], 4.68 - d * 0.001, 24 + d * 0.18, 0.15), look: [-0.06, 0.91, 0.12], fov: 40, roll: degRad(2.0) }; } },
  ],
  // S03 (215..319): Asta medium shot inside golden mana bounce
  3: [
    { f: 215, s: (f) => { const d = Math.max(0, f - 215); return { pos: orbitPos([0, 1.06, 0], 3.85 - d * 0.0022, -35 + d * 0.44, 0.14 + d * 0.0004), look: [0, 1.06, 0.04], fov: 42, roll: degRad(-1.5) }; } },
    { f: 265, dur: 50, s: (f) => { const d = Math.max(0, f - 265); return { pos: orbitPos([0, 1.06, 0], 3.74 - d * 0.0014, -12 + d * 0.4, 0.16 + d * 0.0004), look: [0, 1.06, 0.04], fov: 38, roll: 0 }; } },
    { f: 318, dur: 53, s: (f) => { const d = Math.max(0, f - 318); return { pos: orbitPos([0, 1.06, 0], 3.66 - d * 0.0015, 10 + d * 0.35, 0.18), look: [0, 1.06, 0.04], fov: 36, roll: degRad(1.5) }; } },
  ],
  // S04 (319..449): MC dragged forward by heavy Demon-Slayer Sword
  4: [
    { f: 319, s: (f) => { const d = Math.max(0, f - 319); return { pos: orbitPos([-0.42, 0.88, 0.36], 5.85 - d * 0.0018, 42 + d * 0.24, 0.12 - d * 0.0009), look: [-0.42 - d * 0.0003, 0.86, 0.36 + d * 0.0004], fov: 46, roll: degRad(2.0) }; } },
    { f: 384, dur: 65, s: (f) => { const d = Math.max(0, f - 384); return { pos: orbitPos([-0.42, 0.88, 0.36], 5.74 - d * 0.0018, 58 + d * 0.16, 0.06 - d * 0.0009), look: [-0.44 - d * 0.0003, 0.84, 0.38 + d * 0.0004], fov: 44, roll: degRad(3.5) }; } },
    { f: 448, dur: 64, s: (f) => { const d = Math.max(0, f - 448); return { pos: orbitPos([-0.42, 0.88, 0.36], 5.62 - d * 0.0015, 68 + d * 0.22, 0.0), look: [-0.46, 0.84, 0.4], fov: 41, roll: degRad(5.0) }; } },
  ],
  // S05 (449..544): Courtyard split contrast — foreground MC buckling vs background Asta one-arm pushups
  5: [
    { f: 449, s: (f) => { const d = Math.max(0, f - 449); return { pos: orbitPos([-0.32, 0.84, -0.18], 6.95 - d * 0.002, 16 + d * 0.22, 0.26 - d * 0.0012), look: [-0.3 - d * 0.0004, 0.82 - d * 0.0004, -0.14 + d * 0.0005], fov: 47, roll: 0 }; } },
    { f: 496, dur: 47, s: (f) => { const d = Math.max(0, f - 496); return { pos: orbitPos([-0.34, 0.84, -0.18], 6.85 - d * 0.0016, 26 + d * 0.22, 0.2 - d * 0.0008), look: [-0.34 - d * 0.0004, 0.8 - d * 0.0004, -0.12 + d * 0.0004], fov: 44, roll: degRad(1.5) }; } },
    { f: 543, dur: 47, s: (f) => { const d = Math.max(0, f - 543); return { pos: orbitPos([-0.38, 0.84, -0.14], 6.78 - d * 0.0014, 36 + d * 0.2, 0.16), look: [-0.38, 0.78, -0.1], fov: 42, roll: degRad(3.0) }; } },
  ],
  // S06 (544..649): Macro insert on Demon-Slayer crossguard + siphoning mana motes
  6: [
    { f: 544, s: (f) => { const d = Math.max(0, f - 544); return { pos: orbitPos([-0.18, 0.94, 0.36], 2.75 - d * 0.0026, 22 - d * 0.27, 0.12 - d * 0.0011), look: [-0.18, 0.94 - d * 0.0002, 0.36 + d * 0.0004], fov: 34, roll: degRad(-4.0) }; } },
    { f: 596, dur: 52, s: (f) => { const d = Math.max(0, f - 596); return { pos: orbitPos([-0.18, 0.94, 0.36], 2.62 - d * 0.0019, 8 - d * 0.3, 0.06 - d * 0.0007), look: [-0.18, 0.94, 0.36 + d * 0.0004], fov: 30, roll: degRad(-1.0) }; } },
    { f: 648, dur: 52, s: (f) => { const d = Math.max(0, f - 648); return { pos: orbitPos([-0.18, 0.94, 0.36], 2.52 - d * 0.0015, -8 - d * 0.28, 0.02), look: [-0.18, 0.94, 0.36], fov: 27, roll: degRad(2.0) }; } },
  ],
  // S07 (649..740): Rocky battlefield stepped sakuga cleave!
  7: [
    { f: 649, s: (f) => { const d = Math.max(0, f - 649); return { pos: orbitPos([0.14, 0.9, 0.28], 6.05 - d * 0.011, 118 + d * 0.45, 0.22 - d * 0.003), look: [0.14 + d * 0.002, 0.88 + d * 0.0012, 0.28 + d * 0.0008], fov: 48, roll: degRad(-5.0) }; } },
    { f: 683, dur: 34, s: (f) => { const d = Math.max(0, f - 683); return { pos: orbitPos([0.22, 0.9, 0.32], 5.72 + d * 0.005, 134 + d * 0.25, 0.1 + d * 0.001), look: [0.22 + d * 0.0007, 0.9 - d * 0.0006, 0.32 - d * 0.0007], fov: 38, roll: degRad(6.0) }; } },
    { f: 739, dur: 56, s: (f) => { const d = Math.max(0, f - 739); return { pos: orbitPos([0.28, 0.9, 0.34], 5.95 + d * 0.002, 148 + d * 0.22, 0.16), look: [0.28, 0.88, 0.34], fov: 44, roll: degRad(1.5) }; } },
  ],
  // S08 (740..856): Tight crimson dutch push pre-twist
  8: [
    { f: 740, s: (f) => { const d = Math.max(0, f - 740); return { pos: orbitPos([0, 1.18, 0.06], 2.52 - d * 0.0024, 138 + d * 0.17, 0.08 - d * 0.0003), look: [0, 1.18, 0.06], fov: 38, roll: degRad(1.0) }; } },
    { f: 798, dur: 58, s: (f) => { const d = Math.max(0, f - 798); return { pos: orbitPos([0, 1.18, 0.06], 2.38 - d * 0.0021, 148 + d * 0.17, 0.06 - d * 0.0003), look: [0, 1.19, 0.06], fov: 34, roll: degRad(2.5) }; } },
    { f: 855, dur: 57, s: (f) => { const d = Math.max(0, f - 855); return { pos: orbitPos([0, 1.2, 0.06], 2.26 - d * 0.002, 158 + d * 0.18, 0.04), look: [0, 1.2, 0.06], fov: 30, roll: degRad(4.0) }; } },
  ],
  // S09 (856..1003): Twist Silence Inner Void reveal — Liebe grinning
  9: [
    { f: 856, s: (f) => { const d = Math.max(0, f - 856); return { pos: orbitPos([0.04, 1.18, -0.05], 4.65 - d * 0.0023, 166 + d * 0.18, 0.08 + d * 0.0006), look: [0.04, 1.18, -0.05], fov: 42, roll: degRad(-3.0) }; } },
    { f: 942, dur: 86, s: (f) => { const d = Math.max(0, f - 942); return { pos: orbitPos([0.04, 1.18, -0.05], 4.45 - d * 0.0017, 182 + d * 0.23, 0.12 + d * 0.0006), look: [0.04, 1.18, -0.05], fov: 38, roll: 0 }; } },
    { f: 1002, dur: 60, s: (f) => { const d = Math.max(0, f - 1002); return { pos: orbitPos([0.04, 1.2, -0.05], 4.35 - d * 0.0015, 196 + d * 0.22, 0.16), look: [0.04, 1.2, -0.05], fov: 36, roll: degRad(3.0) }; } },
  ],
  // S10 (1003..1100): Two-shot Inner Void — Liebe streams Anti-Magic to Asta, repelling MC blue proxy
  10: [
    { f: 1003, s: (f) => { const d = Math.max(0, f - 1003); return { pos: orbitPos([-0.34, 0.98, -0.22], 5.45 - d * 0.0024, 196 + d * 0.24, 0.26 - d * 0.0008), look: [-0.34 + d * 0.0008, 0.96, -0.22 + d * 0.0004], fov: 46, roll: 0 }; } },
    { f: 1051, dur: 48, s: (f) => { const d = Math.max(0, f - 1051); return { pos: orbitPos([-0.34, 0.98, -0.22], 5.32 - d * 0.0017, 208 + d * 0.24, 0.22 - d * 0.0008), look: [-0.3 + d * 0.0008, 0.96, -0.2 + d * 0.0005], fov: 43, roll: degRad(-1.0) }; } },
    { f: 1099, dur: 48, s: (f) => { const d = Math.max(0, f - 1099); return { pos: orbitPos([-0.34, 0.98, -0.22], 5.22 - d * 0.0015, 220 + d * 0.24, 0.18), look: [-0.26, 0.96, -0.18], fov: 40, roll: degRad(-2.0) }; } },
  ],
  // S11 (1100..1208): Black Asta half-demon eruption! Low-angle surge wrapping right horn & single wing
  11: [
    { f: 1100, s: (f) => { const d = Math.max(0, f - 1100); return { pos: orbitPos([0.08, 0.98, 0.05], 7.05 - d * 0.025, -142 + d * 0.85, -0.1 + d * 0.003), look: [0.08, 0.98, 0.05], fov: 46, roll: degRad(-5.0) }; } },
    { f: 1112, dur: 12, s: (f) => { const d = Math.max(0, f - 1112); return { pos: orbitPos([0.08, 1.0, 0.05], 6.82 + d * 0.003, -130 + d * 0.25, -0.06 + d * 0.002), look: [0.08, 1.0, 0.06], fov: 35, roll: degRad(5.0) }; } },
    { f: 1160, dur: 48, s: (f) => { const d = Math.max(0, f - 1160); return { pos: orbitPos([0.08, 1.0, 0.05], 6.92 + d * 0.0012, -118 + d * 0.21, 0.04 + d * 0.0012), look: [0.08, 1.0, 0.05], fov: 40, roll: degRad(1.5) }; } },
    { f: 1207, dur: 47, s: (f) => { const d = Math.max(0, f - 1207); return { pos: orbitPos([0.08, 1.0, 0.05], 6.98 + d * 0.0015, -108 + d * 0.22, 0.1), look: [0.08, 1.0, 0.05], fov: 42, roll: degRad(-2.0) }; } },
  ],
  // S12 (1208..1318): Tight 3/4 closeup on Black Asta straining without Mana Skin
  12: [
    { f: 1208, s: (f) => { const d = Math.max(0, f - 1208); return { pos: orbitPos([0.0, 1.14, -0.05], 2.92 - d * 0.002, -105 + d * 0.25, 0.08 - d * 0.0004), look: [0.0, 1.14, -0.05], fov: 34, roll: degRad(2.0) }; } },
    { f: 1260, dur: 52, s: (f) => { const d = Math.max(0, f - 1260); return { pos: orbitPos([0.0, 1.14, -0.05], 2.78 - d * 0.0015, -92 + d * 0.24, 0.06 - d * 0.0003), look: [0.0, 1.14, -0.05], fov: 32, roll: degRad(3.5) }; } },
    { f: 1317, dur: 57, s: (f) => { const d = Math.max(0, f - 1317); return { pos: orbitPos([0.0, 1.14, -0.05], 2.68 - d * 0.0015, -78 + d * 0.24, 0.04), look: [0.0, 1.14, -0.05], fov: 30, roll: degRad(5.0) }; } },
  ],
  // S13 (1318..1415): Recoil drop onto one knee on rocky battlefield
  13: [
    { f: 1318, s: (f) => { const d = Math.max(0, f - 1318); return { pos: orbitPos([0.34, 0.72, 0.18], 5.95 + d * 0.0035, -70 + d * 0.25, 0.28 + d * 0.0014), look: [0.34, 0.72, 0.18], fov: 44, roll: degRad(3.0) }; } },
    { f: 1374, dur: 56, s: (f) => { const d = Math.max(0, f - 1374); return { pos: orbitPos([0.34, 0.7, 0.18], 6.12 + d * 0.004, -56 + d * 0.25, 0.36 + d * 0.0015), look: [0.34, 0.7, 0.18], fov: 46, roll: degRad(1.5) }; } },
    { f: 1414, dur: 40, s: (f) => { const d = Math.max(0, f - 1414); return { pos: orbitPos([0.34, 0.68, 0.18], 6.22 + d * 0.003, -46 + d * 0.25, 0.42), look: [0.34, 0.68, 0.18], fov: 48, roll: 0 }; } },
  ],
  // S14 (1415..1490): Inner Void equal-pact fist bump between Asta & Liebe
  14: [
    { f: 1415, s: (f) => { const d = Math.max(0, f - 1415); return { pos: orbitPos([0.04, 1.02, 0.05], 5.55 - d * 0.0065, -42 + d * 0.52, 0.14 - d * 0.0013), look: [0.04, 1.02, 0.05], fov: 40, roll: degRad(-1.5) }; } },
    { f: 1444, dur: 29, s: (f) => { const d = Math.max(0, f - 1444); return { pos: orbitPos([0.04, 1.04, 0.05], 5.38 + d * 0.0042, -26 + d * 0.26, 0.1 + d * 0.0004), look: [0.04, 1.04, 0.06], fov: 36, roll: 0 }; } },
    { f: 1489, dur: 45, s: (f) => { const d = Math.max(0, f - 1489); return { pos: orbitPos([0.04, 1.04, 0.05], 5.52 + d * 0.003, -14 + d * 0.26, 0.12), look: [0.04, 1.04, 0.05], fov: 42, roll: degRad(1.5) }; } },
  ],
  // S15 (1490..1595): Hero Finale — 1.55 m Asta shoulder-resting Demon-Slayer Sword beside 1.74 m MC
  15: [
    { f: 1490, s: (f) => { const d = Math.max(0, f - 1490); return { pos: orbitPos([-0.08, 0.94, 0], 5.45 - d * 0.0026, -18 + d * 0.26, -0.06 + d * 0.0004), look: [-0.08, 0.94, 0.02], fov: 44, roll: degRad(-2.0) }; } },
    { f: 1542, dur: 52, s: (f) => { const d = Math.max(0, f - 1542); return { pos: orbitPos([-0.08, 0.95, 0], 5.32 - d * 0.0019, -4 + d * 0.3, -0.04 + d * 0.0004), look: [-0.08, 0.95, 0.02], fov: 40, roll: degRad(-1.0) }; } },
    { f: 1594, dur: 52, s: (f) => { const d = Math.max(0, f - 1594); return { pos: orbitPos([-0.08, 0.96, 0], 5.22 - d * 0.0018, 12 + d * 0.28, -0.02), look: [-0.08, 0.96, 0.02], fov: 38, roll: 0 }; } },
  ],
};

const FOCUS_POINTS: Partial<Record<number, (f: number) => V3>> = {
  1: () => [0, 1.38, 0.06],
  3: () => [0, 1.24, 0.05],
  6: () => [0.1, 1.02, 0.22],
  8: () => [0, 1.24, 0.06],
  9: () => [0, 1.38, 0.05],
  11: () => [0, 1.24, 0.05],
  12: () => [0, 1.24, 0.06],
  14: () => [0, 1.18, 0.08],
};

export const camAt = (id: number, f: number, presentationFrame = f): CamState => {
  const keys = CAMS[id];
  if (!keys?.length) throw new Error("Author camera keys for shot " + shotById.get(id)?.name);
  return applyImpactKicks15Hz(runCamKeys(keys, f), presentationFrame, KICKS);
};

export const cameraCutBetween = (id: number, a: number, b: number) =>
  CAMS[id]?.some((key) => key.cut && a < key.f && key.f <= b) ?? false;

export const cameraKeysForShot = (id: number) =>
  CAMS[id]?.map((key) => ({ f: key.f, fov: key.s(key.f).fov ?? 40 })) ?? [];

export const dofAt = (id: number, f: number): { cInf: number; focusDist?: number } => {
  const { cInf, focusDist } = shotById.get(id)!.dof;
  const point = FOCUS_POINTS[id]?.(f);
  return { cInf, focusDist: focusDist ?? (point && focusOnPoint(camAt(id, f), point)) };
};

export const opticsAt = (id: number, _f: number): FilmOpticsFrame | undefined => {
  if (id === 7 || id === 11) {
    return { halationAmount: 0.28, cornerCA: 1.05, blackLift: 0.01 };
  }
  if (id === 9 || id === 10 || id === 14) {
    return { halationAmount: 0.24, cornerCA: 0.9, blackLift: 0.014 };
  }
  return undefined;
};

export const gradeBlendAt = (_id: number, _f: number): GradeBlend | undefined => undefined;
export const lightBlendAt = (_id: number, _f: number): LightBlend | undefined => undefined;

export const LOOK_CHECK_FRAMES: number[] = [
  12, 54, 84, 150, 248, 389, 520, 602, 684, 798, 942, 1051, 1112, 1260, 1374, 1444, 1545,
];

export const VFX_COMPARE_FRAMES: number[] = [4, 54, 248, 602, 684, 798, 1043, 1112, 1340, 1444];

export type GripLedgerEntry = {
  id: string;
  owner: "hand" | "world" | "released" | "none";
  a: number;
  b: number;
  char_id?: string;
  prop_id?: string;
};

export const GRIP_LEDGER: GripLedgerEntry[] = [
  { id: "unarmed", owner: "none", a: 0, b: 84 },
  { id: "mc_demon_slayer_drag", owner: "hand", a: 84, b: 215, char_id: "mc", prop_id: "demon_slayer_sword" },
  { id: "unarmed", owner: "none", a: 215, b: 319 },
  { id: "mc_demon_slayer_drag", owner: "hand", a: 319, b: 544, char_id: "mc", prop_id: "demon_slayer_sword" },
  { id: "asta_demon_slayer_block", owner: "hand", a: 544, b: 649, char_id: "asta", prop_id: "demon_slayer_sword" },
  { id: "asta_demon_slayer_slash", owner: "hand", a: 649, b: 740, char_id: "asta", prop_id: "demon_slayer_sword" },
  { id: "asta_demon_slayer_block", owner: "hand", a: 740, b: 856, char_id: "asta", prop_id: "demon_slayer_sword" },
  { id: "unarmed", owner: "none", a: 856, b: 1100 },
  { id: "asta_demon_slayer_slash", owner: "hand", a: 1100, b: 1208, char_id: "asta", prop_id: "demon_slayer_sword" },
  { id: "asta_demon_slayer_block", owner: "hand", a: 1208, b: 1318, char_id: "asta", prop_id: "demon_slayer_sword" },
  { id: "asta_demon_slayer_drag", owner: "hand", a: 1318, b: 1415, char_id: "asta", prop_id: "demon_slayer_sword" },
  { id: "unarmed", owner: "none", a: 1415, b: 1490 },
  { id: "asta_demon_slayer_shoulder", owner: "hand", a: 1490, b: 1595, char_id: "asta", prop_id: "demon_slayer_sword" },
];

export type DeliberateHoldSpec = {
  a: number;
  b: number;
  reason: string;
  reviewer: string;
};

export const DELIBERATE_HOLDS: DeliberateHoldSpec[] = [];
