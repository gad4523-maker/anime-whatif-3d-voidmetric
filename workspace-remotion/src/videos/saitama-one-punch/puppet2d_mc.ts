// Voidmetric 2.5D — Locked Channel MC Puppet (Viral 700K-View Mahoraga MC Style!)
// Automatically loads `public/assets/characters/mc/mc_master.svg` (exported from Google Flow Nano Banana 3 SVG Editor)
// via `loadMCPuppet2D(...)`, OR runs instantaneously with the built-in bold-ink vector Mahoraga MC via `buildMCPuppet2D(...)`.
import { AnimePuppet2D, buildVectorPuppet2D, loadLayeredSVGPuppet } from "./puppet2d_core";

export type MCPuppetOpts = {
  powerEyes?: boolean;
  powerColor?: string;
  heightM?: number;
};

/** Synchronous locked 2.5D Channel MC puppet (spiky dark hair, dark hoodie over white tee, slim pants, ~1.74 m). */
export function buildMCPuppet2D(opts: MCPuppetOpts = {}): AnimePuppet2D {
  return buildVectorPuppet2D({
    heightM: opts.heightM ?? 1.74,
    skinColor: "#f3c7a2",
    hairColor: "#1a2030",
    eyeColor: "#2c2420",
    powerEyeColor: opts.powerColor ?? "#f5c438",
    powerEyes: opts.powerEyes ?? false,
    jacketColor: "#222633",
    shirtColor: "#f2f4f8",
    pantsColor: "#181a24",
    shoeColor: "#242632",
    inkColor: "#111018",
  });
}

/**
 * Load the locked Channel MC from a Nano Banana 3 SVG Editor layered export (`public/assets/characters/mc/mc_master.svg`),
 * falling back cleanly to `buildMCPuppet2D` if no custom SVG has been placed yet.
 */
export async function loadMCPuppet2D(svgUrl?: string, opts: MCPuppetOpts = {}): Promise<AnimePuppet2D> {
  if (svgUrl) {
    try {
      return await loadLayeredSVGPuppet(svgUrl, { heightM: opts.heightM ?? 1.74 });
    } catch {
      // Fall through cleanly to built-in Mahoraga-style vector MC
    }
  }
  return buildMCPuppet2D(opts);
}
