import React from "react";
import { Composition } from "remotion";
import { CastSheet3D } from "./videos/saitama-one-punch/CastSheet3D";
// BEGIN PRODUCTION
import { EpisodeShort, EpisodeThumb, EPISODE_FRAMES } from "./videos/saitama-one-punch/EpisodeShort";
import {
  LookCheck3D,
  LOOK_FRAMES,
  OpeningStrip3D,
  OPENING_STRIP_FRAMES,
  VfxCompare3D,
  VFX_COMPARE_FRAMES,
} from "./videos/saitama-one-punch/LookCheck3D";
// END PRODUCTION

export const RemotionRoot: React.FC = () => {
  return (
    <>
      <Composition
        id="EpisodeCastSheet3D"
        component={CastSheet3D}
        durationInFrames={7}
        fps={30}
        width={1600}
        height={1000}
      />
      {/* BEGIN PRODUCTION */}
      <Composition
        id="EpisodeLookCheck3D"
        component={LookCheck3D}
        durationInFrames={LOOK_FRAMES.length}
        fps={30}
        width={540}
        height={960}
      />
      <Composition
        id="EpisodeOpeningStrip3D"
        component={OpeningStrip3D}
        durationInFrames={Math.max(1, OPENING_STRIP_FRAMES.length)}
        fps={30}
        width={540}
        height={960}
      />
      <Composition
        id="EpisodeVfxCompare3D"
        component={VfxCompare3D}
        durationInFrames={Math.max(1, VFX_COMPARE_FRAMES.length)}
        fps={30}
        width={1080}
        height={960}
      />
      <Composition
        id="EpisodeThumb"
        component={EpisodeThumb}
        durationInFrames={1}
        fps={30}
        width={1080}
        height={1920}
      />
      <Composition
        id="EpisodeShort1080"
        component={EpisodeShort}
        calculateMetadata={({ props }) => ({ props: { ...props, episodeSlug: "saitama-one-punch" } })}
        durationInFrames={EPISODE_FRAMES}
        fps={30}
        width={1080}
        height={1920}
      />
      <Composition
        id="EpisodeShort2K"
        component={EpisodeShort}
        calculateMetadata={({ props }) => ({ props: { ...props, episodeSlug: "saitama-one-punch" } })}
        durationInFrames={EPISODE_FRAMES}
        fps={30}
        width={1440}
        height={2560}
      />
      {/* END PRODUCTION */}
    </>
  );
};
