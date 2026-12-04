import type { EpisodeLightName, LightBlend } from "./lights";
import type { GradeBlend } from "../bridge/grade";
import { DIRECTED_SHOTS } from "./directing_data";
import type { FilmOpticsFrame, ShockwaveState } from "../bridge/filmoptics";
import {
  CamKey,
  CamState,
  V3,
  applyImpactKicks15Hz,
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
export const EPISODE_POWER_COLOR = "#38d8ff";
export const EPISODE_POWER_CORE = "#eefcff";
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
  id: index + 1, name: s.id, a: s.a, b: s.b, shot_type: s.shot_type, light: s.light, dof: { cInf: s.cInf },
}));

export const XFADE: Record<number, number> = Object.fromEntries(DIRECTED_SHOTS.map((s, i) => [i + 1, s.xfade]));
export const FLASHES: { f: number; dur: number; tint?: string }[] = [];
export const KICKS: [number, number][] = [];
export const IMPACT_FRAMES: ImpactFrameCue[] = [];
// Meaningful nonverbal actions or reveals that land between shot transitions.
export const VISUAL_BEATS: { f: number; name: string }[] = [];
export const SPEEDLINES: SpeedlineCue[] = [];
export const KITE_BOLTS: KiteBoltCue[] = [];
export const SLASH_CUTS: SlashScreenCutCue[] = [];
export const HIT_STOPS: HitStopCue[] = [];
export const SHOCKWAVES: ShockwaveCue[] = [];
export const USE_CHROMAO = false; // Set true to enable chromatic N8AO architectural & character contact shadows!
export const KUWAHARA: { a: number; b: number; strength: number; radius?: number }[] = []; // Optional painterly brush pass!

// Picture-locked audio cues extracted automatically via `whatif_cli.py extract-events` into `audio/events.json`!
export const AUDIO_EVENTS: AudioEventCue[] = [];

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

// Author these tracks against the locked shot IDs, including overlap handles.
// Use bounds for every visible critical subject and prop, with explicit eyes/contact points.
export const FRAMING_TARGETS: FramingTrack<FramingTarget> = {};
export const OCCLUDERS: FramingTrack<FramingOccluder> = {};
const CAMS: Partial<Record<number, CamKey[]>> = {};
const FOCUS_POINTS: Partial<Record<number, (f: number) => V3>> = {};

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

// Use global presentation frame f for lighting and optics. Use framingFrameAt for held camera/action.
export const opticsAt = (_id: number, _f: number): FilmOpticsFrame | undefined => undefined;
export const gradeBlendAt = (_id: number, _f: number): GradeBlend | undefined => undefined;
export const lightBlendAt = (_id: number, _f: number): LightBlend | undefined => undefined;

// Midpoints, camera keys and beat anchors supplement any authored LookCheck extremes.
export const LOOK_CHECK_FRAMES: number[] = DIRECTED_SHOTS.flatMap((s) => [
  Math.floor((s.a + s.b - 1) / 2), ...s.key_frames, ...s.anchors.map((cue) => cue.action_frame),
]);

export type GripLedgerEntry = {
  id: string;
  owner: "hand" | "world" | "released" | "none";
  a: number;
  b: number;
  char_id?: string;
  prop_id?: string;
};

// Explicit shot-level contact ledger (replace "none" entry when hero props are active so check-grips --require-grips verifies every frame).
export const GRIP_LEDGER: GripLedgerEntry[] = [{ id: "unarmed", owner: "none", a: 0, b: TOTAL }];

export type DeliberateHoldSpec = {
  a: number;
  b: number;
  reason: string;
  reviewer: string;
};

// Optional reviewed stationary-camera beat exceptions for check-camera (never leave reviewer/reason blank).
export const DELIBERATE_HOLDS: DeliberateHoldSpec[] = [];
