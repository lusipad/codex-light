#!/usr/bin/env pwsh
<#
.SYNOPSIS
  Standard native end-to-end (E2E) verification entrypoint for Codex Light.
.DESCRIPTION
  1. Builds a temporary CDP-enabled Debug binary via a temporary Tauri config override
     (never modifies src-tauri/tauri.conf.json).
  2. Executes real isolated native WebView2 journeys (J1-J5) in scripts/e2e/run-native-e2e.mjs:
     Home geometry + draft persistence, real DiffDrawer + git stage/unstage + file preview,
     real PowerShell PTY execution + Chinese output, 15 Settings visual invariants + cold-restart
     persistence roundtrip, secondary views + narrow 960x700 + dark mode zero overflow,
     zero console errors, and zero stray processes.
  3. Always restores the clean non-CDP Debug binary before exiting (unless -SkipRestore is passed).
#>
param(
  [int]$CdpPort = 9235,
  [switch]$WithRef,
  [switch]$SkipBuild,
  [switch]$SkipRestore
)

$ErrorActionPreference = "Stop"
$repo = Split-Path -Parent $PSScriptRoot
Push-Location $repo

$exePath = "C:\Users\lus\.cargo-target\codex-desktop-native\debug\codex-tauri.exe"
$e2eRoot = Join-Path $repo ".ref\e2e"
$cdpConfPath = Join-Path $e2eRoot "tauri.e2e.cdp.conf.json"
New-Item -ItemType Directory -Force -Path $e2eRoot | Out-Null

$e2eExit = 1
$builtCdp = $false

try {
  if (-not $SkipBuild) {
    Write-Host "=== [E2E] Building temporary CDP-enabled Debug binary (port $CdpPort) ===" -ForegroundColor Cyan
    $cdpConfig = @{
      app = @{
        windows = @(
          @{
            label = "main"
            additionalBrowserArgs = "--remote-debugging-port=$CdpPort"
          }
        )
      }
    } | ConvertTo-Json -Depth 6
    Set-Content -Path $cdpConfPath -Value $cdpConfig -Encoding UTF8

    & npx tauri build --debug --no-bundle --config $cdpConfPath
    if ($LASTEXITCODE -ne 0) {
      throw "CDP Debug build failed with exit code $LASTEXITCODE"
    }
    $builtCdp = $true
  }

  Write-Host "=== [E2E] Running real isolated native journeys (J1-J5) ===" -ForegroundColor Cyan
  $nodeArgs = @(
    "scripts/e2e/run-native-e2e.mjs",
    "--exe", $exePath,
    "--cdp-port", "$CdpPort"
  )
  if ($WithRef) {
    $nodeArgs += "--with-ref"
  }
  & node @nodeArgs
  $e2eExit = $LASTEXITCODE
} finally {
  if (Test-Path $cdpConfPath) {
    Remove-Item -Force $cdpConfPath -ErrorAction SilentlyContinue
  }
  if ($builtCdp -and -not $SkipRestore) {
    Write-Host "=== [E2E] Restoring clean non-CDP Debug binary ===" -ForegroundColor Cyan
    & npx tauri build --debug --no-bundle
    if ($LASTEXITCODE -ne 0) {
      Write-Host "WARN  Clean non-CDP restore build exited with $LASTEXITCODE" -ForegroundColor Yellow
      if ($e2eExit -eq 0) { $e2eExit = $LASTEXITCODE }
    } elseif (Test-Path $exePath) {
      $cleanHash = (Get-FileHash -Algorithm SHA256 $exePath).Hash.ToLowerInvariant()
      Write-Host "CLEAN_EXE_SHA256=$cleanHash" -ForegroundColor Green
    }
  }
  Pop-Location
}

exit $e2eExit
