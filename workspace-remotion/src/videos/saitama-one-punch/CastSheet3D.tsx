// Stage 4 Mandatory 2.5D Layered SVG Character Showcase (1600x1000, 7 plates: frames 0..6)
//   f0: Guest 2.5D Character Showcase (Front Idle | Action Pose | Flipped View | Desaturated Horror State)
//   f1: Guest Extreme Face Close-Ups (Crisp Base Portrait | Intense Awakened State)
//   f2: Locked Channel MC Showcase (Mahoraga 700K Style: Normal | Power Eyes | Shock | Wince)
//   f3: Full Cast Canon Height Lineup (Guest + Locked Channel MC side-by-side!)
//   f4: Guest Live Facial Expressions Sheet A (SMIRK | GRIN | SHOUT | SHOCK)
//   f5: Guest Live Facial Expressions Sheet B (INTENSE | SERIOUS | WINCE | SMUG CLOSED)
//   f6: Hand-Grip & Back-Prop Socket Alignment (3D Signature Weapons / Wheels on 2.5D Puppets!)
import React, { useEffect, useMemo, useState } from "react";
import * as THREE from "three";
import { AbsoluteFill, continueRender, delayRender, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { ThreeCanvas } from "@remotion/three";
import { useThree } from "@react-three/fiber";
import { EffectComposer } from "@react-three/postprocessing";
import { BlendFunction, BloomEffect, ToneMappingEffect, ToneMappingMode } from "postprocessing";
import { NOINK } from "../bridge/ink";
import { ANIME_LIGHT } from "./anime_mat_core";
import { AnimePuppet2D, loadLayeredSVGPuppet } from "./puppet2d_core";
import { buildGuestPuppet2D } from "./puppet2d_guest";
import { buildMCPuppet2D } from "./puppet2d_mc";

const STUDIO_MSAA = 4;

const makeStudioBloom = () =>
  new BloomEffect({
    blendFunction: BlendFunction.ADD,
    intensity: 0.48,
    luminanceThreshold: 1.0,
    luminanceSmoothing: 0.2,
    mipmapBlur: true,
    levels: 6,
    radius: 0.6,
  });

function makePedestal(radius = 0.62, ringColor = "#9d2cff"): THREE.Group {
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
    new THREE.MeshBasicMaterial({ color: new THREE.Color(ringColor).multiplyScalar(2.2) })
  );
  ring.rotation.x = Math.PI * 0.5;
  ring.position.y = 0.004;
  ring.layers.set(NOINK);
  g.add(ring);
  return g;
}

const StudioScene: React.FC<{ guestPuppets: AnimePuppet2D[] }> = ({ guestPuppets }) => {
  const f = useCurrentFrame();
  const { camera } = useThree();

  const world = useMemo(() => {
    let guestCursor = 0;
    const nextGuest = (opts: Parameters<typeof buildGuestPuppet2D>[0] = {}) => {
      const p = guestPuppets[guestCursor++];
      if (p) {
        if (opts.expr) p.setExpr(opts.expr, 0, false, false);
        return p;
      }
      return buildGuestPuppet2D(opts);
    };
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

    root.add(new THREE.HemisphereLight("#e8deff", "#26183a", 0.95));
    const key = new THREE.DirectionalLight("#fff8ee", 2.2);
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

    // Stage 0: Guest 2.5D Puppet 4-Panel Showcase
    {
      const s = stages[0];
      const xs = [-1.95, -0.65, 0.65, 1.95];
      xs.forEach((x) => {
        const p = makePedestal(0.54, "#b438ff");
        p.position.x = x;
        s.add(p);
      });
      const g1 = nextGuest({ intense: false });
      g1.setPose("idle", 0);
      g1.root.position.set(xs[0], 0, 0);
      s.add(g1.root);

      const g2 = nextGuest({ intense: true });
      g2.setPose("power_point", 0.2);
      g2.root.position.set(xs[1], 0, 0);
      s.add(g2.root);

      const g3 = nextGuest({ intense: false });
      g3.setPose("punch", 0.45);
      g3.setFlipX(true);
      g3.root.position.set(xs[2], 0, 0);
      s.add(g3.root);

      const g4 = nextGuest({ intense: true });
      g4.setPose("slump", 0);
      g4.setExpr("serious", 0, false, false);
      g4.setSaturation(0.08);
      g4.root.position.set(xs[3], 0, 0);
      s.add(g4.root);
    }

    // Stage 1: Guest Dual Extreme Face Close-Ups
    {
      const s = stages[1];
      const gL = nextGuest({ intense: false, expr: "deadpan" });
      gL.setPose("idle", 0);
      gL.root.position.set(-0.42, 0, 0);
      s.add(gL.root);

      const gR = nextGuest({ intense: true, expr: "intense", form: "awakened" });
      gR.setPose("idle", 0.1);
      gR.root.position.set(0.42, 0, 0);
      s.add(gR.root);
    }

    // Stage 2: Locked Channel MC (Mahoraga 700K Style) 4-Panel Showcase
    {
      const s = stages[2];
      const xs = [-1.95, -0.65, 0.65, 1.95];
      xs.forEach((x) => {
        const p = makePedestal(0.54, "#c840ff");
        p.position.x = x;
        s.add(p);
      });
      const m1 = buildMCPuppet2D({ powerEyes: false });
      m1.setPose("idle", 0);
      m1.setExpr("smirk", 0, false, false);
      m1.root.position.set(xs[0], 0, 0);
      s.add(m1.root);

      const m2 = buildMCPuppet2D({ powerEyes: true });
      m2.setPose("power_aura", 0);
      m2.setExpr("grin", 0, false, false);
      m2.root.position.set(xs[1], 0, 0);
      s.add(m2.root);

      const m3 = buildMCPuppet2D({ powerEyes: true });
      m3.setPose("shock", 0);
      m3.setExpr("shock", 0, false, false);
      m3.root.position.set(xs[2], 0, 0);
      s.add(m3.root);

      const m4 = buildMCPuppet2D({ powerEyes: false });
      m4.setPose("wince", 0);
      m4.setExpr("wince", 0, false, false);
      m4.root.position.set(xs[3], 0, 0);
      s.add(m4.root);
    }

    // Stage 3: Full Cast Canon Height Lineup
    {
      const s = stages[3];
      s.add(makePedestal(1.75, "#b438ff"));
      const guest = nextGuest({ intense: false });
      guest.setPose("power_point", 0.2);
      guest.root.position.set(-0.62, 0, 0.05);
      s.add(guest.root);

      const mc = buildMCPuppet2D({ powerEyes: true });
      mc.setPose("wake_orb", 0.1);
      mc.root.position.set(0.68, 0, 0.05);
      s.add(mc.root);
    }

    // Stage 4 & Stage 5: Guest Live 8-Expression Facial Showcase Sheets
    const exprGroups: [string[], number][] = [
      [["deadpan", "grin", "shout", "shock"], 4],
      [["intense", "serious", "wince", "smug_closed"], 5],
    ];
    for (const [exprs, stIdx] of exprGroups) {
      const s = stages[stIdx];
      const xs = [-0.90, -0.30, 0.30, 0.90];
      exprs.forEach((ex, i) => {
        const g = nextGuest({ intense: false });
        g.setPose("idle", 0);
        g.setExpr(ex, 0, false, false);
        g.root.position.set(xs[i], 0, 0);
        s.add(g.root);
      });
    }

    // Stage 6: Hand-Grip & Back-Prop Socket Alignment Showcase
    {
      const s = stages[6];
      const gCombat = nextGuest({ intense: true });
      gCombat.setPose("punch", 0.4);
      gCombat.setHandPose("R", "fist");
      gCombat.root.position.set(-0.48, 0, 0);
      s.add(gCombat.root);

      const mAction = buildMCPuppet2D({ powerEyes: true });
      mAction.setPose("wake_orb", 0.15);
      mAction.root.position.set(0.48, 0, 0);
      s.add(mAction.root);
    }

    return { root, stages };
  }, [guestPuppets]);

  const idx = Math.max(0, Math.min(6, f));
  world.stages.forEach((sg, i) => {
    sg.visible = i === idx;
  });

  ANIME_LIGHT.uLightDir.value.set(0.45, 0.72, 0.62).normalize();
  ANIME_LIGHT.uRimBoost.value = idx === 1 || idx >= 4 ? 1.15 : 1.0;

  const cam = camera as THREE.PerspectiveCamera;
  cam.up.set(0, 1, 0);
  if (idx === 0 || idx === 2) {
    cam.position.set(0, 1.12, 4.95);
    cam.fov = 34;
    cam.lookAt(0, 1.04, 0);
  } else if (idx === 1) {
    cam.position.set(0, 1.56, 1.65);
    cam.fov = 30;
    cam.lookAt(0, 1.52, 0.04);
  } else if (idx === 4 || idx === 5) {
    cam.position.set(0, 1.56, 2.75);
    cam.fov = 30;
    cam.lookAt(0, 1.52, 0.04);
  } else if (idx === 6) {
    cam.position.set(0, 1.16, 1.95);
    cam.fov = 28;
    cam.lookAt(0, 1.12, 0.08);
  } else {
    cam.position.set(0, 1.18, 4.35);
    cam.fov = 35;
    cam.lookAt(0, 1.08, 0);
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
    title: "GUEST CHARACTER — 2.5D LAYERED SVG PUPPET TURNAROUND",
    cols: ["FRONT IDLE", "POWER ACTION", "FLIPPED PUNCH", "DESATURATED STATE"],
  },
  {
    title: "GUEST CHARACTER — EXTREME FACE & LAYERED INK CLOSE-UPS",
    cols: ["BASE EXPRESSION (SMIRK)", "AWAKENED STATE (INTENSE)"],
  },
  {
    title: "LOCKED CHANNEL MC — MAHORAGA 700K STYLE 2.5D PUPPET",
    cols: ["IDLE SMIRK", "AWAKENED POWER EYES", "SHOCK RECOIL", "PAIN WINCE"],
  },
  {
    title: "FULL CAST CANON HEIGHT & STYLE LINEUP",
    cols: ["GUEST SVG CHARACTER", "LOCKED CHANNEL MC (~1.74m)"],
  },
  {
    title: "GUEST CHARACTER — LIVE FACIAL EXPRESSIONS (SET A)",
    cols: ["SMIRK", "GRIN", "SHOUT (BATTLE CRY)", "SHOCK"],
  },
  {
    title: "GUEST CHARACTER — LIVE FACIAL EXPRESSIONS (SET B)",
    cols: ["INTENSE", "SERIOUS", "WINCE (> <)", "SMUG CLOSED (^ ^)"],
  },
  {
    title: "CAST HAND SOCKETS & 3D SIGNATURE PROP ALIGNMENT",
    cols: ["GUEST HAND / PROP SOCKET", "LOCKED CHANNEL MC HAND STANCE"],
  },
];

export const CastSheet3D: React.FC = () => {
  const f = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const [guestPuppets, setGuestPuppets] = useState<AnimePuppet2D[] | null>(null);
  const [handle] = useState(() => delayRender("Load CastSheet3D forged Saitama SVG"));

  useEffect(() => {
    let alive = true;
    const svgUrl = staticFile("assets/characters/saitama/guest_master.svg");
    fetch(svgUrl)
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.text();
      })
      .then((svgMarkup) =>
        Promise.all(
          Array.from({ length: 16 }, () =>
            loadLayeredSVGPuppet(svgMarkup, {
              heightM: 1.74,
              pxHeight: 1500,
              defaultExpr: "deadpan",
              codeFace: {
                enabled: true,
                eyeColor: "#5e4a42",
                powerEyeColor: "#ff6b35",
                powerEffect: "serious_shadow",
              },
            })
          )
        )
      )
      .then((list) => {
        if (alive) {
          setGuestPuppets(list);
          continueRender(handle);
        }
      })
      .catch(() => {
        if (alive) {
          setGuestPuppets([]);
          continueRender(handle);
        }
      });
    return () => {
      alive = false;
    };
  }, [handle]);

  const meta = LABELS[Math.max(0, Math.min(LABELS.length - 1, f))];
  if (!guestPuppets) return <AbsoluteFill style={{ background: "#0b0716" }} />;
  return (
    <AbsoluteFill style={{ background: "#0b0716" }}>
      <ThreeCanvas
        width={width}
        height={height}
        shadows
        gl={{ antialias: false, stencil: false, powerPreference: "high-performance", toneMappingExposure: 1.0 }}
        camera={{ fov: 34, near: 0.1, far: 150 }}
      >
        <StudioScene guestPuppets={guestPuppets} />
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
        {meta.cols.map((c, idx) => (
          <div
            key={idx}
            style={{
              textAlign: "center",
              fontFamily: "sans-serif",
              fontSize: 15,
              fontWeight: 700,
              color: "#e9dcff",
              background: "rgba(18, 12, 34, 0.72)",
              padding: "6px 10px",
              borderRadius: 8,
              border: "1px solid rgba(180, 120, 255, 0.35)",
            }}
          >
            {c}
          </div>
        ))}
      </div>
    </AbsoluteFill>
  );
};
