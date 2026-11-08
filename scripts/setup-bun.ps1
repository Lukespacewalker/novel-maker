$ErrorActionPreference = 'Stop'
$workspace = Split-Path -Parent $PSScriptRoot
$toolDir = Join-Path $workspace '.local/tools'
$releaseUrl = 'https://api.github.com/repos/oven-sh/bun/releases/tags/bun-v1.4.4'
$release = Invoke-RestMethod -Uri $releaseUrl
$asset = $release.assets | Where-Object { $_.name -eq 'bun-windows-x64.zip' }
if (-not $asset -or -not $asset.digest.StartsWith('sha256:')) { throw 'Official Bun release checksum is unavailable' }
New-Item -ItemType Directory -Path $toolDir -Force | Out-Null
$archive = Join-Path $toolDir 'bun-1.4.4.zip'
Invoke-WebRequest -Uri $asset.browser_download_url -OutFile $archive
$actual = (Get-FileHash -LiteralPath $archive -Algorithm SHA256).Hash.ToLowerInvariant()
if ($actual -ne $asset.digest.Substring(7).ToLowerInvariant()) { throw 'Bun checksum mismatch' }
Expand-Archive -LiteralPath $archive -DestinationPath $toolDir -Force
& (Join-Path $toolDir 'bun-windows-x64/bun.exe') --version
