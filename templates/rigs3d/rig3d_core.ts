// AAA 3D Anime Character Rig Core Engine (Studio Cel-Shaded 3D Pipeline)
// Provides:
//   1. Custom GLSL 3-Band Anime Cel Shader (`makeAnimeMat`):
//      - Hard anime terminator with cool chromatic shadow (never muddy grey!)
//      - Warm translucent skin subsurface scatter (SSS) band along terminator (`sssStrength`, `sssColor`)
//      - Procedural Multi-Zone 2D SDF Face Shadow Threshold Map (`buildAnimeFaceSdfTex` / `isFace: true`)
//      - Kajiya-Kay Anisotropic "Angel Ring" hair specular highlight (`isHair: true`)
//      - Optional view-space MatCap (`matcapMap`) & selective HDR `emissiveMap` (feeds Bloom!)
//      - View-dependent Fresnel anime rim light (color-tintable for ANY anime power aura!)
//      - Supports GPU skeletal skinning (`THREE.SkinnedMesh`) seamlessly alongside group rigs!
//   2. Chromatic Inverted-Hull 3D Anime Ink Outline Mesh (`getHullMat`, `deriveInkColor`, `addPart`):
//      - Screen-space stabilized smooth-normal back-face extrusion + Z-bias anti-artifact suppression
//   3. Anatomical Sculpting Geometry Kit & Hand/Cloth/Hair Primitives:
//      - `loftRings`, `sculptCurveTube`, `sculptLimbGeo`, `sculptHairRibbon`, `sculptGarmentShell`
//      - `paintHairStrandTex`, `paintClothFoldTex`, `buildSkinnedLimb`
//      - `buildHand3D`: 3-phalanx articulated 5-finger 3D hand + optional claws & 9 gestures!
//   4. Studio 3D Anime Head, Archetypes, Eye-Gaze & Live Expression Engine:
//      - `buildAnimeHead3D`: 14-ring shield-head + multi-facet nose + helix/concha ears + planar front UVs
//      - `createAnimeFaceController`: 10 live expressions + deterministic blink + lip-flap + 0.1-step gaze
//   5. Hierarchical Articulated 3D Skeleton Rig (`RigJoints` + `attachBoneVisualizer`)
import * as THREE from "three";
import { NOINK } from "../bridge/ink";

export type AnimeMatOpts = {
  color?: THREE.ColorRepresentation;
  shadowColor?: THREE.ColorRepresentation;
  rimColor?: THREE.ColorRepresentation;
  rimStrength?: number;
  rimPower?: number;
  specColor?: THREE.ColorRepresentation;
  specStrength?: number;
  specSize?: number;
  map?: THREE.Texture | null;
  emissive?: THREE.ColorRepresentation;
  emissiveIntensity?: number;
  /** Optional grayscale/RGB emissive mask texture (only bright mask pixels glow via `emissive`!) */
  emissiveMap?: THREE.Texture | null;
  /** Warm skin/translucent terminator scatter color (Hoyoverse style; defaults to `#f27456` on `isFace: true`) */
  sssColor?: THREE.ColorRepresentation;
  /** Strength of warm terminator SSS scatter band (0..1; defaults to `0.22` when `isFace: true`, else `0`) */
  sssStrength?: number;
  /** Width of terminator SSS band in N·L space (default `0.16`) */
  sssWidth?: number;
  /** Optional view-space MatCap sphere reflection texture for silk, leather, armor, or metallic cloth */
  matcapMap?: THREE.Texture | null;
  /** Blend strength of view-space MatCap highlight (default `0.35` when `matcapMap` is provided) */
  matcapStrength?: number;
  metalness?: number;
  side?: THREE.Side;
  transparent?: boolean;
  opacity?: number;
  outline?: boolean;
  outlineWidth?: number;
  outlineColor?: THREE.ColorRepresentation;
  /** Mix factor (0..1) harmonizing ink outline toward a darkened base albedo when `outlineColor` is omitted on `addPart` */
  outlineColorMix?: number;
  /** Enable clean DBFZ/Genshin flat-face cel shading + procedural 2D SDF face shadow map! */
  isFace?: boolean;
  /** Enable 2D SDF face shadow contours (default true whenever `isFace: true`) */
  faceSdf?: boolean;
  /** Optional custom 2D SDF face shadow threshold texture (overrides procedural multi-zone SDF map) */
  faceSdfMap?: THREE.Texture | null;
  /** Optional SDF cheek/jaw terminator softness multiplier (default `1.0`) */
  faceShadowSoftness?: number;
  /** Enable Kajiya-Kay anisotropic "Angel Ring" anime hair specular highlight! */
  isHair?: boolean;
  /** Angel-Ring hair highlight color (default warm-white `#fff5ec`) */
  hairRingColor?: THREE.ColorRepresentation;
  /** Angel-Ring hair highlight strength (default 0.44 when `isHair: true`) */
  hairRingStrength?: number;
  /** Vertical tangent shift of the Angel-Ring halo along hair locks (-0.4..0.4, default 0.08) */
  hairRingShift?: number;
};

/** Derive a rich darkened chromatic ink hex from any base surface color (never dead gray/harsh black unless requested!). */
export function deriveInkColor(
  baseColor: THREE.ColorRepresentation,
  inkBase: THREE.ColorRepresentation = "#170b22",
  mixToBase = 0.32
): string {
  const base = new THREE.Color(baseColor);
  const dark = new THREE.Color(inkBase);
  const darkened = base.clone().multiplyScalar(0.32);
  darkened.r *= 0.88;
  darkened.g *= 0.82;
  darkened.b = Math.min(1, darkened.b * 1.04);
  dark.lerp(darkened, Math.max(0, Math.min(1, mixToBase)));
  return `#${dark.getHexString()}`;
}

let cachedDefaultFaceSdfTex: THREE.DataTexture | null = null;

/**
 * Generates a smooth Hoyoverse-grade 256x256 Multi-Zone 2D SDF Face Shadow Threshold Map calibrated 1:1
 * to `buildAnimeHead3D` planar front-face UVs (bottom `v=0` = chin, top `v=1` = crown, `u=0` shadow side -> `u=1` lit side).
 * Evaluated purely mathematically into a linear `RGBAFormat` DataTexture so it works in zero ms in any browser/headless context.
 */
export function buildAnimeFaceSdfTex(size = 256): THREE.DataTexture {
  const data = new Uint8Array(size * size * 4);
  const clamp01Local = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
  const smooth = (e0: number, e1: number, x: number) => {
    const t = clamp01Local((x - e0) / Math.max(1e-6, e1 - e0));
    return t * t * (3 - 2 * t);
  };
  const g2 = (v: number, c: number, s: number) => Math.exp(-Math.pow((v - c) / s, 2));

  for (let py = 0; py < size; py++) {
    // DataTexture row 0 maps to v=0 (chin) -> row size-1 maps to v=1 (crown)
    const v = py / (size - 1);
    const yC = 1.0 - v; // Canvas-top-down landmark coordinate matching paintAnimeFaceTex (eye ~0.565, nose ~0.705, mouth ~0.815)
    for (let px = 0; px < size; px++) {
      const u = px / (size - 1); // 0 = shadow side, 0.5 = midline, 1 = lit side

      // Base lateral sweep across head width with clean anime facial plane contours:
      // 1) Convex forehead & temple curve so brow shadows arch gracefully
      const foreheadArch = 0.085 * g2(yC, 0.34, 0.14) * (1.0 - 0.35 * g2(u, 0.5, 0.32));
      // 2) Crisp eyebrow-ridge overhang + eye pocket openness (keeps sclera clean until dramatic side/rim lighting)
      const eyeOpenPocket = 0.065 * g2(yC, 0.555, 0.055) * g2(u, 0.34, 0.11);
      const browOverhang = -0.055 * g2(yC, 0.47, 0.032) * g2(u, 0.40, 0.12);
      // 3) Signature Hoyoverse triangular cheekbone shadow wedge & malar light crest
      const cheekShadowCut = -0.095 * g2(yC, 0.655, 0.065) * g2(u, 0.37, 0.12);
      const malarHighlight = 0.055 * g2(yC, 0.625, 0.055) * g2(u, 0.25, 0.09);
      // 4) Razor anime nose-bridge shadow line along shadow side of nasal dorsal ridge
      const noseShadowWall = -0.105 * g2(yC, 0.585, 0.13) * g2(u, 0.462, 0.036);
      const noseBridgeLit = 0.078 * g2(yC, 0.585, 0.12) * g2(u, 0.528, 0.036);
      // 5) Sub-nasal & upper-lip / chin dramatic side-taper shadow
      const subNasal = -0.06 * g2(yC, 0.745, 0.032) * g2(u, 0.47, 0.07);
      const chinTaper = -0.12 * smooth(0.79, 0.98, yC) * (0.45 + 0.55 * g2(u, 0.38, 0.24));

      // Gentle compressed outer silhouette drop so outer edge catches side rim shadows smoothly
      const thresh = clamp01Local(
        u +
          foreheadArch +
          eyeOpenPocket +
          browOverhang +
          cheekShadowCut +
          malarHighlight +
          noseShadowWall +
          noseBridgeLit +
          subNasal +
          chinTaper
      );
      const byte = Math.round(thresh * 255);
      const idx = (py * size + px) * 4;
      data[idx] = byte;
      data[idx + 1] = byte;
      data[idx + 2] = byte;
      data[idx + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.colorSpace = THREE.NoColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

function getDefaultAnimeFaceSdfTex(): THREE.DataTexture {
  if (!cachedDefaultFaceSdfTex) {
    cachedDefaultFaceSdfTex = buildAnimeFaceSdfTex(256);
  }
  return cachedDefaultFaceSdfTex;
}

// Shared studio/scene lighting direction for all 3D anime rigs (updatable per shot!)
export const ANIME_LIGHT = {
  uLightDir: { value: new THREE.Vector3(0.48, 0.72, 0.56).normalize() },
  uKeyColor: { value: new THREE.Color("#fff7ef") },
  uAmbientTint: { value: new THREE.Color("#d4c8e8") },
  uRimTint: { value: new THREE.Color("#ffffff") },
  uRimBoost: { value: 1.0 },
};

const ANIME_VERT = /* glsl */ `
#include <skinning_pars_vertex>
varying vec3 vWorldNormal;
varying vec3 vWorldPos;
varying vec2 vUv;
varying vec3 vObjFwd;
varying vec3 vObjRight;
varying vec3 vObjUp;

void main() {
  vUv = uv;
  vec3 transformed = position;
  vec3 objectNormal = normal;
  #ifdef USE_SKINNING
    #include <skinbase_vertex>
    #include <skinnormal_vertex>
    #include <skinning_vertex>
  #endif
  vec4 wp = modelMatrix * vec4(transformed, 1.0);
  vWorldPos = wp.xyz;
  vec3 viewNormal = normalMatrix * objectNormal;
  vWorldNormal = normalize(vec3(dot(viewMatrix[0].xyz, viewNormal),
    dot(viewMatrix[1].xyz, viewNormal), dot(viewMatrix[2].xyz, viewNormal)));
  vObjRight = normalize(mat3(modelMatrix) * vec3(1.0, 0.0, 0.0));
  vObjUp = normalize(mat3(modelMatrix) * vec3(0.0, 1.0, 0.0));
  vObjFwd = normalize(mat3(modelMatrix) * vec3(0.0, 0.0, 1.0));
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const ANIME_FRAG = /* glsl */ `
uniform vec3 uBaseColor;
uniform vec3 uShadowColor;
uniform vec3 uRimColor;
uniform float uRimStrength;
uniform float uRimPower;
uniform vec3 uSpecColor;
uniform float uSpecStrength;
uniform float uSpecSize;
uniform vec3 uEmissive;
uniform float uEmissiveIntensity;
uniform float uHasEmissiveMap;
uniform sampler2D uEmissiveMap;
uniform vec3 uSssColor;
uniform float uSssStrength;
uniform float uSssWidth;
uniform float uHasMatcapMap;
uniform sampler2D uMatcapMap;
uniform float uMatcapStrength;
uniform float uMetalness;
uniform float uOpacity;
uniform float uHasMap;
uniform sampler2D uMap;
uniform float uIsFace;
uniform float uFaceSdf;
uniform float uHasFaceSdfMap;
uniform sampler2D uFaceSdfMap;
uniform float uFaceShadowSoftness;
uniform float uIsHair;
uniform vec3 uHairRingColor;
uniform float uHairRingStrength;
uniform float uHairRingShift;

uniform vec3 uLightDir;
uniform vec3 uKeyColor;
uniform vec3 uAmbientTint;
uniform vec3 uRimTint;
uniform float uRimBoost;

varying vec3 vWorldNormal;
varying vec3 vWorldPos;
varying vec2 vUv;
varying vec3 vObjFwd;
varying vec3 vObjRight;
varying vec3 vObjUp;

// Fallback analytic 2D Anime Face Shadow Threshold Map (Hoyoverse / ArcSys technique)
float evalAnalyticFaceSdf(vec2 uv) {
  float x = clamp(uv.x, 0.0, 1.0);
  float y = clamp(uv.y, 0.0, 1.0);
  float cheekCurve = 0.09 * exp(-pow((y - 0.44) / 0.16, 2.0));
  float noseRidge = -0.07 * exp(-pow((y - 0.36) / 0.09, 2.0)) * exp(-pow((x - 0.5) / 0.14, 2.0));
  float browCut = 0.06 * exp(-pow((y - 0.66) / 0.10, 2.0));
  float chinTaper = -0.10 * (1.0 - smoothstep(0.04, 0.24, y));
  return clamp(x + cheekCurve + noseRidge + browCut + chinTaper, 0.0, 1.0);
}

void main() {
  vec3 N = normalize(vWorldNormal);
  if (!gl_FrontFacing) N = -N;
  vec3 V = normalize(cameraPosition - vWorldPos);
  vec3 L = normalize(uLightDir);

  vec4 tex = uHasMap > 0.5 ? texture2D(uMap, vUv) : vec4(1.0);
  if (tex.a < 0.05) discard;
  vec3 albedo = uBaseColor * tex.rgb;
  // Detect painted inner-line dark ink inside texture so ink stays crisp dark even under strong key/rim light!
  float texLuma = dot(tex.rgb, vec3(0.299, 0.587, 0.114));
  float inkMask = uHasMap > 0.5 ? smoothstep(0.14, 0.28, texLuma) : 1.0;

  // 1) Arc System Works / Hoyoverse 3-Band Cel Shading + Multi-Zone 2D SDF Face Shadow Threshold Map!
  float rawNdl = dot(N, L);
  float ndl = mix(rawNdl, rawNdl * 0.78 + 0.22, uIsFace);
  float lit = smoothstep(mix(-0.04, -0.02, uIsFace), mix(0.08, 0.04, uIsFace), ndl);

  if (uIsFace > 0.5 && uFaceSdf > 0.5) {
    // Project light into full 3D head-local basis so tilted/pitched heads preserve cheek, jaw & brow SDF contours
    vec3 headRight = normalize(vObjRight);
    vec3 headUp = normalize(vObjUp);
    vec3 headFwd = normalize(vObjFwd);
    float fDotL = dot(headFwd, L);
    float rDotL = dot(headRight, L);
    float uDotL = dot(headUp, L);
    vec2 lgtHeadXZ = vec2(rDotL, fDotL);
    float xzLen = length(lgtHeadXZ);
    float horizSign = rDotL >= 0.0 ? 1.0 : -1.0;
    vec2 sdfUv = vec2(horizSign > 0.0 ? vUv.x : (1.0 - vUv.x), vUv.y);
    float sdfThresh = uHasFaceSdfMap > 0.5
      ? texture2D(uFaceSdfMap, sdfUv).r
      : evalAnalyticFaceSdf(sdfUv);
    // Combine head-local horizontal yaw + vertical pitch cue (top-down sun stays natural without clipping chin)
    float fNorm = xzLen > 1e-4 ? (fDotL / xzLen) : 1.0;
    float pitchBias = clamp(uDotL * 0.14, -0.10, 0.12);
    float lightSweep = clamp(0.5 - 0.50 * fNorm - pitchBias, 0.0, 1.0);
    float sdfFeather = (uHasFaceSdfMap > 0.5 ? 0.022 : 0.032) * max(0.25, uFaceShadowSoftness);
    float sdfLit = smoothstep(lightSweep - sdfFeather, lightSweep + sdfFeather, sdfThresh);
    float frontFaceMask = smoothstep(-0.05, 0.25, dot(N, headFwd));
    lit = mix(lit, sdfLit, frontFaceMask);
  }

  float deepSh = smoothstep(-0.65, -0.22, ndl);
  vec3 shadowCol = albedo * uShadowColor;
  vec3 deepCol = mix(shadowCol * vec3(0.76, 0.72, 0.84), shadowCol * vec3(0.90, 0.86, 0.92), uIsFace);
  vec3 col = mix(deepCol, shadowCol, deepSh);
  col = mix(col, albedo * uKeyColor, lit);

  // 1b) Warm Subsurface Scattering (SSS) Band along the Cel/SDF Terminator (Hoyoverse translucent anime skin!)
  if (uSssStrength > 0.002) {
    float termEdge = pow(clamp(4.0 * lit * (1.0 - lit), 0.0, 1.0), 0.72);
    float wideTerm = (1.0 - smoothstep(0.0, max(uSssWidth, 0.0001), abs(rawNdl - 0.02))) * (1.0 - uIsFace * 0.55);
    float sssBand = max(termEdge, wideTerm * 0.65) * smoothstep(-0.35, 0.15, rawNdl + uIsFace * 0.4);
    col += uSssColor * albedo * sssBand * uSssStrength * inkMask;
  }

  // Subtle upward sky-hemisphere lift so undersides have rich anime bounce color
  float hemi = N.y * 0.5 + 0.5;
  col += albedo * uAmbientTint * (0.08 + 0.07 * hemi);

  // 2) Crisp Cel Specular Highlight + Kajiya-Kay "Angel Ring" Anisotropic Hair Halo!
  vec3 H = normalize(L + V);
  float ndh = max(dot(N, H), 0.0);
  float specBand = smoothstep(uSpecSize, uSpecSize + 0.025, ndh) * (1.0 - uIsFace * 0.88) * (1.0 - uIsHair * 0.65);
  float metalBoost = mix(1.0, 2.2, uMetalness);
  float metalRefl = uMetalness * smoothstep(0.68, 0.76, abs(dot(N, normalize(vec3(-0.3, 0.8, 0.5))))) * 0.55;
  col += uSpecColor * (specBand * uSpecStrength * metalBoost * lit + metalRefl) * inkMask;

  if (uIsHair > 0.5 && uHairRingStrength > 0.005) {
    // Strand tangent aligned along hair lock flow + subtle comb jitter for authentic painted anime hair sheen!
    vec3 strandSide = normalize(cross(vObjUp, N) + vec3(1e-4, 0.0, 0.0));
    vec3 T0 = normalize(cross(N, strandSide));
    float strandShift = uHairRingShift + 0.07 * sin(vUv.x * 44.0 + vUv.y * 9.0) + 0.04 * cos(vUv.x * 88.0);
    vec3 T = normalize(T0 + N * strandShift);
    float tdh = dot(T, H);
    float sinTH = sqrt(max(0.0, 1.0 - tdh * tdh));
    float ringPrimary = smoothstep(0.87, 0.92, pow(sinTH, 18.0));
    float ringSecondary = smoothstep(0.76, 0.84, pow(sinTH, 9.0)) * 0.35;
    float hairGate = smoothstep(-0.15, 0.35, ndl) * smoothstep(0.15, 0.65, max(dot(N, V), 0.0));
    col += uHairRingColor * (ringPrimary + ringSecondary) * uHairRingStrength * hairGate * inkMask;
  }

  // 2b) Optional View-Space MatCap Reflection (MToon formula for armor, silk, leather or metallic sheen!)
  if (uHasMatcapMap > 0.5 && uMatcapStrength > 0.002) {
    vec3 camUpWorld = normalize(vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]) + vec3(0.0, 1e-5, 0.0));
    vec3 mcRight = normalize(cross(camUpWorld, V) + vec3(1e-5, 0.0, 0.0));
    vec3 mcUp = normalize(cross(V, mcRight));
    vec2 mcUv = vec2(dot(mcRight, N), dot(mcUp, N)) * 0.495 + 0.5;
    vec3 mcTex = texture2D(uMatcapMap, clamp(mcUv, 0.01, 0.99)).rgb;
    col += mcTex * (0.45 + 0.55 * albedo) * uMatcapStrength * inkMask;
  }

  // 3) View-Dependent Fresnel Anime Rim Light (bright razor rim on lit/grazing silhouette edge!)
  float fresnel = pow(1.0 - max(dot(N, V), 0.0), uRimPower);
  float rimGate = smoothstep(-0.25, 0.35, ndl * 0.55 + 0.45);
  float rimStep = smoothstep(0.38, 0.62, fresnel) * uRimStrength * uRimBoost * rimGate * inkMask;
  col += (uRimColor * uRimTint) * rimStep;

  // 4) HDR Selective Emissive (feeds 6-level Mipmap Bloom!)
  vec3 emMask = uHasEmissiveMap > 0.5 ? texture2D(uEmissiveMap, vUv).rgb : vec3(1.0);
  col += uEmissive * uEmissiveIntensity * emMask;

  gl_FragColor = vec4(col, uOpacity * tex.a);
}
`;

export function makeAnimeMat(opts: AnimeMatOpts = {}): THREE.ShaderMaterial {
  const base = new THREE.Color(opts.color ?? "#ffffff");
  const shadow = new THREE.Color(opts.shadowColor ?? "#6d5f88");
  const rim = new THREE.Color(opts.rimColor ?? "#e8d8ff");
  const spec = new THREE.Color(opts.specColor ?? "#ffffff");
  const emissive = new THREE.Color(opts.emissive ?? "#000000");
  const sssCol = new THREE.Color(opts.sssColor ?? "#f27456");

  const useFaceSdf = opts.faceSdf === false ? 0.0 : opts.isFace ? 1.0 : 0.0;
  const resolvedFaceSdfMap =
    opts.faceSdfMap !== undefined
      ? opts.faceSdfMap
      : useFaceSdf > 0.5
        ? getDefaultAnimeFaceSdfTex()
        : null;

  const mat = new THREE.ShaderMaterial({
    vertexShader: ANIME_VERT,
    fragmentShader: ANIME_FRAG,
    side: opts.side ?? THREE.FrontSide,
    transparent: opts.transparent ?? false,
    depthWrite: !(opts.transparent ?? false),
    uniforms: {
      uBaseColor: { value: base },
      uShadowColor: { value: shadow },
      uRimColor: { value: rim },
      uRimStrength: { value: opts.rimStrength ?? 0.34 },
      uRimPower: { value: opts.rimPower ?? 2.6 },
      uSpecColor: { value: spec },
      uSpecStrength: { value: opts.specStrength ?? 0.16 },
      uSpecSize: { value: opts.specSize ?? 0.94 },
      uEmissive: { value: emissive },
      uEmissiveIntensity: { value: opts.emissiveIntensity ?? 0.0 },
      uHasEmissiveMap: { value: opts.emissiveMap ? 1.0 : 0.0 },
      uEmissiveMap: { value: opts.emissiveMap ?? null },
      uSssColor: { value: sssCol },
      uSssStrength: { value: opts.sssStrength ?? (opts.isFace ? 0.22 : 0.0) },
      uSssWidth: { value: opts.sssWidth ?? 0.16 },
      uHasMatcapMap: { value: opts.matcapMap ? 1.0 : 0.0 },
      uMatcapMap: { value: opts.matcapMap ?? null },
      uMatcapStrength: { value: opts.matcapStrength ?? (opts.matcapMap ? 0.35 : 0.0) },
      uMetalness: { value: opts.metalness ?? 0.0 },
      uOpacity: { value: opts.opacity ?? 1.0 },
      uHasMap: { value: opts.map ? 1.0 : 0.0 },
      uMap: { value: opts.map ?? null },
      uIsFace: { value: opts.isFace ? 1.0 : 0.0 },
      uFaceSdf: { value: useFaceSdf },
      uHasFaceSdfMap: { value: resolvedFaceSdfMap ? 1.0 : 0.0 },
      uFaceSdfMap: { value: resolvedFaceSdfMap },
      uFaceShadowSoftness: { value: opts.faceShadowSoftness ?? 1.0 },
      uIsHair: { value: opts.isHair ? 1.0 : 0.0 },
      uHairRingColor: { value: new THREE.Color(opts.hairRingColor ?? "#fff6ee") },
      uHairRingStrength: { value: opts.hairRingStrength ?? (opts.isHair ? 0.44 : 0.0) },
      uHairRingShift: { value: opts.hairRingShift ?? 0.08 },
      uLightDir: ANIME_LIGHT.uLightDir,
      uKeyColor: ANIME_LIGHT.uKeyColor,
      uAmbientTint: ANIME_LIGHT.uAmbientTint,
      uRimTint: ANIME_LIGHT.uRimTint,
      uRimBoost: ANIME_LIGHT.uRimBoost,
    },
  });

  if (opts.outlineColor != null) {
    mat.userData.outlineColor = `#${new THREE.Color(opts.outlineColor).getHexString()}`;
  } else if ((opts.outlineColorMix ?? 0) > 0) {
    mat.userData.outlineColor = deriveInkColor(base, "#170b22", opts.outlineColorMix);
  }
  return mat;
}

// Inverted-Hull BackSide Anime Ink Outline Shader (screen-space stabilized + GPU skinning aware + anti-z-fighting bias!)
const HULL_VERT = /* glsl */ `
#include <skinning_pars_vertex>
uniform float uOutlineWidth;
void main() {
  vec3 transformed = position;
  vec3 objectNormal = normal;
  #ifdef USE_SKINNING
    #include <skinbase_vertex>
    #include <skinnormal_vertex>
    #include <skinning_vertex>
  #endif
  vec4 wp = modelMatrix * vec4(transformed, 1.0);
  vec3 wn = normalize(mat3(modelMatrix) * objectNormal);
  // Screen-space distance clamping so outlines stay hair-thin in face close-ups AND readable in wide shots
  float dist = length(cameraPosition - wp.xyz);
  float w = uOutlineWidth * clamp(dist * 0.28, 0.46, 2.05);
  wp.xyz += wn * w;
  gl_Position = projectionMatrix * viewMatrix * wp;
  gl_Position.z += 1.5e-5 * gl_Position.w;
}
`;

const HULL_FRAG = /* glsl */ `
uniform vec3 uOutlineColor;
void main() {
  gl_FragColor = vec4(uOutlineColor, 1.0);
}
`;

const hullMatCache = new Map<string, THREE.ShaderMaterial>();
export function getHullMat(width = 0.0052, color = "#13091d"): THREE.ShaderMaterial {
  const key = `${width.toFixed(5)}_${color}`;
  let m = hullMatCache.get(key);
  if (!m) {
    m = new THREE.ShaderMaterial({
      vertexShader: HULL_VERT,
      fragmentShader: HULL_FRAG,
      side: THREE.BackSide,
      uniforms: {
        uOutlineWidth: { value: width },
        uOutlineColor: { value: new THREE.Color(color) },
      },
    });
    hullMatCache.set(key, m);
  }
  return m;
}

/** Weld close vertex positions to compute smooth averaged normals for crack-free inverted-hull outlines! */
function buildSmoothOutlineGeo(src: THREE.BufferGeometry): THREE.BufferGeometry {
  const geo = src.clone();
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const count = pos.count;
  const map = new Map<string, number[]>();
  for (let i = 0; i < count; i++) {
    const k = `${Math.round(pos.getX(i) * 2000)},${Math.round(pos.getY(i) * 2000)},${Math.round(pos.getZ(i) * 2000)}`;
    let arr = map.get(k);
    if (!arr) {
      arr = [];
      map.set(k, arr);
    }
    arr.push(i);
  }
  geo.computeVertexNormals();
  const nrm = geo.attributes.normal as THREE.BufferAttribute;
  const outN = new Float32Array(count * 3);
  const v = new THREE.Vector3();
  for (const idxs of map.values()) {
    v.set(0, 0, 0);
    for (const i of idxs) {
      v.x += nrm.getX(i);
      v.y += nrm.getY(i);
      v.z += nrm.getZ(i);
    }
    if (v.lengthSq() > 1e-8) v.normalize();
    for (const i of idxs) {
      outN[i * 3] = v.x;
      outN[i * 3 + 1] = v.y;
      outN[i * 3 + 2] = v.z;
    }
  }
  geo.setAttribute("normal", new THREE.BufferAttribute(outN, 3));
  return geo;
}

/** Add a 3D mesh with optional inverted-hull anime ink outline and proper shadow/layer settings! */
export function addPart(
  parent: THREE.Object3D,
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  opts: {
    pos?: [number, number, number];
    rot?: [number, number, number];
    scale?: [number, number, number];
    outline?: number; // 0 = no hull outline, default 0.0046
    outlineColor?: string;
    noInkPass?: boolean; // default true (character uses inverted-hull outlines cleanly without double-inking)
    castShadow?: boolean;
    name?: string;
  } = {}
): THREE.Mesh {
  const mesh = new THREE.Mesh(geo, mat);
  if (opts.name) mesh.name = opts.name;
  if (opts.pos) mesh.position.set(...opts.pos);
  if (opts.rot) mesh.rotation.set(...opts.rot);
  if (opts.scale) mesh.scale.set(...opts.scale);
  mesh.castShadow = opts.castShadow ?? true;
  mesh.receiveShadow = true;
  // Put 3D anime character meshes on NOINK so inverted-hull outlines handle all crisp ink silhouettes cleanly!
  if (opts.noInkPass !== false) mesh.layers.set(NOINK);
  parent.add(mesh);

  const ow = opts.outline ?? 0.0046;
  if (ow > 0) {
    const resolvedInk = opts.outlineColor ?? (mat.userData?.outlineColor as string | undefined) ?? "#13091d";
    const hullGeo = buildSmoothOutlineGeo(geo);
    const hull = new THREE.Mesh(hullGeo, getHullMat(ow, resolvedInk));
    hull.name = (opts.name ?? "part") + "_ink";
    hull.layers.set(NOINK);
    hull.castShadow = false;
    hull.receiveShadow = false;
    mesh.add(hull);
  }
  return mesh;
}

// =========================================================================
// ANATOMICAL 3D SCULPTING GEOMETRY GENERATORS (NO PRIMITIVE BLOCKS!)
// =========================================================================

export type RingSpec = {
  y: number;
  rx: number;
  rz: number;
  xOff?: number;
  zOff?: number;
  /** Optional angular radius modulation fn(theta) where theta=0 is +X, PI/2 is +Z (front!), PI is -X, 3PI/2 is -Z (back!) */
  shape?: (theta: number) => [number, number]; // [xMul, zMul] or radial scale
  /** Optional radial multiplier fn(theta) for pleats, muscles, brow ridge, chin, spine furrow! */
  mod?: (theta: number) => number;
  /** Optional vertical y-offset along the ring (e.g., curved hemline, pointed collar, jawline!) */
  yMod?: (theta: number) => number;
};

/**
 * Watertight multi-ring anatomical lofter!
 * theta = 0 -> +X (character left), PI/2 -> +Z (FRONT face), PI -> -X (character right), 3PI/2 -> -Z (BACK).
 * UVs: u = 0.5 at front (+Z, theta = PI/2), wrapping cleanly [-PI/2 .. 3PI/2] so front-facing textures center at u=0.5!
 */
export function loftRings(
  rings: RingSpec[],
  radialSegs = 36,
  opts: { capBottom?: boolean; capTop?: boolean; openEnds?: boolean; uvFrontCenter?: boolean } = {}
): THREE.BufferGeometry {
  const nRings = rings.length;
  const cols = radialSegs + 1;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const yMin = rings[0].y;
  const yMax = rings[nRings - 1].y;
  const ySpan = Math.max(1e-5, yMax - yMin);

  for (let r = 0; r < nRings; r++) {
    const R = rings[r];
    const vCoord = (R.y - yMin) / ySpan;
    const xOff = R.xOff ?? 0;
    const zOff = R.zOff ?? 0;
    for (let s = 0; s <= radialSegs; s++) {
      const uCoord = s / radialSegs;
      // Map u=0.5 directly to front (+Z, theta = PI/2) so painted front face/chest textures map dead-center!
      const theta = opts.uvFrontCenter !== false
        ? (uCoord - 0.5) * Math.PI * 2 + Math.PI * 0.5
        : uCoord * Math.PI * 2;
      const m = R.mod ? R.mod(theta) : 1.0;
      const ym = R.yMod ? R.yMod(theta) : 0.0;
      let cx = Math.cos(theta) * R.rx * m;
      let cz = Math.sin(theta) * R.rz * m;
      if (R.shape) {
        const [sx, sz] = R.shape(theta);
        cx *= sx;
        cz *= sz;
      }
      positions.push(xOff + cx, R.y + ym, zOff + cz);
      // Flip U when uvFrontCenter is active so u increases LEFT-to-RIGHT (-X -> +X) across the front (+Z) face
      // — preventing logos/text like Senku's "E=mc²" from mirroring horizontally!
      uvs.push(opts.uvFrontCenter !== false ? 1.0 - uCoord : uCoord, vCoord);
    }
  }

  for (let r = 0; r < nRings - 1; r++) {
    for (let s = 0; s < radialSegs; s++) {
      const a = r * cols + s;
      const b = a + 1;
      const c = (r + 1) * cols + s;
      const d = c + 1;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  const capBot = opts.openEnds ? false : (opts.capBottom ?? true);
  const capTop = opts.openEnds ? false : (opts.capTop ?? true);

  if (capBot) {
    const R = rings[0];
    const centerIdx = positions.length / 3;
    positions.push(R.xOff ?? 0, R.y, R.zOff ?? 0);
    uvs.push(0.5, 0.0);
    for (let s = 0; s < radialSegs; s++) {
      indices.push(centerIdx, s, s + 1);
    }
  }

  if (capTop) {
    const R = rings[nRings - 1];
    const centerIdx = positions.length / 3;
    positions.push(R.xOff ?? 0, R.y, R.zOff ?? 0);
    uvs.push(0.5, 1.0);
    const base = (nRings - 1) * cols;
    for (let s = 0; s < radialSegs; s++) {
      indices.push(centerIdx, base + s + 1, base + s);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Curved Tapered 3D Sculpted Tube along a 3D spline!
 * Ideal for: Anime multi-lock hair (diamond/ribbon cross-section tapering to razor point!),
 * fluted swirl hairstyles, S-curving tails, capes, and sculpted draped sashes!
 */
export function sculptCurveTube(
  points: (THREE.Vector3 | [number, number, number])[],
  radiusFn: (t: number) => [number, number], // [rx, ry] elliptical radius along length t in [0..1]
  opts: {
    tubularSegs?: number;
    radialSegs?: number;
    flutes?: number; // e.g., 14 flutes for carved ribbed hair strands or energy coils!
    fluteDepth?: number;
    ridgeSharpness?: number; // makes crisp anime hair diamond ridge cross-section!
    capStart?: boolean;
    capEnd?: boolean;
  } = {}
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => (Array.isArray(p) ? new THREE.Vector3(...p) : p.clone())));
  const tSegs = opts.tubularSegs ?? 24;
  const rSegs = opts.radialSegs ?? 14;
  const flutes = opts.flutes ?? 0;
  const fluteDepth = opts.fluteDepth ?? 0.08;
  const ridge = opts.ridgeSharpness ?? 0;

  const frames = curve.computeFrenetFrames(tSegs, false);
  const pts = curve.getPoints(tSegs);

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const cols = rSegs + 1;

  const v = new THREE.Vector3();
  for (let i = 0; i <= tSegs; i++) {
    const t = i / tSegs;
    const P = pts[i];
    const N = frames.normals[i];
    const B = frames.binormals[i];
    const [rx, ry] = radiusFn(t);

    for (let j = 0; j <= rSegs; j++) {
      const u = j / rSegs;
      const th = u * Math.PI * 2;
      let m = 1.0;
      if (flutes > 0) {
        m *= 1.0 + fluteDepth * Math.cos(th * flutes);
      }
      if (ridge > 0) {
        // Diamond/almond anime hair lock cross-section with crisp spine ridges
        m *= 1.0 + ridge * Math.pow(Math.abs(Math.cos(th * 2)), 1.6);
      }
      const x = Math.cos(th) * rx * m;
      const y = Math.sin(th) * ry * m;
      v.copy(P).addScaledVector(N, x).addScaledVector(B, y);
      positions.push(v.x, v.y, v.z);
      uvs.push(u, t);
    }
  }

  for (let i = 0; i < tSegs; i++) {
    for (let j = 0; j < rSegs; j++) {
      const a = i * cols + j;
      const b = a + 1;
      const c = (i + 1) * cols + j;
      const d = c + 1;
      indices.push(a, b, c);
      indices.push(b, d, c);
    }
  }

  if (opts.capStart !== false) {
    const ci = positions.length / 3;
    positions.push(pts[0].x, pts[0].y, pts[0].z);
    uvs.push(0.5, 0);
    for (let j = 0; j < rSegs; j++) indices.push(ci, j + 1, j);
  }
  if (opts.capEnd !== false) {
    const ci = positions.length / 3;
    const last = pts[tSegs];
    positions.push(last.x, last.y, last.z);
    uvs.push(0.5, 1);
    const base = tSegs * cols;
    for (let j = 0; j < rSegs; j++) indices.push(ci, base + j, base + j + 1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Sculpted anatomical limb segment (bicep/forearm/thigh/shin) extending along -Y from joint origin (0,0,0) to (0,-len,0)! */
export function sculptLimbGeo(
  len: number,
  rTop: number,
  rMid: number,
  rBot: number,
  opts: { bulgeAt?: number; zScale?: number; muscleBell?: number } = {}
): THREE.BufferGeometry {
  const bAt = opts.bulgeAt ?? 0.36;
  const zs = opts.zScale ?? 0.94;
  const bell = opts.muscleBell ?? 0.1;
  const rings: RingSpec[] = [];
  const steps = 10;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps; // 0 = bottom (-len), 1 = top (0)
    const y = -len * (1 - t);
    const downT = 1 - t; // 0 = top, 1 = bottom
    let r: number;
    if (downT < bAt) {
      const k = downT / bAt;
      r = rTop + (rMid - rTop) * Math.sin(k * Math.PI * 0.5);
    } else {
      const k = (downT - bAt) / (1 - bAt);
      r = rMid + (rBot - rMid) * (k * k * (3 - 2 * k));
    }
    // Slight anatomical anterior muscle swell (bicep/quad) & posterior gastrocnemius curve
    const zOff = Math.sin(downT * Math.PI) * r * bell;
    rings.push({ y, rx: r, rz: r * zs, zOff });
  }
  return loftRings(rings, 22);
}

/** Deterministic [0..1) hash for procedural fabric grains & combed hair strands (zero Math.random flicker!). */
export function hash01(seed: number, index: number): number {
  const s = Math.sin(seed * 127.1 + index * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

/**
 * Parallel-transport (Rotation Minimizing Frame) sweep frames along any spline so hair ribbons
 * and garment tails NEVER flip 180 deg at vertical inflection points!
 */
function computeParallelFrames(
  curve: THREE.CatmullRomCurve3,
  tSegs: number,
  refUp: THREE.Vector3 = new THREE.Vector3(0, 0, 1)
): { pts: THREE.Vector3[]; tangents: THREE.Vector3[]; side: THREE.Vector3[]; normal: THREE.Vector3[] } {
  const pts = curve.getPoints(tSegs);
  const tangents: THREE.Vector3[] = [];
  const side: THREE.Vector3[] = [];
  const normal: THREE.Vector3[] = [];

  for (let i = 0; i <= tSegs; i++) {
    tangents.push(curve.getTangent(i / tSegs).normalize());
  }

  // Initial orthogonal frame at root using refUp (or fallback axis if parallel to initial tangent)
  const T0 = tangents[0];
  let N0 = refUp.clone();
  if (Math.abs(T0.dot(N0)) > 0.92) N0.set(1, 0, 0);
  const S0 = new THREE.Vector3().crossVectors(N0, T0).normalize();
  N0 = new THREE.Vector3().crossVectors(T0, S0).normalize();
  side.push(S0);
  normal.push(N0);

  const q = new THREE.Quaternion();
  for (let i = 1; i <= tSegs; i++) {
    q.setFromUnitVectors(tangents[i - 1], tangents[i]);
    const si = side[i - 1].clone().applyQuaternion(q).normalize();
    const ni = new THREE.Vector3().crossVectors(tangents[i], si).normalize();
    si.crossVectors(ni, tangents[i]).normalize();
    side.push(si);
    normal.push(ni);
  }
  return { pts, tangents, side, normal };
}

/**
 * Japanese Anime Beveled Crescent/Diamond Hair Ribbon Builder (zero Frenet twist!).
 * Produces crisp outer blade ink edges + central front crest (`ridge`) + optional swallowtail `forkAt` tip split.
 * UVs: `v = 0` root -> `v = 1` tip, `u = 0..1` around perimeter (pairs 1:1 with `paintHairStrandTex` & `isHair: true`).
 */
export function sculptHairRibbon(
  rawPoints: (THREE.Vector3 | [number, number, number])[],
  widthFn: (t: number) => number,
  opts: {
    curveSegs?: number;
    thickRatio?: number; // front-to-back depth relative to width (default 0.28)
    ridgeCrest?: number; // central crest sharpness (default 0.35)
    twistEnd?: number; // optional subtle spiral roll along tip in radians
    forkAt?: number; // optional split point in [0.55..0.9] creating twin swallowed tips
    forkSpread?: number; // tip separation distance in meters (default 0.022)
    refNormal?: THREE.Vector3; // surface outward direction at hair root (default +Z/+radial)
  } = {}
): THREE.BufferGeometry {
  const points = rawPoints.map((p) => (Array.isArray(p) ? new THREE.Vector3(...p) : p.clone()));
  const tSegs = Math.max(6, opts.curveSegs ?? 14);
  const thickRatio = opts.thickRatio ?? 0.28;
  const ridgeCrest = opts.ridgeCrest ?? 0.35;
  const twistEnd = opts.twistEnd ?? 0;

  // Cross-section perimeter (8 crisp vertices forming cambered diamond/crescent sheet, closed modulo 8)
  const profile: Array<[number, number]> = [
    [-1.0, 0.0],                       // 0: left razor blade edge
    [-0.5, 0.68],                      // 1: left front bevel
    [0.0, 1.0 + ridgeCrest],           // 2: front central ridge (catches Angel Ring!)
    [0.5, 0.68],                       // 3: right front bevel
    [1.0, 0.0],                        // 4: right razor blade edge
    [0.5, -0.34],                      // 5: right inner concave bevel
    [0.0, -0.44],                      // 6: back core
    [-0.5, -0.34],                     // 7: left inner concave bevel
  ];
  const rSegs = profile.length;
  const cols = rSegs + 1;

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const appendBranch = (
    branchPts: THREE.Vector3[],
    bSegs: number,
    bWidth: (bt: number) => number,
    tStart: number,
    tEnd: number
  ) => {
    const curve = new THREE.CatmullRomCurve3(branchPts);
    const refUp =
      opts.refNormal?.clone() ??
      new THREE.Vector3(branchPts[0].x, 0.15, branchPts[0].z).normalize();
    if (refUp.lengthSq() < 1e-4) refUp.set(0, 0, 1);
    const frames = computeParallelFrames(curve, bSegs, refUp);
    const baseVertOffset = positions.length / 3;
    const p = new THREE.Vector3();

    for (let i = 0; i <= bSegs; i++) {
      const bt = i / bSegs;
      const gt = tStart + (tEnd - tStart) * bt;
      const w = Math.max(0.0004, bWidth(bt));
      const d = w * thickRatio;
      const ang = twistEnd * gt;
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      const S0 = frames.side[i];
      const N0 = frames.normal[i];
      const P = frames.pts[i];

      for (let j = 0; j <= rSegs; j++) {
        const [px, py] = profile[j % rSegs];
        const rx = px * w;
        const ry = py * d;
        const sx = rx * ca - ry * sa;
        const ny = rx * sa + ry * ca;
        p.copy(P).addScaledVector(S0, sx).addScaledVector(N0, ny);
        positions.push(p.x, p.y, p.z);
        uvs.push(j / rSegs, gt);
      }
    }

    for (let i = 0; i < bSegs; i++) {
      for (let j = 0; j < rSegs; j++) {
        const a = baseVertOffset + i * cols + j;
        const b = a + 1;
        const c = baseVertOffset + (i + 1) * cols + j;
        const d = c + 1;
        indices.push(a, c, b);
        indices.push(b, c, d);
      }
    }

    // Cap root cleanly
    const rootCenter = positions.length / 3;
    positions.push(frames.pts[0].x, frames.pts[0].y, frames.pts[0].z);
    uvs.push(0.5, tStart);
    for (let j = 0; j < rSegs; j++) indices.push(rootCenter, baseVertOffset + j, baseVertOffset + j + 1);

    // Taper/cap tip cleanly
    const tipCenter = positions.length / 3;
    const last = frames.pts[bSegs];
    positions.push(last.x, last.y, last.z);
    uvs.push(0.5, tEnd);
    const tipBase = baseVertOffset + bSegs * cols;
    for (let j = 0; j < rSegs; j++) indices.push(tipCenter, tipBase + j + 1, tipBase + j);
  };

  if (opts.forkAt && opts.forkAt > 0.45 && opts.forkAt < 0.92 && points.length >= 3) {
    const forkT = opts.forkAt;
    const spread = opts.forkSpread ?? 0.024;
    const fullCurve = new THREE.CatmullRomCurve3(points);
    const mainSegs = Math.max(4, Math.round(tSegs * forkT));
    const trunkPts: THREE.Vector3[] = [];
    for (let i = 0; i <= Math.max(3, mainSegs); i++) {
      trunkPts.push(fullCurve.getPoint((i / Math.max(3, mainSegs)) * forkT));
    }
    appendBranch(trunkPts, mainSegs, (bt) => widthFn(bt * forkT), 0, forkT);

    // Twin left/right split lock tips diverging smoothly from forkT -> 1.0
    const forkPos = fullCurve.getPoint(forkT);
    const forkTan = fullCurve.getTangent(forkT).normalize();
    const refUp =
      opts.refNormal?.clone() ??
      new THREE.Vector3(forkPos.x, 0.15, forkPos.z).normalize();
    const forkSide = new THREE.Vector3().crossVectors(refUp, forkTan).normalize();
    const branchSegs = Math.max(4, tSegs - mainSegs);
    const rootW = widthFn(forkT) * 0.56;

    for (const sgn of [-1, 1] as const) {
      const bPts: THREE.Vector3[] = [];
      for (let i = 0; i <= 4; i++) {
        const lt = i / 4;
        const gt = forkT + (1 - forkT) * lt;
        const pt = fullCurve.getPoint(gt);
        const lat = (sgn * spread * Math.sin(lt * Math.PI * 0.65) + sgn * 0.25 * rootW * (1 - lt));
        pt.addScaledVector(forkSide, lat);
        bPts.push(pt);
      }
      appendBranch(bPts, branchSegs, (lt) => rootW * Math.max(0.02, 1 - Math.pow(lt, 1.35)), forkT, 1.0);
    }
  } else {
    appendBranch(points, tSegs, widthFn, 0, 1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export type GarmentRowSpec = {
  y: number;
  rx: number;
  rz: number;
  xOff?: number;
  zOff?: number;
  /** Sinusoidal drapery fold radial modulation amplitude (0..0.25, e.g., 0.08 for pleated skirt or flowing coat hem!) */
  foldAmp?: number;
  /** Number of pleats/folds around full circle (e.g., 8..22) */
  foldFreq?: number;
  foldPhase?: number;
  /** Asymmetric wavy hemline height offset around angle */
  hemWave?: number;
};

/**
 * Watertight Thickened Garment Shell Builder for Open Coats, Haori, Jackets, Cloaks & Pleated Skirts!
 * Supports clean front gaps (`openFrontAngle > 0` around `+Z`) AND real wall `thickness` (outer face + inner lining + stitched lapels/hems)
 * so clothes NEVER render as paper-thin single planes at oblique camera angles!
 */
export function sculptGarmentShell(
  rows: GarmentRowSpec[],
  opts: {
    rSegs?: number;
    /** Front opening angular gap centered at `+Z` (`0` = closed tunic/skirt; e.g. `0.55`..`0.95` rad = open coat/haori!) */
    openFrontAngle?: number;
    /** Real cloth thickness in meters (default `0.0055`; creates outer shell + dark interior lining + stitched hem!) */
    thickness?: number;
    /** Optional bottom front chamfer opening widening toward hem */
    hemOpenExtra?: number;
  } = {}
): THREE.BufferGeometry {
  const nRows = rows.length;
  const rSegs = Math.max(12, opts.rSegs ?? 38);
  const cols = rSegs + 1;
  const baseOpen = Math.max(0, Math.min(Math.PI * 1.4, opts.openFrontAngle ?? 0));
  const hemExtra = opts.hemOpenExtra ?? baseOpen * 0.28;
  const thick = Math.max(0, opts.thickness ?? 0.0055);
  const yMin = rows[0].y;
  const yMax = rows[nRows - 1].y;
  const ySpan = Math.max(1e-5, yMax - yMin);

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const sampleShell = (inset: number, flipWinding: boolean) => {
    const startVert = positions.length / 3;
    for (let r = 0; r < nRows; r++) {
      const R = rows[r];
      const v = (R.y - yMin) / ySpan; // 0 = bottom hem, 1 = top collar/waist
      const openNow = baseOpen > 0 ? baseOpen + hemExtra * (1 - v) : 0;
      const thStart = Math.PI * 0.5 + openNow * 0.5;
      const thSpan = Math.PI * 2 - openNow;
      const foldAmp = R.foldAmp ?? 0;
      const foldFreq = R.foldFreq ?? 10;
      const foldPhase = R.foldPhase ?? 0;
      const hemWave = R.hemWave ?? 0;

      for (let s = 0; s <= rSegs; s++) {
        const u = s / rSegs;
        const th = thStart + u * thSpan;
        // Fade pleats smoothly at lapel borders when coat is open
        const edgeFade = openNow > 0 ? Math.sin(u * Math.PI) : 1.0;
        const fold = 1.0 + foldAmp * edgeFade * Math.cos(th * foldFreq + foldPhase);
        const rx = Math.max(0.005, (R.rx - inset) * fold);
        const rz = Math.max(0.005, (R.rz - inset) * fold);
        const x = (R.xOff ?? 0) + Math.cos(th) * rx;
        const z = (R.zOff ?? 0) + Math.sin(th) * rz;
        const y = R.y + hemWave * Math.sin(th * Math.max(2, foldFreq * 0.5));
        positions.push(x, y, z);
        uvs.push(openNow > 0 ? u : (u + 0.5) % 1, v);
      }
    }

    for (let r = 0; r < nRows - 1; r++) {
      for (let s = 0; s < rSegs; s++) {
        const a = startVert + r * cols + s;
        const b = a + 1;
        const c = startVert + (r + 1) * cols + s;
        const d = c + 1;
        if (flipWinding) {
          indices.push(a, b, c);
          indices.push(b, d, c);
        } else {
          indices.push(a, c, b);
          indices.push(b, c, d);
        }
      }
    }
    return startVert;
  };

  const outerStart = sampleShell(0, false);

  if (thick > 0.0005) {
    const innerStart = sampleShell(thick, true);
    // Stitch bottom hem (r = 0, outward normal faces -Y)
    for (let s = 0; s < rSegs; s++) {
      const o0 = outerStart + s;
      const o1 = o0 + 1;
      const i0 = innerStart + s;
      const i1 = i0 + 1;
      indices.push(o0, o1, i0);
      indices.push(o1, i1, i0);
    }
    // Stitch top collar/waist border (r = nRows - 1, outward normal faces +Y)
    const topOff = (nRows - 1) * cols;
    for (let s = 0; s < rSegs; s++) {
      const o0 = outerStart + topOff + s;
      const o1 = o0 + 1;
      const i0 = innerStart + topOff + s;
      const i1 = i0 + 1;
      indices.push(o0, i0, o1);
      indices.push(o1, i0, i1);
    }
    // Stitch left/right vertical lapels when openFrontAngle > 0 (outward faces into front opening gap!)
    if (baseOpen > 0) {
      for (let r = 0; r < nRows - 1; r++) {
        // s = 0 lapel
        const oa = outerStart + r * cols;
        const ob = outerStart + (r + 1) * cols;
        const ia = innerStart + r * cols;
        const ib = innerStart + (r + 1) * cols;
        indices.push(oa, ia, ob);
        indices.push(ob, ia, ib);
        // s = rSegs lapel
        const oa2 = outerStart + r * cols + rSegs;
        const ob2 = outerStart + (r + 1) * cols + rSegs;
        const ia2 = innerStart + r * cols + rSegs;
        const ib2 = innerStart + (r + 1) * cols + rSegs;
        indices.push(oa2, ob2, ia2);
        indices.push(ob2, ib2, ia2);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Deterministic anime hair lock texture (`512x512`) calibrated to `sculptHairRibbon` & `sculptCurveTube` (`v=0` root -> `v=1` tip).
 * Adds combed dark/light cel strand striations, root shadow depth & optional ombré dyed tips (zero noisy shimmer!).
 */
export function paintHairStrandTex(
  opts: {
    baseColor?: string;
    rootShadowColor?: string;
    tipColor?: string;
    highlightColor?: string;
    strandCount?: number;
    seed?: number;
  } = {}
): THREE.CanvasTexture {
  const base = opts.baseColor ?? "#1f2438";
  const rootShade = opts.rootShadowColor ?? "#111322";
  const tipCol = opts.tipColor ?? base;
  const hiCol = opts.highlightColor ?? "#4b557c";
  const strands = opts.strandCount ?? 46;
  const seed = opts.seed ?? 42;

  return makeCanvasTex(512, 512, (ctx, w, h) => {
    // FlipY = true: bottom of canvas (y = h) maps to v = 0 (hair ROOT), top of canvas (y = 0) maps to v = 1 (TIP)!
    // Smooth gradual root-to-tip transition so crown dome & locks never show a hard stripe across the forehead!
    const bg = ctx.createLinearGradient(0, h, 0, 0);
    bg.addColorStop(0.0, base);
    bg.addColorStop(0.35, base);
    bg.addColorStop(0.82, base);
    bg.addColorStop(1.0, tipCol);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Subtle soft root occlusion near scalp origin (gentle alpha so spherical caps don't band!)
    const rootTint = ctx.createLinearGradient(0, h, 0, h * 0.55);
    rootTint.addColorStop(0.0, rootShade);
    rootTint.addColorStop(1.0, "rgba(0,0,0,0)");
    ctx.globalAlpha = 0.22;
    ctx.fillStyle = rootTint;
    ctx.fillRect(0, h * 0.55, w, h * 0.45);

    // Deterministic clean vertical combed strand striations
    for (let i = 0; i < strands; i++) {
      const x = (i / strands) * w + (hash01(seed, i * 3 + 1) - 0.5) * (w / strands) * 0.65;
      const isHighlight = hash01(seed, i * 3 + 2) > 0.62;
      const lw = 1.6 + hash01(seed, i * 3 + 3) * 3.8;
      ctx.strokeStyle = isHighlight ? hiCol : rootShade;
      ctx.globalAlpha = isHighlight ? 0.24 : 0.28;
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.moveTo(x, h);
      ctx.bezierCurveTo(
        x + (hash01(seed, i * 5 + 4) - 0.5) * 6,
        h * 0.66,
        x + (hash01(seed, i * 5 + 5) - 0.5) * 6,
        h * 0.33,
        x,
        0
      );
      ctx.stroke();
    }
    ctx.globalAlpha = 1.0;

    // Subtle crisp anime shine chevron band across mid-lock
    const band = ctx.createLinearGradient(0, h * 0.60, 0, h * 0.42);
    band.addColorStop(0.0, "rgba(255,255,255,0.0)");
    band.addColorStop(0.5, "rgba(255,255,255,0.12)");
    band.addColorStop(1.0, "rgba(255,255,255,0.0)");
    ctx.fillStyle = band;
    ctx.fillRect(0, h * 0.42, w, h * 0.18);
  });
}

/**
 * Deterministic anime cloth & garment fold texture (`512x512`) calibrated to `loftRings` / `sculptGarmentShell`.
 * Paints crisp cel fold lines, lapel/hem stitching, subtle fabric depth & optional pleat shading!
 */
export function paintClothFoldTex(
  opts: {
    baseColor?: string;
    foldColor?: string;
    seamColor?: string;
    trimColor?: string;
    pleats?: number;
    buttons?: number;
    pocketFlaps?: boolean;
    seed?: number;
    customDraw?: (ctx: CanvasRenderingContext2D, w: number, h: number) => void;
  } = {}
): THREE.CanvasTexture {
  const base = opts.baseColor ?? "#26314c";
  const foldCol = opts.foldColor ?? "#141a2b";
  const seamCol = opts.seamColor ?? "#0d111e";
  const trimCol = opts.trimColor;
  const pleats = opts.pleats ?? 0;
  const buttons = opts.buttons ?? 0;
  const seed = opts.seed ?? 108;

  return makeCanvasTex(512, 512, (ctx, w, h) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, w, h);

    // Subtle top/bottom ambient garment gradient (darker at waist/hem folds)
    const vg = ctx.createLinearGradient(0, 0, 0, h);
    vg.addColorStop(0.0, "rgba(255,255,255,0.05)");
    vg.addColorStop(0.55, "rgba(0,0,0,0.0)");
    vg.addColorStop(1.0, "rgba(10,8,20,0.20)");
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, w, h);

    // Optional skirt/coat vertical pleat shadow stripes
    if (pleats > 0) {
      for (let i = 0; i < pleats; i++) {
        const px = ((i + 0.5) / pleats) * w;
        const pw = (w / pleats) * 0.36;
        const pg = ctx.createLinearGradient(px - pw, 0, px + pw, 0);
        pg.addColorStop(0.0, "rgba(0,0,0,0)");
        pg.addColorStop(0.45, foldCol);
        pg.addColorStop(0.52, seamCol);
        pg.addColorStop(0.60, "rgba(0,0,0,0)");
        ctx.globalAlpha = 0.55;
        ctx.fillStyle = pg;
        ctx.fillRect(px - pw, h * 0.08, pw * 2, h * 0.92);
      }
      ctx.globalAlpha = 1.0;
    }

    // Symmetric waist/hip tension fold creases (stay clear of dead-center shirt placket & buttons!)
    ctx.strokeStyle = seamCol;
    ctx.lineCap = "round";
    for (let i = 0; i < 6; i++) {
      const sideSign = i % 2 === 0 ? -1 : 1;
      const fx = w * (0.5 + sideSign * (0.14 + hash01(seed, i * 4 + 1) * 0.16));
      const fy = h * (0.44 + hash01(seed, i * 4 + 2) * 0.34);
      const flen = 24 + hash01(seed, i * 4 + 3) * 32;
      const tilt = sideSign * (8 + hash01(seed, i * 4 + 4) * 14);
      ctx.globalAlpha = 0.28;
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(fx, fy);
      ctx.quadraticCurveTo(fx + tilt * 0.45, fy + flen * 0.55, fx + tilt, fy + flen);
      ctx.stroke();
    }
    ctx.globalAlpha = 1.0;

    // Optional front hem trim strip & panel seam lines
    if (trimCol) {
      ctx.fillStyle = trimCol;
      ctx.fillRect(0, h - 18, w, 14);
      ctx.strokeStyle = seamCol;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, h - 18);
      ctx.lineTo(w, h - 18);
      ctx.stroke();
    }

    // Subtle princess-seam inner ink accents framing chest/torso front (`u=0.5`)
    ctx.strokeStyle = seamCol;
    ctx.globalAlpha = 0.36;
    ctx.lineWidth = 2.2;
    for (const sgn of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(w * (0.5 + sgn * 0.11), h * 0.08);
      ctx.quadraticCurveTo(w * (0.5 + sgn * 0.085), h * 0.48, w * (0.5 + sgn * 0.095), h * 0.92);
      ctx.stroke();
    }
    ctx.globalAlpha = 1.0;

    // Optional pocket flaps
    if (opts.pocketFlaps) {
      ctx.fillStyle = foldCol;
      ctx.strokeStyle = seamCol;
      ctx.lineWidth = 2.6;
      for (const sgn of [-1, 1]) {
        const px = w * (0.5 + sgn * 0.22) - 20;
        const py = h * 0.72;
        ctx.fillRect(px, py, 40, 12);
        ctx.strokeRect(px, py, 40, 12);
      }
    }

    // Optional crisp front buttons (aspect-compensated for cylindrical torso wrap + placket line!)
    if (buttons > 0) {
      ctx.strokeStyle = seamCol;
      ctx.globalAlpha = 0.45;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(w * 0.5, h * 0.12);
      ctx.lineTo(w * 0.5, h * 0.90);
      ctx.stroke();
      ctx.globalAlpha = 1.0;

      for (let b = 0; b < buttons; b++) {
        const by = h * (0.28 + (b / Math.max(1, buttons)) * 0.46);
        ctx.fillStyle = foldCol;
        ctx.beginPath();
        ctx.ellipse(w * 0.5, by, 3.4, 5.4, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = seamCol;
        ctx.lineWidth = 1.8;
        ctx.stroke();
      }
    }

    if (opts.customDraw) opts.customDraw(ctx, w, h);
  });
}

/**
 * GPU-Skinned Dual/Multi-Bone Seamless Limb Builder (`THREE.SkinnedMesh` + synchronized `NOINK` inverted hull)!
 * Eliminates bare shoulder/elbow/knee spheres on sleeveless limbs by binding one continuous sculpted tube
 * across an array of hierarchical joint `THREE.Group`s (`[shoulder, elbow, wrist]` or `[thigh, knee, ankle]`)!
 */
export function buildSkinnedLimb(
  jointsChain: THREE.Group[],
  segmentLengths: number[],
  radiusAt: (t: number) => [number, number], // [rx, rz] for t in [0..1] from root -> distal tip
  mat: THREE.Material,
  opts: {
    steps?: number;
    rSegs?: number;
    outline?: number;
    outlineColor?: string;
    name?: string;
  } = {}
): { mesh: THREE.SkinnedMesh; hull?: THREE.SkinnedMesh; skeleton: THREE.Skeleton; bones: THREE.Bone[] } {
  const nBones = jointsChain.length;
  const steps = Math.max(12, opts.steps ?? 22);
  const rSegs = Math.max(12, opts.rSegs ?? 20);
  const totalLen = segmentLengths.reduce((acc, L) => acc + L, 0);

  // Compute normalized joint boundary t-positions along [0..1]
  const boneTs: number[] = [0];
  let accum = 0;
  for (let i = 0; i < segmentLengths.length; i++) {
    accum += segmentLengths[i];
    boneTs.push(accum / Math.max(1e-5, totalLen));
  }

  // Sculpt single continuous mesh downward along -Y from jointsChain[0]
  const rings: RingSpec[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const [rx, rz] = radiusAt(t);
    rings.push({ y: -t * totalLen, rx, rz });
  }
  const geo = loftRings(rings, rSegs);
  const posAttr = geo.attributes.position as THREE.BufferAttribute;
  const vCount = posAttr.count;
  const skinIndices = new Uint16Array(vCount * 4);
  const skinWeights = new Float32Array(vCount * 4);

  // Assign smooth Falloff Gaussian-blend skin weights across the nearest two bones
  for (let i = 0; i < vCount; i++) {
    const t = Math.max(0, Math.min(1, -posAttr.getY(i) / Math.max(1e-5, totalLen)));
    let bA = 0;
    for (let k = 0; k < boneTs.length - 1; k++) {
      if (t >= boneTs[k]) bA = k;
    }
    bA = Math.min(nBones - 1, bA);
    const bB = Math.min(nBones - 1, bA + 1);
    const span = Math.max(1e-4, (boneTs[bB] ?? 1) - (boneTs[bA] ?? 0));
    const localT = (t - (boneTs[bA] ?? 0)) / span;
    // Smoothstep concentration around intermediate joint band [0.65..1.0 -> 0..0.35 next segment]
    const wNext = bA === bB ? 0 : smStep(0.68, 1.0, localT) * 0.5;
    skinIndices[i * 4] = bA;
    skinIndices[i * 4 + 1] = bB;
    skinWeights[i * 4] = 1.0 - wNext;
    skinWeights[i * 4 + 1] = wNext;
  }
  geo.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(skinIndices, 4));
  geo.setAttribute("skinWeight", new THREE.Float32BufferAttribute(skinWeights, 4));

  // Create hierarchical bones attached cleanly inside existing joint Groups
  const rootGroup = jointsChain[0];
  const bones: THREE.Bone[] = [];
  for (let i = 0; i < nBones; i++) {
    const bone = new THREE.Bone();
    bone.name = `${opts.name ?? "skinned"}_bone_${i}`;
    jointsChain[i].add(bone);
    bones.push(bone);
  }
  rootGroup.updateMatrixWorld(true);
  for (const b of bones) b.updateMatrixWorld(true);

  const skeleton = new THREE.Skeleton(bones);
  const mesh = new THREE.SkinnedMesh(geo, mat);
  mesh.name = opts.name ?? "skinned_limb";
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  mesh.layers.set(NOINK);
  rootGroup.add(mesh);
  mesh.bind(skeleton);

  let hull: THREE.SkinnedMesh | undefined;
  const ow = opts.outline ?? 0.0044;
  if (ow > 0) {
    const ink = opts.outlineColor ?? (mat.userData?.outlineColor as string | undefined) ?? "#13091d";
    const hullGeo = buildSmoothOutlineGeo(geo);
    hull = new THREE.SkinnedMesh(hullGeo, getHullMat(ow, ink));
    hull.name = (opts.name ?? "skinned_limb") + "_ink";
    hull.layers.set(NOINK);
    hull.castShadow = false;
    hull.receiveShadow = false;
    hull.frustumCulled = false;
    rootGroup.add(hull);
    hull.bind(skeleton, mesh.bindMatrix);
  }

  return { mesh, hull, skeleton, bones };
}

// =========================================================================
// ARTICULATED 5-FINGER 3-PHALANX 3D ANIME HAND (+ OPTIONAL CLAWS & 9 GESTURES!)
// =========================================================================
export type HandGesture3D =
  | "open"
  | "fist"
  | "point_up"
  | "power_palm"
  | "relaxed"
  | "grip_staff"
  | "grip_blade"
  | "finger_gun"
  | "peace"
  | "snap";

export type Hand3D = {
  root: THREE.Group;
  fingers: THREE.Group[][]; // [finger 0..4 (thumb, index, mid, ring, pinky)][phalanx 0..2]
  setGesture: (gesture: HandGesture3D) => void;
};

export function buildHand3D(
  side: -1 | 1, // -1 = character's right (-X), +1 = character's left (+X)
  skinMat: THREE.Material,
  opts: { scale?: number; claws?: boolean; clawMat?: THREE.Material; outline?: number; outlineColor?: string } = {}
): Hand3D {
  const sc = opts.scale ?? 1.0;
  const ow = (opts.outline ?? 0.0030) * sc;
  const inkCol = opts.outlineColor ?? (skinMat.userData?.outlineColor as string | undefined);
  const root = new THREE.Group();
  root.name = side < 0 ? "hand_R" : "hand_L";

  // Sculpted anatomical trapezoidal palm + knuckle metacarpal ridge + thenar muscle pad!
  const palmRings: RingSpec[] = [
    { y: -0.088 * sc, rx: 0.044 * sc, rz: 0.0165 * sc, zOff: -0.001 * sc },
    { y: -0.062 * sc, rx: 0.045 * sc, rz: 0.0185 * sc, zOff: 0.0015 * sc },
    { y: -0.025 * sc, rx: 0.039 * sc, rz: 0.0195 * sc },
    { y: 0.006 * sc, rx: 0.030 * sc, rz: 0.020 * sc },
  ];
  addPart(root, loftRings(palmRings, 18), skinMat, { outline: ow, outlineColor: inkCol, name: "palm" });

  // Thenar pad (thumb base muscle swell) + outer hypothenar heel (zero flat block palms!)
  addPart(root, new THREE.SphereGeometry(0.018 * sc, 10, 8), skinMat, {
    pos: [-side * 0.020 * sc, -0.042 * sc, 0.009 * sc],
    scale: [0.95, 1.55, 0.72],
    outline: 0,
    castShadow: false,
  });
  addPart(root, new THREE.SphereGeometry(0.015 * sc, 10, 8), skinMat, {
    pos: [side * 0.023 * sc, -0.048 * sc, 0.007 * sc],
    scale: [0.85, 1.60, 0.68],
    outline: 0,
    castShadow: false,
  });

  const clawMat = opts.clawMat ?? makeAnimeMat({ color: "#140c1a", shadowColor: "#0a0610", specStrength: 0.55, specSize: 0.88 });
  const fingers: THREE.Group[][] = [];

  // 0: 3-joint opposable Thumb (metacarpal base -> proximal -> distal pad)
  const th1 = new THREE.Group();
  th1.position.set(-side * 0.036 * sc, -0.026 * sc, 0.011 * sc);
  root.add(th1);
  addPart(th1, sculptLimbGeo(0.025 * sc, 0.0125 * sc, 0.0115 * sc, 0.0105 * sc), skinMat, { outline: ow * 0.78, outlineColor: inkCol });

  const th2 = new THREE.Group();
  th2.position.set(0, -0.024 * sc, 0);
  th1.add(th2);
  addPart(th2, sculptLimbGeo(0.024 * sc, 0.0102 * sc, 0.0095 * sc, 0.0088 * sc), skinMat, { outline: ow * 0.75, outlineColor: inkCol });

  const th3 = new THREE.Group();
  th3.position.set(0, -0.023 * sc, 0);
  th2.add(th3);
  addPart(th3, sculptLimbGeo(0.021 * sc, 0.0086 * sc, 0.0078 * sc, 0.0062 * sc), skinMat, { outline: ow * 0.72, outlineColor: inkCol });
  if (opts.claws) {
    addPart(th3, new THREE.ConeGeometry(0.0064 * sc, 0.016 * sc, 8), clawMat, {
      pos: [0, -0.024 * sc, 0.002 * sc],
      rot: [Math.PI, 0, 0],
      outline: ow * 0.48,
    });
  }
  fingers.push([th1, th2, th3]);

  // 1..4: True 3-Phalanx Index, Middle, Ring, Pinky!
  const fSpecs = [
    { x: -side * 0.030, len1: 0.036, len2: 0.026, len3: 0.020, r: 0.0094 }, // Index
    { x: -side * 0.010, len1: 0.041, len2: 0.029, len3: 0.022, r: 0.0098 }, // Middle
    { x: side * 0.010, len1: 0.038, len2: 0.027, len3: 0.020, r: 0.0091 },  // Ring
    { x: side * 0.029, len1: 0.030, len2: 0.021, len3: 0.016, r: 0.0079 },  // Pinky
  ];

  for (let i = 0; i < fSpecs.length; i++) {
    const fs = fSpecs[i];
    const p1 = new THREE.Group();
    p1.position.set(fs.x * sc, -0.084 * sc, 0);
    root.add(p1);
    addPart(p1, sculptLimbGeo(fs.len1 * sc, fs.r * sc, fs.r * 0.94 * sc, fs.r * 0.88 * sc), skinMat, {
      outline: ow * 0.70,
      outlineColor: inkCol,
    });

    const p2 = new THREE.Group();
    p2.position.set(0, -fs.len1 * sc, 0);
    p1.add(p2);
    addPart(p2, sculptLimbGeo(fs.len2 * sc, fs.r * 0.86 * sc, fs.r * 0.80 * sc, fs.r * 0.74 * sc), skinMat, {
      outline: ow * 0.68,
      outlineColor: inkCol,
    });

    const p3 = new THREE.Group();
    p3.position.set(0, -fs.len2 * sc, 0);
    p2.add(p3);
    addPart(p3, sculptLimbGeo(fs.len3 * sc, fs.r * 0.72 * sc, fs.r * 0.65 * sc, fs.r * 0.50 * sc), skinMat, {
      outline: ow * 0.65,
      outlineColor: inkCol,
    });

    if (opts.claws) {
      addPart(p3, new THREE.ConeGeometry(fs.r * 0.56 * sc, 0.016 * sc, 8), clawMat, {
        pos: [0, -(fs.len3 + 0.005) * sc, 0.0015 * sc],
        rot: [Math.PI, 0, 0],
        outline: ow * 0.42,
      });
    }
    fingers.push([p1, p2, p3]);
  }

  const setGesture: Hand3D["setGesture"] = (g) => {
    const [th, idx, mid, rng, pnk] = fingers;
    for (const [a, b, c] of fingers) {
      a.rotation.set(0, 0, 0);
      b.rotation.set(0, 0, 0);
      c.rotation.set(0, 0, 0);
    }
    const curl = (f: THREE.Group[], x1: number, x2: number, x3: number, z1 = 0) => {
      f[0].rotation.set(x1, 0, z1);
      f[1].rotation.set(x2, 0, 0);
      f[2].rotation.set(x3, 0, 0);
    };

    if (g === "relaxed") {
      curl(th, 0.20, 0.18, 0.22, -side * 0.40);
      curl(idx, 0.26, 0.34, 0.28, -side * 0.04);
      curl(mid, 0.34, 0.42, 0.34, 0);
      curl(rng, 0.42, 0.50, 0.40, side * 0.04);
      curl(pnk, 0.52, 0.58, 0.48, side * 0.08);
    } else if (g === "fist") {
      curl(th, 0.62, 0.68, 0.65, side * 0.36);
      for (const f of [idx, mid, rng, pnk]) curl(f, 1.32, 1.46, 1.05, 0);
    } else if (g === "grip_staff" || g === "grip_blade") {
      // Closed anatomical fist around a cylinder tunnel centered at (0, -0.062, +0.026) along palm X axis
      curl(th, 0.62, 0.72, 0.56, side * 0.34);
      const a1 = g === "grip_blade" ? 1.24 : 1.12;
      const a2 = g === "grip_blade" ? 1.36 : 1.20;
      const a3 = g === "grip_blade" ? 1.02 : 0.92;
      for (const f of [idx, mid, rng, pnk]) curl(f, a1, a2, a3, 0);
    } else if (g === "snap") {
      // Crisp thumb + middle-finger snap pinch with expressive index/ring/pinky spread
      curl(th, 0.68, 0.74, 0.54, side * 0.36);
      curl(idx, 0.08, 0.10, 0.08, -side * 0.14);
      curl(mid, 1.06, 1.18, 0.88, 0);
      curl(rng, 0.72, 0.84, 0.64, side * 0.08);
      curl(pnk, 0.38, 0.44, 0.34, side * 0.18);
    } else if (g === "point_up") {
      curl(th, 0.52, 0.55, 0.48, side * 0.22);
      curl(idx, -0.06, -0.04, -0.02, -side * 0.04);
      for (const f of [mid, rng, pnk]) curl(f, 1.34, 1.42, 1.02, 0);
    } else if (g === "finger_gun") {
      curl(th, -0.06, 0.04, 0.02, -side * 0.64);
      curl(idx, -0.05, -0.03, -0.02, -side * 0.04);
      for (const f of [mid, rng, pnk]) curl(f, 1.36, 1.45, 1.05, 0);
    } else if (g === "peace") {
      curl(th, 0.56, 0.60, 0.52, side * 0.28);
      curl(idx, -0.05, -0.03, -0.02, -side * 0.16);
      curl(mid, -0.05, -0.03, -0.02, side * 0.12);
      for (const f of [rng, pnk]) curl(f, 1.34, 1.44, 1.02, 0);
    } else if (g === "power_palm") {
      curl(th, 0.14, 0.12, 0.10, -side * 0.72);
      curl(idx, 0.14, 0.18, 0.14, -side * 0.22);
      curl(mid, 0.12, 0.16, 0.12, -side * 0.03);
      curl(rng, 0.14, 0.18, 0.14, side * 0.16);
      curl(pnk, 0.18, 0.22, 0.16, side * 0.34);
    } else {
      // open
      curl(th, 0.10, 0.08, 0.06, -side * 0.55);
      curl(idx, 0.06, 0.06, 0.05, -side * 0.14);
      curl(mid, 0.06, 0.06, 0.05, 0);
      curl(rng, 0.06, 0.06, 0.05, side * 0.12);
      curl(pnk, 0.08, 0.08, 0.06, side * 0.24);
    }
  };
  setGesture("relaxed");

  return { root, fingers, setGesture };
}

// =========================================================================
// ARTICULATED 3D SKELETON RIG BASE & X-RAY BONE VISUALIZER
// =========================================================================
export type RigJoints = {
  hips: THREE.Group;
  spine: THREE.Group;
  chest: THREE.Group;
  neck: THREE.Group;
  head: THREE.Group;
  shoulderL: THREE.Group;
  elbowL: THREE.Group;
  wristL: THREE.Group;
  shoulderR: THREE.Group;
  elbowR: THREE.Group;
  wristR: THREE.Group;
  thighL: THREE.Group;
  kneeL: THREE.Group;
  ankleL: THREE.Group;
  thighR: THREE.Group;
  kneeR: THREE.Group;
  ankleR: THREE.Group;
  extra?: Record<string, THREE.Group>;
};

export type AnimeExpr =
  | "neutral"
  | "smirk"
  | "grin"
  | "serious"
  | "intense"
  | "snarl"
  | "shout"
  | "shock"
  | "pain"
  | "smug_closed";

export interface AnimeRig3D {
  name: string;
  root: THREE.Group;
  joints: RigJoints;
  handL: Hand3D;
  handR: Hand3D;
  setPose: (pose: string, t?: number) => void;
  setAction?: (action: string, p: number, t: number) => void;
  /** Swap live facial expression mid-shot (with deterministic natural eye-blinking & optional lip-flap!) */
  setExpr?: (expr: AnimeExpr | string, t?: number, talk?: boolean) => void;
  /** Shift live iris gaze direction (`gx` -1..1 left/right, `gy` -1..1 down/up) so characters glance at objects/enemies! */
  setGaze?: (gx: number, gy: number) => void;
  setXRayRig: (on: boolean) => void;
  getBoneCount: () => number;
}

export const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
export const smStep = (a: number, b: number, x: number) => {
  const u = clamp01((x - a) / Math.max(1e-5, b - a));
  return u * u * (3 - 2 * u);
};
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/**
 * Adds a sleek glowing cyan/gold octahedral bone-rig visualizer directly inside the actual joint hierarchy!
 * When `setXRayRig(true)` is toggled on, the character mesh turns ghostly translucent and every real 3D bone
 * & articulated joint sphere lights up — proving the rig is a 100% real hierarchical 3D skeleton!
 */
export function attachBoneVisualizer(joints: RigJoints): {
  overlay: THREE.Group[];
  boneCount: number;
} {
  const overlays: THREE.Group[] = [];
  const jointMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(0.2, 2.8, 3.2),
    depthTest: false,
    transparent: true,
    opacity: 0.95,
  });
  const boneMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(2.4, 1.5, 0.2),
    depthTest: false,
    transparent: true,
    opacity: 0.85,
  });

  const pairs: [THREE.Group, THREE.Group][] = [
    [joints.hips, joints.spine],
    [joints.spine, joints.chest],
    [joints.chest, joints.neck],
    [joints.neck, joints.head],
    [joints.chest, joints.shoulderL],
    [joints.shoulderL, joints.elbowL],
    [joints.elbowL, joints.wristL],
    [joints.chest, joints.shoulderR],
    [joints.shoulderR, joints.elbowR],
    [joints.elbowR, joints.wristR],
    [joints.hips, joints.thighL],
    [joints.thighL, joints.kneeL],
    [joints.kneeL, joints.ankleL],
    [joints.hips, joints.thighR],
    [joints.thighR, joints.kneeR],
    [joints.kneeR, joints.ankleR],
  ];

  // Add extra bone chains (tails, capes, wings, ears, etc.)
  if (joints.extra) {
    for (const grp of Object.values(joints.extra)) {
      if (grp.parent && grp.parent instanceof THREE.Group) {
        pairs.push([grp.parent, grp]);
      }
    }
  }

  const allJoints = new Set<THREE.Group>();
  for (const [a, b] of pairs) {
    allJoints.add(a);
    allJoints.add(b);
    const len = b.position.length();
    if (len > 0.01) {
      const g = new THREE.Group();
      g.visible = false;
      g.renderOrder = 999;
      // Classic Blender/Maya octahedral bone shape pointing from parent joint a -> child joint b
      const oct = new THREE.OctahedronGeometry(Math.min(0.028, len * 0.14), 0);
      oct.scale(1, len / (Math.min(0.028, len * 0.14) * 2), 1);
      oct.translate(0, len * 0.5, 0);
      const bm = new THREE.Mesh(oct, boneMat);
      bm.layers.set(NOINK);
      bm.renderOrder = 999;
      const dir = b.position.clone().normalize();
      bm.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
      g.add(bm);
      a.add(g);
      overlays.push(g);
    }
  }

  const sphGeo = new THREE.SphereGeometry(0.022, 10, 8);
  for (const j of allJoints) {
    const g = new THREE.Group();
    g.visible = false;
    g.renderOrder = 1000;
    const m = new THREE.Mesh(sphGeo, jointMat);
    m.layers.set(NOINK);
    m.renderOrder = 1000;
    g.add(m);
    j.add(g);
    overlays.push(g);
  }

  return { overlay: overlays, boneCount: pairs.length + 10 }; // +10 finger chains!
}

/** Toggle X-ray ghost mode on character meshes so the skeletal bones shine through cleanly! */
export function applyXRayMode(root: THREE.Group, overlays: THREE.Group[], on: boolean) {
  for (const o of overlays) o.visible = on;
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    if (overlays.some((ov) => ov === mesh.parent)) return;
    if (mesh.name.endsWith("_ink")) {
      mesh.visible = !on;
      return;
    }
    const mat = mesh.material as THREE.ShaderMaterial;
    if (mat && mat.uniforms && mat.uniforms.uOpacity) {
      mat.transparent = on;
      mat.depthWrite = !on;
      mat.uniforms.uOpacity.value = on ? 0.28 : 1.0;
    }
  });
}

/** Utility: create crisp sRGB CanvasTexture with high anisotropy */
export function makeCanvasTex(w: number, h: number, draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void): THREE.CanvasTexture {
  // Node evaluates poses and meshes without uploading color textures.
  if (typeof document === "undefined") return new THREE.CanvasTexture(null!);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  draw(ctx, w, h);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

// =========================================================================
// STUDIO 3D ANIME HEAD SCULPTOR & DISTORTION-FREE SHONEN FACE PAINTER
// Solves "circle/egg head" and "cylindrical squished eyes" permanently!
//   - True 14-ring shonen shield-head silhouette (vertical temples, crisp jaw corner,
//     razor-sharp pointed V-chin, upswept side-profile jawline, flattened front plane)
//   - Distortion-free planar front-face UV projection (76% of 1024px width maps flat onto front face!)
//   - Real 3D sculpted anime nose (sharp in 3/4 & side profile!) + real 3D sculpted anime ears
// =========================================================================
export type AnimeHeadArchetype =
  | "shonen_male"
  | "female_anime"
  | "muscular_boss"
  | "chibi_kid"
  | "sleek_bishonen"
  | "angular_seinen"
  | "soft_youth"
  | "tall_elegant";

export type AnimeHeadOpts = {
  /** Character head archetype preset (tunes jaw sharpness, cheek softness, face length, brow/nose/width automatically!) */
  archetype?: AnimeHeadArchetype;
  /** Overall scale multiplier (default 1.0 -> ~0.245m tall anime head) */
  scale?: number;
  /** Global width multiplier (default auto from archetype; e.g. 0.90 slender, 1.12 broad) */
  widthScale?: number;
  /** Pointed chin sharpness 0.65..1.35 (default auto from archetype) */
  jawSharpness?: number;
  /** Vertical jaw/midface length multiplier 0.78..1.25 (default auto from archetype; >1 sleek/tall, <1 compact/youthful) */
  faceLength?: number;
  /** Cranium dome height above brow 0.72..1.18 (default auto from archetype ~0.92; lower values prevent tall empty forehead) */
  foreheadHeight?: number;
  /** Front-to-back skull depth multiplier 0.85..1.20 (default auto from archetype) */
  craniumDepth?: number;
  /** Cheekbone / midface horizontal width multiplier 0.82..1.22 (default auto from archetype) */
  cheekWidth?: number;
  /** Gonion jaw-corner width multiplier 0.76..1.30 (default auto from archetype; >1.15 square seinen/boss jaw) */
  jawWidth?: number;
  /** Vertical position multiplier of jaw corner angle 0.75..1.25 (default auto from archetype) */
  jawHeight?: number;
  /** Lower jaw corner squareness/crispness 0..1.5 (0 = soft curved oval, 1 = sharp anime angle, 1.4 = square seinen) */
  jawAngle?: number;
  /** Chin tip width/bluntness multiplier 0.65..1.55 (0.75 razor V-chin, 1.0 balanced, 1.35 broad cleft/square chin) */
  chinWidth?: number;
  /** Chin forward protrusion offset -0.5..1.2 (default 0.0 -> clean natural profile without protruding pelican bump!) */
  chinForward?: number;
  /** 3D nose protrusion scale (default auto from archetype) */
  noseScale?: number;
  /** Nasal bridge crest height/sharpness multiplier 0.5..1.5 (default auto from archetype) */
  noseBridge?: number;
  /** Vertical nose tip shift in meters at scale=1 (e.g. -0.005 low, +0.005 upturned; default 0) */
  noseTipY?: number;
  /** Analytic 3D brow ridge depth multiplier 0..2.0 (default auto from archetype) */
  browRidge?: number;
  /** 3D ear scale (default 1.0; set 0 to sculpt custom non-human ears!) */
  earScale?: number;
  /** Embed continuous sub-cranial occipital neck socket inside head base (default true; prevents profile air gap!) */
  neckSocket?: boolean;
  /** Relative neck socket radius multiplier to match custom neck thickness (default 1.0) */
  neckRadius?: number;
  /** Optional per-ring overrides or transformer callback for bespoke skull silhouettes! */
  customRings?: Partial<RingSpec>[] | ((baseRings: RingSpec[]) => RingSpec[]);
  /** Outline thickness (default 0.0042) */
  outline?: number;
  /** Outline ink color (default #160c20) */
  outlineColor?: string;
  /** Subtle analytic 3D anime facial profile relief (superellipse jaw-edge + brow/socket/cheek contour, 0..1.5, default 1.0) */
  profileRelief?: number;
};

export type AnimeFaceLayout = {
  cx: number;
  eyeY: number;
  eyeDx: number;
  eyeW: number;
  eyeH: number;
  noseY: number;
  mouthY: number;
};

export type AnimeFaceOpts = {
  skinColor?: string;
  skinShade?: string;
  irisColor?: string;
  irisInnerColor?: string;
  irisDarkColor?: string;
  browColor?: string;
  lashColor?: string;
  expr?: AnimeExpr;
  /** Draw closed anime blinking eyelids while preserving eyebrows, mouth & custom scars/markings! */
  blink?: boolean;
  /** Optional talking/shouting lip-flap state: 0 = expression default, 1 = half-open syllable, 2 = wide-open syllable */
  mouthOpen?: 0 | 1 | 2;
  /** Optional live iris look direction: `[gx, gy]` in `[-1..1, -1..1]` (`+gx` looks character-left / viewer-right, `+gy` looks up!) */
  gaze?: [number, number];
  eyeShape?: "sharp_shonen" | "wide_hero" | "narrow_cool" | "soft_female";
  eyeScale?: number;
  /** Vertical eye center as fraction of texture height from top (default 0.535; lower = higher forehead, higher = lower eyes) */
  eyeYFrac?: number;
  /** Horizontal eye-to-eye spacing multiplier (default 1.0; <0.95 close-set sharp, >1.05 wide youthful) */
  eyeSpacing?: number;
  /** Horizontal eye width multiplier independent of height (default 1.0) */
  eyeWidthScale?: number;
  /** Vertical eye height multiplier independent of width (default 1.0; 0.76 sleek cool, 1.20 large youthful/shojo) */
  eyeHeightScale?: number;
  /** Outer-corner eye tilt (`-1.0` droopy tareme .. `0` level .. `+1.0` sharp upswept tsurime; default 0.15) */
  eyeSlant?: number;
  /** Iris & pupil size multiplier independent of eye opening (default 1.0; 0.78 sharp Gojo/seinen irises) */
  irisScale?: number;
  /** Upper/lower lash thickness multiplier (default 1.0) */
  lashWeight?: number;
  /** Vertical eyebrow shift in 1024px texture space (negative = closer to eyes for cool/intense characters; default 0) */
  browHeightOffset?: number;
  /** Eyebrow thickness multiplier (default 1.0) */
  browThickness?: number;
  /** Extra eyebrow inner-to-outer tilt in px (positive = fiercer slant; default 0) */
  browSlantOffset?: number;
  /** Horizontal mouth width multiplier (default 1.0) */
  mouthWidthScale?: number;
  /** Vertical mouth shift as fraction of texture height (default 0) */
  mouthYOffset?: number;
  /** Vertical nose shadow accent shift as fraction of texture height (default 0) */
  noseYOffset?: number;
  /** Cheek blush tint strength multiplier `0..2` (default 0.65; set 0 for stoic/cold characters) */
  cheekBlush?: number;
  /** Lower chin/jaw gradient shade strength `0..2` (default 0.70) */
  jawContourAlpha?: number;
  /** Optional deterministic blink timing seed so multiple characters on-screen never blink in robotic unison! */
  blinkSeed?: number;
  /** Bounded LRU cache cap per face controller (default 16 textures, disposing oldest unused variants to cap VRAM) */
  maxCacheEntries?: number;
  /** Optional character-specific overlay (e.g. Senku's stone cracks, Sukuna's markings, Gojo's Six Eyes, Luffy's scar!) */
  customDraw?: (ctx: CanvasRenderingContext2D, w: number, h: number, layout: AnimeFaceLayout) => void;
};

/**
 * Paint a studio-grade 1024x1024 shonen anime face texture calibrated 1:1 to `buildAnimeHead3D`'s planar front UVs!
 * Supports 10 rich anime expressions (`neutral`, `smirk`, `grin`, `serious`, `intense`, `snarl`, `shout`, `shock`,
 * `pain`, `smug_closed`) + live `blink` eyelids + `mouthOpen` lip-flap while preserving `customDraw` scars/markings!
 */
export function paintAnimeFaceTex(opts: AnimeFaceOpts = {}): THREE.CanvasTexture {
  const skin = opts.skinColor ?? "#f5d0b5";
  const shade = opts.skinShade ?? "#d8a484";
  const iris = opts.irisColor ?? "#c62838";
  const irisInner = opts.irisInnerColor ?? "#ff6a6a";
  const irisDark = opts.irisDarkColor ?? "#3a0812";
  const browCol = opts.browColor ?? "#1a141c";
  const lashCol = opts.lashColor ?? "#120a18";
  const expr: AnimeExpr = opts.expr ?? "smirk";
  const blink = opts.blink ?? false;
  const mouthOpen = opts.mouthOpen ?? 0;
  const [gazeX, gazeY] = opts.gaze ?? [0, 0];
  const eyeShape = opts.eyeShape ?? "sharp_shonen";
  const eScale = opts.eyeScale ?? 1.0;
  const eyeYFrac = opts.eyeYFrac ?? 0.535;
  const eyeSpacing = opts.eyeSpacing ?? 1.0;
  const eyeWScale = opts.eyeWidthScale ?? 1.0;
  const eyeHScale = opts.eyeHeightScale ?? 1.0;
  const eyeSlant = Math.max(-1.0, Math.min(1.0, opts.eyeSlant ?? 0.15));
  const irisScale = opts.irisScale ?? 1.0;
  const lashWeight = opts.lashWeight ?? 1.0;
  const browHeightOffset = opts.browHeightOffset ?? 0;
  const browThickness = opts.browThickness ?? 1.0;
  const browSlantOffset = opts.browSlantOffset ?? 0;
  const mouthWScale = opts.mouthWidthScale ?? 1.0;
  const mouthYOffset = opts.mouthYOffset ?? 0;
  const noseYOffset = opts.noseYOffset ?? 0;
  const cheekBlush = opts.cheekBlush ?? 0.65;
  const jawContourAlpha = opts.jawContourAlpha ?? 0.70;

  return makeCanvasTex(1024, 1024, (ctx, w, h) => {
    // 1. Clean warm anime skin fill (edges & top-left corner remain clean skin for back-of-head UVs!)
    ctx.fillStyle = skin;
    ctx.fillRect(0, 0, w, h);

    const cx = w * 0.5;
    const eyeY = h * eyeYFrac;
    const eyeDx = w * 0.168 * eyeSpacing;
    const eyeW = (eyeShape === "soft_female" ? 128 : 122) * eScale * eyeWScale;
    const eyeH = (eyeShape === "wide_hero" || eyeShape === "soft_female" ? 106 : eyeShape === "narrow_cool" ? 72 : 90) * eScale * eyeHScale;
    const noseY = h * (0.688 + noseYOffset);
    const mouthY = h * (0.802 + mouthYOffset);

    const layout: AnimeFaceLayout = { cx, eyeY, eyeDx, eyeW, eyeH, noseY, mouthY };

    // 2. Subtle crisp anime brow/cheek contour gradients (configurable per character!)
    if (jawContourAlpha > 0.01) {
      const gChin = ctx.createLinearGradient(0, h * 0.84, 0, h);
      gChin.addColorStop(0, "rgba(180, 115, 86, 0.0)");
      gChin.addColorStop(1, `rgba(165, 96, 72, ${(0.24 * jawContourAlpha).toFixed(3)})`);
      ctx.fillStyle = gChin;
      ctx.fillRect(0, h * 0.84, w, h * 0.16);
    }

    // Subtle soft anime cheekbone warmth (controlled by cheekBlush; 0 disables blush for stoic/cold characters)
    if (cheekBlush > 0.01) {
      for (const s of [-1, 1]) {
        const bx = cx + s * (eyeDx + 32);
        const by = eyeY + eyeH * 0.76;
        const gBlush = ctx.createRadialGradient(bx, by, 6, bx, by, 72);
        gBlush.addColorStop(0, `rgba(235, 132, 112, ${(0.18 * cheekBlush).toFixed(3)})`);
        gBlush.addColorStop(1, "rgba(235, 132, 112, 0.0)");
        ctx.fillStyle = gBlush;
        ctx.fillRect(bx - 75, by - 75, 150, 150);
      }
    }

    // 3. Large Expressive Shonen Anime Eyes (symmetric crisp winged lashes + multi-ring iris + catchlights + blink/pain/smug!)
    const intense = expr === "intense" || expr === "snarl" || expr === "shout";
    const shock = expr === "shock";
    const pain = expr === "pain";
    const smugClosed = expr === "smug_closed";
    for (const s of [-1, 1]) {
      const ex = cx + s * eyeDx;
      ctx.save();
      ctx.translate(ex, eyeY);
      ctx.scale(s, 1); // local +X points toward OUTER ear edge, -X points toward nose bridge!
      // Rotate eye frame cleanly for tsurime (+ slant -> outer corner lifts) vs tareme (- slant -> outer corner softens)
      const slantRad = -eyeSlant * 0.19;
      if (Math.abs(slantRad) > 1e-4) ctx.rotate(slantRad);

      const topDrop = intense ? 14 : shock ? -12 : expr === "serious" ? 6 : 0;
      const openMul = shock ? 1.18 : intense ? 0.88 : expr === "serious" ? 0.94 : 1.0;
      const hh = eyeH * openMul;

      if (pain) {
        // Classic anime squeezed-shut wincing `> <` eyes (intense recoil/pain!)
        ctx.strokeStyle = lashCol;
        ctx.lineWidth = 14;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.beginPath();
        ctx.moveTo(eyeW * 0.68, -hh * 0.34);
        ctx.lineTo(-eyeW * 0.46, hh * 0.06);
        ctx.lineTo(eyeW * 0.64, hh * 0.36);
        ctx.stroke();
        // Strain crease lines around wincing eye
        ctx.strokeStyle = "rgba(80, 42, 34, 0.55)";
        ctx.lineWidth = 4.5;
        ctx.beginPath();
        ctx.moveTo(-eyeW * 0.58, -hh * 0.24);
        ctx.lineTo(-eyeW * 0.22, -hh * 0.12);
        ctx.moveTo(-eyeW * 0.56, hh * 0.34);
        ctx.lineTo(-eyeW * 0.18, hh * 0.22);
        ctx.stroke();
      } else if (smugClosed) {
        // Iconic cocky/happy closed arched `^ ^` anime eyes (Senku genius chuckle / Gojo tease!)
        ctx.fillStyle = lashCol;
        ctx.beginPath();
        ctx.moveTo(-eyeW * 0.72, hh * 0.22);
        ctx.quadraticCurveTo(0, -hh * 0.46, eyeW * 0.82, hh * 0.12);
        ctx.lineTo(eyeW * 0.72, hh * 0.26);
        ctx.quadraticCurveTo(0, -hh * 0.20, -eyeW * 0.64, hh * 0.30);
        ctx.closePath();
        ctx.fill();
        // Delicate lower laugh-lid hint
        ctx.strokeStyle = "rgba(130, 74, 58, 0.50)";
        ctx.lineWidth = 4.0;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(-eyeW * 0.44, hh * 0.42);
        ctx.quadraticCurveTo(0, hh * 0.26, eyeW * 0.48, hh * 0.40);
        ctx.stroke();
      } else if (blink) {
        // Natural mid-blink downward sweeping anime closed lashes!
        ctx.fillStyle = lashCol;
        ctx.beginPath();
        ctx.moveTo(-eyeW * 0.76, hh * 0.14);
        ctx.quadraticCurveTo(0, hh * 0.44, eyeW * 0.86, hh * 0.08);
        ctx.lineTo(eyeW * 0.78, hh * 0.24);
        ctx.quadraticCurveTo(0, hh * 0.56, -eyeW * 0.68, hh * 0.26);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = "rgba(74, 42, 34, 0.45)";
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.moveTo(-eyeW * 0.54, -hh * 0.14);
        ctx.quadraticCurveTo(0, -hh * 0.24, eyeW * 0.60, -hh * 0.12);
        ctx.stroke();
      } else {
        // Sclera silhouette (classic angled shonen pentagon/almond!)
        ctx.beginPath();
        ctx.moveTo(-eyeW * 0.76, hh * 0.18);
        ctx.quadraticCurveTo(-eyeW * 0.12, -hh * 0.62 + topDrop, eyeW * 0.84, -hh * 0.28 + topDrop * 0.5);
        ctx.lineTo(eyeW * 0.66, hh * 0.34);
        ctx.quadraticCurveTo(0, hh * 0.52, -eyeW * 0.68, hh * 0.36);
        ctx.closePath();
        ctx.fillStyle = "#ffffff";
        ctx.fill();

        // Clipped sclera shadow + detailed multi-ring anime iris
        ctx.save();
        ctx.clip();

        // Soft arched upper-eyelid cast shadow across top of sclera
        const scleraGrad = ctx.createLinearGradient(0, -hh * 0.65, 0, -hh * 0.15 + topDrop * 0.45);
        scleraGrad.addColorStop(0, "rgba(116, 108, 152, 0.42)");
        scleraGrad.addColorStop(1, "rgba(128, 120, 162, 0.0)");
        ctx.fillStyle = scleraGrad;
        ctx.fillRect(-eyeW, -hh * 0.78, eyeW * 2, hh * 0.68 + topDrop * 0.45);

        // Delicate warm medial lacrimal corner tint
        ctx.fillStyle = "rgba(222, 124, 122, 0.42)";
        ctx.beginPath();
        ctx.ellipse(-eyeW * 0.64, hh * 0.22, eyeW * 0.12, hh * 0.09, 0.2, 0, Math.PI * 2);
        ctx.fill();

        // Iris center + live eye-gaze offset (`gazeX` shifts both eyes horizontally in world space, `gazeY` shifts vertically!)
        const gxClamped = Math.max(-1, Math.min(1, gazeX));
        const gyClamped = Math.max(-1, Math.min(1, gazeY));
        const ix = -eyeW * 0.03 + s * gxClamped * eyeW * 0.30;
        const iy = hh * 0.04 + topDrop * 0.25 - gyClamped * hh * 0.24;
        const iScaleCombined = eScale * irisScale * Math.min(eyeWScale, eyeHScale * 1.12);
        const irx = (shock ? 28 : expr === "snarl" ? 42 : 48) * iScaleCombined;
        const iry = (shock ? 31 : expr === "snarl" ? 48 : 54) * iScaleCombined;

        // Outer dark limbal ring
        ctx.fillStyle = irisDark;
        ctx.beginPath();
        ctx.ellipse(ix, iy, irx + 4, iry + 4, 0, 0, Math.PI * 2);
        ctx.fill();

        // Rich anime iris gradient (deep upper shadow -> vivid midtone -> luminous lower jewel crescent!)
        const ig = ctx.createLinearGradient(ix, iy - iry, ix, iy + iry);
        ig.addColorStop(0.0, irisDark);
        ig.addColorStop(0.32, iris);
        ig.addColorStop(0.75, irisInner);
        ig.addColorStop(1.0, iris);
        ctx.fillStyle = ig;
        ctx.beginPath();
        ctx.ellipse(ix, iy, irx, iry, 0, 0, Math.PI * 2);
        ctx.fill();

        // Hoyoverse / ArcSys jewel radial iris fiber spokes + delicate upper lid iris shadow
        ctx.save();
        ctx.beginPath();
        ctx.ellipse(ix, iy, irx, iry, 0, 0, Math.PI * 2);
        ctx.clip();
        for (let k = 0; k < 28; k++) {
          const ang = (k / 28) * Math.PI * 2;
          ctx.strokeStyle = k % 2 === 0 ? "rgba(255, 252, 244, 0.16)" : "rgba(16, 8, 28, 0.16)";
          ctx.lineWidth = k % 3 === 0 ? 2.4 : 1.5;
          ctx.beginPath();
          ctx.moveTo(ix + Math.cos(ang) * irx * 0.34, iy + Math.sin(ang) * iry * 0.34);
          ctx.lineTo(ix + Math.cos(ang) * irx * 0.94, iy + Math.sin(ang) * iry * 0.94);
          ctx.stroke();
        }
        // Subtle luminous mid-iris jewel ring
        ctx.strokeStyle = "rgba(255, 250, 240, 0.24)";
        ctx.lineWidth = 3.0;
        ctx.beginPath();
        ctx.ellipse(ix, iy + iry * 0.04, irx * 0.66, iry * 0.66, 0, 0, Math.PI * 2);
        ctx.stroke();

        // Deep arched cast shadow across top 38% of iris for razor cel depth
        const topIrisSh = ctx.createLinearGradient(ix, iy - iry, ix, iy);
        topIrisSh.addColorStop(0, "rgba(14, 6, 26, 0.54)");
        topIrisSh.addColorStop(1, "rgba(14, 6, 26, 0.0)");
        ctx.fillStyle = topIrisSh;
        ctx.fillRect(ix - irx, iy - iry, irx * 2, iry);
        ctx.restore();

        // Luminous lower anime bounce crescent inside iris
        ctx.fillStyle = "rgba(255, 250, 240, 0.48)";
        ctx.beginPath();
        ctx.ellipse(ix, iy + iry * 0.38, irx * 0.62, iry * 0.26, 0, 0, Math.PI * 2);
        ctx.fill();

        // Crisp dark pupil (pinpoint contracted in shock / focused rage!) + delicate inner rim ring
        const pScale = shock ? 0.28 : expr === "snarl" ? 0.34 : 0.42;
        ctx.strokeStyle = irisInner;
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.ellipse(ix, iy - 1, irx * pScale + 1.5, iry * pScale + 1.5, 0, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = "#0e0614";
        ctx.beginPath();
        ctx.ellipse(ix, iy - 1, irx * pScale, iry * pScale, 0, 0, Math.PI * 2);
        ctx.fill();

        // Crisp anime specular catchlights (primary oval + secondary bounce dot + tiny upper glint)
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.ellipse(ix - irx * 0.38, iy - iry * 0.34, irx * 0.24, iry * 0.22, -0.25, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(ix + irx * 0.36, iy + iry * 0.28, irx * 0.11, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(ix + irx * 0.24, iy - iry * 0.42, irx * 0.065, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // Bold tapered winged upper eyelash + delicate outer feather flicks (scaled cleanly by lashWeight!)
        const lwLift = 1.0 + (lashWeight - 1.0) * 0.65;
        ctx.fillStyle = lashCol;
        ctx.beginPath();
        ctx.moveTo(-eyeW * 0.82, hh * 0.16);
        ctx.quadraticCurveTo(-eyeW * 0.10, -hh * (0.52 + 0.26 * lwLift) + topDrop, eyeW * 0.96, -hh * (0.14 + 0.28 * lwLift) + topDrop * 0.5);
        ctx.lineTo(eyeW * 0.84, -hh * 0.14 + topDrop * 0.5);
        ctx.quadraticCurveTo(-eyeW * 0.08, -hh * 0.52 + topDrop, -eyeW * 0.74, hh * 0.22);
        ctx.closePath();
        ctx.fill();

        // Delicate outer upper lash flicks
        ctx.strokeStyle = lashCol;
        ctx.lineWidth = 4.2 * lashWeight;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(eyeW * 0.78, -hh * 0.28 + topDrop * 0.5);
        ctx.quadraticCurveTo(eyeW * 0.96, -hh * 0.46 + topDrop * 0.4, eyeW * 1.04, -hh * 0.56 + topDrop * 0.3);
        ctx.moveTo(eyeW * 0.72, hh * 0.04 + topDrop * 0.2);
        ctx.quadraticCurveTo(eyeW * 0.88, -hh * 0.06 + topDrop * 0.2, eyeW * 0.94, -hh * 0.16 + topDrop * 0.2);
        ctx.stroke();

        // Crisp outer corner accent & delicate lower lash line
        ctx.strokeStyle = lashCol;
        ctx.lineWidth = 5.5 * Math.max(0.7, lashWeight);
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(eyeW * 0.76, hh * 0.22);
        ctx.quadraticCurveTo(eyeW * 0.14, hh * 0.52, -eyeW * 0.58, hh * 0.38);
        ctx.stroke();

        // Crisp upper eyelid crease line + delicate orbital shadow
        ctx.strokeStyle = "rgba(70, 38, 30, 0.65)";
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.moveTo(-eyeW * 0.62, -hh * 0.56 + topDrop);
        ctx.quadraticCurveTo(0, -hh * 0.90 + topDrop, eyeW * 0.74, -hh * 0.54 + topDrop * 0.6);
        ctx.stroke();
      }

      // Expressive sharp tapered anime eyebrow (customizable browHeightOffset, browThickness, browSlantOffset!)
      if (Math.abs(slantRad) > 1e-4) ctx.rotate(-slantRad * 0.55); // Keep brow partially anchored relative to skull while respecting half eye slant
      const browTilt = (intense ? 28 : pain ? -22 : expr === "smirk" || expr === "grin" ? 13 : shock ? -20 : smugClosed ? -8 : expr === "serious" ? 16 : 6) + browSlantOffset;
      const browLift = (shock ? -26 : smugClosed ? -10 : intense ? 8 : 0) + browHeightOffset;
      const bt = browThickness;
      ctx.fillStyle = browCol;
      ctx.beginPath();
      ctx.moveTo(-eyeW * 0.86, -hh * (0.64 + 0.12 * bt) + browTilt + browLift);
      ctx.quadraticCurveTo(-eyeW * 0.06, -hh * (0.94 + 0.20 * bt) - browTilt * 0.28 + browLift, eyeW * 0.92, -hh * (0.74 + 0.14 * bt) - browTilt * 0.72 + browLift);
      ctx.lineTo(eyeW * 0.86, -hh * 0.74 - browTilt * 0.72 + browLift);
      ctx.quadraticCurveTo(-eyeW * 0.04, -hh * 0.94 - browTilt * 0.28 + browLift, -eyeW * 0.80, -hh * 0.58 + browTilt + browLift);
      ctx.closePath();
      ctx.fill();

      // Subtle brow furrow crease ticks during high-intensity / pain / snarl expressions!
      if (intense || pain) {
        ctx.strokeStyle = "rgba(72, 36, 30, 0.52)";
        ctx.lineWidth = 3.2;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(-eyeW * 0.88, -hh * 0.62 + browTilt * 0.7 + browLift);
        ctx.quadraticCurveTo(-eyeW * 0.96, -hh * 0.42 + browTilt * 0.7 + browLift, -eyeW * 0.90, -hh * 0.24 + browTilt * 0.7 + browLift);
        ctx.stroke();
      }

      ctx.restore();
    }

    // 4. Delicate Anime Nose Shadow Accent (reinforces the sculpted 3D multi-facet nose without heavy triangular sticker look!)
    ctx.fillStyle = "rgba(168, 102, 78, 0.36)";
    ctx.beginPath();
    ctx.moveTo(cx + 1, noseY - 22);
    ctx.lineTo(cx + 12, noseY + 4);
    ctx.lineTo(cx + 1, noseY + 11);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "rgba(42, 20, 18, 0.56)";
    ctx.lineWidth = 3.4;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(cx - 4, noseY + 6);
    ctx.lineTo(cx + 6, noseY + 10);
    ctx.stroke();

    // 5. Expressive Anime Mouth (10 full expressions + optional live lip-flap override + horizontal mouthWidthScale!)
    ctx.save();
    ctx.translate(cx, mouthY);
    ctx.scale(mouthWScale, 1.0);
    ctx.translate(-cx, -mouthY);
    ctx.strokeStyle = "#1c0d18";
    ctx.lineWidth = 6.5;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    if (mouthOpen > 0 && expr !== "shock" && expr !== "shout" && expr !== "snarl" && expr !== "pain") {
      // Live anime dialogue lip-flap (1 = mid-syllable, 2 = wide syllable)
      const mw = mouthOpen === 2 ? 52 : 40;
      const mh = mouthOpen === 2 ? 34 : 20;
      ctx.beginPath();
      ctx.moveTo(cx - mw, mouthY - 2);
      ctx.quadraticCurveTo(cx, mouthY - 12, cx + mw, mouthY - 4);
      ctx.quadraticCurveTo(cx + mw * 0.75, mouthY + mh, cx, mouthY + mh);
      ctx.quadraticCurveTo(cx - mw * 0.75, mouthY + mh, cx - mw, mouthY - 2);
      ctx.closePath();
      ctx.fillStyle = "#7e1d2f";
      ctx.fill();
      ctx.save();
      ctx.clip();
      ctx.fillStyle = "#d4556a";
      ctx.beginPath();
      ctx.ellipse(cx, mouthY + mh * 0.92, mw * 0.65, mh * 0.55, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(cx - mw, mouthY - 14, mw * 2, 14);
      ctx.restore();
      ctx.stroke();
    } else if (expr === "shout") {
      // Wide-open fierce anime battle-cry / technique-call mouth ("10 BILLION PERCENT!" / "DOMAIN EXPANSION!")
      ctx.beginPath();
      ctx.moveTo(cx - 86, mouthY - 18);
      ctx.quadraticCurveTo(cx, mouthY - 34, cx + 86, mouthY - 18);
      ctx.quadraticCurveTo(cx + 76, mouthY + 56, cx, mouthY + 64);
      ctx.quadraticCurveTo(cx - 76, mouthY + 56, cx - 86, mouthY - 18);
      ctx.closePath();
      ctx.fillStyle = "#76192c";
      ctx.fill();
      ctx.save();
      ctx.clip();
      ctx.fillStyle = "#d95b6e";
      ctx.beginPath();
      ctx.ellipse(cx, mouthY + 52, 56, 26, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(cx - 90, mouthY - 36, 180, 26);
      ctx.fillRect(cx - 66, mouthY + 52, 132, 16);
      ctx.restore();
      ctx.stroke();
    } else if (expr === "grin" || expr === "snarl") {
      // Confident gleaming anime teeth-grin / fierce battle snarl (bold mobile-readable silhouette!)
      ctx.beginPath();
      ctx.moveTo(cx - 84, mouthY + (expr === "snarl" ? 10 : 2));
      ctx.quadraticCurveTo(cx, mouthY - (expr === "snarl" ? 22 : 8), cx + 88, mouthY - 18);
      ctx.quadraticCurveTo(cx + 8, mouthY + (expr === "snarl" ? 48 : 38), cx - 84, mouthY + (expr === "snarl" ? 10 : 2));
      ctx.closePath();
      ctx.fillStyle = expr === "snarl" ? "#8c1e32" : "#ffffff";
      ctx.fill();
      ctx.stroke();
      if (expr === "snarl") {
        // Gleaming upper & lower bared anime teeth
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.moveTo(cx - 66, mouthY + 2);
        ctx.quadraticCurveTo(cx, mouthY - 14, cx + 68, mouthY - 12);
        ctx.lineTo(cx + 58, mouthY + 14);
        ctx.quadraticCurveTo(cx, mouthY + 6, cx - 54, mouthY + 14);
        ctx.closePath();
        ctx.fill();
      } else {
        // Subtle anime tooth center seam line on wide cocky grin
        ctx.strokeStyle = "rgba(40, 22, 32, 0.28)";
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.moveTo(cx - 58, mouthY + 10);
        ctx.quadraticCurveTo(cx + 4, mouthY + 16, cx + 64, mouthY - 2);
        ctx.stroke();
      }
    } else if (expr === "pain") {
      // Clenched gritted white anime teeth in strain/pain!
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.roundRect(cx - 68, mouthY - 14, 136, 40, 14);
      ctx.fill();
      ctx.stroke();
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.moveTo(cx - 60, mouthY + 6);
      ctx.lineTo(cx + 60, mouthY + 6);
      for (const tx of [-34, 0, 34]) {
        ctx.moveTo(cx + tx, mouthY - 12);
        ctx.lineTo(cx + tx, mouthY + 24);
      }
      ctx.stroke();
    } else if (expr === "shock") {
      ctx.fillStyle = "#7a1d2e";
      ctx.beginPath();
      ctx.ellipse(cx, mouthY + 12, 38, 46, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (expr === "serious" || expr === "intense") {
      ctx.beginPath();
      ctx.moveTo(cx - 58, mouthY + (expr === "intense" ? 10 : 4));
      ctx.quadraticCurveTo(cx, mouthY - (expr === "intense" ? 6 : 0), cx + 58, mouthY + (expr === "intense" ? 10 : 4));
      ctx.stroke();
    } else if (expr === "neutral") {
      ctx.beginPath();
      ctx.moveTo(cx - 42, mouthY + 4);
      ctx.quadraticCurveTo(cx, mouthY + 10, cx + 42, mouthY + 2);
      ctx.stroke();
    } else {
      // Iconic confident shonen smirk (smirk / smug_closed — Senku & Gojo!)
      ctx.beginPath();
      ctx.moveTo(cx - 68, mouthY + 6);
      ctx.quadraticCurveTo(cx + 4, mouthY + 20, cx + 80, mouthY - 16);
      ctx.stroke();
    }
    // Crisp lower-lip shadow tick
    ctx.strokeStyle = "rgba(148, 86, 66, 0.58)";
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(cx - 18, mouthY + (expr === "shout" ? 60 : 30));
    ctx.quadraticCurveTo(cx, mouthY + (expr === "shout" ? 64 : 34), cx + 18, mouthY + (expr === "shout" ? 60 : 30));
    ctx.stroke();
    ctx.restore();

    // 6. Optional Character-Specific Face Details (cracks, scars, markings, freckles, glowing runes — preserved across ALL expressions!)
    if (opts.customDraw) {
      opts.customDraw(ctx, w, h, layout);
    }
  });
}

export type AnimeFaceController = {
  /** Initial face texture to pass into `makeAnimeMat({ map: faceCtrl.initialTex, isFace: true })` */
  initialTex: THREE.CanvasTexture;
  /** Bind the face ShaderMaterial so `setExpr()` / `setGaze()` swap textures with zero overhead! */
  attachMaterial: (mat: THREE.ShaderMaterial) => void;
  /**
   * Switch expression live mid-shot with deterministic natural anime eye-blinking (~every 3.4 s) & optional lip-flap!
   * IMPORTANT: Keep `talk = false` (default — just call `setExpr(expr, t)`) during off-screen narrator voiceover!
   * ONLY pass `talk = true` when THIS specific character is actually speaking a quoted line or shout in the audio.
   * Lazy-caches each `(expr, blink, mouthOpen, gaze)` texture so startup & per-frame cost stay near zero!
   */
  setExpr: (expr: AnimeExpr | string, t?: number, talk?: boolean, autoBlink?: boolean) => void;
  /** Set live iris look direction (`gx` -1..1 left/right, `gy` -1..1 down/up) — quantized to 0.1 steps for instant cache hits! */
  setGaze: (gx: number, gy: number) => void;
  /** Retrieve any specific expression texture directly (e.g. for Expression Turnaround Grids!) */
  getTexture: (expr: AnimeExpr, blink?: boolean, mouthOpen?: 0 | 1 | 2, gaze?: [number, number]) => THREE.CanvasTexture;
  /** Optional grayscale iris/catchlight emissive mask calibrated 1:1 to `eyeShape`/`gaze` for HDR eye-power glow! */
  getEmissiveTexture: (expr?: AnimeExpr, blink?: boolean, gaze?: [number, number]) => THREE.CanvasTexture;
  /** Dispose all cached canvas textures owned by this face controller. */
  dispose: () => void;
  /** Return live LRU texture cache counts for VRAM diagnostics. */
  cacheStats: () => { faceTextures: number; emissiveTextures: number; maxEntries: number };
};

const VALID_ANIME_EXPRS = new Set<string>([
  "neutral", "smirk", "grin", "serious", "intense", "snarl", "shout", "shock", "pain", "smug_closed",
]);

/**
 * Paint a grayscale HDR emissive mask calibrated 1:1 to `paintAnimeFaceTex` irises so power awakenings illuminate ONLY the eyes!
 */
export function paintAnimeEyeEmissiveTex(
  opts: Pick<
    AnimeFaceOpts,
    | "expr"
    | "blink"
    | "gaze"
    | "eyeShape"
    | "eyeScale"
    | "eyeYFrac"
    | "eyeSpacing"
    | "eyeWidthScale"
    | "eyeHeightScale"
    | "eyeSlant"
    | "irisScale"
  > = {}
): THREE.CanvasTexture {
  const expr: AnimeExpr = opts.expr ?? "smirk";
  const blink = opts.blink ?? false;
  const [gazeX, gazeY] = opts.gaze ?? [0, 0];
  const eyeShape = opts.eyeShape ?? "sharp_shonen";
  const eScale = opts.eyeScale ?? 1.0;
  const eyeYFrac = opts.eyeYFrac ?? 0.535;
  const eyeSpacing = opts.eyeSpacing ?? 1.0;
  const eyeWScale = opts.eyeWidthScale ?? 1.0;
  const eyeHScale = opts.eyeHeightScale ?? 1.0;
  const eyeSlant = Math.max(-1.0, Math.min(1.0, opts.eyeSlant ?? 0.15));
  const irisScale = opts.irisScale ?? 1.0;

  return makeCanvasTex(512, 512, (ctx, w, h) => {
    ctx.fillStyle = "#000000";
    ctx.fillRect(0, 0, w, h);
    if (blink || expr === "pain" || expr === "smug_closed") return;

    const cx = w * 0.5;
    const eyeY = h * eyeYFrac;
    const eyeDx = w * 0.168 * eyeSpacing;
    const eyeW = (eyeShape === "soft_female" ? 64 : 61) * eScale * eyeWScale;
    const eyeH = (eyeShape === "wide_hero" || eyeShape === "soft_female" ? 53 : eyeShape === "narrow_cool" ? 36 : 45) * eScale * eyeHScale;
    const topDrop = expr === "intense" || expr === "snarl" || expr === "shout" ? 7 : expr === "shock" ? -6 : expr === "serious" ? 3 : 0;
    const openMul = expr === "shock" ? 1.18 : expr === "intense" || expr === "snarl" || expr === "shout" ? 0.88 : expr === "serious" ? 0.94 : 1.0;
    const hh = eyeH * openMul;
    const shock = expr === "shock";
    const slantRad = -eyeSlant * 0.19;

    for (const s of [-1, 1]) {
      ctx.save();
      ctx.translate(cx + s * eyeDx, eyeY);
      ctx.scale(s, 1);
      if (Math.abs(slantRad) > 1e-4) ctx.rotate(slantRad);
      ctx.beginPath();
      ctx.moveTo(-eyeW * 0.76, hh * 0.18);
      ctx.quadraticCurveTo(-eyeW * 0.12, -hh * 0.62 + topDrop, eyeW * 0.84, -hh * 0.28 + topDrop * 0.5);
      ctx.lineTo(eyeW * 0.66, hh * 0.34);
      ctx.quadraticCurveTo(0, hh * 0.52, -eyeW * 0.68, hh * 0.36);
      ctx.closePath();
      ctx.clip();

      const gxClamped = Math.max(-1, Math.min(1, gazeX));
      const gyClamped = Math.max(-1, Math.min(1, gazeY));
      const ix = -eyeW * 0.03 + s * gxClamped * eyeW * 0.30;
      const iy = hh * 0.04 + topDrop * 0.25 - gyClamped * hh * 0.24;
      const iScaleCombined = eScale * irisScale * Math.min(eyeWScale, eyeHScale * 1.12);
      const irx = (shock ? 14 : expr === "snarl" ? 21 : 24) * iScaleCombined;
      const iry = (shock ? 15.5 : expr === "snarl" ? 24 : 27) * iScaleCombined;

      const ig = ctx.createRadialGradient(ix, iy, irx * 0.25, ix, iy, irx);
      ig.addColorStop(0.0, "#444444");
      ig.addColorStop(0.55, "#ffffff");
      ig.addColorStop(1.0, "#000000");
      ctx.fillStyle = ig;
      ctx.beginPath();
      ctx.ellipse(ix, iy, irx, iry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  });
}

/**
 * Creates a lazy-cached Live Expression, Eye-Gaze, Auto-Blink & Lip-Flap Controller for ANY `buildAnimeHead3D` character!
 * Preserves character-specific `customDraw` scars/markings automatically across every expression, gaze & blink state.
 */
export function createAnimeFaceController(
  baseOpts: Omit<AnimeFaceOpts, "blink" | "mouthOpen"> = {}
): AnimeFaceController {
  const maxEntries = Math.max(2, Math.round(baseOpts.maxCacheEntries ?? 16));
  const cache = new Map<string, THREE.CanvasTexture>();
  const emCache = new Map<string, THREE.CanvasTexture>();
  let boundMat: THREE.ShaderMaterial | null = null;
  let lastKey = "";
  let curExpr: AnimeExpr = baseOpts.expr ?? "smirk";
  let curBlink = false;
  let curMouth: 0 | 1 | 2 = 0;
  let curGaze: [number, number] = baseOpts.gaze ? [...baseOpts.gaze] : [0, 0];

  const lruGet = (m: Map<string, THREE.CanvasTexture>, key: string): THREE.CanvasTexture | undefined => {
    const hit = m.get(key);
    if (hit !== undefined) {
      m.delete(key);
      m.set(key, hit);
    }
    return hit;
  };

  const lruSet = (
    m: Map<string, THREE.CanvasTexture>,
    key: string,
    tex: THREE.CanvasTexture,
    protectedTex?: THREE.Texture | null
  ) => {
    m.set(key, tex);
    while (m.size > maxEntries) {
      let evicted = false;
      for (const [oldKey, oldTex] of m.entries()) {
        if (oldKey === key || oldTex === protectedTex) continue;
        m.delete(oldKey);
        oldTex.dispose();
        evicted = true;
        break;
      }
      if (!evicted) break;
    }
  };

  const normalizeExpr = (raw: string): AnimeExpr => {
    if (VALID_ANIME_EXPRS.has(raw)) return raw as AnimeExpr;
    if (raw === "normal" || raw === "calm") return "neutral";
    if (raw === "angry" || raw === "rage" || raw === "power") return "intense";
    if (raw === "happy" || raw === "laugh") return "grin";
    return baseOpts.expr ?? "smirk";
  };

  const qGaze = (v: number) => Math.round(Math.max(-1, Math.min(1, v)) * 10) / 10;

  const getTexture = (
    expr: AnimeExpr,
    blink = false,
    mouthOpen: 0 | 1 | 2 = 0,
    gaze: [number, number] = [0, 0]
  ): THREE.CanvasTexture => {
    const gx = qGaze(gaze[0]);
    const gy = qGaze(gaze[1]);
    const key = `${expr}|${blink ? 1 : 0}|${mouthOpen}|${gx}|${gy}`;
    let tex = lruGet(cache, key);
    if (!tex) {
      tex = paintAnimeFaceTex({ ...baseOpts, expr, blink, mouthOpen, gaze: [gx, gy] });
      const activeMap = boundMat?.uniforms?.uMap?.value as THREE.Texture | null | undefined;
      lruSet(cache, key, tex, activeMap);
    }
    return tex;
  };

  const getEmissiveTexture = (
    expr: AnimeExpr = curExpr,
    blink = false,
    gaze: [number, number] = curGaze
  ): THREE.CanvasTexture => {
    const gx = qGaze(gaze[0]);
    const gy = qGaze(gaze[1]);
    const key = `${expr}|${blink ? 1 : 0}|${gx}|${gy}`;
    let tex = lruGet(emCache, key);
    if (!tex) {
      tex = paintAnimeEyeEmissiveTex({
        expr,
        blink,
        gaze: [gx, gy],
        eyeShape: baseOpts.eyeShape,
        eyeScale: baseOpts.eyeScale,
        eyeYFrac: baseOpts.eyeYFrac,
        eyeSpacing: baseOpts.eyeSpacing,
        eyeWidthScale: baseOpts.eyeWidthScale,
        eyeHeightScale: baseOpts.eyeHeightScale,
        eyeSlant: baseOpts.eyeSlant,
        irisScale: baseOpts.irisScale,
      });
      const activeEm = boundMat?.uniforms?.uEmissiveMap?.value as THREE.Texture | null | undefined;
      lruSet(emCache, key, tex, activeEm);
    }
    return tex;
  };

  const applyCurrent = () => {
    const gx = qGaze(curGaze[0]);
    const gy = qGaze(curGaze[1]);
    const key = `${curExpr}|${curBlink ? 1 : 0}|${curMouth}|${gx}|${gy}`;
    if (key === lastKey) return;
    lastKey = key;
    const tex = getTexture(curExpr, curBlink, curMouth, [gx, gy]);
    if (boundMat && boundMat.uniforms?.uMap) {
      boundMat.uniforms.uMap.value = tex;
      if (boundMat.uniforms.uHasEmissiveMap && boundMat.uniforms.uHasEmissiveMap.value > 0.5) {
        boundMat.uniforms.uEmissiveMap.value = getEmissiveTexture(curExpr, curBlink, [gx, gy]);
      }
    }
  };

  const initialTex = getTexture(curExpr, false, 0, curGaze);
  // Deterministic per-character seed derived from palette (or explicit blinkSeed) so cast members blink naturally & independently!
  const seedStr = `${baseOpts.skinColor ?? ""}|${baseOpts.irisColor ?? ""}|${baseOpts.browColor ?? ""}`;
  let autoSeed = 17;
  for (let i = 0; i < seedStr.length; i++) autoSeed = (autoSeed * 31 + seedStr.charCodeAt(i)) % 997;
  const blinkSeed = baseOpts.blinkSeed ?? (autoSeed / 997);

  return {
    initialTex,
    attachMaterial: (mat) => {
      boundMat = mat;
    },
    getTexture,
    getEmissiveTexture,
    setGaze: (gx, gy) => {
      curGaze = [qGaze(gx), qGaze(gy)];
      applyCurrent();
    },
    setExpr: (rawExpr, t = -1, talk = false, autoBlink = true) => {
      const expr = normalizeExpr(rawExpr);
      const canBlink =
        autoBlink &&
        t >= 0 &&
        expr !== "shock" &&
        expr !== "pain" &&
        expr !== "smug_closed" &&
        expr !== "shout" &&
        expr !== "snarl";
      // Organic varied human blink cadence (~1.9-2.8 s intervals, crisp 3-frame = 0.10 s blink!)
      let isBlinking = false;
      if (canBlink) {
        const shifted = t + 0.55 + blinkSeed * 1.45;
        const slot = Math.floor(shifted / 2.45);
        const h = Math.sin((slot + blinkSeed * 13.7) * 91.3 + 17.1) * 43758.5453;
        const frac = h - Math.floor(h);
        const blinkAt = 0.35 + frac * 1.65; // jittered time within each 2.45 s window
        const localT = shifted - slot * 2.45;
        isBlinking = localT >= blinkAt && localT < blinkAt + 0.105;
      }
      curExpr = expr;
      curBlink = isBlinking;
      curMouth = talk && t >= 0 ? (([0, 1, 2, 1, 2, 0] as const)[Math.floor(t * 9.0) % 6]) : 0;
      applyCurrent();
    },
    dispose: () => {
      for (const tex of cache.values()) tex.dispose();
      for (const tex of emCache.values()) tex.dispose();
      cache.clear();
      emCache.clear();
    },
    cacheStats: () => ({
      faceTextures: cache.size,
      emissiveTextures: emCache.size,
      maxEntries,
    }),
  };
}

/**
 * Builds an authentic, anatomically crisp 3D Shonen Anime Head (NEVER a circle/egg!):
 *   - 14-ring sculpted shield-head with flat front face plane, vertical temples, angular jaw corner,
 *     razor-sharp pointed V-chin, and upswept side-profile jawline!
 *   - Distortion-free planar front-face UVs calibrated 1:1 to `paintAnimeFaceTex()`!
 *   - Real 3D sculpted anime nose protruding cleanly in 3/4 & side profile!
 *   - Real 3D sculpted anime ears with inner concha recess & ink outline!
 */
type HeadArchetypeSpec = {
  scale: number;
  widthScale: number;
  jawSharpness: number;
  faceLength: number;
  foreheadHeight: number;
  craniumDepth: number;
  cheekWidth: number;
  jawWidth: number;
  jawHeight: number;
  jawAngle: number;
  chinWidth: number;
  chinForward: number;
  noseScale: number;
  noseBridge: number;
  browRidge: number;
  earScale: number;
};

const HEAD_ARCHETYPE_DEFAULTS: Record<AnimeHeadArchetype, HeadArchetypeSpec> = {
  shonen_male: {
    scale: 1.0,
    widthScale: 0.97,
    jawSharpness: 1.0,
    faceLength: 1.0,
    foreheadHeight: 0.92,
    craniumDepth: 1.0,
    cheekWidth: 0.98,
    jawWidth: 0.96,
    jawHeight: 1.0,
    jawAngle: 1.0,
    chinWidth: 0.94,
    chinForward: 0.0,
    noseScale: 0.98,
    noseBridge: 1.0,
    browRidge: 0.95,
    earScale: 1.0,
  },
  female_anime: {
    scale: 0.96,
    widthScale: 0.94,
    jawSharpness: 1.12,
    faceLength: 0.94,
    foreheadHeight: 0.92,
    craniumDepth: 0.97,
    cheekWidth: 0.96,
    jawWidth: 0.85,
    jawHeight: 0.92,
    jawAngle: 0.6,
    chinWidth: 0.82,
    chinForward: -0.02,
    noseScale: 0.72,
    noseBridge: 0.8,
    browRidge: 0.45,
    earScale: 0.9,
  },
  muscular_boss: {
    scale: 1.06,
    widthScale: 1.08,
    jawSharpness: 0.78,
    faceLength: 1.08,
    foreheadHeight: 0.88,
    craniumDepth: 1.08,
    cheekWidth: 1.1,
    jawWidth: 1.24,
    jawHeight: 1.1,
    jawAngle: 1.45,
    chinWidth: 1.44,
    chinForward: 0.05,
    noseScale: 1.18,
    noseBridge: 1.28,
    browRidge: 1.55,
    earScale: 1.05,
  },
  chibi_kid: {
    scale: 1.16,
    widthScale: 1.07,
    jawSharpness: 0.84,
    faceLength: 0.82,
    foreheadHeight: 0.96,
    craniumDepth: 1.04,
    cheekWidth: 1.12,
    jawWidth: 1.02,
    jawHeight: 0.84,
    jawAngle: 0.35,
    chinWidth: 1.15,
    chinForward: -0.03,
    noseScale: 0.62,
    noseBridge: 0.65,
    browRidge: 0.4,
    earScale: 0.96,
  },
  sleek_bishonen: {
    scale: 1.0,
    widthScale: 0.93,
    jawSharpness: 1.08,
    faceLength: 1.06,
    foreheadHeight: 0.9,
    craniumDepth: 1.01,
    cheekWidth: 0.92,
    jawWidth: 0.88,
    jawHeight: 1.02,
    jawAngle: 0.95,
    chinWidth: 0.86,
    chinForward: 0.0,
    noseScale: 0.95,
    noseBridge: 1.12,
    browRidge: 0.9,
    earScale: 0.98,
  },
  angular_seinen: {
    scale: 1.02,
    widthScale: 1.04,
    jawSharpness: 0.86,
    faceLength: 1.08,
    foreheadHeight: 0.9,
    craniumDepth: 1.05,
    cheekWidth: 1.02,
    jawWidth: 1.18,
    jawHeight: 1.08,
    jawAngle: 1.38,
    chinWidth: 1.32,
    chinForward: 0.04,
    noseScale: 1.12,
    noseBridge: 1.25,
    browRidge: 1.35,
    earScale: 1.02,
  },
  soft_youth: {
    scale: 0.98,
    widthScale: 1.02,
    jawSharpness: 0.92,
    faceLength: 0.92,
    foreheadHeight: 0.94,
    craniumDepth: 1.0,
    cheekWidth: 1.05,
    jawWidth: 0.96,
    jawHeight: 0.9,
    jawAngle: 0.52,
    chinWidth: 1.04,
    chinForward: -0.02,
    noseScale: 0.82,
    noseBridge: 0.78,
    browRidge: 0.65,
    earScale: 0.96,
  },
  tall_elegant: {
    scale: 0.99,
    widthScale: 0.93,
    jawSharpness: 1.04,
    faceLength: 1.04,
    foreheadHeight: 0.91,
    craniumDepth: 0.98,
    cheekWidth: 0.94,
    jawWidth: 0.86,
    jawHeight: 0.98,
    jawAngle: 0.72,
    chinWidth: 0.84,
    chinForward: -0.01,
    noseScale: 0.82,
    noseBridge: 0.96,
    browRidge: 0.55,
    earScale: 0.92,
  },
};

export function buildAnimeHead3D(
  parent: THREE.Object3D,
  faceMat: THREE.Material,
  skinMat: THREE.Material,
  opts: AnimeHeadOpts = {}
): { group: THREE.Group; headMesh: THREE.Mesh; noseMesh: THREE.Mesh; occiputSocketMesh?: THREE.Mesh } {
  const arch = HEAD_ARCHETYPE_DEFAULTS[opts.archetype ?? "shonen_male"];
  const sc = (opts.scale ?? 1.0) * arch.scale;
  const ws = opts.widthScale ?? arch.widthScale;
  const js = opts.jawSharpness ?? arch.jawSharpness;
  const fl = opts.faceLength ?? arch.faceLength;
  const fh = opts.foreheadHeight ?? arch.foreheadHeight;
  const cd = opts.craniumDepth ?? arch.craniumDepth;
  const ckW = opts.cheekWidth ?? arch.cheekWidth;
  const jwW = opts.jawWidth ?? arch.jawWidth;
  const jwH = opts.jawHeight ?? arch.jawHeight;
  const ja = opts.jawAngle ?? arch.jawAngle;
  const chW = opts.chinWidth ?? arch.chinWidth;
  const chF = opts.chinForward ?? arch.chinForward;
  const ns = opts.noseScale ?? arch.noseScale;
  const nb = opts.noseBridge ?? arch.noseBridge;
  const br = opts.browRidge ?? arch.browRidge;
  const nTipY = (opts.noseTipY ?? 0) * sc;
  const es = opts.earScale ?? arch.earScale;
  const nr = opts.neckRadius ?? 1.0;
  const ow = (opts.outline ?? 0.0042) * sc;
  const inkCol =
    opts.outlineColor ??
    (faceMat.userData?.outlineColor as string | undefined) ??
    deriveInkColor("#f2c7aa", "#1c0e20", 0.42);
  const relief = opts.profileRelief ?? 1.0;

  const group = new THREE.Group();
  group.name = "anime_head_3d";
  parent.add(group);

  // Versatile skull-to-jaw shaper: superellipse planes tuned by `jawAngle`, clean planar face (+Z), and controlled chin projection (ZERO pelican-beak spike!)
  const makeFaceShape = (frontFlat: number, chinPinch: number, superP = 2.22) => (th: number): [number, number] => {
    const s = Math.sin(th); // +1 front (+Z), -1 back (-Z)
    const c = Math.abs(Math.cos(th)); // +1 sides (±X)
    const isFront = Math.max(0, s);
    const se = relief > 0.01 ? Math.pow(Math.pow(c, superP) + Math.pow(Math.abs(s), superP), -1 / superP) : 1.0;
    const seBlend = 1.0 + (se - 1.0) * Math.min(1.0, relief) * 0.72;
    const chinZ = chF * 0.055 * chinPinch * Math.pow(isFront, 2.2);
    const zMul = seBlend * Math.max(0.72, 1.0 - frontFlat * Math.pow(isFront, 1.8) + chinZ);
    const xMul = seBlend * (1.0 - chinPinch * 0.22 * Math.pow(isFront, 1.4) + (1.0 - chinPinch) * 0.03 * Math.pow(c, 2.0));
    return [xMul, zMul];
  };

  // Upswept side-profile jawline: lifts posterior jaw toward mastoid/ears; occiput_socket bridges cleanly below so zero neck gap occurs
  const makeJawLift = (lift: number) => (th: number): number => {
    const s = Math.sin(th); // +1 chin front, 0 ears, -1 back of neck
    const backFactor = Math.max(0, Math.min(1, (0.45 - s) / 1.45));
    return lift * Math.pow(backFactor, 1.35) * sc;
  };

  const browY = 0.148 * fl * sc;
  const baseRings: RingSpec[] = [
    {
      y: 0.0 * sc,
      rx: (0.011 * chW / js) * ws * sc,
      rz: (0.013 + 0.003 * Math.max(0, chW - 1)) * cd * sc,
      zOff: (0.036 + chF * 0.008) * cd * sc,
      yMod: makeJawLift(0.038 * jwH),
    },
    {
      y: 0.012 * fl * sc,
      rx: (0.030 * chW / Math.pow(js, 0.72)) * ws * sc,
      rz: 0.031 * cd * sc,
      zOff: (0.034 + chF * 0.006) * cd * sc,
      shape: makeFaceShape(0.05, 0.72 / Math.max(0.75, chW), 2.05 + 0.25 * ja),
      yMod: makeJawLift(0.036 * jwH),
    },
    {
      y: 0.034 * fl * sc,
      rx: (0.058 * (0.45 * chW + 0.55 * jwW) / Math.pow(js, 0.42)) * ws * sc,
      rz: 0.060 * cd * sc,
      zOff: (0.025 + chF * 0.003) * cd * sc,
      shape: makeFaceShape(0.08, 0.42, 2.12 + 0.34 * ja),
      yMod: makeJawLift(0.029 * jwH),
    },
    // Gonion jaw corner — crisp squared seinen vs soft youthful curve controlled by jawWidth/jawHeight/jawAngle
    {
      y: 0.064 * fl * jwH * sc,
      rx: 0.084 * jwW * ws * sc,
      rz: 0.086 * cd * sc,
      zOff: 0.013 * cd * sc,
      shape: makeFaceShape(0.11, 0.16, 2.15 + 0.38 * ja),
      yMod: makeJawLift(0.016 * jwH),
    },
    {
      y: 0.094 * fl * sc,
      rx: 0.092 * (0.45 * jwW + 0.55 * ckW) * ws * sc,
      rz: 0.096 * cd * sc,
      zOff: 0.005 * cd * sc,
      shape: makeFaceShape(0.13, 0.04, 2.18 + 0.20 * ja),
      yMod: makeJawLift(0.007 * jwH),
    },
    // Eye socket / cheekbone plane
    {
      y: 0.122 * fl * sc,
      rx: 0.095 * ckW * ws * sc,
      rz: 0.100 * cd * sc,
      zOff: 0.0 * sc,
      shape: makeFaceShape(0.14, 0.0, 2.22),
    },
    // Brow ridge & vertical temples (foreheadHeight compacts or elongates cranium cleanly above browY!)
    {
      y: browY,
      rx: 0.096 * (0.4 + 0.6 * ckW) * ws * sc,
      rz: 0.104 * cd * sc,
      zOff: -0.004 * cd * sc,
      shape: makeFaceShape(0.11, 0.0, 2.22),
    },
    { y: browY + 0.029 * fh * sc, rx: 0.094 * ws * sc, rz: 0.105 * cd * sc, zOff: -0.008 * cd * sc, shape: makeFaceShape(0.07, 0.0, 2.20) },
    { y: browY + 0.056 * fh * sc, rx: 0.085 * ws * sc, rz: 0.097 * cd * sc, zOff: -0.011 * cd * sc, shape: makeFaceShape(0.03, 0.0, 2.12) },
    { y: browY + 0.079 * fh * sc, rx: 0.067 * ws * sc, rz: 0.079 * cd * sc, zOff: -0.012 * cd * sc },
    { y: browY + 0.094 * fh * sc, rx: 0.039 * ws * sc, rz: 0.047 * cd * sc, zOff: -0.010 * cd * sc },
    { y: browY + 0.101 * fh * sc, rx: 0.012 * ws * sc, rz: 0.015 * cd * sc, zOff: -0.008 * cd * sc },
  ];

  let rings: RingSpec[] = baseRings;
  if (typeof opts.customRings === "function") {
    rings = opts.customRings(baseRings);
  } else if (Array.isArray(opts.customRings)) {
    rings = baseRings.map((r, idx) => (opts.customRings as Partial<RingSpec>[])[idx] ? { ...r, ...(opts.customRings as Partial<RingSpec>[])[idx] } : r);
  }

  const headGeo = loftRings(rings, 40);

  // Compute actual sculpted head bounds for aligned analytic relief & distortion-free planar UV projection
  const posAttr = headGeo.attributes.position as THREE.BufferAttribute;
  const uvAttr = headGeo.attributes.uv as THREE.BufferAttribute;
  const faceHalfW = Math.max(0.05 * sc, ...rings.map((r) => r.rx));
  const headH = Math.max(0.14 * sc, rings[rings.length - 1].y);
  if (relief > 0.01) {
    const g2 = (v: number, c: number, s: number) => Math.exp(-Math.pow((v - c) / s, 2));
    for (let i = 0; i < posAttr.count; i++) {
      const x = posAttr.getX(i);
      const y = posAttr.getY(i);
      const z = posAttr.getZ(i);
      if (z <= 0.015 * sc) continue;
      const yn = (y / headH) * 2.0 - 1.0;
      const xn = x / Math.max(1e-4, faceHalfW);
      const frontWeight = Math.min(1.0, Math.max(0.0, (z - 0.015 * sc) / (0.068 * sc)));
      const cheek = 0.0020 * g2(yn, -0.22, 0.18) * g2(Math.abs(xn), 0.44, 0.25);
      const socket = -0.0022 * g2(yn, 0.04, 0.15) * g2(Math.abs(xn), 0.40, 0.26);
      const brow = 0.0018 * br * g2(yn, 0.22, 0.14) * g2(xn, 0.0, 0.48);
      const chinSoft = (0.0006 + Math.max(0, chF) * 0.0010) * g2(yn, -0.82, 0.16) * g2(xn, 0.0, 0.28);
      const dz = (cheek + socket + brow + chinSoft) * sc * relief * frontWeight;
      posAttr.setZ(i, z + dz);
    }
    posAttr.needsUpdate = true;
    headGeo.computeVertexNormals();
  }

  // Override UVs with distortion-free PLANAR FRONT-FACE PROJECTION calibrated dynamically to headH & faceHalfW!
  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const y = posAttr.getY(i);
    const z = posAttr.getZ(i);
    if (z > -0.012 * sc) {
      const u = Math.max(0.04, Math.min(0.96, 0.5 + x / (faceHalfW * 2.42)));
      const v = Math.max(0.02, Math.min(0.98, y / headH));
      uvAttr.setXY(i, u, v);
    } else {
      uvAttr.setXY(i, 0.02, 0.96);
    }
  }
  uvAttr.needsUpdate = true;

  const headMesh = addPart(group, headGeo, faceMat, { outline: ow, outlineColor: inkCol, name: "anime_head_mesh" });

  // Continuous sub-cranial occipital neck socket embedded under posterior skull base (prevents floating gap in 3/4 & profile poses!)
  let occiputSocketMesh: THREE.Mesh | undefined;
  if (opts.neckSocket !== false) {
    const sockRings: RingSpec[] = [
      { y: -0.014 * sc, rx: 0.0425 * nr * sc, rz: 0.0445 * nr * sc, zOff: -0.020 * cd * sc },
      { y: 0.018 * fl * sc, rx: 0.0435 * nr * sc, rz: 0.0465 * nr * sc, zOff: -0.020 * cd * sc },
      { y: 0.050 * fl * sc, rx: 0.049 * nr * ws * sc, rz: 0.054 * nr * cd * sc, zOff: -0.018 * cd * sc },
      { y: 0.080 * fl * sc, rx: 0.056 * nr * ws * sc, rz: 0.064 * nr * cd * sc, zOff: -0.015 * cd * sc },
    ];
    occiputSocketMesh = addPart(group, loftRings(sockRings, 20), skinMat, {
      outline: ow * 0.72,
      outlineColor: inkCol,
      name: "occiput_socket",
    });
  }

  // Real 3D Sculpted Multi-Facet Anime Nose (parameterized bridge height, nasal tip vertical offset, and dorsal width)
  const noseGeo = new THREE.BufferGeometry();
  const nw = 0.011 * ns * sc;
  const nhRadix = (0.129 * fl + nTipY * 0.35) * sc;
  const nhBridge = (0.105 * fl + nTipY * 0.7) * sc;
  const nhTip = (0.084 * fl) * sc + nTipY;
  const nhBot = (0.075 * fl) * sc + nTipY * 0.7;
  const nzBase = (0.084 - 0.002 * (1 - cd)) * cd * sc;
  const nzMid = (0.085 + 0.014 * ns * nb) * cd * sc;
  const nzTip = (0.088 + 0.025 * ns) * cd * sc;
  const nVerts = new Float32Array([
    0, nhRadix, nzBase + 0.0025 * sc,              // 0: radix bridge top
    0, nhBridge, nzMid,                             // 1: upper dorsal crest
    -nw * 0.62, nhBridge, nzBase + 0.002 * sc,      // 2: right upper wing
    nw * 0.62, nhBridge, nzBase + 0.002 * sc,       // 3: left upper wing
    0, nhTip, nzTip,                                // 4: sharp nasal tip
    -nw * 0.96, nhTip - 0.0015 * sc, nzBase + 0.002 * sc, // 5: right alar corner
    nw * 0.96, nhTip - 0.0015 * sc, nzBase + 0.002 * sc,  // 6: left alar corner
    0, nhBot, nzBase - 0.0015 * sc,                 // 7: septum philtrum base
  ]);
  noseGeo.setAttribute("position", new THREE.BufferAttribute(nVerts, 3));
  noseGeo.setIndex([
    0, 2, 1,  // upper right dorsum
    0, 1, 3,  // upper left dorsum
    1, 2, 5,  // mid right flank
    1, 5, 4,  // lower right crest
    1, 4, 6,  // lower left crest
    1, 6, 3,  // mid left flank
    4, 5, 7,  // right nostril underside
    4, 7, 6,  // left nostril underside
  ]);
  noseGeo.computeVertexNormals();
  const noseMesh = addPart(group, noseGeo, skinMat, {
    outline: ow * 0.28, // delicate chromatic bridge ink visible in 3/4 & profile, never a thick blob from front!
    outlineColor: inkCol,
    castShadow: false,
    name: "anime_nose_3d",
  });

  // Real 3D Sculpted Anime Ears (aligned dynamically to cheek/jaw height & half-width!)
  if (es > 0.01) {
    const earShadeMat = makeAnimeMat({
      color: "#d49c7c",
      shadowColor: "#9a634f",
      rimStrength: 0.14,
      specStrength: 0.04,
      sssColor: "#eb6f54",
      sssStrength: 0.18,
    });
    const earXBase = Math.max(0.080 * ws * sc, faceHalfW * 0.96);
    for (const side of [-1, 1] as const) {
      const earGrp = new THREE.Group();
      earGrp.position.set(side * earXBase, 0.102 * fl * sc, -0.006 * cd * sc);
      earGrp.rotation.set(0.06, -side * 0.42, -side * 0.14);
      group.add(earGrp);

      const earRings: RingSpec[] = [
        { y: -0.026 * es * sc, rx: 0.009 * es * sc, rz: 0.006 * es * sc }, // tapered earlobe
        { y: -0.006 * es * sc, rx: 0.015 * es * sc, rz: 0.008 * es * sc },
        { y: 0.016 * es * sc, rx: 0.018 * es * sc, rz: 0.008 * es * sc },  // upper helix
        { y: 0.032 * es * sc, rx: 0.011 * es * sc, rz: 0.006 * es * sc },
      ];
      addPart(earGrp, loftRings(earRings, 14), skinMat, {
        pos: [side * 0.007 * es * sc, 0, 0],
        outline: ow * 0.72,
        outlineColor: inkCol,
        name: side < 0 ? "ear_R" : "ear_L",
      });
      // Outer sculpted helix rim C-fold
      const helixPts = [
        new THREE.Vector3(side * 0.004 * es * sc, 0.022 * es * sc, 0.005 * es * sc),
        new THREE.Vector3(side * 0.014 * es * sc, 0.029 * es * sc, 0.002 * es * sc),
        new THREE.Vector3(side * 0.020 * es * sc, 0.012 * es * sc, -0.001 * es * sc),
        new THREE.Vector3(side * 0.015 * es * sc, -0.013 * es * sc, 0.001 * es * sc),
      ];
      addPart(
        earGrp,
        sculptCurveTube(helixPts, (t) => [0.0032 * es * sc * (1 - 0.25 * t), 0.0038 * es * sc], { tubularSegs: 8, radialSegs: 6 }),
        skinMat,
        { outline: ow * 0.36, outlineColor: inkCol, castShadow: false }
      );
      // Inner antihelix cartilaginous Y-fold ridge
      const antiPts = [
        new THREE.Vector3(side * 0.008 * es * sc, 0.016 * es * sc, 0.004 * es * sc),
        new THREE.Vector3(side * 0.011 * es * sc, 0.004 * es * sc, 0.005 * es * sc),
        new THREE.Vector3(side * 0.008 * es * sc, -0.010 * es * sc, 0.005 * es * sc),
      ];
      addPart(
        earGrp,
        sculptCurveTube(antiPts, () => [0.0022 * es * sc, 0.0026 * es * sc], { tubularSegs: 6, radialSegs: 6 }),
        skinMat,
        { outline: 0, castShadow: false }
      );
      // Subtle inner concha shadow cavity
      addPart(earGrp, new THREE.SphereGeometry(0.0095 * es * sc, 10, 8), earShadeMat, {
        pos: [side * 0.009 * es * sc, 0.002 * es * sc, 0.004 * es * sc],
        scale: [0.85, 1.42, 0.32],
        outline: 0,
        castShadow: false,
      });
    }
  }

  return { group, headMesh, noseMesh, occiputSocketMesh };
}

export type AnimeNeckOpts = {
  /** Scale multiplier matching `buildAnimeHead3D`'s effective scale (default 1.0) */
  headScale?: number;
  /** Thickness multiplier for slender vs broad neck columns (default 1.0) */
  radiusScale?: number;
  /** Posterior Z alignment relative to head pivot (default -0.020 * headScale so chin projects cleanly forward) */
  neckOffsetZ?: number;
  /** Trapezius / clavicle base flare multiplier where neck joins collar/chest (default 1.0) */
  collarFlare?: number;
  /** Outline thickness (default 0.0034) */
  outline?: number;
  /** Chromatic ink color matching skin */
  outlineColor?: string;
  /** Mesh name (default "neck") */
  name?: string;
};

/**
 * Build a continuous anatomical anime neck column that flares cleanly into the trapezius/collar below and embeds
 * deeply (`headJoint.position.y + 0.115 * headScale`) inside the closed skull cranium above — guaranteeing ZERO
 * floating air gap behind the jaw or occiput even under extreme head pitch, yaw, or tilt!
 */
export function buildAnimeNeck3D(
  neckJoint: THREE.Object3D,
  headJoint: THREE.Object3D,
  skinMat: THREE.Material,
  opts: AnimeNeckOpts = {}
): { mesh: THREE.Mesh; topY: number; baseY: number } {
  const hs = opts.headScale ?? 1.0;
  const rs = opts.radiusScale ?? 1.0;
  const headY = Math.max(0.06 * hs, headJoint.position.y || 0.095 * hs);
  const zOff = opts.neckOffsetZ ?? -0.020 * hs;
  const flare = opts.collarFlare ?? 1.0;
  const baseY = -0.024 * hs;
  const topY = headY + 0.115 * hs;

  const neckRings: RingSpec[] = [
    { y: baseY, rx: 0.066 * rs * flare * hs, rz: 0.054 * rs * flare * hs, zOff: zOff * 0.65 },
    { y: 0.015 * hs, rx: 0.047 * rs * hs, rz: 0.046 * rs * hs, zOff: zOff * 0.85 },
    { y: headY * 0.55, rx: 0.041 * rs * hs, rz: 0.043 * rs * hs, zOff },
    { y: headY, rx: 0.041 * rs * hs, rz: 0.043 * rs * hs, zOff },
    { y: headY + 0.055 * hs, rx: 0.043 * rs * hs, rz: 0.045 * rs * hs, zOff },
    { y: topY, rx: 0.045 * rs * hs, rz: 0.046 * rs * hs, zOff },
  ];

  const inkCol =
    opts.outlineColor ??
    (skinMat.userData?.outlineColor as string | undefined) ??
    deriveInkColor("#f2c7aa", "#1c0e20", 0.42);

  const mesh = addPart(neckJoint, loftRings(neckRings, 20), skinMat, {
    outline: opts.outline ?? 0.0034,
    outlineColor: inkCol,
    name: opts.name ?? "neck",
  });

  return { mesh, topY, baseY };
}

export type ModularFaceExpr = AnimeExpr | "surprise" | "fear" | "effort" | "relief";

export type ModularFaceRigOpts = {
  scleraColor?: string;
  irisColor?: string;
  pupilColor?: string;
  browColor?: string;
  lidColor?: string;
  mouthColor?: string;
  eyeScale?: number;
  eyeSeparation?: number;
  eyeHeight?: number;
  faceDepth?: number;
  blinkSeed?: number;
};

export type ModularFaceRig = {
  group: THREE.Group;
  irisL: THREE.Mesh;
  irisR: THREE.Mesh;
  lidL: THREE.Mesh;
  lidR: THREE.Mesh;
  browL: THREE.Mesh;
  browR: THREE.Mesh;
  mouth: THREE.Mesh;
  setGaze: (gx: number, gy: number) => void;
  setExpr: (expr: ModularFaceExpr | string, t?: number, talk?: boolean, autoBlink?: boolean) => void;
  dispose: () => void;
};

/**
 * Zero-allocation geometry/morph face layer rig (`createModularFaceRig`):
 * Moves 3D iris, eyelid, brow, and mouth geometry in local head space with zero `1024^2` canvas redraws.
 */
export function createModularFaceRig(opts: ModularFaceRigOpts = {}): ModularFaceRig {
  const es = opts.eyeScale ?? 1.0;
  const eyeDx = opts.eyeSeparation ?? 0.044;
  const eyeY = opts.eyeHeight ?? 0.116;
  const faceZ = opts.faceDepth ?? 0.098;
  const blinkSeed = opts.blinkSeed ?? 0.37;

  const group = new THREE.Group();
  group.name = "modular_face_rig";

  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const matSclera = track(makeAnimeMat({ color: opts.scleraColor ?? "#f8f9fc", shadowColor: "#d9e0f0", rimStrength: 0.05 }));
  const matIris = track(makeAnimeMat({ color: opts.irisColor ?? "#2b6cff", shadowColor: "#142a6b", rimStrength: 0.12 }));
  const matPupil = track(makeAnimeMat({ color: opts.pupilColor ?? "#100c18", shadowColor: "#0a0710", rimStrength: 0.0 }));
  const matBrow = track(makeAnimeMat({ color: opts.browColor ?? "#18141e", shadowColor: "#100c16", rimStrength: 0.0 }));
  const matLid = track(makeAnimeMat({ color: opts.lidColor ?? "#120a18", shadowColor: "#120a18", rimStrength: 0.0 }));
  const matMouth = track(makeAnimeMat({ color: opts.mouthColor ?? "#7d293b", shadowColor: "#4f1522", rimStrength: 0.04 }));

  const geoSclera = track(new THREE.PlaneGeometry(0.032 * es, 0.022 * es));
  const geoIris = track(new THREE.CircleGeometry(0.0086 * es, 18));
  const geoPupil = track(new THREE.CircleGeometry(0.0040 * es, 14));
  const geoLid = track(new THREE.PlaneGeometry(0.034 * es, 0.024 * es));
  const geoBrow = track(new THREE.BoxGeometry(0.034 * es, 0.0042 * es, 0.004));
  const geoMouth = track(new THREE.PlaneGeometry(0.026 * es, 0.009 * es));

  const scleraL = new THREE.Mesh(geoSclera, matSclera);
  scleraL.position.set(eyeDx, eyeY, faceZ);
  scleraL.layers.set(NOINK);
  const scleraR = new THREE.Mesh(geoSclera, matSclera);
  scleraR.position.set(-eyeDx, eyeY, faceZ);
  scleraR.layers.set(NOINK);

  const irisL = new THREE.Mesh(geoIris, matIris);
  irisL.position.set(eyeDx, eyeY, faceZ + 0.0012);
  irisL.layers.set(NOINK);
  const pupilL = new THREE.Mesh(geoPupil, matPupil);
  pupilL.position.set(0, 0, 0.0006);
  pupilL.layers.set(NOINK);
  irisL.add(pupilL);

  const irisR = new THREE.Mesh(geoIris, matIris);
  irisR.position.set(-eyeDx, eyeY, faceZ + 0.0012);
  irisR.layers.set(NOINK);
  const pupilR = new THREE.Mesh(geoPupil, matPupil);
  pupilR.position.set(0, 0, 0.0006);
  pupilR.layers.set(NOINK);
  irisR.add(pupilR);

  const lidL = new THREE.Mesh(geoLid, matLid);
  lidL.position.set(eyeDx, eyeY + 0.011 * es, faceZ + 0.0024);
  lidL.scale.set(1, 0.14, 1);
  lidL.layers.set(NOINK);

  const lidR = new THREE.Mesh(geoLid, matLid);
  lidR.position.set(-eyeDx, eyeY + 0.011 * es, faceZ + 0.0024);
  lidR.scale.set(1, 0.14, 1);
  lidR.layers.set(NOINK);

  const browL = new THREE.Mesh(geoBrow, matBrow);
  browL.position.set(eyeDx, eyeY + 0.020 * es, faceZ + 0.003);
  browL.layers.set(NOINK);

  const browR = new THREE.Mesh(geoBrow, matBrow);
  browR.position.set(-eyeDx, eyeY + 0.020 * es, faceZ + 0.003);
  browR.layers.set(NOINK);

  const mouth = new THREE.Mesh(geoMouth, matMouth);
  mouth.position.set(0, eyeY - 0.056, faceZ + 0.0016);
  mouth.scale.set(1.0, 0.25, 1);
  mouth.layers.set(NOINK);

  group.add(scleraL, scleraR, irisL, irisR, lidL, lidR, browL, browR, mouth);

  const setGaze = (gx: number, gy: number) => {
    const cx = Math.max(-1, Math.min(1, gx));
    const cy = Math.max(-1, Math.min(1, gy));
    const dx = cx * 0.0068 * es;
    const dy = cy * 0.0042 * es;
    irisL.position.set(eyeDx + dx, eyeY + dy, faceZ + 0.0012);
    irisR.position.set(-eyeDx + dx, eyeY + dy, faceZ + 0.0012);
  };

  const setExpr = (rawExpr: ModularFaceExpr | string, t = -1, talk = false, autoBlink = true) => {
    const e = String(rawExpr || "neutral").toLowerCase();
    const canBlink = autoBlink && t >= 0 && e !== "shock" && e !== "surprise" && e !== "pain" && e !== "smug_closed";
    let isBlinking = false;
    if (canBlink) {
      const shifted = t + 0.4 + blinkSeed * 1.3;
      const slot = Math.floor(shifted / 2.45);
      const h = Math.sin((slot + blinkSeed * 11.7) * 91.3) * 43758.5453;
      const frac = h - Math.floor(h);
      const localT = shifted - slot * 2.45;
      const blinkAt = 0.35 + frac * 1.6;
      isBlinking = localT >= blinkAt && localT < blinkAt + 0.10;
    }

    const lidScaleY = isBlinking || e === "smug_closed" || e === "pain" ? 1.0 : e === "relief" ? 0.42 : e === "effort" || e === "intense" || e === "snarl" ? 0.34 : e === "shock" || e === "surprise" ? 0.06 : 0.14;
    lidL.scale.y = lidScaleY;
    lidR.scale.y = lidScaleY;
    lidL.position.y = eyeY + (0.011 - lidScaleY * 0.011) * es;
    lidR.position.y = eyeY + (0.011 - lidScaleY * 0.011) * es;

    const browDrop = e === "effort" || e === "intense" || e === "snarl" ? -0.004 : e === "surprise" || e === "shock" || e === "fear" ? 0.005 : 0;
    const browTilt = e === "effort" || e === "intense" || e === "snarl" ? -0.22 : e === "fear" ? 0.18 : e === "smirk" ? -0.08 : 0;
    browL.position.y = eyeY + 0.020 * es + browDrop;
    browR.position.y = eyeY + 0.020 * es + browDrop;
    browL.rotation.z = browTilt;
    browR.rotation.z = e === "smirk" ? 0.04 : -browTilt;

    const irisScale = e === "shock" || e === "fear" ? 0.78 : e === "surprise" ? 0.92 : 1.0;
    irisL.scale.set(irisScale, irisScale, 1);
    irisR.scale.set(irisScale, irisScale, 1);

    const talkPulse = talk && t >= 0 ? (0.35 + 0.65 * Math.abs(Math.sin(t * 14.0))) : 0;
    const baseOpen = e === "shout" ? 1.4 : e === "shock" || e === "surprise" ? 1.0 : e === "effort" || e === "snarl" ? 0.55 : e === "grin" ? 0.72 : 0.22;
    mouth.scale.set(e === "grin" || e === "relief" ? 1.25 : e === "shock" || e === "surprise" ? 0.72 : 1.0, Math.max(baseOpen, talkPulse * 1.45), 1);
  };

  return {
    group,
    irisL,
    irisR,
    lidL,
    lidR,
    browL,
    browR,
    mouth,
    setGaze,
    setExpr,
    dispose: () => {
      for (const item of disposables) item.dispose();
    },
  };
}
