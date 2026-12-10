import type { EpisodeLightName, LightBlend } from "./lights";
import type { GradeBlend } from "../bridge/grade";
import { DIRECTED_SHOTS } from "./directing_data";
import type { FilmOpticsFrame, ShockwaveState } from "../bridge/filmoptics";
import {
  CamKey,
  CamState,
  V3,
  applyImpactKicks15Hz,
  dollyPush,
  FramingOccluder,
  FramingTarget,
  FramingTrack,
  focusOnPoint,
  glide,
  pushK,
  runCamKeys,
} from "./cam3d_core";
import { applyHitStop, HitStopCue, ImpactFrameCue, KiteBoltCue, SlashScreenCutCue, SpeedlineCue } from "./sakuga_fx";

export const FPS = 30;
export const TOTAL: number = DIRECTED_SHOTS[DIRECTED_SHOTS.length - 1].b;
export const GUEST_SVG_PATH = "assets/characters/saitama/guest_master.svg";
export const EPISODE_POWER_COLOR = "#ff5b2e";
export const EPISODE_POWER_CORE = "#fff5d6";
export const CHAR_LIGHT_CAMERA_BIAS = 0.35;
export const THUMB_FRAME = 768;
export { glide };
export type { CamState, V3 };

export const clamp01 = (x: number) => Math.max(0, Math.min(1, x));

// 4 Distinct Physical Set Zones in World Space
export const ZONE1_X = 0;   // Z-City Apartment Interior (S01, S02)
export const ZONE2_X = 30;  // Sunlit Z-City Boulevard (S03, S04)
export const ZONE3_X = 60;  // Shattered Battle Crater (S05, S06, S07, S08)
export const ZONE4_X = 90;  // Dusk Z-City Rooftop & Bargain Mart Storefront (S09, S10)

/** Shared physical locomotion helper so camera, cast, and world VFX lock to Saitama's real 3D movement! */
export function saitamaSprintZ(f: number): number {
  const u = clamp01((f - 324) / Math.max(1, 470 - 324));
  return 1.2 - u * 3.0; // Sprints 3 full metres forward down Z-City Boulevard!
}

export function saitamaWalkZ(f: number): number {
  const u = clamp01((f - 1298) / Math.max(1, 1396 - 1298));
  return 1.05 * (1 - u); // Walks calmly 1.05 m up to Bargain Mart storefront before f1400!
}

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

// Independent Grip Ledger verified by `check-grips --require-grips`!
export const GRIP_LEDGER = {
  intervals: [
    { id: "mug_grip", owner: "hand", a: 124, b: 179 },
    { id: "bag_grip", owner: "hand", a: 324, b: 470 },
    { id: "bag_grip", owner: "hand", a: 1298, b: 1482 },
  ],
};

export const FLASHES: { f: number; dur: number; tint?: string }[] = [
  { f: 61, dur: 4, tint: "#fff7dc" },
  { f: 476, dur: 4, tint: "#ffb466" },
  { f: 755, dur: 5, tint: "#fff2c6" },
  { f: 803, dur: 4, tint: "#ffe6a8" },
  { f: 1408, dur: 3, tint: "#fff2a8" },
];

// Crisp 7-frame 15 Hz sign-alternating impact kicks (mromidev motion.md grammar!)
export const KICKS: [number, number][] = [
  [61, 1.0],
  [138, 0.55],
  [179, 0.50],
  [264, 0.65],
  [426, 0.50],
  [476, 1.25],
  [611, 0.65],
  [755, 1.50],
  [803, 0.90],
  [1408, 0.70],
  [1460, 0.55],
];

export const IMPACT_FRAMES: ImpactFrameCue[] = [
  { f: 61, dur: 2, style: "bw_invert" },
  { f: 755, dur: 3, style: "yutapon_wash", accentColor: "#ff3828" },
];

export const VISUAL_BEATS: { f: number; name: string }[] = [
  { f: 10, name: "reach_doorknob" },
  { f: 32, name: "cut_reach_knob" },
  { f: 61, name: "door_shatter" },
  { f: 74, name: "shock_recoil" },
  { f: 138, name: "tile_crack" },
  { f: 179, name: "toothbrush_vaporize" },
  { f: 216, name: "cut_wince_empty_hand" },
  { f: 264, name: "sneeze_wall_bend" },
  { f: 326, name: "cabbage_sprint" },
  { f: 378, name: "cabbage_sale_banner_pass" },
  { f: 426, name: "sonic_super_leap" },
  { f: 476, name: "titan_drop" },
  { f: 538, name: "mc_freeze_reaction" },
  { f: 611, name: "plasma_blast" },
  { f: 707, name: "deadpan_unblinking" },
  { f: 755, name: "serious_punch" },
  { f: 803, name: "cloud_split" },
  { f: 903, name: "mc_disbelief" },
  { f: 938, name: "glove_glance" },
  { f: 1047, name: "twist_monochrome_drain" },
  { f: 1176, name: "rooftop_closeup_curse" },
  { f: 1350, name: "storefront_approach" },
  { f: 1402, name: "sale_ended_stun" },
  { f: 1408, name: "sale_ended_panic" },
  { f: 1460, name: "final_sale_payoff" },
];

export const SPEEDLINES: SpeedlineCue[] = [
  { a: 328, b: 465, color: "#ffe054", intensity: 0.65, innerRadius: 0.35, style: "kanada_wedges" },
  { a: 748, b: 845, color: "#ff4d38", intensity: 0.85, innerRadius: 0.34, style: "kanada_wedges" },
  { a: 1408, b: 1482, color: "#ffd84d", intensity: 0.62, innerRadius: 0.36, style: "kanada_wedges" },
];

export const KITE_BOLTS: KiteBoltCue[] = [];
export const SLASH_CUTS: SlashScreenCutCue[] = [];
export const HIT_STOPS: HitStopCue[] = [];

export const SHOCKWAVES: ShockwaveCue[] = [
  { f: 61, dur: 10, center: [0.46, 0.50], r0: 0.04, r1: 0.56, amp: 0.018 },
  { f: 476, dur: 12, center: [0.54, 0.48], r0: 0.05, r1: 0.64, amp: 0.024 },
  { f: 755, dur: 18, center: [0.38, 0.50], r0: 0.04, r1: 0.85, amp: 0.032, ca: 4.2 },
];

export const USE_CHROMAO = false;
export const KUWAHARA: { a: number; b: number; strength: number; radius?: number }[] = [];

export const AUDIO_EVENTS: AudioEventCue[] = [
  { f: 61, kind: "impact", lane: "hits", label: "door_shatter" },
  { f: 138, kind: "crack", lane: "foley", label: "tile_crack" },
  { f: 179, kind: "snap", lane: "foley", label: "toothbrush_pop" },
  { f: 264, kind: "whoosh", lane: "hero", label: "sneeze_gust" },
  { f: 326, kind: "whoosh", lane: "hero", label: "sonic_dash" },
  { f: 476, kind: "boom", lane: "hits", label: "titan_land" },
  { f: 611, kind: "beam", lane: "hero", label: "energy_blast" },
  { f: 755, kind: "boom", lane: "hits", label: "serious_punch" },
  { f: 803, kind: "whoosh", lane: "hero", label: "cloud_split" },
  { f: 1408, kind: "sting", lane: "hits", label: "sale_sting" },
];

export const OPENING_STRIP_FRAMES = [0, 18, 34, 56, 63, 74, 84];
export const LOOK_CHECK_FRAMES = [10, 42, 63, 76, 138, 174, 224, 266, 350, 392, 434, 505, 558, 650, 712, 762, 815, 920, 944, 1065, 1200, 1350, 1412, 1468];
export const VFX_COMPARE_FRAMES = [63, 645, 762, 815];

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
      return { alpha: k * k * 0.40, color: fl.tint || "#ffffff" };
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

// =============================================================================
// VIRAL MROMIDEV CAMERA GRAMMAR:
// - Hard cuts (`cut: true`) on major reframes & comic beats (~every 1.6s!)
// - Symmetric ease-in-out glides (`dur: 20-26f`) for continuous emphasis moves
// - Continuous hypnotic forward push-ins (`dollyPush(..., pushK(...))`) on EVERY hold
// - Punch-word surge (`punch = 0.0062..0.0070`) on hooks & punchlines
// - ZERO lazy-Susan sideways wobble, ZERO cheap 6-frame snaps!
// =============================================================================
const CAMS: Partial<Record<number, CamKey[]>> = {
  // S01_door_shatter (0..124) — 4 punchy framings in 4.1s!
  1: [
    {
      f: 0,
      s: (f) => dollyPush([ZONE1_X - 0.85, 1.08, 4.95], [ZONE1_X - 0.05, 1.02, 0], pushK(f, 0, 0.0028), { fov: 40, roll: -0.015 }),
    },
    {
      f: 32,
      cut: true,
      s: (f) => dollyPush([ZONE1_X - 1.40, 1.12, 5.40], [ZONE1_X - 0.22, 1.05, -0.10], pushK(f, 32, 0.0026, 0.0062, 24), { fov: 34, roll: -0.030 }),
    },
    {
      f: 61,
      cut: true,
      s: (f) => dollyPush([ZONE1_X + 0.65, 1.08, 5.10], [ZONE1_X + 0.05, 1.03, 0], pushK(f, 61, 0.0022), { fov: 42, roll: 0.038 }),
    },
    {
      f: 72,
      cut: true,
      s: (f) => dollyPush([ZONE1_X + 0.42, 1.10, 4.95], [ZONE1_X + 0.12, 1.04, 0], pushK(f, 72, 0.0026, 0.0062, 32), { fov: 36, roll: -0.025 }),
    },
  ],

  // S02_apt_fragile (124..324) — 4 razor-sharp comic cut beats (stomp -> toothbrush -> empty-hand wince -> wall sneeze)!
  2: [
    {
      f: 124,
      s: (f) => dollyPush([ZONE1_X - 1.15, 0.96, 5.05], [ZONE1_X + 0.04, 1.02, 0], pushK(f, 124, 0.0025, 0.0066, 22), { fov: 36, roll: -0.025 }),
    },
    {
      f: 164,
      cut: true,
      s: (f) => dollyPush([ZONE1_X - 0.65, 1.15, 5.15], [ZONE1_X + 0.04, 1.11, 0], pushK(f, 164, 0.0026, 0.0068, 22), { fov: 30, roll: 0.022 }),
    },
    {
      f: 216,
      cut: true,
      s: (f) => dollyPush([ZONE1_X + 1.05, 1.14, 5.15], [ZONE1_X + 0.04, 1.09, 0], pushK(f, 216, 0.0024), { fov: 32, roll: -0.020 }),
    },
    {
      f: 254,
      cut: true,
      s: (f) => dollyPush([ZONE1_X + 0.55, 1.06, 4.95], [ZONE1_X + 0.04, 0.98, 0], pushK(f, 254, 0.0024, 0.0062, 28), { fov: 40, roll: 0.032 }),
    },
  ],

  // S03_cabbage_dash (324..470) — 3 dynamic tracking framings locked to Saitama's real 3D sprint forward + sonic leap!
  3: [
    {
      f: 324,
      s: (f) => {
        const sz = saitamaSprintZ(f);
        return dollyPush([ZONE2_X - 1.55, 0.96, sz + 4.55], [ZONE2_X, 1.02, sz], pushK(f, 324, 0.0026), { fov: 42, roll: -0.038 });
      },
    },
    {
      f: 378,
      cut: true,
      s: (f) => {
        const sz = saitamaSprintZ(f);
        return dollyPush([ZONE2_X + 1.35, 1.04, sz + 4.85], [ZONE2_X, 1.04, sz], pushK(f, 378, 0.0028, 0.0068, 28), { fov: 36, roll: 0.035 });
      },
    },
    {
      f: 426,
      cut: true,
      s: (f) => {
        const sz = saitamaSprintZ(f);
        return dollyPush([ZONE2_X - 1.15, 0.88, sz + 4.85], [ZONE2_X, 1.16, sz], pushK(f, 426, 0.0024, 0.0060, 24), { fov: 44, roll: -0.042 });
      },
    },
  ],

  // S04_titan_drop (470..608) — Titan slam wide -> smooth 22f roll glide -> tight MC/Saitama reaction cut!
  4: [
    {
      f: 470,
      s: (f) => dollyPush([ZONE2_X - 1.45, 0.94, 6.45], [ZONE2_X + 0.05, 1.24, -0.45], pushK(f, 470, 0.0022, 0.0065, 22), { fov: 46, roll: -0.042 }),
    },
    {
      f: 502,
      dur: 22,
      s: (f) => dollyPush([ZONE2_X + 0.95, 1.06, 6.35], [ZONE2_X + 0.05, 1.22, -0.35], pushK(f, 502, 0.0024), { fov: 44, roll: 0.030 }),
    },
    {
      f: 538,
      cut: true,
      s: (f) => dollyPush([ZONE2_X + 0.85, 1.12, 6.95], [ZONE2_X + 0.06, 1.10, -0.10], pushK(f, 538, 0.0024, 0.0055, 28), { fov: 38, roll: -0.028 }),
    },
  ],

  // S05_blast_tank (608..728) — Wide blast -> smooth 24f glide -> intense unblinking deadpan face close-up!
  5: [
    {
      f: 608,
      s: (f) => dollyPush([ZONE3_X + 1.65, 1.06, 4.75], [ZONE3_X, 1.06, 0], pushK(f, 608, 0.0028, 0.0062, 24), { fov: 42, roll: -0.030 }),
    },
    {
      f: 654,
      dur: 24,
      s: (f) => dollyPush([ZONE3_X + 0.55, 1.18, 4.20], [ZONE3_X, 1.16, 0], pushK(f, 654, 0.0030), { fov: 34, roll: 0.015 }),
    },
    {
      f: 695,
      dur: 20,
      s: (f) => dollyPush([ZONE3_X - 0.08, 1.24, 3.85], [ZONE3_X, 1.23, 0], pushK(f, 695, 0.0025, 0.0055, 22), { fov: 28, roll: 0.0 }),
    },
  ],

  // S06_serious_punch (728..868) — Coiled windup -> hard cut out of Yutapon impact frame to hero punch -> hard cut to cloud split!
  6: [
    {
      f: 728,
      s: (f) => dollyPush([ZONE3_X - 0.95, 1.10, 6.25], [ZONE3_X - 0.34, 1.06, 0], pushK(f, 728, 0.0028, 0.0064, 22), { fov: 34, roll: -0.035 }),
    },
    {
      f: 758,
      cut: true,
      s: (f) => dollyPush([ZONE3_X + 0.65, 1.04, 6.55], [ZONE3_X - 0.44, 1.06, 0], pushK(f, 758, 0.0022), { fov: 36, roll: 0.042 }),
    },
    {
      f: 803,
      cut: true,
      s: (f) => dollyPush([ZONE3_X + 1.55, 0.88, 6.45], [ZONE3_X - 0.44, 1.14, 0], pushK(f, 803, 0.0022, 0.0056, 26), { fov: 44, roll: -0.038 }),
    },
  ],

  // S07_zero_effort (868..964) — 3 crisp cut beats matching the 3 punchy lines ("No stamina" / "No broken" / "Zero effort")!
  7: [
    {
      f: 868,
      s: (f) => dollyPush([ZONE3_X - 1.15, 1.06, 6.35], [ZONE3_X - 0.14, 1.00, -0.05], pushK(f, 868, 0.0026), { fov: 38, roll: -0.018 }),
    },
    {
      f: 903,
      cut: true,
      s: (f) => dollyPush([ZONE3_X + 0.75, 1.08, 6.55], [ZONE3_X - 0.12, 1.04, -0.05], pushK(f, 903, 0.0026), { fov: 34, roll: 0.020 }),
    },
    {
      f: 936,
      cut: true,
      s: (f) => dollyPush([ZONE3_X - 0.35, 1.10, 6.95], [ZONE3_X - 0.10, 1.06, -0.05], pushK(f, 936, 0.0024, 0.0052, 22), { fov: 32, roll: -0.015 }),
    },
  ],

  // S08_twist_silence (964..1104) — Quiet hypnotic rising monochrome pullback across the 1.8s Twist Silence!
  8: [
    {
      f: 964,
      s: (f) => dollyPush([ZONE3_X + 0.35, 1.10, 4.65], [ZONE3_X, 1.00, 0], pushK(f, 964, -0.0020), { fov: 40, roll: 0 }),
    },
    {
      f: 1047,
      dur: 24,
      s: (f) => dollyPush([ZONE3_X - 0.45, 1.34, 5.45], [ZONE3_X, 0.94, 0], pushK(f, 1047, -0.0022), { fov: 44, roll: 0 }),
    },
  ],

  // S09_limiter_curse (1104..1298) — 3 evocative twilight rooftop beats!
  9: [
    {
      f: 1104,
      s: (f) => dollyPush([ZONE4_X - 1.45, 1.14, 4.55], [ZONE4_X - 0.06, 1.08, 0], pushK(f, 1104, 0.0022), { fov: 38, roll: -0.012 }),
    },
    {
      f: 1176,
      cut: true,
      s: (f) => dollyPush([ZONE4_X + 0.85, 1.18, 4.65], [ZONE4_X - 0.05, 1.18, 0], pushK(f, 1176, 0.0022, 0.0045, 24), { fov: 32, roll: 0.012 }),
    },
    {
      f: 1242,
      dur: 24,
      s: (f) => dollyPush([ZONE4_X + 1.55, 1.16, 4.55], [ZONE4_X - 0.05, 1.14, 0], pushK(f, 1242, 0.0020), { fov: 36, roll: 0.0 }),
    },
  ],

  // S10_missed_sale (1298..1482) — Calm dusk walk-up -> hard cut on SALE ENDED stun -> comedic punch-in dead-on "sale"!
  10: [
    {
      f: 1298,
      s: (f) => {
        const wz = saitamaWalkZ(f);
        return dollyPush([ZONE4_X + 1.15, 1.06, wz + 4.75], [ZONE4_X, 1.04, wz], pushK(f, 1298, 0.0024), { fov: 40, roll: -0.018 });
      },
    },
    {
      f: 1400,
      cut: true,
      s: (f) => dollyPush([ZONE4_X - 0.45, 1.08, 4.95], [ZONE4_X, 1.06, 0], pushK(f, 1400, 0.0026, 0.0066, 26), { fov: 38, roll: 0.042 }),
    },
    {
      f: 1458,
      cut: true,
      s: (f) => dollyPush([ZONE4_X + 0.35, 1.10, 4.95], [ZONE4_X, 1.06, 0], pushK(f, 1458, 0.0030, 0.0072, 22), { fov: 36, roll: -0.038 }),
    },
  ],
};

const FOCUS_POINTS: Partial<Record<number, (f: number) => V3>> = {
  2: () => [ZONE1_X, 1.32, 0],
  5: () => [ZONE3_X, 1.36, 0],
  7: () => [ZONE3_X, 1.32, 0],
  9: () => [ZONE4_X, 1.32, 0],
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
  const target = FOCUS_POINTS[id]?.(f);
  return { cInf, focusDist: target ? focusOnPoint(camAt(id, f), target) : focusDist };
};

export function gradeBlendAt(_id: number, _f: number): GradeBlend | undefined {
  return undefined;
}

export function lightBlendAt(_id: number, _f: number): LightBlend | undefined {
  return undefined;
}

export function opticsAt(id: number, f: number): FilmOpticsFrame | undefined {
  if (id === 6 && f >= 755 && f < 825) {
    return { halationAmount: 0.30, cornerCA: 1.35, grainAmount: 0.0 };
  }
  if (id === 8) {
    return { halationAmount: 0.12, cornerCA: 0.5, grainAmount: 0.0 };
  }
  return undefined;
}

export const ALL_SHOTS = SHOTS.map((s) => ({
  id: s.id,
  name: s.name,
  a: s.a,
  b: s.b,
  dur_s: Number(((s.b - s.a) / FPS).toFixed(2)),
  shot_type: s.shot_type,
  light: s.light,
}));
