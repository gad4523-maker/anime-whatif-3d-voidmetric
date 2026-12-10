import React, { useEffect, useMemo } from "react";
import * as THREE from "three";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { ThreeCanvas } from "@remotion/three";
import { useThree } from "@react-three/fiber";
import { EffectComposer } from "@react-three/postprocessing";
import { BlendFunction, BloomEffect, ToneMappingEffect, ToneMappingMode } from "postprocessing";
import { NOINK } from "../bridge/ink";
import { ANIME_LIGHT, AnimeRig3D } from "./rig3d_core";
import { buildGuestRig3D } from "./rig3d_guest";
import { buildMCRig3D } from "./rig3d_mc";
import { buildTakeawayCup, fitGojoBlindfold, fitMCSunglasses, solveEyewearPinch } from "./episode_props";

const STUDIO_MSAA = 4;
const CHAR_LIGHT_CAMERA_BIAS = 0.32;
const POWER_BLUE = "#6ce2ff";
const EXPRS = [
  ["smirk", "grin", "shout", "shock"],
  ["intense", "snarl", "pain", "smug_closed"],
];
const PANELS = [
  {title: "Gojo Satoru", detail: "Adult teacher • Uniform and silhouette", labels: ["Front", "Technique stance", "Rear three-quarter", "Rig axes"]},
  {title: "Gojo Satoru", detail: "Six Eyes • Sculpt and eye reveal", labels: ["Open-eye portrait", "Profile • Nose, jaw, collar"]},
  {title: "Channel MC", detail: "Existing hero • Accessory variations", labels: ["Uncovered eyes", "Blackout sunglasses", "Rear three-quarter", "Rig axes"]},
  {title: "Cast scale", detail: "Common floor and camera distance", labels: ["Gojo Satoru • Adult", "Channel MC"]},
  {title: "Gojo Satoru", detail: "Expressions • Sheet 1", labels: ["Smirk", "Grin", "Shout", "Shock"]},
  {title: "Gojo Satoru", detail: "Expressions • Sheet 2", labels: ["Intense", "Snarl", "Wince", "Eyes closed"]},
  {title: "Prop contacts", detail: "Grip clearances at the reveal poses", labels: ["Gojo • Cloth pinch", "MC • Hinge pinch", "Coffee cup • World-owned"]},
];
const VIEW = [
  { centerY: 1.00, halfHeight: 1.34 },
  { centerY: 1.78, halfHeight: 0.32 },
  { centerY: 0.97, halfHeight: 1.27 },
  { centerY: 1.02, halfHeight: 1.34 },
  { centerY: 1.62, halfHeight: 0.47 },
  { centerY: 1.62, halfHeight: 0.47 },
  { centerY: 1.64, halfHeight: 0.39 },
];

function addStand(scene: THREE.Group, x: number, width: number) {
  const body = new THREE.Mesh(
    new THREE.CylinderGeometry(width, width + 0.015, 0.042, 56),
    new THREE.MeshStandardMaterial({ color: "#242c45", roughness: 0.75, metalness: 0.1 }),
  );
  body.position.set(x, -0.026, 0);
  body.layers.set(NOINK);
  scene.add(body);
}

function makeStage(frame: number, panel?: number) {
  const root = new THREE.Group();
  const faceCleanups: (() => void)[] = [];
  root.add(new THREE.HemisphereLight("#e8eaff", "#343957", 1.0));
  const light = new THREE.DirectionalLight("#fff7eb", 2.15);
  light.position.set(-2.1, 4.9, 4.1);
  root.add(light);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(28, 28),
    new THREE.MeshStandardMaterial({color: "#101628", roughness: 0.99}));
  floor.rotation.x = -Math.PI * 0.5;
  floor.position.y = -0.046;
  floor.layers.set(NOINK);
  root.add(floor);

  const gojo = (x: number, turn: number, pose: string, intensity = false) => {
    const rig = buildGuestRig3D({ intense: intensity });
    rig.setPose(pose, 0);
    rig.root.position.x = x;
    rig.root.rotation.y = turn;
    root.add(rig.root);
    faceCleanups.push(rig.disposeFace);
    return rig;
  };
  const mc = (x: number, turn: number, pose: string, powerEyes = false) => {
    const rig = buildMCRig3D({ powerEyes, powerColor: POWER_BLUE });
    rig.setPose(pose, 0);
    rig.root.position.x = x;
    rig.root.rotation.y = turn;
    root.add(rig.root);
    return rig;
  };
  const showEyes = (rig: AnimeRig3D) => {
    const glasses = rig.root.getObjectByName("mc_glasses");
    if (glasses) glasses.visible = false;
  };
  if (frame === 0) {
    const columns = [-1.63, -0.54, 0.54, 1.63];
    columns.forEach((x) => addStand(root, x, 0.41));
    fitGojoBlindfold(gojo(columns[0], 0.04, "idle"));
    fitGojoBlindfold(gojo(columns[1], -0.48, "domain_sign", true));
    fitGojoBlindfold(gojo(columns[2], 2.53, "idle"));
    gojo(columns[3], -0.17, "a_pose").setXRayRig(true);
  } else if (frame === 1) {
    const left = gojo(-0.265, 0.12, "idle", true);
    const right = gojo(0.245, -1.33, "idle");
    left.setExpr?.("intense", -1, false);
    right.setExpr?.("neutral", -1, false);
    right.setGaze?.(-0.18, 0);
  } else if (frame === 2) {
    const columns = [-1.53, -0.51, 0.51, 1.53];
    columns.forEach((x) => addStand(root, x, 0.39));
    showEyes(mc(columns[0], 0.03, "power_aura", true));
    fitMCSunglasses(mc(columns[1], -0.46, "idle_casual"));
    mc(columns[2], 2.50, "idle_casual");
    mc(columns[3], -0.12, "a_pose").setXRayRig(true);
  } else if (frame === 3) {
    addStand(root, -1.05, 0.47);
    addStand(root, 1.05, 0.47);
    fitGojoBlindfold(gojo(-1.05, 0.08, "idle"));
    mc(1.05, -0.08, "idle_casual");
  } else if (frame === 4 || frame === 5) {
    EXPRS[frame - 4].forEach((expr, i) => {
      const guest = gojo([-0.57, -0.19, 0.19, 0.57][i], [0.25, 0.09, -0.09, -0.25][i], "idle");
      guest.joints.head.rotation.x = [0, -0.045, 0.02, -0.025][i];
      guest.setExpr?.(expr, -1, false);
    });
  } else if (panel === 0 || panel === 1) {
    let pinch;
    if (panel === 0) {
      const guest = gojo(0, 0.21, "idle", true);
      guest.setExpr?.("intense", -1, false);
      pinch = solveEyewearPinch(guest, fitGojoBlindfold(guest, true), "blindfold");
    } else {
      const protagonist = mc(0, 0.23, "idle_casual", true);
      protagonist.setExpr?.("power", -1, false);
      pinch = solveEyewearPinch(protagonist, fitMCSunglasses(protagonist, true), "glasses");
    }
    const {contact, seatedDisplacementM, padSeparationM} = pinch;
    if (!contact.pass || seatedDisplacementM > 0.01 || padSeparationM > 0.018) {
      throw new Error("Cast sheet pinch alignment failed: " + JSON.stringify(pinch));
    }
    console.info("Stage 4 contact plate: " + JSON.stringify(pinch));
  } else {
    const cup = buildTakeawayCup();
    cup.root.position.set(-0.018, 1.65, 0);
    cup.root.rotation.set(0.13, -0.49, -0.50);
    cup.root.scale.setScalar(2.55);
    cup.lid.position.set(0.051, 0.080, -0.003);
    cup.lid.rotation.set(0.25, 0.25, -0.23);
    root.add(cup.root);
  }
  return { root, faceCleanups };
}

const CONTACT_VIEW = [
  { centerX: -0.027, centerY: 1.771, halfHeight: 0.337 },
  { centerX: 0.012, centerY: 1.587, halfHeight: 0.418 },
  { centerX: 0.061, centerY: 1.671, halfHeight: 0.403 },
];

const Studio: React.FC<{plate: number; panel?: number}> = ({plate, panel}) => {
  const { camera, size } = useThree();
  const stage = useMemo(() => makeStage(plate, panel), [plate, panel]);
  useEffect(() => () => stage.faceCleanups.forEach((dispose) => dispose()), [stage]);
  const cameraView = panel === undefined ? VIEW[plate] : CONTACT_VIEW[panel];
  const centerX = panel === undefined ? 0 : CONTACT_VIEW[panel].centerX;
  const cam = camera as THREE.OrthographicCamera;
  const halfWidth = cameraView.halfHeight * size.width / size.height;
  cam.left = -halfWidth;
  cam.right = halfWidth;
  cam.top = cameraView.halfHeight;
  cam.bottom = -cameraView.halfHeight;
  cam.position.set(centerX, cameraView.centerY, 5);
  cam.lookAt(centerX, cameraView.centerY, 0);
  cam.updateProjectionMatrix();
  cam.updateMatrixWorld();
  cam.layers.enable(NOINK);

  ANIME_LIGHT.uLightDir.value.set(-0.46, 0.66, 0.70).normalize()
    .lerp(new THREE.Vector3(0, 0, 1), CHAR_LIGHT_CAMERA_BIAS).normalize();
  ANIME_LIGHT.uKeyColor.value.set("#fff6f0");
  ANIME_LIGHT.uAmbientTint.value.set("#b6bcd7");
  ANIME_LIGHT.uRimTint.value.set("#c8dfff");
  ANIME_LIGHT.uRimBoost.value = 0.85;
  const fx = useMemo(() => ({
    bloom: new BloomEffect({ blendFunction: BlendFunction.ADD, intensity: 0.16,
      mipmapBlur: true, levels: 5, luminanceThreshold: 1.2 }),
    tone: new ToneMappingEffect({ mode: ToneMappingMode.NEUTRAL }),
  }), []);
  return <>
    <primitive object={stage.root} dispose={null} />
    <EffectComposer multisampling={STUDIO_MSAA}>
      <primitive object={fx.bloom} />
      <primitive object={fx.tone} />
    </EffectComposer>
  </>;
};

export const CastSheet3D: React.FC = () => {
  const plate = Math.min(6, useCurrentFrame());
  const {width, height} = useVideoConfig();
  const meta = PANELS[plate];
  return (
    <AbsoluteFill style={{ background: "radial-gradient(ellipse at 50% 43%, #283653 0%, #171f35 50%, #101523 86%)",
      color: "#eff4ff", fontFamily: "Segoe UI, sans-serif" }}>
      {plate === 6 ? (
        <div style={{position: "absolute", inset: "97px 12px 66px", display: "grid",
          gridTemplateColumns: "repeat(3, 1fr)", gap: 8}}>
          {CONTACT_VIEW.map((_, panel) => (
            <div key={panel} style={{position: "relative", overflow: "hidden",
              border: "1px solid #8398bc33", background: "radial-gradient(ellipse, #273751, #131c30)"}}>
              <ThreeCanvas width={Math.floor((width - 40) / 3)} height={height - 163} orthographic
                camera={{near: 0.01, far: 70}} gl={{antialias: false, alpha: true, powerPreference: "high-performance"}}>
                <Studio plate={plate} panel={panel} />
              </ThreeCanvas>
            </div>
          ))}
        </div>
      ) : (
        <ThreeCanvas width={width} height={height} orthographic
          camera={{near: 0.01, far: 70}} gl={{antialias: false, alpha: true, powerPreference: "high-performance"}}>
          <Studio plate={plate} />
        </ThreeCanvas>
      )}
      <div style={{position: "absolute", inset: "25px 36px auto", display: "flex", justifyContent: "space-between",
        alignItems: "flex-end", borderBottom: "1px solid #8398bc66", paddingBottom: 12}}>
        <div style={{fontSize: 45, fontWeight: 620, letterSpacing: -0.8, lineHeight: 1}}>{meta.title}</div>
        <div style={{fontSize: 21, color: "#c3d4f0"}}>{meta.detail}</div>
      </div>
      <div style={{position: "absolute", inset: "auto 0 0", height: 66, display: "grid",
        gridTemplateColumns: "repeat(" + meta.labels.length + ",1fr)", alignItems: "center",
        background: "#0d1424", borderTop: "1px solid #8398bc55"}}>
        {meta.labels.map((label) => <div key={label} style={{textAlign: "center", color: "#dde8ff",
          fontSize: 22, fontWeight: 560}}>{label}</div>)}
      </div>
    </AbsoluteFill>
  );
};

