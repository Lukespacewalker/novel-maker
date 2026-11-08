param([switch]$Dev)
$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot
$bunPath = Join-Path $PSScriptRoot '.local/tools/bun-windows-x64/bun.exe'
if (-not (Test-Path -LiteralPath $bunPath)) {
  & (Join-Path $PSScriptRoot 'scripts/setup-bun.ps1')
}
if (-not (Test-Path -LiteralPath (Join-Path $PSScriptRoot 'node_modules'))) { & $bunPath install --frozen-lockfile; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE } }
if ($Dev) { & $bunPath run dev } else {
  & $bunPath run build
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
  & $bunPath start
}
