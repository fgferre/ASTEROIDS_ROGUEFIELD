# Pendências — o que está quebrado e o que falta

Lista viva do que está aberto, nas palavras do dono. Fechados em 19/10 pelo veredito dele jogando (Mac M1, 60 fps):
1, 3, 6, 7, 8, 9; e 10–14 (o goal de 18/10) feitos na conversa local em 19/10; 17 (câmera) fechado por ele em 20/10 —
história no git. Leia só a seção O BASTÃO e o item da vez; o resto, por `grep`.
Item resolvido sai da lista e vira commit; a história de cada número fica no git (`git log --all --grep="(NNN)"`).
Número é identidade, não posição: item novo entra no fim da sua seção. **Próximo número livre: 86.** (O 73 está reservado: a revisão dos chefes, escrita no ramo dela.)

## O BASTÃO — onde as sessões pararam (21/12) — a `main` está publicada até a versão 0.8.5 (PR 329, do `rodada-085/tela`, 21/12)

**21/12, publicação da 0.8.5 e faxina (vale sobre o que estiver mais abaixo e disser outra coisa):** depois do aviso de
que a onda do Dash estava no jogo de teste, ele mandou (só texto colado, pouco antes das 17h48): _"Ficou excelente — os dois detalhes da
onda do Dash (o porte no Dash de lado e a volta para o piscar depois da janela do Dash) estão aprovados exatamente como
ficaram"_ e _"Pode fechar e publicar a versão **0.8.5** agora, e logo em seguida fazer uma **faxina geral completa** no
Mac e no GitHub (autorizo explicitamente apagar tudo abaixo, sem precisar perguntar de novo)"_. Eu não fiz a pergunta de
publicar: o sim veio dele. Entram e fecham com a publicação os itens 78 a 85: o freio na curva, a explosão do freio de
emergência e do Blink, as quatro melhorias, as três escolhas (HUD, Arc, órbita), os quatro arremates, os cinco
refinamentos, as quatro escolhas de 21/12 e a onda do Dash. A versão tem 3 novidades, 9 melhorias e 8 consertos.
**Nenhum texto dele diz que voou o pacote final:** as escolhas vieram por cartão, foto e filme, e os itens 83 e 85
pediam que ele jogasse. Não conferido por ninguém em aparelho de verdade: controle, celular, Safari. Não conferido em
quadros: a onda do Dash depois de um Retry ou de uma entrada de chefe de verdade, dois Dashes seguidos e o Dash com o
Escudo ligado. O círculo tracejado do alcance do ímã fica como está, por palavra dele. **A faxina que ele mandou apaga
para sempre a pasta `src/exported-assets/` inteira** (o quadro e seu histórico, os cartões, as respostas coladas, os
recados, os originais sem compressão dos sons, o roteiro da fila da máquina), as notas das conversas e as capturas
temporárias: os caminhos `respostas/...` e `cartoes/...` citados nesta lista deixam de existir a partir de hoje, e o
que vale das palavras dele é o que está escrito aqui. Também saem as pastas de trabalho `-luz`, `-r085` e `-teste-084`
e os ramos da rodada, aqui e no GitHub.

**9/12, publicação da 0.8.4 (vale sobre o que estiver mais abaixo e disser outra coisa):** depois de eu dizer que a
cópia de teste estava completa, que a checagem passava aqui e no GitHub e que só faltava ele jogar, ele perguntou _"O
que que falta fazer agora? Me explica."_ e _"Minha dúvida é se daquele relatório que você recebeu do Gemini, se você
conseguiu resolver todos os problemas."_; à resposta (14 de 16 pontos resolvidos, os outros 2 de fora por decisão dele)
disse _"ok pode juntar publica limpar."_. Eu não fiz a pergunta de publicar: o sim veio dele, sem a lista na frente.
Entram os itens 70 a 77: o som no iPhone, o fim de setor, os sons dos chefes, a dificuldade dos chefes, a auditoria de
8/12, as vozes novas do Wake e do Anel, a fala de morte e o controle. A versão tem uma novidade (a peça do Hangar que dá
um Retry a mais), 31 melhorias e 24 consertos. **Nenhum desses itens fecha com a publicação:** ele não disse que jogou
com o controle de verdade, que ouviu a fala de morte no jogo, nem que ouviu os sons dos chefes e o som proposto para a
parede do Herald of Dust. Ninguém conferiu um controle, um celular nem o Safari de verdade; o intervalo entre chefes do
Boss Rush, a morte entre duas camadas e a morte no mesmo instante do último inimigo têm só teste automático. Ficam de
fora por decisão dele: o botão de copiar o diagnóstico e as arenas maiores que a tela (até o primeiro mapa grande). O
`PLAN.md` de 30/11 sai da raiz com esta publicação; seus quatro passos sem marca ficam na história do git.

**29/11, publicação da 0.8.3 (vale sobre o que estiver mais abaixo e disser outra coisa):** terminada a revisão de
sobras, ele disse _"me avisa quando terminar, aeh podemos publicar."_; à pergunta "Publico como versão 0.8.3, com esta
lista e a limpeza das pastas e ramos?", _"Sim, publica"_. Entram os itens 66 a 69 (as auditorias 9 e 10, o menu em
funil, as leituras do Codex e do Gemini) e a revisão de sobras; os botões Save replay e Open replay não entram (item
62). A versão não tem novidade: cinco melhorias e oito consertos. Ficam de fora, como antes: as vozes das cinco falas
novas do final, a segunda parte da abertura que ele ainda não viu rodar no Tesla, um botão no
celular para as Settings sobre as cartas e quatro sobras de tela pequena. Nenhum item fecha antes de ele jogar: ele não
disse que jogou o jogo de teste, e ninguém conferiu um controle, um celular nem o Safari de verdade. O passo novo de
publicar (a cópia pronta do jogo clássico) roda no GitHub pela primeira vez nesta publicação.

**29/11, manhã (vale sobre o que estiver mais abaixo e disser outra coisa) — ainda NÃO publicado, e a pergunta de
publicar não foi feita de novo (ele disse "Ainda não" duas vezes):** ele colou as leituras do Codex e do Gemini sobre o
ramo `auditoria-10/conjunto`: _"veja o que o codex e o Gemini falaram :"_. Cada ponto foi provado antes de mexer e
todos estão consertados no mesmo ramo (item 69). Depois pediu uma revisão de sobras (_"pode rever para ter certeza que
nao estamos deixando lixo para trás?"_) e, quando a coordenadora quis adiar parte dela, _"porque deixar para depois?
qual sua logica aqui?"_: código morto (o novo e o antigo), regras escritas em dobro e as quatro marcas de replay foram
limpos no mesmo ramo, e os botões Save replay e Open replay saíram por decisão dele (item 62). Ele ainda não jogou nada
disso.

**28/11, noite (vale sobre o que estiver mais abaixo e disser outra coisa) — ainda NÃO publicado (ramo
`auditoria-10/conjunto`, que contém o `auditoria-9/proposta`):** à pergunta de publicar a 0.8.3 ele respondeu _"Ainda
não"_ e colou a volta do Codex sobre o trabalho da auditoria 9 e uma auditoria nova do Gemini sobre a 0.8.2:
_"coordene os trabalhos por favor"_. Quando a coordenadora cortou pontos por conta própria: _"quem pediu isso para vc?
nao é para cortar nada..."_; das arrumações internas: _"isso nao melhora o desenvolvimento futuro a arquitetura?
melhora a eficiencia e entendeimento do projeto para novas AIs?"_. Todos os pontos dos dois relatórios estão feitos ou
com veredito provado (item 67). Ele liberou duas coisas, _"Sim, libero os dois"_: as letras do jogo guardadas dentro do
jogo, e o jeito de publicar (com a cópia pronta do jogo clássico guardada no GitHub). Depois passou uma linha nova,
_"segue uma linha q acho q vale a pena:"_, o menu principal em funil; viu três maquetes navegáveis e aprovou a
recomendação da coordenadora: _"Ok aprovado sua recomendação."_ (item 68). Ele não jogou nem viu nada do que foi
construído, só as maquetes. Com tudo pronto e mostrado numa página, à pergunta "publico como versão 0.8.3, com a
lista que está na página?" ele respondeu, em 29/11: _"Ainda não"_. A versão nova e a limpeza esperam a palavra dele. Ninguém conferiu num
aparelho de verdade: celular, controle, o navegador do carro, o som no iPhone, o Safari.

**28/11, fim da tarde — depois da 0.8.2, ainda NÃO publicado (ramo `auditoria-9/proposta`):** ele colou uma auditoria
de fora (Gemini) sobre a 0.8.2 — _"recebi uma auditoria do gemini:"_. Os oito pontos foram conferidos no jogo rodando
e os confirmados estão consertados no ramo (item 66). A coordenadora mandou quatro perguntas numa página; ele
respondeu: _"Não entendo essas perguntas que você me mandou. Existe só uma decisão. O que melhora o produto? O que
melhora a experiência do usuário? O que uma empresa, uma software house séria faria nesses casos? Não entendo você me
mandar umas perguntas assim. Resolve."_ As três questões de produto foram decididas pela coordenadora (item 66). Ele
não disse "publica": publicar a 0.8.3 e a limpeza esperam essa palavra.

**28/11 (vale sobre o que estiver mais abaixo e disser outra coisa):** a versão 0.8.2 vai ao ar por ordem dele — à
pergunta "Publico a versão 0.8.2 com esta lista, a limpeza e a linha das regras?", _"Sim, publica"_ (27/11, perto da
meia-noite) — pela PR do `publicar/0.8.2` para a `main`. Em 25/11 ele tinha respondido _"Ainda não"_ e pedido tudo
antes: _"vamos resolver tudo antes de publicar,,,"_; das duas reformas grandes, _"Não, antes"_; do jeito de conferir,
_"eu sou vou olhar depois que tudo estiver pronto."_; do visual do motor novo, _"vamos de B"_. Entra:

- o final da campanha (49), com a escolha que cabe no celular e no celular muito pequeno (50, 51), as letras no tablet
  (52) e o som das conchas (54); a pausa logo depois da escolha (53) segue como estava, medida e não consertada;
- a peça que falha ao ligar (55) e o clarão dourado preso nas cenas (56);
- o motor 3D novo (61), no visual B;
- os consertos das auditorias de fora 7 e 8 (62), entre eles a reforma das teclas, do controle e do toque nas telas
  (as Settings abrem por cima das cartas, do baú, da tela de morte, da vitória e da escolha do final), e as duas
  reformas grandes: o Retry que continua a luta com o chefe de onde parou (64) e as cartas por um caminho só (65);
- as cartas que fazem o que dizem, com o teste que vigia (63), e quatro decisões de carta: a cadência de tiro exata, o
  Reactor Bleed e o Grav Anchor dizendo o que fazem, o empurrão do freio de emergência valendo por meio segundo, e o
  segundo nível da Targeting Matrix com a Scatter Coil.

As quatro decisões de carta entram como estavam no jogo de teste, pela recomendação da coordenadora: ele não trocou
nenhuma, e os endereços de comparação saíram antes de publicar (um lembrete de fora, que ele passou junto com o sim).

Nenhum desses itens fecha com a publicação: cada um fecha quando ele aprovar jogando. Ele não disse se jogou o jogo de
teste antes do sim. Ninguém conferiu num aparelho de verdade: os menus com um controle, o celular (os botões de toque,
o SKIP, a pausa com as Settings), a sensação do Retry com cada chefe, o final com o controle e o visual novo num
iPhone; os números de sensação seguem dele.

Os replays gravados antes desta versão deixam de tocar; progresso, pilotos e Hangar ficam intactos.

**Fica de fora:** as vozes das cinco falas novas do final (37); a segunda parte da abertura
(o carregamento que trava no Tesla e no celular; o trabalho está guardado no ramo `abertura/sem-travar`); um botão no
celular para abrir as Settings com as cartas ou a escolha do final na tela (botão novo na tela é escolha dele); quatro
sobras de desenho em tela pequena (no `BACKLOG.md`).

**24/11 (vale sobre o que estiver mais abaixo e disser outra coisa):** a versão 0.8.1 vai ao ar por ordem dele — à
pergunta "Publico a versão 0.8.1 com esta lista, a limpeza e a linha das regras?", _"Sim, publica"_ — pela PR do
`publicar/0.8.1` para a `main`. Do número ele tinha dito: _"acho que mesmo todas essas mudanças nao fazem subir para
0.9.0... ainda assim com tudo que fizmeos deixaria como 0.8.1"_; e antes, _"Espera tudo junto"_. Entra:

- o controle nos menus (39): a mira redonda do apontador, e o B e o Esc que voltam da tela dos pilotos (42);
- a fase que não avançava depois do Retry e o tipo da pedra na tela de morte (43);
- as pedras do fundo do menu (44);
- o corpo da nave (45): o coice nos canos, a inclinação do casco, o freio que espera, o coice leve, e o strafe desde o
  começo (Z e C, A e D com o Espaço, o analógico de lado, o LB com o Flight Computer; o escudo no LT);
- o menu que se explica para quem chega (46);
- a câmera (47): a lente fechada e a câmera mais perto, com setas, na tela pequena;
- as cutscenes (48): o B logo depois do Launch, a história da Wake em todo lançamento, e pular segurando 1,5 s.

Nenhum desses itens fecha com a publicação: cada um fecha quando ele aprovar jogando. Ele ainda não conferiu num
controle e num celular de verdade o LB com o Flight Computer, o escudo no LT, o pular segurando, a câmera de perto e os
botões de toque; os números de sensação seguem dele.

Os replays gravados antes desta versão deixam de tocar (o voo mudou); progresso, pilotos e Hangar ficam intactos.

**Fica de fora:** o final novo (49), que ele aprovou em três atos com cinco falas novas e está sendo construído no
ramo `historia/final`; as vozes (37); a segunda parte da abertura (o carregamento em
fatias, espera o teste dele no Tesla).

**23/11 (vale sobre o que estiver mais abaixo e disser outra coisa):** a versão 0.8.0 vai ao ar por ordem dele — à
pergunta "Publico a versão 0.8.0 com esta lista, trocando a configuração de checagens do GitHub?", _"Sim, publica"_ —
pela PR do `publicar/conjunto` para a `main`. Entra:

- o voo, um algoritmo só (40);
- as cartas por arma (41): a Harmonic e a Scatter nas cinco famílias, a Seeker em três; dos números da Scatter e da
  Seeker, jogando o conjunto, ele disse _"Ficam como estão"_;
- as ferramentas das rodadas mais rápidas: a checagem que não repete o que já passou e os testes no Node fixo
  (24.22.3, o mesmo no GitHub, que passa a exigir a checagem `validate`).

Os replays gravados antes desta versão deixam de tocar (o voo mudou); progresso, pilotos e Hangar ficam intactos.

**Fica de fora:** as vozes (37); a segunda parte da abertura (o carregamento em fatias, espera o teste dele no Tesla).

**21/11, à noite (vale sobre o que estiver mais abaixo e disser outra coisa):** a sexta auditoria de fora vai ao ar
por ordem dele — à pergunta "Publico os cinco consertos de pilotos e replays?", _"Sim, publica"_ — pela PR do
`auditoria/seis` para a `main`. Ao relatório ele tinha dito _"o codex mandou um recado para vc verificar:"_, e valia a
ordem do dia: _"Vamos resolver os problemas todos, verifica se são problemas mesmo e resolva."_ Avisado de que as
gravações antigas deixam de tocar (_"Se as gravações antigas forem importantes para você, me diga antes de
publicar."_), respondeu só _"Sim, publica"_. Entra:

- pilotos em duas abas: a pergunta antiga de apagar só apaga o piloto sobre o qual perguntou;
- a aba percebe que a outra mexeu no piloto dela, para de gravar, volta à tela inicial, e o Continue recarrega a página;
- o botão de apagar velho não dá mais erro;
- o mesmo piloto em duas abas não se sobrescreve;
- replays na versão 10: as gravações de versão 9 são recusadas com o aviso que já existe;
- o "tentar de novo" de um replay mantém as melhorias gravadas.

**Fica de fora**, como na publicação anterior: as duas perguntas da abertura (cartão `abertura-7`); a segunda parte da
abertura (o carregamento em fatias, espera o teste dele no Tesla); o planeta (36); o tiro na pedra com a cor da luz e a
morte do chefe que treme duas vezes (35, 38); as vozes (37); as naves do jogador (20); as cartas por arma.

**21/11, mais tarde (vale sobre o que estiver mais abaixo e disser outra coisa):** a quinta auditoria de fora e os
cristais vão ao ar por ordem dele — à pergunta "Publico os consertos do Codex com os cristais novos?", _"Sim,
publica"_ — pela PR do `jogo/conjunto-3` para a `main`. Ao relatório ele tinha dito _"o codex (chatgpt astra high)
achou alguns problemas:"_ e depois _"Não vamos esperar eu jogar, não. Vamos saber se é um problema mesmo antes de
jogar e vamos resolver. Não vamos ter preguiça, não. Vamos resolver os problemas todos, verifica se são problemas
mesmo e resolva."_ Entra:

- o dash para trás com o analógico do Xbox no voo Classic, e o freio de emergência que reconhece a ré pelo analógico;
- a mira com o analógico direito sem zerar a aceleração do direcional, no voo Modern;
- no toque, o dedo que movia a nave depois de uma tecla esconder o direcional;
- o Esc segurado em Settings que levava direto à tela inicial;
- o toque rápido no RB que mudava a aba sem renovar o prazo de inatividade;
- o piloto apagado numa aba que voltava quando a outra aba comprava no Hangar;
- o replay que começava com os números da nave de quem assiste (142 de casco virava 135, e a carta inicial sumia);
- o escudo do Hunter Elite quebrado que voltava cheio no "tentar de novo";
- a música da campanha trocada quando se escolhe rápido um setor e depois outro;
- os cristais do fundo da Crystal Choir com a cor B e os leques (_"B e a forma"_, _"Forma 1, leques"_; ele tinha
  dito _"A minha crítica é quanto ao cenário 3D, aqueles cristais que ficam ao fundo"_), com o custo de construí-los reduzido;
- as ferramentas de teste atualizadas: o `npm audit` não acusa nenhum alerta (antes eram 14, três críticos; nada
  disso ia para quem joga).

Só ele confere: o controle de verdade, o iPhone de verdade e o Tesla. **Fica de fora:** as duas perguntas da abertura
(cartão `abertura-7`); a segunda parte da abertura (o carregamento em fatias, espera o teste dele no Tesla); o planeta
(36); o tiro na pedra com a cor da luz e a morte do chefe que treme duas vezes (35, 38); as vozes (37); as naves do
jogador (20); as cartas por arma.

**21/11 (vale sobre o que estiver mais abaixo e disser outra coisa):** os consertos de 20–21/11 vão ao ar juntos, por
ordem dele — primeiro _"vamos esperar as outras conversas volgtarem para publicar todos os consertos junto"_, depois, à
pergunta "Publico o jogo com tudo junto?", _"Sim, publica"_ — pela PR do `jogo/conjunto-2` para a `main`. Entra: a
volta à tela inicial pelo nome do jogo no menu, no iPad, no iPhone e no computador (_"B, nome do jogo"_); a abertura
com o robozinho em camadas na pista separada, que parou de travar no iPhone simulado, e a música chegando mais cedo
numa rede fraca (ele tinha dito: _"aquela página que tem a animação do People Studio Labs, ela fica engasgando"_ e
_"Eu acho que a graça dessa tela era justamente dela servir como uma animação que distrai, né?"_); o controle de Xbox
— o menu inteiro alcançável com destaque de console e LB/RB entre as abas, os dois analógicos com força (_"B, dois
analógicos"_), dash e escudo nos ombros (_"ok com a sugestao"_); a marca da contagem no lugar das luzes soltas das
placas da primeira fase (_"B, marca da contagem"_; ele tinha dito _"Tem umas luzes, né, azuis, vermelhas, e elas tão
estranhas"_). Só ele confere: o controle de verdade e o robozinho num iPhone de verdade; o Tesla, só depois de
publicar. **Fica de fora:** os cristais do fundo da Crystal Choir (cartão `cenario-3`: _"A minha crítica é quanto ao
cenário 3D, aqueles cristais que ficam ao fundo"_); a cena no celular e a música do menu numa rede fraca (cartão
`abertura-7`, as duas perguntas dele); a segunda parte da abertura (o carregamento em fatias, espera o teste dele no
Tesla); o planeta (36); o tiro na pedra e a cor da luz (35, 38); as vozes (37); as naves do jogador, que ele vai levar
a outra AI (20).

**20/11, à noite (vale sobre o que estiver mais abaixo e disser outra coisa):** o toque em telas que se dizem
computador vai ao ar por ordem dele — à pergunta "Publico já estes quatro itens do toque?", _"Sim, publica"_ — pela
PR do `controle/toque-em-computador` para a `main`. Ele tinha perguntado: _"Eu tentei fazer funcionar a tela touch no
browser do meu Tesla, que é um modelo 3, e não funcionou o touch"_ e _"como que a gente faria para contornar isso? Até
porque diversos computadores hoje têm tela touch."_ Entra: num computador, o primeiro toque de dedo traz o direcional,
o DASH, o SHIELD e a pausa, e uma tecla ou o controle devolvem ao teclado (um clique de mouse nunca liga o toque); a
chave "Touch Controls: Auto / Always" em Settings → Controls, só no computador, com a linha do que a tela diz ao
navegador (_"A, só nos ajustes"_); instalar como aplicativo — no iPhone e, pela primeira vez, no iPad, o aviso da
entrada com os dois passos desenhados (_"gostei desse que vc coloca os simbolos"_), no Android o botão Install do
próprio navegador na entrada e no computador no alto do menu, depois de Settings (_"gostei do A"_); o ícone, uma pedra
de veios dourados fotografada no jogo (_"gostei mais do foto do jogo"_), e o nome inteiro embaixo dele, "Asteroid
Roguefield", que o celular corta (_"Asteroid Roguefiled"_). Limites ditos a ele: a confirmação de instalar de verdade
e o teste no Tesla só depois de publicar; o ícone grande (512 px) sai um pouco mais macio. **Fica de fora:** a volta à
tela inicial pelo toque (cartão `volta-1`, A ou B, sem resposta; hoje, pelo toque, só os 2 minutos parado no menu);
as naves do jogador, que ele vai levar a outra AI (20); a rodada seguinte (35, 36, 37 e a luz, 38).

**20/11, mais tarde (vale sobre o que estiver mais abaixo e disser outra coisa):** os save games vão ao ar por ordem
dele — à pergunta "Publico os save games e a volta à tela inicial?", _"Sim, publica"_ — pela PR do `piloto/saves`
para a `main`. Ele tinha perguntado: _"Eu não entendi aonde que ficou aquela questão que a gente conversou sobre ter
os saving slots"_ e _"depois de muito tempo na tela do Mission Control, sem atividade, ou depois que a pessoa der ESC
nessa tela, será que não valeria a pena voltar para a tela inicial do menu de Start?"_. Entra: três pilotos, cada um
com o seu progresso, escolhidos depois do PRESS START; quem já joga vira o Piloto 1 com o progresso inteiro; no menu
("Mission Control"), o Esc sem painel aberto e 2 minutos parado voltam à tela do PRESS START (_"2 minutos"_,
_"Esmaece, música segue"_); a troca de piloto é por esse caminho. O parágrafo de baixo, que deixava os pilotos de fora,
vale só para a publicação anterior.

**20/11 (vale sobre o que estiver mais abaixo e disser outra coisa):** a rodada de 19–20/11 vai ao ar por ordem dele —
à pergunta "Publico o jogo com tudo, sem os pilotos?", _"Sim, publica"_ — pela PR do `jogo/conjunto` para a `main`.
Entra: jogar no iPhone e no iPad pelo toque, com o painel novo (o radar mais transparente: _"Ficou bom"_) e as cartas
no celular com a setinha que abre a carta (_"B — com a setinha que abre a carta"_; a trilha só com a conta); a
abertura nova do Pipo Studio Labs (_"gostei mais da opcao C"_), com frases de carregamento no lugar das dicas, a música
do menu só depois do toque que sai dela e a animação do robozinho (_"Ficou bom"_ aos três ajustes); a cena do
cargueiro com os motores do jogo (_"Ficou bom"_) e a música nova feita no Flow Music desde a primeira cena
(_"Nova 2"_); o escudo apertado sem a carta responde com a tremidinha e o bipe de hoje (_"B. Tremidinha"_, _"1. O bipe
de hoje"_); as pedras dos setores do fundo, os impactos com a travadinha e o tiro perfurante; o menu sem a faixa
escura; os consertos das quatro auditorias de fora, cada um provado no jogo; o site passa a esperar os testes antes de
ir ao ar. **Fica de fora**, para a publicação seguinte: os três pilotos (`piloto/saves` em 98a69b16; juntar hoje briga
com a tela de carregar). **Conferência (19/11), a lista inteira:** _"Está bom"_ ao primeiro chefe, aos ataques dos
chefes, ao chefe final, à Mother e ao Interdictor, à dificuldade fase a fase, à pilotagem, ao começo da partida, à
Stasis, ao radar e aos instrumentos, ao Boss Rush, aos nomes, aos sons e à música — por isso os itens 2, 16, 18, 25 e
31 saíram da lista; o dano das pedras nos capítulos II e III ele não viu. **A rodada seguinte**, das observações dele:
o tiro que empurra e gira a pedra onde tocou (35); o planeta e as placas de luz (36); vozes e roteiro (37); as naves
do jogador (20); a abertura mais rápida (a compilação medida no carregamento, no `BACKLOG.md`). Trabalho novo sai de um
ramo novo a partir da `main`.

**18/11 (vale sobre o que estiver mais abaixo e disser outra coisa):** a rodada de 16–18/11 foi fechada e publicada
por ordem dele — _"ok, está ok para publicar. vamos encerrar essa rodada de desenvolvimento e vamos deixar o github e
o projeto todo limpo e organziado e publicado"_ e, depois de ver o que sobra e o que seria apagado, _"Pode seguir"_ —
pela PR do `jogo/conjunto`. Entrou: cartas e trilha de pilotagem; hangar com medalhas, loja e pressão; trilha sonora;
efeitos de dano e impacto; 17 dos 43 sons trocados de gerador; pedras que se partem pela própria forma e o Pulse que
as parte em sequência; a cena da história com o cargueiro Wake e a ignição única. Decisões dele de 18/11: a doação
aparece e não espera a troca dos sons (_"nao precisa segurar nada pode usar as musiscas e sons feitos
tranquilamente"_); a cena da história não muda com "menos movimento" (_"ok, esperado, nem quero que fique..."_). Ele
ainda julga jogando a lista da conferência final, que não marcou: chefes, dificuldade fase a fase, sensação da nave,
radar e naves, sons e música. Trabalho novo sai de um ramo novo a partir da `main`.

**15–16/11 (vale sobre o que estiver mais abaixo e disser outra coisa):** ele reafirmou o modo dono — _"que se
sentisse dono do projeto, para passar por cima dessas coisas"_: escolha antiga não é motivo para deixar de melhorar —
e pediu _"tudo que vc fizer eu quero o antes e depois para comparar aonde eles mudam"_. Duas auditorias de fora
(Gemini) foram conferidas ponto a ponto rodando o jogo; os consertos entraram pelas PRs #308–#311 por ordem dele
(_"Pode juntar"_, _"Conserte"_). Sugestão de outro modelo não se descarta em uma linha (_"um modelo realmente
inteligente trouxe esses pontos"_): fechar a conta proposta por proposta — feita, feita de outro jeito e por quê, não
feita e por quê. **Câmera:** ele jogou três enquadramentos e escolheu — _"Fica a C"_ (o campo enche a tela na
largura); os defeitos da câmera de 19/10 foram corrigidos e ela mergulha para perto na queda de chefe (esses números
ele ainda não julgou em separado). **Fluidez** (`perf/fluidez`, sem mudança de imagem): entrou na `main` pela PR #313 (a
câmera pela #312), depois de ele jogar — _"Quero jogar antes"_ (14/11); a versão de teste que ele jogou em 16/11 já a incluía. Ele decide
jogando: o Salvage ao sair pela pausa e por máquina abatida, os corações, o canto seguro da Foundry Mother, os Casters
em uníssono, a morte dos Heralds, o som de ataque de Prime e Choir no aviso (tudo na última linha do `BACKLOG.md`).

**Estado em 12/11 (vale sobre o que estiver mais abaixo e disser outra coisa):** em 12/11 ele entregou o projeto —
_"Esse projeto é seu… Decida o que fazer"_, _"o projeto está sendo tocado por você"_, _"não necessariamente algo que foi
feito… quer dizer que isso é definitivo e que está bom o suficiente… você mesmo deve perceber e avaliar"_ — e autorizou
conversas paralelas. A campanha de nove fases (seis Sentinels, três Wardens) entrou na `main` pela PR #303 (12/11) e está publicada. O
trabalho de 12–13/11 entrou pela PR #305 (13/11, por ordem dele); o detalhe ficou no `PLAN.md`, hoje só no histórico do git. A visão do
jogo é `docs/GAME_DESIGN_MASTER_PLAN.md` (22/10). Conteúdo hoje: 16 inimigos, 7 armas, 39 cartas, 3 cascos, 15 camadas
na descida, 3 biomas, 3 Wardens, 3 Heralds, Sentinels por fase; o golden trace tem 26 cenários. Dois pedidos dele
estão em conversas paralelas: audição de som e painel menor em imagens. Ele ainda não jogou nada de 12/11.
**13/11:** ele respondeu à página de decisões (`src/exported-assets/decisoes/`, fora do git) e escolheu os sons dos
sete chefes novos; as respostas viraram os itens 26 (complemento) e 27–32 abaixo. Ainda não publicar: _"quero jogar
antes"_. Autorizou regravar o golden trace (feito) e arquivar as sessões e ramos de 12/11.
**13/11 à noite:** depois de aprovar por imagem e de ouvido a viagem (filme, sons, trilha, vozes), os ataques dos
chefes, o brilho e as vozes de todos os personagens, ele mandou: _"Vamos comittar, mergear, limpar e publicar"_ → a
PR #305 entrou na `main` e o site tem a campanha de dez fases. **Ele ainda não jogou nada de 12–13/11**: decide
jogando a luta do Interdictor (e se os aparelhos levam tiro), os volumes de voz/trilha, a cura, o alarme de casco
baixo. Trabalho novo sai de um ramo novo a partir da `main` (o primeiro: `som/armas-inimigos`, os dezesseis sons
que ele escolheu em 13/11, item 18).

**Como retomar (conversa local, qualquer máquina):**

1. `git checkout main && git pull && git checkout -b <ramo novo> && npm ci && npm run done` (gate = lint + formato + testes + build; o golden trace de
   26 cenários prova comportamento igual). Jogo: `npm run dev` → `http://localhost:5500/ASTEROIDS_ROGUEFIELD/`. Captura: o
   navegador embutido da conversa local (não há scripts de sonda ou captura no repo).
2. Ler, nesta ordem: este BASTÃO; `CONTENT.md` (como adicionar inimigo,
   arma, carta, casco, fase, bioma, chefe — um arquivo cada, zero linhas no motor); `docs/NORTE.md` (§1 ficção, §2–3
   arte); `BACKLOG.md`.
3. Juntar na `main` sempre por pull request (a conversa local tem feito isso; o hook bloqueia publicar a `main` direto).

**Regras dele que valem para sempre:** (a) agir independentemente e crescer o jogo a cada rodada; (b) toda rodada
melhora também gráficos, efeitos, câmera, jogabilidade e UX; (c) tudo em inglês no jogo; (d) números são "proposta"
nomeada no conteúdo — ele julga jogando; (e) um commit por fatia, com captura; (f) nunca `git add -f`; (g) docs só com
o que está aberto; (h) **maquete antes de código** para interface e câmera (ele aprova a imagem, depois se implementa);
(i) **"às vezes menos é mais"** — a primeira câmera diretora foi rejeitada por overengineering; a de dois estados
(perto/aberta) foi aprovada.

- **Aprovado por ele (até 20/10):** a janela inteira com tela cheia (_"tudo está rodando liso, não precisa medir
  nada"_); a câmera de dois estados (_"está boa, pode fechar"_); as chegadas dos Wardens (_"aprovado"_); a arena com
  volume de qualquer ângulo; os sons que escolheu (`SOUND.md`).
- **Veredito dele, jogando (20/10):** _"por enquanto eu diria que a gente está numa fase beta. O jogo ainda não tem
  conteúdo suficiente… algo que a gente tem aqui para poucos minutos de jogo… nada do trabalho que a gente fez é
  perdido, mas eu acho que falta uma visão grande das fases, da história e do mapa"_.
  - Som (revisar _"mais para frente"_): o tiro _"está com um barulho constante, um pouco chato… tinha que ser um pouco
    mais sutil"_; ao motor _"falta… umas camadas de som mais graves"_; ao começar a partida _"tem um barulhinho que
    parece que foi herdado do modelo antigo… precisa refazer"_; a trilha _"vai fazendo umas frequências chatas… para
    criar uma tensão… não funciona bem… repensar toda essa parte"_; _"a única coisa… funcionando bem é a música da
    introdução"_ (feita por ele).
  - Baú: _"a abertura do baú foi legal, me agradou"_.
  - Painel e telas: _"me agradou essa versão nova"_; os indicadores na nave _"deixa a interface mais clean"_; _"alguns
    elementos estão muito grandes… podem diminuir um pouco, ocupar um pedacinho menor do layout"_.
  - Modo daltônico: _"nem testei, não é importante isso agora"_. Anel de perto: _"tem que refinar ainda"_.
  - Estrutura: capítulos com fases, fases com ondas e um chefe no fim; _"o próximo capítulo da história… a gente talvez
    mude totalmente o cenário"_; uma árvore de habilidades, equipamentos e melhorias liberada aos poucos com o dinheiro
    ganho, como no Vampire Survivors, pensada junto com a evolução e o tempo para vencer cada desafio; ligar tudo num
    roteiro que faça sentido (item 19).
- **Avisos desta sessão:** o navegador escondido do app toca som — sair da página do jogo ao terminar e todo
  Playwright de ajudante com `--mute-audio`; ele não vê o painel do navegador quando não está na janela desta conversa
  (mandar o endereço local); até 4 ajudantes ao mesmo tempo (limite do app).
- **Abertos dele:** itens 20, 27, 35, 36 e 37 abaixo. `BACKLOG.md`: notas técnicas, não são dele.

**Vereditos dele até aqui:** Rodadas 5–13 aprovadas jogando (M1, 60 fps; "é pouco conteúdo… Vampire Survivors são
dias de desafio"); primeira câmera contínua rejeitada; câmera de dois estados e chegadas dos Wardens aprovadas
jogando (20/10); "não tem problema mostrar a borda"; "a gente quer ver o inimigo chegando" (sem pausar a cena).

**Avisos de processo:** até quatro ajudantes ao mesmo tempo (limite do app), cada um com os arquivos dos outros nomeados; `pgrep -f`/
`pkill -f` matam o shell do ajudante; `set -o pipefail` em cadeias com testes; um ajudante pode "cair" sem escrever —
conferir o diff; apagar refs remotas em massa é bloqueado na nuvem (a limpeza foi feita localmente: de 224 ramos
antigos restam ~29); o erro de console `game-session` → `renderer` ao carregar é antigo e não impede a partida.

## Jogabilidade e sensação

- **(35)** Impacto do tiro na pedra (19/11, na conferência): _"acho que tem que ter um impacto do tiro que faça a
  pedra se moviemntar, seja rodando um pouco, tem que ter uma física do impacto do tiro (memso que seja fake para
  efeitos de arcade) o incandescente tem que ser aonde o tiro efetivamente tocou a pedra."_ Fecha quando ele aprovar
  jogando. 21/11, ramo `tiro/na-pedra` (cartão `tiro-1`): a marca nasce onde o tiro toca e a pedra dá um tranco e gira,
  só no desenho. Resposta dele (21/11, à noite): _"Tiro 1.1 — Quanto a pedra pula e gira com cada tiro? Como nos
  filmes"_ e _"Tiro 1.5 — Depois de matar o chefe, a câmera lenta de subir de nível fica? Fica como está"_. Fecha quando
  ele aprovar jogando.
- **(39)** O controle de videogame (20/11, fim da noite, com o controle do Xbox): _"A movimentação em menus por
  controle de videogame, eu estou testando no do Xbox, mas deve ser igual em qualquer controle, ela é impossível pelos
  menus. Simplesmente não funciona. […] a gente tinha que repensar essa navegação como se esse jogo fosse meio que
  nativo pro videogame […] quando é por ficha, às vezes os jogos fazem alguns para passar de uma ficha para outra,
  usando o LB e o RB. […] Tem jogos que usam até um mouse, né, como o Halo […] a gente tem que ter sensibilidade de
  quanto que a gente está apertando. […] num controle, o controle ele pode jogar pouca potência ou muita potência, né?
  […] a gente pode criar um controle padrão, né, quando está usando o controle, em que a aceleração fica num analógico
  e virar para a direita e para a esquerda fica em outro analógico. […] Acionar escudo, qual que seria a tecla mais
  comum, o dash, qual que seria a tecla mais comum, né?"_ Texto inteiro em `quadro/respostas/controle-20-11.txt`.
  Feito e publicado em 21/11 (ramo `controle/videogame`, cartão `controle-1`): destaque de console nos menus, LB/RB
  entre as abas, dois analógicos com força, dash e escudo nos ombros; conferido com um controle imitado. Falta só ele:
  fecha quando ele aprovar jogando com o controle de verdade.
  Jogando a 0.8.0 (23/11): _"Percebi também um problema de navegação dos menus do lugar, que é possível selecionar
  alguns itens para serem comprados no controle. […] Talvez a saída seja realmente a gente ir para o modelo do Halo,
  que cria um mouse pointer que é controlado pelo controle. E a gente desiste de fazer esse trabalho, que parece que é
  muito complexo. Vamos deixar tudo adaptado para o mouse, só que o mouse vai ser controlado pelo controle, quando o
  controle tiver. E a gente tem que criar um pointer bonito, né?"_ e _"E aí a gente teria que direcionais analógicos
  para mexer no mouse, né? E um outro direcional, ele mexeria no page up, page down, de onde o mouse estiver com foco.
  […] E a gente continua funcionando também o LB, o RB, essas coisas."_ No cartão `apontador-1`: _"A mira redonda"_,
  _"Boa (0,9 s)"_, _"Sim, gruda de leve"_. No ramo `controle/apontador`: o apontador em todos os menus; a velocidade e
  o grude esperam ele usar com o controle dele.
- **(40)** O voo, um algoritmo só (21/11, à noite, na conversa do controle): _"o algoritmo ele é um só para tudo,
  né? Para movimento, o que que faz a nave se movimentar? É o thruster. [...] A nave ela é movimentada porque está
  ligado um thruster. E o thruster ele faz o movimento real da nave. Então, se ela precisa parar, seja por freio
  automático, seja pela ação do usuário, né, é, isso é refletido, obviamente, no thruster da forma física realista, de
  acordo com os thrusters que já existem hoje na nave. A gente não vai desenhar nada novo, né?"_ Texto inteiro em
  `quadro/respostas/freio-automatico-21-11.txt`. Em 22/11 ele mandou tocar a frente. Ramo `voo/um-algoritmo`: estudo
  entregue (cartão `voo-1`). Ao estudo ele disse (22/11): _"vamos deixar a e b printos para testrar."_ As duas
  estão prontas ao lado do voo de hoje, pelo endereço (`?voo=a`, `?voo=b`; cartão `voo-2`). Depois (22/11): _"Ainda não consegui decidir.
  Eu acho que eu preciso fazer um teste com os upgrades para entender como que é a evolução em cada modo."_ Os
  endereços de teste com as cartas em cinco degraus estão no cartão `voo-3`. Voando os degraus (22/11): _"a gente
  tem que repensar o modo com o computador de manobra [...] tinha que estar ter uma sensação de que a nave está mais
  poderosa, mais rápida, mais manobrável."_ Análise e três propostas de moderno (`?moderno=1|2|3`) no cartão `voo-4`.
  Ao voo-4 (22/11): _"Eu gostei do Turbo."_, a chama com _"um estouro"_ e depois _"uma chama constante"_, e o começo
  sem atrito: _"o modo inicial, ele é o modo simulação"_. O voo que fica (`?voo=c`) no cartão `voo-5`. Depois (22/11): _"Quando a gente faz o giro da
  nave, ela também deveria ter momentum, né? E quando a gente solta, imediatamente ela para o giro."_ e _"o que faz
  parar o giro de forma automática não é o RCS, é as cartas [...] de freio"_: giro com momento no voo que fica.
  Voou (22/11): _"voei, fica com ajustes, está bem difícil, mas peguei um UCS e nao melhorou o giro"_; combinado com
  ele (_"concordo, faz assim"_): a RCS é a dona do giro, o freio da viagem, e o giro do começo para sozinho devagar.
  Cartão `voo-7`. Ao `voo-7` (22/11): _"Ficou bom: o voo que fica — obs: acho que o giro pode ter um pouco de
  assitencia desde o inicio, mas muito pouco no inicio para ter mais dificuldade no voo. a medida que evoluir
  melhora."_ e a chama constante _"Assim, um terço do estouro"_. A ajuda do giro no começo ficou a metade. Em 22/11,
  20h30, a coordenadora mandou o voo que fica virar o único voo neste ramo (sem juntar nem publicar). Publicado na
  0.8.0 em 23/11. Fecha quando ele aprovar voando.
- **(41)** Cartas por arma (21/11): _"Está faltando criar cartas para cada tipo de arma, é isso? Isso seria um ramo
  inteiro, né, para a gente repensar."_ e _"vamos manter ele no nosso backlog por enquanto, mas não vamos tirar do
  radar. Em breve a gente retoma esse trabalho."_ Retomado em 22/11 (ramo `cartas/por-arma`): o mapa, medido no jogo,
  está no cartão `cartas-por-arma-1`. Respostas dele aos cartões 2 e 3 (22/11): tudo _"Gostei: pode construir"_; a Scatter
  e a Seeker ganham versão própria _"aos poucos, depois da Harmonic"_; os números da Scatter, _"Decido jogando"_. No ramo:
  as cartas de número e as cinco famílias próprias da Harmonic. Em 23/11 a Scatter e a Seeker ganharam as delas, com
  os nomes que ele escolheu: Kindling, Discharge, Implosion e Scrap Rounds na Scatter; Thermite, Storm Warhead e
  Gravity Warhead na Seeker (cartões `cartas-por-arma-7` e `cartas-por-arma-9`). Jogando o conjunto (23/11), dos números
  da Scatter e da Seeker: _"Ficam como estão"_. Publicado na 0.8.0 em 23/11.
- **(42)** Voltar com B e ESC no menu (23/11, jogando a 0.8.0, dito na conversa da fase presa): _"Agora eu estou na
  tela de Choose Your Pilot, eu não consigo dar B para voltar para a tela de Start do menu inicial. Deveria ser
  possível, você não acha? Ele está preso nessa tela, eu sou obrigado a escolher um piloto nesse momento. Se eu
  apertasse B aqui, ele deveria voltar para a tela de Press Start."_ No ramo `conserto/voltar-do-menu`: B e ESC na
  tela dos pilotos voltam para Press Start (com a caixa de apagar aberta, só fecham a caixa). Fecha quando ele aprovar
  jogando.
- **(43)** A fase que não avança (23/11, jogando a 0.8.0, Layer 4 do Capítulo I, semente 2058876584, VETERAN): _"o
  jogo ficou preso na layer 4 - chapter I"_ e _"eu matei todos os inimigos e ele não conseguiu avançar a fase,
  entendeu? Não sei se era para entrar agora algum inimigo, coisa do gênero, boss, mas enfim, tá parado aí, matei tudo
  que tinha na tela e não tem mais nada para matar."_ Texto inteiro em `quadro/respostas/fase-presa-23-11.txt`. Causa,
  provada no jogo sem janela com a semente, a dificuldade e as cartas dele: quando a explosão de uma pedra volátil ou
  de uma mina Tether mata a nave, a cópia para o Retry sai sem a morte desse inimigo na conta, e a fase volta esperando
  uma morte que não vem mais. Já existia na 0.7.0. Ramo `conserto/fase-presa`. Fecha quando ele jogar sem travar.
- **(46)** Onboarding do menu para quem chega (23/11, à coordenadora): _"Será que a gente tinha que fazer um pequeno
  onboarding para quem chega a primeira vez? Saber que tem todas as sessões que tem, como que monta a sessão, o que
  que faz cada modo, é, falar sobre o hangar, o que que tem dentro do hangar, o que que você acha?"_ No cartão
  `onboarding-do-menu-1`: _"Cada tela se explica numa linha na primeira vez, uma linha fixa na dificuldade, e a linha
  quando o Salvage dá para comprar a primeira coisa"_ e, dos textos, _"Bons assim"_. No ramo `menu/onboarding`: as três
  linhas da primeira vez e as frases fixas (Campaign, dificuldade, abas Ship e Medals). Fecha quando ele aprovar vendo
  como quem chega.

- **(45)** O corpo da nave (23/11, jogando a 0.8.0): _"essa tremida que a nave dá a cada tiro, ela não tá boa.
  [...] fazer os canos das armas sofrerem esse recuo, ao invés do corpo inteiro da arma ficar quicando."_ Do casco:
  _"quando a gente olha a nave de cima e a nave está fazendo movimentos de thruster [...] o casco fica completamente
  still."_ E: _"a gente poderia introduzir o movimento strafe."_ Texto inteiro em `quadro/respostas/corpo-da-nave-23-11.txt`.
  Do freio (23/11): _"me parece que as cartas de freio [...] freiam a nave até mesmo quando a gente está usando os
  thrusters para acelerar ela. [...] O freio só entra quando nenhum controle está sendo acionado."_
  (`quadro/respostas/freio-com-motor-23-11.txt`); medido: com o motor apertado a carta não freia, entra nos toques de W
  e ao soltar o W para virar. Respostas dele ao cartão `corpo-da-nave-1` (23/11): o coice _"Canos + o casco cede"_, a
  inclinação _"Média"_, o freio _"A + espera um instante (toques de W não freiam)"_. Ramo `nave/corpo`: o coice e a
  inclinação construídos (só desenho); o freio construído (espera todas as teclas e mais 0,25 s). Fecha quando
  ele aprovar voando. O strafe construído com a RCS System: teclas Z e C, LB no controle (no voo do começo, o analógico
  esquerdo de lado), e o escudo passou para o LT (decisão da coordenadora). Respostas dele ao cartão `corpo-da-nave-3`
  (23/11): o empurrão do tiro _"Leve"_, o strafe _"Com a RCS System"_, o botão _"LB, como você sugeriu, e o escudo muda
  de botão"_. O coice leve construído: todo tiro empurra a nave em qualquer voo, mais por tiro numa arma mais lenta. Testando o conjunto (23/11):
  _"no teste que fiz o strafe nao funcionou..."_ e _"Eu acho que o Strafe deveria funcionar independente do RSS, você não
  acha?"_. O strafe passou a existir desde o começo; a RCS System só o deixa mais forte. Depois: _"funcionou, mas acho
  que no teclado pode ter uma ativsacao tb alternativa segurando um modificador de direita esquerda comom no controle.
  pode deixar o z e c, mas essa opcao adicional é otima tb."_ e, à sugestão do Espaço, _"Sim, Espaço"_; o Espaço
  segurado faz o strafe com A e D.
- **(47)** A câmera: a lente e a tela pequena (23/11, jogando a 0.8.0). Da lente: _"tem momentos em que a nave parece
  que está levemente inclinada no eixo X dela. [...] se isso não é alguma coisa a ver com Field of View, o FOV, que cria
  um efeito de lente estranho, de acordo com a posição da nave dentro da tela."_ Da tela pequena: _"quando a gente está
  jogando em telas muito pequenas, será que a gente não tinha que pensar nesse zoom dinâmico para ele se adaptar a isso?
  Porque a gente não vê quase detalhe nenhum, fica muito pequeno."_ Textos inteiros em
  `quadro/respostas/nave-inclinada-lente-23-11.txt` e `zoom-telas-pequenas-23-11.txt`. Respostas dele ao cartão
  `camera-1` (23/11): a lente _"A · lente fechada (20°)"_; a tela pequena _"C · mais perto + setas na borda (a vista
  aberta abre como hoje)"_. Ramo `camera/lente-e-zoom`: a lente A e a tela pequena C construídas (abaixo de 1155 pontos
  de largura a câmera chega mais perto, no máximo 1,6 vez; números de sensação). Fecha quando ele aprovar jogando, no
  computador e no celular dele.
- **(48)** As cutscenes (23/11, jogando o conjunto com o controle). O defeito: _"Percebi um bug. Se eu começar o jogo e
  enquanto tá no cutscene, eu apertar o B rápido e voltar para o start screen, a tela de fundo continua sendo o jogo
  rodando."_ Tocar sempre: _"toda vez que começarmos qq fase, deve-se tocar os cutscenes, em algum momento decidimos
  que no replay o cutscne incial da wake nao seria tocado, mas acho bobagem, tem que se tocar sim. A pessoa se quiser
  pula."_ Pular: _"para pular tem que ser uma tecla especifica que tem que ficar apertada uns 2 a 3 seg [...] Se qq
  tecla for pressiponada durante um cutscne aparece o hint de como pular e um contador em circular q contarna em volta
  do botao sendo pressionado"_. Textos inteiros em `quadro/respostas/b-na-cutscene-23-11.txt` e
  `endgame-e-cutscenes-23-11.txt`. Ramo `historia/pular-e-repetir`: o defeito consertado (o B do controle e o Esc do
  teclado, apertados na passagem "WAKE · REMOTE LINK" logo depois do Launch, levavam o menu que estava por baixo de
  volta à tela de início enquanto a partida começava; já existia na 0.8.0); a história da Wake toca em todo lançamento
  da campanha pelo Mission Control (não no Retry, não no "próximo setor" depois de vencer; Descent, Daily Field e Boss
  Rush como antes). Ao cartão `cutscenes-pular-1` (23/11): _"A tecla se contorna, no canto — obs: só escreve skip, nao
  precisa de hold to"_; _"1,5 segundo"_; _"Não, uma cena por segurar — obs: vai para proxima cutscne e só apertar rápido
  pulo de fala em fala."_; _"Espaço (minha sugestão) — obs: ficou flantando os botos no controle, mas segue a mesma
  ideia, só que vai contronar um botaozinho de xbox ou ps. ao inves de contornar uma tecla de teclado, segue o formato
  da tecla/botao o contorno. nem precisa montar regua para isso so fazer o que pedi simples assim"_. Construído: segurar
  1,5 s o Espaço, o Start (Options no PlayStation) ou o botão SKIP na tela pula a cena; um toque rápido vai para a
  próxima fala. Fecha quando ele aprovar jogando.
- **(55)** Uma peça que falha ao ligar (25/11): _"Se uma peça do jogo falhar ao ligar, o menu aparece normal e o Launch
  não faz nada, sem aviso."_ Ele quer resolvido antes da próxima publicação. Construído no ramo `aviso/falha-ao-ligar`:
  se uma peça falha ao ligar, a tela de carregamento fica, a nave apaga o motor e a linha de baixo diz, em vermelho,
  "The game could not start. Reload the page to try again."; o menu não abre por trás. Antes, o navegador mostrava uma
  caixinha "Game failed to start. Reload the page." e, ao fechá-la, o menu abria normal. Ligar sem falha ficou igual.
  Fecha quando ele aprovar vendo.
- **(62)** As auditorias de fora 7 e 8 antes de publicar (25/11): _"vamos resolver tudo antes de publicar,,,"_ (incluindo
  _"A segunda parte da auditoria, que a nuvem faz depois desta publicação"_); _"nao deveriamos resolver os problemas
  apontados pelo gemini antes de fazer outras coisas? duvida honesta e aceito sua decisao"_. Recusados por ele, não se
  constroem: o Retry como recomeço da fase (_"nao vamos fazer isso."_), o botão de salvar replay (_"nao precisa tb"_) e o
  jogo instalado sem internet (_"nao quero..."_). Sobre o limite de 1.200 linhas: _"pode ser revisto sempre..."_; fica, e
  arquivo no limite se reparte. Publicado na 0.8.2. Atenção: o botão de salvar
  replay, recusado aqui, foi construído em 28/11 na auditoria 10 (item 67), quando o Gemini o pediu de novo e ele disse
  _"nao é para cortar nada..."_; em 29/11, à pergunta se fica ou sai: _"eu acho que nao é um fearture para o usuário.. é algo mais interno
  mesmo. porque gostariamos que um usuario repetisse a mesma partida?"_ e _"Sim, tira"_. Os botões Save replay e Open
  replay saíram antes de publicar; a gravação segue como ferramenta interna (F9 em dev, link `?replay=`).
- **(63)** As cartas fazem o que dizem (25/11): _"queria ter certeza que todos os upgrades e cartas estao funcionando e que
  fazem real diferença no jogo e que nao sao apresentados no sorteio se nao servem mais para nada... isso deve ter uma
  matriz de evolucao que demonstra em algum liugar no codigo para gente nao conseguir criar coisas defeituosas assim,
  certo? fizemso algo assim? depois dos consertos grandes que fizemos nessas rodadas algo pode ter parado de funionar?"_;
  e _"vamos resolver tudo antes de publicar,,,"_. Publicado na 0.8.2: os consertos e um teste
  que falha quando alguém cria uma carta defeituosa. Fecha quando ele aprovar jogando.
- **(64)** O Retry no meio da luta com um chefe continua a luta de onde parou (26/11): à pergunta "As duas reformas
  grandes ficam para depois de publicar?", _"Não, antes"_; com _"vamos resolver tudo antes de publicar,,,"_ (25/11).
  Recusado por ele, não se constrói: o Retry refeito como recomeço da fase (_"nao vamos fazer isso."_). Publicado na 0.8.2: o
  chefe e cada inimigo voltam como estavam na morte, o ataque em curso incluído, e um teste
  falha se um chefe ou inimigo novo voltar diferente. Fica mais duro que no jogo publicado. Fecha quando ele aprovar
  jogando.
- **(65)** As cartas falam com o jogo por um caminho só (26/11, ponto B6 da auditoria de fora 8). À pergunta se as duas
  reformas grandes ficavam para depois de publicar: _"Não, antes"_; com o que ele já tinha dito em 25/11: _"vamos
  resolver tudo antes de publicar,,,"_. Publicado na 0.8.2: cada carta diz a que parte do jogo o
  efeito vai, e um ponto só o entrega; nada muda no jogo.
- **(66)** A auditoria do Gemini sobre a 0.8.2 (28/11): _"recebi uma auditoria do gemini:"_, com oito pontos colados.
  Conferidos um a um no jogo rodando. Às quatro perguntas que a coordenadora mandou depois: _"Existe só uma decisão. O
  que melhora o produto? O que melhora a experiência do usuário? O que uma empresa, uma software house séria faria
  nesses casos? [...] Resolve."_ No ramo `auditoria-9/proposta`: o Retry que perdia a carta devida (morrer no instante
  entre subir de nível e a carta abrir); a abertura que ficava presa para sempre ou deixava começar uma partida de tela
  preta quando algo falhava ao montar o jogo (agora o aviso que já existia); o som que podia se montar duas vezes e
  deixar música e efeitos sem obedecer ao volume e ao Mute All (visto só com atraso forçado; em iPhone ninguém
  testou); a checagem deste Mac que aceitava um jogo montado de outro conteúdo. Decidido pela coordenadora, por ordem
  dele, sem o olho dele: com Post-Processing desligado o jogo segue a qualidade escolhida e a cor do jogo com efeitos
  (quem tinha a chave desligada vê a imagem mudar); a partida que termina numa aba que não grava mais diz "Not saved:
  this pilot was changed in another tab." e não anuncia Salvage, recorde nem setor aberto; o View do controle abre
  Settings também nas duas cenas do final, com a cena seguindo por baixo (a limitação era da coordenadora, não decisão
  dele). Feito depois, no item 67: a cena para de verdade sob as Settings e o F10 abre Settings
  durante as cenas. Sem novidade: a abertura que paga pelo jogo inteiro (é a
  frente da abertura). Fecha quando ele jogar e disser.
- **(67)** A volta do Codex e a auditoria 10, do Gemini, sobre a 0.8.2 (28/11): _"coordene os trabalhos por favor"_;
  _"nao é para cortar nada..."_. Cada ponto conferido com prova antes de construir. Para quem joga: a cena de história
  para de verdade sob as Settings (imagem, falas e vozes) e o F10 abre Settings nas cenas; a aba que não grava mais
  avisa na hora e pausa; a abertura chega ao "Press any key" uns 0,5 s antes e o carregamento não trava mais por um
  segundo (em máquina lenta, de 3,6 s para uns 0,55 s); se a abertura falha, ou um arquivo do jogo não baixa, o jogo
  diz para recarregar; a mesma semente dá a mesma partida, não importa quantas partidas vieram antes; uma peça solta
  por um inimigo morto por outra peça não some mais; as
  letras vêm de dentro do jogo, sem servidor do Google; o jogo ficou uns 540 kB menor antes da compressão (a
  biblioteca 3D, medida comprimida: de 232 para 188 kB). Por dentro (o que
  ele perguntou se melhora a arquitetura): um lugar só para o que pausa o jogo e para o que cada tela é; o estado da
  partida num lugar só; chefe achado pelo nome do arquivo; cada opção das Settings descrita numa entrada só; o estilo
  cortado em um arquivo por tela; um canal de eventos por jogo; a política de segurança da página; as ações do GitHub
  presas por número e o jogo clássico vindo de uma cópia pronta. Os replays gravados antes desta versão deixam de
  tocar. Medido e não feito, com a prova no livro da auditoria (`quadro/auditoria-10-livro.md`): unir os dois
  desenhistas 3D, o alvo de 8 bits, carregar cenas e sons mais tarde, a partição dos efeitos sonoros, o índice da
  explosão em cadeia, os Heralds numa classe só. Fecha quando ele jogar e disser.
- **(68)** O menu principal em funil (28/11): _"segue uma linha q acho q vale a pena:"_; das três maquetes, _"Ok aprovado
  sua recomendação."_ (o jeito C). Três telas: a primeira com o Quick Launch (voa a última escolha de novo num toque),
  depois o destino (os quatro modos, o Anel e os setores), depois a nave, a dificuldade, o Seal e a carta da Flight
  School, com um Launch só. Saíram do menu, por já estarem ditos em outro lugar: a leitura da qualidade gráfica, o
  manual das teclas de voo e o segundo seletor de dificuldade; o Wake Log é lido em Codex & Log. Decidido pela
  coordenadora, sem o olho dele: depois de um setor vencido o Quick Launch oferece o próximo aberto; o casco e a
  dificuldade escolhidos valem para todos os pilotos do aparelho, como já era; com controle em tela baixa a faixa de
  botões some e cada botão mostra a própria letra. Diferente da maquete: o fundo é o 3D vivo, não uma foto; sem a
  sombra escura à esquerda (regra dele de 18/11). Conferido por teclado, mouse, toque imitado e controle imitado;
  ninguém conferiu num celular nem num controle de verdade. Em 29/11, depois do "Ainda não", ele passou a leitura do
  Gemini sobre o menu construído: _"veja o que o gemini falou para vc:"_. Os quatro pontos conferidos e feitos: quem
  nunca voou lê "Start Campaign" no lugar de Quick Launch, com a dica de boas-vindas contando as três telas; clicar ou
  tocar de novo no setor escolhido avança; a linha do casco mostra só o casco escolhido e nenhum texto das três telas
  é cortado; e as três sobras (o "Back to start" que pedia para apertar de novo, as linhas do piloto de quem assiste
  na tela final de um replay, o replay que tocava de novo ao recarregar). Fecha quando ele jogar e disser.

- **(69)** Leituras do Codex e do Gemini sobre o conjunto (29/11): _"veja o que o codex e o Gemini falaram :"_. Cinco
  pontos, cada um provado antes do conserto. Um replay de um setor que começava com uma carta por escolher ficava parado
  antes da primeira onda ao ser aberto numa página nova: agora a carta vem no mesmo instante da partida gravada. O fim
  de um replay oferecia Next Sector, New Mission, Retry e Continue, e Next Sector começava uma partida gravada de quem
  assistia, com as cartas da gravação, até em setor trancado: agora o fim de um replay só leva ao menu, em um toque, e
  a regra está na sessão, não só nos botões. Uma fala cujo arquivo ainda carregava quando as Settings pausavam a cena
  ficava muda na volta: o tempo nas Settings não conta mais contra ela. Depois de uma falha no meio do início do som, a
  tentativa seguinte reaproveitava peças do som que falhou: agora monta tudo de novo. E a ferramenta de checagem final
  não marca mais um jogo montado com a identificação de outro conteúdo. Uma revisão independente do conserto do replay
  não achou nada errado para quem joga. Ninguém conferiu: o cartão final da campanha e o Boss Rush num replay em
  navegador (só por teste), um controle e um celular de verdade, e com que frequência a falha do som acontece num
  aparelho real.

- **(71)** Fim de setor: o espólio, o retry e a vida (8/12, jogando a cópia de teste da 0.8.4): _"quando as fases
  terminam e tá dando aquele contador, né? Não dá tempo suficiente para coletar, às vezes, os espólios depois que a gente
  mata o inimigo final. Eu acho que tinha que ter um pouco mais de tempo antes desse menu entrar. [...] E também volta o
  retry, né? O retry ele não deveria voltar, não deveria resetar esse retry. A não ser que a pessoa compre novos retries
  na loja, né? Outra coisa que eu percebo é que a vida da nave também volta para 100%."_ À pergunta do que zerar no
  próximo setor: _"Só vida e retry"_. Medido no jogo rodando (5 partidas, quadro a quadro): a experiência chega toda à
  nave em ~2 s; o que ficava para trás eram o baú do chefe, as 2 fichas e os corações, que não andavam — por isso subir
  a contagem de 2,5 para 6 s em 12/11 não tinha resolvido. Feito no ramo `fim-de-setor/espolio-retry-vida`: baú, fichas
  e corações voam para a nave com a experiência, a tela espera por eles e, se o tempo acabar, as cartas do baú são
  entregues do mesmo jeito; no "próximo setor" a nave leva a vida e os retries que tinha (partida nova do mapa: vida
  cheia e 1 retry). O pedido literal era mais tempo: a contagem ficou como estava. A vida viajar é leitura minha da
  frase dele. Números de sensação novos: o baú voa a 0,6 do passo das fichas; a proteção da nave vai de 9 para 15 s.
  O item de retry da loja é o "Emergency Reserve" do Hangar: +1 retry por partida, permanente, 300 de preço
  como proposta (número dele). Fecha quando ele jogar.
- **(78)** O freio na curva (15/12, jogando a 0.8.4 no site): _"O sistema de auto-break, ele só atua quando você
  solta os controles, né? Se eu estou ainda acelerando, seja na direção, qualquer direção [...] A nave continua
  deslizando. E no momento que eu tiro a mão do controle, ela para. Não deveria ser dessa forma, você não acha?"_ e,
  depois: _"quando a gente está indo numa determinada direção, né, o freio, ele não atua só quando está sem botar a mão
  para parar a nave. Ele tem que atuar garantindo que a gente consiga gradualmente ir na direção que a gente quer"_;
  sobre o giro: _"a gente tem que pensar de forma inteligente como esses freios são aplicados também nesse sentido"_.
  Eu li a frase dele de 23/11 (_"O freio só entra quando nenhum controle está sendo acionado"_) como regra ditada e
  disse isso a ele antes do sim; em 17/12 ele corrigiu (abaixo): era o relato do problema, não uma ordem. O que mudou em 22/11 não foi o freio: saiu a perda de velocidade de todo instante,
  e com ela a ajuda na curva. Sugestão aceita para teste (_"Sim, monta"_, 15/12): no voo do começo, com a Braking
  System e o motor apertado, o computador tira só o escorregão de lado com os jatos de lado, sem tirar velocidade; nada
  muda sem a carta, só girando, entre toques, deslizando de lado ou com o Flight Computer; o giro continua da RCS.
  Conta minha, não o jogo rodando: curva fechada de 2,8 s para 2,1 / 1,8 / 1,6 s por nível, Flight Computer 0,7 s.
  Ramo `voo/freio-na-curva`: três forças para ele trocar no meio da partida; por padrão fica desligado. Os números são
  de sensação e nenhum trava antes de ele voar. Fecha quando ele escolher a força.
  Voou o teste (17/12, porta 5684): _"Eu acelerei a nave numa direção e eu peguei a carta de freio e fiquei segurando o
  direcional para a esquerda, para a nave continuar girando, e a nave continuou indo indefinidamente na direção que ela
  estava indo antes. Enquanto eu estava segurando o direcional para a nave ficar rodando, ela continuou deslizando
  eternamente na direção que ela tinha inércia."_ Medido no teste (Braking System 3, pelo teclado, 4 de 4): só girando
  por 5 s a velocidade fica entre 140 e 145 de 145, com o teste ligado ou desligado; soltando o giro, para em 1,4 s. O
  teste de 15/12 só atua com o motor apertado. Girar conta como comando desde o cartão de 23/11, que ofereceu isso
  como "a regra que você disse"; ele escolheu ali _"A + espera um instante"_. Correção dele (17/12): _"Eu disse isso
  justamente te relatando o problema que existia. Quando eu falei, o freio só entra quando nenhum controle está sendo
  acionado, não foi uma ordem, foi eu narrando o problema que eu estava tendo."_ Relido o texto de 23/11: ele falou da
  sensação de frear com os motores da frente e de trás acesos e pediu análise; do giro não falou, e não se queixou de a
  nave parar ao soltar o motor para virar (isso foi conclusão da medição, não palavra dele). Ele não disse que força
  prefere. Aberto: o que o freio faz quando ele só gira; nenhuma frase antiga dele prende a resposta.
  Pedido de teste (17/12, mensagem colada, começa com _"Sim, monta."_): os três jeitos do freio ao girar (como hoje,
  fraco, inteiro) em teclas separadas das da curva com motor, os dois estados juntos no topo da tela, os jatos
  conferidos e a mesma espera de 0,25 s. Construído no mesmo ramo: teclas 4, 5, 6 (as 7, 8, 9, 0 seguem). O "fraco"
  freia a 30% do freio inteiro: palpite meu, de sensação, não trava. Medido no teste (teclado, de 145 até parar,
  girando): hoje não para; fraco 4,6 s; inteiro 1,5 s; o freio só acende 0,25 s depois de soltar o motor; toques
  rápidos de motor girando não freiam. Não medido: controle de verdade. Fecha quando ele voar e escolher os dois.
  Revisão de fora trazida por ele (19/12, colada): quatro pontos para _"ajustar na raiz antes de bater o martelo na
  sensação"_. Medidos antes de mexer, os quatro descrevem o código como está. Ajustado no teste: o freio de emergência
  dispara mesmo com um toque de giro (antes qualquer giro cancelava); o corte de lado continua por 0,25 s depois de
  soltar o motor (curva de 90° com toques de motor: desvio de 232 para 165, contra 153 segurando); a meio analógico o
  corte é inteiro (224 para 167). Ficou como estava: a carta RCS não entra no corte (as duas medidas discordam), o
  palpite de nível e os dois relógios (limpeza do fechamento). Girar sozinho na tecla 4 segue igual (132 de 132).
  Sobre a RCS ele respondeu (19/12, colado): _"Sim, liga o corte de lado acompanhando a carta RCS no teste para eu
  voar"_, com uma tecla extra para alternar ao vivo entre sem RCS, RCS 3 sem acompanhar e RCS 3 acompanhando, sem o
  corte pedir mais do que os jatos de flanco têm. Feito: teclas 1, 2, 3. Para o fechamento, pedido dele no mesmo
  texto: _"zerar `engineOff` no reset da nave, unificar os relógios e trocar o palpite de nível de `braking` pelo
  nível real"_. Escolha dele (20/12, colada): _"Vamos fechar com esta combinação: Curva com motor: `Média` [...]
  tecla `9`; Só girando (sem motor): `Freio fraco` [...] tecla `5`; Carta RCS: `Corte acompanha a RCS` (limitado a
  `forces.flank`, tecla `3`)"_, e _"Freio de Emergência aceitando giro na ré"_ entre os aprovados; pediu _"o
  fechamento completo"_ (tirar as chaves de teste, limpar os relógios, nível real, textos da carta, lista de
  mudanças, versão do replay, partidas de referência). Ele não falou em publicar. Fechado no ramo em 20/12: as
  três escolhas viraram o voo, as chaves de teste saíram. Medido na mesma bancada, a 0.8.4 contra o ramo, nível 3:
  curva de 90° com o motor segurado, desvio de 241 para 156 (com RCS 3: 205 para 105); com toques de motor, 383 para
  168; girar sozinho 5 s, de 132 (não freava) para parado. A força do corte vem do nível real da carta;
  os relógios do freio viraram um, zerado junto com a nave. Única diferença do que ele voou: ao soltar o giro, o freio
  inteiro volta na hora (antes 0,25 s depois; parada 0,15 s mais cedo). Fecha quando entrar no jogo publicado, com o
  sim dele.
- **(79)** O círculo azul ao reverter (17/12, voando o teste do freio): _"quando a nave está indo numa direção para
  frente, por exemplo, e eu reverto para ela ir para trás, né, aparece uma onda de choque azul em volta da nave. Na
  verdade, é como se fosse um círculo expandindo em volta da nave. Eu não sei o que é isso, mas se é um efeito de
  explosão do motor, qualquer coisa, está muito mal feito. Bastaria fazer isso com as próprias chamas, né? Chamas
  explodindo, uma explosão de pressão, alguma coisa. Eu não sei o que é, tem que investigar."_ Investigado e filmado
  quadro a quadro no teste: é o freio de emergência da carta de freio no nível 3 (ré segurada 0,25 s contra o
  movimento: parada seca e um empurrão nos inimigos em volta); o anel dura 0,3 s e cresce até o alcance do empurrão.
  Existe igual na 0.8.4 publicada. Nada mudou no jogo. Perguntado se queria três versões com chamas, respondeu
  _"Monta as três"_ (17/12): três maquetes filmadas (o sopro dos freios, a coroa de chamas, a explosão de pressão) ao
  lado da de hoje, num cartão do quadro. Antes de escolher (19/12) perguntou _"se esse efeito ele acontece em ambos os
  sentidos"_ (indo de frente e apertando a ré; indo de costas e apertando o motor), porque _"tem um dos efeitos que
  ele aparenta que é só para um dos lados"_. Filmado: dispara igual nos dois sentidos, e o desenho segue o sentido em
  que a nave ia, não o bico. Escolha dele (19/12, colada da página): _"C — explosão de pressão"_. Construída em 19/12
  num ramo próprio (`vfx/freio-de-emergencia`), sem publicar, e mostrada num segundo cartão com uma pergunta nova: o
  pouso do Blink, que usava o mesmo anel, passa a usar a explosão? Resposta dele (19/12, colada da página): _"Sim — o
  Blink pousa com a explosão"_. Aprovação dele (20/12, colada): _"Explosão de pressão (`C`, item 79) + Blink
  pousando com ela + Freio de Emergência aceitando giro na ré: aprovados, pode juntar tudo."_ Juntado ao ramo do
  freio na curva em 20/12. Ele não falou em publicar. Fecha quando entrar no jogo publicado, com o sim dele.
- **(80)** A rodada de quatro melhorias da 0.8.5 (20/12, colado): _"Não publique ainda — vamos aproveitar e continuar
  tudo dentro desta mesma rodada da 0.8.5, partindo do fechamento atual (`voo/freio-na-curva`). Quero entrar nestas 4
  melhorias de jogabilidade e acabamento (confira cada uma no código antes de mexer e mantenha tudo sem publicar até eu
  voar e aprovar o pacote completo)"_: (1) o sinal invertido da órbita do Hunter, do Weaver e do Null fase 2, _"mostre
  medidas de como `Hunter`, `Weaver` e `Null` passam a se comportar antes de travarmos os números"_; (2) som e aviso de
  Sinergia (3 cartas) e Apex (5 cartas), e para o teto de combo da Arc _"Traga uma proposta simples (...) com números
  medidos para eu decidir"_; (3) escala em 1440p e 4K dentro da partida, _"Aplique uma escala consistente com capturas
  antes/depois em 1440x900 e 3840x2160 (sem quebrar 844x390)"_; (4) os puxões de orbes que se bloqueiam e a engrenagem
  de Configurações no toque em mais telas. O texto inteiro está em `respostas/rodada-085-quatro-melhorias-20-12.txt`.
  Construído em 20/12 no ramo `rodada-085/tela` (não enviado, nada publicado): o sinal da órbita (só o sinal, nenhum
  número); o som e o aviso no HUD para as seis famílias nos dois marcos; os puxões convivendo (vale o mais forte); a
  engrenagem nas cinco telas; o pause, as legendas e os avisos crescendo com a janela. Três pontos do texto não bateram
  com o jogo: a carta se chama Wide Net (não existe "Tow Rope"); o Gravity Well dura 8 s e não desenha anel, só a faixa
  de aviso; as cartas e as telas de fim já acompanhavam a janela. Esperam a escolha dele, na página `rodada-085-1`: o
  tamanho do HUD em tela grande (três jeitos por foto), o teto de combo da Arc (2,25, 2,5 ou 3,0, com 420 partidas do
  robô) e a órbita depois de voar. Fecha quando entrar no jogo publicado, com o sim dele.
- **(81)** As três escolhas da rodada 0.8.5 (20/12, colado): _"Fechado — vamos com **HUD A, Arc B e Órbita B** para
  fechar o pacote da 0.8.5 (ainda sem publicar na main até a checagem final)"_. HUD: _"Construa a opção A e acerte o
  espaçamento entre "LV" e o número do nível em 4K"_, conferir o limite de largura da dica de primeira partida e o
  `zoom` no Safari em tela grande. Arc: _"Aplique o teto 2,5x no bônus de 3 cartas da família `Arc`"_. Órbita:
  _"Aplique a B na estratégia `orbit` para que `Hunter` (175), `Weaver` (260) e `Null` fase 2 (240) realmente orbitem
  na distância que a ficha declara"_ e _"me avise se a ficha do `Hunter` pede ~200–210 px ou se 175 ficou justo"_. No
  fim: _"me mande o resumo final antes de publicarmos a 0.8.5"_. O texto inteiro está em
  `respostas/rodada-085-escolhas-20-12.txt`. Construído em 20/12 no ramo `rodada-085/tela` (nada publicado): o HUD na
  régua do menu, com o espaço do "LV" e o limite da dica acertados; o teto de combo 2,5 no bônus Chain Reaction (e o
  texto da Bounty Ledger, que dizia um teto fixo); a órbita com a força que fecha o círculo na distância da ficha. O
  que as medidas mostram da órbita: com a nave parada em campo aberto os três assentam na ficha (172, 256, 237) e não
  saem mais pela borda; com a nave voando eles balançam em volta dela e não assentam (o Hunter chega a 42 de distância
  numa curva); com a nave perto da borda o Hunter assenta, mas o Weaver ainda atravessa, porque o círculo dele não cabe
  ali e o inimigo mede a distância sem enxergar através da borda. Sobre o Hunter a 175: o robô não mostrou 200 ou
  210 mais brandos (poucos acertos por caso, confiança baixa); o voo dele decide. Espera ele voar e dizer se a órbita
  perto da borda pede mais alguma coisa. Ele respondeu em 20/12, 18h25: _"Órbita perto da borda: fica como está na
  0.8.5 (opção A)"_ e _"Distância do Hunter: fica em 175 (opção A)"_. Fecha quando entrar no jogo publicado, com o sim
  dele.

- **(82)** Os quatro arremates antes de publicar a 0.8.5 (20/12, 18h25, colado): _"Antes de lacrarmos e publicarmos a
  0.8.5, quero aproveitar e fechar estes 4 arremates cirúrgicos da mesma família (nenhum mexe na física nem nas 25
  partidas de referência; confira cada um no código antes de mexer)"_: 1. _"Fechar 100% da régua de 4K no HUD"_, com os
  arcos de dano, as setas de alvo fora da tela e a barra do Editor de HUD, _"para não sobrar nenhum indicador de
  combate minúsculo em 4K"_; 2. o nível da oferta aberta, que _"duplica o nível mais alto e pode pular o slot garantido
  de arma (nível 2) ou de pilotagem após um Retry ou vitória de setor"_; 3. _"Preservar `LayerEvents` no Retry"_; e o quarto, no celular deitado: o rodapé da trilha que _"fica por baixo do botão `REROLL`"_, a engrenagem nos créditos finais
  e _"altura mínima de toque de `44 px`"_ no botão do aviso. No fim: _"atualize o endereço de teste 5685 e me mande o
  resumo final para darmos o sim de publicação da 0.8.5"_. O texto inteiro está em
  `respostas/rodada-085-arremates-20-12.txt`. Construído em 20/12 no ramo `rodada-085/tela` (nada publicado). O que a
  conferência no código mostrou de diferente do pedido: no ponto 2, a tela de cartas para o jogo, então o erro só
  aparece se a morte ou a vitória cair no mesmo instante em que a carta abre, depois de dois níveis de uma vez; no
  ponto 3, o Retry normal não apaga os eventos do setor; a foto tirada na morte é que não guardava o relógio deles, e
  como o campo roda uns segundos depois da morte, o que o jogador perdia era o radar embaralhado do Sensor Jam, que
  voltava limpo ou limpava cedo demais (a puxada do Gravity Well e a paralisia do Solar Flare já voltavam por outro
  caminho); no ponto 4, o rodapé da trilha encavalava sempre que havia botões demais na fileira
  (o head start acrescenta "Equip for me"; o Hold também), não só em setor com head start. Além do pedido: o painel
  lateral, o aviso e as caixas do Editor de HUD entraram na mesma régua da barra, para o editor não ficar com barra
  grande e painel miúdo em 4K. As partidas de referência não mudaram. Fecha quando entrar no jogo publicado, com o sim
  dele.
- **(83)** Mais cinco refinamentos na 0.8.5 (20/12, 22h23, colado, com um complemento às 22h30): _"Não tenho pressa
  nenhuma de publicar a 0.8.5 — vamos continuar neste mesmo ramo e incorporar mais um bloco de 5 refinamentos contidos
  de sensação de jogo, leitura visual e identidade das naves antes do fechamento (sem reforma estrutural e ainda sem
  publicar na main)"_: 1. _"Corpo 3D para o Gravity Well"_, e no complemento _"Fazer o `Gravity Well` virar um Poço de
  Gravidade de verdade"_, que além dos orbes _"também aplica puxão físico real na nave do jogador e nas pedras e
  máquinas não-chefes"_, _"sem virar armadilha impossível de sair"_; 2. _"Impacto e morte de subchefe nos 3 Heralds"_,
  com _"reação física amortecida (condizente com o porte deles) ao levar tiro"_; 3. o som próprio do Apex, _"mais grave,
  amplo e triunfal"_, e a esteira do Afterburn com _"brasas/faíscas crepitando e presença clara no chão enquanto ela dá
  dano, esfriando até apagar"_; 4. um traço passivo por nave, dito numa frase no Hangar (_"Proponha números
  equilibrados, construa já no servidor de teste 5685 e me mostre a medição do robô antes/depois para validarmos"_), e
  no Hangar _"o bico encostando no topo da moldura e a quebra de linha da legenda sob a moldura da Bastion"_; 5. o
  Caster variando só o primeiro tiro e o Shade em fase sem espalhar a queimadura nem ser arrastado. No fim: _"me traga
  o cartão com fotos e medidas"_. O texto inteiro está em `respostas/rodada-085-cinco-refinamentos-20-12.txt`.
  Construído em 20–21/12 no ramo `rodada-085/tela` (nada publicado); todos os números são proposta, ele joga antes de
  travar. O que a conferência no código e no jogo mostrou de diferente do pedido: a nave em Dash não atravessa
  inimigo, é empurrada para fora e só passa pelo que mata, então o corte da Solar Slicer foi feito no toque (atravessar
  seria mexer na colisão: pergunta para ele); os Heralds já quebravam em peças por 1,1 s, igual a uma máquina comum —
  faltavam a explosão, o violeta e o peso; quando a morte do Herald dá um nível, a tela de cartas abre 0,4 s depois e
  cobre o resto da morte (não mexido: o pedido era só visual); o bico encostando na moldura não foi encontrado em
  nenhum tamanho de tela (desde 18/10 a nave ocupa só metade da altura da moldura); um puxão na velocidade não
  segura (as cartas de voo e a direção dos inimigos anulam), então o poço desloca a posição; o ponto do poço não era
  guardado em lugar nenhum. As 25 partidas de referência foram regravadas (Mac e GitHub). Fecha quando ele jogar,
  escolher o som do Apex e o desenho do vórtice de ouvido e de olho, e isso entrar no jogo publicado, com o sim dele.
- **(84)** As quatro escolhas do cartão de 20/12 (21/12, colado, com as palavras dele antes: _"Enfim, segue retonro do
  antigravity:"_): _"Fechado nas quatro escolhas"_: 1. vórtice _"fica o B (médio)"_, com _"um pequeno ajuste nos arcos
  dourados da borda do olho"_ para _"não parecer um círculo tracejado certinho demais de perto"_; 2. _"quando um nível
  vier logo após a derrota de um Herald, segure a abertura da tela de cartas por ~1,0–1,1 s"_; 3. som do Apex _"fica o
  A"_; 4. corte da Solar Slicer _"no toque, como está"_, com o combo do Interceptor de _"+0.75 s"_ para _"+0.5 s"_ e o
  corte de _"30"_ para _"40"_. No fim: _"atualize o 5685 para eu dar um voo rápido e autorizar a publicação da
  0.8.5"_. O texto inteiro está em `respostas/rodada-085-fechamento-21-12.txt`. Aplicado em 21/12 no ramo
  `rodada-085/tela` (nada publicado). O que a conferência mostrou de diferente do texto: comprimento, raio e brilho
  dos arcos já variavam, o que era certinho eram os ângulos iguais e a velocidade única; a morte do Herald corre em
  tempo real e a espera em tempo de jogo, que a câmera lenta estica, então a espera ficou em 0,9 s de jogo, que dá
  1,15 s reais (1,35 s com dois níveis); com 40 o corte mata de uma vez um Shade inteiro; o som A é escolha do texto
  colado, o ouvido dele ainda não julgou. No robô o +0,5 s deixou o Interceptor perto de sem traço e o corte 40 não
  mostrou diferença. Resposta dele (21/12, 11h25, só texto colado): _"Os quatro ajustes de hoje ficaram ótimos e estão
  aprovados (vórtice B com a borda nova, espera de ~1,15 s após a morte do Herald, som A do Apex, Interceptor em +0,5 s
  e Solar Slicer com corte 40)."_ O texto não diz se ele voou. Fecha quando isso entrar no jogo publicado, com o sim
  dele.
- **(85)** O anel do Dash (21/12, escrito, ao ver o filme do Afterburn): _"o que é esse circulo azul em volta da
  nave?"_, _"mas esse anel é um escudo de invencibildiade?"_, _"porque nao usamos o mesmo efeito do escudo que já
  existe?"_, _"ou podemos até melhorá-lo..."_. Ele passou adiante com _"Enfim"_ sem decidir. Depois (21/12, 11h25, só
  texto colado): _"Antes de publicarmos a 0.8.5, quero sim resolver aquele anel azul chapado do Dash"_, _"como é só
  visual não mexe nas 25 partidas de referência"_; pediu _"o cartão comparando os três jeitos no jogo rodando (em foto e
  filme curto, nas três naves)"_: 1. _"Como hoje (referência)"_; 2. _"Um efeito 3D próprio de envelope/onda
  aerodinâmica de invulnerabilidade no Dash (que acompanhe o impulso da nave sem parecer um círculo 2D chapado)"_; 3. _"Usando a linguagem da casca 3D do Escudo, mas claramente distinta do Escudo ativo"_, _"mais justa ao casco /
  pulsante / na dinâmica curta do Dash, para o jogador ler 'i-frames do Dash' e nunca achar que ligou o Escudo `E` sem
  querer"_. O texto inteiro está em `respostas/rodada-085-anel-do-dash-21-12.txt`. O texto chama o anel de _"o último
  círculo 2D antigo que sobrou"_; o círculo tracejado do alcance do ímã também é chapado. Resposta dele (21/12, 14h27, só texto colado): _"Fechado na
  opção B (onda na proa)! Ficou excelente nas três naves, mostra a direção do impulso (inclusive de ré), não confunde
  nada com o Escudo e mantém 1 draw call só."_ Sobre o círculo do ímã: _"concordo em não mexer no círculo tracejado do
  alcance do ímã — aquele é régua tática e deve continuar discreto como está"_. Pediu a B construída no jogo de teste
  com três cuidados: a onda apontar para _"a direção real do vetor do Dash também no voo moderno (Dash lateral e
  diagonal)"_; _"limite a onda à janela própria de proteção do Dash (incluindo o tempo maior da Phase Skin),
  devolvendo para o piscar normal se ainda sobrar proteção de Retry"_; e _"faça o clarão inicial da onda respeitar a
  opção Reduce Flashing"_. No fim: _"me avise para eu fazer o voo final e te dar o 'publica' da 0.8.5"_. O texto
  inteiro está em `respostas/rodada-085-anel-escolha-B-21-12.txt`. Construído em 21/12 no ramo `rodada-085/tela` (nada
  publicado), com os três cuidados; as partidas de referência não mudaram. Isso muda também o jogo comum: um Dash logo
  depois de levar um tiro mostra a onda pelo tempo do Dash e a nave volta a piscar (antes o anel ficava a proteção
  toda). No Dash de lado as asas do Interceptor saem para fora da onda. Fecha quando ele voar e isso entrar no jogo
  publicado, com o sim dele.

## Som (palavras dele, 19/11)

- **(37)** Vozes e roteiro (19/11, na conferência): _"sinto quie poderia ter mais efeito nessas vozes e acho que
  falta emoçao certa na entonaçao, nao sei se isso é possivel para os modelos que temos usado para geracao."_ E da
  cena da história: _"acho que a história falada da primeira cena do Wake nao faz sentido, está solta demais. tem que
  rever esse roteiro de falas e diálogos, nao tem muita conexao entre uma frase e outra as vezes..."_ Da música: _"talvez
  valha uma analise a mais em volumes e transicoes."_ As vozes novas do Wake e do Anel, gravadas com emoção por
  fala, estão no item (75). Fecha quando ele aprovar ouvindo.

- **(70)** Sem som no iPhone, na 0.8.3 publicada (3/12): _"a versão que está publicada, 0.8.3, no app que está
  instalado no meu iPhone, naquele atalho lá instalado como web app, ele não tem mais tocado o som. Não sei o que é, se
  é um problema no meu iPhone, mas está muito estranho isso."_ Causa achada e reproduzida num iPhone simulado (iOS
  26.5): o som nunca é montado no primeiro toque, seja arrasto ou toque rápido, e fica mudo a sessão inteira, em toda
  abertura; entrou na 0.8.3. _"Não volta, mesmo fechando o app por completo."_ (3/12). Consertado no ramo da 0.8.4 e
  conferido no mesmo iPhone simulado, ao lado do jogo publicado. Ele abriu a cópia consertada no Safari do iPhone dele
  em 4/12 e respondeu _"Toca"_. O ícone instalado na tela de início só mostra o conserto depois da publicação: fecha
  quando ele ouvir o som ali.

- **(72)** Tiros dos chefes sem som (8/12, jogando a cópia de teste da 0.8.4): _"tem vários tipos de tiro no jogo que
  não tem efeito sonoro. [...] Eu acho que não fica muito bacana não ter efeito sonoro nos tiros dos inimigos, né? Não
  sei se são todos, não posso te dizer qual que tem, qual que não tem."_ Conferido no jogo rodando, ataque por ataque:
  todos os inimigos comuns têm som; os mudos são de chefe (o leque e a rajada do Prime, o leque do Coro, o anel e as
  placas do Null, as rajadas do Sovereign, a investida do Gatekeeper, os feixes travados do Interdictor, a escória do
  Kiln Engine, as salvas de pedras do Quarry Maw, o aviso antes dos ataques de todos) e a parede de pedras do arauto
  Dust. Nunca tiveram som: não é coisa que se perdeu. Ligado no ramo `som/tiros-dos-chefes` (8/12): seis sons novos
  (tiros dos chefes grandes, feixe do Interdictor, escória do Kiln Engine, pedras do Quarry Maw, investida do
  Gatekeeper, aviso antes do golpe grande) mais dois reaproveitados, escolhidos por ele na página de escuta em 8/12
  (os seis que eram a sugestão: baque de canhão, estalo de solda, arremesso longo e respingo, pá de aço e cascalho,
  aço raspando nos trilhos, buzina grave que sobe); todas as etapas de todos os chefes conferidas no jogo rodando, som
  por ataque. Em 9/12, na cópia do marco: cada chefe e cada arauto passou a declarar os seus sons no próprio
  cadastro, por um caminho só, e um teste acusa ataque ou aviso que fique sem som e sem motivo escrito; o que se ouve
  não mudou (as lutas de todos os chefes, etapa por etapa, soam iguais às de antes). A parede de pedras do arauto
  Dust ganhou som: o som de chegada do próprio arauto, reaproveitado, como proposta. Continuam mudos, agora com o
  motivo escrito: a cunha do leque (Prime e Coro), as linhas do coro e a sucção e o aviso de cuspida do Quarry Maw.
  Avisos que hoje nem mandam evento, e por isso seguem mudos: o anel de puxão do Null; o aviso do braço, a montagem e
  os golpes pequenos da Foundry Mother; os avisos de faixa, de divisão e de virada do Sovereign; a cunha do Kiln
  Engine; o aviso do feixe do Prism Crown. Os volumes são proposta. Fecha quando ele ouvir os sons no jogo.
- **(73)** Os chefes: a dificuldade sobe? (8/12, na página de escolha; 9/12, a junção). Às três perguntas da página
  ele respondeu: "Quanto a última etapa deve apertar?" — _"Claramente mais forte, o dobro"_; "Qual forma a campanha
  deve ter?" — _"Sobe, com um respiro no começo de cada capítulo"_; "Quanto o chefe deve ler você?" — _"Aprende no
  meio da luta"_. Feito em três rodadas no ramo dos chefes e medido em simulação (página `cartoes/chefes-fase3`): a
  última etapa de cada chefe vem cerca de duas vezes mais forte que a primeira, o ritmo sobe pela campanha com um
  respiro no primeiro chefe de cada capítulo, a mira passa de onde a nave está para onde ela vai, e um golpe só não
  tira mais de um quinto do casco. Mudaram de desenho: o Prime (persegue e dispara rajadas no meio, investe no fim),
  a Foundry Mother (golpes pequenos e seguidos, volta ao meio, varre de volta com aviso), o Interdictor (quatro
  feixes mais largos no fim, com o aviso da largura do golpe), o Null (fecha as placas ao investir), o Sovereign (a
  muralha descansa depois de acertar) e o Quarry Maw (cinco pedras). À pergunta "junto os chefes na cópia do
  marco?" ele respondeu em 9/12: _"Sim, junta"_. Ele não disse que jogou: tudo foi medido com piloto automático e
  fotografado, nada foi jogado à mão. Os números são proposta. Fecha quando ele jogar os chefes, na campanha em
  ordem.

## Modelos 3D (palavras dele, 12/11)

- **(20)** Sobre os modelos: _"a qualidade dos modelos 3D está bem fraca, próximo ao que a gente tinha antes"_ (o
  primeiro Quarry Maw; refeito no mesmo dia pela conversa principal, em placas com painéis — falta ele ver). E sobre as
  naves do jogador: _"o próprio modelo das naves do player… tem algumas oportunidades também. Aos moldes do que faz o
  Elite Dangerous, aquele jogo de nave também chamado Chorus, tem modelos muito legais. De naves. Everspace."_ → imagem
  antes de código; fecha quando ele aprovar as naves novas. Na conferência de 19/11, "As naves do jogador estão
  bonitas?": _"Precisa mexer"_. Em 21/11 ele trouxe o redesenho dos três cascos feito em outra AI e escolheu a V3:
  _"Integre ao Asteroid Roguefield a V3 dos modelos 3D da Interceptor, Solar Slicer e Bastion. Vi a comparação e
  prefiro a V3."_ Integrada no ramo local `naves/cascos-v3`, esperando ele jogar; _"A publicação fica para depois da
  minha aprovação."_

## Campanha (palavras dele, 12/11, jogando no site)

- **(49)** O final da campanha (23/11, depois de zerar): _"Decidi uma coisa, precisamos pensar em um endgame mais
  interessante. Tem que ter uma animação um fechamento melhor para história, um cutscne mais poderoso."_ Ao primeiro
  cartão: _"pense numa coisa menos maluca e mais reveladora de plot twist para o final. mas está mutio etéreo e sem pé
  nem cabeça demais, menos mistério agora e mais um pouco de relsolucao, mas sem perder o ar de david lynch...."_ A
  verdade escolhida (24/11): _"A, um de nós"_. A encenação: _"por que que a gente não aproveita tudo e faz o final mais
  épico? Eu gostei de todas as tomadas que você fez. [...] não vamos desperdiçar esses trabalhos"_; ao filme-rascunho
  do final inteiro: _"Serve: é este"_; às cinco falas novas: _"Serve assim"_. Textos inteiros em
  `quadro/respostas/endgame-e-cutscenes-23-11.txt`, `final-do-jogo-1-23-11.txt`, `final-do-jogo-2-24-11.txt` e
  `final-do-jogo-3-e-4-24-11.txt`. Construído no ramo `historia/final`, em três atos. Antes da escolha: Sovereign
  vencido fica inteiro, se fecha e se abre, e a verdade é dita em sete falas sobre os lugares que provam cada uma (o
  Anel foi feito para guardar a gente; os quarenta vivos estão a bordo do Wake); a escolha vem depois, com o texto de
  sempre. Depois da escolha: o Crisol responde à vista, a volta para casa (o Wake inteiro, os reatores firmes; em
  Severance a nave entra no hangar, o Anel apaga e o Wake vai embora; em Stewardship ninguém vai para casa) e a última
  imagem (outro Wake num berço do Crisol, vazio, uma janela acesa). Cinco falas eram novas e sem voz; ganharam voz com as
  gravações novas do Wake e do Anel (75). Fora das cenas, só a morte de Sovereign mudou: ele não se quebra em pedaços (onde a cena não é desenhada,
  como com movimento reduzido, queima no lugar). Toda vitória no Crisol toca o final, também para quem já venceu.
  Cartão de conferência `final-do-jogo-5` (25/11) com os dois finais filmados pelo jogo; à pergunta "o final está
  como queria?", depois de ver o cartão: _"Está bom"_. Ele não disse que jogou. Fecha quando ele aprovar jogando.
- **(50)** A escolha do final cortada no celular (25/11, num recado à coordenadora, ao saber pelo cartão do final que
  por toque as últimas linhas de cada opção ficavam fora da tela): _"se a escolha do final está cortando texto no
  celular, quero ver isso antes de publicar — não quero estrear o final novo cortado no celular."_ Construído no ramo
  `historia/final`: no celular deitado, por toque, a tela da escolha cabe inteira na altura, as duas opções com todas
  as linhas, sem rolar, a 844×390 e a 667×375 (também a 932×430). Só os espaços apertaram; o texto não mudou, e o
  título de cada opção ficou um pouco menor (32 para 28), porque STEWARDSHIP passava da borda na tela mais estreita.
  No computador e no tablet a tela ficou igual. Num celular de 568×320 ainda não cabe. Cartão de conferência
  `final-do-jogo-6`. Fecha quando ele aprovar vendo.
- **(51)** A escolha do final ainda não cabia num celular muito pequeno (25/11, da lista que ele colou da página de
  publicar ao decidir resolver tudo antes: _"Celular muito pequeno e antigo: a escolha do final ainda não cabe."_).
  Construído no ramo `historia/final`: a 568×320, por toque, as duas opções aparecem inteiras, sem rolar. Só nesse
  tamanho o título CHOOSE e os nomes das opções ficam um tamanho menor (53 para 29 e 28 para 23) e as últimas folgas
  fecham; nada muda de 667×375 para cima. Duas alternativas foram mostradas no cartão `final-do-jogo-7` (o título ao
  lado de SOVEREIGN DOWN, que cabe mas desloca o cabeçalho; os rótulos em cima do texto, que não cabe). Fecha quando
  ele aprovar vendo.
- **(52)** No tablet, as letras da tela da escolha do final são pequenas (25/11, ao decidir resolver os defeitos
  conhecidos antes de publicar: _"vamos resolver antes de publicar entao, nao tem porque... a nao ser que me convença
  do contrario com bons argumentos..."_; da lista que ele colou da página de publicar: _"Tablet: as letras dessa tela
  são pequenas."_). Construído no ramo `historia/final`: por toque num tablet deitado a tela é desenhada maior; a
  menor letra foi de 7 para 12 px e as frases das opções de 11 para 18 (a 1024×768), sem estourar a tela; tablets
  maiores ficam no mesmo tamanho. No computador nada mudou. Cartão `final-do-jogo-7`. Fecha quando ele aprovar vendo.
- **(53)** A pausa de cinco centésimos de segundo logo depois da escolha do final (25/11, da lista que ele colou da
  página de publicar: _"No final: um intervalo de cinco centésimos de segundo logo depois da escolha, que já
  existia"_). Medida de novo e **não consertada**. Não vem do código do jogo: na escolha o jogo gasta menos de um
  milésimo de segundo. Só apareceu com um mouse em cima da página no instante em que a tela da escolha dá lugar à
  cena: mouse imitado clicando na opção, 8 de 8 escolhas (de cinco a sete centésimos; uma de nove com a máquina no
  limite de carga); teclado com o mouse imitado parado na página, 2 de 3; por toque imitado, nenhuma de 2; teclado
  sem mouse na página, nenhuma. Acontece uma vez por final e cai no corte, onde a imagem inteira muda; consertar
  pediria mexer em como as telas trocam debaixo do mouse no jogo todo. Tudo foi medido com mouse, teclado e toque
  imitados, na tela do computador: não se sabe se é igual com um mouse de verdade, nem num celular de verdade.
  Cartão `final-do-jogo-7`. Fecha se ele jogar com o mouse e não sentir tranco depois de escolher; se sentir, vale
  ir atrás.
- **(54)** O som das conchas do chefe nem sempre tocava na primeira cena do final (25/11, da lista que ele colou da
  página de publicar: _"No final: um intervalo de cinco centésimos de segundo logo depois da escolha, que já existia;
  e o som das conchas do chefe nem sempre toca na cena."_). A causa: o jogo não repete o mesmo som em menos de um
  segundo e meio, e a luta usa esse som quando o chefe se fecha; se ele caía logo depois, a cena ficava muda.
  Construído no ramo `historia/final`: a cena conta a vez dela separada da luta; os sons da luta não mudaram. Medido
  em seis partidas de teste: tocou nas seis, quatro delas com o chefe caindo de um décimo de segundo a um segundo
  depois de se fechar; na mesma situação, sem o conserto, não tocou. Um efeito: se o som da luta ainda estiver soando
  quando o chefe cai, o da cena entra no lugar dele. Cartão `final-do-jogo-7`. Fecha quando ele ouvir jogando.
- **(56)** O clarão dourado preso na abertura (25/11, ao saber que o defeito é real e está também na 0.8.1
  publicada: _"vamos resolver tudo antes de publicar,,,"_). Quem lança pelo mapa qualquer setor depois do primeiro via
  as cenas de antes da partida (a história da Wake, a viagem, a descida) tingidas de âmbar; no primeiro setor, onde
  todo piloto novo começa, elas sempre foram roxo e laranja. A causa: esses setores começam a partida já com níveis
  (as cartas de partida: 2 no segundo setor, 26 no Crisol), o jogo acende o clarão dourado de subir de nível a cada
  um deles no lançamento, e essas cenas seguram a partida parada, então o clarão não se apagava. Construído no ramo
  `historia/final`: enquanto uma dessas cenas segura a partida o clarão não é desenhado; ele aparece como sempre no
  instante em que a partida começa e a cada nível ganho jogando. Medido lançando o Crisol, três vezes de cada lado:
  aceso a abertura inteira antes, apagado em todas as amostras depois; do começo da partida em diante, igual. Os
  outros setores não foram medidos um a um: a regra é a mesma no código. **Muda o que ele vê há tempos:** as cenas
  de abertura dele deixam de ser âmbar. Cartão `final-do-jogo-7`, com o antes e depois. Fecha quando ele aprovar
  vendo.

## Cenário (palavras dele, 19/11, na conferência)

- **(36)** Planeta (ao planeta da Quarantine Grid e ao creme do Crisol, _"Precisa mexer"_): _"acho que tem umas
  oportunidades para deixar com cara mais de planeta, talvez nao tao proximo. QUe tipo de planeta é esse? ele é 3d?
  ele tem rotacao? Ele era habitaado ou é? Ele está destruído? Pensar e resolver."_ (As placas de luz da primeira fase,
  a outra metade deste item, saíram em 21/11 com a marca da contagem.) Imagem antes de código; fecha quando ele
  aprovar por imagem.
- **(38)** A cor da luz (20/11, depois de publicar): _"eu percebi que hoje parte dos elementos luminosos nas pedras
  não estão sendo refletidos com a cor certa, né? Eu percebi que o tiro é de uma cor e a sombra a iluminação que vai é
  de outra. Então, eu acho que tem uma oportunidade aí na questão da iluminação do jogo, do algoritmo ler exatamente
  qual é a cor da luminosidade que está batendo em aonde, né?"_ Imagem antes de código; fecha quando ele aprovar por
  imagem. 21/11, cartão `tiro-1`, aprovado por imagem: _"Tiro 1.2 — A luz do tiro na cor do próprio tiro entra no
  jogo? Sim, como nas imagens"_, _"Tiro 1.3 — O primeiro brilho da marca na cor do tiro? Na cor do tiro, esfriando para
  lava"_, _"Tiro 1.4 — As pedras com veios iluminam as vizinhas? Sim, como na imagem"_. Juntado ao ramo `tiro/na-pedra`.
- **(44)** Pedras escuras no fundo do menu (23/11, na versão 0.8.0): _"outro defeito visualo que é essa forma
  geométrica flutuando? seria um asteroide defeituoso?"_, _"isso é na tela de findpo do mission control é um objeto 3d
  flutando"_, _"apareceu mais um agora"_, _"Talvez isso faça parte do cenário do Rain, que está no fundo. E eu nunca
  tenha reparado, mas isso devem ser asteroides, né? Se são asteroides, eu acho que isso deveria estar no cenário do
  Rain. A gente tem os próprios asteroides desenhados, né?"_ Eram os pedaços escuros do cenário do Anel. Cartão
  `lascas-do-menu-1`: _"Pedras escuras do menu — Três jeitos, o mesmo instante: Nossos asteroides, pequenos e ao
  longe"_. Só no menu; no jogo os pedaços ficam como estão (coordenadora, 23/11). Ramo `conserto/lascas-do-menu`;
  fecha quando ele conferir.
- **(61)** O motor 3D novo (25/11, a uma auditoria de fora que propôs trocar o three r128, de 2021, por uma versão
  atual): _"pode ser uma boa sim. vamos fazer, pode melhorar o app"_; e, sobre trazer antes e depois de cada cena,
  _"nao preicsa antes depois do three... nao deve ser tao complexo assim..."_; e, na conversa do motor,
  _"nao precisa ser 100% igual, pode variar um pouco cores sem problema..."_. Publicado na 0.8.2:
  o three vem do npm, fixado na r187 (a mais nova, de 30/10/2026), num arquivo próprio que quem volta não baixa de novo;
  subiu de dez em dez versões, cada degrau com o menu, a nave do Hangar, um setor em ultra e em low, um chefe de perto,
  a história, a viagem e o final comparados quadro a quadro com o jogo de hoje: a mesma cara (diferença só em bordas
  finas). O quadro custa cerca de 5% a mais neste Mac (medido lado a lado), jogo pronto um pouco antes (0,1 a 0,4 s).
  Junto (auditoria 8, B3): durante a partida a tela do menu deixa de segurar cerca de 380 MB da placa. Fecha quando
  ele jogar a versão nova.

## Auditoria de fora (palavras dele, 8/12)

- **(74)** Auditoria do Antigravity (modelo Carbon) sobre o candidato da 0.8.4, colada por ele em 8/12: _"fez uma
  auditoria muito comprehensive do nosso projeto e gerou um relatório que acho que vai ajudar muito a gente melhorar
  as bases para continuar desenvolvendo a nossa app, para arrumar a arquitetura antes da gente continuar gastando
  muitos tokens com coisas que talvez a gente gastaria menos com a casa arrumada [...] E eu queria que você
  coordenasse isso e setasse as prioridades, que a gente não vai publicar nada enquanto a gente não tiver com todos os
  pontos que esse relatório e todos os trabalhos que a gente tem em aberto nesse momento feitos, para eu ver como é
  que vai estar a próxima versão. Antes mesmo da 084, eu quero fazer tudo isso. Eu quero que a 084 seja um marco."_
  Cada ponto é conferido no jogo rodando antes de virar trabalho (a auditoria leu a cópia de antes da junção de 8/12,
  e parte dos números dela vem de sondas que falharam no próprio registro dela). Feito até aqui: os trabalhos abertos
  juntos no ramo `marco/0.8.4` (fim de setor, sons dos chefes, vozes, música das viagens); a ferramenta de captura e
  de sonda volta a abrir o navegador neste Mac. Respondido por ele em 8/12: a ordem proposta está aprovada (ferramenta
  de medição; o que o jogador sente; chefes e som por um caminho só; casa arrumada; vozes e ele joga tudo); o botão
  de copiar diagnóstico no jogo publicado _"Não entra"_ (fica a decisão de novembro de não pôr ferramenta técnica na
  tela do jogador); as arenas maiores que a tela ficam _"para o dia em que formos desenhar o primeiro setor/modo de
  mapa grande"_, com uma linha no BACKLOG. O número da versão fica 0.8.4. A memória num iPhone de verdade ele testa
  jogando; daqui mede-se a contagem de geometrias e texturas ao atravessar setores seguidos.
- **(75)** As vozes novas do Wake e do Anel (3/12 a 9/12). Em 3/12, à pergunta se entravam na 0.8.4 ou na versão
  seguinte: _"Entram na 0.8.4"_; e se as gravações feitas no Gemini (Google AI Studio) vão no jogo publicado: _"Sim,
  vão"_. As de 3/12 saíram muito mais longas que as antigas e esticaram cenas e viagens, então foram regravadas num
  ritmo mais vivo. Em 8/12, sobre a chave paga que apareceu ligada no AI Studio: _"Foi sem querer"_ (a chave foi desligada antes de se gravar de novo; a página mostrava o uso gratuito no começo de cada lote; se a conta de cobrança criada naquela janela continua ligada à conta Google dele, só ele vê); e sobre o Anel rápido em três amostras: _"Soa bem"_. Em 9/12, colado das páginas de escuta: _"A Wake mais
  rápida: Serve: grava as outras 17 assim, com a pausa curta onde passar do limite (minha sugestão)"_; _"As 5 do Anel
  que passam do limite: Podem ficar (minha sugestão) — obs: as rápidas, certo?"_ (sim, as rápidas); e, às dez falas
  do Wake que ainda passam do tempo: _"Podem ficar"_. No jogo de teste: as 44 do Anel e 19 das 23 do Wake regravadas;
  as quatro falas da abertura seguem com as de 3/12 (as rápidas não couberam nas imagens). Medido com as contas do
  jogo, não ouvido nele: os dois finais com 34,8 e 32,9 s, a revelação com 46,3 s, toda viagem dentro da música de
  18 s menos a do Crisol (24,1 s; os últimos 3,4 s tocam com a música do setor). Na fala do Quarantine Grid a
  checagem automática ouviu uma palavra diferente do texto. Os chefes seguem com as vozes de antes. Os créditos
  passam a citar o Gemini. Ele não disse que ouviu as 19 do Wake uma a uma. Fecha quando ele ouvir as vozes no jogo.
- **(76)** A fala de morte dita duas vezes (9/12, jogando a cópia de teste da 0.8.4 com as vozes novas): _"Eu percebi
  um problema na fala quando o jogador morre. Aquela fala 'The field keeps the whole'. […] quando fala isso, está
  falando duas vezes. Isso aconteceu aqui agora comigo."_ (a fala é "The Field keeps the hull"). Duas causas achadas, as duas medidas. Do jogo (provado no jogo
  rodando, 9/12): um letreiro que aparece com a fala no ar corta a fala e ela recomeçava do início; se a nave morre no
  intervalo entre camadas, ou com a camada quase limpa, a camada seguinte começava por baixo da fala de morte e o
  letreiro dela fazia a fala tocar de novo, já sobre a tela de fim de jogo. Vale para qualquer fala, não só a de
  morte. Eu disse a ele duas vezes, antes dessa prova, que o jogo não repetia: estava errado, e disse isso a ele.
  Do arquivo: a multidão por baixo da voz do Anel passou a terminar depois da voz nas tomadas rápidas (0,97 s na
  fala de morte; 42 das 44 falas). Construído: com a nave morta a partida não passa para a camada seguinte; uma
  fala cortada por um letreiro continua de onde parou. A multidão das 44 falas do Anel foi refeita para terminar
  junto com a voz, sem regravar; ele ouviu nove falas em antes e depois numa página (9/12) e à pergunta "a fala
  ainda soa repetida?" respondeu: _"Não, ficou boa"_. Isso foi na página, não no jogo. Uma revisão do conserto
  achou e fechou mais pontos: depois da morte nada novo chega até o Retry (inimigos em campo seguem e um evento já
  em curso segue contando, até a tela de fim de jogo abrir, quando o campo inteiro para, como sempre parou); uma fala cortada antes de se ouvir qualquer coisa começa do início. Ele ouviu o
  antes e depois de uma fala cortada, gravado do jogo (página de 9/12), e à pergunta "a fala continuar de onde
  parou, com a pausa no meio, soa certo?" respondeu: _"Sim, fica assim"_. Fecha quando ele ouvir no jogo.
- **(77)** O controle do Xbox (9/12, jogando a mesma cópia): _"Eu também achei os controles o default dos controles
  aqui no controle do Xbox muito difícil de mexer. Eu queria que você trouxesse uma proposta mais parecida com a
  média do que os jogos de nave fazem hoje. Principalmente eu achei complicado o acionamento do strafe. Eu gosto do
  acionamento pelo RB, mas eu acho que tem que ser uma coisa só. Enfim, traz uma proposta do zero de como que a
  gente tem que acionar esses controles, o mais usual, que seria mais fácil sobre o ponto de vista de controles. Ver
  o que faz um jogo similar de nave que tem esse movimento de strafe. Talvez o próprio The Chorus faz isso."_ Pede
  uma proposta, não a mudança: nada muda nos controles antes de ele escolher.
  Proposta levada a ele em 9/12 numa página com três jeitos de deslizar (A, os ombros: LB desliza para a esquerda,
  RB para a direita, dash no gatilho direito; B, um ombro segurado; C, só o analógico). Ele escolheu: _"A, os
  ombros"_. Não disse que testou com o controle na mão. Construído: o analógico de lado deixa de deslizar; depois da
  Flight Computer os ombros (e Z e C no teclado, decisão minha) deslizam com o nariz parado; os botões salvos de quem
  já joga passam para o novo padrão, menos os que a pessoa trocou à mão; a primeira dica de voo, que não saía com o
  analógico, agora sai. A troca dos botões salvos é tudo ou nada: se um botão que a pessoa trocou à mão impede o
  padrão novo inteiro, nada dela muda e a pausa mostra o jeito dela de deslizar; e roda uma vez só. Conferido só
  com controle imitado. Fecha quando ele jogar com o controle de verdade.
