# Hospedagem, cache e requisitos — Angra Fishing Paradise

## O que publicar (runtime)
Somente: `index.html`, `styles/`, `play/` (intro/game/packs `.bin` e `.js`)
e as imagens de `modelos/` (jpg/webp/png). **Não** publique `docs/`,
`src/`, `tools/` nem fontes `.blend`/`.glb` de origem: eles somam centenas
de MB e nao sao usados pelo navegador. Workflow sugerido (criar manualmente em `.github/workflows/pages.yml`,
pois o conector nao tem permissao de workflows): checkout, montar `dist/`
com index/styles/play + imagens de modelos, `actions/upload-pages-artifact`
e `actions/deploy-pages`; ativar em Settings > Pages > Source: GitHub Actions.

## Cache
Os arquivos de `play/` e as texturas levam `?v=<hash>` na URL, entao podem
ter cache imutavel de 1 ano. O arquivo `_headers` na raiz configura isso no
Cloudflare Pages/Netlify. Na Hostinger, o equivalente no `.htaccess`:

```apache
<FilesMatch "\.(js|bin|jpg|webp|png|css)$">
  Header set Cache-Control "public, max-age=31536000, immutable"
</FilesMatch>
<Files "index.html">
  Header set Cache-Control "no-cache"
</Files>
```

## Requisitos e Modo leve
- Navegador com WebGL 2 e aceleracao de hardware ativa.
- Computador modesto (<=4 GB de RAM detectados ou <=4 nucleos): o jogo ja
  reduz resolucao/sombras sozinho e sugere o **Modo leve** (`?modo=leve`,
  960x540 e texturas ate 1024), com botao visivel no menu.
- `?modo=1080p` forca Full HD; sem parametro, o orcamento de pixels se
  adapta ao aparelho.

## Antes de publicar uma versao nova
1. Rodar o build (`tools/build.ps1`) para regenerar `play/` a partir de `src/`.
2. Conferir no navegador: menu abre, tour roda, console sem erros.
3. Medir com o botao **Resumo FPS** num PC real e na aba Network
   (download inicial e tempo ate "Pronto para navegar").
