import type { EpisodeLightName, LightBlend } from "./lights";
import type { GradeBlend } from "../bridge/grade";
import { DIRECTED_SHOTS } from "./directing_data";
import { BLOCKING } from "./gojo_blocking";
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
export const VISUAL_BEATS: { f: number; name: string }[] = [{"f":0,"name":"Near impact"},{"f":18,"name":"Coffee slows"},{"f":62,"name":"Reverse flinch"},{"f":124,"name":"Cup rotates at the boundary"},{"f":171,"name":"Eye light changes"},{"f":238,"name":"MC studies his raised fingers"},{"f":313,"name":"A second streak decelerates"},{"f":357,"name":"Depth separates moving rain"},{"f":397,"name":"Cobalt attraction"},{"f":422,"name":"Debris converges"},{"f":448,"name":"Crimson repulsion"},{"f":476,"name":"Airfront clears"},{"f":513,"name":"Blue meets red"},{"f":546,"name":"Violet travel"},{"f":570,"name":"Ground trail fades"},{"f":584,"name":"Domain opens"},{"f":641,"name":"Distance folds"},{"f":707,"name":"Information accumulates"},{"f":754,"name":"Target attempts a second step"},{"f":791,"name":"Practical glints on the lenses"},{"f":829,"name":"A patron crosses behind"},{"f":859,"name":"Cursed-energy lines resolve"},{"f":914,"name":"World falls into select focus"},{"f":961,"name":"Pulse remains concentrated"},{"f":1017,"name":"Final filament decays"},{"f":1073,"name":"Glasses lowered"},{"f":1098,"name":"Room crowds inward"},{"f":1173,"name":"Glasses reseat and audio drops"},{"f":1207,"name":"Blindfold match cut"},{"f":1270,"name":"Face relaxes"},{"f":1322,"name":"Self-healing pulse"},{"f":1401,"name":"Infinity stays active"},{"f":1441,"name":"Night rooftop"},{"f":1465,"name":"Friend reaches"},{"f":1520,"name":"MC leaves protection active"},{"f":1560,"name":"Hand stalls"},{"f":1629,"name":"Eye line holds the choice"},{"f":1657,"name":"Infinity releases"},{"f":1728,"name":"Handclasp"}];
export const SPEEDLINES: SpeedlineCue[] = [];
export const KITE_BOLTS: KiteBoltCue[] = [];
export const SLASH_CUTS: SlashScreenCutCue[] = [];
export const HIT_STOPS: HitStopCue[] = [];
export const SHOCKWAVES: ShockwaveCue[] = [
  {f:18,dur:16,center:[.67,.42],r0:.025,r1:.29,width:.036,amp:.015,ca:1.1,rag:.03,seed:9},
  {f:448,dur:28,center:[.52,.49],r0:.045,r1:.77,width:.065,amp:.031,ca:2.8,rag:.10,seed:11},
  {f:546,dur:28,center:[.55,.58],r0:.032,r1:.86,width:.065,amp:.024,ca:3.2,rag:.14,seed:13},
];
export const USE_CHROMAO = false; // Set true to enable chromatic N8AO architectural & character contact shadows!
export const KUWAHARA: { a: number; b: number; strength: number; radius?: number }[] = []; // Optional painterly brush pass!

// Picture-locked audio cues extracted automatically via `whatif_cli.py extract-events` into `audio/events.json`!
export const AUDIO_EVENTS: AudioEventCue[] = [
  {
    "f": 18,
    "kind": "file",
    "dur": 0.85,
    "lane": "hero",
    "gain": 0.62,
    "label": "infinity_coffee_skid",
    "params": {
      "file": "infinity_coffee_skid"
    }
  },
  {
    "f": 397,
    "kind": "file",
    "dur": 1.2,
    "lane": "hero",
    "gain": 0.62,
    "label": "blue_inward_gravel",
    "params": {
      "file": "blue_inward_gravel"
    }
  },
  {
    "f": 448,
    "kind": "file",
    "dur": 1,
    "lane": "hero",
    "gain": 0.62,
    "label": "red_pressure_recoil",
    "params": {
      "file": "red_pressure_recoil"
    }
  },
  {
    "f": 513,
    "kind": "file",
    "dur": 1.55,
    "lane": "hero",
    "gain": 0.62,
    "label": "purple_convergence",
    "params": {
      "file": "purple_convergence"
    }
  },
  {
    "f": 584,
    "kind": "file",
    "dur": 1.3,
    "lane": "hero",
    "gain": 0.62,
    "label": "void_information_swell",
    "params": {
      "file": "void_information_swell"
    }
  },
  {
    "f": 1074,
    "kind": "file",
    "dur": 3.05,
    "lane": "hero",
    "gain": 0.62,
    "label": "cafe_sensory_pressure",
    "params": {
      "file": "cafe_sensory_pressure"
    }
  },
  {
    "f": 1167,
    "kind": "file",
    "dur": 0.18,
    "lane": "hero",
    "gain": 0.48,
    "label": "glasses_hinge_click",
    "params": {
      "file": "glasses_hinge_click"
    }
  },
  {
    "f": 1728,
    "kind": "file",
    "dur": 0.55,
    "lane": "hero",
    "gain": 0.62,
    "label": "rooftop_hand_contact",
    "params": {
      "file": "rooftop_hand_contact"
    }
  }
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

// Author these tracks against the locked shot IDs, including overlap handles.
// Use bounds for every visible critical subject and prop, with explicit eyes/contact points.
export const FRAMING_TARGETS: FramingTrack<FramingTarget> = {};
export const OCCLUDERS: FramingTrack<FramingOccluder> = {};
export const CHAR_LIGHT_CAMERA_BIAS = 0.32;
export const THUMB_FRAME = 36;
export const VFX_COMPARE_FRAMES = [18,405,452,551,648,1100,1328,1568];
const CAMS: Partial<Record<number, CamKey[]>> = Object.fromEntries(DIRECTED_SHOTS.map((shot,i) => {
  const block = BLOCKING[i];
  if (shot.id !== block.name) throw new Error("Blocking and blueprint differ at " + shot.id);
  return [i+1,shot.key_frames.map((f,k) => ({
    f:k===0?f:shot.key_frames[k-1],
    dur:k===0?0:f-shot.key_frames[k-1],
    s:() => ({pos:block.positions[k],look:block.look,fov:shot.fov_keys_deg[k] ?? shot.fov_keys_deg[0],roll:block.roll[k]*Math.PI/180}),
  }))];
}));

const FOCUS_POINTS: Partial<Record<number, (f: number) => V3>> = Object.fromEntries(BLOCKING.map((b,i)=>[i+1,()=>b.look]));

export const camAt = (id: number, f: number, presentationFrame = f): CamState => {
  const keys = CAMS[id];
  if (!keys?.length) throw new Error("Author camera keys for shot " + shotById.get(id)?.name);
  return applyImpactKicks15Hz(runCamKeys(keys, f), presentationFrame, KICKS);
};

export const cameraCutBetween = (id: number, a: number, b: number) =>
  CAMS[id]?.some((key) => key.cut && a < key.f && key.f <= b) ?? false;

export const cameraKeysForShot = (id: number) =>
  DIRECTED_SHOTS[id-1].key_frames.map((f,k)=>({f,fov:DIRECTED_SHOTS[id-1].fov_keys_deg[k] ?? DIRECTED_SHOTS[id-1].fov_keys_deg[0]}));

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
export const GRIP_LEDGER: GripLedgerEntry[] = [
  {id:"unarmed",owner:"none",a:0,b:579},
  {id:"blindfold",owner:"hand",a:579,b:704,char_id:"Gojo",prop_id:"gojo_blindfold"},
  {id:"unarmed",owner:"none",a:704,b:1057},
  {id:"glasses",owner:"hand",a:1057,b:1183,char_id:"MC",prop_id:"mc_sunglasses"},
  {id:"unarmed",owner:"none",a:1183,b:TOTAL},
];

export type DeliberateHoldSpec = {
  a: number;
  b: number;
  reason: string;
  reviewer: string;
};

// Optional reviewed stationary-camera beat exceptions for check-camera (never leave reviewer/reason blank).
export const DELIBERATE_HOLDS: DeliberateHoldSpec[] = [];
