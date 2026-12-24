# Install Union on Windows (PowerShell 5 or later).
#
# Union has two editions:
#   bloatless  small, fast, Linux only
#   full       the complete app with every feature, for Linux, macOS and Windows
#
# On Windows only the full edition is available.
#
# Usage:
#   powershell -ExecutionPolicy Bypass -File install.ps1
#   powershell -ExecutionPolicy Bypass -File install.ps1 -Edition full
#   irm https://cdn.jsdelivr.net/gh/Corrofy/Union@main/install.ps1 | iex
param(
  [string]$Edition = "",
  [string]$Repo = "Corrofy/Union",
  [string]$FullVersion = "full-v0.16.0"
)

$ErrorActionPreference = "Stop"

function Ask-Edition {
  Write-Host ""
  Write-Host "Which Union edition do you want?"
  Write-Host "  1) Bloatless - small and fast, local notes only (Linux only)"
  Write-Host "  2) Full      - the complete app with every feature (Linux, macOS, Windows)"
  $answer = Read-Host "Choice [1/2] (default 2)"
  switch ($answer) {
    "" { return "full" }
    "2" { return "full" }
    "full" { return "full" }
    "bloated" { return "full" }
    "1" { return "bloatless" }
    "bloatless" { return "bloatless" }
    "lite" { return "bloatless" }
    default {
      Write-Host "I did not understand '$answer'; using full."
      return "full"
    }
  }
}

if (-not $Edition) { $Edition = Ask-Edition }
$Edition = $Edition.ToLowerInvariant()
if ($Edition -eq "bloated") { $Edition = "full" }
if ($Edition -eq "lite") { $Edition = "bloatless" }
if ($Edition -notin @("bloatless", "full")) {
  Write-Error "Unknown edition: $Edition (use bloatless or full)."
  exit 2
}
if ($Edition -eq "bloatless") {
  Write-Host "The bloatless edition is Linux only. Installing the full edition on this Windows machine."
  $Edition = "full"
}

$arch = switch ([System.Runtime.InteropServices.RuntimeInformation]::OSArchitecture) {
  "X64" { "x64" }
  "Arm64" { "arm64" }
  "X86" { "x86" }
  default {
    if ($env:PROCESSOR_ARCHITECTURE -eq "ARM64") { "arm64" } else { "x64" }
  }
}
if ($arch -eq "x86") {
  Write-Error "Union needs 64-bit Windows (x64 or ARM64)."
  exit 1
}

$asset = "union-full-win-$arch.exe"
$base = "https://github.com/$Repo/releases/download/$FullVersion"
$tmp = Join-Path ([System.IO.Path]::GetTempPath()) ("union-install-" + [guid]::NewGuid().ToString("N"))
New-Item -ItemType Directory -Path $tmp -Force | Out-Null
$file = Join-Path $tmp $asset

try {
  Write-Host "Installing Union full ($asset) from $Repo ($FullVersion)..."
  $ProgressPreference = "SilentlyContinue"
  Invoke-WebRequest -UseBasicParsing -Uri "$base/$asset" -OutFile $file

  $sumsFile = Join-Path $tmp "SHA256SUMS-full"
  try {
    Invoke-WebRequest -UseBasicParsing -Uri "$base/SHA256SUMS-full" -OutFile $sumsFile
  } catch {
    Write-Host "No SHA256SUMS-full in this release; skipping checksum check."
  }
  if (Test-Path $sumsFile) {
    $line = Get-Content $sumsFile | Where-Object { ($_ -split '\s+')[1] -eq $asset } | Select-Object -First 1
    if ($line) {
      $want = ($line -split '\s+')[0].ToLowerInvariant()
      $got = (Get-FileHash -Algorithm SHA256 -Path $file).Hash.ToLowerInvariant()
      if ($want -ne $got) {
        Write-Error "Checksum mismatch for $asset`: expected $want, got $got"
        exit 1
      }
    }
  }

  Write-Host "Running the installer (silent)..."
  $p = Start-Process -FilePath $file -ArgumentList "/S" -Wait -PassThru
  if ($p.ExitCode -ne 0) {
    Write-Error "The installer exited with code $($p.ExitCode)."
    exit $p.ExitCode
  }
  Write-Host "Installed Union. Find it in the Start menu."
} finally {
  Remove-Item -Recurse -Force $tmp -ErrorAction SilentlyContinue
}
