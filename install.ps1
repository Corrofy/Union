# Install the full Union app on Windows (PowerShell 5 or later).
#
# Usage:
#   powershell -ExecutionPolicy Bypass -File install.ps1
#   irm https://cdn.jsdelivr.net/gh/Corrofy/Union@main/install.ps1 | iex
param(
  [string]$Repo = "Corrofy/Union",
  [string]$FullVersion = "full-v0.16.1"
)

$ErrorActionPreference = "Stop"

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
