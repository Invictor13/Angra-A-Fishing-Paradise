# Modelos de Natureza — Angra Fishing Paradise

Casa oficial dos modelos 3D (`.glb`), arquivos fonte (`.blend`), texturas e manifestos (`modelo.json`) de vegetação e rochas do jogo.

## Convenções
- **Unidade**: 1 unidade = **1 metro**.
- **Origem**: sempre na **base** do objeto (`y = 0` no nível do solo / raiz do tronco; `x = 0, z = 0` no eixo central).
- **Nomenclatura**: `kebab-case` sem acentos (`bananeira`, `arvore-copa`, `tufo-grama`, `pedra-praia`).
- **Estrutura de cada espécie**:
  - `<id>.glb` — modelo otimizado carregado pelo jogo (LOD 0 perto).
  - `<id>.blend` — arquivo fonte Blender (quando houver).
  - `texturas/` — texturas fonte soltas (quando houver).
  - `modelo.json` — manifesto obrigatório com os campos:
    `id`, `nome`, `categoria`, `arquivo`, `alturaMetros`, `alturaAlvoNoJogo`, `origem`, `triangulos`, `sombra`, `distanciaMaxima`, `substitui`.

## Como adicionar ou substituir uma espécie
1. Coloque o novo `<id>.glb` na subpasta da espécie (com origem na base e em metros).
2. Atualize `alturaMetros` e `triangulos` no `modelo.json` (o `carregador.js` normaliza automaticamente a escala por `alturaAlvoNoJogo / alturaMetros`).
3. Para uma espécie nova, adicione a entrada correspondente em `src/world/natureza/registro.js` (importando o `.glb` e o `modelo.json`) e rode `tools/build.ps1`.
4. Se o `.glb` falhar ou `arquivo` for `null`, o jogo faz fallback automático para a geometria procedural correspondente.
