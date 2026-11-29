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
      float headCut = smoothstep(clamp(uProgress * 1.45, 0.0, 1.05), clamp(uProgress * 1.45 - 0.10, -0.1, 1.0), vUv.x);
      float tailStart = clamp((uProgress - 0.18) * 1.35, 0.0, 1.0);
      float tailCut = smoothstep(tailStart - 0.14 + (bristle - 0.5) * 0.22, tailStart + 0.04, vUv.x);
      float radialCore = smoothstep(0.32, 0.72, vUv.y) * smoothstep(1.0, 0.86, vUv.y);
      float alpha = headCut * tailCut * smoothstep(0.03, 0.18, vUv.y) * (1.0 - smoothstep(0.95, 1.0, vUv.y));
      if (alpha < 0.04) discard;

      // Hard stepped anime bands: ink outline edge -> outer accent -> mid color -> hot core
      float rimInk = smoothstep(0.84, 0.90, vUv.y) + smoothstep(0.14, 0.06, vUv.y) * 0.65;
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
 * Builds deterministic seeded multi-branch 3D jagged shards with bright white inner core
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
  const coreMat = new THREE.MeshBasicMaterial({ color: opts.colorCore ?? "#ffffff", transparent: true, opacity: 1 });
  const rimMat = new THREE.MeshBasicMaterial({ color: opts.colorRim ?? "#38d8ff", side: THREE.BackSide, transparent: true, opacity: 0.95 });
  const inkMat = new THREE.MeshBasicMaterial({ color: opts.inkColor ?? "#0c0618", side: THREE.BackSide, transparent: true, opacity: 0.92 });

  const addChain = (pts: THREE.Vector3[], rad: number) => {
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      const d = b.clone().sub(a);
      const h = d.length();
      if (h < 1e-4) continue;
      const t = i / (pts.length - 1);
      const rTop = rad * (1 - t * 0.72);
      const rBot = rad * (1 - ((i + 1) / (pts.length - 1)) * 0.72);
      const segG = new THREE.CylinderGeometry(rBot, rTop, h, 4, 1);
      geos.push(segG);

      const segGroup = new THREE.Group();
      segGroup.position.copy(a.clone().add(b).multiplyScalar(0.5));
      segGroup.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());

      const mCore = new THREE.Mesh(segG, coreMat);
      const mRim = new THREE.Mesh(segG, rimMat);
      mRim.scale.set(1.65, 1.03, 1.65);
      const mInk = new THREE.Mesh(segG, inkMat);
      mInk.scale.set(2.2, 1.05, 2.2);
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
      inkMat.opacity = op * 0.92;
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
  material: THREE.MeshBasicMaterial;
  /** Deterministically set sprite sheet cell index from progress `p` in `[0..1]` (or raw integer frame). */
  update: (progress: number, opacity?: number, cam?: THREE.Camera, loop?: boolean) => void;
  dispose: () => void;
};

/**
 * Pure Studio Blender/NPR Flipbook Sprite Sheet VFX Player (`createFlipbookVFX`):
 * Plays ANY `cols x rows` RGBA sprite sheet (e.g., Blender EEVEE Next `Shader to RGB` cel explosions,
 * Ichigo Cero plasma bursts, lightning sheets) deterministically inside Three.js on layer `NOINK`.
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
  } = {}
): FlipbookVFXRig {
  const cols = Math.max(1, opts.cols ?? 4);
  const rows = Math.max(1, opts.rows ?? 4);
  const total = Math.max(1, opts.totalFrames ?? cols * rows);
  const w = (opts.size ?? 3.2) * (opts.aspect ?? 1.0);
  const h = opts.size ?? 3.2;

  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.repeat.set(1 / cols, 1 / rows);

  const geo = new THREE.PlaneGeometry(w, h);
  const material = new THREE.MeshBasicMaterial({
    map: texture,
    color: opts.tint ?? "#ffffff",
    transparent: true,
    depthWrite: false,
    alphaTest: 0.04,
    blending: opts.additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    side: THREE.DoubleSide,
  });

  const mesh = new THREE.Mesh(geo, material);
  mesh.frustumCulled = false;
  setNoInkTree(mesh);

  return {
    mesh,
    material,
    update(progress: number, opacity = 1.0, cam?: THREE.Camera, loop = false) {
      const p = loop ? ((progress % 1) + 1) % 1 : THREE.MathUtils.clamp(progress, 0, 1);
      if (opacity <= 0.01 || (!loop && (progress < 0 || progress > 1.0))) {
        mesh.visible = false;
        return;
      }
      const idx = Math.min(total - 1, Math.max(0, Math.floor(p * total)));
      const c = idx % cols;
      const r = Math.floor(idx / cols);
      // Top-left cell (r=0) maps to Three.js UV bottom-up `v = (rows - 1 - r) / rows`!
      texture.offset.set(c / cols, (rows - 1 - r) / rows);
      material.opacity = THREE.MathUtils.clamp(opacity, 0, 1);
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
