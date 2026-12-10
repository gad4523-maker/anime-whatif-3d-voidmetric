// Stage 4 Mandatory 3D Character Rig Studio Showcase (1600x1000, 7 plates: frames 0..6)
//   f0: Asta (1.55 m) 4-Panel Turnaround + Black Asta Sword Stance + X-Ray Skeleton
//   f1: Asta 3-Angle Extreme Face & 90-Deg Profile Neck Close-Up (Base Front | 3/4 Black Asta | 90-Deg Profile)
//   f2: Liebe (1.50 m) 4-Panel Turnaround + Wings/Tail + X-Ray Skeleton
//   f3: Full Cast Canon Height Lineup (Asta 1.55 m | Black Asta | Liebe 1.50 m | Locked Channel MC 1.74 m)
//   f4: Asta Live Facial Expressions Sheet A (SMIRK | GRIN | SHOUT | SHOCK)
//   f5: Asta Live Facial Expressions Sheet B (INTENSE | SNARL | PAIN | SMUG CLOSED)
//   f6: Close-Up Sword-Hilt, Guard Clearance, Finger Wrap & Five-Leaf Grimoire Palm Grip Crops
import React, { useMemo } from "react";
import * as THREE from "three";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { ThreeCanvas } from "@remotion/three";
import { useThree } from "@react-three/fiber";
import { EffectComposer } from "@react-three/postprocessing";
import { BlendFunction, BloomEffect, ToneMappingEffect, ToneMappingMode } from "postprocessing";
import { NOINK } from "../bridge/ink";
import { ANIME_LIGHT } from "./rig3d_core";
import { buildGuestRig3D } from "./rig3d_guest";
import { buildLiebeRig3D } from "./rig3d_liebe";
import { buildMCRig3D } from "./rig3d_mc";
import { solveGripTransform } from "./props3d_core";
import { createAstaGripContactSpec } from "./props3d_asta";

const STUDIO_MSAA = 4;

const makeStudioBloom = () =>
  new BloomEffect({
    blendFunction: BlendFunction.ADD,
    intensity: 0.45,
    luminanceThreshold: 1.0,
    luminanceSmoothing: 0.2,
    mipmapBlur: true,
    levels: 6,
    radius: 0.55,
  });

function makePedestal(radius = 0.56, ringColor = "#ff2344"): THREE.Group {
  const g = new THREE.Group();
  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(radius, radius * 1.08, 0.08, 36),
    new THREE.MeshStandardMaterial({ color: "#191426", roughness: 0.35, metalness: 0.35 })
  );
  base.position.y = -0.04;
  base.receiveShadow = true;
  base.layers.set(NOINK);
  g.add(base);

  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(radius * 0.96, 0.011, 10, 44),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(ringColor).multiplyScalar(2.0) })
  );
  ring.rotation.x = Math.PI * 0.5;
  ring.position.y = 0.004;
  ring.layers.set(NOINK);
  g.add(ring);
  return g;
}

function makeHeightScaleBackdrop(): THREE.Group {
  const g = new THREE.Group();
  const heights = [0.5, 1.0, 1.5, 1.55, 1.74];
  heights.forEach((h, i) => {
    const col = h === 1.55 ? "#ff4664" : h === 1.74 ? "#64c8ff" : "#5e4e7a";
    const bar = new THREE.Mesh(
      new THREE.BoxGeometry(3.8, i >= 3 ? 0.007 : 0.004, 0.006),
      new THREE.MeshBasicMaterial({ color: col })
    );
    bar.position.set(0, h, -0.42);
    bar.layers.set(NOINK);
    g.add(bar);
  });
  return g;
}

const StudioScene: React.FC = () => {
  const f = useCurrentFrame();
  const { camera } = useThree();

  const world = useMemo(() => {
    const root = new THREE.Group();
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(36, 36),
      new THREE.MeshStandardMaterial({ color: "#120d1f", roughness: 0.65, metalness: 0.25 })
    );
    floor.rotation.x = -Math.PI * 0.5;
    floor.position.y = -0.08;
    floor.receiveShadow = true;
    floor.layers.set(NOINK);
    root.add(floor);

    const grid = new THREE.GridHelper(24, 24, "#3e2668", "#23153c");
    grid.position.y = -0.075;
    grid.layers.set(NOINK);
    root.add(grid);

    root.add(new THREE.HemisphereLight("#efe8ff", "#26183a", 1.0));
    const key = new THREE.DirectionalLight("#fff8ee", 2.25);
    key.position.set(4, 7, 6);
    key.castShadow = true;
    root.add(key);

    const stages: THREE.Group[] = [];
    for (let i = 0; i < 7; i++) {
      const sg = new THREE.Group();
      sg.visible = false;
      root.add(sg);
      stages.push(sg);
    }

    // Stage 0: Asta 4-Panel Turnaround (Base Front | 3/4 Black Asta w/ Sword | Back Base | X-Ray)
    {
      const s = stages[0];
      const xs = [-1.95, -0.65, 0.65, 1.95];
      xs.forEach((x, idx) => {
        const p = makePedestal(0.54, idx === 1 ? "#ff2344" : "#d4a848");
        p.position.x = x;
        s.add(p);
      });
      const a1 = buildGuestRig3D({ blackForm: false });
      a1.setPose("idle", 0);
      a1.root.position.set(xs[0], 0, 0);
      a1.root.rotation.y = 0.06;
      s.add(a1.root);

      const a2 = buildGuestRig3D({ blackForm: true, withSword: true });
      a2.setPose("sword_shoulder", 0.2);
      a2.root.position.set(xs[1], 0, 0);
      a2.root.rotation.y = -0.35;
      s.add(a2.root);
      a2.root.updateMatrixWorld(true);
      if (a2.swordProp) {
        solveGripTransform(createAstaGripContactSpec("sword_shoulder", a2.joints, a2.handR.root, a2.swordProp));
      }

      const a3 = buildGuestRig3D({ blackForm: false });
      a3.setPose("idle", 0);
      a3.root.position.set(xs[2], 0, 0);
      a3.root.rotation.y = Math.PI * 0.92;
      s.add(a3.root);

      const a4 = buildGuestRig3D({ blackForm: false });
      a4.setPose("a_pose", 0);
      a4.setXRayRig(true);
      a4.root.position.set(xs[3], 0, 0);
      a4.root.rotation.y = -0.22;
      s.add(a4.root);
    }

    // Stage 1: Asta 3-Angle Face & Seamless Neck Profile Close-Up (Front | 3/4 Black Asta | 90-Deg Side Profile)
    {
      const s = stages[1];
      const aL = buildGuestRig3D({ blackForm: false, expr: "grin" });
      aL.setPose("idle", 0);
      aL.setExpr?.("grin", -1, false);
      aL.root.position.set(-0.62, 0, 0);
      aL.root.rotation.y = 0.06;
      s.add(aL.root);

      const aC = buildGuestRig3D({ blackForm: true, expr: "snarl" });
      aC.setPose("idle", 0);
      aC.setExpr?.("snarl", -1, false);
      aC.root.position.set(0.0, 0, 0);
      aC.root.rotation.y = -0.46;
      s.add(aC.root);

      const aR = buildGuestRig3D({ blackForm: false, expr: "serious" });
      aR.setPose("idle", 0);
      aR.setExpr?.("serious", -1, false);
      aR.root.position.set(0.62, 0, 0);
      aR.root.rotation.y = -Math.PI * 0.5; // Exact 90-degree right profile verifying zero neck/skull gap!
      s.add(aR.root);
    }

    // Stage 2: Liebe 4-Panel Turnaround
    {
      const s = stages[2];
      const xs = [-1.95, -0.65, 0.65, 1.95];
      xs.forEach((x) => {
        const p = makePedestal(0.54, "#ff2344");
        p.position.x = x;
        s.add(p);
      });
      const l1 = buildLiebeRig3D({ expr: "smirk" });
      l1.setPose("idle", 0);
      l1.root.position.set(xs[0], 0, 0);
      l1.root.rotation.y = 0.06;
      s.add(l1.root);

      const l2 = buildLiebeRig3D({ expr: "grin" });
      l2.setPose("devil_grin", 0.1);
      l2.root.position.set(xs[1], 0, 0);
      l2.root.rotation.y = -0.35;
      s.add(l2.root);

      const l3 = buildLiebeRig3D({ expr: "smirk" });
      l3.setPose("idle", 0);
      l3.root.position.set(xs[2], 0, 0);
      l3.root.rotation.y = Math.PI * 0.88;
      s.add(l3.root);

      const l4 = buildLiebeRig3D({ expr: "neutral" });
      l4.setPose("a_pose", 0);
      l4.setXRayRig(true);
      l4.root.position.set(xs[3], 0, 0);
      l4.root.rotation.y = -0.22;
      s.add(l4.root);
    }

    // Stage 3: Full Cast Canon Height Lineup (Asta Base 1.55m | Black Asta 1.55m | Liebe 1.50m | MC 1.74m)
    {
      const s = stages[3];
      s.add(makePedestal(2.15, "#ff2344"));
      s.add(makeHeightScaleBackdrop());

      const aBase = buildGuestRig3D({ blackForm: false });
      aBase.setPose("idle", 0);
      aBase.root.position.set(-1.35, 0, 0.04);
      aBase.root.rotation.y = 0.14;
      s.add(aBase.root);

      const aBlack = buildGuestRig3D({ blackForm: true, withSword: true });
      aBlack.setPose("sword_shoulder", 0);
      aBlack.root.position.set(-0.45, 0, 0.04);
      aBlack.root.rotation.y = 0.08;
      s.add(aBlack.root);
      aBlack.root.updateMatrixWorld(true);
      if (aBlack.swordProp) {
        solveGripTransform(createAstaGripContactSpec("sword_shoulder", aBlack.joints, aBlack.handR.root, aBlack.swordProp));
      }

      const liebe = buildLiebeRig3D({ expr: "grin" });
      liebe.setPose("devil_grin", 0);
      liebe.root.position.set(0.45, 0, 0.04);
      liebe.root.rotation.y = -0.08;
      s.add(liebe.root);

      const mc = buildMCRig3D({ powerEyes: true });
      mc.setPose("wake_orb", 0.1);
      mc.root.position.set(1.35, 0, 0.04);
      mc.root.rotation.y = -0.18;
      s.add(mc.root);
    }

    // Stage 4 & 5: Asta Live 8-Expression Showcase
    const exprGroups: [string[], number][] = [
      [["smirk", "grin", "shout", "shock"], 4],
      [["intense", "snarl", "pain", "smug_closed"], 5],
    ];
    for (const [exprs, stIdx] of exprGroups) {
      const s = stages[stIdx];
      const xs = [-0.82, -0.275, 0.275, 0.82];
      exprs.forEach((ex, i) => {
        const g = buildGuestRig3D({ blackForm: stIdx === 5 && i === 1 });
        if (g.joints.extra?.wing_R) g.joints.extra.wing_R.visible = false;
        g.setPose("idle", 0);
        g.setExpr?.(ex, -1, false);
        g.root.position.set(xs[i], 0, 0);
        g.root.rotation.y = i < 2 ? 0.08 : -0.08;
        s.add(g.root);
      });
    }

    // Stage 6: Tight Sword-Hilt / Guard / Finger Grip & Five-Leaf Grimoire Palm Crop
    {
      const s = stages[6];

      const gBlock = buildGuestRig3D({ blackForm: false, withSword: true });
      gBlock.setPose("sword_block", 0);
      gBlock.root.position.set(-0.78, 0, 0);
      gBlock.root.rotation.y = 0.16;
      s.add(gBlock.root);
      gBlock.root.updateMatrixWorld(true);
      if (gBlock.swordProp) {
        solveGripTransform(createAstaGripContactSpec("sword_block", gBlock.joints, gBlock.handR.root, gBlock.swordProp));
      }

      const gSlash = buildGuestRig3D({ blackForm: true, withSword: true });
      if (gSlash.joints.extra?.wing_R) gSlash.joints.extra.wing_R.visible = false;
      gSlash.setPose("sword_slash", 0);
      gSlash.root.position.set(0.0, 0, 0);
      gSlash.root.rotation.y = -0.32;
      s.add(gSlash.root);
      gSlash.root.updateMatrixWorld(true);
      if (gSlash.swordProp) {
        solveGripTransform(createAstaGripContactSpec("sword_slash", gSlash.joints, gSlash.handR.root, gSlash.swordProp));
      }

      const gBook = buildGuestRig3D({ blackForm: false, withGrimoire: true, grimoireOpen: 0.72 });
      gBook.setPose("grimoire_hold", 0);
      gBook.root.position.set(0.74, 0, 0);
      gBook.root.rotation.y = -0.34;
      s.add(gBook.root);
      gBook.root.updateMatrixWorld(true);
      if (gBook.grimoireProp) {
        solveGripTransform(createAstaGripContactSpec("grimoire_hold", gBook.joints, gBook.handL.root, gBook.grimoireProp));
      }
    }

    return { root, stages };
  }, []);

  const idx = Math.max(0, Math.min(6, f));
  world.stages.forEach((sg, i) => {
    sg.visible = i === idx;
  });

  ANIME_LIGHT.uLightDir.value.set(0.42, 0.72, 0.62).normalize();
  ANIME_LIGHT.uRimBoost.value = idx === 1 || idx >= 4 ? 1.15 : 1.0;

  const cam = camera as THREE.PerspectiveCamera;
  cam.up.set(0, 1, 0);
  if (idx === 0 || idx === 2) {
    cam.position.set(0, 1.02, 4.95);
    cam.fov = 34;
    cam.lookAt(0, 0.94, 0);
  } else if (idx === 1) {
    // Frame Asta's head + neck + shoulders tightly at ~1.45 m
    cam.position.set(0, 1.47, 1.85);
    cam.fov = 28;
    cam.lookAt(0, 1.44, 0.02);
  } else if (idx === 4 || idx === 5) {
    cam.position.set(0, 1.48, 2.95);
    cam.fov = 28;
    cam.lookAt(0, 1.44, 0.03);
  } else if (idx === 6) {
    // Tight mid-torso/hand/hilt/guard crop around y = 0.88..1.25 m
    cam.position.set(0, 1.06, 2.75);
    cam.fov = 30;
    cam.lookAt(0, 1.00, 0.16);
  } else {
    cam.position.set(0, 1.05, 4.70);
    cam.fov = 34;
    cam.lookAt(0, 0.95, 0);
  }
  cam.updateProjectionMatrix();
  cam.updateMatrixWorld();
  cam.layers.enable(NOINK);

  const fx = useMemo(
    () => ({
      bloom: makeStudioBloom(),
      tone: new ToneMappingEffect({ mode: ToneMappingMode.NEUTRAL }),
    }),
    []
  );
  const passes = useMemo(
    () => [<primitive key="bloom" object={fx.bloom} />, <primitive key="tone" object={fx.tone} />],
    [fx]
  );

  return (
    <>
      <primitive object={world.root} dispose={null} />
      <EffectComposer multisampling={STUDIO_MSAA}>{passes}</EffectComposer>
    </>
  );
};

const LABELS: { title: string; cols: string[] }[] = [
  {
    title: "ASTA (1.55 m) — BASE & BLACK ASTA 4-PANEL TURNAROUND + X-RAY",
    cols: ["BASE FRONT", "3/4 BLACK ASTA + SWORD", "BASE BACK 3/4", "X-RAY SKELETON"],
  },
  {
    title: "ASTA — 3-ANGLE FACE & SEAMLESS NECK PROFILE CLOSE-UP",
    cols: ["FRONT (EMERALD EYES + HEADBAND)", "3/4 BLACK ASTA (HORN + MARK)", "90° SIDE PROFILE (ZERO NECK GAP)"],
  },
  {
    title: "LIEBE (~1.50 m) — GRIMOIRE ANTI-MAGIC DEVIL TURNAROUND",
    cols: ["FRONT", "3/4 DEVIL GRIN", "BACK (WINGS + TAIL)", "X-RAY SKELETON"],
  },
  {
    title: "FULL CAST CANON HEIGHT LINEUP (1.55 m ASTA vs 1.50 m LIEBE vs 1.74 m MC)",
    cols: ["ASTA BASE (1.55 m)", "BLACK ASTA (1.55 m)", "LIEBE (1.50 m)", "CHANNEL MC (1.74 m)"],
  },
  {
    title: "ASTA — LIVE FACIAL EXPRESSIONS (SET A)",
    cols: ["SMIRK", "GRIN", "SHOUT", "SHOCK"],
  },
  {
    title: "ASTA — LIVE FACIAL EXPRESSIONS (SET B)",
    cols: ["INTENSE", "SNARL (BLACK ASTA)", "PAIN", "SMUG CLOSED (^ ^)"],
  },
  {
    title: "CLOSE-UP SWORD HILT, GUARD CLEARANCE & FIVE-LEAF GRIMOIRE GRIPS",
    cols: ["R-HAND BRACED BLOCK (BELOW GUARD)", "SLASH STANCE (+Y OUTWARD BLADE)", "L-PALM FIVE-LEAF GRIMOIRE"],
  },
];

export const CastSheet3D: React.FC = () => {
  const f = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const meta = LABELS[Math.max(0, Math.min(LABELS.length - 1, f))];
  return (
    <AbsoluteFill style={{ background: "#0b0716" }}>
      <ThreeCanvas
        width={width}
        height={height}
        shadows
        gl={{ antialias: false, stencil: false, powerPreference: "high-performance", toneMappingExposure: 1.0 }}
        camera={{ fov: 34, near: 0.1, far: 150 }}
      >
        <StudioScene />
      </ThreeCanvas>
      <div
        style={{
          position: "absolute",
          top: 18,
          left: 28,
          right: 28,
          fontFamily: "sans-serif",
          fontSize: 22,
          fontWeight: 800,
          color: "#f4ecff",
          textShadow: "0 2px 10px rgba(0,0,0,0.85)",
          pointerEvents: "none",
        }}
      >
        {meta.title}
      </div>
      <div
        style={{
          position: "absolute",
          bottom: 18,
          left: 28,
          right: 28,
          display: "grid",
          gridTemplateColumns: `repeat(${meta.cols.length}, 1fr)`,
          gap: 12,
          fontFamily: "sans-serif",
          pointerEvents: "none",
        }}
      >
        {meta.cols.map((c, i) => (
          <div
            key={i}
            style={{
              textAlign: "center",
              fontSize: 15,
              fontWeight: 700,
              color: "#e2d4ff",
              background: "rgba(14, 9, 26, 0.72)",
              border: "1px solid rgba(255, 50, 88, 0.40)",
              borderRadius: 8,
              padding: "6px 10px",
            }}
          >
            {c}
          </div>
        ))}
      </div>
    </AbsoluteFill>
  );
};
