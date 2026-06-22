param(
  [string]$OutputDirectory = "release"
)

$ErrorActionPreference = "Stop"

$projectRoot = [System.IO.Path]::GetFullPath((Split-Path -Parent $PSScriptRoot))
$releaseRoot = [System.IO.Path]::GetFullPath((Join-Path $projectRoot $OutputDirectory))
$stagingRoot = [System.IO.Path]::GetFullPath((Join-Path $releaseRoot "jronline-scan-source"))
$releasePrefix = $releaseRoot.TrimEnd([System.IO.Path]::DirectorySeparatorChar) + [System.IO.Path]::DirectorySeparatorChar

if (-not $stagingRoot.StartsWith($releasePrefix, [System.StringComparison]::OrdinalIgnoreCase)) {
  throw "Unsafe staging path"
}

New-Item -ItemType Directory -Force -Path $releaseRoot | Out-Null

if (Test-Path -LiteralPath $stagingRoot) {
  Remove-Item -LiteralPath $stagingRoot -Recurse -Force
}

New-Item -ItemType Directory -Path $stagingRoot | Out-Null

$sourceDirectories = @(
  "app",
  "components",
  "lib",
  "prisma",
  "public",
  "scripts"
)

$sourceFiles = @(
  ".env.production.example",
  ".gitignore",
  "eslint.config.mjs",
  "next.config.ts",
  "package-lock.json",
  "package.json",
  "postcss.config.mjs",
  "prisma.config.ts",
  "README.md",
  "SECURITY_SCAN_NOTES.md",
  "SERVER_SCAN_CHECKLIST.md",
  "tsconfig.json"
)

foreach ($directory in $sourceDirectories) {
  $source = Join-Path $projectRoot $directory

  if (-not (Test-Path -LiteralPath $source)) {
    throw "Required directory is missing: $directory"
  }

  Copy-Item -LiteralPath $source -Destination $stagingRoot -Recurse
}

foreach ($file in $sourceFiles) {
  $source = Join-Path $projectRoot $file

  if (-not (Test-Path -LiteralPath $source)) {
    throw "Required file is missing: $file"
  }

  Copy-Item -LiteralPath $source -Destination $stagingRoot
}

$archivePath = Join-Path $releaseRoot "jronline-scan-source.zip"

if (Test-Path -LiteralPath $archivePath) {
  Remove-Item -LiteralPath $archivePath -Force
}

Compress-Archive -Path (Join-Path $stagingRoot "*") -DestinationPath $archivePath -CompressionLevel Optimal

$archive = Get-Item -LiteralPath $archivePath
$hash = Get-FileHash -LiteralPath $archivePath -Algorithm SHA256

Write-Output "Folder: $stagingRoot"
Write-Output "Package: $($archive.FullName)"
Write-Output "Size MB: $([math]::Round($archive.Length / 1MB, 2))"
Write-Output "SHA256: $($hash.Hash)"
