// Voidmetric 2.5D — Episode Guest / Transformation Character Puppet Template (`v7.5`)
// DEFAULT WORKFLOW (ZERO AI EXPRESSION IMAGES & ZERO BROKEN ELBOW/KNEE CUTS!):
//   1. Generate ONLY ONE Mahoraga-style stickman-cartoon A-pose base image on pure `#FFFFFF` background.
//   2. Forge into an 8-layer (+ optional `cloak_back`) unbroken GPU-bendable limb SVG with auto-blanked code faceplate:
//        python scripts/whatif_cli.py forge-puppet-svg \
//          --input base.png \
//          --out-svg workspace-remotion/public/assets/characters/<char_id>/guest_master.svg \
//          --debug-png projects/<slug>/ref_pack/cast/<char_id>/puppet_debug.png
//   3. Validate with `python scripts/whatif_cli.py check-puppet-svg --svg ...` and inspect `--debug-png`!
//
// Unbroken GPU-Bendable Skeleton Convention (`DEFAULT_SVG_LAYER_SPECS`):
//   leg_R/L (unbroken + `data-knee-x/y` smooth GPU knee bend!), arm_R/L (unbroken + `data-elbow-x/y` smooth GPU elbow bend!),
//   hand_R/L (separate articulated wrists locked to bent cuffs!), torso, optional cloak_back,
//   head (`data-code-face="1"` for live Canvas2D expressions, blinking, lip-sync & eye VFX!)
import { AnimePuppet2D, CodeFaceOptions, PuppetExpr, buildVectorPuppet2D, loadLayeredSVGPuppet } from "./puppet2d_core";

export type GuestPuppetOpts = {
  intense?: boolean;
  expr?: PuppetExpr;
  form?: string;
  heightM?: number;
  codeFace?: CodeFaceOptions;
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
 * Async unbroken GPU-bendable `.svg` guest loader with live code-driven facial expressions (call inside outer Remotion `delayRender()`!).
 * Falls back cleanly to `buildGuestPuppet2D` when no `.svg` URL is supplied.
 */
export async function loadGuestPuppet2D(svgUrl?: string, opts: GuestPuppetOpts = {}): Promise<AnimePuppet2D> {
  if (svgUrl) {
    try {
      return await loadLayeredSVGPuppet(svgUrl, {
        heightM: opts.heightM ?? 1.78,
        defaultExpr: opts.expr ?? (opts.intense ? "intense" : "neutral"),
        defaultForm: opts.form ?? "base",
        codeFace: opts.codeFace,
      });
    } catch {
      // Fall through cleanly to vector starter
    }
  }
  return buildGuestPuppet2D(opts);
}
