// Voidmetric 2.5D — Cel-Shaded 3D Prop, Weapon & World Material Core
// Shared lighting (`ANIME_LIGHT`), 3-band cel shading (`makeAnimeMat`), inverted-hull ink outlines (`getHullMat`),
// mesh helper (`addPart`), and Canvas2D texture helper (`makeCanvasTex`) strictly for 3D worlds, destructible
// structures, and 3D hero signature props (e.g. Mahoraga Dharma Wheel, swords, grimoires, domains).
// Characters themselves live in `puppet2d_core.ts` (Nano Banana 3 layered 2D SVG puppets lit inside the 3D scene).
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
  emissiveMap?: THREE.Texture | null;
  metalness?: number;
  side?: THREE.Side;
  transparent?: boolean;
  opacity?: number;
  outlineColor?: THREE.ColorRepresentation;
  outlineColorMix?: number;
};

/** Shared scene lighting uniforms updated every frame by `world.ts` for all 3D cel props and 2.5D SVG puppets. */
export const ANIME_LIGHT = {
  uLightDir: { value: new THREE.Vector3(0.48, 0.72, 0.56).normalize() },
  uKeyColor: { value: new THREE.Color("#fff7ef") },
  uAmbientTint: { value: new THREE.Color("#d4c8e8") },
  uRimTint: { value: new THREE.Color("#ffffff") },
  uRimBoost: { value: 1.0 },
};

/** Derive a darkened chromatic ink hex from any base surface color. */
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

const ANIME_VERT = /* glsl */ `
varying vec3 vWorldNormal;
varying vec3 vWorldPos;
varying vec2 vUv;

void main() {
  vUv = uv;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  vec3 viewNormal = normalMatrix * normal;
  vWorldNormal = normalize(vec3(
    dot(viewMatrix[0].xyz, viewNormal),
    dot(viewMatrix[1].xyz, viewNormal),
    dot(viewMatrix[2].xyz, viewNormal)
  ));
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
uniform float uMetalness;
uniform float uOpacity;
uniform float uHasMap;
uniform sampler2D uMap;

uniform vec3 uLightDir;
uniform vec3 uKeyColor;
uniform vec3 uAmbientTint;
uniform vec3 uRimTint;
uniform float uRimBoost;

varying vec3 vWorldNormal;
varying vec3 vWorldPos;
varying vec2 vUv;

void main() {
  vec3 N = normalize(vWorldNormal);
  if (!gl_FrontFacing) N = -N;
  vec3 V = normalize(cameraPosition - vWorldPos);
  vec3 L = normalize(uLightDir);

  vec4 tex = uHasMap > 0.5 ? texture2D(uMap, vUv) : vec4(1.0);
  if (tex.a < 0.05) discard;
  vec3 albedo = uBaseColor * tex.rgb;
  float texLuma = dot(tex.rgb, vec3(0.299, 0.587, 0.114));
  float inkMask = uHasMap > 0.5 ? smoothstep(0.14, 0.28, texLuma) : 1.0;

  float ndl = dot(N, L);
  float lit = smoothstep(-0.04, 0.08, ndl);
  float deepSh = smoothstep(-0.65, -0.22, ndl);
  vec3 shadowCol = albedo * uShadowColor;
  vec3 deepCol = shadowCol * vec3(0.76, 0.72, 0.84);
  vec3 col = mix(deepCol, shadowCol, deepSh);
  col = mix(col, albedo * uKeyColor, lit);

  float hemi = N.y * 0.5 + 0.5;
  col += albedo * uAmbientTint * (0.08 + 0.07 * hemi);

  vec3 H = normalize(L + V);
  float ndh = max(dot(N, H), 0.0);
  float specBand = smoothstep(uSpecSize, uSpecSize + 0.025, ndh);
  float metalBoost = mix(1.0, 2.2, uMetalness);
  float metalRefl = uMetalness * smoothstep(0.68, 0.76, abs(dot(N, normalize(vec3(-0.3, 0.8, 0.5))))) * 0.55;
  col += uSpecColor * (specBand * uSpecStrength * metalBoost * lit + metalRefl) * inkMask;

  float fresnel = pow(1.0 - max(dot(N, V), 0.0), uRimPower);
  float rimGate = smoothstep(-0.25, 0.35, ndl * 0.55 + 0.45);
  float rimStep = smoothstep(0.38, 0.62, fresnel) * uRimStrength * uRimBoost * rimGate * inkMask;
  col += (uRimColor * uRimTint) * rimStep;

  vec3 emMask = uHasEmissiveMap > 0.5 ? texture2D(uEmissiveMap, vUv).rgb : vec3(1.0);
  col += uEmissive * uEmissiveIntensity * emMask;

  gl_FragColor = vec4(col, uOpacity * tex.a);
}
`;

/** Create a 3-band anime cel shader material for 3D props, weapons, wheels, and stylized world meshes. */
export function makeAnimeMat(opts: AnimeMatOpts = {}): THREE.ShaderMaterial {
  const base = new THREE.Color(opts.color ?? "#ffffff");
  const shadow = new THREE.Color(opts.shadowColor ?? "#6d5f88");
  const rim = new THREE.Color(opts.rimColor ?? "#e8d8ff");
  const spec = new THREE.Color(opts.specColor ?? "#ffffff");
  const emissive = new THREE.Color(opts.emissive ?? "#000000");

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
      uMetalness: { value: opts.metalness ?? 0.0 },
      uOpacity: { value: opts.opacity ?? 1.0 },
      uHasMap: { value: opts.map ? 1.0 : 0.0 },
      uMap: { value: opts.map ?? null },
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

const HULL_VERT = /* glsl */ `
uniform float uOutlineWidth;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vec3 wn = normalize(mat3(modelMatrix) * normal);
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

/** Inverted-hull anime ink outline material for 3D hero props and destructible shards. */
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

/** Add a 3D prop/world mesh with optional inverted-hull ink outline. */
export function addPart(
  parent: THREE.Object3D,
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  opts: {
    pos?: [number, number, number];
    rot?: [number, number, number];
    scale?: [number, number, number];
    outline?: number;
    outlineColor?: string;
    noInkPass?: boolean;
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
  if (opts.noInkPass !== false) mesh.layers.set(NOINK);
  parent.add(mesh);

  const ow = opts.outline ?? 0.0046;
  if (ow > 0) {
    const resolvedInk = opts.outlineColor ?? (mat.userData?.outlineColor as string | undefined) ?? "#13091d";
    const hull = new THREE.Mesh(buildSmoothOutlineGeo(geo), getHullMat(ow, resolvedInk));
    hull.name = `${opts.name ?? "part"}_ink`;
    hull.layers.set(NOINK);
    hull.castShadow = false;
    hull.receiveShadow = false;
    mesh.add(hull);
  }
  return mesh;
}

/** Create an sRGB THREE.CanvasTexture drawn deterministically via Canvas2D (headless Node-safe for CLI scene evaluation!). */
export function makeCanvasTex(
  w: number,
  h: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void
): THREE.CanvasTexture {
  if (typeof document === "undefined") {
    const dummy = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
    dummy.colorSpace = THREE.SRGBColorSpace;
    dummy.needsUpdate = true;
    return dummy as unknown as THREE.CanvasTexture;
  }
  const cv = document.createElement("canvas");
  cv.width = w;
  cv.height = h;
  const ctx = cv.getContext("2d")!;
  draw(ctx, w, h);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}
