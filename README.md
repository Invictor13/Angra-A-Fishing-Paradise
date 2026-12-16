# Angra Fishing Paradise

Protótipo em primeira pessoa com navegação pelo mar, pesca no píer da Bonfim e mergulho pela prainha.

## Alpha 7.2 · Costão granítico terrestre

No **Tour Automático → H → Bioma / Câmera**, veja [39. Granito ao sol](docs/alpha-7/72-rock.png) e [40. Linha da maresia](docs/alpha-7/72-water.png). A malha original da ilha recebeu relevo procedural antes da geração das colisões. As bordas compartilhadas com o gramado foram preservadas. Os mapas fotográficos de [pedra](modelos/Ambientes/igreja-bonfim/pbr/README.md) recebem fissuras, líquens e algas procedurais. A câmera controla o detalhe das cracas.

A umidade acompanha a altura local das ondas e das esteiras numa grade de 32 × 64 amostras atualizada em oito etapas. O limite molhado recua cerca de 4,2 cm por segundo quando a água baixa. É uma aproximação visual, sem simulação de maré astronômica.

## Alpha 7.1.1 · Pátio e beiral da Bonfim

Na estação 35, observe as 74 pontas curvas do beiral, as pedras na entrada e a sombra da amendoeira sobre o caminho. A chapa de bronze e os rebites acompanham a folha da porta principal. O calçamento novo cobre apenas a entrada da varanda.

[Pátio](docs/alpha-7/711-patio.png) · [Fachada](docs/alpha-7/711-sea.png) · [Cais](docs/alpha-7/711-pier.png) · [Chuva](docs/alpha-7/711-rain.png)

## Alphas 7.0 e 7.1 · Luz e materiais da Bonfim

Abra **Tour Automático → H → Bioma / Câmera** e compare as vistas fixas do pátio (35), fachada vista do mar (36), cais dourado (37) e chuva na varanda (38). A câmera do pátio fica a cerca de 1,66 m sobre o terreno.

A varanda combina [materiais fotográficos](modelos/Ambientes/igreja-bonfim/pbr/README.md), sombra de contato pré-calculada e uma aproximação da luz refletida sob as telhas. Os caibros compartilham uma malha. O piso coberto responde menos à chuva que as áreas expostas. As [artes conceituais](docs/alpha-7/conceitos/) orientam o trabalho gradual em terra.

[Pátio anterior](docs/alpha-7/antes.png) · [Pátio atual](docs/alpha-7/patio.png) · [Fachada](docs/alpha-7/sea.png) · [Cais](docs/alpha-7/pier.png) · [Chuva](docs/alpha-7/rain.png)

## Alpha 6.8 · Superfície Viva e Interação Oceânica

Em **Tour Automático → H → Bioma / Câmera**, escolha **33. Golfinhos a bordo** ou **34. Saltos por baixo**. As câmeras acompanham o mesmo percurso na altura do barco e a cerca de dois metros de profundidade. O primeiro salto chega ao ponto mais alto em 5,4 segundos. Os demais golfinhos se alternam entre saltos e respirações.

No jogo livre, navegue em mar aberto perto de X 0, Z 272 e aguarde a passagem do grupo. O mesmo relógio rege os encontros a bordo e no mergulho. As duas câmeras do tour usam o tempo local da estação para repetir a passagem.

A altura da onda local orienta a saída e o retorno. O deslocamento da água usa o sistema de ondas do barco. Respingos, espuma divergente e bolhas usam dois conjuntos de até 768 partículas com ordem de desenho invertida ao mergulhar.

[Salto](docs/alpha-6/68-boat0.png) · [Reentrada](docs/alpha-6/68-boat1.png) · [Visão submersa](docs/alpha-6/68-dive1.png)

## Alpha 6.7.2 · Grandes Encontros Marinhos

Dez [fotografias individuais com créditos e licenças](modelos/Encontros/README.md) fornecem pigmentação e microtextura aos modelos procedurais. A luminância modula a rugosidade e a normal aparente do material PBR. Os recortes se repetem nas UVs locais. O cardume migratório usa um material simplificado.

Cada animal seleciona uma das três malhas de acordo com seu tamanho aparente. A malha próxima entra acima de 31% da altura da tela e permanece até 24%. O cardume usa dois níveis. Cada grupo de mesmo nível e espécie compartilha uma chamada de desenho. A fase de nado acompanha o indivíduo ao mudar de grupo.

Observe as nadadeiras peitorais nas curvas e a alternância entre os passos dos crustáceos. O cenário filtra instâncias fora do campo visual com margem para rotação, movimento e troca de nível de detalhe. A colisão continua usando o terreno completo.

Abra **Tour Automático** e pressione **H**. Em **Bioma / Câmera**, escolha uma estação e feche o painel com **H**.

| Estação | O que observar |
| --- | --- |
| 29. Golfinhos e migração | Cinco golfinhos acompanhando o cardume. A cauda se move verticalmente. |
| 30. Tubarões em mar aberto | Dois tubarões com movimento lateral da cauda. |
| 31. Tubarão-baleia | Encontro raro com um animal de aproximadamente seis metros. |
| 32. Pequenos habitantes do fundo | Vista próxima da areia e das rochas, entre X −268 e −264, Z 77. |

As três primeiras estações mostram os encontros sob demanda. No mergulho livre, as rotas atravessam o oceano a mais de 135 m da origem, em fundos com mais de 14 m. Perto de X 0 e Z 272, observe entre 3 e 10 m de profundidade. As passagens dependem do tempo do jogo e podem demorar. O tubarão-baleia completa um ciclo em cerca de 22 minutos na mesma faixa. Os cardumes migratórios têm até 224 indivíduos desenhados em conjunto.

Na areia, nas bordas de rochas e nos recifes, procure estrelas-do-mar, ouriços, siris, caranguejos, goiás, anêmonas e baiacus. A distribuição do goiá junto às pedras segue um [registro sobre a Baía da Ilha Grande](https://www.communityconservation.net/wp-content/uploads/directory/2354/2354_Rodrigo_Rodrigues_de_Freitas.pdf#page=173). Os modelos, a frequência e as rotas são interpretações para o jogo.

[Golfinhos](docs/alpha-6/672-pod.png) · [Tubarões](docs/alpha-6/672-shark.png) · [Tubarão-baleia](docs/alpha-6/672-rare.png) · [Goiá](docs/alpha-6/672-floor2.png)

O teste `tools/testar-encontros.mjs` cobre as rotas livres e guiadas, a frequência do encontro raro, as sete formas de vida menores e a passagem da câmera junto ao fundo.

## Alpha 6.6 · Vida no Recife

Em **Tour Automático**, abra o painel com **H** e escolha **28. Mergulho · Vida no Recife**. A câmera passa 32 segundos perto de uma área de alimentação em X −269,65 e Z 79,88. Para comparar o mesmo recife à tarde e à noite, altere **Horário** de 16h30 para 22h. A seleção manual mantém a câmera nessa estação.

- Nos recifes e nas pradarias, cardumes de fundo se concentram em áreas de alimentação. A proximidade do mergulhador ou de uma barracuda interrompe a alimentação. À noite, a maioria desses peixes se agrupa perto do fundo.
- A barracuda segue um cardume, antecipa sua trajetória, acelera e se afasta antes da próxima investida. O intervalo varia com a luz. A perseguição dispersa os peixes sem remover indivíduos.
- As garoupas defendem uma área em torno de uma rocha. Os peixes-borboleta percorrem os corais em pares e diminuem o raio de movimento à noite.

[Recife à tarde](docs/alpha-6/recife-tarde.png) · [Recife à noite](docs/alpha-6/recife-noite.png)

O mergulho e o tour mantêm até sete cardumes próximos em simulação. Se a taxa ficar abaixo de 29 FPS por cerca de 2,5 segundos, a resolução interna pode cair primeiro para 92% e depois para 84% por dimensão. Acima de 43 FPS por cerca de seis segundos, ela sobe um nível. Fotos e cenas de superfície usam a resolução normal. A interface mantém o tamanho original.

O teste `tools/testar-comportamento.mjs` acompanha a alimentação, as fases da caça, o efeito da luz, o retorno territorial e a passagem da câmera. As durações são escolhas de jogabilidade.

## Alpha 6.5 · Ecossistema Oceânico Integrado

Abra **Tour Automático**, pressione **H** e selecione **27. Mergulho · Travessia dos Biomas**. Feche o painel com **H**. Em 42 segundos a câmera atravessa cerca de 65 m de areia, pradaria, recife e granito. Na seleção manual ela volta pelo mesmo corredor. No mergulho livre, o trecho vai de X −312 a X −247, perto de Z 84.

No mar aberto, o terreno, as colônias e os cardumes usam as proporções locais de seis ambientes, incluindo fundos profundos e desfiladeiros. Profundidade, declive, corrente e abrigo influenciam a distribuição. Nas áreas de mistura, o nome do local pode exibir dois ambientes. Os pontos de referência da Bonfim continuam nas posições originais.

O jogo mantém até nove setores de fundo carregados. Os peixes consultam a malha local para acompanhar o relevo e recorrem ao cálculo procedural fora dela. A distância de detalhe próximo varia de 14 m nas águas rasas até 10 m em profundidade.

[Pradaria e recife](docs/alpha-6/travessia-recife.png) · [Granito](docs/alpha-6/travessia-granito.png)

O teste `tools/testar-integracao.mjs` percorre a estação nos dois sentidos, verifica colisões e compara os cardumes vistos de setores vizinhos em 80 regiões. O teste `tools/testar-oceano.mjs` verifica as proporções e a distribuição no fundo.

## Alpha 6.4.1 · Vida à deriva

Em **Tour Automático**, abra **H** e escolha **18. Mergulho · Jardim Bioluminescente**. A câmera alterna entre as colônias e os animais suspensos. No mergulho livre, pare entre as duas fileiras de pólipos para ver as medusas e os ctenóforos continuarem à deriva quando o plâncton se acalma.

Cada jardim tem sete águas-vivas e 24 ctenóforos ovais com oito fileiras de luz. As colônias combinam três formas de pólipos, com coroas abertas, alongadas ou com pontas arredondadas. As cores e os pulsos são interpretações artísticas. O teste `tools/testar-jardim.mjs` verifica também a posição dos animais acima do fundo e o movimento com a câmera parada.

[Coroas dos pólipos](docs/alpha-6/jardim-coroas.png) · [Medusas e ctenóforos](docs/alpha-6/jardim-medusas.png)

## Alpha 6.4 · Jardim Bioluminescente

No **Tour Automático**, pressione **H**, escolha **18. Mergulho · Jardim Bioluminescente** e feche o painel com **H**. A travessia de 24 segundos começa às 22h30, com a lanterna baixa. Na seleção manual, a câmera percorre o caminho de volta. **Esc** retorna ao menu.

No mergulho livre, procure X −80, Z 112, a cerca de 33 m de profundidade. O horário do mundo é preservado. Nade junto às colônias e pare por três segundos para observar o brilho do plâncton diminuir. O movimento dos tentáculos e a luz sobre o fundo são simulados por shaders. As 64 colônias usam uma geometria compartilhada de 12 pólipos cada.

[Pólipos de perto](docs/alpha-6/jardim-polipos.png) · [Travessia noturna](docs/alpha-6/jardim-noturno.png)

O teste `tools/testar-jardim.mjs` verifica a posição das colônias, o corredor, a reação ao movimento, o repouso, a mudança brusca de posição e a trajetória da câmera nos dois sentidos.

## Alpha 6.3.1 · Folhas e luz nas clareiras

No **Tour Automático**, abra o painel com **H** e escolha **10. Mergulho · Floresta de Algas**. Observe as bordas das folhas na entrada e os feixes entre as duas clareiras durante a travessia.

Cada uma das 48 lâminas do modelo compartilhado usa uma região da [fotografia de Saccharina latissima de David Csepp, NOAA/NMFS/AKFSC/Auke Bay Lab](https://commons.wikimedia.org/wiki/File:Saccharina_latissima_NOAA.jpg), de domínio público. O jogo inclui o arquivo original e seleciona a região da alga no shader. Nervuras, pequenas incrustações calcárias e falhas nas bordas são procedurais.

A luz simula duas aberturas na vegetação, com direção solar e variação pelo clima. A simulação limita cada feixe à distância visível e não calcula a sombra de cada folha. O teste `tools/testar-floresta.mjs` também confere a separação entre os triângulos dos caules e das lâminas.

[Folhas na entrada](docs/alpha-6/algas-folhas.png) · [Luz entre as algas](docs/alpha-6/algas-luz.png)

## Alpha 6.3 · Floresta de Algas

Em **Tour Automático**, pressione **H**, escolha **10. Mergulho · Floresta de Algas** em **Bioma / Câmera** e feche o painel com **H**. Cada travessia dura 24 segundos. Na seleção manual, a câmera volta pelo corredor. **Esc** retorna ao menu.

No mergulho livre, o antigo Bosque das Fitas fica em X 48, Z 48. O corredor sinuoso atravessa duas clareiras entre 72 grupos de algas gigantes. Um cardume prateado acompanha as curvas. A corrente, a luz atravessando as folhas e as sombras no fundo são aproximações visuais. A mesma distribuição se aplica às demais florestas geradas no oceano, respeitando a orientação e a profundidade de cada local.

[Travessia da floresta](docs/alpha-6/floresta-travessia.png) · [Clareira](docs/alpha-6/floresta-clareira.png)

O teste `tools/testar-floresta.mjs` verifica a implantação das raízes, a altura das algas, a presença do cardume e 1.441 posições da câmera na ida e na volta.

## Alpha 6.2.1 · Gruta das Duas Bocas

Em **Tour Automático**, pressione **H** e selecione **14. Mergulho · Gruta das Duas Bocas** em **Bioma / Câmera**. Feche o painel com **H** para acompanhar a travessia. A seleção manual mantém a câmera na gruta e faz o caminho de volta. **Esc** retorna ao menu.

No mergulho livre, a gruta fica em X 80, Z 48. A galeria tem duas bocas, uma abertura no teto e duas reentrâncias onde o cardume se abriga quando você se aproxima. Para usar a subida assistida, solte as teclas de direção e mantenha o comando de subir. O feixe de luz é uma aproximação calculada no shader da água.

[Entrada da gruta](docs/alpha-6/gruta-entrada.png) · [Interior da galeria](docs/alpha-6/gruta-interior.png)

O teste `tools/testar-gruta.mjs` verifica o recuo dos peixes, a passagem da câmera nos dois sentidos e a subida a partir de seis posições.

## Alpha 6.2 · Casco Partido

Em **Visualizar biomas → Casco Partido**, escolha [Vista externa](docs/alpha-6/casco.png), [Porão](docs/alpha-6/porao.png), [Timão](docs/alpha-6/timao.png) ou [Explorar o casco](docs/alpha-6/travessia.png). O percurso leva 48 segundos e atravessa as duas aberturas laterais. Use **H** para ocultar o painel e **Esc** para voltar. A preferência de movimento reduzido mantém a câmera parada.

Em **Jogar → J → Carta**, escolha o ponto **8 · Casco partido** e ative o guia. O naufrágio fica em X 48, Z 80, a cerca de 20 m de profundidade. A lanterna usa **L**. O corredor liga os dois compartimentos e a faixa central do convés fica aberta. Se o ar acabar no interior, solte WASD para permitir que o jogo conduza a subida.

O casco, as vigas, as vigias e o timão usam a malha de colisão do GLB. As gorgônias e esponjas são decorativas. O cardume residente acompanha a orientação do casco em cada ocorrência no oceano. O efeito de luz usa amostras ao longo da linha de visão e aproxima as aberturas no convés.

Para reconstruir somente o naufrágio, execute `blender -b --factory-startup --python-exit-code 1 -P tools/exploracao.py -- --wreck` na raiz e recompile o jogo. O teste `tools/testar-naufragio.mjs` cobre o percurso e a subida em cinco posições do interior.

## Alpha 6.1 · Transições entre biomas

Em **Visualizar biomas → Banco de areia → Da areia à pradaria**, acompanhe um mergulho de 70 segundos que retorna ao ponto inicial sem cortes. Use **H** para ocultar o painel e **Esc** para sair. Com movimento reduzido, a câmera fica parada na transição.

O gerador considera as colônias dos blocos vizinhos que alcançam a região carregada. Cada raiz pertence a um único bloco de 32 m. A mistura de substratos influencia a formação de colônias costeiras. No oceano, a altura das algas e o tamanho dos organismos menores acompanham a cobertura local interpolada. A faixa de transição da pradaria preserva o centro do banco de areia e o canal de nado.

[Banco de areia](docs/alpha-6/areia.png) · [Borda da pradaria](docs/alpha-6/borda.png) · [Clareira](docs/alpha-6/clareira.png)

O teste `tools/testar-transicoes.mjs` verifica profundidade do percurso, continuidade dos atributos nas bordas e reprodução das posições depois de recarregar a região.

## Alpha 6 · Carta de Mergulho da Bonfim

Em **Jogar**, abra o caderno com **J** e selecione **Carta**. Escolha um dos 11 pontos no mapa ou na lista para consultar a distância horizontal, a profundidade aproximada do fundo e o registro de descoberta. Clique em **Guiar até aqui** e pressione **J** para voltar ao jogo. A seta acompanha a direção da câmera a pé, a bordo e durante o mergulho. Volte à carta para trocar ou encerrar o guia.

O mapa cobre 360 × 200 m e usa o mesmo relevo do jogo, com faixas de profundidade de 5 m. O traço indica a direção em linha reta e pode cruzar a ilha. A chegada é indicada a até 5 m na horizontal. O registro de descoberta continua dependendo da exploração no jogo. O guia dura até ser encerrado ou até recarregar a página.

[Ver a carta](docs/alpha-6/carta.png) · [Ver o guia em jogo](docs/alpha-6/guia.png)

## Alpha 5.4 · Fauna de perto

Abra **Visualizar biomas → Fauna de perto** e escolha [Água-viva](docs/alpha-5/agua-viva.png), [Polvo](docs/alpha-5/polvo.png) ou [Tartaruga-verde](docs/alpha-5/tartaruga.png). Use **H** para ocultar o painel e **Esc** para voltar. A prévia posiciona um exemplar no banco de areia para inspeção. No mergulho livre, os mesmos modelos seguem as rotas e os habitats do mundo.

A prévia da tartaruga aproxima a câmera do [rosto](docs/alpha-5/tartaruga-frente.png) em cerca de 18 segundos, exceto com movimento reduzido. A cabeça gira sobre o pescoço e as pontas das nadadeiras acompanham o impulso com atraso. O casco combina fotografia e placas geradas no material.

A pele do polvo combina pigmentação procedural com uma [fotografia de Greg McFall, NOAA](https://commons.wikimedia.org/wiki/File:GRNMS_-_Octopus_Vulgaris_%2827229369384%29.jpg), de domínio público. A textura acompanha a expansão do manto e a flexão dos braços. A água-viva usa transparência variável na campânula, canais radiais e filamentos.

Os arquivos Blender preservam a superfície com dois níveis de subdivisão. As malhas GLB usam 11.108 triângulos e 11 ossos na tartaruga e 27.164 triângulos e 34 ossos no polvo. O jogo anima a hierarquia de ossos em tempo real em `src/world/fauna-rig.js`. A pose é compartilhada por espécie, com trajetórias individuais. A prévia omite a ilha distante nos quadros sem atualização de sombras.

Cada animal tem três conjuntos de coordenadas UV. O primeiro usa `surface.bin` de 512 × 512 pixels no formato RG8 para altura e rugosidade. O segundo usa um atlas de pigmentação de 1536 × 1536 gerado a partir das fotos locais [da tartaruga](modelos/Ambientes/recife-referencia/pbr/Green-sea-turtle.jpg) e [do polvo](modelos/Ambientes/recife-referencia/pbr/octopus-noaa.jpg). O terceiro delimita as córneas para simular reflexos e profundidade da íris.

Cada polvo visível recebe uma grade de 9 × 9 amostras do leito e das malhas de colisão das rochas. A grade acompanha o deslocamento e ajusta os braços após a animação. O ajuste vertical chega a 16 cm para cada lado. Degraus maiores, saliências e superfícies verticais podem apresentar interseções.

Na raiz do projeto, execute `blender -b --factory-startup --python-exit-code 1 -P tools/animais.py -- --fauna54` para reconstruir os arquivos Blender, GLB e os mapas do polvo e da tartaruga. Use `-- --fauna51` para incluir a água-viva. Depois reconstrua `play/game.js` com `tools/build.ps1`.

O oceano aberto ganhou gorgônias e esponjas nos recifes, variação na escala do granito e redução gradual da cobertura vegetal nas bordas de areia. Os detalhes menores usam limites de distância para reduzir o custo de renderização.

## Alpha 5 · Ecologia do oceano aberto

Em **Visualizar biomas → Oceano aberto**, as seis câmeras mostram regiões geradas no mapa do mergulho livre. O painel informa as coordenadas do centro de cada vista. Use **H** para ocultá-lo e **Esc** para voltar.

| Ambiente | X | Z |
| --- | ---: | ---: |
| [Banco de areia](docs/alpha-5/areia.png) | −380 | 390 |
| [Pradaria](docs/alpha-5/pradaria.png) | 375 | −370 |
| [Recife](docs/alpha-5/recife.png) | −400 | 285 |
| [Granito](docs/alpha-5/granito.png) | 365 | 5 |
| [Fundos profundos](docs/alpha-5/talude.png) | 160 | 110 |
| [Desfiladeiro](docs/alpha-5/canion.png) | 400 | −368 |

A classificação combina profundidade, inclinação, substrato, circulação estimada e luz média disponível no fundo. A distância até a Bonfim serve como aproximação da influência costeira. As variações de clima e hora do dia afetam a iluminação sem deslocar os habitats. A transição começa a 97 m do centro, preservando as referências locais. Elevações submersas entre 175 e 750 m criam trechos rasos. Os cânions usam os pontos de relevo navegáveis do gerador.

As áreas fora da Bonfim usam versões procedurais dos ambientes e a biblioteca compartilhada de modelos. As seis cenas originais continuam disponíveis separadamente. A distribuição pode ser verificada com `tools/testar-oceano.mjs`.

## Alpha 4.3 · Desfiladeiro submarino

Abra **Visualizar biomas → Desfiladeiro submarino**. Selecione a vista geral, o abrigo, o cardume ou o voo entre paredões. **H** alterna o painel e **Esc** volta ao menu.

No mergulho livre, siga até X = −144, Z = 16. O percurso acompanha o eixo Z, de 5 a 27, a cerca de 8 a 11 m abaixo da superfície. O abrigo fica no lado de X crescente, próximo de Z = 19. O leito do canal central chega a cerca de 35 m. O cânion Garganta azul permanece em sua posição anterior.

[Desfiladeiro](docs/alpha-4/desfiladeiro-jogo.png) · [Abrigo](docs/alpha-4/abrigo.png) · [Cardume](docs/alpha-4/cardume.png) · [Voo](docs/alpha-4/voo.png)

## Alpha 4.2 · Fundos profundos

Em **Visualizar biomas → Fundos profundos**, escolha Talude, Ofiúros, Azul profundo ou Descida. A prévia liga a lanterna automaticamente. **H** oculta o painel e **Esc** volta ao menu.

No mergulho livre, o centro do talude fica em X = 144, Z = 16, cerca de 34 m abaixo do nível do mar. A encosta desce no sentido de X crescente. As rochas à esquerda da vista inicial abrigam uma garoupa. A lanterna continua sob controle do jogador.

[Visão geral](docs/alpha-4/talude.png) · [Ofiúros](docs/alpha-4/ofiuros.png) · [Azul profundo](docs/alpha-4/azul-profundo.png) · [Descida](docs/alpha-4/descida.png)

## Alpha 4.1 · Pradaria marinha da Bonfim

Em **Visualizar biomas → Pradaria marinha**, escolha Pradaria, Entre as folhas, Arraia na areia ou Passeio. Use **H** para ocultar o painel e **Esc** para voltar. No mergulho livre, procure a passagem de areia a oeste do banco da Bonfim.

[Vista do jogo](docs/alpha-4/pradaria-jogo.png) · [Folhas](docs/alpha-4/folhas.png) · [Arraia](docs/alpha-4/arraia.png) · [Passeio](docs/alpha-4/passeio.png)

## Alpha 3 · Recife exuberante

Abra **Visualizar biomas → Recife de corais**. Escolha **Jardim** para a vista geral, **Passagem** para se aproximar das colônias ou **Cardumes** para olhar em direção à superfície. Em **Depois → Peixe de perto**, a câmera acompanha um peixe listrado durante as curvas. H alterna os controles e Esc volta ao menu.

Em **Jogar**, mergulhe perto de X = 44, Z = −15. A passagem de areia separa duas encostas com gorgônias, corais-cérebro, colônias lobadas, esponjas e algas. Sete grupos com 83 peixes circulam sobre a passagem. A mesma malha define o relevo, a colisão e os pontos de fixação. Os organismos são decorativos. A distribuição desta etapa é específica do recife de referência.

As encostas usam mapas PBR de rocha. Os corais-cérebro e os sete cardumes recebem texturas fotográficas. Em **Depois**, escolha **Cauda amarela** ou **Cardume azul** para acompanhar os outros peixes. As membranas das nadadeiras são translúcidas. As gorgônias têm três formas e as pontas acompanham a corrente. Consulte as [fontes e licenças](modelos/Ambientes/recife-referencia/pbr/README.md).

Em **Depois → Aproximação**, a câmera avança e recua em ciclos de 18 segundos. No mergulho livre do recife, a aproximação alerta os vizinhos, os peixes procuram abrigos distintos e voltam ao grupo quando o mergulhador se afasta. As vistas de observação permitem acompanhar os animais sem assustá-los.

[Xaréu](docs/alpha-3/xareu.png) · [Corcoroca-listrada](docs/alpha-3/grunt.png) · [Caranha](docs/alpha-3/caranha.png) · [Garoupa-pintada](docs/alpha-3/garoupa.png) · [Aproximação](docs/alpha-3/aproximacao.png)

[Peixe de perto](docs/alpha-3/peixe-finas.png) · [Cauda amarela](docs/alpha-3/amarelo-finas.png) · [Cardume azul](docs/alpha-3/azul-finas.png) · [Jardim](docs/alpha-3/jardim-finas.png) · [Passagem](docs/alpha-3/passagem-finas.png) · [Versão anterior](docs/alpha-3/peixe-pbr.png)

## Alpha 2 · Passagem de granito

Abra **Visualizar biomas → Costão granítico** no menu. **Canal** enquadra a entrada e **Garoupa** aproxima a câmera do abrigo. Use **Parede** para comparar os materiais e **Travessia** para percorrer o canal em 30 segundos, ida e volta. H alterna o painel e Esc retorna ao menu. As opções de água da Bonfim também funcionam aqui.

Em **Jogar**, o centro da passagem está em X = 34, Z = −35, aproximadamente 22 m do Recife de referência no sentido de X e Z decrescentes. O eixo livre segue X de 25,2 a 42,6 com Z = −35. A câmera do laboratório passa entre 3,6 e 4,1 m de profundidade. O abrigo antigo junto à ilha continua disponível.

O padrão usa 17 blocos principais, 68 fragmentos, vegetação, colônias de cracas, um cardume e uma garoupa. A malha de colisão é a própria formação granítica. O teste `tools/testar-costao.mjs` verifica o canal em 175 posições, a abertura superior e o contato lateral. Compile-o como o teste de recife.

No laboratório, **Com splats experimentais** acrescenta 10.751 elipses sintéticas com opacidade gaussiana, orientadas pelas normais do granito. A camada depende da malha para profundidade e iluminação. Uma reconstrução 3DGS a partir de fotos ou múltiplas vistas renderizadas ainda requer capturas e treinamento. Use a mesma câmera, resolução e perfil de água para comparar o tempo médio de GPU.

O granito combina textura mineral em três escalas, fissuras e biofilme. As algas verdes, algas vermelhas e cracas em relevo aparecem em manchas. A distância e o campo de visão limitam os detalhes desenhados.

[Canal](docs/alpha-2/canal-refinado.png) · [Garoupa](docs/alpha-2/garoupa-refinada.png) · [Parede](docs/alpha-2/parede-refinada.png) · [Parede com splats](docs/alpha-2/splats-refinados.png)

Na vista **Parede**, compare a versão anterior acima com as nervuras das folhas, as estrias das cracas e o sombreamento fixo nas bases das colônias.

[Parede em detalhe](docs/alpha-2/parede-detalhes.png) · [Com splats](docs/alpha-2/splats-detalhes.png) · [Canal](docs/alpha-2/canal-detalhes.png) · [Garoupa](docs/alpha-2/garoupa-detalhes.png)

## Alpha 1 · Banco de areia da Bonfim

Selecione **Banco de areia → Imersão** para acompanhar uma volta de 20 segundos. A câmera atravessa a superfície, passa rente ao banco, vira para observar o rastro das nadadeiras e emerge. Use **H** para ver a cena sem o painel. [Microbolhas](docs/alpha-1/bolhas.png) · [Sedimentos em suspensão](docs/alpha-1/dissipa.png) · [Retorno à superfície](docs/alpha-1/gotas.png)

Em **Jogar**, nade a menos de 1,42 m do fundo arenoso e olhe para trás. O rastro se dissipa em poucos segundos. Use **L** para iluminar as partículas. A preferência de redução de movimento do sistema desativa o balanço extra da câmera. Para testar o ciclo de partículas e os limites da câmera, compile `tools/testar-imersao.mjs` como o teste de recife.

Abra **Visualizar biomas → Banco de areia** no menu para visitar três câmeras fixas ou acompanhar o percurso de 24 segundos. Use **H** para ocultar ou mostrar o painel e **Esc** para voltar. Ao trocar de vista, o relógio da cena recomeça com brisa às 09h42. O teste não consome oxigênio. No modo Jogar, o centro do banco fica em X = 0, Z = 56, a cerca de 48 m do píer em linha reta. O fundo fica aproximadamente 4 m abaixo do nível do mar.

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
| `play/game.js` | Código do jogo e bibliotecas |
| `play/island.js`, `environment.js`, `fauna.js` | Modelos e mapas binários comprimidos com gzip |
| `play/textures.js` | Texturas JPEG originais |
| `play/intro.js` | Carregador e versões dos pacotes |

| modelos/ | Cenas e objetos do Blender, organizados por categoria e por conjunto |

O ponto de entrada é `index.html`. O GLB em `modelos/Ambientes/igreja-bonfim/igreja-bonfim-modulo.glb` fornece a ilha e seus marcadores. O oceano usa `Nivel_Mar_Z0` como referência. A superfície acompanha a câmera, com ondas calculadas em coordenadas do mundo para manter o padrão ao se mover. O fundo jogável vem do módulo da Bonfim.

A fonte da Bonfim é `modelos/Ambientes/igreja-bonfim/igreja-bonfim-final.blend`. Para atualizar o módulo, execute o Blender em segundo plano com o arquivo final e o script de exportação:

```powershell
blender -b modelos/Ambientes/igreja-bonfim/igreja-bonfim-final.blend --python-exit-code 1 --python tools/export-bonfim.py -- --output modelos/Ambientes/igreja-bonfim/igreja-bonfim-modulo.glb
```

O exportador prepara as texturas do navegador, o fundo submerso e os marcadores de posição a partir da cena final.

Para recompilar, use Node.js e o pacote npm `esbuild@0.25.12` com o executável da mesma versão. O script procura a API JavaScript junto ao executável ou no projeto. Para instalar localmente, execute `npm install --no-save --package-lock=false esbuild@0.25.12` e depois `./tools/build.ps1 -Esbuild './node_modules/@esbuild/win32-x64/esbuild.exe'` no Windows x64. Confira os pacotes com `node tools/testar-pacotes.mjs`.

Publique os arquivos de `play/` juntos. O carregador usa uma versão por conteúdo e descompacta os dados no navegador com `DecompressionStream`. Para jogar localmente, abra `index.html` com as pastas `styles/` e `play/` ao lado. Em HTTP, publique também os JPEGs de `modelos/` preservando os caminhos. O navegador carrega as fotos diretamente e usa `play/textures.js` somente na abertura local.

Para computadores com dificuldade de renderização, acrescente `?modo=leve` ao endereço do jogo. Esse modo também busca 60 FPS durante o jogo, limita a cena a cerca de 0,52 megapixel, preserva a resolução da interface e limita as texturas do recife a 1024 pixels. Sem o parâmetro, o jogo usa um perfil conservador quando o navegador informa até 4 GB de memória ou até quatro processadores lógicos. Nos dois perfis econômicos, o menu mostra a superfície e o mergulho continua disponível no jogo e no tour.

## Alpha 7.7 — Plataformas e primeira pessoa

Em **Visualizar biomas**, selecione **Mar aberto · Da lagoa ao recife**. A câmera percorre 78 m na primeira das cinco plataformas, passando pelo [fundo arenoso](docs/alpha-7/77-lagoon.png), pela [pradaria](docs/alpha-7/77-meadow.png) e pela [borda do recife](docs/alpha-7/77-rim.png). As plataformas usam as mesmas coordenadas para relevo, vegetação, fauna e identificação do habitat.

Em primeira pessoa, use **1** para a [vara](docs/alpha-7/77-finalbody1.png), **2** para a [bússola](docs/alpha-7/77-finalbody2.png) e **3** para a [câmera](docs/alpha-7/77-finalbody3.png). Com as mãos livres, o braço acompanha o ponto de interação nas portas da capela.

## Recife de referência

### Alpha 7.6 — teste em 1080p

Abra `index.html?modo=1080p` e escolha **Visualizar biomas → Recife de corais**. O perfil usa antisserrilhamento e texturas completas, desliga a resolução dinâmica e ajusta a imagem ao limite de 1920 × 1080 sem distorcer a proporção da janela. Em tela cheia 16∶9, confira **1920×1080** no painel. O número indica a resolução interna do jogo. Em uma tela menor, o navegador ainda redimensiona a imagem para exibição.

Para comparar versões, use o mesmo hardware, navegador e percurso. Registre a pausa da primeira entrada separadamente. Depois de estabilizar, compare FPS, p95 e tempo de GPU. A meta de 60 FPS exige aproximadamente 16,7 ms por quadro.

O jardim usa setores de 4 × 4 m para selecionar as colônias próximas antes de testar cada organismo. As posições e os abrigos continuam definidos no espaço local do recife. Essa etapa reduz o trabalho de seleção. A geração e a liberação de setores sob demanda ficam para a Alpha 7.7.

### Alpha 7.6.3 — detalhe por tamanho na tela

O recife estima o diâmetro de cada organismo em pixels usando a projeção da câmera e a altura do quadro renderizado. Corais e peixes do jardim a menos de 1,5 m usam a malha completa. Fora dessa faixa, uma margem de 10% entre os limites de troca evita oscilações. Os peixes distantes de cada espécie compartilham a malha escolhida pelo maior exemplar visível do lote, mantendo as texturas fotográficas e as nadadeiras translúcidas.

O teste `tools/testar-recife.mjs` confere a distribuição e a cor das colônias depois de girar a câmera, a quantidade de organismos em duas resoluções e o detalhe máximo das sete espécies vistas de perto.

### Alpha 7.6.4 — iluminação e antisserrilhamento

Compare `index.html?modo=1080p` (MSAA, conforme suporte do navegador) e `index.html?modo=1080p&aa=smaa` (SMAA 1× Medium). O SMAA atua sobre as cores finais na resolução do jogo, antes da interface HTML. As três passagens entram na medição de GPU do tour. Confira o contorno das gorgônias e das nadadeiras durante o movimento.

Os coeficientes de absorção e dispersão que dependem da câmera e do clima são compartilhados pelos materiais subaquáticos. O teste `tools/testar-luz-submersa.mjs` compara a nova expressão com a equação original em diferentes profundidades, regiões e condições de visibilidade.

Em **Visualizar biomas → Recife de corais**, use **Antes** e **Depois** para comparar o mesmo enquadramento e horário. **Antes** mostra as formas originais sem o mapa de luz. **Depois** mostra a nova modelagem, a iluminação recalculada e o jardim da Alpha 3. **Esc** volta ao menu e restaura o clima da partida.

A área de teste mede 20 × 20 m e está centrada em X = 44 e Z = −15. Ao alterar a geometria do recife ou do leito de apoio, atualize o mapa de luz a partir do arquivo final do Blender e depois recompile o jogo.

```powershell
blender -b modelos/Ambientes/recife-referencia/recife-referencia-final.blend --python-exit-code 1 --python tools/luz-recife.py
./tools/build.ps1 -Esbuild 'C:\caminho\esbuild.exe'
```

O mapa `recife-luz.bin` é incorporado a `play/environment.js` durante a compilação. Ao montar o canal, o jogo recalcula os canais de altura e exposição e preserva o relevo fino e a porosidade.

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
