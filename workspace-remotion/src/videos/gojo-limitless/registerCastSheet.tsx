import React from "react";
import { Composition, registerRoot } from "remotion";
import { CastSheet3D } from "./CastSheet3D";

const CastReviewRoot: React.FC = () => (
  <Composition id="EpisodeCastSheet3D" component={CastSheet3D} durationInFrames={7} fps={30}
    width={1600} height={1000} />
);

registerRoot(CastReviewRoot);

