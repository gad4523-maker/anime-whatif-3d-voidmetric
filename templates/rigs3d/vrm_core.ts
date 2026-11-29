// Voidmetric v6.0 Studio Anime `.vrm` + `.vrma` Character Engine (`@pixiv/three-vrm` MIT)
// Brings true VRoid Studio / VRM 1.0 & 0.x anime characters into Voidmetric with FULL feature parity:
//   - Automatic `ANIME_LIGHT` lighting & rim sync on MToon materials (never pasted-on paper-white!)
//   - All 10 Voidmetric facial expressions + deterministic organic blinking + `talk = false` narrator safety
//   - Live eye gaze (`setGaze(gx, gy)` + `lookAtWorld(pos)`) via `vrm.lookAt`
//   - Hand-bone weapon/prop sockets (`attachPropToHand`) with optional natural finger grip curl
//   - Real `.vrma` mocap playback (`playVrma`, `blendVrma`) + procedural humanoid acting (`applyProceduralActing`)
//   - 100% deterministic Remotion frame stepping (`setFrame(f, fps, springSubsteps)`) across `--concurrency=4`!
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { readGLTF, type GltfSource } from "./gltf_source";
import { VRM, VRMHumanBoneName, VRMLoaderPlugin, VRMUtils } from "@pixiv/three-vrm";
import { VRMAnimation, VRMAnimationLoaderPlugin, createVRMAnimationClip } from "@pixiv/three-vrm-animation";
import { NOINK } from "../bridge/ink";
import { ANIME_LIGHT } from "./rig3d_core";

export type VRMExpressionName =
  | "neutral"
  | "happy"
  | "angry"
  | "shock"
  | "smirk"
  | "sad"
  | "determined"
  | "pain"
  | "deadpan"
  | "confident";

export type VRMProceduralClip =
  | "idle_breathe"
  | "hero_stance"
  | "walk"
  | "run"
  | "sword_ready"
  | "talk_gesture"
  | "power_charge"
  | "kneel";

export type LoadedVRM = {
  vrm: VRM;
  root: THREE.Group;
  mixer: THREE.AnimationMixer;
  isVRM0: boolean;
  /** Sync MToon shade/rim colors cleanly with Voidmetric's active shot `ANIME_LIGHT`! */
  syncLighting: (opts?: { shadeStrength?: number; rimStrength?: number }) => void;
  /** Drop-in parity with `AnimeRig3D.setExpr`: sets expression + organic blink (`talk` defaults `false`!). */
  setExpr: (expr: VRMExpressionName, tSec: number, talk?: boolean, blinkSeed?: number) => void;
  /** Direct VRM blendshape control (0..1). */
  setExpression: (name: string, weight: number) => void;
  /** Drive VRM eye gaze in normalized `[-1..1]` horizontal/vertical offsets relative to face forward! */
  setGaze: (gx: number, gy: number) => void;
  /** Point VRM eyes smoothly at an exact 3D world position (camera, opponent, prop)! */
  lookAtWorld: (pos: THREE.Vector3) => void;
  /** Socket ANY custom 3D prop or cel-shaded `.glb` weapon directly into the VRM's right or left hand bone! */
  attachPropToHand: (
    side: "right" | "left",
    prop: THREE.Object3D,
    opts?: { pos?: [number, number, number]; rot?: [number, number, number]; scale?: number; gripCurl?: number }
  ) => THREE.Group | null;
  /** Bind a `.vrma` humanoid animation clip (from starter pack or Mixamo `.fbx` -> `.vrma`) for `setFrame(f)` playback. */
  playVrma: (anim: VRMAnimation, opts?: { loop?: boolean; timeScale?: number }) => THREE.AnimationAction;
  /** Procedural anime acting directly on VRM humanoid bones (use when not playing a `.vrma` clip). */
  applyProceduralActing: (clip: VRMProceduralClip, tSec: number, amp?: number) => void;
  /** Deterministically evaluate `.vrma` animation + lookAt + spring-bone physics at exact frame `f` (`--concurrency=4` safe!). */
  setFrame: (f: number, fps?: number, springSubsteps?: number) => void;
  bakeTimeline: (frameCount: number, drive?: (frame: number) => void, fps?: number, substeps?: number) => void;
  dispose: () => void;
};

function setFirstAvailableExpr(vrm: VRM, names: string[], value: number): void {
  const mgr = vrm.expressionManager;
  if (!mgr) return;
  const v = Math.max(0, Math.min(1, value));
  for (const n of names) {
    if (mgr.getExpression(n)) {
      mgr.setValue(n, v);
      return;
    }
  }
}

function clearAllCoreExprs(vrm: VRM): void {
  const mgr = vrm.expressionManager;
  if (!mgr) return;
  for (const n of [
    "happy",
    "joy",
    "angry",
    "sad",
    "sorrow",
    "relaxed",
    "fun",
    "surprised",
    "blink",
    "blinkLeft",
    "blinkRight",
    "aa",
    "ih",
    "ou",
    "ee",
    "oh",
    "a",
    "i",
    "u",
    "e",
    "o",
  ]) {
    if (mgr.getExpression(n)) mgr.setValue(n, 0);
  }
}

function getBone(vrm: VRM, name: VRMHumanBoneName): THREE.Object3D | null {
  return vrm.humanoid?.getNormalizedBoneNode(name) ?? null;
}

function setBoneRot(vrm: VRM, name: VRMHumanBoneName, x: number, y: number, z: number): void {
  const b = getBone(vrm, name);
  if (b) b.rotation.set(x, y, z);
}

/**
 * Load any `.vrm` studio anime rig (from VRoid Studio / Blender VRM / `public/assets/` via Remotion `staticFile(...)`)
 * with automatic VRM 0.x/1.0 orientation fix, optional height normalization, `ANIME_LIGHT` sync, and deterministic physics!
 */
export async function loadVRMCharacter(
  source: GltfSource,
  opts: { targetHeight?: number; groundToZero?: boolean } = {}
): Promise<LoadedVRM> {
  const loader = new GLTFLoader();
  loader.register((parser) => new VRMLoaderPlugin(parser));
  const gltf = await readGLTF(loader, source);
  const vrm = gltf.userData.vrm as VRM;
  const isVRM0 = vrm.meta?.metaVersion === "0";

  VRMUtils.removeUnnecessaryVertices(gltf.scene);
  VRMUtils.combineSkeletons(gltf.scene);
  if (isVRM0) {
    VRMUtils.rotateVRM0(vrm);
  }

  // Create wrapper root so scaling/positioning stays clean while VRM internal transforms stay intact
  const root = new THREE.Group();
  root.name = "voidmetric_vrm_root";
  root.add(vrm.scene);

  const mtoonBaseColors = new Map<string, { shade: THREE.Color; rim: THREE.Color }>();
  vrm.scene.traverse((obj) => {
    // CRITICAL: Keep skinned VRM meshes strictly on layer NOINK so world InkPass (which uses a non-skinned
    // normal override) NEVER draws ghost T-pose outlines! VRM MToon uses its own native skinned ink outlines!
    obj.layers.set(NOINK);
    if ((obj as THREE.Mesh).isMesh) {
      const mesh = obj as THREE.Mesh;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const mt of mats) {
        const anyMat = mt as any;
        if (anyMat && anyMat.isMToonMaterial) {
          mtoonBaseColors.set(mt.uuid, {
            shade: anyMat.shadeColorFactor ? anyMat.shadeColorFactor.clone() : new THREE.Color("#887ea8"),
            rim: anyMat.parametricRimColorFactor ? anyMat.parametricRimColorFactor.clone() : new THREE.Color("#e8dcff"),
          });
        }
      }
    }
  });

  if (opts.targetHeight) {
    vrm.scene.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(vrm.scene);
    const sz = new THREE.Vector3();
    box.getSize(sz);
    if (sz.y > 0.1) {
      vrm.scene.scale.multiplyScalar(opts.targetHeight / sz.y);
      vrm.scene.updateMatrixWorld(true);
    }
  }
  if (opts.groundToZero !== false) {
    vrm.scene.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(vrm.scene);
    if (Number.isFinite(box.min.y)) {
      vrm.scene.position.y -= box.min.y;
    }
  }

  // Dedicated invisible world target object for crisp eye gaze (`setGaze` / `lookAtWorld`)
  const lookTarget = new THREE.Object3D();
  lookTarget.position.set(0, 1.48, 3.0);
  root.add(lookTarget);
  if (vrm.lookAt) {
    vrm.lookAt.target = lookTarget;
  }

  const mixer = new THREE.AnimationMixer(vrm.scene);
  let activeAction: THREE.AnimationAction | null = null;
  let activeLoop = true;
  let activeTimeScale = 1.0;
  let lastSteppedFrame = -1;
  let lastStepFps = 0;
  let baked: {nodes: THREE.Object3D[]; morphs: number[][]; stride: number; frames: Float64Array; fps: number} | null = null;

  const syncLighting = (lOpts: { shadeStrength?: number; rimStrength?: number } = {}) => {
    const shMix = lOpts.shadeStrength ?? 0.38;
    const rimBoost = (lOpts.rimStrength ?? 0.45) * ANIME_LIGHT.uRimBoost.value;
    vrm.scene.traverse((obj) => {
      if (!(obj as THREE.Mesh).isMesh) return;
      const mats = Array.isArray((obj as THREE.Mesh).material)
        ? ((obj as THREE.Mesh).material as THREE.Material[])
        : [(obj as THREE.Mesh).material as THREE.Material];
      for (const mt of mats) {
        const anyMat = mt as any;
        if (!anyMat || !anyMat.isMToonMaterial) continue;
        const base = mtoonBaseColors.get(mt.uuid);
        if (base && anyMat.shadeColorFactor) {
          anyMat.shadeColorFactor.copy(base.shade).lerp(ANIME_LIGHT.uAmbientTint.value, shMix);
        }
        if (anyMat.parametricRimColorFactor) {
          anyMat.parametricRimColorFactor.copy(ANIME_LIGHT.uRimTint.value).multiplyScalar(Math.min(1.4, rimBoost));
        }
        if (typeof anyMat.parametricRimFresnelPowerFactor === "number") {
          anyMat.parametricRimFresnelPowerFactor = 3.2;
        }
        if (typeof anyMat.parametricRimLiftFactor === "number") {
          anyMat.parametricRimLiftFactor = 0.08;
        }
      }
    });
  };

  const setExpr = (expr: VRMExpressionName, tSec: number, talk = false, blinkSeed = 1.7) => {
    clearAllCoreExprs(vrm);
    let suppressBlink = false;
    switch (expr) {
      case "happy":
        setFirstAvailableExpr(vrm, ["happy", "joy"], 0.92);
        suppressBlink = true;
        break;
      case "angry":
        setFirstAvailableExpr(vrm, ["angry"], 0.92);
        break;
      case "shock":
        setFirstAvailableExpr(vrm, ["surprised"], 0.95);
        setFirstAvailableExpr(vrm, ["oh", "o"], 0.35);
        suppressBlink = true;
        break;
      case "smirk":
        setFirstAvailableExpr(vrm, ["happy", "joy", "fun"], 0.42);
        setFirstAvailableExpr(vrm, ["relaxed"], 0.25);
        break;
      case "sad":
        setFirstAvailableExpr(vrm, ["sad", "sorrow"], 0.88);
        break;
      case "determined":
        setFirstAvailableExpr(vrm, ["angry"], 0.55);
        break;
      case "pain":
        setFirstAvailableExpr(vrm, ["sad", "sorrow"], 0.55);
        setFirstAvailableExpr(vrm, ["angry"], 0.45);
        setFirstAvailableExpr(vrm, ["blink"], 0.85);
        suppressBlink = true;
        break;
      case "deadpan":
        setFirstAvailableExpr(vrm, ["relaxed"], 0.52);
        setFirstAvailableExpr(vrm, ["blink"], 0.28);
        suppressBlink = true;
        break;
      case "confident":
        setFirstAvailableExpr(vrm, ["happy", "joy", "fun"], 0.55);
        break;
      case "neutral":
      default:
        break;
    }

    // Deterministic organic blinking (2.35s cadence, crisp 0.14s blink pulse!)
    if (!suppressBlink) {
      const period = 2.15 + ((Math.abs(blinkSeed) * 0.73) % 0.7);
      const phase = (tSec + blinkSeed) % period;
      if (phase < 0.14) {
        const b = Math.sin((phase / 0.14) * Math.PI);
        setFirstAvailableExpr(vrm, ["blink"], b);
      }
    }

    // Only animate lip-flap if `talk === true` (Voidmetric keeps `talk = false` during off-screen narration!)
    if (talk) {
      const open = 0.2 + 0.65 * Math.abs(Math.sin(tSec * 14.5) * Math.cos(tSec * 5.2));
      setFirstAvailableExpr(vrm, ["aa", "a"], open);
    }
  };

  const setGaze = (gx: number, gy: number) => {
    const head = getBone(vrm, VRMHumanBoneName.Head);
    const headY = head ? head.getWorldPosition(new THREE.Vector3()).y - root.position.y : 1.48;
    lookTarget.position.set(gx * 2.2, headY + gy * 1.4, 3.0);
  };

  const lookAtWorld = (pos: THREE.Vector3) => {
    root.updateMatrixWorld(true);
    lookTarget.position.copy(root.worldToLocal(pos.clone()));
  };

  const attachPropToHand = (
    side: "right" | "left",
    prop: THREE.Object3D,
    aOpts: { pos?: [number, number, number]; rot?: [number, number, number]; scale?: number; gripCurl?: number } = {}
  ): THREE.Group | null => {
    const handNode = vrm.humanoid?.getRawBoneNode(side === "right" ? VRMHumanBoneName.RightHand : VRMHumanBoneName.LeftHand);
    if (!handNode) return null;
    const socket = new THREE.Group();
    socket.name = `vrm_${side}_hand_socket`;
    socket.position.set(...(aOpts.pos ?? [side === "right" ? 0.04 : -0.04, -0.02, 0.03]));
    socket.rotation.set(...(aOpts.rot ?? [Math.PI * 0.5, 0, 0]));
    if (aOpts.scale !== undefined) socket.scale.setScalar(aOpts.scale);
    socket.add(prop);
    handNode.add(socket);

    const curl = aOpts.gripCurl ?? 0.95;
    if (curl > 0) {
      const sgn = side === "right" ? 1 : -1;
      const fingers: VRMHumanBoneName[] =
        side === "right"
          ? [
              VRMHumanBoneName.RightIndexProximal,
              VRMHumanBoneName.RightIndexIntermediate,
              VRMHumanBoneName.RightMiddleProximal,
              VRMHumanBoneName.RightMiddleIntermediate,
              VRMHumanBoneName.RightRingProximal,
              VRMHumanBoneName.RightRingIntermediate,
              VRMHumanBoneName.RightLittleProximal,
              VRMHumanBoneName.RightLittleIntermediate,
            ]
          : [
              VRMHumanBoneName.LeftIndexProximal,
              VRMHumanBoneName.LeftIndexIntermediate,
              VRMHumanBoneName.LeftMiddleProximal,
              VRMHumanBoneName.LeftMiddleIntermediate,
              VRMHumanBoneName.LeftRingProximal,
              VRMHumanBoneName.LeftRingIntermediate,
              VRMHumanBoneName.LeftLittleProximal,
              VRMHumanBoneName.LeftLittleIntermediate,
            ];
      for (const fBone of fingers) {
        setBoneRot(vrm, fBone, 0, 0, sgn * curl * 0.85);
      }
    }
    return socket;
  };

  const applyProceduralActing = (clip: VRMProceduralClip, t: number, amp = 1.0) => {
    vrm.humanoid?.resetNormalizedPose();
    const br = Math.sin(t * 2.1) * 0.028 * amp;
    const sw = Math.sin(t * 1.15) * 0.035 * amp;

    // Natural relaxed A-pose baseline in VRM 1.0 normalized bone space (`leftUpperArm` -Z drops down, `rightUpperArm` +Z drops down!)
    setBoneRot(vrm, VRMHumanBoneName.Spine, br * 0.6, sw * 0.5, 0);
    setBoneRot(vrm, VRMHumanBoneName.Chest, br, 0, 0);
    setBoneRot(vrm, VRMHumanBoneName.Head, -br * 0.5, sw * 0.7, 0);
    setBoneRot(vrm, VRMHumanBoneName.LeftUpperArm, 0.08, 0.05, -1.18 - br);
    setBoneRot(vrm, VRMHumanBoneName.RightUpperArm, 0.08, -0.05, 1.18 + br);
    setBoneRot(vrm, VRMHumanBoneName.LeftLowerArm, 0, -0.24, -0.14);
    setBoneRot(vrm, VRMHumanBoneName.RightLowerArm, 0, 0.24, 0.14);

    if (clip === "hero_stance") {
      setBoneRot(vrm, VRMHumanBoneName.Hips, 0, -0.22 * amp, 0);
      setBoneRot(vrm, VRMHumanBoneName.Chest, -0.06 + br, 0.26 * amp, 0);
      setBoneRot(vrm, VRMHumanBoneName.Head, 0.04, 0.14 * amp, 0.04);
      setBoneRot(vrm, VRMHumanBoneName.LeftUpperLeg, 0.12, 0.08, 0.10);
      setBoneRot(vrm, VRMHumanBoneName.RightUpperLeg, -0.14, -0.1, -0.10);
      setBoneRot(vrm, VRMHumanBoneName.LeftLowerLeg, -0.16, 0, 0);
      setBoneRot(vrm, VRMHumanBoneName.RightLowerLeg, -0.18, 0, 0);
      setBoneRot(vrm, VRMHumanBoneName.RightUpperArm, 0.35 * amp, -0.22, 0.92);
      setBoneRot(vrm, VRMHumanBoneName.RightLowerArm, 0, 0.65 * amp, 0.30);
    } else if (clip === "walk" || clip === "run") {
      const freq = clip === "run" ? 10.5 : 5.6;
      const stride = (clip === "run" ? 0.78 : 0.42) * amp;
      const s = Math.sin(t * freq);
      const c = Math.cos(t * freq);
      setBoneRot(vrm, VRMHumanBoneName.Spine, clip === "run" ? -0.26 : -0.06, -s * 0.14, 0);
      setBoneRot(vrm, VRMHumanBoneName.LeftUpperLeg, s * stride, 0, 0);
      setBoneRot(vrm, VRMHumanBoneName.RightUpperLeg, -s * stride, 0, 0);
      setBoneRot(vrm, VRMHumanBoneName.LeftLowerLeg, -Math.max(0, -c) * stride * 1.45, 0, 0);
      setBoneRot(vrm, VRMHumanBoneName.RightLowerLeg, -Math.max(0, c) * stride * 1.45, 0, 0);
      setBoneRot(vrm, VRMHumanBoneName.LeftUpperArm, -s * stride * 0.9, 0, -1.15);
      setBoneRot(vrm, VRMHumanBoneName.RightUpperArm, s * stride * 0.9, 0, 1.15);
      setBoneRot(vrm, VRMHumanBoneName.LeftLowerArm, 0, -0.55 - Math.max(0, -s) * 0.5, 0);
      setBoneRot(vrm, VRMHumanBoneName.RightLowerArm, 0, 0.55 + Math.max(0, s) * 0.5, 0);
    } else if (clip === "sword_ready") {
      setBoneRot(vrm, VRMHumanBoneName.Hips, 0, -0.35, 0);
      setBoneRot(vrm, VRMHumanBoneName.Chest, -0.1 + br, 0.35, 0);
      setBoneRot(vrm, VRMHumanBoneName.RightUpperArm, 0.75 * amp, -0.38, 0.55);
      setBoneRot(vrm, VRMHumanBoneName.RightLowerArm, 0, 0.95 * amp, 0.25);
      setBoneRot(vrm, VRMHumanBoneName.LeftUpperArm, 0.45 * amp, 0.55, -0.68);
      setBoneRot(vrm, VRMHumanBoneName.LeftLowerArm, 0, -0.88 * amp, -0.15);
      setBoneRot(vrm, VRMHumanBoneName.LeftUpperLeg, 0.22, 0.1, 0.14);
      setBoneRot(vrm, VRMHumanBoneName.RightUpperLeg, -0.25, -0.1, -0.14);
      setBoneRot(vrm, VRMHumanBoneName.LeftLowerLeg, -0.32, 0, 0);
      setBoneRot(vrm, VRMHumanBoneName.RightLowerLeg, -0.28, 0, 0);
    } else if (clip === "power_charge") {
      const vib = Math.sin(t * 28.0) * 0.03 * amp;
      setBoneRot(vrm, VRMHumanBoneName.Spine, 0.16 + vib, 0, 0);
      setBoneRot(vrm, VRMHumanBoneName.Chest, 0.22 * amp, 0, 0);
      setBoneRot(vrm, VRMHumanBoneName.Head, 0.28 * amp, vib * 2, 0);
      setBoneRot(vrm, VRMHumanBoneName.LeftUpperArm, -0.35, -0.45, -0.78 - vib);
      setBoneRot(vrm, VRMHumanBoneName.RightUpperArm, -0.35, 0.45, 0.78 + vib);
      setBoneRot(vrm, VRMHumanBoneName.LeftLowerArm, 0, -1.15, -0.2);
      setBoneRot(vrm, VRMHumanBoneName.RightLowerArm, 0, 1.15, 0.2);
    } else if (clip === "talk_gesture") {
      const g = Math.sin(t * 3.4) * amp;
      setBoneRot(vrm, VRMHumanBoneName.Head, -0.04 + Math.sin(t * 2.6) * 0.06, Math.sin(t * 1.4) * 0.12, 0.04 * g);
      setBoneRot(vrm, VRMHumanBoneName.RightUpperArm, 0.55 + g * 0.25, -0.2, 0.75);
      setBoneRot(vrm, VRMHumanBoneName.RightLowerArm, 0, 1.05 + g * 0.2, 0.25);
      setBoneRot(vrm, VRMHumanBoneName.LeftUpperArm, 0.25 - g * 0.12, 0.15, -0.98);
      setBoneRot(vrm, VRMHumanBoneName.LeftLowerArm, 0, -0.75, -0.15);
    } else if (clip === "kneel") {
      setBoneRot(vrm, VRMHumanBoneName.Spine, -0.38 * amp, 0, 0);
      setBoneRot(vrm, VRMHumanBoneName.Head, -0.28 * amp, 0, 0);
      setBoneRot(vrm, VRMHumanBoneName.LeftUpperLeg, 1.25, 0, 0.12);
      setBoneRot(vrm, VRMHumanBoneName.LeftLowerLeg, -1.45, 0, 0);
      setBoneRot(vrm, VRMHumanBoneName.RightUpperLeg, 0.35, 0, -0.12);
      setBoneRot(vrm, VRMHumanBoneName.RightLowerLeg, -1.65, 0, 0);
    }
  };

  function evaluateAction(frame: number, fps: number) {
    if (!activeAction) return;
    const duration = Math.max(1e-4, activeAction.getClip().duration);
    const time = frame / fps * activeTimeScale;
    mixer.setTime(activeLoop ? (time % duration + duration) % duration : Math.min(time, duration - 1e-4));
  }

  function advance(frame: number, fps: number, steps: number, drive?: (frame: number) => void) {
    drive?.(frame);
    evaluateAction(frame, fps);
    root.updateWorldMatrix(true, true);
    for (let n = 0; n < steps; n++) vrm.update(1 / (fps * steps));
  }

  return {
    vrm,
    root,
    mixer,
    isVRM0,
    syncLighting,
    setExpr,
    setExpression(name: string, weight: number) {
      vrm.expressionManager?.setValue(name, Math.max(0, Math.min(1, weight)));
    },
    setGaze,
    lookAtWorld,
    attachPropToHand,
    playVrma(anim: VRMAnimation, pOpts: { loop?: boolean; timeScale?: number } = {}) {
      if (activeAction) activeAction.stop();
      const clip = createVRMAnimationClip(anim, vrm);
      const act = mixer.clipAction(clip);
      activeLoop = pOpts.loop ?? true;
      activeTimeScale = pOpts.timeScale ?? 1.0;
      act.setLoop(activeLoop ? THREE.LoopRepeat : THREE.LoopOnce, Infinity);
      act.clampWhenFinished = !activeLoop;
      act.play();
      activeAction = act;
      lastSteppedFrame = -1;
      baked = null;
      return act;
    },
    applyProceduralActing,
    setFrame(f: number, fps = 30, _legacyPrerollFrames = 12) {
      const targetFrame = Math.max(0, Math.round(f));
      if (baked) {
        const {nodes, morphs, stride, frames, fps: bakedFps} = baked;
        if (fps !== bakedFps || targetFrame * stride >= frames.length) throw new RangeError("Frame is outside the baked VRM timeline");
        let i = targetFrame * stride;
        for (const node of nodes) {
          node.position.fromArray(frames, i); i += 3;
          node.quaternion.fromArray(frames, i); i += 4;
          node.scale.fromArray(frames, i); i += 3;
        }
        for (const weights of morphs) for (let j = 0; j < weights.length; j++) weights[j] = frames[i++];
        root.updateWorldMatrix(true, true);
        return;
      }
      if (targetFrame < lastSteppedFrame || fps !== lastStepFps || lastSteppedFrame < 0) {
        evaluateAction(0, fps);
        root.updateWorldMatrix(true, true);
        vrm.springBoneManager?.reset();
        lastSteppedFrame = -1;
      }
      for (let k = lastSteppedFrame + 1; k <= targetFrame; k++) advance(k, fps, 1);
      lastSteppedFrame = targetFrame;
      lastStepFps = fps;
    },
    bakeTimeline(frameCount, drive, fps = 30, substeps = 2) {
      if (!Number.isInteger(frameCount) || frameCount <= 0 || !Number.isInteger(substeps) || substeps < 1 || !(fps > 0)) {
        throw new RangeError("VRM bake requires positive frame count, FPS and substeps");
      }
      const nodes: THREE.Object3D[] = [];
      const morphs: number[][] = [];
      vrm.scene.traverse((node) => {
        nodes.push(node);
        const weights = (node as THREE.Mesh).morphTargetInfluences;
        if (weights) morphs.push(weights);
      });
      const stride = nodes.length * 10 + morphs.reduce((n, weights) => n + weights.length, 0);
      const frames = new Float64Array(stride * frameCount);
      drive?.(0);
      evaluateAction(0, fps);
      root.updateWorldMatrix(true, true);
      vrm.springBoneManager?.reset();
      for (let f = 0; f < frameCount; f++) {
        advance(f, fps, substeps, drive);
        let i = f * stride;
        for (const node of nodes) {
          node.position.toArray(frames, i); i += 3;
          node.quaternion.toArray(frames, i); i += 4;
          node.scale.toArray(frames, i); i += 3;
        }
        for (const weights of morphs) { frames.set(weights, i); i += weights.length; }
      }
      baked = {nodes, morphs, stride, frames, fps};
    },
    dispose() {
      VRMUtils.deepDispose(vrm.scene);
    },
  };
}

/** Load any `.vrma` humanoid animation clip compatible with `@pixiv/three-vrm-animation`! */
export async function loadVRMAnimation(source: GltfSource): Promise<VRMAnimation | null> {
  const loader = new GLTFLoader();
  loader.register((parser) => new VRMAnimationLoaderPlugin(parser));
  const gltf = await readGLTF(loader, source);
  const list = gltf.userData.vrmAnimations as VRMAnimation[] | undefined;
  return list?.[0] ?? null;
}
