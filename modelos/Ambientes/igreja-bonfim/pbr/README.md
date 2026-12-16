# Materiais da Bonfim

Fotografias e mapas de materiais do Poly Haven, publicados sob [CC0](https://polyhaven.com/license).

| Material | Aplicação |
| --- | --- |
| [White Plaster Rough 01](https://polyhaven.com/a/white_plaster_rough_01) | Cal, paredes, colunas, molduras e soleiras |
| [Clay Roof Tiles](https://polyhaven.com/a/clay_roof_tiles) | Cerâmica das águas e fiadas |
| [Wood Table Worn](https://polyhaven.com/a/wood_table_worn) | Madeira dos bancos, portas, painéis e caibros |
| [Rock 01](https://polyhaven.com/a/rock_01) | Granito do costão, com projeção nos três eixos |

Os doze JPEGs em 1K são compartilhados por material. O mapa de cor usa sRGB. A normal OpenGL e os canais de oclusão e rugosidade do ARM são lineares. A pintura, o desgaste junto à base e a sombra de contato da varanda são calculados pelo jogo.

Em HTTP o jogo carrega os JPEGs desta pasta diretamente. Ao abrir o arquivo local, o navegador usa o pacote independente `play/chapel.js` produzido por `tools/build.ps1`. Se as fotos estiverem indisponíveis, a inicialização mantém as texturas do modelo original.
