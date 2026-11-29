# Voidmetric PC Studio companion patches

`voidmetric-pc-renderer-audio-fixes.patch` is the audited Step 0 baseline. `voidmetric-pc-renderer-release-contract.patch` builds on that baseline. It evaluates the actual Remotion composition, passes MSAA as input, seeks audio for preview trims, and reads the same QA verdict as the CLI. Tab 4 stages narration replacement through the shared CLI.

Apply the patches on the Windows workstation with the adjacent `voidmetric-pc-renderer` directory:

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\Apply_Voidmetric_Fixes.ps1 -ApplyReleaseContract -SkipMirrors
```

The installer checks each patch against the companion version, creates timestamped backups, and syntax-checks Python and Tab 4. Restore the matching timestamped pair of `server.py` and `static/index.html` from their backups to roll back.

PC Studio can open legacy ZIPs as previews. A full candidate requires a sealed episode and the shared release audit. After both benchmarks have passing reports and approved reviews, set `VOIDMETRIC_BENCHMARK_APPROVALS` to the local approval registry. See [release qualification](../references/RELEASE_QUALIFICATION.md) for the required evidence and workflow milestones.
