# Voidmetric `v8.3` — Codex / Agent Instructions

This repository is the **Voidmetric `v8.3` Anime What-If 2.5D/3D Shorts Production Pipeline**.

## Mandatory Reading Before Any Episode Work
1. Read `SKILL.md` in full and follow all 7 stages and hard gates.
2. Lock every character design to our official flat-cel thick-ink artstyle in `references/artstyle_reference_master.jpg` and `references/voidmetric_v8_1_artstyle_proof.png`, drawn 100% in code via `voidmetric_rig_core.ts` (`cast_specs.ts` + `VoidmetricStage`, ZERO character image generators, ZERO 3D humanoids).
3. Build every environment in original Shinkai/MAPPA Japanese anime 3D style via `paint3d_core.ts` + `world_kit_core.ts` (`references/voidmetric_v8_2_anime_worlds_proof.png`, physical unlit `NOINK` explainer boards — never generic medieval European cottages unless canon demands Europe).
4. Use `MASTER_PROMPT.md` as the Builder playbook and `REVIEWER_PROMPT.md` for independent review (the Builder must never self-approve `out/reviewer-verdict.json`).
5. **Manga/Novel Spoilers ALWAYS Allowed:** This channel covers full up-to-date manga/light-novel/manhwa canon including all unadapted spoilers. **NEVER pause or ask the user about spoilers** and never hold back canon feats/abilities unless the user explicitly requests anime-only for a specific episode.

## Environment Rules (Codex Cloud vs. Local PC)
- **Codex Cloud (Linux sandbox):** Use `--profile cloud-1080p --bootstrap-remotion`, `EFFECT_MSAA = 2`, `--gl=swangle --concurrency=1` for `CastSheet3D` / `LookCheck3D` stills, run `npm ci` inside `./workspace-remotion` (locked `package-lock.json` is copied automatically), pass all `scripts/whatif_cli.py` gates (`check-script`, `check-ref-pack`, `check-blueprint`, `check-framing`, `check-grips`, `check-camera`, `check-determinism`, `check-beats`, `npx tsc --noEmit`), and package with `whatif_cli.py package-pc --draft` (or `seal-episode` + `package-pc` when all inputs are complete) for native 2K GPU rendering in Voidmetric PC Render Studio.
- **Local Windows PC (`local-2k`):** Use `--profile local-2k`, `EFFECT_MSAA = 4`, `--gl=angle --concurrency=4`, `REMOTION_TMP=F:/remotion-tmp`, keeping dedicated RTX VRAM `<= 6.5 GiB` (hard cap `8 GB`).
