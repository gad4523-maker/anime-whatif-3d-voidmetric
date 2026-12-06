# Stage 3 `ref_pack/` & Rights-Tiers Specification

Every Voidmetric episode keeps its pre-production canon research, asset rights classification, prop socket definitions, and approved media cleanly separated under:

```
projects/<slug>/ref_pack/
  REFERENCE_REQUEST.md           # Scaffolded Stage 3 checklist asking user for 4-angle cast, powers, props, 3+ sets & VO
  manifest.json                  # Required: source locators, canon tier, view status, permitted use, sha256
  cast/<char_id>/landmarks.json  # Schema v1: character_id + views {front, three_quarter, profile, back} + face/body proportions
  props/<prop_id>/socket.json    # Grip origin, palm landmarks, forward/roll axes, guard plane, tolerances
  optics/<power_id>/notes.json   # Canon visuals, readable silhouette rules, forbidden tropes
  look/palette.json              # Shot-level color scripts & sky/ground/key-light ratios (no hardcoded presets)
  bake/<asset_id>/views.json     # Multi-view bake inputs (ONLY bake_allowed or release_allowed sources allowed)
  approved_media/                # Local private-study / bake-cleared assets hashed by manifest.json (never bundled in ZIPs!)
```

---

## 1. Permitted Use & View Status Enums

- **`canon_tier`**: `"primary_manga" | "primary_anime" | "databook_official" | "editorial_summary"`
- **`view_status`**: `"observed" | "inferred" | "unavailable"`
  - Every missing angle (e.g., side profile or back collar) MUST be marked `"inferred"` or `"unavailable"` in `landmarks.json` / `manifest.json` — never invented silently as observed canon.
- **`permitted_use`**:
  - `"link_only"`: URL/locator citation only; **NEVER** downloaded into `public/assets/`, **NEVER** projected onto 3D textures/bakes.
  - `"private_study"`: Local visual reference only (lookdev/proportion study); **NEVER** projected onto 3D textures/bakes or shipped in a commercial release bundle.
  - `"bake_allowed"`: Cleared for projection baking / internal lookdev; must be verified before release unless commercial rights are explicitly cleared.
  - `"release_allowed"`: Commercial release cleared (original procedural, commissioned Blender asset, CC0/permissive verified, or explicitly licensed).
- **Hard Guard:** `whatif_cli.py check-ref-pack` and `voidmetric-pc-renderer/server.py` **BLOCK** any `bake/*/views.json` entry referencing a source ID whose `permitted_use` is `"link_only"` or `"private_study"`.

---

## 2. `manifest.json` Schema (`schema_version: 1`)

```json
{
  "schema_version": 1,
  "slug": "trafalgar_law_ope_ope",
  "sources": [
    {
      "id": "law_kikoku_manga_ch662",
      "subject": "Trafalgar Law Kikoku nodachi guard & spotted scabbard",
      "locator": "One Piece Manga Ch. 662 / Anime Ep. 585 (link-only canon reference)",
      "canon_tier": "primary_manga",
      "view_status": "observed",
      "permitted_use": "link_only"
    },
    {
      "id": "kikoku_blender_hero_v1",
      "subject": "Original Voidmetric Blender nodachi + tsuba mesh",
      "locator": "Blender authored original hero asset",
      "canon_tier": "primary_manga",
      "view_status": "observed",
      "permitted_use": "release_allowed",
      "local_path": "public/assets/props/kikoku_hero.glb",
      "sha256": "<64-hex>"
    }
  ]
}
```

- When `local_path` is provided, it MUST be a safe repo-relative POSIX path, exist on disk, and match `sha256`.
- When `permitted_use` is `"link_only"`, `local_path` MUST NOT point to a downloaded texture/model bake.

---

## 3. `cast/<char_id>/landmarks.json` Schema (`schema_version: 1`)

Validated by `whatif_cli.py check-ref-pack` whenever present:

```json
{
  "schema_version": 1,
  "character_id": "gojo_satoru",
  "views": {
    "front": "observed",
    "three_quarter": "observed",
    "profile": "observed",
    "back": "inferred"
  }
}
```

Each angle in `views` (`front`, `three_quarter`, `profile`, `back`) MUST be `"observed"`, `"inferred"`, or `"unavailable"`.

---

## 4. `props/<prop_id>/socket.json` Schema (`schema_version: 1`)

```json
{
  "schema_version": 1,
  "prop_id": "kikoku",
  "owner": "hand",
  "grip_origin": [0.0, 0.14, 0.0],
  "forward_axis": [0.0, 1.0, 0.0],
  "roll_axis": [0.0, 0.0, 1.0],
  "guard_y": 0.28,
  "min_guard_clearance_m": 0.035,
  "pos_tolerance_m": 0.01,
  "angle_tolerance_deg": 15.0,
  "max_transfer_jump_m": 0.02
}
```

All numeric coordinates and tolerances MUST be finite numbers (zero `NaN`/`Inf`), and non-zero axis vectors are required.

---

## 4. `bake/<asset_id>/views.json` Schema (`schema_version: 1`)

```json
{
  "schema_version": 1,
  "asset_id": "mc_jacket_hero",
  "source_ids": ["mc_jacket_original_orthos"],
  "notes": "Original Voidmetric costume orthos cleared for Blender texture projection"
}
```

Every ID in `source_ids` MUST exist in `manifest.json -> sources` AND have `permitted_use` in `{"bake_allowed", "release_allowed"}`.

---

## 5. `out/vo_takes.json` / `voice/vo_takes.json` (Audio Provenance Receipt)

Multi-take VO generation writes `projects/<slug>/voice/vo_takes.json` recording candidate takes, loudness/pace stats, `selected_take`, and `selected_voice_sha256` matching `voice.wav`. `audio_studio.mjs` hashes `vo_takes.json` into `audio/mastering.json`.
