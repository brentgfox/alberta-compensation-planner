param([switch]$Development)
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
$localNode = Join-Path $PSScriptRoot '.tools\node-v22.16.0-win-x64'
if (Test-Path (Join-Path $localNode 'node.exe')) {
    $env:PATH = "$localNode;$env:PATH"
}
if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    throw 'Install Node.js 22.16 or later, then run this script again.'
}
if (-not (Test-Path (Join-Path $PSScriptRoot 'node_modules'))) {
    & npm.cmd ci --no-fund --no-audit
    if ($LASTEXITCODE -ne 0) { throw 'Dependency installation failed.' }
}
if ($Development) {
    & npm.cmd run dev
} else {
    & npm.cmd run build
    if ($LASTEXITCODE -ne 0) { throw 'Build failed; server was not started.' }
    Write-Host 'Open http://127.0.0.1:5173 in your browser. Press Ctrl+C to stop.'
    & npm.cmd run preview
}
if ($LASTEXITCODE -ne 0) { throw 'The local server stopped with an error.' }
