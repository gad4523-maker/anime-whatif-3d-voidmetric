import React from "react";
import { useCurrentFrame } from "remotion";
import { EpisodeShort } from "./EpisodeShort";
import { SHOTS, TOTAL, layersAt } from "./story";
import * as story from "./story";

const authored = (story as { LOOK_CHECK_FRAMES?: number[] }).LOOK_CHECK_FRAMES ?? [];
const cuts = SHOTS.flatMap(({ a, b }) => [a, Math.floor((a + b - 1) / 2), b - 1]);
const dissolves = SHOTS.filter(({ a }) => layersAt(a).length > 1).map(({ a }) => a);
const frames = new Set([...authored, ...cuts, ...dissolves].filter((f) => Number.isInteger(f) && f >= 0 && f < TOTAL));
const minimum = Math.min(16, TOTAL);
for (let i = 0; frames.size < minimum && i < minimum; i++) {
  frames.add(Math.round((i * (TOTAL - 1)) / Math.max(1, minimum - 1)));
}
export const LOOK_FRAMES = [...frames].filter((f) => f < TOTAL).sort((a, b) => a - b);

export const LookCheck3D: React.FC = () => {
  const f = useCurrentFrame();
  const target = LOOK_FRAMES[Math.max(0, Math.min(LOOK_FRAMES.length - 1, f))];
  return <EpisodeShort frameOverride={target} />;
};
