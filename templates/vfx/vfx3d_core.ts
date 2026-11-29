// Voidmetric v4.1 Pure Custom 3D GLSL VFX & Sakuga Action Smear Primitives (ZERO Hardcoded VFX Presets!)
// Author 100% bespoke anime power shaders, weather, steam, sparks, slashes, domain effects,
// 3D swept-limb action smear ribbons, and cel-ink silhouette after-images directly per episode.
// Every VFX object lives strictly on layer NOINK so world InkPass never outlines energy/smoke/particles.
import * as THREE from "three";
import { NOINK } from "../bridge/ink";

/** Mark any custom VFX Object3D tree strictly on layer NOINK (no world ink outline, no shadow casting). */
export const setNoInkTree = (root: THREE.Object3D) => {
  root.traverse((o) => {
    o.layers.set(NOINK);
    if ((o as THREE.Mesh).isMesh) {
      o.castShadow = false;
      o.receiveShadow = false;
    }
  });
};

/** Shared deterministic GLSL 3D Value/FBM Noise Chunk (zero texture fetches, fast on GPU & swangle CPU!) */
export const NOISE_GLSL = /* glsl */ `
float hash31(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}
float vnoise(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(hash31(i + vec3(0,0,0)), hash31(i + vec3(1,0,0)), f.x),
        mix(hash31(i + vec3(0,1,0)), hash31(i + vec3(1,1,0)), f.x), f.y),
    mix(mix(hash31(i + vec3(0,0,1)), hash31(i + vec3(1,0,1)), f.x),
        mix(hash31(i + vec3(0,1,1)), hash31(i + vec3(1,1,1)), f.x), f.y),
    f.z
  );
}
float fbm3(vec3 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * vnoise(p);
    p = p * 2.05 + vec3(13.1, 7.7, 19.3);
    a *= 0.5;
  }
  return v;
}
`;

const glowTexCache = new Map<string, THREE.CanvasTexture>();
/** Cached soft radial sprite texture for custom particles, sparks, steam puffs, snow, embers, or magic motes! */
export function getGlowSpriteTex(col: THREE.Color): THREE.CanvasTexture {
  const key = col.getHexString();
  const cached = glowTexCache.get(key);
  if (cached) return cached;
  const r = Math.round(col.r * 255);
  const g = Math.round(col.g * 255);
  const b = Math.round(col.b * 255);
  const cv = document.createElement("canvas");
  cv.width = cv.height = 256;
  const ctx = cv.getContext("2d")!;
  const gr = ctx.createRadialGradient(128, 128, 4, 128, 128, 128);
  gr.addColorStop(0.0, "rgba(255, 250, 255, 1.0)");
  gr.addColorStop(0.24, `rgba(${r}, ${g}, ${b}, 0.85)`);
  gr.addColorStop(0.56, `rgba(${Math.round(r * 0.6)}, ${Math.round(g * 0.55)}, ${Math.round(b * 0.7)}, 0.34)`);
  gr.addColorStop(1.0, "rgba(0, 0, 0, 0.0)");
  ctx.fillStyle = gr;
  ctx.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  glowTexCache.set(key, t);
  return t;
}

/**
 * One-call custom 3D GLSL VFX ShaderMaterial factory!
 * Supplies `NOISE_GLSL` (`hash31`, `vnoise`, `fbm3`), `uTime`, `uIntensity`, `uColorA`, `uColorB`,
 * `vUv`, `vNormal`, `vViewDir`, and `vWorldPos`. Always call `setNoInkTree(mesh)` after creating your mesh!
 */
export function createCustomVFXMat(opts: {
  fragmentBody: string;
  colorA?: THREE.ColorRepresentation;
  colorB?: THREE.ColorRepresentation;
  extraUniforms?: Record<string, THREE.IUniform>;
  extraDeclarations?: string;
  additive?: boolean;
  doubleSide?: boolean;
  vertexShader?: string;
}): THREE.ShaderMaterial {
  const extra = opts.extraUniforms ?? {};
  const uniforms: Record<string, THREE.IUniform> = {
    uTime: { value: 0 },
    uIntensity: { value: 1 },
    uColorA: { value: new THREE.Color(opts.colorA ?? "#38d8ff") },
    uColorB: { value: new THREE.Color(opts.colorB ?? "#ffffff") },
    ...extra,
  };
  // Automatically emit GLSL uniform declarations for every key in `extraUniforms`!
  const autoDecls = Object.entries(extra)
    .map(([name, u]) => {
      const v = u?.value;
      if (v instanceof THREE.Color || v instanceof THREE.Vector3) return `uniform vec3 ${name};`;
      if (v instanceof THREE.Vector2) return `uniform vec2 ${name};`;
      if (v instanceof THREE.Vector4) return `uniform vec4 ${name};`;
      if (v instanceof THREE.Texture) return `uniform sampler2D ${name};`;
      return `uniform float ${name};`;
    })
    .join("\n");
  const defaultVert = /* glsl */ `
    varying vec2 vUv;
    varying vec3 vNormal;
    varying vec3 vViewDir;
    varying vec3 vWorldPos;
    void main() {
      vUv = uv;
      vec4 wp = modelMatrix * vec4(position, 1.0);
      vWorldPos = wp.xyz;
      vNormal = normalize(mat3(modelMatrix) * normal);
      vViewDir = normalize(cameraPosition - wp.xyz);
      gl_Position = projectionMatrix * viewMatrix * wp;
    }
  `;
  const frag = /* glsl */ `
    uniform float uTime;
    uniform float uIntensity;
    uniform vec3 uColorA;
    uniform vec3 uColorB;
    ${autoDecls}
    ${opts.extraDeclarations ?? ""}
    varying vec2 vUv;
    varying vec3 vNormal;
    varying vec3 vViewDir;
    varying vec3 vWorldPos;
    ${NOISE_GLSL}
    void main() {
      ${opts.fragmentBody}
    }
  `;
  return new THREE.ShaderMaterial({
    uniforms,
    vertexShader: opts.vertexShader ?? defaultVert,
    fragmentShader: frag,
    transparent: true,
    depthWrite: false,
    blending: opts.additive === false ? THREE.NormalBlending : THREE.AdditiveBlending,
    side: opts.doubleSide === false ? THREE.FrontSide : THREE.DoubleSide,
  });
}

// =========================================================================
// SAKUGA 3D ACTION SMEARS & INK AFTER-IMAGE SILHOUETTES (PURE PRIMITIVES!)
// Gives 30 fps 3D anime combat genuine hand-animated smear frames & motion arcs!
// =========================================================================
export type LimbSmearRibbon = {
  mesh: THREE.Mesh;
  /**
   * Update the 3D swept smear ribbon from an ordered list of `[rootPos, tipPos]` pairs
   * sampled along a fast swing/punch/kick trajectory (`pairs[0]` = trailing tail, `pairs[last]` = leading edge).
   */
  update: (pairs: [THREE.Vector3, THREE.Vector3][], opacity?: number, time?: number) => void;
  setColors: (base: THREE.ColorRepresentation, edge?: THREE.ColorRepresentation, ink?: THREE.ColorRepresentation) => void;
  dispose: () => void;
};

/**
 * Pure 3D Swept-Limb Action Smear Ribbon Primitive:
 * Draws a cel-shaded dry-brush smear arc with tapered bristles & crisp anime ink streak lines
 * swept across any limb (`elbow -> hand`, `knee -> foot`) or held weapon (`hilt -> bladeTip`)!
 */
export function createLimbSmearRibbon(opts: {
  maxSteps?: number;
  baseColor?: THREE.ColorRepresentation;
  edgeColor?: THREE.ColorRepresentation;
  inkColor?: THREE.ColorRepresentation;
  additive?: boolean;
} = {}): LimbSmearRibbon {
  const maxSteps = Math.max(4, opts.maxSteps ?? 18);
  const positions = new Float32Array(maxSteps * 2 * 3);
  const uvs = new Float32Array(maxSteps * 2 * 2);
  const indices: number[] = [];
  for (let i = 0; i < maxSteps; i++) {
    const u = i / (maxSteps - 1);
    uvs[i * 4 + 0] = u; uvs[i * 4 + 1] = 0; // root edge
    uvs[i * 4 + 2] = u; uvs[i * 4 + 3] = 1; // tip edge
    if (i < maxSteps - 1) {
      const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
      indices.push(a, b, c, b, d, c);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.setDrawRange(0, 0);

  const mat = createCustomVFXMat({
    colorA: opts.baseColor ?? "#f4efe8",
    colorB: opts.edgeColor ?? "#ffffff",
    additive: opts.additive ?? false,
    doubleSide: true,
    extraUniforms: {
      uInkColor: { value: new THREE.Color(opts.inkColor ?? "#140a1e") },
    },
    fragmentBody: /* glsl */ `
      // vUv.x = 0 (trailing tail) -> 1 (leading edge); vUv.y = 0 (root/elbow) -> 1 (outer tip/fist)
      float bristle = fbm3(vec3(vUv.y * 18.0, vUv.x * 2.4, uTime * 3.0));
      // Outer tip starts earliest (longest smear arc); inner elbow starts later (shorter arc)
      float tailCut = mix(0.46, 0.04, pow(vUv.y, 1.35)) + (bristle - 0.5) * 0.24;
      float trailMask = smoothstep(tailCut, tailCut + 0.16, vUv.x);
      float leadCap = 1.0 - smoothstep(0.95, 1.0, vUv.x);
      // Crisp cel-ink outer edge streak & mid-limb speed ink lines
      float outerEdge = smoothstep(0.89, 0.96, vUv.y) * smoothstep(0.22, 0.72, vUv.x);
      float streakBand = smoothstep(0.68, 0.78, sin(vUv.y * 31.4159 + bristle * 3.0) * 0.5 + 0.5)
                       * smoothstep(0.28, 0.85, vUv.x) * 0.45;
      vec3 baseCol = mix(uColorA, uColorB, smoothstep(0.45, 0.92, vUv.y) * smoothstep(0.35, 0.95, vUv.x));
      vec3 col = mix(baseCol, uInkColor, clamp(outerEdge * 0.92 + streakBand, 0.0, 1.0));
      float alpha = trailMask * leadCap * smoothstep(0.02, 0.14, vUv.y) * uIntensity;
      if (alpha < 0.02) discard;
      gl_FragColor = vec4(col, alpha);
    `,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.visible = false;
  setNoInkTree(mesh);

  return {
    mesh,
    update(pairs, opacity = 0.92, time = 0) {
      const count = Math.min(maxSteps, pairs.length);
      if (count < 2 || opacity <= 0.01) {
        mesh.visible = false;
        geo.setDrawRange(0, 0);
        return;
      }
      const posAttr = geo.attributes.position as THREE.BufferAttribute;
      const uvAttr = geo.attributes.uv as THREE.BufferAttribute;
      for (let i = 0; i < count; i++) {
        const [rootP, tipP] = pairs[i];
        const u = i / (count - 1);
        posAttr.setXYZ(i * 2 + 0, rootP.x, rootP.y, rootP.z);
        posAttr.setXYZ(i * 2 + 1, tipP.x, tipP.y, tipP.z);
        uvAttr.setXY(i * 2 + 0, u, 0);
        uvAttr.setXY(i * 2 + 1, u, 1);
      }
      posAttr.needsUpdate = true;
      uvAttr.needsUpdate = true;
      geo.setDrawRange(0, (count - 1) * 6);
      mat.uniforms.uIntensity.value = opacity;
      mat.uniforms.uTime.value = time;
      mesh.visible = true;
    },
    setColors(base, edge, ink) {
      (mat.uniforms.uColorA.value as THREE.Color).set(base);
      if (edge !== undefined) (mat.uniforms.uColorB.value as THREE.Color).set(edge);
      if (ink !== undefined) (mat.uniforms.uInkColor.value as THREE.Color).set(ink);
    },
    dispose() {
      geo.dispose();
      mat.dispose();
    },
  };
}

/**
 * Pure 3D Cel-Ink After-Image Ghost Primitive:
 * Creates a lightweight Fresnel rim-ink ghost material for trailing motion after-images (dashes, punches, dodges).
 * Apply to cloned limb or character meshes placed at `t = 0.35` and `t = 0.65` along a fast burst!
 */
export function createAfterImageMat(opts: {
  inkColor?: THREE.ColorRepresentation;
  fillColor?: THREE.ColorRepresentation;
  opacity?: number;
  rimPower?: number;
} = {}): THREE.ShaderMaterial {
  const mat = createCustomVFXMat({
    colorA: opts.inkColor ?? "#171022",
    colorB: opts.fillColor ?? "#6a7cff",
    additive: false,
    doubleSide: false,
    extraUniforms: {
      uRimPower: { value: opts.rimPower ?? 2.2 },
    },
    fragmentBody: /* glsl */ `
      float fresnel = pow(1.0 - max(dot(normalize(vNormal), normalize(vViewDir)), 0.0), uRimPower);
      float rimInk = smoothstep(0.28, 0.56, fresnel);
      vec3 col = mix(uColorB, uColorA, rimInk);
      float alpha = (0.12 + 0.88 * rimInk) * uIntensity;
      if (alpha < 0.02) discard;
      gl_FragColor = vec4(col, alpha);
    `,
  });
  mat.uniforms.uIntensity.value = opts.opacity ?? 0.82;
  return mat;
}

// =========================================================================
// STUDIO SAKUGA CEL VFX PRIMITIVES (ZERO PRESETS — PURE PARAMETERIZED GLSL!)
// Hard-edged quantized anime bands + black ink rims + swept slash arcs + 3D jagged lightning/cracks.
// =========================================================================

/**
 * Pure Hard-Edged Toon Erosion & Ink-Rim ShaderMaterial (`createToonVFXMat`):
 * Replaces blurry game-engine glows with crisp UFOTABLE/MAPPA-grade stepped cel bands,
 * scrolling FBM noise erosion (`uProgress`), white-hot inner core, and sharp ink border!
 */
export function createToonVFXMat(opts: {
  colorCore?: THREE.ColorRepresentation;
  colorMid?: THREE.ColorRepresentation;
  colorOuter?: THREE.ColorRepresentation;
  inkColor?: THREE.ColorRepresentation;
  inkThreshold?: number;
  noiseScale?: number;
  scrollSpeed?: [number, number];
  edgeSoftness?: number;
  fresnelPower?: number;
  additive?: boolean;
  doubleSide?: boolean;
} = {}): THREE.ShaderMaterial {
  const mat = createCustomVFXMat({
    colorA: opts.colorMid ?? "#38d8ff",
    colorB: opts.colorOuter ?? "#1948b8",
    additive: opts.additive ?? false,
    doubleSide: opts.doubleSide ?? true,
    extraUniforms: {
      uCoreColor: { value: new THREE.Color(opts.colorCore ?? "#ffffff") },
      uInkColor: { value: new THREE.Color(opts.inkColor ?? "#0d0718") },
      uProgress: { value: 0.5 },
      uInkWidth: { value: opts.inkThreshold ?? 0.14 },
      uNoiseScale: { value: opts.noiseScale ?? 6.5 },
      uScroll: { value: new THREE.Vector2(...(opts.scrollSpeed ?? [1.8, -0.9])) },
      uSoft: { value: Math.max(0.005, opts.edgeSoftness ?? 0.025) },
      uFresnelPow: { value: opts.fresnelPower ?? 1.4 },
    },
    fragmentBody: /* glsl */ `
      vec3 N = normalize(vNormal);
      vec3 V = normalize(vViewDir);
      float ndv = abs(dot(N, V));
      float fres = pow(clamp(ndv, 0.0, 1.0), uFresnelPow);

      vec2 suv = vUv * uNoiseScale + uScroll * uTime;
      float n = fbm3(vec3(suv, uTime * 0.65));
      float shape = clamp(mix(n, fres, 0.42) * 1.15, 0.0, 1.0);

      // Balanced cel erosion envelope: uProgress 0 -> hidden, 0.5 -> sharp ink rim + deep mid/outer + crisp core streaks, 1 -> dissolved
      float lifeEnv = sin(clamp(uProgress, 0.0, 1.0) * 3.14159265);
      float energy = shape * (0.52 + 0.56 * lifeEnv) - (1.0 - lifeEnv) * 0.58 - 0.22;

      float outerMask = smoothstep(0.0, uSoft, energy);
      if (outerMask < 0.02) discard;

      float midMask = smoothstep(uInkWidth * 0.65, uInkWidth * 0.65 + uSoft, energy);
      float coreMask = smoothstep(uInkWidth + 0.22, uInkWidth + 0.22 + uSoft, energy);
      float hotMask = smoothstep(uInkWidth + 0.48, uInkWidth + 0.48 + uSoft, energy);

      vec3 col = mix(uInkColor, uColorB, midMask);
      col = mix(col, uColorA, coreMask);
      col = mix(col, uCoreColor, hotMask);
      gl_FragColor = vec4(col, outerMask * uIntensity);
    `,
  });
  return mat;
}

export type SlashArcMesh = {
  mesh: THREE.Mesh;
  material: THREE.ShaderMaterial;
  /** Drive slash sweep `progress` in `[0..1]` (`0.1..0.5` = razor whip-in, `0.5..1.0` = cel erosion fade). */
  update: (progress: number, time?: number, opacity?: number) => void;
  dispose: () => void;
};

/**
 * Pure 3D Swept Crescent Slash Ribbon Primitive (`createSlashArcMesh`):
 * Builds a tapered, curved 3D blade-arc mesh with hard-edged cel erosion along the swing direction.
 */
export function createSlashArcMesh(opts: {
  innerRadius?: number;
  outerRadius?: number;
  sweepAngle?: number;
  arcCurlY?: number;
  tiltAngle?: number;
  segments?: number;
  colorCore?: THREE.ColorRepresentation;
  colorMid?: THREE.ColorRepresentation;
  colorOuter?: THREE.ColorRepresentation;
  inkColor?: THREE.ColorRepresentation;
  additive?: boolean;
} = {}): SlashArcMesh {
  const rIn = opts.innerRadius ?? 0.72;
  const rOut = opts.outerRadius ?? 1.55;
  const sweep = opts.sweepAngle ?? Math.PI * 1.15;
  const curlY = opts.arcCurlY ?? 0.18;
  const tilt = opts.tiltAngle ?? 0.28;
  const segs = Math.max(12, opts.segments ?? 42);

  const positions = new Float32Array((segs + 1) * 2 * 3);
  const normals = new Float32Array((segs + 1) * 2 * 3);
  const uvs = new Float32Array((segs + 1) * 2 * 2);
  const indices: number[] = [];

  for (let i = 0; i <= segs; i++) {
    const u = i / segs;
    const ang = (u - 0.5) * sweep;
    // Taper both tips sharply into needle anime points (`sin^0.75`)
    const widthEnv = Math.pow(Math.max(0, Math.sin(u * Math.PI)), 0.72);
    const curIn = THREE.MathUtils.lerp(rOut * 0.98, rIn, widthEnv);
    const curOut = rOut * (0.94 + 0.08 * widthEnv);
    const cy = Math.sin(u * Math.PI) * curlY;
    const cosA = Math.cos(ang), sinA = Math.sin(ang);

    positions[i * 6 + 0] = cosA * curIn;
    positions[i * 6 + 1] = cy - Math.sin(tilt) * (curOut - curIn) * 0.25;
    positions[i * 6 + 2] = sinA * curIn;

    positions[i * 6 + 3] = cosA * curOut;
    positions[i * 6 + 4] = cy + Math.sin(tilt) * (curOut - curIn) * 0.25;
    positions[i * 6 + 5] = sinA * curOut;

    normals[i * 6 + 0] = 0; normals[i * 6 + 1] = 1; normals[i * 6 + 2] = 0;
    normals[i * 6 + 3] = 0; normals[i * 6 + 4] = 1; normals[i * 6 + 5] = 0;

    uvs[i * 4 + 0] = u; uvs[i * 4 + 1] = 0;
    uvs[i * 4 + 2] = u; uvs[i * 4 + 3] = 1;

    if (i < segs) {
      const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
      indices.push(a, b, c, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
  geo.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  const material = createCustomVFXMat({
    colorA: opts.colorMid ?? "#46e0ff",
    colorB: opts.colorOuter ?? "#0b1a4a",
    additive: opts.additive ?? false,
    doubleSide: true,
    extraUniforms: {
      uCoreColor: { value: new THREE.Color(opts.colorCore ?? "#ffffff") },
      uInkColor: { value: new THREE.Color(opts.inkColor ?? "#0c0618") },
      uProgress: { value: 0.4 },
    },
    fragmentBody: /* glsl */ `
      float bristle = fbm3(vec3(vUv.y * 16.0, vUv.x * 5.0 - uTime * 2.5, uTime * 1.4));
      // Whip leading edge forward along vUv.x from 0 -> 1, then erode tail away
      float headCut = 1.0 - smoothstep(clamp(uProgress * 1.45 - 0.10, -0.1, 1.0), clamp(uProgress * 1.45, 0.0, 1.05), vUv.x);
      float tailStart = clamp((uProgress - 0.18) * 1.35, 0.0, 1.0);
      float tailCut = smoothstep(tailStart - 0.14 + (bristle - 0.5) * 0.22, tailStart + 0.04, vUv.x);
      float radialCore = smoothstep(0.32, 0.72, vUv.y) * (1.0 - smoothstep(0.86, 1.0, vUv.y));
      float alpha = headCut * tailCut * smoothstep(0.03, 0.18, vUv.y) * (1.0 - smoothstep(0.95, 1.0, vUv.y));
      if (alpha < 0.04) discard;

      // Hard stepped anime bands: ink outline edge -> outer accent -> mid color -> hot core
      float rimInk = smoothstep(0.84, 0.90, vUv.y) + (1.0 - smoothstep(0.06, 0.14, vUv.y)) * 0.65;
      float brightBand = smoothstep(0.56, 0.62, vUv.y + (bristle - 0.5) * 0.18);
      vec3 col = mix(uColorB, uColorA, brightBand);
      col = mix(col, uCoreColor, radialCore * smoothstep(0.45, 0.85, tailCut));
      col = mix(col, uInkColor, clamp(rimInk, 0.0, 1.0));
      gl_FragColor = vec4(col, alpha * uIntensity);
    `,
  });

  const mesh = new THREE.Mesh(geo, material);
  mesh.frustumCulled = false;
  setNoInkTree(mesh);

  return {
    mesh,
    material,
    update(progress: number, time = 0, opacity = 1.0) {
      const p = THREE.MathUtils.clamp(progress, 0, 1);
      mesh.visible = p > 0.005 && p < 0.995 && opacity > 0.01;
      material.uniforms.uProgress.value = p;
      material.uniforms.uTime.value = time;
      material.uniforms.uIntensity.value = opacity;
    },
    dispose() {
      geo.dispose();
      material.dispose();
    },
  };
}

export type BranchingBoltRig = {
  group: THREE.Group;
  /** Reveal jagged arcs smoothly or snap all visible at once (`progress` in `[0..1]`, `opacity` in `[0..1]`). */
  update: (progress?: number, opacity?: number) => void;
  dispose: () => void;
};

/**
 * Pure 3D Jagged Anime Lightning / Reality-Crack Bolt Builder (`createBranchingBoltRig`):
 * Builds deterministic seeded multi-branch tapered kite-cross-section 3D shards with HDR bright inner core
 * and razor dark-inked colored outer silhouette on layer `NOINK`.
 */
export function createBranchingBoltRig(opts: {
  start: [number, number, number];
  end: [number, number, number];
  branches?: number;
  segments?: number;
  jitter?: number;
  radius?: number;
  colorCore?: THREE.ColorRepresentation;
  colorRim?: THREE.ColorRepresentation;
  inkColor?: THREE.ColorRepresentation;
  hdrBoost?: number;
  seed?: number;
}): BranchingBoltRig {
  const seed0 = opts.seed ?? 77;
  let s = seed0 >>> 0;
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };

  const p0 = new THREE.Vector3(...opts.start);
  const p1 = new THREE.Vector3(...opts.end);
  const segs = Math.max(4, opts.segments ?? 10);
  const jitter = opts.jitter ?? 0.24;
  const baseR = opts.radius ?? 0.032;
  const branchCount = Math.max(0, opts.branches ?? 3);
  const hdrBoost = opts.hdrBoost ?? 2.2;

  const buildJaggedPts = (a: THREE.Vector3, b: THREE.Vector3, nSeg: number, jit: number): THREE.Vector3[] => {
    const dir = b.clone().sub(a);
    const len = Math.max(1e-4, dir.length());
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= nSeg; i++) {
      const t = i / nSeg;
      const p = a.clone().lerp(b, t);
      if (i > 0 && i < nSeg) {
        const env = Math.sin(t * Math.PI);
        p.x += (rand() - 0.5) * 2 * jit * len * env;
        p.y += (rand() - 0.5) * 2 * jit * len * env;
        p.z += (rand() - 0.5) * 2 * jit * len * env;
      }
      pts.push(p);
    }
    return pts;
  };

  const group = new THREE.Group();
  const geos: THREE.BufferGeometry[] = [];
  const coreCol = new THREE.Color(opts.colorCore ?? "#ffffff").multiplyScalar(hdrBoost);
  const rimCol = new THREE.Color(opts.colorRim ?? "#38d8ff").multiplyScalar(Math.min(1.5, hdrBoost * 0.72));
  const coreMat = new THREE.MeshBasicMaterial({ color: coreCol, transparent: true, opacity: 1, toneMapped: false });
  const rimMat = new THREE.MeshBasicMaterial({ color: rimCol, side: THREE.BackSide, transparent: true, opacity: 0.95, toneMapped: false });
  const inkMat = new THREE.MeshBasicMaterial({ color: opts.inkColor ?? "#0c0618", side: THREE.BackSide, transparent: true, opacity: 0.94 });

  const addChain = (pts: THREE.Vector3[], rad: number) => {
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      const d = b.clone().sub(a);
      const h = d.length();
      if (h < 1e-4) continue;
      const t = i / (pts.length - 1);
      // Thick-thin-thick sakuga rhythm + endpoint needle taper!
      const rhythm = i % 2 === 0 ? 1.15 : 0.72;
      const rTop = rad * rhythm * (1 - t * 0.75);
      const rBot = rad * rhythm * (1 - ((i + 1) / (pts.length - 1)) * 0.75);
      // Anisotropic kite diamond cross-section (6-seg cylinder squashed along Z gives razor edges!)
      const segG = new THREE.CylinderGeometry(rBot, rTop, h * 1.14, 6, 1);
      segG.scale(1.35, 1.0, 0.55);
      geos.push(segG);

      const segGroup = new THREE.Group();
      segGroup.position.copy(a.clone().add(b).multiplyScalar(0.5));
      segGroup.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());

      const mCore = new THREE.Mesh(segG, coreMat);
      const mRim = new THREE.Mesh(segG, rimMat);
      mRim.scale.set(1.55, 1.04, 1.55);
      const mInk = new THREE.Mesh(segG, inkMat);
      mInk.scale.set(2.15, 1.07, 2.15);
      segGroup.add(mInk, mRim, mCore);
      segGroup.userData.t = t;
      group.add(segGroup);
    }
  };

  const mainPts = buildJaggedPts(p0, p1, segs, jitter);
  addChain(mainPts, baseR);

  for (let b = 0; b < branchCount; b++) {
    const idx = Math.max(1, Math.min(mainPts.length - 2, Math.floor((0.2 + rand() * 0.6) * (mainPts.length - 1))));
    const origin = mainPts[idx];
    const bTarget = origin.clone().add(
      new THREE.Vector3((rand() - 0.5) * 0.85, (rand() - 0.35) * 0.85, (rand() - 0.5) * 0.85)
    );
    const bPts = buildJaggedPts(origin, bTarget, Math.max(3, Math.floor(segs * 0.55)), jitter * 1.15);
    addChain(bPts, baseR * 0.58);
  }

  setNoInkTree(group);
  return {
    group,
    update(progress = 1, opacity = 1) {
      const p = THREE.MathUtils.clamp(progress, 0, 1);
      const op = THREE.MathUtils.clamp(opacity, 0, 1);
      group.visible = p > 0.01 && op > 0.01;
      coreMat.opacity = op;
      rimMat.opacity = op * 0.95;
      inkMat.opacity = op * 0.94;
      for (const ch of group.children) {
        const t = Number(ch.userData.t ?? 0);
        ch.visible = t <= p;
      }
    },
    dispose() {
      for (const g of geos) g.dispose();
      coreMat.dispose();
      rimMat.dispose();
      inkMat.dispose();
    },
  };
}

export type FlipbookVFXRig = {
  mesh: THREE.Mesh;
  material: THREE.ShaderMaterial | THREE.MeshBasicMaterial;
  /** Deterministically set sprite sheet cell index from progress `p` in `[0..1]`. */
  update: (progress: number, opacity?: number, cam?: THREE.Camera, loop?: boolean) => void;
  dispose: () => void;
};

/**
 * Procedural / Atlas Flipbook Sprite Sheet VFX Player (`createFlipbookVFX`):
 * Plays ANY `cols x rows` RGBA sprite sheet inside Three.js on layer `NOINK`, with optional HDR bloom boost
 * and smooth sub-frame cross-fade interpolation (`smoothBlend`) for slow-motion / `applyHitStop` scenes!
 */
export function createFlipbookVFX(
  texture: THREE.Texture,
  opts: {
    cols?: number;
    rows?: number;
    totalFrames?: number;
    size?: number;
    aspect?: number;
    billboard?: boolean;
    additive?: boolean;
    tint?: THREE.ColorRepresentation;
    hdrBoost?: number;
    smoothBlend?: boolean;
  } = {}
): FlipbookVFXRig {
  const cols = Math.max(1, opts.cols ?? 4);
  const rows = Math.max(1, opts.rows ?? 4);
  const total = Math.max(1, opts.totalFrames ?? cols * rows);
  const w = (opts.size ?? 3.2) * (opts.aspect ?? 1.0);
  const h = opts.size ?? 3.2;
  const hdrBoost = opts.hdrBoost ?? 1.0;

  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;

  const geo = new THREE.PlaneGeometry(w, h);
  let material: THREE.ShaderMaterial | THREE.MeshBasicMaterial;

  if (opts.smoothBlend) {
    material = new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: texture },
        uTint: { value: new THREE.Color(opts.tint ?? "#ffffff").multiplyScalar(hdrBoost) },
        uOpacity: { value: 1.0 },
        uOffsetA: { value: new THREE.Vector2(0, (rows - 1) / rows) },
        uOffsetB: { value: new THREE.Vector2(0, (rows - 1) / rows) },
        uScale: { value: new THREE.Vector2(1 / cols, 1 / rows) },
        uMix: { value: 0.0 },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D uMap;
        uniform vec3 uTint;
        uniform float uOpacity;
        uniform vec2 uOffsetA;
        uniform vec2 uOffsetB;
        uniform vec2 uScale;
        uniform float uMix;
        varying vec2 vUv;
        void main() {
          vec4 a = texture2D(uMap, vUv * uScale + uOffsetA);
          vec4 b = texture2D(uMap, vUv * uScale + uOffsetB);
          vec4 c = mix(a, b, uMix);
          if (c.a < 0.03) discard;
          gl_FragColor = vec4(c.rgb * uTint, c.a * uOpacity);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: opts.additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
  } else {
    texture.repeat.set(1 / cols, 1 / rows);
    material = new THREE.MeshBasicMaterial({
      map: texture,
      color: new THREE.Color(opts.tint ?? "#ffffff").multiplyScalar(hdrBoost),
      transparent: true,
      depthWrite: false,
      alphaTest: 0.04,
      blending: opts.additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      side: THREE.DoubleSide,
      toneMapped: hdrBoost <= 1.01,
    });
  }

  const mesh = new THREE.Mesh(geo, material);
  mesh.frustumCulled = false;
  setNoInkTree(mesh);

  const cellOffset = (idx: number): [number, number] => {
    const c = idx % cols;
    const r = Math.floor(idx / cols);
    return [c / cols, (rows - 1 - r) / rows];
  };

  return {
    mesh,
    material,
    update(progress: number, opacity = 1.0, cam?: THREE.Camera, loop = false) {
      const p = loop ? ((progress % 1) + 1) % 1 : THREE.MathUtils.clamp(progress, 0, 1);
      if (opacity <= 0.01 || (!loop && (progress < 0 || progress > 1.0))) {
        mesh.visible = false;
        return;
      }
      const fIdx = p * total;
      const idxA = Math.min(total - 1, Math.max(0, Math.floor(fIdx)));
      const idxB = loop ? (idxA + 1) % total : Math.min(total - 1, idxA + 1);
      const op = THREE.MathUtils.clamp(opacity, 0, 1);

      if (opts.smoothBlend && material instanceof THREE.ShaderMaterial) {
        const [ax, ay] = cellOffset(idxA);
        const [bx, by] = cellOffset(idxB);
        material.uniforms.uOffsetA.value.set(ax, ay);
        material.uniforms.uOffsetB.value.set(bx, by);
        material.uniforms.uMix.value = fIdx - Math.floor(fIdx);
        material.uniforms.uOpacity.value = op;
      } else {
        const [ax, ay] = cellOffset(idxA);
        texture.offset.set(ax, ay);
        (material as THREE.MeshBasicMaterial).opacity = op;
      }

      mesh.visible = true;
      if ((opts.billboard ?? true) && cam) {
        mesh.quaternion.copy(cam.quaternion);
      }
    },
    dispose() {
      geo.dispose();
      material.dispose();
    },
  };
}

// =========================================================================
// ENGINE 1 TOP-0.1% PROCEDURAL 3D GLSL VFX RIGS (ZERO BLENDER REQUIRED!)
// Vertex-Displaced Cel Fireballs, Energy Beams + Helical Coils, Barrier Shells, Ground Cracks
// =========================================================================

export type VertexExplosionRig = {
  mesh: THREE.Mesh;
  material: THREE.ShaderMaterial;
  /** Drive normalized explosion life `progress` in `[0..1]` (`0.0..0.22` burst expand, `0.22..0.7` churn, `0.7..1.0` noise erosion dissolve). */
  update: (progress: number, time?: number, opacity?: number, scale?: number) => void;
  dispose: () => void;
};

/**
 * Pure 3D Vertex-Displaced Billowing Cel Explosion & Smoke Plume (`createVertexExplosionRig`):
 * Deforms a high-detail icosphere dynamically in GLSL with 3D FBM displacement and shades it with
 * razor-crisp anime color ramp bands, white-hot inner fissure crevices, dark ink Fresnel contour,
 * and choppy noise erosion dissolution — 100% pure code, camera-angle invariant!
 */
export function createVertexExplosionRig(opts: {
  radius?: number;
  detail?: number;
  displaceAmp?: number;
  noiseScale?: number;
  riseSpeed?: number;
  colorCore?: THREE.ColorRepresentation;
  colorMid?: THREE.ColorRepresentation;
  colorOuter?: THREE.ColorRepresentation;
  inkColor?: THREE.ColorRepresentation;
  hdrBoost?: number;
} = {}): VertexExplosionRig {
  const baseR = opts.radius ?? 1.0;
  const segsU = Math.max(24, (opts.detail ?? 4) * 12);
  const segsV = Math.max(18, (opts.detail ?? 4) * 9);
  const geo = new THREE.SphereGeometry(baseR, segsU, segsV);
  const hdr = opts.hdrBoost ?? 1.48;

  const vert = /* glsl */ `
    uniform float uTime;
    uniform float uProgress;
    uniform float uDispAmp;
    uniform float uNoiseScale;
    uniform float uRiseSpeed;
    varying vec3 vNormal;
    varying vec3 vViewDir;
    varying vec3 vWorldPos;
    varying float vDisp;
    varying vec3 vLocalPos;
    ${NOISE_GLSL}
    float evalPuff(vec3 dir) {
      vec3 sp = dir * uNoiseScale + vec3(0.0, -uTime * uRiseSpeed, uTime * 0.45);
      float n1 = fbm3(sp);
      float n2 = vnoise(sp * 2.25 + vec3(7.3, -uTime * uRiseSpeed * 1.4, 3.1));
      return pow(clamp(n1 * 0.72 + n2 * 0.28, 0.0, 1.0), 1.25);
    }
    void main() {
      vec3 dir = normalize(position);
      float env = 0.45 + 0.85 * sin(clamp(uProgress, 0.0, 1.0) * 1.5708);
      float puff = evalPuff(dir);
      float disp = (puff - 0.30) * uDispAmp * env;
      vec3 displaced = position + dir * disp;

      // Finite-difference displaced surface normal so cauliflower lobes self-shade with razor anime cel bands!
      vec3 tA = normalize(abs(dir.y) < 0.9 ? cross(dir, vec3(0.0, 1.0, 0.0)) : cross(dir, vec3(1.0, 0.0, 0.0)));
      vec3 tB = cross(dir, tA);
      float eps = 0.06;
      vec3 pA = normalize(dir + tA * eps) * (${baseR.toFixed(4)} + (evalPuff(normalize(dir + tA * eps)) - 0.30) * uDispAmp * env);
      vec3 pB = normalize(dir + tB * eps) * (${baseR.toFixed(4)} + (evalPuff(normalize(dir + tB * eps)) - 0.30) * uDispAmp * env);
      vec3 pN = normalize(cross(pA - displaced, pB - displaced));
      if (dot(pN, dir) < 0.0) pN = -pN;

      vDisp = puff;
      vLocalPos = displaced;
      vec4 wp = modelMatrix * vec4(displaced, 1.0);
      vWorldPos = wp.xyz;
      vNormal = normalize(mat3(modelMatrix) * normalize(mix(dir, pN, 0.82)));
      vViewDir = normalize(cameraPosition - wp.xyz);
      gl_Position = projectionMatrix * viewMatrix * wp;
    }
  `;

  const frag = /* glsl */ `
    uniform float uTime;
    uniform float uIntensity;
    uniform float uProgress;
    uniform vec3 uColorCore;
    uniform vec3 uColorMid;
    uniform vec3 uColorOuter;
    uniform vec3 uInkColor;
    uniform float uHdrBoost;
    varying vec3 vNormal;
    varying vec3 vViewDir;
    varying vec3 vWorldPos;
    varying float vDisp;
    varying vec3 vLocalPos;
    ${NOISE_GLSL}
    void main() {
      vec3 N = normalize(vNormal);
      vec3 V = normalize(vViewDir);
      vec3 L = normalize(vec3(0.45, 0.82, 0.35));

      float ndv = clamp(abs(dot(N, V)), 0.0, 1.0);
      float ndl = dot(N, L) * 0.5 + 0.5;
      float finNoise = fbm3(vLocalPos * 3.8 + vec3(0.0, -uTime * 1.4, uTime * 0.5));

      // Dissolve threshold sweeps across plume during tail frames -> churning cel smoke rings!
      float dissolve = smoothstep(0.36, 0.98, uProgress);
      float cut = (vDisp * 0.65 + finNoise * 0.45) - dissolve * 0.92;
      float alphaMask = smoothstep(0.02, 0.045, cut);
      if (alphaMask < 0.04) discard;

      // Balanced 3-band anime fire/smoke cel ramp (keeps rich orange/plum shadows instead of blowing solid white!)
      float heat = clamp(ndl * 0.54 + vDisp * 0.42 + (1.0 - uProgress) * 0.14 - dissolve * 0.55, 0.0, 1.05);
      // Crisp cel outer silhouette ink + subtle internal lobe crevice ink lines!
      float fresInk = (1.0 - smoothstep(0.21, 0.30, ndv));
      float lobeCrease = (1.0 - smoothstep(0.015, 0.055, abs(vDisp - 0.36))) * 0.68;
      float erodInk = (1.0 - smoothstep(0.04, 0.10, cut)) * smoothstep(0.02, 0.05, cut);
      float inkMask = clamp(max(fresInk, max(erodInk, lobeCrease)), 0.0, 1.0);

      vec3 col = uColorOuter;
      col = mix(col, uColorMid, smoothstep(0.42, 0.45, heat));
      col = mix(col, uColorCore * uHdrBoost, smoothstep(0.74, 0.77, heat));
      col = mix(col, uInkColor, inkMask);

      gl_FragColor = vec4(col, alphaMask * uIntensity);
    }
  `;

  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uIntensity: { value: 1 },
      uProgress: { value: 0.25 },
      uDispAmp: { value: opts.displaceAmp ?? 0.46 },
      uNoiseScale: { value: opts.noiseScale ?? 2.3 },
      uRiseSpeed: { value: opts.riseSpeed ?? 1.6 },
      uColorCore: { value: new THREE.Color(opts.colorCore ?? "#fff6d6") },
      uColorMid: { value: new THREE.Color(opts.colorMid ?? "#ff6e24") },
      uColorOuter: { value: new THREE.Color(opts.colorOuter ?? "#4a1b38") },
      uInkColor: { value: new THREE.Color(opts.inkColor ?? "#0f0718") },
      uHdrBoost: { value: hdr },
    },
    vertexShader: vert,
    fragmentShader: frag,
    transparent: true,
    depthWrite: true,
    side: THREE.FrontSide,
    toneMapped: false,
  });

  const mesh = new THREE.Mesh(geo, material);
  mesh.frustumCulled = false;
  setNoInkTree(mesh);

  return {
    mesh,
    material,
    update(progress: number, time = 0, opacity = 1.0, scale = 1.0) {
      const p = THREE.MathUtils.clamp(progress, 0, 1);
      if (p <= 0.002 || p >= 0.998 || opacity <= 0.01) {
        mesh.visible = false;
        return;
      }
      // Snappy sakuga expansion curve: fast punch-out over first 18%, sustained churn afterward!
      const expCurve = p < 0.18 ? Math.sin((p / 0.18) * (Math.PI * 0.5)) : 1.0 + (p - 0.18) * 0.42;
      mesh.scale.setScalar(scale * expCurve);
      material.uniforms.uProgress.value = p;
      material.uniforms.uTime.value = time;
      material.uniforms.uIntensity.value = opacity;
      mesh.visible = true;
    },
    dispose() {
      geo.dispose();
      material.dispose();
    },
  };
}

export type EnergyBeamRig = {
  group: THREE.Group;
  coreMesh: THREE.Mesh;
  sheathMesh: THREE.Mesh;
  muzzleRing: THREE.Mesh;
  /** Drive beam extension `lengthProgress` in `[0..1]`, `intensity` in `[0..1]`, and scrolling `time` in seconds. Beam fires along `+Z`. */
  update: (lengthProgress: number, intensity?: number, time?: number) => void;
  dispose: () => void;
};

/**
 * Pure 3D Anime Beam / Laser / Energy Cannon Rig (`createEnergyBeamRig`):
 * Combines a blinding white-hot HDR core cylinder, scrolling FBM cel-eroded outer plasma sheath,
 * dual opposite-wound helical orbiting ribbons, and an expanding muzzle shock torus firing along `+Z`!
 */
export function createEnergyBeamRig(opts: {
  length?: number;
  radius?: number;
  colorCore?: THREE.ColorRepresentation;
  colorMid?: THREE.ColorRepresentation;
  colorOuter?: THREE.ColorRepresentation;
  inkColor?: THREE.ColorRepresentation;
  hdrBoost?: number;
} = {}): EnergyBeamRig {
  const maxLen = opts.length ?? 14.0;
  const baseR = opts.radius ?? 0.42;
  const hdr = opts.hdrBoost ?? 1.75;

  const group = new THREE.Group();
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];

  // 1. Inner HDR Core Cylinder (centered along +Z from 0 -> maxLen)
  const coreGeo = new THREE.CylinderGeometry(baseR * 0.38, baseR * 0.30, maxLen, 16, 1, true);
  coreGeo.rotateX(Math.PI * 0.5);
  coreGeo.translate(0, 0, maxLen * 0.5);
  geos.push(coreGeo);
  const coreMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(opts.colorCore ?? "#ffffff").multiplyScalar(hdr),
    transparent: true,
    opacity: 1,
    toneMapped: false,
    side: THREE.DoubleSide,
  });
  mats.push(coreMat);
  const coreMesh = new THREE.Mesh(coreGeo, coreMat);

  // 2. Outer Scrolling Cel-Eroded Plasma Sheath (saturated chroma + ink edges framing the hot white core!)
  const sheathGeo = new THREE.CylinderGeometry(baseR * 1.12, baseR * 0.72, maxLen, 24, 8, true);
  sheathGeo.rotateX(Math.PI * 0.5);
  sheathGeo.translate(0, 0, maxLen * 0.5);
  geos.push(sheathGeo);
  const sheathMat = createCustomVFXMat({
    colorA: opts.colorMid ?? "#22b8ff",
    colorB: opts.colorOuter ?? "#12308a",
    additive: false,
    doubleSide: true,
    extraUniforms: {
      uInkColor: { value: new THREE.Color(opts.inkColor ?? "#0b0618") },
      uCoreTint: { value: new THREE.Color(opts.colorCore ?? "#ffffff") },
    },
    fragmentBody: /* glsl */ `
      // Rapid directional energy streaks rushing along beam length (vUv.y)
      float streak = fbm3(vec3(vUv.x * 8.0, vUv.y * 10.0 - uTime * 9.5, uTime * 2.0));
      float ndv = abs(dot(normalize(vNormal), normalize(vViewDir)));
      float energy = streak * 0.68 + ndv * 0.38;
      float alpha = smoothstep(0.28, 0.34, energy) * smoothstep(0.0, 0.08, vUv.y) * (1.0 - smoothstep(0.90, 1.0, vUv.y));
      if (alpha < 0.04) discard;
      float rimInk = (1.0 - smoothstep(0.28, 0.39, energy));
      float hot = smoothstep(0.76, 0.82, energy);
      vec3 col = mix(uColorB, uColorA, smoothstep(0.45, 0.50, energy));
      col = mix(col, uCoreTint * 1.25, hot);
      col = mix(col, uInkColor, rimInk * 0.88);
      gl_FragColor = vec4(col, alpha * uIntensity * 0.88);
    `,
  });
  mats.push(sheathMat);
  const sheathMesh = new THREE.Mesh(sheathGeo, sheathMat);

  // 3. Dual Helical Orbiting Energy Ribbons
  const spiralMats: THREE.ShaderMaterial[] = [];
  const spiralGroup = new THREE.Group();
  for (let s = 0; s < 2; s++) {
    const pts: THREE.Vector3[] = [];
    const nPts = 44;
    for (let i = 0; i <= nPts; i++) {
      const t = i / nPts;
      const ang = t * Math.PI * 10 + s * Math.PI;
      const rr = baseR * (0.95 + 0.42 * Math.sin(t * Math.PI));
      pts.push(new THREE.Vector3(Math.cos(ang) * rr, Math.sin(ang) * rr, t * maxLen));
    }
    const tubeGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 48, baseR * 0.13, 6, false);
    geos.push(tubeGeo);
    const sMat = createToonVFXMat({
      colorCore: opts.colorCore ?? "#ffffff",
      colorMid: opts.colorMid ?? "#42dcff",
      colorOuter: opts.colorOuter ?? "#143898",
      inkColor: opts.inkColor ?? "#0b0618",
      scrollSpeed: [3.2, 0.5],
      noiseScale: 5.5,
    });
    sMat.uniforms.uProgress.value = 0.5;
    mats.push(sMat);
    spiralMats.push(sMat);
    spiralGroup.add(new THREE.Mesh(tubeGeo, sMat));
  }

  // 4. Muzzle Shock Torus Flare
  const ringGeo = new THREE.TorusGeometry(baseR * 1.45, baseR * 0.16, 10, 32);
  geos.push(ringGeo);
  const ringMat = createToonVFXMat({
    colorCore: opts.colorCore ?? "#ffffff",
    colorMid: opts.colorMid ?? "#5eeaff",
    colorOuter: opts.colorOuter ?? "#1c54d4",
    inkColor: opts.inkColor ?? "#0b0618",
  });
  ringMat.uniforms.uProgress.value = 0.5;
  mats.push(ringMat);
  const muzzleRing = new THREE.Mesh(ringGeo, ringMat);
  muzzleRing.position.z = 0.15;

  group.add(sheathMesh, coreMesh, spiralGroup, muzzleRing);
  setNoInkTree(group);

  return {
    group,
    coreMesh,
    sheathMesh,
    muzzleRing,
    update(lengthProgress: number, intensity = 1.0, time = 0) {
      const lp = THREE.MathUtils.clamp(lengthProgress, 0, 1);
      const inten = THREE.MathUtils.clamp(intensity, 0, 1);
      if (lp <= 0.005 || inten <= 0.01) {
        group.visible = false;
        return;
      }
      group.visible = true;
      const pulse = 1.0 + 0.10 * Math.sin(time * 28.0);
      coreMesh.scale.set(pulse * inten, pulse * inten, lp);
      sheathMesh.scale.set(pulse * (0.85 + 0.25 * inten), pulse * (0.85 + 0.25 * inten), lp);
      spiralGroup.scale.set(pulse, pulse, lp);
      spiralGroup.rotation.z = time * 8.5;

      coreMat.opacity = inten;
      sheathMat.uniforms.uTime.value = time;
      sheathMat.uniforms.uIntensity.value = inten;
      for (const sm of spiralMats) {
        sm.uniforms.uTime.value = time;
        sm.uniforms.uIntensity.value = inten;
        sm.uniforms.uProgress.value = 0.5;
      }
      muzzleRing.scale.setScalar((0.75 + 0.45 * pulse) * inten);
      ringMat.uniforms.uTime.value = time;
      ringMat.uniforms.uIntensity.value = inten;
      ringMat.uniforms.uProgress.value = 0.5;
    },
    dispose() {
      for (const g of geos) g.dispose();
      for (const m of mats) m.dispose();
    },
  };
}

export type EnergyShellMesh = {
  mesh: THREE.Mesh;
  material: THREE.ShaderMaterial;
  update: (time: number, opacity?: number, pulseScale?: number) => void;
  dispose: () => void;
};

/**
 * Pure 3D Stylized Energy Barrier / Domain Dome / Aura Shell (`createEnergyShellMesh`):
 * - `style: "barrier"` (default): scrolling cel energy veins + Fresnel silhouette rim.
 * - `style: "spatial_dome"`: crystal-clear interior (keeps characters 100% crisp inside, zero murky smudge!)
 *   with razor-sharp luminous spherical perimeter rim + subtle surgical scanlines (canon Law `ROOM` style).
 */
export function createEnergyShellMesh(opts: {
  shape?: "sphere" | "dome" | "cylinder";
  style?: "barrier" | "spatial_dome";
  radius?: number;
  height?: number;
  colorCore?: THREE.ColorRepresentation;
  colorMid?: THREE.ColorRepresentation;
  inkColor?: THREE.ColorRepresentation;
  floorY?: number;
  floorFeather?: number;
  hdrBoost?: number;
} = {}): EnergyShellMesh {
  const r = opts.radius ?? 1.8;
  const shape = opts.shape ?? "dome";
  const style = opts.style ?? "barrier";
  const h = opts.height ?? r * 2.2;
  const geo =
    shape === "sphere"
      ? new THREE.SphereGeometry(r, 40, 28)
      : shape === "cylinder"
        ? new THREE.CylinderGeometry(r, r * 1.06, h, 36, 12, true)
        : new THREE.SphereGeometry(r, 36, 20, 0, Math.PI * 2, 0, Math.PI * 0.52);

  const hdr = opts.hdrBoost ?? (style === "spatial_dome" ? 1.65 : 1.45);
  const fragBody =
    style === "spatial_dome"
      ? /* glsl */ `
      vec3 N = normalize(vNormal);
      vec3 V = normalize(vViewDir);
      float ndv = abs(dot(N, V));
      float fres = pow(1.0 - ndv, 3.0);

      // Subtle optical refraction shimmer restricted mainly toward outer spherical curve
      float sweep = pow(max(0.0, sin(vWorldPos.y * 4.5 - uTime * 3.2)), 6.0) * smoothstep(0.18, 0.72, fres);
      float floorMask = uFloorY > -90.0 ? smoothstep(uFloorY - 0.04, uFloorY + uFeather, vWorldPos.y) : 1.0;

      float innerTint = 0.035 * smoothstep(0.05, 0.65, 1.0 - ndv);
      float rimBand = smoothstep(0.38, 0.78, fres);
      float whiteEdge = smoothstep(0.76, 0.94, fres);

      vec3 col = mix(uColorA, uColorB * uHdr, clamp(rimBand * 0.65 + whiteEdge + sweep * 0.45, 0.0, 1.0));
      col = mix(col, uInkColor, smoothstep(0.95, 0.995, fres) * 0.35);
      float alpha = clamp(innerTint + 0.52 * rimBand + 0.38 * whiteEdge + 0.14 * sweep, 0.0, 0.94) * floorMask * uIntensity;
      if (alpha < 0.015) discard;
      gl_FragColor = vec4(col, alpha);
    `
      : /* glsl */ `
      vec3 N = normalize(vNormal);
      vec3 V = normalize(vViewDir);
      float ndv = abs(dot(N, V));
      float fres = pow(1.0 - ndv, 2.2);

      float nA = fbm3(vWorldPos * 1.8 + vec3(0.0, -uTime * 1.25, uTime * 0.5));
      float nB = vnoise(vWorldPos * 4.4 + vec3(uTime * 0.9, uTime * 1.1, -uTime * 0.8));
      // Narrow bright cel contour veins + crisp sheer shell fill
      float contour = (1.0 - smoothstep(0.02, 0.06, abs(nA - 0.54))) * 0.85 + smoothstep(0.68, 0.72, nB) * 0.45;
      float floorMask = uFloorY > -90.0 ? smoothstep(uFloorY, uFloorY + uFeather, vWorldPos.y) : 1.0;

      float rimCore = smoothstep(0.45, 0.62, fres);
      float outerInk = smoothstep(0.76, 0.88, fres);

      vec3 col = mix(uColorA, uColorB * uHdr, clamp(contour * 0.8 + rimCore, 0.0, 1.0));
      col = mix(col, uInkColor, outerInk * 0.92);
      float alpha = clamp(0.07 + 0.36 * contour + 0.78 * fres, 0.0, 0.92) * floorMask * uIntensity;
      if (alpha < 0.02) discard;
      gl_FragColor = vec4(col, alpha);
    `;

  const mat = createCustomVFXMat({
    colorA: opts.colorMid ?? (style === "spatial_dome" ? "#3cd8ff" : "#2e96ff"),
    colorB: opts.colorCore ?? (style === "spatial_dome" ? "#e8feff" : "#ccf6ff"),
    additive: false,
    doubleSide: style === "spatial_dome",
    extraUniforms: {
      uInkColor: { value: new THREE.Color(opts.inkColor ?? (style === "spatial_dome" ? "#0b4674" : "#0d061c")) },
      uFloorY: { value: opts.floorY ?? -99.0 },
      uFeather: { value: opts.floorFeather ?? (style === "spatial_dome" ? 0.14 : 0.25) },
      uHdr: { value: hdr },
    },
    fragmentBody: fragBody,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = style === "spatial_dome" ? 8 : 5;
  setNoInkTree(mesh);

  return {
    mesh,
    material: mat,
    update(time: number, opacity = 1.0, pulseScale?: number) {
      mesh.visible = opacity > 0.01;
      if (pulseScale !== undefined) mesh.scale.setScalar(pulseScale);
      mat.uniforms.uTime.value = time;
      mat.uniforms.uIntensity.value = opacity;
    },
    dispose() {
      geo.dispose();
      mat.dispose();
    },
  };
}

export type SpatialDomeRig = {
  group: THREE.Group;
  shell: EnergyShellMesh;
  groundRing: THREE.Mesh;
  /** Drive expanding crystal-clear spatial dome (`radius` in meters, plus ground slice ring!). */
  update: (time: number, radius: number, opacity?: number, center?: [number, number, number]) => void;
  dispose: () => void;
};

/**
 * Canon Surgical / Spatial Operating Dome (`createSpatialDomeRig` — e.g. Law's `ROOM`):
 * Combines a crystal-clear translucent `"spatial_dome"` sphere (zero murky interior noise over characters!)
 * with a crisp glowing ground-slice ring computed from `sqrt(R^2 - (centerY - floorY)^2)`!
 */
export function createSpatialDomeRig(opts: {
  colorCore?: THREE.ColorRepresentation;
  colorMid?: THREE.ColorRepresentation;
  inkColor?: THREE.ColorRepresentation;
  floorY?: number;
  hdrBoost?: number;
} = {}): SpatialDomeRig {
  const floorY = opts.floorY ?? 0;
  const group = new THREE.Group();
  const shell = createEnergyShellMesh({
    shape: "sphere",
    style: "spatial_dome",
    radius: 1.0,
    colorCore: opts.colorCore ?? "#e8feff",
    colorMid: opts.colorMid ?? "#38d8ff",
    inkColor: opts.inkColor ?? "#0d5588",
    floorY: floorY - 0.02,
    floorFeather: 0.12,
    hdrBoost: opts.hdrBoost ?? 1.7,
  });

  const ringGeo = new THREE.RingGeometry(0.955, 1.0, 64);
  ringGeo.rotateX(-Math.PI * 0.5);
  const ringMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(opts.colorMid ?? "#6eeeff").multiplyScalar(1.45),
    transparent: true,
    opacity: 0.85,
    side: THREE.DoubleSide,
    depthWrite: false,
    toneMapped: false,
  });
  const groundRing = new THREE.Mesh(ringGeo, ringMat);
  groundRing.position.y = floorY + 0.018;
  groundRing.renderOrder = 9;

  group.add(shell.mesh, groundRing);
  setNoInkTree(group);

  return {
    group,
    shell,
    groundRing,
    update(time: number, radius: number, opacity = 1.0, center?: [number, number, number]) {
      const visible = opacity > 0.01 && radius > 0.02;
      group.visible = visible;
      if (!visible) return;
      if (center) {
        shell.mesh.position.set(center[0], center[1], center[2]);
      }
      shell.mesh.scale.setScalar(radius);
      shell.update(time, opacity);
      const dy = shell.mesh.position.y - floorY;
      const cutR = radius > Math.abs(dy) ? Math.sqrt(radius * radius - dy * dy) : 0;
      groundRing.visible = cutR > 0.05;
      if (groundRing.visible) {
        groundRing.position.set(shell.mesh.position.x, floorY + 0.018, shell.mesh.position.z);
        groundRing.scale.setScalar(cutR);
        ringMat.opacity = Math.min(0.9, opacity * 1.15);
      }
    },
    dispose() {
      shell.dispose();
      ringGeo.dispose();
      ringMat.dispose();
    },
  };
}

export type BladeSheathAuraRig = {
  group: THREE.Group;
  update: (time: number, extendLength?: number, intensity?: number) => void;
  dispose: () => void;
};

/**
 * Sleek Blade-Coating Energy Aura (`createBladeSheathAuraRig` — e.g. `K-ROOM Anesthesia`, Aura Blades):
 * Hugs a weapon blade cleanly along `+Y` (origin = blade base at guard) and scales smoothly during extension!
 */
export function createBladeSheathAuraRig(opts: {
  length?: number;
  radius?: number;
  colorCore?: THREE.ColorRepresentation;
  colorOuter?: THREE.ColorRepresentation;
  inkColor?: THREE.ColorRepresentation;
} = {}): BladeSheathAuraRig {
  const baseLen = opts.length ?? 1.25;
  const baseR = opts.radius ?? 0.042;
  const group = new THREE.Group();
  const geo = new THREE.CylinderGeometry(baseR * 0.45, baseR, baseLen, 16, 12, false);
  geo.translate(0, baseLen * 0.5, 0);

  const mat = createCustomVFXMat({
    colorA: opts.colorOuter ?? "#2cd8ff",
    colorB: opts.colorCore ?? "#ffffff",
    additive: false,
    doubleSide: true,
    extraUniforms: {
      uInkColor: { value: new THREE.Color(opts.inkColor ?? "#094878") },
    },
    fragmentBody: /* glsl */ `
      vec3 N = normalize(vNormal);
      vec3 V = normalize(vViewDir);
      float fres = pow(1.0 - abs(dot(N, V)), 2.2);
      float flow = smoothstep(0.28, 0.78, sin(vUv.y * 18.0 - uTime * 9.0) * 0.5 + 0.5);
      vec3 col = mix(uColorA, uColorB * 1.8, clamp(0.42 * (1.0 - fres) + flow * 0.45 + fres * 0.5, 0.0, 1.0));
      col = mix(col, uInkColor, smoothstep(0.86, 0.98, fres) * 0.45);
      float tipFade = smoothstep(1.0, 0.88, vUv.y);
      float alpha = clamp(0.24 + 0.55 * fres + 0.18 * flow, 0.0, 0.92) * tipFade * uIntensity;
      if (alpha < 0.02) discard;
      gl_FragColor = vec4(col, alpha);
    `,
  });

  const sheath = new THREE.Mesh(geo, mat);
  sheath.renderOrder = 7;
  group.add(sheath);
  setNoInkTree(group);

  return {
    group,
    update(time: number, extendLength = baseLen, intensity = 1.0) {
      group.visible = intensity > 0.01 && extendLength > 0.02;
      if (!group.visible) return;
      sheath.scale.set(1, extendLength / baseLen, 1);
      mat.uniforms.uTime.value = time;
      mat.uniforms.uIntensity.value = intensity;
    },
    dispose() {
      geo.dispose();
      mat.dispose();
    },
  };
}

export type ShockwaveDecalRig = {
  group: THREE.Group;
  crackMesh: THREE.Mesh;
  ringMesh: THREE.Mesh;
  /** Drive ground crater fissure reveal & expanding dust/energy shockwave (`progress` in `[0..1]`). */
  update: (progress: number, opacity?: number, time?: number) => void;
  dispose: () => void;
};

/**
 * Pure Procedural Ground Impact Fracture Crack Decal + Expanding Cel Shock Ring (`createShockwaveDecalRig`):
 * Combines a deterministic Canvas2D radial jagged fissure/scorch map with a toon-eroded ground ring on layer `NOINK`!
 */
export function createShockwaveDecalRig(opts: {
  radius?: number;
  ringRadius?: number;
  crackColor?: THREE.ColorRepresentation;
  scorchColor?: THREE.ColorRepresentation;
  ringCoreColor?: THREE.ColorRepresentation;
  ringOuterColor?: THREE.ColorRepresentation;
  seed?: number;
} = {}): ShockwaveDecalRig {
  const crackR = opts.radius ?? 2.6;
  const ringR = opts.ringRadius ?? crackR * 1.45;
  const seed = opts.seed ?? 91;

  const hDet = (i: number, k: number) => {
    const s = Math.sin(seed * 93.1 + i * 17.7 + k * 51.3) * 43758.5453;
    return s - Math.floor(s);
  };

  // Paint crisp radial ground crack & scorch starburst decal
  const crackCol = new THREE.Color(opts.crackColor ?? "#0b0714");
  const scorchCol = new THREE.Color(opts.scorchColor ?? "#261c33");
  const cv = document.createElement("canvas");
  cv.width = cv.height = 512;
  const ctx = cv.getContext("2d")!;
  const cx = 256, cy = 256;

  const scorch = ctx.createRadialGradient(cx, cy, 8, cx, cy, 210);
  scorch.addColorStop(0.0, `rgba(${Math.round(scorchCol.r * 255)},${Math.round(scorchCol.g * 255)},${Math.round(scorchCol.b * 255)},0.82)`);
  scorch.addColorStop(0.45, `rgba(${Math.round(scorchCol.r * 255)},${Math.round(scorchCol.g * 255)},${Math.round(scorchCol.b * 255)},0.38)`);
  scorch.addColorStop(1.0, "rgba(0,0,0,0)");
  ctx.fillStyle = scorch;
  ctx.fillRect(0, 0, 512, 512);

  // Jagged radial ground fissures + secondary cross-fractures
  const rayCount = 16;
  ctx.strokeStyle = `#${crackCol.getHexString()}`;
  ctx.lineCap = "round";
  ctx.lineJoin = "miter";
  for (let i = 0; i < rayCount; i++) {
    let ang = (i / rayCount) * Math.PI * 2 + (hDet(i, 1) - 0.5) * 0.25;
    let r = 14 + hDet(i, 2) * 16;
    const maxR = 135 + hDet(i, 3) * 105;
    ctx.lineWidth = 4.5 + hDet(i, 4) * 3.5;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(ang) * r, cy + Math.sin(ang) * r);
    const steps = 6;
    for (let s = 1; s <= steps; s++) {
      r += (maxR - 20) / steps;
      ang += (hDet(i * 11 + s, 5) - 0.5) * 0.26;
      ctx.lineWidth = Math.max(1.2, (1 - s / steps) * 5.2);
      ctx.lineTo(cx + Math.cos(ang) * r, cy + Math.sin(ang) * r);
    }
    ctx.stroke();
  }

  const crackTex = new THREE.CanvasTexture(cv);
  crackTex.colorSpace = THREE.SRGBColorSpace;

  const group = new THREE.Group();
  const crackGeo = new THREE.PlaneGeometry(crackR * 2, crackR * 2);
  crackGeo.rotateX(-Math.PI * 0.5);
  const crackMat = new THREE.MeshBasicMaterial({
    map: crackTex,
    transparent: true,
    depthWrite: false,
    opacity: 1,
  });
  const crackMesh = new THREE.Mesh(crackGeo, crackMat);
  crackMesh.position.y = 0.014;

  // Expanding toon dust/energy shock torus ring
  const ringGeo = new THREE.RingGeometry(0.45, 1.0, 48, 2);
  ringGeo.rotateX(-Math.PI * 0.5);
  const ringMat = createToonVFXMat({
    colorCore: opts.ringCoreColor ?? "#fff4df",
    colorMid: opts.ringOuterColor ?? "#b6a8d0",
    colorOuter: opts.scorchColor ?? "#3a2e52",
    inkColor: opts.crackColor ?? "#0b0714",
    noiseScale: 5.5,
  });
  const ringMesh = new THREE.Mesh(ringGeo, ringMat);
  ringMesh.position.y = 0.025;

  group.add(crackMesh, ringMesh);
  setNoInkTree(group);

  return {
    group,
    crackMesh,
    ringMesh,
    update(progress: number, opacity = 1.0, time = 0) {
      const p = THREE.MathUtils.clamp(progress, 0, 1);
      if (p <= 0.002 || opacity <= 0.01) {
        group.visible = false;
        return;
      }
      group.visible = true;
      // Cracks snap open over first 12% and linger on floor cleanly
      const crackScale = Math.min(1.0, p / 0.12);
      crackMesh.scale.setScalar(0.35 + 0.65 * crackScale);
      crackMat.opacity = opacity * (1 - THREE.MathUtils.smoothstep(p, 0.78, 1.0));

      // Ring expands exponentially and dissolves cleanly
      const ringExpand = 0.18 + Math.pow(p, 0.55) * ringR;
      ringMesh.scale.setScalar(ringExpand);
      ringMat.uniforms.uProgress.value = THREE.MathUtils.clamp(p * 0.85 + 0.15, 0, 1);
      ringMat.uniforms.uIntensity.value = opacity * (1 - THREE.MathUtils.smoothstep(p, 0.65, 1.0));
      ringMat.uniforms.uTime.value = time;
    },
    dispose() {
      crackGeo.dispose();
      crackMat.dispose();
      crackTex.dispose();
      ringGeo.dispose();
      ringMat.dispose();
    },
  };
}
