$ErrorActionPreference = 'Stop'

if ($args.Count -eq 1 -and $args[0] -in @('--help', '-h')) {
  Write-Output @'
Usage:
  powershell -File scripts/run.ps1 URL [REPORT_DIR]
  powershell -File scripts/run.ps1 --render REPORT_DIR [TOP_COUNT]
  powershell -File scripts/run.ps1 --prepare

Run from the caller's workspace using the path to this skill's scripts/run.ps1.
REPORT_DIR defaults to a timestamped accessibility-reports/ directory.
TOP_COUNT defaults to 10. The tool cache remains for later scans.
'@
  exit 0
}

$architecture = [System.Runtime.InteropServices.RuntimeInformation]::OSArchitecture.ToString()
if ($architecture -ne 'X64') {
  throw "Automatic Windows setup currently supports x64 only (found $architecture)."
}
$cacheDefault = if ($env:LOCALAPPDATA) { Join-Path $env:LOCALAPPDATA 'accessibility-checker' } else { Join-Path $HOME 'AppData/Local/accessibility-checker' }
$cacheRoot = if ($env:ACCESSIBILITY_CHECKER_CACHE_DIR) { $env:ACCESSIBILITY_CHECKER_CACHE_DIR } else { $cacheDefault }
if (-not [System.IO.Path]::IsPathRooted($cacheRoot)) {
  $cacheRoot = Join-Path (Get-Location).Path $cacheRoot
}
New-Item -ItemType Directory -Path $cacheRoot -Force | Out-Null
$env:ACCESSIBILITY_CHECKER_CACHE_DIR = $cacheRoot

$nodeVersion = 'v24.24.0'
$nodeBin = $null
if ($env:ACCESSIBILITY_CHECKER_FORCE_PRIVATE_NODE -ne '1' -and (Get-Command node.exe -ErrorAction SilentlyContinue) -and (Get-Command npm.cmd -ErrorAction SilentlyContinue)) {
  $detected = & node.exe -p 'process.versions.node'
  if ($LASTEXITCODE -eq 0 -and [version]$detected -ge [version]'22.12.0' -and [version]$detected -lt [version]'27.0.0') {
    $nodeBin = (Get-Command node.exe).Source
  }
}
if (-not $nodeBin) {
  $nodeName = "node-$nodeVersion-win-x64"
  $nodeHome = Join-Path $cacheRoot "node/$nodeVersion/win-x64"
  $nodeBin = Join-Path $nodeHome "$nodeName/node.exe"
  if (-not (Test-Path -LiteralPath $nodeBin -PathType Leaf)) {
    New-Item -ItemType Directory -Path $nodeHome -Force | Out-Null
    $archive = Join-Path $nodeHome "$nodeName.zip"
    $checksums = Join-Path $nodeHome 'SHASUMS256.txt'
    Invoke-WebRequest -Uri "https://nodejs.org/download/release/$nodeVersion/$nodeName.zip" -OutFile $archive
    Invoke-WebRequest -Uri "https://nodejs.org/download/release/$nodeVersion/SHASUMS256.txt" -OutFile $checksums
    $line = Get-Content -LiteralPath $checksums | Where-Object { $_ -match ('^([0-9a-fA-F]{64})\s+' + [regex]::Escape("$nodeName.zip") + '$') } | Select-Object -First 1
    if (-not $line) { throw 'Node.js archive is missing from the published SHA-256 checksums.' }
    $expected = ($line -split '\s+')[0].ToLowerInvariant()
    $stream = [System.IO.File]::OpenRead($archive)
    $hasher = [System.Security.Cryptography.SHA256]::Create()
    try {
      $actual = [System.BitConverter]::ToString($hasher.ComputeHash($stream)).Replace('-', '').ToLowerInvariant()
    } finally {
      $stream.Dispose()
      $hasher.Dispose()
    }
    if ($actual -ne $expected) { throw 'Node.js download failed SHA-256 verification.' }
    $extractedNode = Join-Path $nodeHome $nodeName
    if (Test-Path -LiteralPath $extractedNode) { Remove-Item -LiteralPath $extractedNode -Recurse -Force }
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    [System.IO.Compression.ZipFile]::ExtractToDirectory($archive, $nodeHome)
    Remove-Item -LiteralPath $archive, $checksums -Force
  }
}
$env:PATH = "$(Split-Path -Parent $nodeBin);$env:PATH"
& $nodeBin --version | Out-Null
if ($LASTEXITCODE -ne 0 -or -not (Get-Command npm.cmd -ErrorAction SilentlyContinue)) {
  throw 'npm is unavailable with the selected Node.js runtime.'
}
$runner = Join-Path $PSScriptRoot 'runner.mjs'
& $nodeBin $runner @args
exit $LASTEXITCODE
