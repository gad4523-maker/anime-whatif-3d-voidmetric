# Voidmetric companion integration patch

The current coding workspace permits edits only inside the anime-whatif-3d-voidmetric repository. The companion runtime at F:\burgess\voidmetric-pc-renderer is mounted for inspection but is outside the writable root.

The file `voidmetric-pc-renderer-audio-fixes.patch` was generated against the live companion server and Tab 4 interface. It was applied to an isolated copy with `git apply --ignore-whitespace`; the modified Python server compiled and Tab 4 JavaScript passed `node --check`.

On the local Windows machine, run this reviewed one-step installer:

```powershell
powershell -ExecutionPolicy Bypass -File F:\burgess\anime-whatif-3d-voidmetric\scripts\Apply_Voidmetric_Fixes.ps1
```

The installer first checks whether the patch is already applied, verifies that it fits the current companion files, creates timestamped backups, applies it, syntax-checks the patched files, and synchronizes the two local skill mirrors with hash verification.

The companion patch makes voice alignment/mastering failures visible, schedules SFX injections at an explicit user-selected frame, passes the authored SCRIPT.md during standalone voice alignment, and stops labeling an unmastered stem as a completed mastered mix. A complete GPU-generated episode still needs an end-to-end listening and rendering pass before release.
