// Voidmetric v8.3 — Stage 4 Pure Code-Drawn Multi-Angle Cast Showcase (1600x1000, 7 plates: frames 0..6, ZERO Image Generators!)
//   f0: Hero Character 4-Panel Showcase (Front Neutral | Serious/Power Glare | Side-Profile Planted IK Sprint | Panic/Action)
//   f1: Hero Extreme Face Close-Ups (Clean Base Portrait | Awakened / Power Eye Glare)
//   f2: Channel Artstyle Versatility Lineup (Johnny Ref Match | Saitama | Gojo | Crimson Monster — pure code!)
//   f3: Episode Cast Height & Silhouette Lineup (Hero + Supporting Cast side-by-side in 3D!)
//   f4: Live Expressions Sheet A (SMIRK | GRIN | SHOUT | SHOCK)
//   f5: Live Expressions Sheet B (INTENSE | SERIOUS | WINCE | DEADPAN SIDE-EYE)
//   f6: Side-Profile Planted 2-Bone IK Stride Cycle (4 phases across 1 full run cycle — zero foot-sliding!)
import React, { useMemo } from "react";
import * as THREE from "three";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { ThreeCanvas } from "@remotion/three";
import { useThree } from "@react-three/fiber";
import { EffectComposer } from "@react-three/postprocessing";
import { BlendFunction, BloomEffect, ToneMappingEffect, ToneMappingMode } from "postprocessing";
import { NOINK } from "../bridge/ink";
import { CHAR } from "../bridge/shade";
import {
  VoidmetricStage,
  CharacterSpec,
  RigPlace,
  RigExpr,
  SPEC_JOHNNY,
  SPEC_SAITAMA,
  SPEC_GOJO,
  SPEC_CRIMSON_TITAN,
} from "./voidmetric_rig_core";
import * as castMod from "./cast_specs";

const STUDIO_MSAA = {{MSAA_SAMPLES}};

const makeStudioBloom = () =>
  new BloomEffect({
    blendFunction: BlendFunction.ADD,
    intensity: 0.45,
    luminanceThreshold: 1.0,
    luminanceSmoothing: 0.2,
    mipmapBlur: true,
    levels: 5,
    radius: 0.6,
  });

const PLATE_TITLES = [
  "F0 — HERO MULTI-ANGLE SHOWCASE (FRONT | POWER | SIDE IK | PANIC)",
  "F1 — HERO EXTREME FACE CLOSE-UPS (BASE | AWAKENED POWER EYES)",
  "F2 — VOIDMETRIC v8.3 ORIGINAL ARTSTYLE VERSATILITY (100% PURE CODE)",
  "F3 — CAST SILHOUETTE & CANON HEIGHT LINEUP",
  "F4 — LIVE EXPRESSIONS SHEET A (SMIRK | GRIN | SHOUT | SHOCK)",
  "F5 — LIVE EXPRESSIONS SHEET B (INTENSE | SERIOUS | WINCE | SIDE-EYE)",
  "F6 — SIDE-PROFILE PLANTED 2-BONE IK STRIDE PHASES (0% | 25% | 50% | 75%)",
];

function getEpisodeSpecs(): { hero: CharacterSpec; lineup: CharacterSpec[] } {
  const m = castMod as unknown as { HERO_SPEC?: CharacterSpec; CAST_SPECS?: CharacterSpec[] };
  const hero = m.HERO_SPEC ?? SPEC_JOHNNY;
  const lineup = m.CAST_SPECS && m.CAST_SPECS.length >= 2 ? m.CAST_SPECS : [SPEC_JOHNNY, SPEC_SAITAMA, SPEC_GOJO, SPEC_CRIMSON_TITAN];
  return { hero, lineup };
}

const StudioScene: React.FC = () => {
  const f = useCurrentFrame();
  const { camera } = useThree();

  const { root, stage, sunDir } = useMemo(() => {
    const r = new THREE.Group();
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(36, 36),
      new THREE.MeshStandardMaterial({ color: "#151224", roughness: 0.65, metalness: 0.2 }),
    );
    floor.rotation.x = -Math.PI * 0.5;
    floor.position.y = -0.02;
    floor.receiveShadow = true;
    floor.layers.set(NOINK);
    r.add(floor);

    const grid = new THREE.GridHelper(24, 24, "#4b3878", "#241b3d");
    grid.position.y = -0.015;
    grid.layers.set(NOINK);
    r.add(grid);

    r.add(new THREE.HemisphereLight("#eef2ff", "#2c2246", 1.1));
    const key = new THREE.DirectionalLight("#fff8ee", 2.1);
    key.position.set(4, 7, 6);
    r.add(key);

    return { root: r, stage: new VoidmetricStage(r), sunDir: new THREE.Vector3(0.45, 0.72, 0.52).normalize() };
  }, []);

  const cam = camera as THREE.PerspectiveCamera;
  const idx = Math.max(0, Math.min(6, f));
  if (idx === 1) {
    cam.position.set(0, 1.56, 2.35);
    cam.lookAt(0, 1.54, 0);
  } else {
    cam.position.set(0, 1.25, 5.2);
    cam.lookAt(0, 1.15, 0);
  }
  cam.fov = 38;
  cam.updateProjectionMatrix();
  cam.updateMatrixWorld();
  cam.layers.enable(NOINK);

  CHAR.uCharTint.value.set(1, 1, 1);
  CHAR.uCharShade.value = 0.85;
  CHAR.uGrad.value = 0.04;
  CHAR.uBodyGrad.value = 0.04;
  CHAR.uSideTint.value.set(0.92, 0.94, 0.98);

  const { hero, lineup } = getEpisodeSpecs();
  const xs4 = [-2.05, -0.68, 0.68, 2.05];
  const places: RigPlace[] = [];

  if (idx === 0) {
    places.push(
      { spec: hero, x: xs4[0], y: 0, z: 0, front: { mode: "stand", expr: "neutral" } },
      { spec: hero, x: xs4[1], y: 0, z: 0, front: { mode: "guard", expr: "intense", t: 0.4 } },
      { spec: hero, x: xs4[2], y: 0, z: 0, side: true, sideOpts: { mode: "sprint", phase: 0.18, expr: "serious", wind: 2.0 } },
      { spec: hero, x: xs4[3], y: 0, z: 0, front: { mode: "panic", expr: "shock", sweat: true } },
    );
  } else if (idx === 1) {
    places.push(
      { spec: hero, x: -0.52, y: 0, z: 0, front: { mode: "stand", expr: "neutral" } },
      { spec: hero, x: 0.52, y: 0, z: 0, front: { mode: "stand", expr: "intense", t: 0.5 } },
    );
  } else if (idx === 2) {
    [SPEC_JOHNNY, SPEC_SAITAMA, SPEC_GOJO, SPEC_CRIMSON_TITAN].forEach((sp, i) => {
      places.push({ spec: sp, x: xs4[i], y: 0, z: 0, front: { mode: i === 2 ? "guard" : "stand", expr: i === 3 ? "shout" : i === 2 ? "intense" : "neutral" } });
    });
  } else if (idx === 3) {
    lineup.slice(0, 4).forEach((sp, i) => {
      const n = Math.min(4, lineup.length);
      const x = ((i - (n - 1) / 2) * 1.45);
      places.push({ spec: sp, x, y: 0, z: 0, front: { mode: "stand", expr: "neutral" } });
    });
  } else if (idx === 4) {
    (["smirk", "grin", "shout", "shock"] as RigExpr[]).forEach((expr, i) => {
      places.push({ spec: hero, x: xs4[i], y: 0, z: 0, front: { mode: "stand", expr } });
    });
  } else if (idx === 5) {
    (["intense", "serious", "wince", "sideeye"] as RigExpr[]).forEach((expr, i) => {
      places.push({ spec: hero, x: xs4[i], y: 0, z: 0, front: { mode: "stand", expr, look: expr === "sideeye" ? 1.15 : 0, t: 0.4 } });
    });
  } else {
    [0.0, 0.25, 0.5, 0.75].forEach((phase, i) => {
      places.push({ spec: hero, x: xs4[i], y: 0, z: 0, side: true, sideOpts: { mode: "sprint", phase, expr: "serious", wind: 1.8 } });
    });
  }

  stage.render(places, [], cam, sunDir, false);

  return (
    <>
      <primitive object={root} dispose={null} />
      <EffectComposer multisampling={Math.max(2, STUDIO_MSAA)}>
        <primitive object={makeStudioBloom()} dispose={null} />
        <primitive object={new ToneMappingEffect({ mode: ToneMappingMode.NEUTRAL })} dispose={null} />
      </EffectComposer>
    </>
  );
};

export const CastSheet3D: React.FC = () => {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill style={{ background: "#120e1e" }}>
      <ThreeCanvas
        width={1600}
        height={1000}
        gl={{ antialias: false, stencil: false, powerPreference: "high-performance", toneMappingExposure: 1.0 }}
        camera={{ fov: 38, near: 0.1, far: 120 }}
      >
        <StudioScene />
      </ThreeCanvas>
      <AbsoluteFill style={{ pointerEvents: "none", justifyContent: "flex-start", alignItems: "center", paddingTop: 22 }}>
        <div
          style={{
            background: "rgba(13,12,18,0.88)",
            color: "#ffe866",
            fontFamily: "'Arial Black', sans-serif",
            fontSize: 24,
            padding: "10px 22px",
            borderRadius: 10,
            border: "2px solid #ffffff",
          }}
        >
          {PLATE_TITLES[Math.max(0, Math.min(6, f))]}
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
