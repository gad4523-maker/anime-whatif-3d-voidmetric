// Bespoke 4-Zone / 10-Shot Lighting Moods for "What If You Woke Up As Saitama?"
import { Color } from "three";
import type { GradeParams } from "../bridge/grade";

export type C3 = [number, number, number];
export type EpisodeLightName = string;

export type EpisodeLightPreset = {
  az: number; el: number; lit: C3; shade: C3; lift: C3;
  lambert: number; sideK: number; term: number;
  charTint: C3; charShade: number; charGrad: number; bodyGrad: number; sideTint: C3;
  charAmbient: C3; charRimTint: string; charRimBoost: number;
  blob: C3; actorShadow: boolean;
  fog: string; fogNear: number; fogFar: number;
  sunDisc: string; sunCol: string; sunI: number;
  sky: string; ground: string; hemiI: number;
  bias: number; normalBias: number;
  skyStops: { c: string[]; e: number[] };
  sat: number; bounce: C3; grade: GradeParams;
};

const BASE_LIGHT: EpisodeLightPreset = {
  az: 68, el: 44, lit: [1.54, 1.46, 1.32], shade: [0.72, 0.66, 0.78], lift: [0.05, 0.05, 0.09],
  lambert: 0.34, sideK: 0.85, term: 0.20,
  charTint: [1.0, 0.97, 0.94], charShade: 0.88, charGrad: 0.07, bodyGrad: 0.20, sideTint: [0.92, 0.91, 0.98],
  charAmbient: [0.85, 0.82, 0.95], charRimTint: "#fff4dc", charRimBoost: 0.95,
  blob: [0.66, 0.62, 0.68], actorShadow: true,
  fog: "#d0e6fc", fogNear: 26, fogFar: 260, sunDisc: "#fff2c8",
  sunCol: "#fff4df", sunI: 2.75, sky: "#e2f0ff", ground: "#baa282", hemiI: 0.68,
  bias: -0.0003, normalBias: 0.018,
  skyStops: { c: ["#eef7ff", "#a4d4ff", "#4ca4ff", "#1e7ff2", "#0f5ed6"], e: [0, 3, 7, 14, 26] },
  sat: 1.08, bounce: [0.02, 0.015, 0.01],
  grade: {
    ky: [0, 0.10, 0.28, 0.60, 0.84, 0.95, 1],
    sat: [1.0, 1.06, 1.03],
    tintS: [0.008, 0.002], tintM: [0, 0], tintH: [0.006, 0],
    vig: [0.10, 0.44],
  },
};

export function makeLightPreset(
  overrides: Omit<Partial<EpisodeLightPreset>, "grade"> & { grade?: Partial<GradeParams> } = {}
): EpisodeLightPreset {
  return {
    ...BASE_LIGHT,
    ...overrides,
    skyStops: overrides.skyStops ?? BASE_LIGHT.skyStops,
    grade: overrides.grade ? { ...BASE_LIGHT.grade, ...overrides.grade } : BASE_LIGHT.grade,
  };
}

export const EPISODE_LIGHTS: Record<EpisodeLightName, EpisodeLightPreset> = {
  base: makeLightPreset({}),
  aptWarmMorning: makeLightPreset({
    az: 54, el: 38, lit: [1.58, 1.48, 1.30], shade: [0.76, 0.68, 0.78],
    charTint: [1.0, 0.98, 0.93], charRimTint: "#ffe9b8", charRimBoost: 1.05,
    fog: "#f5ead8", fogNear: 18, fogFar: 120, sunDisc: "#fff4cc",
    skyStops: { c: ["#fff4dd", "#c6e2ff", "#6ab4ff", "#2e84f0", "#1b64d4"], e: [0, 4, 9, 16, 26] },
  }),
  zCitySunlit: makeLightPreset({
    az: 72, el: 48, lit: [1.56, 1.50, 1.38], shade: [0.70, 0.68, 0.84],
    charTint: [1.0, 0.99, 0.96], charRimTint: "#fff5cf", charRimBoost: 1.12,
    fog: "#cce6ff", fogNear: 28, fogFar: 220, sunDisc: "#fff6d8",
    skyStops: { c: ["#e8f5ff", "#98d4ff", "#44a0ff", "#1a78eb", "#0e54c4"], e: [0, 3, 7, 14, 26] },
  }),
  zCityThreatAmber: makeLightPreset({
    az: 112, el: 32, lit: [1.62, 1.36, 1.05], shade: [0.58, 0.50, 0.68],
    charTint: [1.0, 0.94, 0.86], charRimTint: "#ff9b42", charRimBoost: 1.48,
    fog: "#e8b384", fogNear: 20, fogFar: 165, sunDisc: "#ffbe66",
    skyStops: { c: ["#ffe19e", "#ffa25c", "#c95348", "#5c2752", "#221338"], e: [0, 3, 8, 15, 26] },
    grade: { sat: [1.04, 1.12, 1.08], tintS: [0.02, -0.01], tintH: [0.02, 0.008], vig: [0.16, 0.50] },
  }),
  craterInferno: makeLightPreset({
    az: -64, el: 28, lit: [1.72, 1.24, 0.88], shade: [0.52, 0.40, 0.60],
    charTint: [1.0, 0.92, 0.86], charRimTint: "#ff6629", charRimBoost: 1.85,
    fog: "#c96242", fogNear: 16, fogFar: 135, sunDisc: "#ff8842",
    skyStops: { c: ["#ffd178", "#ff7738", "#b32432", "#471230", "#170718"], e: [0, 3, 8, 16, 26] },
    grade: { sat: [1.08, 1.16, 1.12], tintS: [0.025, -0.015], tintH: [0.03, 0.012], vig: [0.18, 0.52] },
  }),
  seriousPunchCrimson: makeLightPreset({
    az: -90, el: 36, lit: [1.78, 1.34, 0.96], shade: [0.48, 0.36, 0.58],
    charTint: [1.0, 0.96, 0.92], charRimTint: "#ffde4d", charRimBoost: 2.15,
    fog: "#d85538", fogNear: 18, fogFar: 160, sunDisc: "#fff0a8",
    skyStops: { c: ["#ffe999", "#ff7c36", "#b81d2a", "#3c0c24", "#120512"], e: [0, 3, 8, 15, 26] },
    grade: { sat: [1.10, 1.18, 1.14], tintS: [0.03, -0.012], tintH: [0.035, 0.014], vig: [0.20, 0.54] },
  }),
  craterAftermath: makeLightPreset({
    az: 84, el: 34, lit: [1.46, 1.34, 1.26], shade: [0.64, 0.62, 0.74],
    charTint: [0.97, 0.96, 0.98], charRimTint: "#ffe3b8", charRimBoost: 1.15,
    fog: "#c4c8d8", fogNear: 18, fogFar: 170, sunDisc: "#fff0d0",
    skyStops: { c: ["#e4e4ec", "#b8c8dc", "#7898c2", "#446598", "#243b6b"], e: [0, 3, 8, 16, 26] },
    grade: { sat: [0.85, 0.88, 0.90], vig: [0.14, 0.48] },
  }),
  monochromeVoid: makeLightPreset({
    az: 90, el: 30, lit: [1.34, 1.34, 1.38], shade: [0.58, 0.58, 0.64],
    charTint: [0.95, 0.96, 1.0], charRimTint: "#d8e2f0", charRimBoost: 0.92,
    fog: "#9ca4b4", fogNear: 16, fogFar: 140, sunDisc: "#dce4f0",
    skyStops: { c: ["#c8ced8", "#9ea6b4", "#707888", "#444a58", "#222630"], e: [0, 4, 9, 16, 26] },
    sat: 0.22,
    grade: { sat: [0.16, 0.14, 0.18], tintS: [-0.01, 0.012], vig: [0.24, 0.58] },
  }),
  duskMelancholy: makeLightPreset({
    az: -48, el: 18, lit: [1.62, 1.32, 1.12], shade: [0.62, 0.56, 0.80],
    charTint: [0.99, 0.95, 0.92], charRimTint: "#ffbc78", charRimBoost: 1.55,
    fog: "#a47ca8", fogNear: 22, fogFar: 180, sunDisc: "#ffd28c",
    skyStops: { c: ["#ffcb8c", "#f28e7c", "#9c5692", "#472f78", "#1d1746"], e: [0, 3, 8, 15, 26] },
    grade: { sat: [0.96, 1.02, 1.04], tintS: [-0.01, 0.012], tintH: [0.025, 0.01], vig: [0.16, 0.48] },
  }),
  duskNeonStorefront: makeLightPreset({
    az: 42, el: 22, lit: [1.56, 1.44, 1.34], shade: [0.62, 0.58, 0.78],
    charTint: [1.0, 0.98, 0.95], charRimTint: "#ffe054", charRimBoost: 1.55,
    fog: "#544878", fogNear: 22, fogFar: 175, sunDisc: "#ffcf70",
    skyStops: { c: ["#ffae70", "#d46278", "#6b3878", "#2d1d58", "#130d30"], e: [0, 3, 8, 15, 26] },
    grade: { sat: [1.08, 1.14, 1.10], tintS: [-0.01, 0.01], tintH: [0.02, 0.008], vig: [0.14, 0.46] },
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
  const a = getEpisodeLight(blend.from), b = getEpisodeLight(blend.to);
  if (blend.t <= 0 || a === b) return a;
  if (blend.t >= 1) return b;
  const t = blend.t;
  const mix = (x: number, y: number) => x + (y - x) * t;
  const rgb = (x: C3, y: C3): C3 => [mix(x[0], y[0]), mix(x[1], y[1]), mix(x[2], y[2])];
  const color = (x: string, y: string) => new Color(x).lerp(new Color(y), t);
  const azimuthDelta = ((b.az - a.az + 180) % 360 + 360) % 360 - 180;
  return {
    az: a.az + azimuthDelta * t, el: mix(a.el, b.el),
    lit: rgb(a.lit, b.lit), shade: rgb(a.shade, b.shade), lift: rgb(a.lift, b.lift),
    lambert: mix(a.lambert, b.lambert), sideK: mix(a.sideK, b.sideK), term: mix(a.term, b.term),
    charTint: rgb(a.charTint, b.charTint), charShade: mix(a.charShade, b.charShade),
    charGrad: mix(a.charGrad, b.charGrad), bodyGrad: mix(a.bodyGrad, b.bodyGrad),
    sideTint: rgb(a.sideTint, b.sideTint), charAmbient: rgb(a.charAmbient, b.charAmbient),
    charRimTint: color(a.charRimTint, b.charRimTint), charRimBoost: mix(a.charRimBoost, b.charRimBoost),
    blob: rgb(a.blob, b.blob), actorShadow: t < 0.5 ? a.actorShadow : b.actorShadow,
    fog: color(a.fog, b.fog), fogNear: mix(a.fogNear, b.fogNear), fogFar: mix(a.fogFar, b.fogFar),
    sunDisc: color(a.sunDisc, b.sunDisc), sunCol: color(a.sunCol, b.sunCol), sunI: mix(a.sunI, b.sunI),
    sky: color(a.sky, b.sky), ground: color(a.ground, b.ground), hemiI: mix(a.hemiI, b.hemiI),
    bias: mix(a.bias, b.bias), normalBias: mix(a.normalBias, b.normalBias),
    skyStops: {
      c: a.skyStops.c.map((c, i) => color(c, b.skyStops.c[i])),
      e: a.skyStops.e.map((e, i) => mix(e, b.skyStops.e[i])),
    },
    sat: mix(a.sat, b.sat), bounce: rgb(a.bounce, b.bounce), grade: t < 0.5 ? a.grade : b.grade,
  };
}
