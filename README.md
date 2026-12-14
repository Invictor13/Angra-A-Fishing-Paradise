# Angra Fishing Paradise

Protótipo em primeira pessoa com navegação pelo mar, pesca no píer da Bonfim e mergulho pela prainha.

## Alpha 1 · Banco de areia da Bonfim

Selecione **Banco de areia → Imersão** para acompanhar uma volta de 20 segundos. A câmera atravessa a superfície, passa rente ao banco, vira para observar o rastro das nadadeiras e emerge. Use **H** para ver a cena sem o painel. [Microbolhas](docs/alpha-1/bolhas.png) · [Sedimentos em suspensão](docs/alpha-1/dissipa.png) · [Retorno à superfície](docs/alpha-1/gotas.png)

Em **Jogar**, nade a menos de 1,42 m do fundo arenoso e olhe para trás. O rastro se dissipa em poucos segundos. Use **L** para iluminar as partículas. A preferência de redução de movimento do sistema desativa o balanço extra da câmera. Para testar o ciclo de partículas e os limites da câmera, compile `tools/testar-imersao.mjs` como o teste de recife.

Abra **Banco de areia** no menu para visitar três câmeras fixas ou acompanhar o percurso de 24 segundos. Use **H** para ocultar ou mostrar o painel e **Esc** para voltar. Ao trocar de vista, o relógio da cena recomeça com brisa às 09h42. O teste não consome oxigênio. No modo Jogar, o centro do banco fica em X = 0, Z = 56, a cerca de 48 m do píer em linha reta. O fundo fica aproximadamente 4 m abaixo do nível do mar.

A área de referência vai de X = −55 a 95 e Z = −45 a 105. O núcleo de 40 × 35 m exclui raízes de plantas, colônias e pedras procedurais. O relevo usa a mesma grade da colisão. O shader acrescenta as cristas finas, grãos, sombra aproximada da arraia e iluminação. Os feixes rasos usam seis amostras ao longo da visão, sem um mapa volumétrico de sombras para todos os obstáculos.

Para comparar, selecione **Arraia**, aguarde o carregamento dos setores e use a mesma resolução. O painel resume até 300 intervalos após o primeiro segundo. GPU mede a passagem principal quando o navegador oferece um temporizador. As contagens de recursos não representam bytes de memória. Em uma execução local no Chrome a 960 × 540, a vista passou de 101 chamadas e 647.994 triângulos para 64 e 183.459. Os animais e as ondas se movem entre capturas.

[Antes](docs/alpha-1/antes.png) · [Depois](docs/alpha-1/depois.png) · [Captura a 1600 × 900](docs/alpha-1/bonfim.png)

No refinamento da Alpha 1, duas frentes de ondulação alteram a superfície vista de baixo. A largura e o brilho dos arcos de luz variam com o movimento da água. As cristas da areia têm inclinação assimétrica e ficam fixas no fundo enquanto a luz passa sobre elas.

[Banco refinado a 1600 × 900](docs/alpha-1/refinado.png) · [Vista da superfície](docs/alpha-1/superficie.png)

No laboratório, o seletor **Água** permite comparar [Cristalina](docs/alpha-1/clara.png), [Bonfim tropical](docs/alpha-1/tropical.png) e [Turva](docs/alpha-1/turva.png). A troca reinicia a câmera selecionada e as amostras de desempenho. A fase inicial das ondas é fixa durante a comparação. Ao sair, o jogo restaura a água e as ondas da partida. A GPU média usa até 60 medições da passagem principal, com intervalo mínimo de 100 ms entre consultas.

## Abrir no navegador

Dê dois cliques em `index.html` e selecione **Jogar**. Você começa no pátio da Bonfim e pode caminhar, mergulhar, pescar ou embarcar no mesmo mundo. O jogo funciona offline e o navegador precisa ter WebGL 2 disponível. O Three.js 0.180.0 vem incluído com sua [licença MIT](vendor/three/LICENSE).

## Exploração de barco

Olhe para o barco e pressione **E** quando aparecer o aviso de embarque. Dá para subir do píer ou da água perto da superfície. **W/S** acelera e dá ré, **A/D** vira o barco e **Espaço** freia. **E** permite sair em mar aberto e **X** pula do barco. A âncora segura a posição, com balanço e giro leves.

Ao voltar ao píer da Bonfim, freie, olhe para ele e pressione **E** quando aparecer o aviso de atracação.

## Pesca a bordo

Em água aberta, freie com **Espaço** e pressione **G** para baixar a âncora. Selecione a vara com **1**. Mire para fora do casco e use clique esquerdo ou **F** para arremessar e clique esquerdo para fisgar. Segure para recolher e solte se a tensão subir. Recolha a âncora com **G** para voltar a pilotar e atracar.

## Pesca a partir da margem

Use **1** para selecionar a vara. Da praia, das rochas ou do píer, mire em água aberta e clique ou pressione **F** para arremessar. Durante o arremesso e enquanto a linha estiver na água, o personagem fica parado. Mova o **mouse** para guiar a vara e a isca. Segure o **botão esquerdo** para recolher devagar, mesmo sem peixe. Clique ao receber o sinal de fisgada. Durante a briga, mova a vara contra a corrida e solte o botão se a tensão subir. A barra de tensão indica o risco de ruptura e a segunda barra mostra o fôlego do peixe.

O cardume passa entre os apoios e aumenta a chance de mordida nas proximidades da boia. Movimentar a vara enquanto espera também ajuda a atrair os peixes. São cinco capturas possíveis, cada uma com peso, arrancadas e janela de fisgada próprios. Carapau, sargo, robalo, parati e garoupa.

| Controle | Ação |
| --- | --- |
| WASD | Andar e nadar |
| Shift esquerdo ou direito | Correr em terra enquanto estiver pressionado |
| Mouse ou setas | Olhar |
| E | Interagir com o barco ou o cais quando estiver olhando para ele |
| X | Pular do barco |
| J | Abrir o caderno com a primeira captura e o recorde de peso de cada espécie |
| G | Baixar ou recolher a âncora |
| 1–9 | Selecionar um atalho. A vara entra em cena no 1 e é guardada ao escolher um espaço vazio |
| Clique esquerdo | Arremessar e fisgar. Segure para recolher |
| C | Mergulhar |
| Espaço | Pular em terra, subir durante o nado ou frear o barco |
| R | Voltar ao pátio e levar o barco de volta à Bonfim |
| Esc | Pausar |

Se o navegador limitar a captura do mouse, use as setas ou arraste sobre a imagem.

## Sobrevoo

No menu, selecione **Sobrevoar** para explorar o cenário pelo ar. Use **WASD** para voar, mouse ou setas para olhar, **Espaço** para subir, **C** para descer e **Shift** para acelerar. **R** volta à vista aérea inicial e **Esc** retorna ao menu.

## Céu, clima e mar

O dia passa em aproximadamente oito minutos de jogo. Nuvens, iluminação e reflexos mudam enquanto você explora. A primeira chuva começa a se formar após cerca de 40 segundos e depois dá passagem ao tempo aberto. As ondas acompanham o clima. A água rasa e a espuma de margem usam a altura real do terreno trazido do Blender. O relógio do clima fica parado no menu e durante a pausa.

O barco deixa uma esteira que persiste por alguns segundos. A natação perto da superfície cria ondulações mais leves. No mergulho, a visibilidade diminui com a profundidade, a luz do sol projeta reflexos animados e a iluminação próxima ajuda a explorar as algas e as rochas ao redor da Bonfim.

Os recifes da prainha, das estacas e do costão são preparados no primeiro mergulho. Os detalhes só entram na renderização debaixo d’água e conforme a proximidade. Visitar cada habitat o registra no caderno de pesca. Observe as ondulações do cardume na superfície, especialmente com luz do dia e mar calmo.

Para visitar o **Recife de referência**, saia de barco pelo píer e siga em diagonal à esquerda por cerca de 35 metros. Mergulhe para encontrar o banco de areia com corais e algas. O paredão fica no lado voltado para mar aberto. O conjunto do Blender fica em `modelos/Ambientes/recife-referencia/`.

Além do recife de referência, o fundo procedural combina bancos de areia, recifes de corais e costões profundos. Navegue para longe da Bonfim e mergulhe para registrar no caderno o bioma e as coordenadas do trecho. A mesma região reaparece ao voltar. Os trechos submersos são gerados conforme a proximidade, com até nove ativos ao redor do mergulhador. Na superfície, esse sistema não gera nem desenha trechos.

O fundo de transição acompanha o declive da prainha até o mar aberto. Os cardumes circulam em profundidades diferentes, com espécies costeiras perto da Bonfim e peixes de passagem também longe do fundo. As peças editáveis de algas, rochas e fauna ficam na biblioteca marinha do recife de referência.

O botão **Teste de FPS** no menu roda um percurso com superfície, entrada no mergulho, três biomas, troca de trechos e subida. Mantenha a aba em primeiro plano por cerca de 35 segundos. O painel informa FPS médio, tempo de quadro p95, pior quadro e quantos quadros passaram de 50 ms. Para medir o primeiro carregamento, recarregue o `index.html` antes do teste.

## Estrutura

| Caminho | Responsabilidade |
| --- | --- |
| `src/core/` | Cena, câmera, iluminação e renderização |
| `src/player/` | Controles, movimento e transição entre terra e água |
| `src/world/` | Ilhas, oceano e colisões |
| `src/fishing/` | Arremesso, fisgada, recolhimento e renderização dos equipamentos |
| `src/navigation/` | Pilotagem, embarque, ancoragem e atracação |
| `src/ui/` e `styles/` | Mira, atalhos de itens e avisos de interação |
| `vendor/three/` | Arquivos do Three.js usados pelo protótipo |
| `play/game.js` | Arquivo gerado para o navegador, com as cenas e modelos incorporados |

| modelos/ | Cenas e objetos do Blender, organizados por categoria e por conjunto |

O ponto de entrada é `index.html`. O GLB em `modelos/Ambientes/igreja-bonfim/igreja-bonfim-modulo.glb` fornece a ilha e seus marcadores. O oceano usa `Nivel_Mar_Z0` como referência. A superfície acompanha a câmera, com ondas calculadas em coordenadas do mundo para manter o padrão ao se mover. O fundo jogável vem do módulo da Bonfim.

A fonte da Bonfim é `modelos/Ambientes/igreja-bonfim/igreja-bonfim-final.blend`. Para atualizar o módulo, execute o Blender em segundo plano com o arquivo final e o script de exportação:

```powershell
blender -b modelos/Ambientes/igreja-bonfim/igreja-bonfim-final.blend --python-exit-code 1 --python tools/export-bonfim.py -- --output modelos/Ambientes/igreja-bonfim/igreja-bonfim-modulo.glb
```

O exportador prepara as texturas do navegador, o fundo submerso e os marcadores de posição a partir da cena final.

Ao editar o JavaScript ou substituir o GLB, regenere o arquivo de jogo com `./tools/build.ps1 -Esbuild 'C:\caminho\esbuild.exe'`. A ferramenta usa o executável portátil do esbuild 0.25.12. Para jogar, basta o `index.html` com as pastas `styles/` e `play/` ao lado.

## Recife de referência

Em **Comparar recife**, use **Antes** e **Depois** ou as setas esquerda e direita. A câmera fica fixa a 7,5 m de profundidade. As duas opções usam a mesma hora do dia e o mesmo leito. **Antes** mostra as formas originais sem o mapa de luz. **Depois** mostra a nova modelagem e a iluminação recalculada. **Esc** volta ao menu e restaura o clima da partida.

A área de teste mede 20 × 20 m e está centrada em X = 44 e Z = −15. Ao alterar a geometria do recife ou do leito de apoio, atualize o mapa de luz a partir do arquivo final do Blender e depois recompile o jogo.

```powershell
blender -b modelos/Ambientes/recife-referencia/recife-referencia-final.blend --python-exit-code 1 --python tools/luz-recife.py
./tools/build.ps1 -Esbuild 'C:\caminho\esbuild.exe'
```

O mapa `recife-luz.bin` contém visibilidade do céu, altura, relevo fino e porosidade. Ele é incorporado a `play/game.js` durante a compilação.

O script `tools/refinar-recife.py` recria a modelagem atual a partir de `3-Fases no Blender/recife-fase-luz.blend`. Ele substitui os arquivos finais do recife. Para reproduzir essa etapa, execute o comando abaixo antes de gerar o mapa de luz. O arquivo `recife-fase-luz.glb` é a geometria de comparação e deve permanecer na pasta de fases.

```powershell
blender -b "modelos/Ambientes/recife-referencia/3-Fases no Blender/recife-fase-luz.blend" --python-exit-code 1 --python tools/refinar-recife.py
```

## Colônias no oceano procedural

A biblioteca `colonias.blend` usa peças do recife final. Cada formação tem uma versão detalhada e outra com o sufixo `_LOD`. As mesmas instâncias mudam de detalhe a 14 m e saem do desenho após 35 m. A colisão usa a silhueta simplificada nas duas distâncias. Os cardumes estimam a altura das formações próximas para nadar acima delas. As sombras da própria colônia ficam nas cores dos vértices. O relevo exclusivo do mapa de luz continua restrito ao recife de referência.

Para regenerar `colonias.blend` e `colonias.glb`, execute o comando na raiz depois da modelagem de referência e antes de recompilar. O script usa a ordem dos vértices de `refinar-recife.py`.

```powershell
blender -b modelos/Ambientes/recife-referencia/recife-referencia-final.blend --python-exit-code 1 --python tools/colonias-recife.py
```

O teste de geometria visita nove pontos, retorna ao primeiro, verifica os contatos e simula a travessia. As medições de CPU não incluem o desenho na GPU. Para medir FPS, use o botão **Teste de FPS** no jogo.

```powershell
esbuild tools/testar-recife.mjs --bundle --platform=node --loader:.glb=binary --loader:.bin=binary --tsconfig=jsconfig.json --outfile="$env:TEMP/afp-teste-recife.cjs"
node "$env:TEMP/afp-teste-recife.cjs"
```

## Fauna do mergulho

Cada uma das sete espécies tem uma pasta em `modelos/Peixes`, com fonte Blender, GLB e prévia. O script `blender -b --python tools/animais.py` regenera e substitui esses modelos e imagens. Preserve edições manuais antes de executá-lo.

`src/world/wildlife.js` distribui territórios por trecho e atualiza a fauna próxima durante o mergulho. O controlador compartilha os cardumes e o relevo com o restante da simulação. Até oito indivíduos por espécie usam a mesma geometria em uma chamada de desenho por espécie. O teste de recife inclui o ciclo da tartaruga e a resposta dos peixes à barracuda.

## Mergulho

Use C para descer, Espaço para subir e L para alternar a lanterna durante o mergulho. O símbolo ao lado do O₂ fica dourado com a luz ligada. A reserva dura até 150 segundos em repouso e diminui mais rapidamente ao nadar, especialmente com Shift. Há alertas a 25% e 10%. Com a reserva vazia, a subida é automática. Use WASD para contornar obstáculos. A descida volta a ficar disponível com 20% de ar. Na superfície, a recarga completa leva 10 segundos. Para testar o ciclo de oxigênio, execute `node tools/testar-mergulho.mjs`.

## Exploração submarina

O **Teste de FPS** percorre os cinco ambientes. No modo Jogar, aproximar-se de cada local durante o mergulho registra a descoberta no caderno (J). Os primeiros pontos têm coordenadas fixas em metros. Outros trechos usam a semente do oceano.

| Local | X | Z | Profundidade aproximada do fundo |
|---|---:|---:|---:|
| Bosque das fitas | 48 | 48 | 17 m |
| Casco partido | 48 | 80 | 20 m |
| Gruta das duas bocas | 80 | 48 | 21 m |
| Garganta azul | 80 | 80 | 21 m |
| Jardim de luz | -80 | 112 | 33 m |

A gruta tem duas entradas. Se o ar acabar no corredor central, solte WASD para deixar o jogo conduzir a saída antes de subir. A lanterna usa L.

Os módulos de Blender ficam em pastas individuais dentro de modelos/Ambientes. O comando `blender -b --python-exit-code 1 -P tools/exploracao.py` regenera e substitui as cinco cenas, exportações e prévias. Guarde alterações manuais antes de executar. Recompile o jogo após alterar os GLBs.

## Pesca e equipamento

Pressione J antes de arremessar para montar o conjunto. A escolha fica salva no caderno quando o armazenamento local está disponível. A linha lançada bloqueia a troca. F ou clique esquerdo arremessa. Mova o mouse com pausas para animar a isca. Clique no sinal dourado para fisgar. Compense a corrida do peixe com o mouse e solte o botão esquerdo se a tensão subir.

| Isca | Preferências |
|---|---|
| Camarão | Sargo e robalo |
| Massa | Parati e carapau |
| Sardinha | Garoupa e dourado-do-mar |
| Meia-água | Robalo e Fantasma da Bonfim |

O fluorcarbono favorece aproximações. O multifilamento absorve melhor as arrancadas. O molinete costeiro é rápido e o oceânico oferece mais alcance e freio. O dourado-do-mar é raro e favorece tempo claro e cardumes. O Fantasma da Bonfim é uma variedade fictícia lendária favorecida pela noite, pelo crepúsculo e pela chuva.

Para testar os arremessos, use o mesmo comando de compilação do teste de recife substituindo o arquivo de entrada por tools/testar-pesca.mjs. O script tools/trofeus.py recria os dois modelos especiais no Blender e substitui suas respectivas exportações e prévias.

## Caderno de bordo e progressão

Abra o caderno com J. A partida fica pausada durante a consulta. O inventário mantém o equipamento e o viveiro. Soltar uma unidade não apaga recordes. O diário permite girar os sete modelos de pesca com o mouse ou as setas. Peso e comprimento podem ter campeões diferentes. Comprimentos são simulados por espécie a partir desta versão. Capturas anteriores contam para XP e recordes de peso, sem criar peixes extras no viveiro.

A cada 30 XP, gaste um ponto na aba Mergulho. As duas melhorias de cada peça permitem atingir 240 s de ar em repouso, 30% a mais de velocidade horizontal e 85% a mais de intensidade do facho.

Durante o mergulho use P para fotografar sem HUD. O álbum aceita 12 fotos JPEG e permite baixar ou excluir individualmente. Se faltar espaço ou o navegador negar armazenamento, baixe as fotos temporárias antes de sair. O caderno e as fotos usam chaves locais do navegador. Mantenha o mesmo perfil e caminho do index.html. Apagar dados do navegador pode remover as partidas. A posição e as ações em curso não são salvas.

Para testes locais de progresso, use o mesmo comando de compilação do teste de recife com tools/testar-progresso.mjs como entrada.

## Relógio, clima e mar

Abra J → Inventário → Hora e clima. Arraste o horário para ver a luz mudar, escolha uma condição e ajuste a ondulação separadamente. A prévia mantém o jogador, a pesca e o oxigênio pausados. Marque Manter esta hora para impedir o avanço do sol. Retomar ciclos naturais reativa a passagem do tempo e o clima automático a partir da hora escolhida. O caderno salva os ajustes manuais. A sequência automática varia entre partidas. O teste de FPS e a comparação do recife usam condições controladas.

Para verificar a lógica do clima, use o comando de compilação do teste de recife com tools/testar-clima.mjs.
