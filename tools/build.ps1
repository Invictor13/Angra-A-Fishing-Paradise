param([string]$Esbuild = 'esbuild')

$ErrorActionPreference = 'Stop'
$project = Split-Path -Parent $PSScriptRoot
$compiler = (Get-Command $Esbuild -CommandType Application -ErrorAction Stop).Source
Push-Location -LiteralPath $project
try {
    & $compiler 'src/world/chapel-pack.js' --bundle --format=iife --target=es2020 --minify --loader:.jpg=dataurl --loader:.webp=dataurl --outfile=play/chapel.js
    if ($LASTEXITCODE -ne 0) { throw "Falha ao gerar play/chapel.js" }
    node tools/build-game.mjs $compiler
    if ($LASTEXITCODE -ne 0) { throw "Falha ao gerar pacotes do jogo" }
} finally {
    Pop-Location
}
