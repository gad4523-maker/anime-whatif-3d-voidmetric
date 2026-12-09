// Voidmetric 2.5D — Layered SVG Anime Puppet Engine (Google Flow Nano Banana 3 SVG Editor Ready!)
// Turns layered `.svg` exports (from Google Flow -> Nano Banana 3 SVG Editor: "Transform images into SVG layers")
// OR crisp inline SVG / vector layers into articulated 2.5D puppets inside painted 3D Three.js worlds:
//   - Zero 3D humanoid uncanny valley, zero broken necks, instant mobile readability (proven on 700K-view Mahoraga reel!)
//   - Scene-lit card shader synced to `CHAR` (`shade.ts`) & `ANIME_LIGHT` (`anime_mat_core.ts`) + real-time GPU
//     desaturation (`setSaturation(0..1)`) & tint (`setTint`) for emotional drain / transformation sequences!
//   - Full articulated joints (`hips`, `torso`, `head`, `shoulderL/R`, `armL/R`, `handL/R`, `legL/R`, `backSocket`)
//     compatible with 3D hero signature props (`props3d_core.ts`: Mahoraga Wheel, Demon-Slayer Sword, grimoires, domains!)
//   - Built-in 2D Graphic VFX & HUD card primitives (`createComicImpactCard`, `createAnimeHUDCard`, `createSpeedLinesCard`).
import * as THREE from "three";
import { NOINK } from "../bridge/ink";
import { CHAR } from "../bridge/shade";
import { ANIME_LIGHT, makeCanvasTex } from "./anime_mat_core";

export type PuppetExpr =
  | "neutral"
  | "deadpan"
  | "smirk"
  | "grin"
  | "serious"
  | "intense"
  | "shout"
  | "shock"
  | "wince"
  | "smug_closed";

export type HandSocket2D = {
  root: THREE.Group;
  side: "L" | "R";
};

export type PuppetJointKey =
  | "root"
  | "hips"
  | "torso"
  | "head"
  | "armL"
  | "armR"
  | "elbowL"
  | "elbowR"
  | "handL"
  | "handR"
  | "legL"
  | "legR"
  | "kneeL"
  | "kneeR";

export type SVGLayerSpec = {
  /** Exact `<g id="...">` name inside the Nano Banana 3 SVG file */
  id: string;
  /** Which articulated puppet joint owns this SVG layer */
  parent: PuppetJointKey;
  /** Layer Z depth order (each integer step offsets by `0.004 m` to prevent Z-fighting cleanly!) */
  zOrder: number;
  /** Normalized `[px, py]` pivot inside SVG viewBox (`0..1`, `y=0` top -> `y=1` bottom; default joint center) */
  pivot?: [number, number];
  /** Optional expression binding: shown only when `expr` matches */
  expr?: PuppetExpr;
  /** Optional form/transformation binding: shown only when `form` matches (e.g. `"base"`, `"awakened"`, `"transformed"`) */
  form?: string;
};

export type PuppetJoints2D = {
  hips: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  shoulderL: THREE.Group;
  armL: THREE.Group;
  /** Articulated left elbow joint (child of `armL`, rotates `forearm_L` + `hand_L`). */
  elbowL: THREE.Group;
  handL: HandSocket2D;
  shoulderR: THREE.Group;
  armR: THREE.Group;
  /** Articulated right elbow joint (child of `armR`, rotates `forearm_R` + `hand_R`). */
  elbowR: THREE.Group;
  handR: HandSocket2D;
  legL: THREE.Group;
  /** Articulated left knee joint (child of `legL`, rotates `shin_L` + boot). */
  kneeL: THREE.Group;
  legR: THREE.Group;
  /** Articulated right knee joint (child of `legR`, rotates `shin_R` + boot). */
  kneeR: THREE.Group;
  /** Attach 3D signature props behind the character's head/shoulders (e.g., Mahoraga's spinning 3D Wheel, wings, cape!) */
  backSocket: THREE.Group;
};

export type AnimePuppet2D = {
  root: THREE.Group;
  joints: PuppetJoints2D;
  heightM: number;
  setPose: (pose: string, t: number, opts?: { stepFps?: number }) => void;
  setExpr: (expr: PuppetExpr | string, t?: number, talk?: boolean, autoBlink?: boolean) => void;
  setForm: (form: string) => void;
  setSaturation: (sat: number) => void;
  setTint: (hex: THREE.ColorRepresentation) => void;
  setFlipX: (flipped: boolean) => void;
  /** Orient the 2.5D puppet cleanly toward the camera (`"yaw"` keeps upright billboard; `"locked"` keeps fixed rotation). */
  faceCamera: (cam: THREE.Camera, mode?: "yaw" | "locked") => void;
  dispose: () => void;
};

export type SVGCodeFaceMeta = {
  /** Normalized face center & size inside SVG viewBox (`0..1`, `y=0` top -> `y=1` bottom) */
  faceX: number;
  faceY: number;
  faceW: number;
  faceH: number;
  skinColor: string;
  eyeColor: string;
  inkColor: string;
};

export type CodeFacePowerEffect = "none" | "glow" | "dark_determination" | "serious_shadow";

export type CodeFaceOptions = {
  /** Force enable/disable code-driven Canvas2D facial overlay (default: auto when SVG has `data-code-face="1"`). */
  enabled?: boolean;
  /** Override iris color (defaults to auto-sampled `data-eye-color` from the SVG). */
  eyeColor?: string;
  /** Power/awakened eye color for `intense` / `shout` (default `"#38f2ff"`). */
  powerEyeColor?: string;
  /** Bold ink stroke color (defaults to `data-ink-color` / `"#111018"`). */
  inkColor?: string;
  /** Animated power-eye effect during `intense`: `"dark_determination"` (flickering cyan flames!) | `"serious_shadow"` (Saitama Serious Series brow shadow + fierce glare!) | `"glow"` | `"none"`. */
  powerEffect?: CodeFacePowerEffect;
  /** Optional custom per-frame face overlay callback (scars, curse marks, blush, glasses, custom flames). */
  drawExtra?: (ctx: CanvasRenderingContext2D, w: number, h: number, expr: PuppetExpr, t: number) => void;
};

export type ParsedSVGLayers = {
  viewBox: { x: number; y: number; width: number; height: number };
  layers: Record<string, string>;
  layerIds: string[];
  /** Optional normalized `[px, py]` pivot coordinates (`0..1`, `y=0` top -> `y=1` bottom) parsed from `data-pivot-x/y` */
  pivots: Record<string, [number, number]>;
  /** Optional normalized `[hx, hy]` hand socket coordinates parsed from `data-hand-x/y` on `arm_L` / `arm_R` */
  hands: Record<string, [number, number]>;
  /** Optional normalized `[ex, ey]` elbow bend coordinates parsed from `data-elbow-x/y` on unbroken `arm_L` / `arm_R` */
  elbows: Record<string, [number, number]>;
  /** Optional normalized `[kx, ky]` knee bend coordinates parsed from `data-knee-x/y` on unbroken `leg_L` / `leg_R` */
  knees: Record<string, [number, number]>;
  /** Optional normalized `[fx, fy]` foot tip coordinates parsed from `data-foot-x/y` on unbroken `leg_L` / `leg_R` */
  feet: Record<string, [number, number]>;
  /** Layer IDs tagged `data-full-head="1"` that replace the base `head` layer completely when active */
  fullHeadLayers: string[];
  /** Optional blanked faceplate geometry & sampled colors parsed from `<g id="head" data-code-face="1" ...>` */
  faceMeta?: SVGCodeFaceMeta;
};

const PUPPET_CARD_VERT = /* glsl */ `
uniform float uBendEnabled;
uniform vec2 uBendOrigin;
uniform vec2 uBendAxis;
uniform float uBendAngle;
uniform float uBendRadius;

varying vec2 vUv;
varying vec3 vWorldPos;
varying vec3 vWorldNormal;

void main() {
  vUv = uv;
  vec3 pos = position;
  if (uBendEnabled > 0.5 && abs(uBendAngle) > 0.0001) {
    float ang = clamp(uBendAngle, -2.15, 2.15);
    vec2 rel = pos.xy - uBendOrigin;
    vec2 axis = normalize(uBendAxis);
    vec2 perp = vec2(-axis.y, axis.x);
    float along = dot(rel, axis);
    float across = dot(rel, perp);
    float c = cos(ang);
    float s = sin(ang);
    if (along >= uBendRadius) {
      // Distal limb (forearm/cuff or lower shin/boot): 100% rigid rotation locked to hand/foot joint
      pos.xy = uBendOrigin + vec2(rel.x * c - rel.y * s, rel.x * s + rel.y * c);
    } else if (along > -uBendRadius) {
      // Smooth C1 Quadratic Bezier constant-width bend arc (zero S-wiggle, zero pinch, zero cut!)
      float t = (along + uBendRadius) / (2.0 * uBendRadius);
      float omt = 1.0 - t;
      vec2 rotAxis = vec2(axis.x * c - axis.y * s, axis.x * s + axis.y * c);
      vec2 center = (-uBendRadius * (omt * omt)) * axis + (uBendRadius * (t * t)) * rotAxis;
      vec2 tang = normalize(omt * axis + t * rotAxis);
      vec2 norm = vec2(-tang.y, tang.x);
      pos.xy = uBendOrigin + center + across * norm;
    }
    // Proximal limb (along <= -uBendRadius): 100% rigid upper arm / thigh
  }
  vec4 wp = modelMatrix * vec4(pos, 1.0);
  vWorldPos = wp.xyz;
  vec3 vn = normalMatrix * normal;
  vWorldNormal = normalize(vec3(
    dot(viewMatrix[0].xyz, vn),
    dot(viewMatrix[1].xyz, vn),
    dot(viewMatrix[2].xyz, vn)
  ));
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const PUPPET_CARD_FRAG = /* glsl */ `
uniform sampler2D uMap;
uniform vec3 uCharTint;
uniform float uCharShade;
uniform vec3 uSideTint;
uniform vec3 uKeyColor;
uniform vec3 uRimTint;
uniform float uRimBoost;
uniform vec3 uLightDir;
uniform float uSaturation;
uniform vec3 uTint;
uniform float uOpacity;

varying vec2 vUv;
varying vec3 vWorldPos;
varying vec3 vWorldNormal;

void main() {
  vec4 tex = texture2D(uMap, vUv);
  if (tex.a < 0.08) discard;

  vec3 col = tex.rgb;
  // Detect crisp black/dark ink strokes so outlines remain razor-sharp under lighting & desaturation
  float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
  float inkKeep = smoothstep(0.10, 0.24, luma);

  // Real-time saturation drain (0 = greyscale grief/horror look like Mahoraga 0:48-0:55; 1 = vivid anime!)
  col = mix(vec3(luma), col, clamp(uSaturation, 0.0, 1.5));

  // Harmonize 2D card softly with 3D world lighting (CHAR.uCharTint + directional key side lift)
  vec3 tintMix = mix(vec3(1.0), uCharTint * uKeyColor, 0.42 * inkKeep);
  float sideLit = clamp(dot(normalize(vWorldNormal), normalize(uLightDir)) * 0.5 + 0.5, 0.0, 1.0);
  vec3 shadeFactor = mix(uSideTint * max(0.82, uCharShade), vec3(1.04), sideLit);
  col = col * tintMix * mix(vec3(1.0), shadeFactor, 0.35 * inkKeep) * uTint;

  // Subtle rim accent along top/outer lit edge during dramatic golden/crimson scenes
  float rimLift = clamp((uRimBoost - 0.95) * 0.14, 0.0, 0.18) * inkKeep;
  col += uRimTint * rimLift * smoothstep(0.45, 0.95, vUv.y);

  gl_FragColor = vec4(col, tex.a * uOpacity);
}
`;

/** Create a scene-lit 2.5D puppet card material (synced to `CHAR` + `ANIME_LIGHT` + GPU saturation/tint). */
export function makePuppetCardMat(
  map: THREE.Texture,
  state?: { uSaturation: { value: number }; uTint: { value: THREE.Color }; uOpacity?: { value: number } }
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: PUPPET_CARD_VERT,
    fragmentShader: PUPPET_CARD_FRAG,
    transparent: true,
    depthWrite: true,
    side: THREE.DoubleSide,
    uniforms: {
      uMap: { value: map },
      uCharTint: CHAR.uCharTint,
      uCharShade: CHAR.uCharShade,
      uSideTint: CHAR.uSideTint,
      uKeyColor: ANIME_LIGHT.uKeyColor,
      uRimTint: ANIME_LIGHT.uRimTint,
      uRimBoost: ANIME_LIGHT.uRimBoost,
      uLightDir: ANIME_LIGHT.uLightDir,
      uSaturation: state?.uSaturation ?? { value: 1.0 },
      uTint: state?.uTint ?? { value: new THREE.Color("#ffffff") },
      uOpacity: state?.uOpacity ?? { value: 1.0 },
      uBendEnabled: { value: 0.0 },
      uBendOrigin: { value: new THREE.Vector2(0, 0) },
      uBendAxis: { value: new THREE.Vector2(0, -1) },
      uBendAngle: { value: 0.0 },
      uBendRadius: { value: 0.065 },
    },
  });
}

/** Snap continuous frame time onto stepped anime twos/threes anchored cleanly to `shotStartFrame`. */
export function stepPuppetFrame(frame: number, shotStartFrame = 0, step = 2): number {
  const s = Math.max(1, Math.round(step));
  const local = Math.max(0, frame - shotStartFrame);
  return shotStartFrame + Math.floor(local / s) * s;
}

function parseViewBox(svgText: string): { x: number; y: number; width: number; height: number } {
  const vbMatch = svgText.match(/viewBox\s*=\s*["']([^"']+)["']/i);
  if (vbMatch) {
    const nums = vbMatch[1].trim().split(/[\s,]+/).map(Number);
    if (nums.length === 4 && nums.every(Number.isFinite) && nums[2] > 0 && nums[3] > 0) {
      return { x: nums[0], y: nums[1], width: nums[2], height: nums[3] };
    }
  }
  const wMatch = svgText.match(/\bwidth\s*=\s*["']([\d.]+)/i);
  const hMatch = svgText.match(/\bheight\s*=\s*["']([\d.]+)/i);
  return {
    x: 0,
    y: 0,
    width: wMatch ? Math.max(1, Number(wMatch[1])) : 600,
    height: hMatch ? Math.max(1, Number(hMatch[1])) : 1000,
  };
}

/**
 * Parse a layered `.svg` file (such as an export from **Google Flow — Nano Banana 3 SVG Editor**)
 * into standalone per-layer `<svg>` documents keyed by `<g id="...">`, preserving `<defs>`, `<style>`, and `viewBox`.
 * Uses native `DOMParser` in Chromium/Remotion and a clean balanced-tag parser in headless Node!
 */
export function parseLayeredSVG(svgText: string, filterIds?: string[]): ParsedSVGLayers {
  const viewBox = parseViewBox(svgText);
  const vbAttr = `${viewBox.x} ${viewBox.y} ${viewBox.width} ${viewBox.height}`;
  const wanted = filterIds ? new Set(filterIds) : null;
  const layers: Record<string, string> = {};
  const layerIds: string[] = [];
  const pivots: Record<string, [number, number]> = {};
  const hands: Record<string, [number, number]> = {};
  const elbows: Record<string, [number, number]> = {};
  const knees: Record<string, [number, number]> = {};
  const feet: Record<string, [number, number]> = {};
  const fullHeadLayers: string[] = [];
  let faceMeta: SVGCodeFaceMeta | undefined;

  const readAttrNum = (openTag: string, name: string): number | null => {
    const m = openTag.match(new RegExp(`\\b${name}\\s*=\\s*["']([\\d.-]+)["']`, "i"));
    if (!m) return null;
    const v = Number(m[1]);
    return Number.isFinite(v) ? v : null;
  };
  const readAttrStr = (openTag: string, name: string): string | null => {
    const m = openTag.match(new RegExp(`\\b${name}\\s*=\\s*["']([^"']+)["']`, "i"));
    return m ? m[1].trim() : null;
  };
  const recordMeta = (id: string, openTag: string) => {
    const px = readAttrNum(openTag, "data-pivot-x");
    const py = readAttrNum(openTag, "data-pivot-y");
    if (px !== null && py !== null) pivots[id] = [px, py];
    const hx = readAttrNum(openTag, "data-hand-x");
    const hy = readAttrNum(openTag, "data-hand-y");
    if (hx !== null && hy !== null) hands[id] = [hx, hy];
    const ex = readAttrNum(openTag, "data-elbow-x");
    const ey = readAttrNum(openTag, "data-elbow-y");
    if (ex !== null && ey !== null) elbows[id] = [ex, ey];
    const kx = readAttrNum(openTag, "data-knee-x");
    const ky = readAttrNum(openTag, "data-knee-y");
    if (kx !== null && ky !== null) knees[id] = [kx, ky];
    const fx = readAttrNum(openTag, "data-foot-x");
    const fy = readAttrNum(openTag, "data-foot-y");
    if (fx !== null && fy !== null) feet[id] = [fx, fy];
    if (/\bdata-full-head\s*=\s*["'](?:1|true)["']/i.test(openTag)) {
      fullHeadLayers.push(id);
    }
    if (/\bdata-code-face\s*=\s*["'](?:1|true)["']/i.test(openTag)) {
      const fx = readAttrNum(openTag, "data-face-x");
      const fy = readAttrNum(openTag, "data-face-y");
      const fw = readAttrNum(openTag, "data-face-w");
      const fh = readAttrNum(openTag, "data-face-h");
      if (fx !== null && fy !== null && fw !== null && fh !== null) {
        faceMeta = {
          faceX: fx,
          faceY: fy,
          faceW: fw,
          faceH: fh,
          skinColor: readAttrStr(openTag, "data-skin-color") ?? "#f8cca4",
          eyeColor: readAttrStr(openTag, "data-eye-color") ?? "#2e88d6",
          inkColor: readAttrStr(openTag, "data-ink-color") ?? "#111018",
        };
      }
    }
  };

  if (typeof DOMParser !== "undefined" && typeof XMLSerializer !== "undefined") {
    const parser = new DOMParser();
    const doc = parser.parseFromString(svgText, "image/svg+xml");
    const rootSvg = doc.documentElement;
    const serializer = new XMLSerializer();
    let sharedHeader = "";
    rootSvg.querySelectorAll("defs, style").forEach((el) => {
      sharedHeader += serializer.serializeToString(el);
    });
    const groups = Array.from(rootSvg.querySelectorAll("g[id]"));
    for (const g of groups) {
      const id = g.getAttribute("id")?.trim();
      if (!id) continue;
      if (wanted && !wanted.has(id)) continue;
      if (layers[id]) continue;
      const px = g.getAttribute("data-pivot-x");
      const py = g.getAttribute("data-pivot-y");
      if (px !== null && py !== null && Number.isFinite(Number(px)) && Number.isFinite(Number(py))) {
        pivots[id] = [Number(px), Number(py)];
      }
      const hx = g.getAttribute("data-hand-x");
      const hy = g.getAttribute("data-hand-y");
      if (hx !== null && hy !== null && Number.isFinite(Number(hx)) && Number.isFinite(Number(hy))) {
        hands[id] = [Number(hx), Number(hy)];
      }
      const ex = g.getAttribute("data-elbow-x");
      const ey = g.getAttribute("data-elbow-y");
      if (ex !== null && ey !== null && Number.isFinite(Number(ex)) && Number.isFinite(Number(ey))) {
        elbows[id] = [Number(ex), Number(ey)];
      }
      const kx = g.getAttribute("data-knee-x");
      const ky = g.getAttribute("data-knee-y");
      if (kx !== null && ky !== null && Number.isFinite(Number(kx)) && Number.isFinite(Number(ky))) {
        knees[id] = [Number(kx), Number(ky)];
      }
      const fx = g.getAttribute("data-foot-x");
      const fy = g.getAttribute("data-foot-y");
      if (fx !== null && fy !== null && Number.isFinite(Number(fx)) && Number.isFinite(Number(fy))) {
        feet[id] = [Number(fx), Number(fy)];
      }
      if (g.getAttribute("data-full-head") === "1" || g.getAttribute("data-full-head") === "true") {
        fullHeadLayers.push(id);
      }
      if (g.getAttribute("data-code-face") === "1" || g.getAttribute("data-code-face") === "true") {
        const fx = Number(g.getAttribute("data-face-x"));
        const fy = Number(g.getAttribute("data-face-y"));
        const fw = Number(g.getAttribute("data-face-w"));
        const fh = Number(g.getAttribute("data-face-h"));
        if ([fx, fy, fw, fh].every(Number.isFinite) && fw > 0 && fh > 0) {
          faceMeta = {
            faceX: fx,
            faceY: fy,
            faceW: fw,
            faceH: fh,
            skinColor: g.getAttribute("data-skin-color") ?? "#f8cca4",
            eyeColor: g.getAttribute("data-eye-color") ?? "#2e88d6",
            inkColor: g.getAttribute("data-ink-color") ?? "#111018",
          };
        }
      }
      const gMarkup = serializer.serializeToString(g);
      layers[id] = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vbAttr}" width="${viewBox.width}" height="${viewBox.height}">${sharedHeader}${gMarkup}</svg>`;
      layerIds.push(id);
    }
    if (layerIds.length > 0) return { viewBox, layers, layerIds, pivots, hands, elbows, knees, feet, fullHeadLayers, faceMeta };
  }

  // Headless Node fallback: balanced `<g ... id="...">...</g>` extraction + shared `<defs>`/`<style>`
  let sharedHeader = "";
  const headerRe = /<(defs|style)\b[^>]*>[\s\S]*?<\/\1>/gi;
  let hm: RegExpExecArray | null;
  while ((hm = headerRe.exec(svgText)) !== null) {
    sharedHeader += hm[0];
  }

  const openGRe = /<g\b[^>]*\bid\s*=\s*["']([^"']+)["'][^>]*>/gi;
  let gm: RegExpExecArray | null;
  while ((gm = openGRe.exec(svgText)) !== null) {
    const id = gm[1].trim();
    if (!id || (wanted && !wanted.has(id)) || layers[id]) continue;
    recordMeta(id, gm[0]);
    const startIdx = gm.index;
    const selfClosed = gm[0].endsWith("/>");
    let endIdx = startIdx + gm[0].length;
    if (!selfClosed) {
      const tagRe = /<\/?g\b[^>]*>/gi;
      tagRe.lastIndex = endIdx;
      let depth = 1;
      let tm: RegExpExecArray | null;
      while ((tm = tagRe.exec(svgText)) !== null) {
        const tok = tm[0];
        if (tok.startsWith("</")) {
          depth -= 1;
        } else if (!tok.endsWith("/>")) {
          depth += 1;
        }
        if (depth === 0) {
          endIdx = tm.index + tok.length;
          break;
        }
      }
    }
    const gMarkup = svgText.slice(startIdx, endIdx);
    layers[id] = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vbAttr}" width="${viewBox.width}" height="${viewBox.height}">${sharedHeader}${gMarkup}</svg>`;
    layerIds.push(id);
  }

  return { viewBox, layers, layerIds, pivots, hands, elbows, knees, feet, fullHeadLayers, faceMeta };
}

/** Rasterize any standalone SVG markup string into a crisp high-DPI `THREE.CanvasTexture`. */
export async function rasterizeSVGToTexture(
  svgString: string,
  pxWidth = 1024,
  pxHeight = 1700
): Promise<THREE.CanvasTexture> {
  const cv = document.createElement("canvas");
  cv.width = pxWidth;
  cv.height = pxHeight;
  const ctx = cv.getContext("2d")!;
  ctx.clearRect(0, 0, pxWidth, pxHeight);

  if (typeof Image !== "undefined") {
    const canBlob = typeof Blob !== "undefined" && typeof URL !== "undefined" && typeof URL.createObjectURL === "function";
    const srcUrl = canBlob
      ? URL.createObjectURL(new Blob([svgString], { type: "image/svg+xml;charset=utf-8" }))
      : `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgString)}`;
    await new Promise<void>((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        ctx.drawImage(img, 0, 0, pxWidth, pxHeight);
        if (canBlob) URL.revokeObjectURL(srcUrl);
        resolve();
      };
      img.onerror = (err) => {
        if (canBlob) URL.revokeObjectURL(srcUrl);
        reject(err);
      };
      img.src = srcUrl;
    });
  }

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

/** Create the canonical 2.5D articulated joint skeleton scaled smoothly to `heightM` (feet planted at `y = 0`). */
export function createPuppetJoints2D(heightM = 1.74): { root: THREE.Group; joints: PuppetJoints2D } {
  const s = heightM / 1.74;
  const root = new THREE.Group();
  root.name = "AnimePuppet2D";

  const hips = new THREE.Group();
  hips.name = "hips";
  hips.position.set(0, 0.84 * s, 0);
  root.add(hips);

  const torso = new THREE.Group();
  torso.name = "torso";
  torso.position.set(0, 0.08 * s, 0);
  hips.add(torso);

  const head = new THREE.Group();
  head.name = "head";
  head.position.set(0, 0.50 * s, 0.012);
  torso.add(head);

  const backSocket = new THREE.Group();
  backSocket.name = "back_prop_socket";
  backSocket.position.set(0, 0.64 * s, -0.065);
  torso.add(backSocket);

  const shoulderL = new THREE.Group();
  shoulderL.name = "shoulderL";
  shoulderL.position.set(0.19 * s, 0.42 * s, -0.008);
  torso.add(shoulderL);

  const armL = new THREE.Group();
  armL.name = "armL";
  shoulderL.add(armL);

  const elbowL = new THREE.Group();
  elbowL.name = "elbowL";
  elbowL.position.set(0.01 * s, -0.21 * s, 0.002);
  armL.add(elbowL);

  const handLRoot = new THREE.Group();
  handLRoot.name = "handL";
  handLRoot.position.set(0.01 * s, -0.21 * s, 0.022);
  elbowL.add(handLRoot);

  const shoulderR = new THREE.Group();
  shoulderR.name = "shoulderR";
  shoulderR.position.set(-0.19 * s, 0.42 * s, -0.008);
  torso.add(shoulderR);

  const armR = new THREE.Group();
  armR.name = "armR";
  shoulderR.add(armR);

  const elbowR = new THREE.Group();
  elbowR.name = "elbowR";
  elbowR.position.set(-0.01 * s, -0.21 * s, 0.002);
  armR.add(elbowR);

  const handRRoot = new THREE.Group();
  handRRoot.name = "handR";
  handRRoot.position.set(-0.01 * s, -0.21 * s, 0.022);
  elbowR.add(handRRoot);

  const legL = new THREE.Group();
  legL.name = "legL";
  legL.position.set(0.085 * s, 0, -0.006);
  hips.add(legL);

  const kneeL = new THREE.Group();
  kneeL.name = "kneeL";
  kneeL.position.set(0, -0.38 * s, 0.002);
  legL.add(kneeL);

  const legR = new THREE.Group();
  legR.name = "legR";
  legR.position.set(-0.085 * s, 0, -0.006);
  hips.add(legR);

  const kneeR = new THREE.Group();
  kneeR.name = "kneeR";
  kneeR.position.set(0, -0.38 * s, 0.002);
  legR.add(kneeR);

  const joints: PuppetJoints2D = {
    hips,
    torso,
    head,
    shoulderL,
    armL,
    elbowL,
    handL: { root: handLRoot, side: "L" },
    shoulderR,
    armR,
    elbowR,
    handR: { root: handRRoot, side: "R" },
    legL,
    kneeL,
    legR,
    kneeR,
    backSocket,
  };
  return { root, joints };
}

/** Shared expressive 2.5D puppet posing helper with full elbow & knee articulation (idle, walk, run, shock, punch, cast, jump, combat). */
export function applyPuppetPose2D(
  joints: PuppetJoints2D,
  heightM: number,
  pose: string,
  t: number
): void {
  const s = heightM / 1.74;
  const breath = Math.sin(t * 2.4) * 0.012 * s;

  joints.hips.position.set(0, 0.84 * s + breath * 0.4, 0);
  joints.hips.rotation.set(0, 0, 0);
  joints.torso.rotation.set(0, 0, 0);
  joints.head.rotation.set(0, 0, Math.sin(t * 1.4) * 0.025);
  joints.armL.rotation.set(0, 0, 0.05 + Math.sin(t * 2.0) * 0.02);
  joints.armR.rotation.set(0, 0, -0.05 - Math.sin(t * 2.0) * 0.02);
  joints.elbowL.rotation.set(0, 0, 0.04 + Math.sin(t * 2.0) * 0.02);
  joints.elbowR.rotation.set(0, 0, -0.04 - Math.sin(t * 2.0) * 0.02);
  joints.handL.root.rotation.set(0, 0, 0);
  joints.handR.root.rotation.set(0, 0, 0);
  joints.legL.rotation.set(0, 0, 0);
  joints.legR.rotation.set(0, 0, 0);
  joints.kneeL.rotation.set(0, 0, 0);
  joints.kneeR.rotation.set(0, 0, 0);

  if (pose === "walk" || pose === "run") {
    const isRun = pose === "run";
    const freq = isRun ? 10.5 : 6.2;
    const stride = isRun ? 0.56 : 0.34;
    const ph = t * freq;
    const sw = Math.sin(ph);
    const bounce = Math.abs(Math.cos(ph)) * (isRun ? 0.075 : 0.032) * s;
    joints.hips.position.y = (isRun ? 0.81 : 0.83) * s + bounce;
    joints.torso.rotation.z = isRun ? -0.10 : -0.04;
    joints.head.rotation.z = isRun ? 0.08 : 0.03;
    joints.legR.rotation.z = sw * stride;
    joints.legL.rotation.z = -sw * stride;
    joints.kneeR.rotation.z = Math.max(0, -sw) * (isRun ? 0.92 : 0.48);
    joints.kneeL.rotation.z = Math.max(0, sw) * (isRun ? 0.92 : 0.48);
    joints.armR.rotation.z = -sw * (isRun ? 0.65 : 0.34);
    joints.armL.rotation.z = sw * (isRun ? 0.65 : 0.34);
    joints.elbowR.rotation.z = -(isRun ? 0.95 : 0.38) - Math.max(0, sw) * 0.25;
    joints.elbowL.rotation.z = (isRun ? 0.95 : 0.38) + Math.max(0, -sw) * 0.25;
  } else if (pose === "jump" || pose === "crouch") {
    const isJump = pose === "jump";
    joints.hips.position.y = (isJump ? 1.02 : 0.68) * s;
    joints.torso.rotation.z = isJump ? -0.06 : 0.08;
    joints.legR.rotation.z = isJump ? -0.45 : -0.52;
    joints.kneeR.rotation.z = isJump ? 0.95 : 0.92;
    joints.legL.rotation.z = isJump ? 0.38 : 0.52;
    joints.kneeL.rotation.z = isJump ? -0.82 : -0.92;
    joints.armR.rotation.z = isJump ? -0.95 : -0.35;
    joints.elbowR.rotation.z = -0.68;
    joints.armL.rotation.z = isJump ? 0.95 : 0.35;
    joints.elbowL.rotation.z = 0.68;
  } else if (pose === "shock" || pose === "recoil") {
    joints.hips.position.y = 0.85 * s;
    joints.torso.rotation.z = -0.05;
    joints.head.rotation.z = 0.06;
    joints.armL.rotation.z = 0.62;
    joints.elbowL.rotation.z = 0.72;
    joints.armR.rotation.z = -0.62;
    joints.elbowR.rotation.z = -0.72;
    joints.legR.rotation.z = -0.14;
    joints.kneeR.rotation.z = 0.24;
    joints.legL.rotation.z = 0.14;
    joints.kneeL.rotation.z = -0.24;
  } else if (pose === "wince" || pose === "burn") {
    joints.hips.position.y = 0.79 * s;
    joints.torso.rotation.z = 0.06;
    joints.head.rotation.z = -0.10;
    joints.armR.rotation.z = -0.75;
    joints.elbowR.rotation.z = -1.05;
    joints.armL.rotation.z = 0.35;
    joints.elbowL.rotation.z = 0.55;
    joints.legR.rotation.z = -0.16;
    joints.kneeR.rotation.z = 0.28;
    joints.legL.rotation.z = 0.16;
    joints.kneeL.rotation.z = -0.28;
  } else if (pose === "punch" || pose === "strike") {
    const snap = Math.sin(Math.min(1, t) * Math.PI);
    joints.torso.rotation.z = -0.12 * snap;
    joints.armR.rotation.z = -1.45 * snap;
    joints.elbowR.rotation.z = -0.95 * (1 - snap);
    joints.armL.rotation.z = 0.45 * snap;
    joints.elbowL.rotation.z = 0.85 * snap;
    joints.legR.rotation.z = -0.26 * snap;
    joints.kneeR.rotation.z = 0.38 * snap;
    joints.legL.rotation.z = 0.22 * snap;
    joints.kneeL.rotation.z = -0.22 * snap;
    joints.head.rotation.z = 0.06 * snap;
  } else if (pose === "power_point" || pose === "cast" || pose === "wake_orb") {
    joints.hips.position.y = 0.81 * s;
    joints.torso.rotation.z = -0.05;
    joints.head.rotation.z = 0.04;
    joints.armR.rotation.z = -1.18 + Math.sin(t * 3.0) * 0.04;
    joints.elbowR.rotation.z = -0.18 + Math.sin(t * 4.5) * 0.03;
    joints.armL.rotation.z = 0.36;
    joints.elbowL.rotation.z = 0.68 + Math.sin(t * 3.5) * 0.04;
    joints.legR.rotation.z = -0.22;
    joints.kneeR.rotation.z = 0.32;
    joints.legL.rotation.z = 0.20;
    joints.kneeL.rotation.z = -0.26;
  } else if (pose === "power_aura" || pose === "power_reveal" || pose === "transform") {
    const pulse = Math.sin(t * 6.0) * 0.03;
    joints.hips.position.y = 0.84 * s + pulse * s;
    joints.armL.rotation.z = 0.48 + pulse;
    joints.elbowL.rotation.z = 0.52;
    joints.armR.rotation.z = -0.48 - pulse;
    joints.elbowR.rotation.z = -0.52;
    joints.legR.rotation.z = -0.18;
    joints.kneeR.rotation.z = 0.24;
    joints.legL.rotation.z = 0.18;
    joints.kneeL.rotation.z = -0.24;
    joints.head.rotation.z = Math.sin(t * 3.5) * 0.05;
  } else if (pose === "sword_guard" || pose === "combat") {
    joints.hips.position.y = 0.78 * s;
    joints.torso.rotation.z = -0.07;
    joints.armR.rotation.z = -0.78;
    joints.elbowR.rotation.z = -0.58;
    joints.armL.rotation.z = 0.46;
    joints.elbowL.rotation.z = 0.68;
    joints.legL.rotation.z = 0.22;
    joints.kneeL.rotation.z = -0.34;
    joints.legR.rotation.z = -0.24;
    joints.kneeR.rotation.z = 0.36;
  } else if (pose === "slump" || pose === "tired") {
    joints.hips.position.y = 0.79 * s;
    joints.torso.rotation.z = 0.04;
    joints.head.rotation.z = -0.12;
    joints.armL.rotation.z = 0.14;
    joints.elbowL.rotation.z = 0.22;
    joints.armR.rotation.z = -0.14;
    joints.elbowR.rotation.z = -0.22;
    joints.legR.rotation.z = -0.08;
    joints.kneeR.rotation.z = 0.14;
    joints.legL.rotation.z = 0.08;
    joints.kneeL.rotation.z = -0.14;
  }
}

export const DEFAULT_SVG_LAYER_SPECS: SVGLayerSpec[] = [
  { id: "cloak_back", parent: "torso", zOrder: -4 },
  { id: "hair_back", parent: "head", zOrder: -3 },
  // Unbroken smooth GPU-bendable limbs (primary standard: bends smoothly at elbows & knees without cutting!)
  { id: "leg_R", parent: "legR", zOrder: -2 },
  { id: "leg_L", parent: "legL", zOrder: -2 },
  { id: "legs", parent: "hips", zOrder: -2 },
  { id: "arm_R", parent: "armR", zOrder: -1 },
  { id: "arm_L", parent: "armL", zOrder: -1 },
  // Optional 2-piece legacy aliases (supported if a hand-authored SVG splits limbs)
  { id: "thigh_R", parent: "legR", zOrder: -2 },
  { id: "shin_R", parent: "kneeR", zOrder: -1.5 },
  { id: "thigh_L", parent: "legL", zOrder: -2 },
  { id: "shin_L", parent: "kneeL", zOrder: -1.5 },
  { id: "upper_arm_R", parent: "armR", zOrder: -1.5 },
  { id: "forearm_R", parent: "elbowR", zOrder: -1 },
  { id: "upper_arm_L", parent: "armL", zOrder: -1.5 },
  { id: "forearm_L", parent: "elbowL", zOrder: -1 },
  { id: "torso", parent: "torso", zOrder: 0 },
  { id: "hand_R", parent: "handR", zOrder: 1 },
  { id: "hand_L", parent: "handL", zOrder: 1 },
  { id: "head", parent: "head", zOrder: 3 },
  { id: "face_neutral", parent: "head", zOrder: 4, expr: "neutral" },
  { id: "face_smirk", parent: "head", zOrder: 4, expr: "smirk" },
  { id: "face_grin", parent: "head", zOrder: 4, expr: "grin" },
  { id: "face_serious", parent: "head", zOrder: 4, expr: "serious" },
  { id: "face_intense", parent: "head", zOrder: 4, expr: "intense" },
  { id: "face_shout", parent: "head", zOrder: 4, expr: "shout" },
  { id: "face_shock", parent: "head", zOrder: 4, expr: "shock" },
  { id: "face_wince", parent: "head", zOrder: 4, expr: "wince" },
  { id: "face_smug_closed", parent: "head", zOrder: 4, expr: "smug_closed" },
  { id: "hair_front", parent: "head", zOrder: 5 },
];

export type LoadSVGPuppetOpts = {
  heightM?: number;
  layerSpecs?: SVGLayerSpec[];
  pxWidth?: number;
  pxHeight?: number;
  defaultExpr?: PuppetExpr;
  defaultForm?: string;
  /** Live code-driven Canvas2D facial expression engine (auto-enabled when SVG has `data-code-face="1"`). */
  codeFace?: CodeFaceOptions;
};

/**
 * Draw crisp Mahoraga stickman-cartoon bold-ink facial features & live animated expressions purely in Canvas2D code!
 * Zero extra AI image generations required: supports all 9 expressions, natural auto-blink, live lip-sync (`talk`),
 * comic sweat drops, and animated power-eye effects (`"dark_determination"` cyan eye flames or `"glow"`).
 */
export function drawProceduralFaceCanvas(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  expr: PuppetExpr,
  opts: {
    eyeColor: string;
    powerEyeColor: string;
    inkColor: string;
    powerEffect: CodeFacePowerEffect;
    t: number;
    blink: boolean;
    talkOpen: number; // 0 = closed, 0.5 = mid, 1.0 = wide open
    padScale: number;
    drawExtra?: CodeFaceOptions["drawExtra"];
  }
): void {
  ctx.clearRect(0, 0, w, h);
  const { eyeColor, powerEyeColor, inkColor: ink, powerEffect, t, blink, talkOpen, padScale } = opts;

  // Inner calibrated face box centered inside padded canvas (padding gives room for tall eye flames & sweat drops!)
  const fw = w / padScale;
  const fh = h / padScale;
  const fx0 = (w - fw) * 0.5;
  const fy0 = (h - fh) * 0.5;
  const cx = w * 0.5;

  const eyeY = fy0 + fh * 0.35;
  const eyeOff = fw * 0.235;
  const noseY = fy0 + fh * 0.50;
  const mouthY = fy0 + fh * 0.695;
  const inkW = Math.max(4.5, fw * 0.036);

  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  const isShock = expr === "shock";
  const isDeadpan = expr === "deadpan";
  const isIntense = expr === "intense";
  const isShout = expr === "shout";
  const isSerious = expr === "serious";
  const isWince = expr === "wince";
  const isSmug = expr === "smug_closed";
  const isSmirk = expr === "smirk";
  const isGrin = expr === "grin";
  const isPower = isIntense || isShout;

  // Dramatic Saitama-style Serious Series brow-shadow & manga hatch lines behind eyes!
  if ((isIntense || isSerious) && powerEffect === "serious_shadow") {
    ctx.save();
    const grad = ctx.createLinearGradient(0, fy0 - fh * 0.08, 0, eyeY + fh * 0.14);
    grad.addColorStop(0, "rgba(18, 16, 26, 0.72)");
    grad.addColorStop(0.62, "rgba(18, 16, 26, 0.42)");
    grad.addColorStop(1, "rgba(18, 16, 26, 0.0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.roundRect(fx0 + fw * 0.06, fy0 - fh * 0.02, fw * 0.88, fh * 0.46, fw * 0.12);
    ctx.fill();
    // Crisp vertical manga intensity hatch strokes across forehead shadow
    ctx.strokeStyle = "rgba(17, 16, 24, 0.55)";
    ctx.lineWidth = Math.max(2.2, inkW * 0.36);
    for (let i = -5; i <= 5; i++) {
      const hx = cx + i * fw * 0.072;
      ctx.beginPath();
      ctx.moveTo(hx, fy0 + fh * 0.01);
      ctx.lineTo(hx, eyeY - fh * 0.05 + (Math.abs(i) % 2) * fh * 0.04);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 1. EYES (thick uniform black ink matching Mahoraga stickman style!)
  for (const side of [-1, 1] as const) {
    const ex = cx + side * eyeOff;
    ctx.save();
    ctx.translate(ex, eyeY);

    if (isDeadpan) {
      // Iconic Saitama "OK." deadpan minimalist wide ovals + tiny blank center dots!
      const rx = fw * 0.105;
      const ry = fh * 0.068;
      ctx.fillStyle = "#ffffff";
      ctx.strokeStyle = ink;
      ctx.lineWidth = inkW * 0.78;
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = ink;
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(3.5, fw * 0.024), 0, Math.PI * 2);
      ctx.fill();
    } else if (isWince) {
      // Squeezed > < anime wince eyes
      ctx.strokeStyle = ink;
      ctx.lineWidth = inkW * 1.15;
      ctx.beginPath();
      ctx.moveTo(-side * fw * 0.13, -fh * 0.08);
      ctx.lineTo(side * fw * 0.06, 0);
      ctx.lineTo(-side * fw * 0.13, fh * 0.08);
      ctx.stroke();
    } else if (isSmug) {
      // Curved smug / happy closed arc eyes
      ctx.strokeStyle = ink;
      ctx.lineWidth = inkW * 1.15;
      ctx.beginPath();
      ctx.arc(0, fh * 0.03, fw * 0.11, Math.PI * 1.12, Math.PI * 1.88);
      ctx.stroke();
    } else if (blink && !isShock) {
      // Natural crisp anime blink line
      ctx.strokeStyle = ink;
      ctx.lineWidth = inkW * 1.15;
      ctx.beginPath();
      ctx.moveTo(-fw * 0.125, fh * 0.01);
      ctx.quadraticCurveTo(0, fh * 0.05, fw * 0.125, fh * 0.01);
      ctx.stroke();
    } else if (isShock) {
      // Huge wide cartoon circular shock eyes with tiny pinned pupils!
      const r = fw * 0.138;
      ctx.fillStyle = "#ffffff";
      ctx.strokeStyle = ink;
      ctx.lineWidth = inkW;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Tiny terrified pinned iris + black dot pupil
      const jitterX = Math.sin(t * 28 + side) * fw * 0.008;
      const jitterY = Math.cos(t * 24 - side) * fh * 0.008;
      ctx.fillStyle = eyeColor;
      ctx.beginPath();
      ctx.arc(jitterX, jitterY, r * 0.34, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = ink;
      ctx.beginPath();
      ctx.arc(jitterX, jitterY, r * 0.18, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(jitterX - r * 0.11, jitterY - r * 0.11, r * 0.09, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Classic Mahoraga bold-ink almond anime eyes!
      const rx = fw * 0.125;
      const ry = isSerious || isIntense ? fh * 0.088 : fh * 0.102;
      const flatTop = isSerious || isIntense || isSmirk ? -ry * 0.72 : -ry;

      // Sclera fill
      ctx.fillStyle = isIntense && powerEffect === "dark_determination" ? "#eaffff" : "#ffffff";
      ctx.beginPath();
      ctx.moveTo(-rx, -ry * 0.15);
      ctx.quadraticCurveTo(0, flatTop - ry * 0.35, rx, -ry * 0.15);
      ctx.quadraticCurveTo(rx * 0.92, ry * 0.95, 0, ry * 0.92);
      ctx.quadraticCurveTo(-rx * 0.92, ry * 0.95, -rx, -ry * 0.15);
      ctx.closePath();
      ctx.fill();

      // Clip iris inside eye shape
      ctx.save();
      ctx.clip();
      const gazeX = Math.sin(t * 1.1) * fw * 0.015;
      const activeIris = isPower && powerEffect !== "none" ? powerEyeColor : eyeColor;
      const irisR = Math.min(rx, ry) * (isPower ? 0.76 : 0.74);

      if (isPower && powerEffect !== "none") {
        const g = ctx.createRadialGradient(gazeX, 0, irisR * 0.15, gazeX, 0, irisR * 1.45);
        g.addColorStop(0, "#ffffff");
        g.addColorStop(0.42, activeIris);
        g.addColorStop(1, "rgba(0, 210, 255, 0.15)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(gazeX, 0, irisR * 1.4, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = activeIris;
        ctx.beginPath();
        ctx.arc(gazeX, ry * 0.05, irisR, 0, Math.PI * 2);
        ctx.fill();
      }

      // Crisp black pupil + bright anime catchlight
      ctx.fillStyle = isIntense && powerEffect === "dark_determination" ? "#0b4f6c" : ink;
      ctx.beginPath();
      ctx.arc(gazeX, ry * 0.05, irisR * (isPower ? 0.34 : 0.45), 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(gazeX - irisR * 0.38, -irisR * 0.32, irisR * 0.28, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Bold black upper & lower eyelid ink outline
      ctx.strokeStyle = ink;
      ctx.lineWidth = inkW * 0.95;
      ctx.beginPath();
      ctx.moveTo(-rx, -ry * 0.15);
      ctx.quadraticCurveTo(0, flatTop - ry * 0.35, rx, -ry * 0.15);
      ctx.quadraticCurveTo(rx * 0.92, ry * 0.95, 0, ry * 0.92);
      ctx.quadraticCurveTo(-rx * 0.92, ry * 0.95, -rx, -ry * 0.15);
      ctx.closePath();
      ctx.stroke();

      // Extra-bold Mahoraga top lash bar
      ctx.lineWidth = inkW * 1.35;
      ctx.beginPath();
      ctx.moveTo(-rx * 1.04, -ry * 0.18);
      ctx.quadraticCurveTo(0, flatTop - ry * 0.42, rx * 1.04, -ry * 0.18);
      ctx.stroke();
    }

    // 2. LIVE ANIMATED DARK DETERMINATION CYAN EYE FLAMES (pure Canvas2D — zero generated art!)
    if (isIntense && powerEffect === "dark_determination") {
      const f1 = Math.sin(t * 16.0 + side * 1.7);
      const f2 = Math.cos(t * 21.0 - side * 2.1);
      const flameH = fh * (0.48 + 0.07 * f1);
      const flameW = fw * 0.145;
      const lean = side * fw * (0.07 + 0.025 * f2);

      ctx.save();
      // Outer cyan aura glow
      ctx.shadowColor = powerEyeColor;
      ctx.shadowBlur = fw * 0.09;
      ctx.fillStyle = powerEyeColor;
      ctx.beginPath();
      ctx.moveTo(-flameW * 0.95, fh * 0.03);
      ctx.quadraticCurveTo(-flameW * 1.05 + lean * 0.3, -flameH * 0.42, lean * 0.45 - side * flameW * 0.12, -flameH);
      ctx.quadraticCurveTo(flameW * 0.55 + lean * 0.75, -flameH * 0.62, flameW * 0.98 + lean * 0.35, -flameH * 0.25);
      ctx.quadraticCurveTo(flameW * 0.85, fh * 0.08, 0, fh * 0.08);
      ctx.closePath();
      ctx.fill();

      // Secondary flickering side flame wisp
      ctx.beginPath();
      ctx.moveTo(side * flameW * 0.35, -fh * 0.02);
      ctx.quadraticCurveTo(side * flameW * 1.15, -flameH * 0.38, side * flameW * (1.28 + 0.18 * f2), -flameH * 0.72);
      ctx.quadraticCurveTo(side * flameW * 0.55, -flameH * 0.48, side * flameW * 0.15, -fh * 0.05);
      ctx.closePath();
      ctx.fill();

      // Crisp bright white-cyan inner flame core
      ctx.shadowBlur = 0;
      ctx.fillStyle = "#e6ffff";
      ctx.beginPath();
      ctx.moveTo(-flameW * 0.46, fh * 0.02);
      ctx.quadraticCurveTo(-flameW * 0.35 + lean * 0.25, -flameH * 0.32, lean * 0.38, -flameH * 0.68);
      ctx.quadraticCurveTo(flameW * 0.48 + lean * 0.35, -flameH * 0.28, flameW * 0.46, fh * 0.02);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // 3. EYEBROWS (crisp thick bold-ink geometry!)
    ctx.strokeStyle = ink;
    ctx.lineWidth = isDeadpan ? inkW * 0.65 : inkW * 1.25;
    const browBaseY = isShock ? -fh * 0.215 : isDeadpan ? -fh * 0.145 : -fh * 0.145;
    const bx = isDeadpan ? fw * 0.105 : fw * 0.145;
    let innerDY = 0;
    let outerDY = 0;
    if (isDeadpan) {
      innerDY = -fh * 0.012;
      outerDY = fh * 0.010;
    } else if (isIntense || isShout) {
      innerDY = fh * 0.058;
      outerDY = -fh * 0.042;
    } else if (isSerious) {
      innerDY = fh * 0.036;
      outerDY = -fh * 0.022;
    } else if (isShock) {
      innerDY = -fh * 0.030;
      outerDY = fh * 0.022;
    } else if (isSmirk) {
      innerDY = side < 0 ? fh * 0.015 : -fh * 0.028;
      outerDY = side < 0 ? -fh * 0.018 : fh * 0.015;
    } else {
      innerDY = fh * 0.014;
      outerDY = -fh * 0.010;
    }
    ctx.beginPath();
    ctx.moveTo(-side * bx, browBaseY + innerDY);
    ctx.quadraticCurveTo(0, browBaseY + (innerDY + outerDY) * 0.35 - (isShock ? fh * 0.025 : 0), side * bx, browBaseY + outerDY);
    ctx.stroke();

    ctx.restore();
  }

  // 4. ANIME COMIC SWEAT DROP ON SHOCK
  if (isShock) {
    const dropX = cx + fw * 0.36;
    const dropY = fy0 + fh * 0.22 + ((t * 18) % 6);
    const dr = fw * 0.048;
    ctx.fillStyle = "#8ce4ff";
    ctx.strokeStyle = ink;
    ctx.lineWidth = inkW * 0.72;
    ctx.beginPath();
    ctx.moveTo(dropX, dropY - dr * 1.7);
    ctx.quadraticCurveTo(dropX + dr * 1.1, dropY, dropX, dropY + dr);
    ctx.quadraticCurveTo(dropX - dr * 1.1, dropY, dropX, dropY - dr * 1.7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // 5. NOSE (clean crisp Mahoraga L-tick!)
  ctx.strokeStyle = ink;
  ctx.lineWidth = inkW * 0.85;
  ctx.beginPath();
  ctx.moveTo(cx + fw * 0.008, noseY - fh * 0.055);
  ctx.lineTo(cx - fw * 0.028, noseY + fh * 0.038);
  ctx.lineTo(cx + fw * 0.024, noseY + fh * 0.052);
  ctx.stroke();

  // 6. MOUTH (all 9 expressions + live talking lip-sync!)
  ctx.strokeStyle = ink;
  ctx.lineWidth = inkW * 1.05;
  if (isShock) {
    // Wide shocked cartoon O-mouth with dark interior & pink tongue
    const mrX = fw * 0.115;
    const mrY = fh * 0.115;
    ctx.fillStyle = "#5c1422";
    ctx.beginPath();
    ctx.ellipse(cx, mouthY + fh * 0.02, mrX, mrY, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.save();
    ctx.clip();
    // Upper white teeth bar
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(cx - mrX, mouthY - mrY + fh * 0.01, mrX * 2, mrY * 0.42);
    // Pink tongue
    ctx.fillStyle = "#d95b6e";
    ctx.beginPath();
    ctx.ellipse(cx, mouthY + mrY * 0.82, mrX * 0.78, mrY * 0.48, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = ink;
    ctx.lineWidth = inkW;
    ctx.beginPath();
    ctx.ellipse(cx, mouthY + fh * 0.02, mrX, mrY, 0, 0, Math.PI * 2);
    ctx.stroke();
  } else if (isShout || talkOpen > 0.25) {
    // Roaring shout OR live animated talking lip-sync mouth!
    const openAmt = isShout ? 1.0 : talkOpen;
    const mw = fw * (0.14 + 0.12 * openAmt);
    const mh = fh * (0.045 + 0.115 * openAmt);
    ctx.fillStyle = "#6e1728";
    ctx.beginPath();
    ctx.roundRect(cx - mw, mouthY - mh * 0.45, mw * 2, mh * 1.25, mh * 0.45);
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(cx - mw, mouthY - mh * 0.45, mw * 2, mh * 0.34);
    ctx.fillStyle = "#e06276";
    ctx.beginPath();
    ctx.ellipse(cx, mouthY + mh * 0.65, mw * 0.7, mh * 0.42, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = ink;
    ctx.lineWidth = inkW;
    ctx.beginPath();
    ctx.roundRect(cx - mw, mouthY - mh * 0.45, mw * 2, mh * 1.25, mh * 0.45);
    ctx.stroke();
  } else if (isIntense) {
    // Fierce gritted white teeth (JoJo Dark Determination snarl!)
    const mw = fw * 0.17;
    const mh = fh * 0.088;
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.moveTo(cx - mw, mouthY + mh * 0.28);
    ctx.quadraticCurveTo(cx - mw * 0.2, mouthY - mh * 0.55, cx + mw, mouthY - mh * 0.38);
    ctx.quadraticCurveTo(cx + mw * 1.05, mouthY + mh * 0.55, cx + mw * 0.85, mouthY + mh * 0.68);
    ctx.quadraticCurveTo(cx, mouthY + mh * 0.82, cx - mw, mouthY + mh * 0.55);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Crisp tooth bite seam line
    ctx.lineWidth = inkW * 0.65;
    ctx.beginPath();
    ctx.moveTo(cx - mw * 0.9, mouthY + mh * 0.22);
    ctx.quadraticCurveTo(cx, mouthY + mh * 0.08, cx + mw * 0.92, mouthY + mh * 0.14);
    ctx.stroke();
  } else if (isGrin) {
    const mw = fw * 0.175;
    const mh = fh * 0.10;
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.moveTo(cx - mw, mouthY - mh * 0.15);
    ctx.quadraticCurveTo(cx, mouthY + mh * 1.25, cx + mw, mouthY - mh * 0.25);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (isSmirk || isSmug) {
    ctx.beginPath();
    ctx.moveTo(cx - fw * 0.11, mouthY + fh * 0.015);
    ctx.quadraticCurveTo(cx + fw * 0.03, mouthY + fh * 0.045, cx + fw * 0.145, mouthY - fh * 0.045);
    ctx.stroke();
  } else if (isWince) {
    ctx.beginPath();
    ctx.moveTo(cx - fw * 0.13, mouthY + fh * 0.035);
    ctx.quadraticCurveTo(cx - fw * 0.04, mouthY - fh * 0.03, cx, mouthY + fh * 0.018);
    ctx.quadraticCurveTo(cx + fw * 0.04, mouthY + fh * 0.055, cx + fw * 0.13, mouthY - fh * 0.015);
    ctx.stroke();
  } else {
    // Calm resolute straight line (exact Mahoraga / Johnny neutral mouth!)
    ctx.beginPath();
    ctx.moveTo(cx - fw * 0.125, mouthY);
    ctx.lineTo(cx + fw * 0.125, mouthY);
    ctx.stroke();
  }

  opts.drawExtra?.(ctx, w, h, expr, t);
}

/**
 * Load a **Voidmetric `forge-puppet-svg`** OR **Google Flow — Nano Banana 3 SVG Editor** layered `.svg` file
 * into an articulated 2.5D Three.js puppet.
 * Automatically activates the live code-driven Canvas2D face engine when `<g id="head" data-code-face="1">` is present!
 * Call inside outer Remotion `delayRender()` BEFORE mounting `<ThreeCanvas>` so frame 0 renders crisply!
 */
export async function loadLayeredSVGPuppet(
  svgUrlOrMarkup: string,
  opts: LoadSVGPuppetOpts = {}
): Promise<AnimePuppet2D> {
  const heightM = opts.heightM ?? 1.74;
  const svgText = svgUrlOrMarkup.trim().startsWith("<")
    ? svgUrlOrMarkup
    : await (await fetch(svgUrlOrMarkup)).text();

  const specs = opts.layerSpecs ?? DEFAULT_SVG_LAYER_SPECS;
  const parsed = parseLayeredSVG(svgText);
  const aspect = parsed.viewBox.width / Math.max(1, parsed.viewBox.height);
  const cardH = heightM;
  const cardW = heightM * aspect;
  const pxH = opts.pxHeight ?? 1600;
  const pxW = opts.pxWidth ?? Math.max(256, Math.round(pxH * aspect));

  const { root, joints } = createPuppetJoints2D(heightM);

  // Calibrate joint positions directly from exact pixel pivots (`data-pivot-x/y`, `data-hand-x/y`) when embedded by `forge-puppet-svg`!
  const svgToRoot = (pt: [number, number]): [number, number] => [
    (pt[0] - 0.5) * cardW,
    (1.0 - pt[1]) * cardH,
  ];
  if (parsed.pivots.torso) {
    const [hx, hy] = svgToRoot(parsed.pivots.torso);
    joints.hips.position.set(hx, hy, 0);
    joints.torso.position.set(0, 0, 0);
  }
  const hipX = joints.hips.position.x;
  const hipY = joints.hips.position.y;
  const torsoY = joints.torso.position.y;
  if (parsed.pivots.head) {
    const [nx, ny] = svgToRoot(parsed.pivots.head);
    joints.head.position.set(nx - hipX, ny - hipY - torsoY, 0.012);
    joints.backSocket.position.set(nx - hipX, ny - hipY - torsoY + 0.14 * (heightM / 1.74), -0.065);
  }
  const shRPiv = parsed.pivots.upper_arm_R ?? parsed.pivots.arm_R;
  if (shRPiv) {
    const [sx, sy] = svgToRoot(shRPiv);
    joints.shoulderR.position.set(sx - hipX, sy - hipY - torsoY, -0.008);
    const elRPiv = parsed.elbows.arm_R ?? parsed.pivots.forearm_R;
    const hRPiv = parsed.pivots.hand_R ?? parsed.hands.forearm_R ?? parsed.hands.arm_R;
    if (elRPiv) {
      const [ex, ey] = svgToRoot(elRPiv);
      joints.elbowR.position.set(ex - sx, ey - sy, 0.002);
      if (hRPiv) {
        const [hx, hy] = svgToRoot(hRPiv);
        joints.handR.root.position.set(hx - ex, hy - ey, 0.022);
      }
    } else if (hRPiv) {
      joints.elbowR.position.set(0, 0, 0.002);
      const [hx, hy] = svgToRoot(hRPiv);
      joints.handR.root.position.set(hx - sx, hy - sy, 0.022);
    }
  }
  const shLPiv = parsed.pivots.upper_arm_L ?? parsed.pivots.arm_L;
  if (shLPiv) {
    const [sx, sy] = svgToRoot(shLPiv);
    joints.shoulderL.position.set(sx - hipX, sy - hipY - torsoY, -0.008);
    const elLPiv = parsed.elbows.arm_L ?? parsed.pivots.forearm_L;
    const hLPiv = parsed.pivots.hand_L ?? parsed.hands.forearm_L ?? parsed.hands.arm_L;
    if (elLPiv) {
      const [ex, ey] = svgToRoot(elLPiv);
      joints.elbowL.position.set(ex - sx, ey - sy, 0.002);
      if (hLPiv) {
        const [hx, hy] = svgToRoot(hLPiv);
        joints.handL.root.position.set(hx - ex, hy - ey, 0.022);
      }
    } else if (hLPiv) {
      joints.elbowL.position.set(0, 0, 0.002);
      const [hx, hy] = svgToRoot(hLPiv);
      joints.handL.root.position.set(hx - sx, hy - sy, 0.022);
    }
  }
  const legRPiv = parsed.pivots.thigh_R ?? parsed.pivots.leg_R;
  if (legRPiv) {
    const [lx, ly] = svgToRoot(legRPiv);
    joints.legR.position.set(lx - hipX, ly - hipY, -0.006);
    const knRPiv = parsed.knees.leg_R ?? parsed.pivots.shin_R;
    if (knRPiv) {
      const [kx, ky] = svgToRoot(knRPiv);
      joints.kneeR.position.set(kx - lx, ky - ly, 0.002);
    }
  }
  const legLPiv = parsed.pivots.thigh_L ?? parsed.pivots.leg_L;
  if (legLPiv) {
    const [lx, ly] = svgToRoot(legLPiv);
    joints.legL.position.set(lx - hipX, ly - hipY, -0.006);
    const knLPiv = parsed.knees.leg_L ?? parsed.pivots.shin_L;
    if (knLPiv) {
      const [kx, ky] = svgToRoot(knLPiv);
      joints.kneeL.position.set(kx - lx, ky - ly, 0.002);
    }
  }
  const baseHipsY = joints.hips.position.y;

  const sharedState = {
    uSaturation: { value: 1.0 },
    uTint: { value: new THREE.Color("#ffffff") },
    uOpacity: { value: 1.0 },
  };
  const disposables: Array<{ dispose: () => void }> = [];
  const exprMeshes = new Map<PuppetExpr, THREE.Mesh[]>();
  const fullHeadSet = new Set(parsed.fullHeadLayers);
  const baseHeadMeshes: THREE.Mesh[] = [];
  const formMeshes = new Map<string, THREE.Mesh[]>();
  const specMap = new Map(specs.map((sp) => [sp.id, sp]));

  const resolveParent = (key: PuppetJointKey): THREE.Object3D => {
    if (key === "root") return root;
    if (key === "handL") return joints.handL.root;
    if (key === "handR") return joints.handR.root;
    return joints[key];
  };

  const entries: Array<[string, string]> =
    parsed.layerIds.length > 0
      ? parsed.layerIds.map((id) => [id, parsed.layers[id]])
      : [["torso", svgText]];

  // Map unbroken GPU-bendable limb layers to their bend joint + exact SVG bend origin & distal tip!
  const svgToMeshLocal = (pt: [number, number]): THREE.Vector2 =>
    new THREE.Vector2((pt[0] - 0.5) * cardW, (0.5 - pt[1]) * cardH);

  const bendSpecs: Record<
    string,
    { prox: [number, number]; origin: [number, number]; tip: [number, number]; joint: THREE.Group }
  > = {};
  if (parsed.elbows.arm_R) {
    bendSpecs.arm_R = {
      prox: parsed.pivots.arm_R ?? [parsed.elbows.arm_R[0] + 0.12, parsed.elbows.arm_R[1] - 0.12],
      origin: parsed.elbows.arm_R,
      tip: parsed.pivots.hand_R ?? parsed.hands.arm_R ?? [parsed.elbows.arm_R[0] - 0.06, parsed.elbows.arm_R[1] + 0.14],
      joint: joints.elbowR,
    };
  }
  if (parsed.elbows.arm_L) {
    bendSpecs.arm_L = {
      prox: parsed.pivots.arm_L ?? [parsed.elbows.arm_L[0] - 0.12, parsed.elbows.arm_L[1] - 0.12],
      origin: parsed.elbows.arm_L,
      tip: parsed.pivots.hand_L ?? parsed.hands.arm_L ?? [parsed.elbows.arm_L[0] + 0.06, parsed.elbows.arm_L[1] + 0.14],
      joint: joints.elbowL,
    };
  }
  if (parsed.knees.leg_R) {
    bendSpecs.leg_R = {
      prox: parsed.pivots.leg_R ?? [parsed.knees.leg_R[0], Math.max(0.45, parsed.knees.leg_R[1] - 0.17)],
      origin: parsed.knees.leg_R,
      tip: parsed.feet.leg_R ?? [parsed.knees.leg_R[0], Math.min(0.99, parsed.knees.leg_R[1] + 0.19)],
      joint: joints.kneeR,
    };
  }
  if (parsed.knees.leg_L) {
    bendSpecs.leg_L = {
      prox: parsed.pivots.leg_L ?? [parsed.knees.leg_L[0], Math.max(0.45, parsed.knees.leg_L[1] - 0.17)],
      origin: parsed.knees.leg_L,
      tip: parsed.feet.leg_L ?? [parsed.knees.leg_L[0], Math.min(0.99, parsed.knees.leg_L[1] + 0.19)],
      joint: joints.kneeL,
    };
  }

  root.updateMatrixWorld(true);
  for (const [id, markup] of entries) {
    const spec: SVGLayerSpec = specMap.get(id) ?? {
      id,
      parent: id.startsWith("head") || id.startsWith("face") || id.startsWith("hair")
        ? "head"
        : id.startsWith("arm_L") ? "armL"
        : id.startsWith("arm_R") ? "armR"
        : id.startsWith("leg") ? "hips"
        : "torso",
      zOrder: 0,
    };
    const tex = await rasterizeSVGToTexture(markup, pxW, pxH);
    const mat = makePuppetCardMat(tex, sharedState);
    const bend = bendSpecs[id];
    const geo = bend
      ? new THREE.PlaneGeometry(cardW, cardH, 32, 64)
      : new THREE.PlaneGeometry(cardW, cardH);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = `svg_layer_${id}`;
    mesh.layers.set(NOINK);

    if (bend) {
      const proxV = svgToMeshLocal(bend.prox);
      const originV = svgToMeshLocal(bend.origin);
      const tipV = svgToMeshLocal(bend.tip);
      const proxVec = originV.clone().sub(proxV);
      const distVec = tipV.clone().sub(originV);
      const segLen = Math.max(0.08, Math.min(proxVec.length(), distVec.length()));
      // Exact bisector axis right at the joint so the bend cross-section stays orthogonal to the sleeve ink borders!
      const axisV = proxVec.clone().normalize().add(distVec.clone().normalize());
      if (axisV.lengthSq() < 1e-4) axisV.copy(distVec);
      axisV.normalize();
      mat.uniforms.uBendEnabled.value = 1.0;
      (mat.uniforms.uBendOrigin.value as THREE.Vector2).copy(originV);
      (mat.uniforms.uBendAxis.value as THREE.Vector2).copy(axisV);
      mat.uniforms.uBendRadius.value = Math.min(0.082 * (heightM / 1.74), segLen * 0.30);
      mesh.frustumCulled = false;
      const bendJoint = bend.joint;
      mesh.onBeforeRender = () => {
        mat.uniforms.uBendAngle.value = bendJoint.rotation.z;
      };
    }

    const parentObj = resolveParent(spec.parent);
    const worldJointPos = new THREE.Vector3();
    parentObj.getWorldPosition(worldJointPos);
    mesh.position.set(-worldJointPos.x, cardH * 0.5 - worldJointPos.y, spec.zOrder * 0.004);
    parentObj.add(mesh);

    disposables.push(tex, mat, geo);
    if (id === "head") baseHeadMeshes.push(mesh);
    if (spec.expr) {
      const list = exprMeshes.get(spec.expr) ?? [];
      list.push(mesh);
      exprMeshes.set(spec.expr, list);
    }
    if (spec.form) {
      const list = formMeshes.get(spec.form) ?? [];
      list.push(mesh);
      formMeshes.set(spec.form, list);
    }
  }

  // Mount live Code-Driven Canvas2D Face Overlay on `joints.head` when SVG has blanked faceplate metadata!
  const useCodeFace = opts.codeFace?.enabled ?? Boolean(parsed.faceMeta);
  let codeFaceCtx: CanvasRenderingContext2D | null = null;
  let codeFaceTex: THREE.CanvasTexture | null = null;
  let codeFaceLastKey = "";
  const codeFacePad = 1.65;
  const codeFaceEyeColor = opts.codeFace?.eyeColor ?? parsed.faceMeta?.eyeColor ?? "#2e88d6";
  const codeFacePowerColor = opts.codeFace?.powerEyeColor ?? "#38f2ff";
  const codeFaceInkColor = opts.codeFace?.inkColor ?? parsed.faceMeta?.inkColor ?? "#111018";
  const codeFacePowerFx: CodeFacePowerEffect = opts.codeFace?.powerEffect ?? "glow";

  if (useCodeFace && typeof document !== "undefined") {
    const fm: SVGCodeFaceMeta = parsed.faceMeta ?? {
      faceX: 0.5,
      faceY: 0.225,
      faceW: 0.24,
      faceH: 0.14,
      skinColor: "#f8cca4",
      eyeColor: codeFaceEyeColor,
      inkColor: codeFaceInkColor,
    };
    const cv = document.createElement("canvas");
    cv.width = 512;
    cv.height = 512;
    codeFaceCtx = cv.getContext("2d");
    codeFaceTex = new THREE.CanvasTexture(cv);
    codeFaceTex.colorSpace = THREE.SRGBColorSpace;
    codeFaceTex.anisotropy = 4;
    codeFaceTex.generateMipmaps = true;

    const faceMat = makePuppetCardMat(codeFaceTex, sharedState);
    faceMat.depthWrite = false;
    const planeW = fm.faceW * cardW * codeFacePad;
    const planeH = fm.faceH * cardH * codeFacePad;
    const faceGeo = new THREE.PlaneGeometry(planeW, planeH);
    const faceMesh = new THREE.Mesh(faceGeo, faceMat);
    faceMesh.name = "svg_code_face";
    faceMesh.layers.set(NOINK);
    faceMesh.renderOrder = 2;

    const [fxWorld, fyWorld] = svgToRoot([fm.faceX, fm.faceY]);
    const headWorld = new THREE.Vector3();
    joints.head.getWorldPosition(headWorld);
    faceMesh.position.set(fxWorld - headWorld.x, fyWorld - headWorld.y, 4.5 * 0.004);
    joints.head.add(faceMesh);
    disposables.push(codeFaceTex, faceMat, faceGeo);
  }

  let curExpr: PuppetExpr = opts.defaultExpr ?? "neutral";
  let curForm = opts.defaultForm ?? "base";

  const paintCodeFaceNow = (expr: PuppetExpr, t: number, talk: boolean, autoBlink: boolean) => {
    if (!codeFaceCtx || !codeFaceTex) return;
    const blink = autoBlink && t >= 0 && ((t * 1.0) % 4.1) > 3.96;
    const talkWave = talk ? Math.max(0, Math.sin(t * 24.0) * 0.65 + Math.cos(t * 15.0) * 0.35) : 0;
    const talkBucket = talk ? Math.round(talkWave * 4) : 0;
    const animBucket =
      expr === "intense" && codeFacePowerFx === "dark_determination"
        ? Math.floor(t * 15)
        : expr === "shock"
        ? Math.floor(t * 12)
        : Math.floor(t * 4);
    const key = `${expr}|${blink ? 1 : 0}|${talkBucket}|${animBucket}`;
    if (key === codeFaceLastKey) return;
    codeFaceLastKey = key;

    drawProceduralFaceCanvas(codeFaceCtx, 512, 512, expr, {
      eyeColor: codeFaceEyeColor,
      powerEyeColor: codeFacePowerColor,
      inkColor: codeFaceInkColor,
      powerEffect: codeFacePowerFx,
      t,
      blink,
      talkOpen: talkBucket / 4,
      padScale: codeFacePad,
      drawExtra: opts.codeFace?.drawExtra,
    });
    codeFaceTex.needsUpdate = true;
  };

  const syncVisibility = () => {
    let activeFullHead = false;
    for (const [ex, list] of exprMeshes.entries()) {
      const show = ex === curExpr;
      for (const m of list) {
        m.visible = show;
        if (show && fullHeadSet.has(m.name.replace(/^svg_layer_/, ""))) {
          activeFullHead = true;
        }
      }
    }
    for (const hm of baseHeadMeshes) {
      hm.visible = !activeFullHead;
    }
    if (formMeshes.size > 0) {
      for (const [fm, list] of formMeshes.entries()) {
        for (const m of list) m.visible = fm === curForm;
      }
    }
  };
  syncVisibility();
  paintCodeFaceNow(curExpr, 0, false, false);

  const tmpCamPos = new THREE.Vector3();
  const tmpSelfPos = new THREE.Vector3();

  return {
    root,
    joints,
    heightM,
    setPose(pose, t, poseOpts) {
      const effectiveT = poseOpts?.stepFps ? Math.floor(t * poseOpts.stepFps) / poseOpts.stepFps : t;
      applyPuppetPose2D(joints, heightM, pose, effectiveT);
      // Preserve custom SVG pixel-calibrated hips height offset cleanly!
      joints.hips.position.y += baseHipsY - 0.84 * (heightM / 1.74);
    },
    setExpr(expr, t = 0, talk = false, autoBlink = true) {
      const key = (expr === "pain" ? "wince" : expr === "snarl" ? "intense" : expr) as PuppetExpr;
      if (useCodeFace) {
        curExpr = key;
        paintCodeFaceNow(curExpr, t, talk, autoBlink);
      } else {
        curExpr = exprMeshes.has(key) ? key : "neutral";
        syncVisibility();
      }
    },
    setForm(form) {
      curForm = form;
      syncVisibility();
    },
    setSaturation(sat) {
      sharedState.uSaturation.value = Math.max(0, Math.min(1.5, sat));
    },
    setTint(hex) {
      sharedState.uTint.value.set(hex);
    },
    setFlipX(flipped) {
      const ax = Math.abs(root.scale.x || 1);
      root.scale.x = flipped ? -ax : ax;
    },
    faceCamera(cam, mode = "yaw") {
      if (mode === "locked") return;
      cam.getWorldPosition(tmpCamPos);
      root.getWorldPosition(tmpSelfPos);
      root.rotation.y = Math.atan2(tmpCamPos.x - tmpSelfPos.x, tmpCamPos.z - tmpSelfPos.z);
    },
    dispose() {
      for (const d of disposables) d.dispose();
    },
  };
}

export type VectorPuppetStyle = {
  heightM?: number;
  skinColor: string;
  hairColor: string;
  hairAccent?: string;
  eyeColor: string;
  powerEyeColor?: string;
  powerEyes?: boolean;
  jacketColor: string;
  shirtColor: string;
  pantsColor: string;
  shoeColor?: string;
  inkColor?: string;
  /** Optional character-specific overlay drawn cleanly on the head canvas (scars, headband, curse marks, wings!) */
  drawHeadExtra?: (ctx: CanvasRenderingContext2D, w: number, h: number, expr: PuppetExpr, form: string) => void;
};

/**
 * Synchronous crisp bold-ink 2.5D vector anime puppet builder (Mahoraga 700K viral style!).
 * Renders separate articulated Canvas2D parts (head with live 9-expression swaps + blink + talk, torso/hoodie,
 * articulated left/right arms + hands, and legs) lit via `makePuppetCardMat` on layer `NOINK`.
 */
export function buildVectorPuppet2D(style: VectorPuppetStyle): AnimePuppet2D {
  const heightM = style.heightM ?? 1.74;
  const s = heightM / 1.74;
  const ink = style.inkColor ?? "#111018";
  const { root, joints } = createPuppetJoints2D(heightM);
  const sharedState = {
    uSaturation: { value: 1.0 },
    uTint: { value: new THREE.Color("#ffffff") },
    uOpacity: { value: 1.0 },
  };
  const disposables: Array<{ dispose: () => void }> = [];

  const mountCard = (
    parent: THREE.Object3D,
    wM: number,
    hM: number,
    pos: [number, number, number],
    tex: THREE.Texture,
    name: string
  ) => {
    const geo = new THREE.PlaneGeometry(wM, hM);
    const mat = makePuppetCardMat(tex, sharedState);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = name;
    mesh.position.set(...pos);
    mesh.layers.set(NOINK);
    parent.add(mesh);
    disposables.push(geo, mat, tex);
    return { mesh, mat };
  };

  // 1. Legs (crisp dark slim pants + sneakers planted cleanly at y = 0!)
  const makeLegTex = () =>
    makeCanvasTex(192, 512, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      ctx.lineWidth = 14;
      ctx.strokeStyle = ink;
      ctx.fillStyle = style.pantsColor;
      ctx.beginPath();
      ctx.roundRect(w * 0.24, 10, w * 0.52, h * 0.84, 18);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = style.shoeColor ?? "#1e202a";
      ctx.beginPath();
      ctx.roundRect(w * 0.16, h * 0.84, w * 0.68, h * 0.13, 18);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#f2f4f8";
      ctx.fillRect(w * 0.20, h * 0.93, w * 0.60, 14);
    });
  mountCard(joints.legL, 0.22 * s, 0.86 * s, [0, -0.42 * s, -0.008], makeLegTex(), "legL_card");
  mountCard(joints.legR, 0.22 * s, 0.86 * s, [0, -0.42 * s, -0.008], makeLegTex(), "legR_card");

  // 2. Torso (layered open jacket/hoodie over inner tee with bold white trim lines!)
  const torsoTex = makeCanvasTex(440, 560, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.lineWidth = 14;
    ctx.strokeStyle = ink;
    ctx.lineJoin = "round";
    ctx.fillStyle = style.jacketColor;
    ctx.beginPath();
    ctx.roundRect(42, 46, w - 84, h - 70, 52);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = style.shirtColor;
    ctx.beginPath();
    ctx.roundRect(w * 0.34, 48, w * 0.32, h - 76, 16);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = style.skinColor;
    ctx.beginPath();
    ctx.arc(w * 0.5, 48, 42, 0, Math.PI);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = "#e6ebf5";
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(w * 0.34, 86);
    ctx.lineTo(w * 0.34, h - 42);
    ctx.moveTo(w * 0.66, 86);
    ctx.lineTo(w * 0.66, h - 42);
    ctx.stroke();
  });
  mountCard(joints.torso, 0.44 * s, 0.56 * s, [0, 0.24 * s, 0], torsoTex, "torso_card");

  // 3. Articulated Arms + Hands
  const makeArmTex = () =>
    makeCanvasTex(192, 480, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      ctx.lineWidth = 13;
      ctx.strokeStyle = ink;
      ctx.fillStyle = style.jacketColor;
      ctx.beginPath();
      ctx.roundRect(w * 0.24, 18, w * 0.52, h * 0.72, 34);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#3a4052";
      ctx.fillRect(w * 0.26, h * 0.66, w * 0.48, 22);
      ctx.fillStyle = style.skinColor;
      ctx.beginPath();
      ctx.arc(w * 0.5, h * 0.82, 36, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    });
  mountCard(joints.armL, 0.19 * s, 0.48 * s, [0.02 * s, -0.20 * s, 0.010], makeArmTex(), "armL_card");
  mountCard(joints.armR, 0.19 * s, 0.48 * s, [-0.02 * s, -0.20 * s, 0.010], makeArmTex(), "armR_card");

  // 4. Expressive Head Card (live cached textures per expr/blink/mouth/form!)
  const headCache = new Map<string, THREE.CanvasTexture>();
  const paintHead = (expr: PuppetExpr, blink: boolean, talkOpen: boolean, form: string): THREE.CanvasTexture => {
    const key = `${expr}|${blink ? 1 : 0}|${talkOpen ? 1 : 0}|${form}`;
    const existing = headCache.get(key);
    if (existing) return existing;

    const tex = makeCanvasTex(640, 640, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      const cx = w * 0.5;
      ctx.lineJoin = "round";
      ctx.lineCap = "round";

      ctx.fillStyle = style.skinColor;
      ctx.strokeStyle = ink;
      ctx.lineWidth = 12;
      ctx.beginPath();
      ctx.roundRect(cx - 34, 488, 68, 96, 16);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = style.hairColor;
      ctx.beginPath();
      ctx.moveTo(cx - 172, 316);
      ctx.lineTo(cx - 216, 206);
      ctx.lineTo(cx - 146, 184);
      ctx.lineTo(cx - 156, 86);
      ctx.lineTo(cx - 64, 126);
      ctx.lineTo(cx, 38);
      ctx.lineTo(cx + 68, 124);
      ctx.lineTo(cx + 160, 84);
      ctx.lineTo(cx + 150, 184);
      ctx.lineTo(cx + 216, 208);
      ctx.lineTo(cx + 172, 316);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = style.skinColor;
      ctx.beginPath();
      ctx.moveTo(cx - 122, 232);
      ctx.lineTo(cx + 122, 232);
      ctx.lineTo(cx + 112, 388);
      ctx.lineTo(cx, 514);
      ctx.lineTo(cx - 112, 388);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = style.hairColor;
      ctx.beginPath();
      ctx.moveTo(cx - 146, 224);
      ctx.lineTo(cx - 102, 294);
      ctx.lineTo(cx - 58, 240);
      ctx.lineTo(cx - 12, 304);
      ctx.lineTo(cx + 34, 240);
      ctx.lineTo(cx + 96, 296);
      ctx.lineTo(cx + 146, 224);
      ctx.lineTo(cx + 132, 162);
      ctx.lineTo(cx - 132, 162);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      const eyeY = 352;
      const eyeDx = 54;
      const irisCol = style.powerEyes || form === "awakened" ? (style.powerEyeColor ?? "#f5c438") : style.eyeColor;

      for (const side of [-1, 1]) {
        const ex = cx + side * eyeDx;
        ctx.save();
        ctx.translate(ex, eyeY);
        if (expr === "wince") {
          ctx.strokeStyle = ink;
          ctx.lineWidth = 11;
          ctx.beginPath();
          ctx.moveTo(-side * 28, -22);
          ctx.lineTo(side * 20, 0);
          ctx.lineTo(-side * 28, 22);
          ctx.stroke();
        } else if (blink || expr === "smug_closed") {
          ctx.strokeStyle = ink;
          ctx.lineWidth = 11;
          ctx.beginPath();
          ctx.moveTo(-30, expr === "smug_closed" ? 8 : 0);
          ctx.quadraticCurveTo(0, expr === "smug_closed" ? -24 : 18, 30, expr === "smug_closed" ? 8 : 0);
          ctx.stroke();
        } else {
          const isShock = expr === "shock";
          const isSharp = expr === "intense" || expr === "serious" || expr === "shout";
          const ew = isShock ? 34 : 33;
          const eh = isShock ? 38 : isSharp ? 22 : 27;
          ctx.fillStyle = "#ffffff";
          ctx.strokeStyle = ink;
          ctx.lineWidth = 8;
          ctx.beginPath();
          ctx.ellipse(0, 0, ew, eh, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = irisCol;
          ctx.beginPath();
          ctx.ellipse(0, 2, isShock ? 17 : 18, isShock ? 19 : 18, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = ink;
          ctx.beginPath();
          ctx.arc(0, 2, isShock ? 7 : 8, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = "#ffffff";
          ctx.beginPath();
          ctx.arc(-6, -6, 5, 0, Math.PI * 2);
          ctx.fill();
        }
        const browTilt = expr === "intense" || expr === "shout" ? 14 : expr === "shock" ? -14 : expr === "serious" ? 8 : 4;
        ctx.strokeStyle = ink;
        ctx.lineWidth = 10;
        ctx.beginPath();
        ctx.moveTo(-side * 32, -38 - browTilt);
        ctx.lineTo(side * 32, -38 + browTilt);
        ctx.stroke();
        ctx.restore();
      }

      ctx.strokeStyle = ink;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(cx, 392);
      ctx.lineTo(cx - 6, 408);
      ctx.lineTo(cx + 5, 410);
      ctx.stroke();

      const my = 448;
      ctx.strokeStyle = ink;
      ctx.lineWidth = 8;
      if (expr === "shock") {
        ctx.fillStyle = "#7e1d2e";
        ctx.beginPath();
        ctx.ellipse(cx, my + 8, 22, 30, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (expr === "shout" || talkOpen) {
        ctx.fillStyle = "#7e1d2e";
        ctx.beginPath();
        ctx.roundRect(cx - 34, my - 12, 68, expr === "shout" ? 44 : 26, 14);
        ctx.fill();
        ctx.stroke();
      } else if (expr === "grin") {
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.moveTo(cx - 38, my);
        ctx.quadraticCurveTo(cx, my + 32, cx + 40, my - 6);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (expr === "smirk" || expr === "smug_closed") {
        ctx.beginPath();
        ctx.moveTo(cx - 26, my + 4);
        ctx.quadraticCurveTo(cx + 4, my + 14, cx + 34, my - 8);
        ctx.stroke();
      } else if (expr === "wince" || expr === "intense") {
        ctx.beginPath();
        ctx.moveTo(cx - 28, my + 10);
        ctx.quadraticCurveTo(cx, my - 8, cx + 28, my + 10);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.moveTo(cx - 24, my + 4);
        ctx.lineTo(cx + 24, my + 4);
        ctx.stroke();
      }

      style.drawHeadExtra?.(ctx, w, h, expr, form);
    });
    headCache.set(key, tex);
    disposables.push(tex);
    return tex;
  };

  let curExpr: PuppetExpr = "smirk";
  let curForm = "base";
  const initialHeadTex = paintHead(curExpr, false, false, curForm);
  const headCard = mountCard(joints.head, 0.56 * s, 0.56 * s, [0, 0.14 * s, 0.018], initialHeadTex, "head_card");

  const tmpCamPos = new THREE.Vector3();
  const tmpSelfPos = new THREE.Vector3();

  return {
    root,
    joints,
    heightM,
    setPose(pose, t, poseOpts) {
      const effectiveT = poseOpts?.stepFps ? Math.floor(t * poseOpts.stepFps) / poseOpts.stepFps : t;
      applyPuppetPose2D(joints, heightM, pose, effectiveT);
    },
    setExpr(expr, t = 0, talk = false, autoBlink = true) {
      const mapped = (expr === "pain" ? "wince" : expr === "snarl" ? "intense" : expr) as PuppetExpr;
      curExpr = mapped;
      const blink = autoBlink && t >= 0 && ((t * 1.0) % 4.3) > 4.16;
      const talkOpen = talk && Math.sin(t * 22.0) > 0.25;
      headCard.mat.uniforms.uMap.value = paintHead(curExpr, blink, talkOpen, curForm);
    },
    setForm(form) {
      curForm = form;
      headCard.mat.uniforms.uMap.value = paintHead(curExpr, false, false, curForm);
    },
    setSaturation(sat) {
      sharedState.uSaturation.value = Math.max(0, Math.min(1.5, sat));
    },
    setTint(hex) {
      sharedState.uTint.value.set(hex);
    },
    setFlipX(flipped) {
      const ax = Math.abs(root.scale.x || 1);
      root.scale.x = flipped ? -ax : ax;
    },
    faceCamera(cam, mode = "yaw") {
      if (mode === "locked") return;
      cam.getWorldPosition(tmpCamPos);
      root.getWorldPosition(tmpSelfPos);
      root.rotation.y = Math.atan2(tmpCamPos.x - tmpSelfPos.x, tmpCamPos.z - tmpSelfPos.z);
    },
    dispose() {
      for (const d of disposables) d.dispose();
    },
  };
}

// =========================================================================
// 2.5D GRAPHIC VFX & ANIME HUD CARD PRIMITIVES (MAHORAGA 700K SIGNATURE!)
// =========================================================================

/** Bold comic starburst impact flash card placed cleanly in 3D space on layer `NOINK`. */
export function createComicImpactCard(opts: {
  size?: number;
  coreColor?: string;
  outerColor?: string;
  spikes?: number;
} = {}): THREE.Mesh {
  const size = opts.size ?? 0.9;
  const spikes = opts.spikes ?? 12;
  const tex = makeCanvasTex(512, 512, (ctx, w, h) => {
    const cx = w * 0.5;
    const cy = h * 0.5;
    ctx.clearRect(0, 0, w, h);
    ctx.beginPath();
    for (let i = 0; i < spikes * 2; i++) {
      const r = i % 2 === 0 ? w * 0.46 : w * 0.20;
      const a = (i / (spikes * 2)) * Math.PI * 2;
      const x = cx + Math.cos(a) * r;
      const y = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fillStyle = opts.outerColor ?? "#ffd94a";
    ctx.fill();
    ctx.lineWidth = 10;
    ctx.strokeStyle = "#111018";
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, cy, w * 0.18, 0, Math.PI * 2);
    ctx.fillStyle = opts.coreColor ?? "#ffffff";
    ctx.fill();
  });
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(size, size),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, side: THREE.DoubleSide })
  );
  mesh.layers.set(NOINK);
  mesh.name = "comic_impact_card";
  return mesh;
}

export type AnimeHUDRow = { label: string; status: string; deleted?: boolean; dotColor?: string };

/** Crisp anime status/HUD log card in 3D space (inspired by Mahoraga's "NEURAL ADAPTATION LOG"!). */
export function createAnimeHUDCard(
  title: string,
  rows: AnimeHUDRow[],
  opts: { widthM?: number; heightM?: number; accentColor?: string } = {}
): THREE.Mesh {
  const wM = opts.widthM ?? 0.92;
  const hM = opts.heightM ?? 1.15;
  const accent = opts.accentColor ?? "#38c8ff";
  const tex = makeCanvasTex(640, 800, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "rgba(12, 18, 30, 0.88)";
    ctx.strokeStyle = accent;
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.roundRect(16, 16, w - 32, h - 32, 34);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = accent;
    ctx.font = "900 34px sans-serif";
    ctx.fillText(title.toUpperCase(), 48, 84);

    rows.forEach((row, idx) => {
      const y = 160 + idx * 145;
      ctx.fillStyle = "rgba(255,255,255,0.06)";
      ctx.beginPath();
      ctx.roundRect(42, y - 42, w - 84, 112, 20);
      ctx.fill();

      ctx.fillStyle = row.deleted ? "#555c6e" : (row.dotColor ?? accent);
      ctx.beginPath();
      ctx.arc(82, y + 14, 16, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = row.deleted ? "#666e80" : "#f4f7ff";
      ctx.font = "800 38px sans-serif";
      ctx.fillText(row.label.toUpperCase(), 116, y + 26);

      ctx.fillStyle = row.deleted ? "#ff4c4c" : "#ffd84d";
      ctx.font = "900 30px sans-serif";
      ctx.fillText(row.status.toUpperCase(), w - 210, y + 24);

      if (row.deleted) {
        ctx.strokeStyle = "#ffd84d";
        ctx.lineWidth = 8;
        ctx.beginPath();
        ctx.moveTo(54, y + 14);
        ctx.lineTo(w - 54, y + 14);
        ctx.stroke();
      }
    });
  });
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(wM, hM),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, side: THREE.DoubleSide })
  );
  mesh.layers.set(NOINK);
  mesh.name = "anime_hud_card";
  return mesh;
}

/** Dramatic radial anime action speed lines placed on layer `NOINK`. */
export function createSpeedLinesCard(opts: {
  widthM?: number;
  heightM?: number;
  colorA?: string;
  colorB?: string;
  count?: number;
} = {}): THREE.Mesh {
  const wM = opts.widthM ?? 2.6;
  const hM = opts.heightM ?? 3.6;
  const count = opts.count ?? 28;
  const tex = makeCanvasTex(768, 1024, (ctx, w, h) => {
    const cx = w * 0.5;
    const cy = h * 0.5;
    ctx.clearRect(0, 0, w, h);
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      const r0 = 170 + ((i * 37) % 110);
      const r1 = 680;
      ctx.strokeStyle = i % 2 === 0 ? (opts.colorA ?? "#ffd84d") : (opts.colorB ?? "#ff3a2d");
      ctx.lineWidth = i % 3 === 0 ? 10 : 5;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
      ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
      ctx.stroke();
    }
  });
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(wM, hM),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, side: THREE.DoubleSide })
  );
  mesh.layers.set(NOINK);
  mesh.name = "anime_speed_lines";
  return mesh;
}
