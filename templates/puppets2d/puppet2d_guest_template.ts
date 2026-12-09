// Voidmetric 2.5D — Episode Guest / Transformation Character Puppet Template
// Replace with your character's Google Flow **Nano Banana 3 SVG Editor** layered `.svg` export
// saved under `workspace-remotion/public/assets/characters/<char_id>/guest_master.svg`!
//
// Layer ID convention inside your Nano Banana 3 layered SVG:
//   cloak_back, hair_back, leg_R, leg_L (or legs), torso, arm_R, arm_L, hand_R, hand_L,
//   head, face_neutral, face_smirk, face_grin, face_serious, face_intense, face_shout,
//   face_shock, face_wince, face_smug_closed, hair_front
import { AnimePuppet2D, PuppetExpr, buildVectorPuppet2D, loadLayeredSVGPuppet } from "./puppet2d_core";

export type GuestPuppetOpts = {
  intense?: boolean;
  expr?: PuppetExpr;
  form?: string;
  heightM?: number;
};

/** Synchronous 2.5D vector fallback / graybox guest puppet (customize palette & overlays per character!). */
export function buildGuestPuppet2D(opts: GuestPuppetOpts = {}): AnimePuppet2D {
  const puppet = buildVectorPuppet2D({
    heightM: opts.heightM ?? 1.78,
    skinColor: "#f5d0b5",
    hairColor: "#dce4f4",
    eyeColor: "#2490ff",
    powerEyeColor: "#a855ff",
    powerEyes: opts.intense ?? false,
    jacketColor: "#1d243b",
    shirtColor: "#eceef4",
    pantsColor: "#161a2b",
    shoeColor: "#222536",
    inkColor: "#111018",
  });
  puppet.setExpr(opts.expr ?? (opts.intense ? "intense" : "smirk"), 0, false, false);
  if (opts.form) puppet.setForm(opts.form);
  return puppet;
}

/**
 * Async Nano Banana 3 layered `.svg` guest loader (call inside outer Remotion `delayRender()`!).
 * Falls back cleanly to `buildGuestPuppet2D` when no `.svg` URL is supplied.
 */
export async function loadGuestPuppet2D(svgUrl?: string, opts: GuestPuppetOpts = {}): Promise<AnimePuppet2D> {
  if (svgUrl) {
    try {
      return await loadLayeredSVGPuppet(svgUrl, {
        heightM: opts.heightM ?? 1.78,
        defaultExpr: opts.expr ?? (opts.intense ? "intense" : "smirk"),
        defaultForm: opts.form ?? "base",
      });
    } catch {
      // Fall through cleanly to vector starter
    }
  }
  return buildGuestPuppet2D(opts);
}
