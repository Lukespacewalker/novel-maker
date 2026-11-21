param([switch]$Dev, [switch]$Remote)
$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot
if ($Dev -and $Remote) { throw 'Use -Remote with the production build.' }
$accessConfigPath = Join-Path $PSScriptRoot '.local/cloudflare.env'
if ($Remote -and -not (Test-Path -LiteralPath $accessConfigPath -PathType Leaf)) {
  throw 'Create .local/cloudflare.env with the four NOVEL_ACCESS_* settings in README.md.'
}
$bunPath = Join-Path $PSScriptRoot '.local/tools/bun-windows-x64/bun.exe'
if (-not (Test-Path -LiteralPath $bunPath)) {
  & (Join-Path $PSScriptRoot 'scripts/setup-bun.ps1')
}
if (-not (Test-Path -LiteralPath (Join-Path $PSScriptRoot 'node_modules'))) { & $bunPath install --frozen-lockfile; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE } }
if ($Dev) { & $bunPath run dev } else {
  & $bunPath run build
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
  if ($Remote) { & $bunPath --env-file $accessConfigPath scripts/start.ts } else { & $bunPath start }
}
