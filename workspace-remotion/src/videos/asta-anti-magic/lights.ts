// Custom Black Clover Episode Lighting Presets for `asta-anti-magic`
// All 11 shot moods matching PLAN.md and ref_pack/look/palette.json via `makeLightPreset()`.
// Chromatic shadow discipline: pastel/cobalt/violet-tinted shadows (never crushed black mud) + full ANIME_LIGHT sync.
import { Color } from "three";
import type { GradeParams } from "../bridge/grade";

export type C3 = [number, number, number];
export type EpisodeLightName = string;

export type EpisodeLightPreset = {
  az: number;
  el: number;
  lit: C3;
  shade: C3;
  lift: C3;
  lambert: number;
  sideK: number;
  term: number;
  charTint: C3;
  charShade: number;
  charGrad: number;
  bodyGrad: number;
  sideTint: C3;
  charAmbient: C3;
  charRimTint: string;
  charRimBoost: number;
  blob: C3;
  actorShadow: boolean;
  fog: string;
  fogNear: number;
  fogFar: number;
  sunDisc: string;
  sunCol: string;
  sunI: number;
  sky: string;
  ground: string;
  hemiI: number;
  bias: number;
  normalBias: number;
  skyStops: { c: string[]; e: number[] };
  sat: number;
  bounce: C3;
  grade: GradeParams;
};

const BASE_LIGHT: EpisodeLightPreset = {
  az: 68,
  el: 44,
  lit: [1.56, 1.48, 1.32],
  shade: [0.68, 0.62, 0.75],
  lift: [0.05, 0.05, 0.09],
  lambert: 0.34,
  sideK: 0.85,
  term: 0.2,
  charTint: [1.0, 0.96, 0.92],
  charShade: 0.86,
  charGrad: 0.07,
  bodyGrad: 0.2,
  sideTint: [0.92, 0.9, 0.97],
  charAmbient: [0.84, 0.8, 0.94],
  charRimTint: "#fff4dc",
  charRimBoost: 0.92,
  blob: [0.66, 0.62, 0.68],
  actorShadow: true,
  fog: "#d0e6fc",
  fogNear: 24,
  fogFar: 280,
  sunDisc: "#fff2c8",
  sunCol: "#fff4df",
  sunI: 2.8,
  sky: "#e2f0ff",
  ground: "#baa282",
  hemiI: 0.64,
  bias: -0.0003,
  normalBias: 0.018,
  skyStops: { c: ["#dceeff", "#98ceff", "#48a2ff", "#1e80f4", "#0e64dc"], e: [0, 3, 7, 14, 26] },
  sat: 1.08,
  bounce: [0.02, 0.015, 0.01],
  grade: {
    ky: [0, 0.1, 0.28, 0.6, 0.84, 0.95, 1],
    sat: [1.0, 1.06, 1.02],
    tintS: [0.01, 0.002],
    tintM: [0, 0],
    tintH: [0.005, 0],
    vig: [0.12, 0.46],
  },
};

export function makeLightPreset(overrides: Partial<EpisodeLightPreset> = {}): EpisodeLightPreset {
  return {
    ...BASE_LIGHT,
    ...overrides,
    skyStops: overrides.skyStops ?? BASE_LIGHT.skyStops,
    grade: overrides.grade ? { ...BASE_LIGHT.grade, ...overrides.grade } : BASE_LIGHT.grade,
  };
}

export const EPISODE_LIGHTS: Record<EpisodeLightName, EpisodeLightPreset> = {
  // Zone 1: Hage Grimoire Tower — warm dusty sunbeam cutting across cool gothic limestone
  tower_morning: makeLightPreset({
    az: 52,
    el: 48,
    lit: [1.58, 1.44, 1.24],
    shade: [0.72, 0.74, 0.92],
    lift: [0.06, 0.06, 0.11],
    charTint: [1.02, 0.95, 0.88],
    charAmbient: [0.76, 0.78, 0.96],
    charRimTint: "#ffdf9e",
    charRimBoost: 0.96,
    fog: "#cadcf2",
    fogNear: 20,
    fogFar: 220,
    sunDisc: "#ffeab0",
    sunCol: "#fff0cf",
    sunI: 2.75,
    sky: "#d7e8ff",
    ground: "#b29c82",
    skyStops: { c: ["#f2e6d0", "#bad9f8", "#6fb4f0", "#3a7bd0", "#2253a6"], e: [0, 4, 9, 16, 28] },
    sat: 1.09,
    grade: {
      ky: [0.02, 0.12, 0.3, 0.6, 0.84, 0.95, 1],
      sat: [1.02, 1.08, 1.04],
      tintS: [0.008, 0.012],
      tintM: [0.004, 0],
      tintH: [0.012, 0.002],
      vig: [0.14, 0.48],
    },
  }),

  // Zone 1 dramatic shift: Demon-Slayer dead weight & five-leaf dread inside Tower
  tower_iron_dread: makeLightPreset({
    az: 64,
    el: 36,
    lit: [1.46, 1.32, 1.22],
    shade: [0.58, 0.62, 0.82],
    lift: [0.05, 0.05, 0.1],
    charTint: [0.98, 0.92, 0.9],
    charAmbient: [0.68, 0.72, 0.92],
    charRimTint: "#ff667e",
    charRimBoost: 1.05,
    fog: "#99a6c4",
    fogNear: 18,
    fogFar: 180,
    sunDisc: "#ffd7b2",
    sunCol: "#ffe6d4",
    sunI: 2.45,
    sky: "#b2c2e4",
    ground: "#887974",
    skyStops: { c: ["#cfd5e6", "#95a7cc", "#576e9e", "#364673", "#1e2747"], e: [0, 3, 8, 16, 28] },
    sat: 1.05,
    grade: {
      ky: [0.02, 0.11, 0.28, 0.58, 0.82, 0.94, 1],
      sat: [1.0, 1.04, 1.02],
      tintS: [0.012, 0.014],
      tintM: [0, 0.004],
      tintH: [0.008, 0],
      vig: [0.18, 0.52],
    },
  }),

  // Zone 2: Black Bulls Courtyard — vivid afternoon sunlight + cobalt-slate shadows
  courtyard_day: makeLightPreset({
    az: 44,
    el: 52,
    lit: [1.62, 1.54, 1.36],
    shade: [0.74, 0.78, 0.98],
    lift: [0.05, 0.06, 0.1],
    charTint: [1.02, 0.98, 0.92],
    charAmbient: [0.78, 0.84, 1.02],
    charRimTint: "#fff3cc",
    charRimBoost: 0.95,
    fog: "#cfe8ff",
    fogNear: 26,
    fogFar: 260,
    sunDisc: "#fff4c6",
    sunCol: "#fff6dc",
    sunI: 3.0,
    sky: "#dff0ff",
    ground: "#bfa88a",
    hemiI: 0.72,
    skyStops: { c: ["#e4f2ff", "#9ed1ff", "#4ca5ff", "#217ce8", "#1055ba"], e: [0, 3, 7, 14, 26] },
    sat: 1.12,
  }),

  // Zone 2 macro insert: Julius sword drain — crimson veins siphoning bright blue mana
  courtyard_siphon: makeLightPreset({
    az: -48,
    el: 42,
    lit: [1.44, 1.4, 1.46],
    shade: [0.58, 0.64, 0.88],
    lift: [0.05, 0.05, 0.11],
    charTint: [0.96, 0.96, 1.02],
    charAmbient: [0.72, 0.78, 0.98],
    charRimTint: "#68c8ff",
    charRimBoost: 1.15,
    fog: "#a4bede",
    fogNear: 16,
    fogFar: 180,
    sunCol: "#eef4ff",
    sunI: 2.55,
    sky: "#b8d0f2",
    ground: "#7c727e",
    skyStops: { c: ["#c8dcf8", "#88b0e8", "#4874b8", "#2a4a8a", "#172b5e"], e: [0, 3, 8, 16, 28] },
    sat: 1.14,
  }),

  // Zone 4: Clover Rocky Battlefield — amber dusk sky vs scarred slate canyon earth
  battlefield_amber: makeLightPreset({
    az: -68,
    el: 34,
    lit: [1.62, 1.38, 1.16],
    shade: [0.64, 0.62, 0.86],
    lift: [0.06, 0.05, 0.1],
    charTint: [1.04, 0.94, 0.86],
    charAmbient: [0.72, 0.7, 0.9],
    charRimTint: "#ff9e5e",
    charRimBoost: 1.12,
    fog: "#d8a888",
    fogNear: 24,
    fogFar: 240,
    sunDisc: "#ffcb78",
    sunCol: "#ffdcb0",
    sunI: 2.95,
    sky: "#f0c6a2",
    ground: "#8c7066",
    hemiI: 0.66,
    skyStops: { c: ["#ffcf9e", "#e8986c", "#9c5e78", "#583d6b", "#2a234a"], e: [0, 3, 8, 15, 27] },
    sat: 1.14,
    grade: {
      ky: [0.02, 0.11, 0.28, 0.58, 0.84, 0.96, 1],
      sat: [1.05, 1.12, 1.06],
      tintS: [0.01, 0.015],
      tintM: [0.005, 0],
      tintH: [0.015, 0.002],
      vig: [0.16, 0.5],
    },
  }),

  // Zone 4 pre-twist tension push — deepening storm indigo + crimson edge rim
  battlefield_crimson: makeLightPreset({
    az: -84,
    el: 28,
    lit: [1.44, 1.18, 1.12],
    shade: [0.56, 0.54, 0.82],
    lift: [0.06, 0.04, 0.1],
    charTint: [1.0, 0.88, 0.88],
    charAmbient: [0.68, 0.62, 0.86],
    charRimTint: "#ff3556",
    charRimBoost: 1.24,
    fog: "#8b667c",
    fogNear: 18,
    fogFar: 200,
    sunDisc: "#ff8c78",
    sunCol: "#ffb5a8",
    sunI: 2.55,
    sky: "#b4829c",
    ground: "#6c5360",
    skyStops: { c: ["#e28c88", "#a8566e", "#6a3a66", "#3b2350", "#1c1332"], e: [0, 3, 8, 15, 27] },
    sat: 1.16,
  }),

  // Zone 3: Grimoire Inner Void — deep indigo mind-space + vivid crimson-white rim lighting
  void_reveal: makeLightPreset({
    az: -124,
    el: 38,
    lit: [1.38, 1.32, 1.5],
    shade: [0.54, 0.5, 0.78],
    lift: [0.07, 0.05, 0.12],
    charTint: [0.96, 0.94, 1.02],
    charAmbient: [0.7, 0.66, 0.94],
    charRimTint: "#ff3658",
    charRimBoost: 1.32,
    fog: "#241634",
    fogNear: 14,
    fogFar: 140,
    sunDisc: "#ff4f6c",
    sunCol: "#f2e8ff",
    sunI: 2.4,
    sky: "#4b346b",
    ground: "#261838",
    hemiI: 0.68,
    skyStops: { c: ["#48203c", "#32163b", "#211234", "#150c28", "#0b0718"], e: [0, 4, 9, 16, 28] },
    sat: 1.16,
    grade: {
      ky: [0.04, 0.14, 0.3, 0.58, 0.84, 0.96, 1],
      sat: [1.06, 1.14, 1.08],
      tintS: [0.016, 0.022],
      tintM: [0.008, 0.004],
      tintH: [0.012, 0.006],
      vig: [0.22, 0.58],
    },
  }),

  // Zone 4 Black Form storm eruption — electric slate storm with bright red-white rim separation
  black_form_storm: makeLightPreset({
    az: 132,
    el: 32,
    lit: [1.46, 1.34, 1.42],
    shade: [0.56, 0.54, 0.82],
    lift: [0.06, 0.05, 0.11],
    charTint: [1.0, 0.94, 0.98],
    charAmbient: [0.72, 0.68, 0.94],
    charRimTint: "#ff2a4d",
    charRimBoost: 1.36,
    fog: "#5b486e",
    fogNear: 16,
    fogFar: 185,
    sunDisc: "#ff667e",
    sunCol: "#ffe2ea",
    sunI: 2.7,
    sky: "#7b6292",
    ground: "#483a54",
    hemiI: 0.64,
    skyStops: { c: ["#98506c", "#6c3f6e", "#46315e", "#2b2048", "#16112b"], e: [0, 3, 8, 15, 27] },
    sat: 1.18,
  }),

  // Zone 4 recoil collapse — cooled storm dusk after Black Form fades
  recoil_dusk: makeLightPreset({
    az: 74,
    el: 30,
    lit: [1.38, 1.36, 1.44],
    shade: [0.58, 0.6, 0.84],
    lift: [0.06, 0.06, 0.11],
    charTint: [0.95, 0.95, 1.0],
    charAmbient: [0.74, 0.76, 0.94],
    charRimTint: "#b8c8ff",
    charRimBoost: 1.0,
    fog: "#7a86aa",
    fogNear: 18,
    fogFar: 210,
    sunDisc: "#d9e4ff",
    sunCol: "#e6ecff",
    sunI: 2.3,
    sky: "#98a8cc",
    ground: "#5c5b6e",
    skyStops: { c: ["#c6b4c8", "#9292ba", "#616896", "#3d446e", "#202647"], e: [0, 3, 8, 16, 28] },
    sat: 0.96,
  }),

  // Zone 3 Pact fist-bump — warm crimson-gold five-leaf crest glow
  void_pact: makeLightPreset({
    az: 36,
    el: 40,
    lit: [1.5, 1.36, 1.44],
    shade: [0.58, 0.52, 0.8],
    lift: [0.07, 0.05, 0.12],
    charTint: [1.02, 0.94, 0.96],
    charAmbient: [0.74, 0.7, 0.94],
    charRimTint: "#ff5c72",
    charRimBoost: 1.28,
    fog: "#311e40",
    fogNear: 16,
    fogFar: 150,
    sunDisc: "#ff9b70",
    sunCol: "#ffe6d4",
    sunI: 2.55,
    sky: "#5e3e72",
    ground: "#322042",
    skyStops: { c: ["#6b2c4c", "#482048", "#2d183f", "#1b102e", "#0e081c"], e: [0, 4, 9, 16, 28] },
    sat: 1.15,
  }),

  // Zone 4 Hero Finale — golden dawn breaking over rocky battlefield
  finale_dawn: makeLightPreset({
    az: -32,
    el: 26,
    lit: [1.66, 1.48, 1.26],
    shade: [0.68, 0.66, 0.88],
    lift: [0.06, 0.05, 0.1],
    charTint: [1.04, 0.98, 0.9],
    charAmbient: [0.78, 0.78, 0.96],
    charRimTint: "#ffd68a",
    charRimBoost: 1.18,
    fog: "#eec9a8",
    fogNear: 26,
    fogFar: 260,
    sunDisc: "#ffe59a",
    sunCol: "#ffedc4",
    sunI: 3.1,
    sky: "#ffe0be",
    ground: "#9b8274",
    hemiI: 0.72,
    skyStops: { c: ["#ffe4b5", "#f6b68a", "#9c88c4", "#4f6ebc", "#244792"], e: [0, 3, 8, 15, 27] },
    sat: 1.16,
    grade: {
      ky: [0.02, 0.12, 0.3, 0.62, 0.86, 0.96, 1],
      sat: [1.04, 1.1, 1.06],
      tintS: [0.008, 0.01],
      tintM: [0.004, 0],
      tintH: [0.014, 0.002],
      vig: [0.12, 0.44],
    },
  }),
};

export function getEpisodeLight(name: EpisodeLightName): EpisodeLightPreset {
  return EPISODE_LIGHTS[name] ?? EPISODE_LIGHTS.base ?? BASE_LIGHT;
}

export type LightBlend = { from: EpisodeLightName; to: EpisodeLightName; t: number };
type LightColorKey = "charRimTint" | "fog" | "sunDisc" | "sunCol" | "sky" | "ground";
export type ResolvedEpisodeLight = Omit<EpisodeLightPreset, LightColorKey | "skyStops"> & {
  [K in LightColorKey]: string | Color;
} & { skyStops: { c: (string | Color)[]; e: number[] } };

export function blendEpisodeLight(name: EpisodeLightName, blend?: LightBlend): ResolvedEpisodeLight {
  if (!blend) return getEpisodeLight(name);
  const a = getEpisodeLight(blend.from);
  const b = getEpisodeLight(blend.to);
  if (blend.t <= 0 || a === b) return a;
  if (blend.t >= 1) return b;
  const t = blend.t;
  const mix = (x: number, y: number) => x + (y - x) * t;
  const rgb = (x: C3, y: C3): C3 => [mix(x[0], y[0]), mix(x[1], y[1]), mix(x[2], y[2])];
  const color = (x: string, y: string) => new Color(x).lerp(new Color(y), t);
  const azimuthDelta = ((b.az - a.az + 180) % 360 + 360) % 360 - 180;
  return {
    az: a.az + azimuthDelta * t,
    el: mix(a.el, b.el),
    lit: rgb(a.lit, b.lit),
    shade: rgb(a.shade, b.shade),
    lift: rgb(a.lift, b.lift),
    lambert: mix(a.lambert, b.lambert),
    sideK: mix(a.sideK, b.sideK),
    term: mix(a.term, b.term),
    charTint: rgb(a.charTint, b.charTint),
    charShade: mix(a.charShade, b.charShade),
    charGrad: mix(a.charGrad, b.charGrad),
    bodyGrad: mix(a.bodyGrad, b.bodyGrad),
    sideTint: rgb(a.sideTint, b.sideTint),
    charAmbient: rgb(a.charAmbient, b.charAmbient),
    charRimTint: color(a.charRimTint, b.charRimTint),
    charRimBoost: mix(a.charRimBoost, b.charRimBoost),
    blob: rgb(a.blob, b.blob),
    actorShadow: t < 0.5 ? a.actorShadow : b.actorShadow,
    fog: color(a.fog, b.fog),
    fogNear: mix(a.fogNear, b.fogNear),
    fogFar: mix(a.fogFar, b.fogFar),
    sunDisc: color(a.sunDisc, b.sunDisc),
    sunCol: color(a.sunCol, b.sunCol),
    sunI: mix(a.sunI, b.sunI),
    sky: color(a.sky, b.sky),
    ground: color(a.ground, b.ground),
    hemiI: mix(a.hemiI, b.hemiI),
    bias: mix(a.bias, b.bias),
    normalBias: mix(a.normalBias, b.normalBias),
    skyStops: {
      c: a.skyStops.c.map((c, i) => color(c, b.skyStops.c[i])),
      e: a.skyStops.e.map((e, i) => mix(e, b.skyStops.e[i])),
    },
    sat: mix(a.sat, b.sat),
    bounce: rgb(a.bounce, b.bounce),
    grade: t < 0.5 ? a.grade : b.grade,
  };
}
