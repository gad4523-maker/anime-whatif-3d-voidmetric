// Voidmetric 2.5D — Episode Short Composition for "What If You Woke Up As Saitama?"
// Preloads our forged 9-layer unbroken GPU-bendable Saitama SVG puppet per ShotView inside `delayRender()`
// (caching SVG markup cleanly so zero duplicate fetches AND zero Three.js object stealing during XFADE dissolves!),
// plays mastered `-14.5 LUFS` audio (`mix.wav`), and runs full Sakuga + Karaoke Subtitles!
import React, { useEffect, useMemo, useState } from "react";
import * as THREE from "three";
import { AbsoluteFill, Audio, continueRender, delayRender, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { ThreeCanvas } from "@remotion/three";
import { useFrame, useThree } from "@react-three/fiber";
import { EffectComposer } from "@react-three/postprocessing";
import { BlendFunction, BloomEffect, ToneMappingEffect, ToneMappingMode } from "postprocessing";
import { InkPass } from "../bridge/ink";
import { LensBlur } from "../bridge/lensblur";
import { WhipBlur } from "../bridge/whipblur";
import { GradeEffect } from "../bridge/grade";
import type { GradeBlend } from "../bridge/grade";
import { FilmOpticsEffect } from "../bridge/filmoptics";
import type { FilmOpticsFrame } from "../bridge/filmoptics";
import { KuwaharaEffect } from "../bridge/kuwahara";
import { createChromaticAO } from "../bridge/ao";
import { getEpisodeLight } from "./lights";
import type { LightBlend } from "./lights";
import { EpisodeWorld } from "./world";
import { AnimePuppet2D, loadLayeredSVGPuppet } from "./puppet2d_core";
import {
  HIT_STOPS,
  IMPACT_FRAMES,
  KITE_BOLTS,
  SLASH_CUTS,
  SPEEDLINES,
  TOTAL,
  USE_CHROMAO,
  camAt,
  dofAt,
  flashAt,
  kuwaharaAt,
  layersAt,
  lightForShot,
  shockwaveAt,
} from "./story";
import * as story from "./story";
import { computeWhipVelUV } from "./cam3d_core";
import { SakugaOverlay, applyHitStop, impactFilterAt } from "./sakuga_fx";
import { SubtitlesOverlay } from "./Subtitles";

export const EPISODE_FRAMES = TOTAL;

const EFFECT_MSAA = Math.max(2, 4);

let cachedSaitamaSvgPromise: Promise<string> | null = null;
function fetchSaitamaSvgOnce(): Promise<string> {
  if (!cachedSaitamaSvgPromise) {
    cachedSaitamaSvgPromise = fetch(staticFile("assets/characters/saitama/guest_master.svg")).then((r) => {
      if (!r.ok) throw new Error(`HTTP ${r.status} fetching Saitama SVG`);
      return r.text();
    });
  }
  return cachedSaitamaSvgPromise;
}

const makeBloom = () => {
  const b = new BloomEffect({
    blendFunction: BlendFunction.ADD,
    intensity: 0.62,
    luminanceThreshold: 1.0,
    luminanceSmoothing: 0.18,
    mipmapBlur: true,
    levels: 6,
    radius: 0.64,
  });
  const mip = b.mipmapBlurPass;
  const setSize = mip.setSize.bind(mip);
  mip.setSize = (w: number, h: number) => {
    const workingHeight = Math.min(h, 1920);
    setSize(Math.max(1, Math.round((workingHeight * w) / Math.max(h, 1))), Math.max(1, workingHeight));
  };
  return b;
};

const fwd = new THREE.Vector3();
const controls = story as {
  opticsAt?: (id: number, f: number) => FilmOpticsFrame | undefined;
  gradeBlendAt?: (id: number, f: number) => GradeBlend | undefined;
  lightBlendAt?: (id: number, f: number) => LightBlend | undefined;
  framingFrameAt?: (f: number) => number;
  cameraCutBetween?: (id: number, a: number, b: number) => boolean;
  THUMB_FRAME?: number;
};
const animationAt = controls.framingFrameAt ?? ((f: number) => applyHitStop(f, HIT_STOPS));

function updateGrade(fx: GradeEffect, id: number, f: number, layers: ReturnType<typeof layersAt>) {
  const blend = controls.gradeBlendAt?.(id, f);
  if (blend) {
    fx.set(blend.from, blend.to, blend.t);
    return;
  }
  const spatial = controls.lightBlendAt?.(id, f);
  if (spatial) {
    fx.set(getEpisodeLight(spatial.from).grade, getEpisodeLight(spatial.to).grade, spatial.t);
    return;
  }
  const a = getEpisodeLight(lightForShot(layers[0].id, f)).grade;
  const b = layers[1];
  fx.set(a, b ? getEpisodeLight(lightForShot(b.id, f)).grade : undefined, b?.alpha);
}

function updateOptics(fx: FilmOpticsEffect, id: number, f: number, layers: ReturnType<typeof layersAt>) {
  const authored = controls.opticsAt?.(id, f);
  if (authored && "t" in authored) {
    fx.setFrame(authored.from, authored.to ?? {}, authored.t);
    return;
  }
  const over = layers[1];
  if (over) {
    const a = controls.opticsAt?.(layers[0].id, f);
    const b = controls.opticsAt?.(over.id, f);
    if ((!a || !("t" in a)) && (!b || !("t" in b))) {
      fx.setFrame(a, b ?? {}, over.alpha);
      return;
    }
  }
  fx.setFrame(authored);
}

function whipAt(id: number, f: number): [number, number] {
  const active = (sample: number) => sample >= 0 && sample < TOTAL
    && layersAt(sample).some((layer) => layer.id === id && layer.alpha > 0);
  const a = active(f - 0.25) ? f - 0.25 : f;
  const b = active(f + 0.25) ? f + 0.25 : f;
  const from = animationAt(a), to = animationAt(b);
  if (a === b || controls.cameraCutBetween?.(id, from, to)) return [0, 0];
  return computeWhipVelUV(camAt(id, from, a), camAt(id, to, b), 9 / 16, b - a);
}

const Inner: React.FC<{
  id: number;
  frame: number;
  msaa: number;
  preEffects: boolean;
  vfxDisabled: boolean;
  guestPuppet: AnimePuppet2D;
}> = ({ id, frame: f, msaa, preEffects, vfxDisabled, guestPuppet }) => {
  const { camera, scene } = useThree();
  const world = useMemo(() => new EpisodeWorld(guestPuppet), [guestPuppet]);

  const fx = useMemo(
    () => ({
      ao: USE_CHROMAO ? createChromaticAO(scene, camera, { aoRadius: 0.85, intensity: 1.35, color: "#22183a", halfRes: true }) : null,
      ink: new InkPass(scene, camera as THREE.PerspectiveCamera, {
        color: "#05040a",
        widthNear: 4.4,
        widthFar: 2.8,
        creaseScale: 0.76,
      }),
      lens: new LensBlur({ maxCoC: 22, nearScale: 1.2 }),
      bloom: makeBloom(),
      whip: new WhipBlur(),
      tone: new ToneMappingEffect({ mode: ToneMappingMode.NEUTRAL }),
      grade: new GradeEffect(getEpisodeLight("base").grade, 1.0),
      kuwahara: new KuwaharaEffect({ strength: 0.0, radius: 3.0 }),
      optics: new FilmOpticsEffect({
        halationAmount: 0.18,
        halationTint: "#ffdfc2",
        cornerCA: 0.75,
        blackLift: 0.010,
        grainAmount: 0.0,
        grainCellPx: 1.5,
      }),
    }),
    [camera, scene]
  );

  useEffect(
    () => () => {
      if (fx.ao && typeof fx.ao.dispose === "function") fx.ao.dispose();
      if (typeof fx.ink.dispose === "function") fx.ink.dispose();
      else InkPass.prototype.dispose.call(fx.ink);
      if (typeof fx.lens.dispose === "function") fx.lens.dispose();
      if (typeof fx.whip.dispose === "function") fx.whip.dispose();
      if (typeof fx.kuwahara.dispose === "function") fx.kuwahara.dispose();
      if (typeof fx.optics.dispose === "function") fx.optics.dispose();
      fx.optics.streak.dispose();
      fx.bloom.dispose();
      fx.tone.dispose();
      fx.grade.dispose();
    },
    [fx]
  );

  useFrame(() => {
    const cam = camera as THREE.PerspectiveCamera;
    const animF = animationAt(f);
    const target = world.update(id, animF, cam, scene, f, vfxDisabled);
    const d = dofAt(id, animF);
    cam.getWorldDirection(fwd);
    fx.lens.focus = d.focusDist ?? Math.max(0.4, target.clone().sub(cam.position).dot(fwd));
    fx.lens.cInf = d.cInf;
    fx.whip.vel.set(...whipAt(id, f));
    const layers = layersAt(f);
    updateGrade(fx.grade, id, f, layers);
    updateOptics(fx.optics, id, f, layers);
    const kuw = kuwaharaAt(f);
    fx.kuwahara.strength = kuw.strength;
    fx.kuwahara.radius = kuw.radius;
    fx.optics.seed = f;
    fx.optics.setShockwave(preEffects || vfxDisabled ? null : shockwaveAt(f));
  });

  const passes = useMemo(
    () => [
      ...(fx.ao ? [<primitive key="ao" object={fx.ao} />] : []),
      <primitive key="ink" object={fx.ink} />,
      <primitive key="pre" object={fx.lens.pre} />,
      <primitive key="lens" object={fx.lens.main} />,
      <primitive key="streak" object={fx.optics.streak} />,
      <primitive key="bloom" object={fx.bloom} />,
      <primitive key="whip" object={fx.whip} />,
      <primitive key="tone" object={fx.tone} />,
      <primitive key="grade" object={fx.grade} />,
      <primitive key="kuwahara" object={fx.kuwahara} />,
      <primitive key="optics" object={fx.optics} />,
    ],
    [fx]
  );

  return (
    <>
      <primitive object={world.root} dispose={null} />
      <EffectComposer multisampling={msaa} frameBufferType={THREE.HalfFloatType}>{passes}</EffectComposer>
    </>
  );
};

const ShotView: React.FC<{
  id: number;
  alpha: number;
  frame: number;
  filter: string;
  msaa: number;
  preEffects: boolean;
  vfxDisabled: boolean;
}> = ({ id, alpha, frame, filter, msaa, preEffects, vfxDisabled }) => {
  const { width, height } = useVideoConfig();
  const [handle] = useState(() => delayRender(`load-saitama-svg-slot`));
  const [guestPuppet, setGuestPuppet] = useState<AnimePuppet2D | null>(null);

  useEffect(() => {
    let alive = true;
    fetchSaitamaSvgOnce()
      .then((svgMarkup) =>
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
      .then((p) => {
        if (!alive) {
          p.dispose();
          return;
        }
        setGuestPuppet(p);
        continueRender(handle);
      })
      .catch((err) => {
        console.error("Failed to load Saitama SVG puppet:", err);
        continueRender(handle);
      });
    return () => {
      alive = false;
    };
  }, [handle]);

  if (!guestPuppet) return null;

  return (
    <AbsoluteFill style={{ opacity: alpha, filter }}>
      <ThreeCanvas
        width={width}
        height={height}
        shadows
        gl={{ antialias: false, stencil: false, powerPreference: "high-performance", toneMappingExposure: 1.0 }}
        camera={{ fov: 40, near: 0.12, far: 1200 }}
      >
        <Inner
          id={id}
          frame={frame}
          msaa={msaa}
          preEffects={preEffects}
          vfxDisabled={vfxDisabled}
          guestPuppet={guestPuppet}
        />
      </ThreeCanvas>
    </AbsoluteFill>
  );
};

export type EpisodeShortProps = {
  frameOverride?: number;
  hideSubtitles?: boolean;
  msaa?: number;
  episodeSlug?: string;
  preEffects?: boolean;
  vfxDisabled?: boolean;
};

export const EpisodeShort: React.FC<EpisodeShortProps> = ({
  frameOverride,
  hideSubtitles = false,
  msaa = EFFECT_MSAA,
  preEffects = false,
  vfxDisabled = false,
}) => {
  const curF = useCurrentFrame();
  const f = frameOverride ?? curF;
  const fl = flashAt(f);
  const imp = impactFilterAt(f, IMPACT_FRAMES);
  const playAudio = frameOverride === undefined;
  return (
    <AbsoluteFill style={{ background: "#0b0618" }}>
      {playAudio && <Audio src={staticFile("audio/saitama-one-punch_mix.wav")} />}
      {layersAt(f).filter((l) => l.alpha > 0).map((l, i) => (
        <ShotView
          key={i ? "over" : "base"}
          id={l.id}
          alpha={l.alpha}
          frame={f}
          filter={preEffects || vfxDisabled ? "none" : imp.filter}
          msaa={Math.max(2, Math.floor(msaa))}
          preEffects={preEffects}
          vfxDisabled={vfxDisabled}
        />
      ))}
      {!preEffects && !vfxDisabled && (
        <SakugaOverlay
          frame={f}
          impacts={IMPACT_FRAMES}
          speedlines={SPEEDLINES}
          kiteBolts={KITE_BOLTS}
          slashCuts={SLASH_CUTS}
          flash={fl}
        />
      )}
      {!hideSubtitles && <SubtitlesOverlay frameOverride={f} />}
    </AbsoluteFill>
  );
};

export const EpisodeThumb: React.FC<{ thumbFrame?: number }> = ({ thumbFrame = controls.THUMB_FRAME ?? 768 }) => (
  <EpisodeShort frameOverride={thumbFrame} hideSubtitles />
);
