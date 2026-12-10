import React from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { EpisodeShort } from "./EpisodeShort";
import { IMPACT_FRAMES, SHOTS, TOTAL, XFADE, layersAt } from "./story";
import * as story from "./story";

const storyMod = story as { LOOK_CHECK_FRAMES?: number[]; VFX_COMPARE_FRAMES?: number[]; VISUAL_BEATS?: { f: number }[] };
const authored = storyMod.LOOK_CHECK_FRAMES ?? [];
const visualBeats = (storyMod.VISUAL_BEATS ?? []).map((b) => b.f);
const cuts = SHOTS.flatMap(({ a, b }) => [a, Math.floor((a + b - 1) / 2), b - 1]);
const dissolves = SHOTS.filter(({ a }) => layersAt(a).length > 1).flatMap(({ a, id }) => {
  const reach = (XFADE[id] ?? 0) / 2;
  return [Math.ceil(a - reach), a, Math.ceil(a + reach) - 1, Math.ceil(a + reach)];
});
const impacts = IMPACT_FRAMES.flatMap(({ f, dur }) => [f - 1, ...Array.from({length: dur}, (_, i) => f + i), f + dur]);
const frames = new Set([...authored, ...visualBeats, ...cuts, ...dissolves, ...impacts].filter((f) => Number.isInteger(f) && f >= 0 && f < TOTAL));
const minimum = Math.min(16, TOTAL);
for (let i = 0; frames.size < minimum && i < minimum; i++) {
  frames.add(Math.round((i * (TOTAL - 1)) / Math.max(1, minimum - 1)));
}
export const LOOK_FRAMES = [...frames].filter((f) => f < TOTAL).sort((a, b) => a - b);

const openEnd = Math.min(84, TOTAL - 1);
const openCadence = Array.from({ length: Math.floor(openEnd / 6) + 1 }, (_, i) => i * 6);
const openShots = SHOTS.flatMap(({ a, b }) => [a, b - 1]).filter((f) => f >= 0 && f <= openEnd);
const openBeats = [...visualBeats, ...IMPACT_FRAMES.map(({ f }) => f)].filter((f) => f >= 0 && f <= openEnd);
export const OPENING_STRIP_FRAMES = [...new Set([...openCadence, ...openShots, ...openBeats])]
  .filter((f) => Number.isInteger(f) && f >= 0 && f < TOTAL)
  .sort((a, b) => a - b);

const vfxFallback = [...new Set([...visualBeats, ...IMPACT_FRAMES.map(({ f }) => f), ...SHOTS.map(({ a, b }) => Math.floor((a + b - 1) / 2))])]
  .filter((f) => Number.isInteger(f) && f >= 0 && f < TOTAL)
  .sort((a, b) => a - b)
  .slice(0, 8);
export const VFX_COMPARE_FRAMES = (
  storyMod.VFX_COMPARE_FRAMES?.filter((f) => Number.isInteger(f) && f >= 0 && f < TOTAL) ?? vfxFallback
).sort((a, b) => a - b);

export const LookCheck3D: React.FC = () => {
  const f = useCurrentFrame();
  const target = LOOK_FRAMES[Math.max(0, Math.min(LOOK_FRAMES.length - 1, f))];
  return <EpisodeShort frameOverride={target} />;
};

export const OpeningStrip3D: React.FC = () => {
  const f = useCurrentFrame();
  const target = OPENING_STRIP_FRAMES[Math.max(0, Math.min(OPENING_STRIP_FRAMES.length - 1, f))];
  return <EpisodeShort frameOverride={target} />;
};

const panelLabelStyle: React.CSSProperties = {
  position: "absolute",
  top: 12,
  left: 12,
  padding: "4px 8px",
  borderRadius: 6,
  background: "rgba(11, 7, 22, 0.78)",
  border: "1px solid rgba(167, 139, 250, 0.45)",
  color: "#f8fafc",
  fontFamily: "sans-serif",
  fontSize: 13,
  fontWeight: 700,
  pointerEvents: "none",
};

export const VfxCompare3D: React.FC = () => {
  const f = useCurrentFrame();
  const list = VFX_COMPARE_FRAMES.length ? VFX_COMPARE_FRAMES : [0];
  const target = list[Math.max(0, Math.min(list.length - 1, f))];
  return (
    <AbsoluteFill style={{ display: "flex", flexDirection: "row", background: "#0b0618" }}>
      <div style={{ position: "relative", width: 540, height: 960, overflow: "hidden" }}>
        <EpisodeShort frameOverride={target} renderWidth={540} renderHeight={960} />
        <div style={panelLabelStyle}>{`VFX ON · f${target}`}</div>
      </div>
      <div style={{ position: "relative", width: 540, height: 960, overflow: "hidden", borderLeft: "2px solid #38bdf8" }}>
        <EpisodeShort frameOverride={target} vfxDisabled hideSubtitles renderWidth={540} renderHeight={960} />
        <div style={panelLabelStyle}>{`VFX OFF (FACE/CONTACT REF) · f${target}`}</div>
      </div>
    </AbsoluteFill>
  );
};
