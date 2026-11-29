# Apply the reviewed companion patches and synchronize both skill mirrors.
# Run on the Windows PC that contains the F:\burgess workspace.
param(
    [switch]$SkipMirrors,
    [switch]$ApplyReleaseContract
)

$ErrorActionPreference = 'Stop'
$repo = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).Path
$burgess = Split-Path -Parent $repo
$renderer = Join-Path $burgess 'voidmetric-pc-renderer'
$patch = Join-Path $repo 'patches\voidmetric-pc-renderer-audio-fixes.patch'
$releasePatch = Join-Path $repo 'patches\voidmetric-pc-renderer-release-contract.patch'
$server = Join-Path $renderer 'server.py'
$ui = Join-Path $renderer 'static\index.html'

foreach ($path in @($renderer, $patch, $server, $ui)) {
    if (-not (Test-Path -LiteralPath $path)) { throw "Missing required path: $path" }
}

function Install-CompanionPatch([string]$Path, [string]$Label) {
    & git -C $renderer apply --reverse --check --ignore-whitespace $Path 2>$null
    if ($LASTEXITCODE -eq 0) {
        Write-Host "$Label is already applied."
        return
    }
    & git -C $renderer apply --check --ignore-whitespace $Path
    if ($LASTEXITCODE -ne 0) {
        throw 'Companion files have changed since this patch was validated. Review conflicts before applying.'
    }
    $stamp = Get-Date -Format 'yyyyMMdd-HHmmss-fff'
    Copy-Item -LiteralPath $server -Destination "$server.voidmetric-backup-$stamp" -ErrorAction Stop
    Copy-Item -LiteralPath $ui -Destination "$ui.voidmetric-backup-$stamp" -ErrorAction Stop
    & git -C $renderer apply --ignore-whitespace $Path
    if ($LASTEXITCODE -ne 0) { throw 'Companion patch application failed; original-file backups are available.' }
    Write-Host "$Label applied successfully."
}

$releaseApplied = $false
if (Test-Path -LiteralPath $releasePatch) {
    & git -C $renderer apply --reverse --check --ignore-whitespace $releasePatch 2>$null
    $releaseApplied = $LASTEXITCODE -eq 0
}
if (-not $releaseApplied) {
    Install-CompanionPatch $patch 'Companion audio fixes'
}
if ($ApplyReleaseContract) {
    Install-CompanionPatch $releasePatch 'Companion release contract'
}

& python -m py_compile $server
if ($LASTEXITCODE -ne 0) { throw 'Patched server.py failed Python compilation.' }

$html = [IO.File]::ReadAllText($ui)
$match = [regex]::Match($html, '(?s)<script type="module">(.*?)</script>')
if (-not $match.Success) { throw 'Could not locate inline Tab 4 JavaScript for validation.' }
$jsPath = Join-Path $env:TEMP 'voidmetric-patched-ui-validation.mjs'
try {
    [IO.File]::WriteAllText($jsPath, $match.Groups[1].Value)
    & node --check $jsPath
    if ($LASTEXITCODE -ne 0) { throw 'Patched Tab 4 JavaScript did not parse.' }
} finally {
    Remove-Item -LiteralPath $jsPath -Force -ErrorAction SilentlyContinue
}

if (-not $SkipMirrors) {
    $mirrors = @(
        (Join-Path $burgess '.agents\skills\anime-whatif-3d-voidmetric'),
        'C:\Users\User\.gemini\config\skills\anime-whatif-3d-voidmetric'
    )
    $sourceFiles = @(
        Get-ChildItem -LiteralPath $repo -Recurse -File |
            Where-Object {
                $relative = $_.FullName.Substring($repo.Length).TrimStart('\')
                $relative -notmatch '(^|\\)(\.git|\.cache|\.remotion|node_modules|__pycache__)(\\|$)'
            }
    )
    foreach ($mirror in $mirrors) {
        if (-not (Test-Path -LiteralPath $mirror)) {
            throw "Skill mirror not found: $mirror"
        }
        $diffs = 0
        foreach ($file in $sourceFiles) {
            $relative = $file.FullName.Substring($repo.Length).TrimStart('\')
            $target = Join-Path $mirror $relative
            $targetDir = Split-Path -Parent $target
            New-Item -ItemType Directory -Path $targetDir -Force | Out-Null
            Copy-Item -LiteralPath $file.FullName -Destination $target -Force
            if ((Get-FileHash -LiteralPath $file.FullName -Algorithm SHA256).Hash -ne
                (Get-FileHash -LiteralPath $target -Algorithm SHA256).Hash) { $diffs++ }
        }
        Write-Host "Mirror: $mirror FILES=$($sourceFiles.Count) DIFFS=$diffs"
        if ($diffs -gt 0) { throw "Skill mirror sync failed for $mirror" }
    }
}

Write-Host 'Voidmetric companion fixes validated. Main repository changes remain available for review.'
