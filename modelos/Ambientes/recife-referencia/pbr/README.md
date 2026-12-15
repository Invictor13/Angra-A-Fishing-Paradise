# Texturas do recife da Bonfim

Os arquivos JPEG são incorporados por `tools/build.ps1`. O jogo funciona offline. O código em `src/world/reef-pbr.js` carrega as imagens de cor em sRGB e os mapas de dados em espaço linear.

| Arquivos | Obra e autoria | Licença ou declaração de origem |
| --- | --- | --- |
| `mossy_rock_diff_1k.jpg`, `mossy_rock_nor_gl_1k.jpg`, `mossy_rock_arm_1k.jpg` | [Mossy Rock, Rob Tuytel / Poly Haven](https://polyhaven.com/a/mossy_rock) | [CC0](https://polyhaven.com/license) |
| `brain-coral.jpg` | [FGBNMS – symmetrical brain coral closeup, Emma Hickerson / NOAA](https://commons.wikimedia.org/wiki/File:FGBNMS_-_symmetrical_brain_coral_closeup_(27369203594).jpg) | Domínio público nos EUA, obra do governo federal |
| `Gfp-sergeant-major.jpg` | [Gfp-sergeant-major, Yinan Chen / GoodFreePhotos, ajuste de cor por Togabi](https://commons.wikimedia.org/wiki/File:Gfp-sergeant-major.jpg) | Dedicada ao domínio público pelo autor |
| `gfp-yellowtail-snapper.jpg` | [Gfp-yellowtail-snapper, Yinan Chen / GoodFreePhotos](https://commons.wikimedia.org/wiki/File:Gfp-yellowtail-snapper.jpg) | Dedicada ao domínio público pelo autor |
| `blue-chromis.jpg` | [Chromis cyanea (Blue Chromis), Belize Larval-Fish Group 2004, Smithsonian Institution, National Museum of Natural History](https://commons.wikimedia.org/wiki/File:Chromis_cyanea_(Blue_Chromis).jpg) | Publicada no Flickr Commons sem restrições autorais conhecidas |
| gfp-crevalle-jack.jpg | [crevalle-jack, Yinan Chen / GoodFreePhotos](https://commons.wikimedia.org/wiki/File:Gfp-crevalle-jack.jpg) | Dedicada ao domínio público pelo autor |
| gfp-french-grunt.jpg | [french-grunt, Yinan Chen / GoodFreePhotos](https://commons.wikimedia.org/wiki/File:Gfp-french-grunt.jpg) | Dedicada ao domínio público pelo autor |
| gfp-cubera-snapper.jpg | [cubera-snapper, Yinan Chen / GoodFreePhotos](https://commons.wikimedia.org/wiki/File:Gfp-cubera-snapper.jpg) | Dedicada ao domínio público pelo autor |
| gfp-grasby-grouper.jpg | [grasby-grouper, Yinan Chen / GoodFreePhotos](https://commons.wikimedia.org/wiki/File:Gfp-grasby-grouper.jpg) | Dedicada ao domínio público pelo autor |
| needle-noaa.jpg | [Strongylura marina, SEFSC Pascagoula Laboratory, coleção de Brandi Noble, NOAA/NMFS/SEFSC](https://commons.wikimedia.org/wiki/File:Strongylura_marina.jpg) | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/), perfil adaptado para a malha do peixe-agulha |

O relevo do canal usa a cor difusa, as normais OpenGL e os canais vermelho e verde do mapa ARM para oclusão e rugosidade. O material é não metálico. A macro do coral é projetada em três eixos. Sua intensidade orienta o relevo aparente e a rugosidade, sem representar uma medição física.

As malhas originais em `reef-fish.js` usam perfis laterais traçados sobre oito fotografias. A espessura, as nadadeiras, os olhos e a animação são modelados em código. A escala dos peixes é artística. As fotos servem de referência para os flancos, sem estabelecer quais espécies ocorrem na Bonfim.

