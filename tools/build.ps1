param([string]$Esbuild = 'esbuild')

$ErrorActionPreference = 'Stop'
$project = Split-Path -Parent $PSScriptRoot
$compiler = (Get-Command $Esbuild -CommandType Application -ErrorAction Stop).Source
Push-Location -LiteralPath $project
try {
    & $compiler 'src/main.js' --bundle --format=iife --target=es2020 --minify `
        --loader:.glb=binary --loader:.bin=binary --tsconfig=jsconfig.json --legal-comments=eof --outfile=play/game.js
    if ($LASTEXITCODE -ne 0) { throw "Falha ao gerar play/game.js (esbuild: $LASTEXITCODE)." }
} finally {
    Pop-Location
}
