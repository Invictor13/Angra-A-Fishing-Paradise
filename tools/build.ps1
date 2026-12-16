param([string]$Esbuild = 'esbuild')

$ErrorActionPreference = 'Stop'
$project = Split-Path -Parent $PSScriptRoot
$compiler = (Get-Command $Esbuild -CommandType Application -ErrorAction Stop).Source
Push-Location -LiteralPath $project
try {
    & $compiler 'src/world/chapel-pack.js' --bundle --format=iife --target=es2020 --minify --loader:.jpg=dataurl --outfile=play/chapel.js
    if ($LASTEXITCODE -ne 0) { throw "Falha ao gerar play/chapel.js" }
    & $compiler 'src/intro.js' --bundle --format=iife --target=es2020 --minify `
        --tsconfig=jsconfig.json --legal-comments=eof --outfile=play/intro.js
    if ($LASTEXITCODE -ne 0) { throw "Falha ao gerar play/intro.js (esbuild: $LASTEXITCODE)." }

    & $compiler 'src/main.js' --bundle --format=iife --target=es2020 --minify `
        --loader:.glb=binary --loader:.bin=binary --loader:.jpg=dataurl --tsconfig=jsconfig.json --legal-comments=eof --outfile=play/game.js
    if ($LASTEXITCODE -ne 0) { throw "Falha ao gerar play/game.js (esbuild: $LASTEXITCODE)." }
} finally {
    Pop-Location
}
