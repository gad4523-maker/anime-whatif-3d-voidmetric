// Voidmetric v4.0 Open Custom Lighting Builder (ZERO Closed Mood Dropdowns!)
// Design ANY bespoke lighting mood your episode requires (custom sun angle, lit/shade colors, sky gradient stops,
// atmospheric fog, glowing HDR sun disc, full character-to-world ANIME_LIGHT sync, and color grade) via `makeLightPreset()`.
// Physical craft rules from mromidev lighting.md:
//   - Keep daylight shadows bright & colorful (shade/lit ~ 0.46-0.52, pastel-cool or violet-tinted — NEVER crushed black mud!)
//   - Keep sunset/night/storm shadows chromatic (violet-blue, steel-blue, indigo) so silhouettes & warm practical lights pop!
//   - Always match `charTint`, `charAmbient`, `charRimTint`, `charRimBoost` to the scene so characters live INSIDE the world!
import { Color } from "three";
import type { GradeParams } from "../bridge/grade";

export type C3 = [number, number, number];
export type EpisodeLightName = string;

export type EpisodeLightPreset = {
  az: number; el: number; lit: C3; shade: C3; lift: C3;
  lambert: number; sideK: number; term: number;
  charTint: C3; charShade: number; charGrad: number; bodyGrad: number; sideTint: C3;
  /** Synced automatically into ANIME_LIGHT (`uAmbientTint`, `uRimTint`, `uRimBoost`) for character-to-world lighting integration! */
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
  az: 68, el: 44, lit: [1.56, 1.48, 1.32], shade: [0.68, 0.62, 0.75], lift: [0.05, 0.05, 0.09],
  lambert: 0.34, sideK: 0.85, term: 0.20,
  charTint: [1.0, 0.96, 0.92], charShade: 0.86, charGrad: 0.07, bodyGrad: 0.20, sideTint: [0.92, 0.90, 0.97],
  charAmbient: [0.84, 0.80, 0.94], charRimTint: "#fff4dc", charRimBoost: 0.92,
  blob: [0.66, 0.62, 0.68], actorShadow: true,
  fog: "#d0e6fc", fogNear: 24, fogFar: 280, sunDisc: "#fff2c8",
  sunCol: "#fff4df", sunI: 2.8, sky: "#e2f0ff", ground: "#baa282", hemiI: 0.64,
  bias: -0.0003, normalBias: 0.018,
  skyStops: { c: ["#dceeff", "#98ceff", "#48a2ff", "#1e80f4", "#0e64dc"], e: [0, 3, 7, 14, 26] },
  sat: 1.08, bounce: [0.02, 0.015, 0.01],
  grade: {
    ky: [0, 0.10, 0.28, 0.60, 0.84, 0.95, 1],
    sat: [1.0, 1.06, 1.02],
    tintS: [0.01, 0.002], tintM: [0, 0], tintH: [0.005, 0],
    vig: [0.12, 0.46],
  },
};

/** Build ANY bespoke episode lighting mood by overriding only the physical properties you want to customize! */
export function makeLightPreset(overrides: Partial<EpisodeLightPreset> = {}): EpisodeLightPreset {
  return {
    ...BASE_LIGHT,
    ...overrides,
    skyStops: overrides.skyStops ?? BASE_LIGHT.skyStops,
    grade: overrides.grade ? { ...BASE_LIGHT.grade, ...overrides.grade } : BASE_LIGHT.grade,
  };
}

/**
 * Define your episode's custom 3-act lighting moods directly here via `makeLightPreset({ ... })`!
 * (Starter ships one neutral `base` entry so the workspace compiles cleanly before you author episode-specific moods.)
 */
export const EPISODE_LIGHTS: Record<EpisodeLightName, EpisodeLightPreset> = {
  base: makeLightPreset({}),
  street: makeLightPreset({
    az: 62, el: 34, sunDisc: "#000000", sunCol: "#b9d8fa", sunI: 2.0,
    sky: "#779dc9", ground: "#304265", hemiI: .70, fog: "#18253f", fogNear: 7, fogFar: 38,
    charTint: [1.02, .98, 1.05], charAmbient: [.64, .72, .92], charRimTint: "#90cefa", charRimBoost: 1.02,
    skyStops:{c:["#243651","#32445d","#23334d","#142339","#0d1831"],e:[0,4,11,23,34]},
  }),
  service: makeLightPreset({
    az: 53, el: 43, sunDisc: "#000000", sunCol: "#bbe5fa", sunI: 2.22,
    sky: "#7a98d2", ground: "#3b3c5e", hemiI: .67, fog: "#212b43", fogNear: 8, fogFar: 34,
    charTint: [1.00, 1.01, 1.06], charAmbient: [.69, .75, .97], charRimTint: "#a8dcfc", charRimBoost: 1.02,
    skyStops:{c:["#2e3c55","#292e49","#222641","#15182e","#0e1227"],e:[0,4,12,23,40]},
  }),
  void: makeLightPreset({
    az: 74, el: 29, sunDisc: "#000000", sunCol: "#9eabfa", sunI: 1.33,
    sky: "#5e6bd1", ground: "#281c57", hemiI: .85, fogFar: 0,
    charTint: [.83,.91,1.12], charAmbient: [.52,.57,.84], charRimTint: "#c491ff", charRimBoost: 1.31,
    skyStops:{c:["#101531","#17204c","#242448","#17163c","#0c0c23"],e:[-18,-6,3,17,35]},
  }),
  warm: makeLightPreset({
    az: 57, el: 52, sunDisc: "#000000", sunCol: "#ffd7a0", sunI: 2.15,
    sky: "#d0b896", ground: "#676498", hemiI: .71, fogFar: 0,
    charTint: [1.06, .99, .94], charAmbient: [.92, .76, .78], charRimTint: "#f7aa6d", charRimBoost: .92,
    skyStops:{c:["#58404a","#715457","#65535d","#453847","#372d42"],e:[0,5,12,23,39]},
  }),
  roof: makeLightPreset({
    az: 48, el: 39, sunDisc: "#000000", sunCol: "#e2c6b7", sunI: 1.87,
    sky: "#8ca3c5", ground: "#4d4369", hemiI: .78, fog: "#2c2949", fogNear: 8, fogFar: 36,
    charTint: [1.05, .96, .95], charAmbient: [.72, .70, .90], charRimTint: "#f3a779", charRimBoost: 1.0,
    skyStops:{c:["#524458","#42435c","#34405c","#273551","#131c3a"],e:[-4,3,9,24,40]},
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

/** Interpolate spatial lighting independently from the grade for a single continuous set. */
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
    skyStops: { c: a.skyStops.c.map((c, i) => color(c, b.skyStops.c[i])),
      e: a.skyStops.e.map((e, i) => mix(e, b.skyStops.e[i])) },
    sat: mix(a.sat, b.sat), bounce: rgb(a.bounce, b.bounce), grade: t < 0.5 ? a.grade : b.grade,
  };
}
