#!/usr/bin/env pwsh
<#
.SYNOPSIS
  Zero-pollution authenticated Remote E2E verification entrypoint for Codex Light.
.DESCRIPTION
  1. Validates explicit auth authorization (-AuthFile or -CopyUserAuth; NEVER auto-reads ~/.codex).
  2. Builds a temporary CDP-enabled Debug binary via a temporary Tauri config override
     (never modifies src-tauri/tauri.conf.json), defaulting to port 9236.
  3. Runs scripts/e2e/run-remote-e2e.mjs strictly read-only in isolated .ref/e2e/remote-latest/:
     - Pre-launch JWT exp <= now+600s guard (AUTH_NEAR_EXPIRY) to prevent refresh_token rotation.
     - Windows system proxy vs HTTPS_PROXY diagnostics & optional -Proxy injection.
     - Stage 0 auth/identity check, Stage 1 5-module read-only IPC matrix, Stage 2 UI sweep.
     - 6-bucket error classification + report secret-leak scan + secure wipe of temporary auth.json.
  4. Always restores the clean non-CDP Debug binary before exiting (unless -SkipRestore is passed).
#>
param(
  [int]$CdpPort = 9236,
  [string]$AuthFile = "",
  [switch]$CopyUserAuth,
  [string]$Proxy = "",
  [string]$PrUrl = "",
  [string]$OutDir = "",
  [int]$MinTtlSec = 600,
  [switch]$AllowRefresh,
  [switch]$SkipUi,
  [switch]$SkipBuild,
  [switch]$SkipRestore
)

$ErrorActionPreference = "Stop"
$repo = Split-Path -Parent $PSScriptRoot
Push-Location $repo

$hasEnvAuth = -not [string]::IsNullOrWhiteSpace($env:CODEX_REMOTE_E2E_AUTH_FILE)
$hasParamAuth = -not [string]::IsNullOrWhiteSpace($AuthFile)

if (-not $hasParamAuth -and -not $hasEnvAuth -and -not $CopyUserAuth) {
  Write-Host "ERROR: Explicit auth source required. Pass -AuthFile <path> (or set CODEX_REMOTE_E2E_AUTH_FILE) or explicitly pass -CopyUserAuth." -ForegroundColor Red
  Pop-Location
  exit 2
}
if (($hasParamAuth -or $hasEnvAuth) -and $CopyUserAuth) {
  Write-Host "ERROR: Pass either -AuthFile / CODEX_REMOTE_E2E_AUTH_FILE OR -CopyUserAuth, not both." -ForegroundColor Red
  Pop-Location
  exit 2
}

$exePath = "C:\Users\lus\.cargo-target\codex-desktop-native\debug\codex-tauri.exe"
$e2eRoot = Join-Path $repo ".ref\e2e"
$cdpConfPath = Join-Path $e2eRoot "tauri.remote-e2e.cdp.conf.json"
New-Item -ItemType Directory -Force -Path $e2eRoot | Out-Null

$e2eExit = 1
$builtCdp = $false

$commonArgs = @(
  "scripts/e2e/run-remote-e2e.mjs",
  "--exe", $exePath,
  "--cdp-port", "$CdpPort",
  "--min-ttl-sec", "$MinTtlSec"
)
if ($hasParamAuth) {
  $commonArgs += @("--auth-file", $AuthFile)
}
if ($CopyUserAuth) {
  $commonArgs += "--copy-user-auth"
}
if (-not [string]::IsNullOrWhiteSpace($Proxy)) {
  $commonArgs += @("--proxy", $Proxy)
}
if (-not [string]::IsNullOrWhiteSpace($PrUrl)) {
  $commonArgs += @("--pr-url", $PrUrl)
}
if (-not [string]::IsNullOrWhiteSpace($OutDir)) {
  $commonArgs += @("--out-dir", $OutDir)
}
if ($AllowRefresh) {
  $commonArgs += "--allow-refresh"
}
if ($SkipUi) {
  $commonArgs += "--skip-ui"
}

try {
  Write-Host "=== [Remote E2E] Running pre-build JWT TTL & proxy preflight ===" -ForegroundColor Cyan
  $preflightArgs = $commonArgs + @("--preflight-only")
  & node @preflightArgs
  if ($LASTEXITCODE -ne 0) {
    $e2eExit = $LASTEXITCODE
  } else {
    if (-not $SkipBuild) {
      Write-Host "=== [Remote E2E] Building temporary CDP-enabled Debug binary (port $CdpPort) ===" -ForegroundColor Cyan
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

    Write-Host "=== [Remote E2E] Running isolated read-only 5-module remote probe ===" -ForegroundColor Cyan
    & node @commonArgs
    $e2eExit = $LASTEXITCODE
  }
} finally {
  if (Test-Path $cdpConfPath) {
    Remove-Item -Force $cdpConfPath -ErrorAction SilentlyContinue
  }
  if ($builtCdp -and -not $SkipRestore) {
    Write-Host "=== [Remote E2E] Restoring clean non-CDP Debug binary ===" -ForegroundColor Cyan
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
