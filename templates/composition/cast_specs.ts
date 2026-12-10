// Voidmetric v8.3 — Episode Character Specs (Pure Code-Drawn, Zero Image Generators!)
// Edit HERO_SPEC and CAST_SPECS in Stage 4 to design every named character, villain, or monster
// for this episode in our locked flat-cel thick-ink channel artstyle (`references/artstyle_reference_master.jpg`).
// Both Stage 4 (`CastSheet3D.tsx`) and Stage 6 (`cast.ts`) import directly from this file!
import {
  CharacterSpec,
  SPEC_CRIMSON_TITAN,
  SPEC_GOJO,
  SPEC_JOHNNY,
  SPEC_SAITAMA,
} from "./voidmetric_rig_core";

export const HERO_SPEC: CharacterSpec = SPEC_JOHNNY;

export const CAST_SPECS: CharacterSpec[] = [
  HERO_SPEC,
  SPEC_SAITAMA,
  SPEC_GOJO,
  SPEC_CRIMSON_TITAN,
];
