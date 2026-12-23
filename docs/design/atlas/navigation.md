# Product atlas · Navigation map

[Atlas](README.md) · [Inventory](inventory.md)

One diagram per area of the MVP. Deferred and concept frames are left out, and no MVP frame links to them. Their own connections are in the [inventory](inventory.md). Rounded boxes belong to another area. The same connections are drawn on the **Mapa de navegação** page of [CubeCore-Atlas.fig](CubeCore-Atlas.fig). OpenPencil 0.18 has no frame-to-frame prototype links, so the connections are documented here and as arrows on that page.

## Abertura, navegação e bloqueios

```mermaid
flowchart LR
  N01["N01 · Abertura do app"]
  N02["N02 · Carregando uma página"]
  N03["N03 · Link compartilhado, antes do login"]
  N04["N04 · Sessão encerrada"]
  N05["N05 · Aberto sem conexão"]
  N06["N06 · Treino offline bloqueado"]
  N08["N08 · Página indisponível"]
  N09["N09 · Serviço fora do ar"]
  N10["N10 · Muitas tentativas"]
  N11["N11 · Nova versão disponível"]
  H01(["H01 · Início · Seguindo"])
  A01(["A01 · Entrar"])
  O09(["O09 · Só o que falta"])
  F02(["F02 · Esperando o responsável"])
  F16(["F16 · Conta pausada sem responsável"])
  S60(["S60 · Entrar durante o prazo"])
  A05(["A05 · Provedores indisponíveis"])
  T01(["T01 · Timer pronto"])
  Y02(["Y02 · Treinos esperando envio"])
  U02(["U02 · Falar com o suporte"])
  E01(["E01 · Explorar"])
  L01(["L01 · Aprender"])
  P01(["P01 · Meu perfil · Posts"])
  S01(["S01 · Configurações"])
  P06(["P06 · Perfil de outra pessoa"])
  N01 --> H01
  N01 --> A01
  N01 --> O09
  N01 --> F02
  N01 --> F16
  N01 --> S60
  N01 --> N05
  N01 --> N06
  N01 --> A05
  N02 --> H01
  N02 --> N08
  N03 --> A01
  N04 --> A01
  N05 --> T01
  N05 --> Y02
  N06 --> A01
  N08 --> H01
  N09 --> U02
  N10 --> H01
  N11 --> N01
  H01 --> N02
  E01 --> N02
  L01 --> N02
  P01 --> N02
  H01 --> N04
  T01 --> N04
  S01 --> N04
  T01 --> N06
  H01 --> N08
  P06 --> N08
  H01 --> N09
  E01 --> N09
  P01 --> N09
  H01 --> N10
  H01 --> N11
```

## Entrar e recuperar acesso

```mermaid
flowchart LR
  A01["A01 · Entrar"]
  A02["A02 · Aguardando o provedor"]
  A03["A03 · Login cancelado no provedor"]
  A04["A04 · Falha no provedor"]
  A05["A05 · Provedores indisponíveis"]
  A06["A06 · Entrar com senha"]
  A07["A07 · E-mail ou senha incorretos"]
  A08["A08 · Código por e-mail"]
  A09["A09 · Código incorreto ou vencido"]
  A10["A10 · Limite de códigos"]
  A11["A11 · Sem conexão no login"]
  A12["A12 · Criar conta com senha"]
  A13["A13 · Confirmar e-mail do cadastro"]
  A14["A14 · Recuperar senha"]
  A15["A15 · Link de recuperação enviado"]
  A16["A16 · Escolher nova senha"]
  A17["A17 · Link vencido ou já usado"]
  A18["A18 · Já existe uma conta com este e-mail"]
  A19["A19 · Vincular depois de entrar"]
  A20["A20 · Conta já vinculada a outra pessoa"]
  H01(["H01 · Início · Seguindo"])
  O09(["O09 · Só o que falta"])
  F02(["F02 · Esperando o responsável"])
  F16(["F16 · Conta pausada sem responsável"])
  S60(["S60 · Entrar durante o prazo"])
  S62(["S62 · Prazo encerrado"])
  S16(["S16 · Conta suspensa"])
  O01(["O01 · Data de nascimento"])
  O02(["O02 · Criar o perfil"])
  O15(["O15 · Criar um perfil protegido"])
  O06(["O06 · Conta indisponível nesta idade"])
  O10(["O10 · Confirmar a idade"])
  S08(["S08 · Vincular a Apple"])
  U02(["U02 · Falar com o suporte"])
  Y09(["Y09 · Treinos de outra conta"])
  S06(["S06 · Formas de entrar"])
  N01(["N01 · Abertura do app"])
  N04(["N04 · Sessão encerrada"])
  S51(["S51 · Sair da conta"])
  A01 --> A02
  A01 --> A06
  A01 --> A12
  A02 --> H01
  A02 --> O09
  A02 --> F02
  A02 --> F16
  A02 --> S60
  A02 --> S62
  A02 --> S16
  A02 --> O01
  A02 --> O02
  A02 --> O15
  A02 --> O06
  A02 --> O10
  A02 --> A13
  A02 --> A03
  A02 --> A04
  A02 --> A18
  A02 --> S08
  A03 --> A02
  A03 --> A06
  A04 --> A02
  A04 --> A06
  A04 --> U02
  A05 --> A06
  A05 --> A12
  A06 --> A08
  A06 --> A07
  A06 --> A14
  A06 --> A02
  A06 --> A01
  A07 --> A06
  A07 --> A14
  A08 --> H01
  A08 --> O09
  A08 --> F02
  A08 --> F16
  A08 --> S60
  A08 --> S62
  A08 --> S16
  A08 --> A19
  A08 --> Y09
  A08 --> A09
  A08 --> A10
  A09 --> A08
  A09 --> A13
  A09 --> A10
  A10 --> A01
  A11 --> A01
  A12 --> A13
  A12 --> A02
  A12 --> A01
  A13 --> O01
  A13 --> O02
  A13 --> O15
  A13 --> O06
  A13 --> O10
  A13 --> A09
  A13 --> A10
  A13 --> A18
  A14 --> A15
  A15 --> A16
  A15 --> A01
  A16 --> A17
  A16 --> A06
  A17 --> A14
  A18 --> A06
  A18 --> A12
  A19 --> S08
  A19 --> H01
  A20 --> S06
  A20 --> A01
  A20 --> U02
  N01 --> A01
  N04 --> A01
  S51 --> A01
  N01 --> A05
  A01 --> A11
  A06 --> A11
  S08 --> A20
```

## Primeiro acesso

```mermaid
flowchart LR
  O01["O01 · Data de nascimento"]
  O02["O02 · Criar o perfil"]
  O03["O03 · Seus interesses"]
  O07["O07 · Usuário indisponível"]
  O08["O08 · Falha ao criar o perfil"]
  O09["O09 · Só o que falta"]
  O11["O11 · O que muda entre privado e público"]
  O12["O12 · Perfil público escolhido"]
  O15(["O15 · Criar um perfil protegido"])
  O06(["O06 · Conta indisponível nesta idade"])
  O10(["O10 · Confirmar a idade"])
  H08(["H08 · Seguindo vazio"])
  U07(["U07 · Termos de Uso"])
  U08(["U08 · Política de Privacidade"])
  S42(["S42 · Aprendizado e progresso"])
  H01(["H01 · Início · Seguindo"])
  S18(["S18 · Visibilidade do perfil"])
  A02(["A02 · Aguardando o provedor"])
  A13(["A13 · Confirmar e-mail do cadastro"])
  N01(["N01 · Abertura do app"])
  A08(["A08 · Código por e-mail"])
  O01 --> O02
  O01 --> O15
  O01 --> O06
  O01 --> O10
  O02 --> H08
  O02 --> O07
  O02 --> O08
  O02 --> O11
  O02 --> O12
  O02 --> U07
  O02 --> U08
  O03 --> H08
  O03 --> S42
  O07 --> O02
  O08 --> H08
  O09 --> H01
  O09 --> U07
  O09 --> U08
  O11 --> O02
  O11 --> S18
  O12 --> H08
  A02 --> O01
  A13 --> O01
  A02 --> O02
  A13 --> O02
  O10 --> O02
  H08 --> O03
  S42 --> O03
  N01 --> O09
  A02 --> O09
  A08 --> O09
  S18 --> O11
```

## Caminho protegido · idade e responsável

```mermaid
flowchart LR
  O06["O06 · Conta indisponível nesta idade"]
  O10["O10 · Confirmar a idade"]
  O13["O13 · Corrigir a data de nascimento"]
  O14["O14 · Correção em análise"]
  O15["O15 · Criar um perfil protegido"]
  F01["F01 · Convidar um responsável"]
  F02["F02 · Esperando o responsável"]
  F03["F03 · Convite reenviado"]
  F04["F04 · Convite expirou"]
  F05["F05 · Responsável recusou"]
  F06["F06 · Vínculo aceito"]
  F07["F07 · Convite, visto pelo responsável"]
  F08["F08 · Confirmar o responsável"]
  F09["F09 · Aceitar e escolher proteções"]
  F10["F10 · Recusar o convite"]
  F11["F11 · Convite inválido"]
  F12["F12 · Painel do responsável"]
  F13["F13 · Aprovar uma conexão"]
  F14["F14 · O que o responsável vê"]
  F15["F15 · Encerrar o vínculo"]
  F16["F16 · Conta pausada sem responsável"]
  A01(["A01 · Entrar"])
  O02(["O02 · Criar o perfil"])
  S55(["S55 · Proteções da conta"])
  U02(["U02 · Falar com o suporte"])
  H08(["H08 · Seguindo vazio"])
  U07(["U07 · Termos de Uso"])
  U08(["U08 · Política de Privacidade"])
  S13(["S13 · Excluir conta"])
  H01(["H01 · Início · Seguindo"])
  A02(["A02 · Aguardando o provedor"])
  A13(["A13 · Confirmar e-mail do cadastro"])
  O01(["O01 · Data de nascimento"])
  N01(["N01 · Abertura do app"])
  A08(["A08 · Código por e-mail"])
  S01(["S01 · Configurações"])
  O06 --> A01
  O06 --> O13
  O10 --> O02
  O10 --> O15
  O10 --> O06
  O10 --> O14
  O10 --> A01
  O10 --> S55
  O13 --> O10
  O13 --> O14
  O14 --> A01
  O14 --> S55
  O14 --> U02
  O15 --> F01
  O15 --> H08
  O15 --> U07
  O15 --> U08
  F01 --> F02
  F02 --> F03
  F02 --> F01
  F02 --> F04
  F02 --> F05
  F02 --> F06
  F02 --> A01
  F03 --> F02
  F04 --> F03
  F04 --> F01
  F04 --> A01
  F05 --> F01
  F05 --> S13
  F05 --> A01
  F06 --> H01
  F06 --> F14
  F07 --> F08
  F07 --> F10
  F07 --> F11
  F08 --> F09
  F09 --> F06
  F09 --> F12
  F10 --> F05
  F11 --> A01
  F12 --> F13
  F12 --> F15
  F12 --> F14
  F13 --> F12
  F14 --> F15
  F14 --> S55
  F15 --> F16
  F16 --> F01
  F16 --> A01
  A02 --> O06
  A13 --> O06
  O01 --> O06
  A02 --> O10
  A13 --> O10
  O01 --> O10
  S55 --> O13
  A02 --> O15
  A13 --> O15
  O01 --> O15
  N01 --> F02
  A02 --> F02
  A08 --> F02
  F09 --> F10
  S01 --> F12
  F01 --> F14
  S55 --> F14
  N01 --> F16
  A02 --> F16
  A08 --> F16
```

## Configurações

```mermaid
flowchart LR
  S01["S01 · Configurações"]
  S02["S02 · Conta e segurança"]
  S03["S03 · Usuário"]
  S04["S04 · Trocar e-mail"]
  S05["S05 · Alterar senha"]
  S06["S06 · Formas de entrar"]
  S07["S07 · Desvincular uma forma de entrar"]
  S08["S08 · Vincular a Apple"]
  S09["S09 · Confirmar que é você"]
  S10["S10 · Sessões abertas"]
  S11["S11 · Encerrar uma sessão"]
  S12["S12 · Sessão encerrada"]
  S13["S13 · Excluir conta"]
  S14["S14 · Confirmar exclusão"]
  S15["S15 · Exclusão agendada"]
  S16["S16 · Conta suspensa"]
  S17["S17 · Privacidade e proteção"]
  S18["S18 · Visibilidade do perfil"]
  S19["S19 · Tornar o perfil privado"]
  S20["S20 · Treinos e estatísticas"]
  S21["S21 · Escolher quem vê"]
  S22["S22 · Quem pode mandar solicitação"]
  S25["S25 · Pessoas bloqueadas"]
  S23["S23 · Desbloquear alguém"]
  S24["S24 · Ninguém bloqueado"]
  S26["S26 · Idioma"]
  S27["S27 · Aparência"]
  S28["S28 · Movimento e acessibilidade"]
  S30["S30 · Timer e modalidades"]
  S31["S31 · Modalidade preferida"]
  S32["S32 · Cubo principal por modalidade"]
  S33["S33 · Editar cubo principal"]
  S34["S34 · Tempo para armar"]
  S35["S35 · Dados, backup e sincronização"]
  S36["S36 · Apagar dados do dispositivo"]
  S39["S39 · Treino offline"]
  S40["S40 · Preparando o treino offline"]
  S41["S41 · Treino offline não ativado"]
  S42["S42 · Aprendizado e progresso"]
  S43["S43 · Método principal"]
  S45["S45 · Notificações"]
  S47["S47 · Alteração salva"]
  S48["S48 · Não foi possível salvar"]
  S49["S49 · Sair sem salvar"]
  S50["S50 · Configurações sem conexão"]
  S51["S51 · Sair da conta"]
  S52["S52 · Sair com treinos pendentes"]
  S53["S53 · Tornar o perfil público"]
  S54["S54 · Revisar seguidores"]
  S55["S55 · Proteções da conta"]
  S56["S56 · Quem pode pedir para seguir"]
  S57["S57 · Público padrão dos posts"]
  S58["S58 · Menções"]
  S59["S59 · Falha ao excluir"]
  S60["S60 · Entrar durante o prazo"]
  S61["S61 · Conta reativada"]
  S62["S62 · Prazo encerrado"]
  S63["S63 · Falha ao reativar"]
  S64["S64 · Quem pode comentar"]
  U01(["U01 · Ajuda"])
  F12(["F12 · Painel do responsável"])
  P14(["P14 · Editar perfil"])
  W01(["W01 · Conectar à WCA"])
  A20(["A20 · Conta já vinculada a outra pessoa"])
  A02(["A02 · Aguardando o provedor"])
  D13(["D13 · Exportar"])
  U09(["U09 · Pedir meus dados"])
  A01(["A01 · Entrar"])
  M06(["M06 · Decisão sobre meu conteúdo"])
  U02(["U02 · Falar com o suporte"])
  P09(["P09 · Solicitações para seguir"])
  M07(["M07 · Minhas denúncias"])
  P21(["P21 · Meu perfil, visto por desconhecido"])
  O11(["O11 · O que muda entre privado e público"])
  Y02(["Y02 · Treinos esperando envio"])
  D01(["D01 · De onde vêm os tempos?"])
  D16(["D16 · Armazenamento"])
  GOL1(["GOL1 · Metas"])
  O03(["O03 · Seus interesses"])
  Y03(["Y03 · Sincronizando"])
  P12(["P12 · Remover seguidor"])
  F14(["F14 · O que o responsável vê"])
  O13(["O13 · Corrigir a data de nascimento"])
  H01(["H01 · Início · Seguindo"])
  A12(["A12 · Criar conta com senha"])
  H29(["H29 · Comentários limitados"])
  P01(["P01 · Meu perfil · Posts"])
  A19(["A19 · Vincular depois de entrar"])
  F05(["F05 · Responsável recusou"])
  A08(["A08 · Código por e-mail"])
  I05(["I05 · Solicitações"])
  T34(["T34 · Ferramentas do Timer"])
  I01(["I01 · Atividade"])
  P10(["P10 · Meus seguidores"])
  N01(["N01 · Abertura do app"])
  S01 --> S02
  S01 --> S17
  S01 --> S26
  S01 --> S30
  S01 --> S42
  S01 --> S45
  S01 --> U01
  S01 --> S51
  S01 --> F12
  S02 --> P14
  S02 --> S03
  S02 --> S04
  S02 --> S05
  S02 --> S06
  S02 --> S10
  S02 --> S13
  S02 --> W01
  S03 --> S02
  S04 --> S09
  S05 --> S09
  S05 --> S47
  S06 --> S07
  S06 --> S08
  S06 --> S09
  S06 --> A20
  S07 --> S06
  S08 --> A02
  S08 --> S06
  S08 --> A20
  S09 --> S06
  S09 --> S14
  S10 --> S11
  S10 --> S12
  S11 --> S10
  S12 --> S10
  S13 --> S09
  S13 --> S14
  S13 --> D13
  S13 --> U09
  S14 --> S15
  S14 --> S59
  S14 --> S02
  S15 --> A01
  S16 --> M06
  S16 --> U02
  S17 --> S18
  S17 --> S20
  S17 --> P09
  S17 --> S22
  S17 --> S25
  S17 --> M07
  S17 --> S56
  S17 --> P21
  S17 --> S57
  S17 --> S58
  S17 --> S64
  S18 --> S19
  S18 --> S48
  S18 --> S53
  S18 --> O11
  S19 --> S54
  S19 --> S47
  S19 --> S18
  S20 --> S47
  S20 --> S21
  S21 --> S20
  S22 --> S47
  S25 --> S23
  S25 --> S24
  S23 --> S25
  S24 --> S17
  S26 --> S47
  S27 --> S47
  S28 --> S47
  S28 --> S30
  S30 --> S31
  S30 --> S32
  S30 --> S34
  S30 --> S35
  S31 --> S47
  S32 --> S33
  S33 --> S32
  S34 --> S30
  S35 --> Y02
  S35 --> S39
  S35 --> D01
  S35 --> D13
  S35 --> D16
  S35 --> S36
  S36 --> D13
  S36 --> S35
  S39 --> S40
  S39 --> S41
  S40 --> S39
  S40 --> S41
  S41 --> S40
  S42 --> GOL1
  S42 --> S47
  S42 --> O03
  S43 --> S42
  S45 --> S47
  S48 --> S18
  S49 --> S02
  S50 --> S27
  S50 --> S30
  S51 --> A01
  S52 --> Y03
  S52 --> D13
  S52 --> A01
  S53 --> S47
  S53 --> S18
  S54 --> P12
  S54 --> S18
  S55 --> F14
  S55 --> O13
  S55 --> S25
  S56 --> S47
  S57 --> S17
  S58 --> S17
  S59 --> S14
  S59 --> U02
  S60 --> S61
  S60 --> S63
  S60 --> S62
  S60 --> D13
  S60 --> A01
  S61 --> H01
  S61 --> S17
  S62 --> A12
  S62 --> U02
  S63 --> S61
  S63 --> U02
  S64 --> S17
  S64 --> H29
  P01 --> S01
  A19 --> S08
  S10 --> S09
  S11 --> S12
  F05 --> S13
  A02 --> S16
  A08 --> S16
  S18 --> S20
  I05 --> S22
  S17 --> S24
  S01 --> S27
  S01 --> S28
  T34 --> S30
  P14 --> S32
  S01 --> S35
  S42 --> S43
  I01 --> S45
  S18 --> S47
  S45 --> S48
  S04 --> S49
  S05 --> S49
  P14 --> S49
  S01 --> S50
  S01 --> S52
  P10 --> S54
  S17 --> S55
  F14 --> S55
  S18 --> S57
  N01 --> S60
  A02 --> S60
  A08 --> S60
  A02 --> S62
  A08 --> S62
```

## Início e posts

```mermaid
flowchart LR
  H01["H01 · Início · Seguindo"]
  H02["H02 · Início · Para você"]
  H03["H03 · Puxar para atualizar"]
  H04["H04 · Atualizando o feed"]
  H05["H05 · Falha ao atualizar"]
  H06["H06 · Carregando mais posts"]
  H07["H07 · Fim da lista"]
  H08["H08 · Seguindo vazio"]
  H09["H09 · Feed não carregou"]
  H10["H10 · Tipos de post"]
  H11["H11 · Vídeo tocando no feed"]
  H12["H12 · Vídeo em tela cheia"]
  H13["H13 · Vídeo indisponível"]
  H14["H14 · Escolher uma reação"]
  H15["H15 · Post com comentários"]
  H16["H16 · Responder a um comentário"]
  H17["H17 · Opções do comentário"]
  H18["H18 · Comentário não enviado"]
  H19["H19 · Post sem comentários"]
  H20["H20 · Opções do post de outra pessoa"]
  H21["H21 · Opções do meu post"]
  H22["H22 · Editar post"]
  H23["H23 · Apagar post"]
  H24["H24 · Compartilhar post"]
  H25["H25 · Salvos"]
  H26["H26 · Post indisponível"]
  H27["H27 · Detalhes da resolução"]
  H28["H28 · Quem reagiu"]
  H29["H29 · Comentários limitados"]
  H30["H30 · Vídeo vertical com legendas"]
  C01(["C01 · Novo post"])
  I01(["I01 · Atividade"])
  I04(["I04 · Mensagens"])
  P06(["P06 · Perfil de outra pessoa"])
  L07(["L07 · Sune"])
  E01(["E01 · Explorar"])
  O03(["O03 · Seus interesses"])
  N02(["N02 · Carregando uma página"])
  T01(["T01 · Timer pronto"])
  R01(["R01 · Motivo da denúncia"])
  R04(["R04 · Bloquear alguém"])
  S49(["S49 · Sair sem salvar"])
  C16(["C16 · A prévia mudou"])
  I11(["I11 · Nova mensagem"])
  T23(["T23 · Repetir um embaralhamento"])
  N01(["N01 · Abertura do app"])
  A02(["A02 · Aguardando o provedor"])
  A08(["A08 · Código por e-mail"])
  N08(["N08 · Página indisponível"])
  O02(["O02 · Criar o perfil"])
  O12(["O12 · Perfil público escolhido"])
  O15(["O15 · Criar um perfil protegido"])
  P01(["P01 · Meu perfil · Posts"])
  H01 --> H02
  H01 --> H03
  H01 --> H13
  H01 --> H15
  H01 --> H12
  H01 --> H20
  H01 --> C01
  H01 --> I01
  H01 --> I04
  H01 --> P06
  H02 --> H15
  H02 --> P06
  H02 --> L07
  H03 --> H04
  H03 --> H01
  H04 --> H01
  H04 --> H05
  H05 --> H04
  H06 --> H07
  H07 --> H02
  H08 --> H02
  H08 --> P06
  H08 --> E01
  H08 --> O03
  H09 --> N02
  H09 --> T01
  H10 --> H15
  H10 --> L07
  H11 --> H12
  H12 --> H15
  H13 --> H15
  H14 --> H01
  H15 --> H12
  H15 --> H14
  H15 --> H16
  H15 --> H17
  H15 --> H20
  H15 --> H24
  H15 --> P06
  H16 --> H15
  H16 --> H18
  H17 --> R01
  H17 --> H15
  H18 --> H15
  H19 --> H16
  H20 --> H24
  H20 --> R01
  H20 --> R04
  H21 --> H22
  H21 --> H23
  H21 --> H24
  H22 --> H15
  H22 --> S49
  H22 --> C16
  H23 --> H01
  H24 --> I11
  H24 --> H01
  H25 --> H15
  H25 --> H26
  H26 --> H01
  H27 --> T23
  H28 --> P06
  H29 --> P06
  H30 --> H15
  N01 --> H01
  A02 --> H01
  A08 --> H01
  N08 --> H01
  H01 --> H06
  O02 --> H08
  O12 --> H08
  O15 --> H08
  N02 --> H09
  H01 --> H10
  H01 --> H11
  H01 --> H14
  I01 --> H15
  P01 --> H15
  H15 --> H19
  H01 --> H21
  H15 --> H21
  P01 --> H21
  H01 --> H24
  P01 --> H25
  I01 --> H26
  H15 --> H27
  H01 --> H27
  H21 --> H28
  I01 --> H28
  H15 --> H29
  H12 --> H30
```

## Criar e publicar

```mermaid
flowchart LR
  C01["C01 · Novo post"]
  C02["C02 · Mencionar alguém"]
  C03["C03 · Hashtags e limite"]
  C04["C04 · Adicionar foto"]
  C05["C05 · Adicionar vídeo"]
  C06["C06 · Vídeo enviando"]
  C07["C07 · Vídeo processando"]
  C08["C08 · Falha no vídeo"]
  C09["C09 · Escolher o vídeo de novo"]
  C10["C10 · Vincular um tempo"]
  C11["C11 · Post com tempo vinculado"]
  C12["C12 · Quem pode ver o post"]
  C13["C13 · Prévia"]
  C14["C14 · Publicando"]
  C15["C15 · Publicação sem confirmação"]
  C16["C16 · A prévia mudou"]
  C17["C17 · O que compartilhar"]
  C18["C18 · Sincronizar antes de publicar"]
  C19["C19 · Rascunhos"]
  C20["C20 · Fechar com alterações"]
  C21["C21 · Sem rascunhos"]
  C22["C22 · Publicar sem conexão"]
  C23["C23 · Prévia sem vídeo"]
  C24["C24 · Post publicado"]
  C25["C25 · Rascunho aberto em outra aba"]
  C27["C27 · Vídeo no limite exato"]
  C28["C28 · Vídeo grande demais"]
  C29["C29 · Vídeo longo demais"]
  C30["C30 · Vídeo grande e longo demais"]
  C31["C31 · Envio pausado sem rede"]
  C32["C32 · Trocar o vídeo"]
  C33["C33 · Cancelar o envio"]
  C34["C34 · Vídeo pronto"]
  C35["C35 · Vídeo não pôde ser processado"]
  H01(["H01 · Início · Seguindo"])
  Y03(["Y03 · Sincronizando"])
  H15(["H15 · Post com comentários"])
  T16(["T16 · Resultado"])
  H22(["H22 · Editar post"])
  C01 --> C02
  C01 --> C04
  C01 --> C05
  C01 --> C10
  C01 --> C11
  C01 --> C12
  C01 --> C13
  C01 --> C19
  C01 --> C20
  C02 --> C01
  C03 --> C01
  C04 --> C01
  C04 --> C13
  C05 --> C06
  C05 --> C27
  C05 --> C28
  C05 --> C29
  C05 --> C30
  C06 --> C07
  C06 --> C08
  C06 --> C31
  C06 --> C33
  C07 --> C13
  C07 --> C08
  C08 --> C06
  C08 --> C09
  C08 --> C13
  C09 --> C05
  C10 --> C11
  C11 --> C05
  C11 --> C12
  C11 --> C17
  C11 --> C13
  C12 --> C01
  C13 --> C14
  C13 --> C01
  C13 --> C16
  C13 --> C18
  C14 --> C15
  C14 --> H01
  C15 --> C14
  C15 --> H01
  C15 --> C19
  C16 --> C13
  C17 --> C11
  C18 --> Y03
  C18 --> C13
  C19 --> C01
  C19 --> C09
  C19 --> C21
  C20 --> C19
  C20 --> H01
  C20 --> C01
  C21 --> C01
  C22 --> C13
  C22 --> C19
  C23 --> C05
  C23 --> C14
  C24 --> H15
  C25 --> C01
  C27 --> C06
  C28 --> C05
  C28 --> C23
  C29 --> C05
  C29 --> C23
  C30 --> C05
  C30 --> C23
  C31 --> C06
  C31 --> C08
  C31 --> C33
  C32 --> C05
  C32 --> C34
  C33 --> C11
  C33 --> C06
  C34 --> C13
  C34 --> C32
  C35 --> C05
  C35 --> C23
  H01 --> C01
  C01 --> C03
  T16 --> C11
  H22 --> C12
  C06 --> C13
  H22 --> C16
  C11 --> C20
  C01 --> C21
  C11 --> C22
  C11 --> C23
  C14 --> C24
  C01 --> C25
  C08 --> C32
  C07 --> C34
  C07 --> C35
```

## Perfil e seguidores

```mermaid
flowchart LR
  P01["P01 · Meu perfil · Posts"]
  P02["P02 · Meu perfil · Solves"]
  P03["P03 · Meu perfil · Treino"]
  P04["P04 · Meu perfil · WCA"]
  P05["P05 · Meu perfil · Conquistas"]
  P06["P06 · Perfil de outra pessoa"]
  P07["P07 · Perfil privado"]
  P08["P08 · Solicitação enviada"]
  P09["P09 · Solicitações para seguir"]
  P10["P10 · Meus seguidores"]
  P11["P11 · Quem eu sigo"]
  P12["P12 · Remover seguidor"]
  P13["P13 · Deixar de seguir"]
  P14["P14 · Editar perfil"]
  P15["P15 · Trocar foto"]
  P16["P16 · Treino escondido"]
  P17["P17 · Opções do perfil"]
  P18["P18 · Pessoa que eu bloqueei"]
  P19["P19 · Meu perfil sem posts"]
  P21["P21 · Meu perfil, visto por desconhecido"]
  P22["P22 · Meu perfil, visto por quem pediu"]
  P23["P23 · Meu perfil, visto por seguidor"]
  P24["P24 · Perfil sem novas solicitações"]
  P25["P25 · Perfil público, visto por outro membro"]
  H25(["H25 · Salvos"])
  S01(["S01 · Configurações"])
  H15(["H15 · Post com comentários"])
  G01(["G01 · Estatísticas"])
  S20(["S20 · Treinos e estatísticas"])
  GOL1(["GOL1 · Metas"])
  W06(["W06 · Conta WCA conectada"])
  W11(["W11 · Histórico oficial"])
  W19(["W19 · De onde vêm os dados"])
  BAD1(["BAD1 · Todas as conquistas"])
  I07(["I07 · Conversa"])
  S03(["S03 · Usuário"])
  S32(["S32 · Cubo principal por modalidade"])
  S49(["S49 · Sair sem salvar"])
  R01(["R01 · Motivo da denúncia"])
  R04(["R04 · Bloquear alguém"])
  S23(["S23 · Desbloquear alguém"])
  C01(["C01 · Novo post"])
  T01(["T01 · Timer pronto"])
  S18(["S18 · Visibilidade do perfil"])
  I18(["I18 · Primeira mensagem para alguém"])
  H01(["H01 · Início · Seguindo"])
  E03(["E03 · Resultados · Pessoas"])
  I01(["I01 · Atividade"])
  S17(["S17 · Privacidade e proteção"])
  S02(["S02 · Conta e segurança"])
  S25(["S25 · Pessoas bloqueadas"])
  H08(["H08 · Seguindo vazio"])
  H02(["H02 · Início · Para você"])
  P01 --> P02
  P01 --> P03
  P01 --> P04
  P01 --> P05
  P01 --> P10
  P01 --> P11
  P01 --> P14
  P01 --> H25
  P01 --> S01
  P01 --> H15
  P02 --> H15
  P03 --> G01
  P03 --> S20
  P03 --> GOL1
  P04 --> W06
  P04 --> W11
  P04 --> W19
  P05 --> BAD1
  P06 --> P13
  P06 --> I07
  P06 --> H15
  P06 --> P17
  P07 --> P08
  P08 --> P07
  P09 --> P06
  P09 --> P12
  P10 --> P09
  P10 --> P12
  P10 --> P06
  P11 --> P13
  P11 --> P06
  P12 --> P10
  P13 --> P06
  P14 --> P15
  P14 --> S03
  P14 --> S32
  P14 --> S49
  P15 --> P14
  P16 --> P06
  P17 --> R01
  P17 --> R04
  P17 --> I07
  P18 --> S23
  P19 --> C01
  P19 --> T01
  P21 --> P22
  P21 --> P23
  P21 --> S18
  P22 --> P09
  P23 --> S20
  P24 --> P17
  P25 --> H15
  P25 --> P16
  P25 --> I18
  H01 --> P01
  H01 --> P06
  E03 --> P06
  E03 --> P07
  I01 --> P09
  S17 --> P09
  S02 --> P14
  P06 --> P16
  P07 --> P17
  R04 --> P18
  S25 --> P18
  H08 --> P19
  S17 --> P21
  P01 --> P21
  E03 --> P24
  P07 --> P24
  H02 --> P25
  E03 --> P25
```

## Explorar e buscar

```mermaid
flowchart LR
  E01["E01 · Explorar"]
  E02["E02 · Buscar"]
  E03["E03 · Resultados · Pessoas"]
  E04["E04 · Resultados · Hashtags"]
  E05["E05 · Resultados · Comunidades"]
  E06["E06 · Nada encontrado"]
  E07["E07 · Filtros da busca"]
  E08["E08 · Página da hashtag"]
  E09["E09 · Busca sem conexão"]
  K01(["K01 · Comunidades"])
  K02(["K02 · Comunidade, antes de entrar"])
  P06(["P06 · Perfil de outra pessoa"])
  W14(["W14 · Competições"])
  W12(["W12 · Rankings"])
  P07(["P07 · Perfil privado"])
  H15(["H15 · Post com comentários"])
  L05(["L05 · Biblioteca de lições"])
  H01(["H01 · Início · Seguindo"])
  E01 --> E02
  E01 --> E08
  E01 --> K01
  E01 --> K02
  E01 --> P06
  E01 --> W14
  E01 --> W12
  E02 --> E03
  E02 --> E06
  E03 --> P06
  E03 --> P07
  E03 --> E07
  E04 --> E08
  E05 --> K02
  E06 --> E01
  E07 --> E03
  E08 --> H15
  E08 --> E07
  E09 --> L05
  H01 --> E01
  E03 --> E04
  E03 --> E05
  H01 --> E08
  E01 --> E09
```

## Comunidades

```mermaid
flowchart LR
  K01["K01 · Comunidades"]
  K02["K02 · Comunidade, antes de entrar"]
  K03["K03 · Comunidade, como membro"]
  K04["K04 · Sobre a comunidade"]
  K05["K05 · Membros da comunidade"]
  K06["K06 · Sair da comunidade"]
  K08["K08 · Criar comunidade"]
  K09["K09 · Quem criou cada comunidade"]
  K10["K10 · Sem comunidades"]
  K14["K14 · Comunidade criada"]
  K15["K15 · Nome indisponível"]
  K29["K29 · Criação indisponível"]
  K31["K31 · Comunidade com contato protegido"]
  C01(["C01 · Novo post"])
  H15(["H15 · Post com comentários"])
  R01(["R01 · Motivo da denúncia"])
  U08(["U08 · Política de Privacidade"])
  P06(["P06 · Perfil de outra pessoa"])
  U02(["U02 · Falar com o suporte"])
  S55(["S55 · Proteções da conta"])
  E01(["E01 · Explorar"])
  E05(["E05 · Resultados · Comunidades"])
  K01 --> K02
  K01 --> K03
  K01 --> K08
  K01 --> K09
  K02 --> K03
  K02 --> K04
  K02 --> K31
  K03 --> C01
  K03 --> H15
  K03 --> K04
  K03 --> K05
  K03 --> K06
  K04 --> K09
  K04 --> R01
  K04 --> U08
  K05 --> P06
  K06 --> K02
  K08 --> K14
  K08 --> K15
  K08 --> K29
  K09 --> K01
  K10 --> K01
  K10 --> K08
  K14 --> K03
  K14 --> C01
  K15 --> K08
  K29 --> K01
  K29 --> U02
  K31 --> K03
  K31 --> S55
  E01 --> K01
  E05 --> K02
  K01 --> K10
```

## Atividade e mensagens

```mermaid
flowchart LR
  I01["I01 · Atividade"]
  I02["I02 · Atividade · só Pessoas"]
  I03["I03 · Sem atividade"]
  I04["I04 · Mensagens"]
  I05["I05 · Solicitações"]
  I06["I06 · Ver uma solicitação"]
  I07["I07 · Conversa"]
  I08["I08 · Escrevendo"]
  I09["I09 · Mensagem não enviada"]
  I10["I10 · Conversa sem conexão"]
  I11["I11 · Nova mensagem"]
  I12["I12 · Contato indisponível"]
  I13["I13 · Opções da conversa"]
  I14["I14 · Conversa encerrada"]
  I15["I15 · Sem conversas"]
  I16["I16 · Muitas solicitações enviadas"]
  I17["I17 · Contato com conta protegida"]
  I18["I18 · Primeira mensagem para alguém"]
  I19["I19 · Solicitação enviada"]
  I20["I20 · Solicitação aceita"]
  I21["I21 · Solicitação recusada"]
  I22["I22 · Nenhuma solicitação"]
  I23["I23 · Solicitação não enviada"]
  P09(["P09 · Solicitações para seguir"])
  H15(["H15 · Post com comentários"])
  P06(["P06 · Perfil de outra pessoa"])
  W15(["W15 · Detalhes da competição"])
  S45(["S45 · Notificações"])
  M06(["M06 · Decisão sobre meu conteúdo"])
  H02(["H02 · Início · Para você"])
  S22(["S22 · Quem pode mandar solicitação"])
  R01(["R01 · Motivo da denúncia"])
  R04(["R04 · Bloquear alguém"])
  S23(["S23 · Desbloquear alguém"])
  H01(["H01 · Início · Seguindo"])
  H24(["H24 · Compartilhar post"])
  I01 --> P09
  I01 --> H15
  I01 --> P06
  I01 --> W15
  I01 --> S45
  I01 --> I02
  I01 --> M06
  I02 --> H15
  I02 --> P06
  I03 --> H02
  I04 --> I05
  I04 --> I07
  I04 --> I11
  I04 --> S22
  I04 --> I22
  I05 --> I06
  I05 --> I22
  I05 --> S22
  I06 --> I20
  I06 --> I21
  I06 --> R01
  I06 --> R04
  I07 --> I08
  I07 --> I13
  I07 --> P06
  I08 --> I07
  I08 --> I09
  I09 --> I07
  I10 --> I07
  I11 --> I07
  I11 --> I12
  I11 --> I18
  I12 --> I04
  I13 --> R01
  I13 --> R04
  I13 --> P06
  I14 --> S23
  I15 --> I11
  I16 --> I04
  I17 --> P06
  I18 --> I19
  I18 --> I23
  I18 --> I12
  I18 --> I16
  I19 --> I04
  I19 --> I20
  I20 --> I07
  I21 --> I05
  I21 --> R04
  I22 --> I04
  I22 --> S22
  I23 --> I19
  I23 --> I18
  H01 --> I01
  H01 --> I03
  H01 --> I04
  P06 --> I07
  I04 --> I10
  H24 --> I11
  P06 --> I12
  R04 --> I14
  H01 --> I15
  I11 --> I16
  P06 --> I17
  I11 --> I17
  P06 --> I18
```

## Denunciar e bloquear

```mermaid
flowchart LR
  R01["R01 · Motivo da denúncia"]
  R02["R02 · Detalhes da denúncia"]
  R03["R03 · Denúncia enviada"]
  R04["R04 · Bloquear alguém"]
  M07(["M07 · Minhas denúncias"])
  H01(["H01 · Início · Seguindo"])
  P18(["P18 · Pessoa que eu bloqueei"])
  I14(["I14 · Conversa encerrada"])
  H20(["H20 · Opções do post de outra pessoa"])
  H17(["H17 · Opções do comentário"])
  P17(["P17 · Opções do perfil"])
  I13(["I13 · Opções da conversa"])
  K04(["K04 · Sobre a comunidade"])
  R01 --> R02
  R02 --> R03
  R03 --> M07
  R03 --> H01
  R04 --> P18
  R04 --> I14
  H20 --> R01
  H17 --> R01
  P17 --> R01
  I13 --> R01
  K04 --> R01
  H20 --> R04
  P17 --> R04
  I13 --> R04
```

## Decisões e contestação

```mermaid
flowchart LR
  M06["M06 · Decisão sobre meu conteúdo"]
  M07["M07 · Minhas denúncias"]
  M08["M08 · Contestar decisão"]
  M09["M09 · Contestação em análise"]
  M10["M10 · Decisão mantida"]
  M11["M11 · Decisão revertida"]
  U02(["U02 · Falar com o suporte"])
  I01(["I01 · Atividade"])
  H15(["H15 · Post com comentários"])
  S16(["S16 · Conta suspensa"])
  S17(["S17 · Privacidade e proteção"])
  R03(["R03 · Denúncia enviada"])
  M06 --> M08
  M07 --> U02
  M08 --> M09
  M09 --> M10
  M09 --> M11
  M10 --> I01
  M10 --> U02
  M11 --> H15
  I01 --> M06
  S16 --> M06
  S17 --> M07
  R03 --> M07
```

## Timer

```mermaid
flowchart LR
  T01["T01 · Timer pronto"]
  T02["T02 · Escolher modalidade"]
  T03["T03 · Escolher sessão"]
  T04["T04 · Nova sessão"]
  T05["T05 · Embaralhamento ampliado"]
  T06["T06 · Gerando embaralhamento"]
  T07["T07 · Embaralhamento falhou"]
  T08["T08 · Segurando"]
  T09["T09 · Pode soltar"]
  T10["T10 · Inspeção"]
  T11["T11 · Inspeção · 8 segundos"]
  T12["T12 · Inspeção · 12 segundos"]
  T13["T13 · Inspeção passou de 15 segundos"]
  T14["T14 · Resolvendo"]
  T15["T15 · Resolvendo com tempo oculto"]
  T16["T16 · Resultado"]
  T17["T17 · Novo recorde de treino"]
  T18["T18 · Penalidade aplicada"]
  T19["T19 · Não foi possível salvar"]
  T20["T20 · Tentativa interrompida"]
  T21["T21 · Digitar tempo"]
  T22["T22 · Tempo inválido"]
  T23["T23 · Repetir um embaralhamento"]
  T24["T24 · Nota da tentativa"]
  T25["T25 · Histórico da sessão"]
  T26["T26 · Sessão sem tempos"]
  T27["T27 · Detalhes da tentativa"]
  T28["T28 · Apagar tentativa"]
  T29["T29 · Multi-blind"]
  T30["T30 · FMC"]
  T31["T31 · Modalidade vendada"]
  T32["T32 · Treino bloqueado neste dispositivo"]
  T33["T33 · Treinando sem conexão"]
  T34["T34 · Ferramentas do Timer"]
  T35["T35 · Timer sem inspeção"]
  T36["T36 · Atalhos do teclado"]
  T37["T37 · DNF por inspeção"]
  Q01(["Q01 · Sessões"])
  L12(["L12 · Notação"])
  C11(["C11 · Post com tempo vinculado"])
  G04(["G04 · Recordes de treino"])
  D16(["D16 · Armazenamento"])
  G01(["G01 · Estatísticas"])
  D01(["D01 · De onde vêm os tempos?"])
  G07(["G07 · FMC e Multi-blind"])
  A01(["A01 · Entrar"])
  D13(["D13 · Exportar"])
  Y02(["Y02 · Treinos esperando envio"])
  S30(["S30 · Timer e modalidades"])
  N04(["N04 · Sessão encerrada"])
  H01(["H01 · Início · Seguindo"])
  H27(["H27 · Detalhes da resolução"])
  Q02(["Q02 · Detalhes da sessão"])
  N06(["N06 · Treino offline bloqueado"])
  N05(["N05 · Aberto sem conexão"])
  T01 --> T02
  T01 --> T03
  T01 --> T05
  T01 --> T10
  T01 --> T25
  T01 --> T34
  T02 --> T01
  T02 --> T29
  T02 --> T30
  T02 --> T31
  T03 --> T01
  T03 --> T04
  T03 --> Q01
  T04 --> T01
  T05 --> T01
  T05 --> L12
  T06 --> T01
  T06 --> T07
  T07 --> T01
  T08 --> T09
  T09 --> T14
  T10 --> T08
  T10 --> T11
  T10 --> T20
  T11 --> T12
  T11 --> T08
  T12 --> T13
  T12 --> T08
  T13 --> T08
  T13 --> T37
  T14 --> T16
  T14 --> T20
  T15 --> T16
  T16 --> T10
  T16 --> T18
  T16 --> T24
  T16 --> T28
  T16 --> C11
  T16 --> T19
  T17 --> C11
  T17 --> G04
  T18 --> T16
  T19 --> T16
  T19 --> D16
  T20 --> T01
  T20 --> T16
  T21 --> T16
  T21 --> T22
  T22 --> T21
  T23 --> T10
  T23 --> T01
  T24 --> T16
  T25 --> T27
  T25 --> T21
  T25 --> G01
  T26 --> T01
  T26 --> D01
  T27 --> T18
  T27 --> T23
  T27 --> T24
  T27 --> T28
  T27 --> C11
  T28 --> T25
  T29 --> T16
  T30 --> T16
  T30 --> G07
  T31 --> T14
  T31 --> T16
  T32 --> A01
  T32 --> D13
  T33 --> Y02
  T33 --> T32
  T34 --> T21
  T34 --> T25
  T34 --> G01
  T34 --> S30
  T34 --> D01
  T35 --> T08
  T36 --> T10
  T37 --> T10
  T37 --> T28
  N04 --> T01
  H01 --> T01
  Q01 --> T04
  T02 --> T06
  T05 --> T07
  T09 --> T15
  T14 --> T17
  H27 --> T23
  Q02 --> T25
  T04 --> T26
  Q02 --> T27
  N06 --> T32
  N05 --> T33
  T01 --> T33
  S30 --> T34
  S30 --> T35
  T01 --> T36
```

## Sessões

```mermaid
flowchart LR
  Q01["Q01 · Sessões"]
  Q02["Q02 · Detalhes da sessão"]
  Q03["Q03 · Opções da sessão"]
  Q04["Q04 · Renomear sessão"]
  Q05["Q05 · Apagar sessão"]
  T04(["T04 · Nova sessão"])
  T01(["T01 · Timer pronto"])
  T25(["T25 · Histórico da sessão"])
  T27(["T27 · Detalhes da tentativa"])
  G01(["G01 · Estatísticas"])
  D13(["D13 · Exportar"])
  T03(["T03 · Escolher sessão"])
  Q01 --> Q02
  Q01 --> T04
  Q02 --> Q03
  Q02 --> T01
  Q02 --> T25
  Q02 --> T27
  Q02 --> G01
  Q03 --> Q04
  Q03 --> Q05
  Q03 --> D13
  Q04 --> Q02
  Q05 --> Q01
  Q05 --> D13
  T03 --> Q01
  T25 --> Q03
```

## Estatísticas de treino

```mermaid
flowchart LR
  G01["G01 · Estatísticas"]
  G02["G02 · Poucos dados"]
  G03["G03 · Como o Ao5 é calculado"]
  G04["G04 · Recordes de treino"]
  G05["G05 · Filtrar estatísticas"]
  G06["G06 · Distribuição dos tempos"]
  G07["G07 · FMC e Multi-blind"]
  G08["G08 · Estatísticas não carregaram"]
  T01(["T01 · Timer pronto"])
  T27(["T27 · Detalhes da tentativa"])
  C11(["C11 · Post com tempo vinculado"])
  T25(["T25 · Histórico da sessão"])
  P03(["P03 · Meu perfil · Treino"])
  T34(["T34 · Ferramentas do Timer"])
  T17(["T17 · Novo recorde de treino"])
  T30(["T30 · FMC"])
  G01 --> G03
  G01 --> G04
  G01 --> G05
  G01 --> G06
  G02 --> T01
  G03 --> G01
  G04 --> T27
  G04 --> C11
  G05 --> G01
  G06 --> G05
  G07 --> T27
  G08 --> G01
  T25 --> G01
  P03 --> G01
  T34 --> G01
  G01 --> G02
  T17 --> G04
  T30 --> G07
  G05 --> G07
  G01 --> G08
```

## Importar, exportar e armazenamento

```mermaid
flowchart LR
  D01["D01 · De onde vêm os tempos?"]
  D02["D02 · Arquivo escolhido"]
  D03["D03 · Analisando"]
  D04["D04 · Prévia da importação"]
  D05["D05 · Escolher a modalidade"]
  D06["D06 · Colunas do CSV"]
  D07["D07 · Repetidos e erros"]
  D08["D08 · Importando"]
  D09["D09 · Importação concluída"]
  D10["D10 · Desfazer importação"]
  D11["D11 · Importação cancelada"]
  D12["D12 · Arquivo não reconhecido"]
  D13["D13 · Exportar"]
  D14["D14 · Backup pronto"]
  D15["D15 · Restaurar backup"]
  D16["D16 · Armazenamento"]
  Q01(["Q01 · Sessões"])
  Y02(["Y02 · Treinos esperando envio"])
  S35(["S35 · Dados, backup e sincronização"])
  U01(["U01 · Ajuda"])
  S60(["S60 · Entrar durante o prazo"])
  S36(["S36 · Apagar dados do dispositivo"])
  T34(["T34 · Ferramentas do Timer"])
  T26(["T26 · Sessão sem tempos"])
  S13(["S13 · Excluir conta"])
  S52(["S52 · Sair com treinos pendentes"])
  T19(["T19 · Não foi possível salvar"])
  D01 --> D02
  D01 --> D15
  D02 --> D03
  D02 --> D12
  D03 --> D04
  D03 --> D11
  D03 --> D12
  D04 --> D05
  D04 --> D07
  D04 --> D08
  D04 --> D11
  D05 --> D04
  D06 --> D04
  D07 --> D04
  D08 --> D09
  D08 --> D11
  D09 --> Q01
  D09 --> D10
  D09 --> Y02
  D10 --> S35
  D11 --> D01
  D12 --> D01
  D12 --> D06
  D12 --> U01
  D13 --> D14
  D14 --> S35
  D14 --> S60
  D15 --> D08
  D15 --> D12
  D16 --> S36
  D16 --> D13
  S35 --> D01
  T34 --> D01
  T26 --> D01
  D02 --> D06
  S35 --> D10
  S35 --> D13
  S36 --> D13
  S13 --> D13
  S52 --> D13
  S60 --> D13
  S35 --> D16
  T19 --> D16
```

## Sincronização

```mermaid
flowchart LR
  Y01["Y01 · Tudo sincronizado"]
  Y02["Y02 · Treinos esperando envio"]
  Y03["Y03 · Sincronizando"]
  Y04["Y04 · Envio pausado"]
  Y05["Y05 · Precisam da sua decisão"]
  Y06["Y06 · Duas versões do mesmo tempo"]
  Y07["Y07 · Apagado em outro dispositivo"]
  Y08["Y08 · Identificação repetida"]
  Y09["Y09 · Treinos de outra conta"]
  S35(["S35 · Dados, backup e sincronização"])
  U02(["U02 · Falar com o suporte"])
  A01(["A01 · Entrar"])
  T01(["T01 · Timer pronto"])
  N05(["N05 · Aberto sem conexão"])
  T33(["T33 · Treinando sem conexão"])
  D09(["D09 · Importação concluída"])
  S52(["S52 · Sair com treinos pendentes"])
  C18(["C18 · Sincronizar antes de publicar"])
  A02(["A02 · Aguardando o provedor"])
  A08(["A08 · Código por e-mail"])
  Y01 --> S35
  Y02 --> Y03
  Y02 --> Y05
  Y03 --> Y01
  Y03 --> Y04
  Y03 --> Y05
  Y04 --> Y03
  Y05 --> Y06
  Y05 --> Y07
  Y05 --> Y08
  Y06 --> Y05
  Y06 --> Y01
  Y07 --> Y05
  Y08 --> Y05
  Y08 --> U02
  Y09 --> A01
  Y09 --> T01
  S35 --> Y01
  S35 --> Y02
  N05 --> Y02
  T33 --> Y02
  D09 --> Y02
  S52 --> Y03
  C18 --> Y03
  A02 --> Y09
  A08 --> Y09
```

## Aprender

```mermaid
flowchart LR
  L01["L01 · Aprender"]
  L02["L02 · Primeira montagem"]
  L03["L03 · Lição da trilha"]
  L04["L04 · CFOP"]
  L05["L05 · Biblioteca de lições"]
  L06["L06 · Casos de OLL"]
  L07["L07 · Sune"]
  L08["L08 · Passo a passo em 3D"]
  L09["L09 · Passo a passo em tela cheia"]
  L10["L10 · Passo a passo em 2D"]
  L11["L11 · Outros algoritmos"]
  L12["L12 · Notação"]
  L13["L13 · Reconhecer e usar os dedos"]
  L14["L14 · Praticar o caso"]
  L15["L15 · Praticando"]
  L16["L16 · Resultado da prática"]
  L17["L17 · Revisão do dia"]
  L18["L18 · Treinar reconhecimento"]
  L19["L19 · Lições favoritas"]
  L20["L20 · Meu progresso"]
  L21["L21 · Lição retirada"]
  L22["L22 · Carregando lição"]
  L23["L23 · Lição sem conexão"]
  L24["L24 · Caso aprendido"]
  L25["L25 · Outros métodos"]
  L26["L26 · Passo a passo com movimento reduzido"]
  L27["L27 · Vídeos recomendados"]
  C01(["C01 · Novo post"])
  S39(["S39 · Treino offline"])
  N02(["N02 · Carregando uma página"])
  H01(["H01 · Início · Seguindo"])
  E09(["E09 · Busca sem conexão"])
  H02(["H02 · Início · Para você"])
  H10(["H10 · Tipos de post"])
  T05(["T05 · Embaralhamento ampliado"])
  I01(["I01 · Atividade"])
  S42(["S42 · Aprendizado e progresso"])
  H15(["H15 · Post com comentários"])
  L01 --> L02
  L01 --> L04
  L01 --> L05
  L01 --> L07
  L01 --> L12
  L01 --> L17
  L01 --> L18
  L01 --> L20
  L01 --> L25
  L02 --> L03
  L03 --> L08
  L03 --> L12
  L03 --> L02
  L04 --> L06
  L04 --> L18
  L05 --> L07
  L05 --> L19
  L05 --> L23
  L06 --> L07
  L07 --> L08
  L07 --> L11
  L07 --> L13
  L07 --> L14
  L07 --> L24
  L07 --> C01
  L08 --> L09
  L08 --> L10
  L08 --> L14
  L08 --> L26
  L09 --> L08
  L10 --> L08
  L11 --> L07
  L12 --> L07
  L13 --> L08
  L13 --> L18
  L14 --> L15
  L15 --> L16
  L15 --> L14
  L16 --> L14
  L16 --> L07
  L16 --> L24
  L17 --> L14
  L17 --> L18
  L18 --> L07
  L18 --> L16
  L19 --> L07
  L20 --> L06
  L20 --> L17
  L21 --> L06
  L22 --> L08
  L22 --> L10
  L23 --> L05
  L23 --> S39
  L24 --> L17
  L24 --> C01
  L25 --> L05
  L25 --> L27
  L26 --> L08
  N02 --> L01
  H01 --> L01
  E09 --> L05
  H02 --> L07
  H10 --> L07
  L17 --> L07
  T05 --> L12
  I01 --> L17
  S42 --> L20
  H15 --> L21
  L19 --> L21
  L07 --> L22
```

## WCA, rankings e competições

```mermaid
flowchart LR
  W01["W01 · Conectar à WCA"]
  W02["W02 · Antes de conectar"]
  W03["W03 · Voltando da WCA"]
  W04["W04 · Conta sem WCA ID"]
  W05["W05 · Esperando os resultados"]
  W06["W06 · Conta WCA conectada"]
  W07["W07 · Conta já conectada a outro perfil"]
  W08["W08 · Conectar de novo"]
  W09["W09 · Atualização atrasada"]
  W10["W10 · Desconectar a WCA"]
  W11["W11 · Histórico oficial"]
  W12["W12 · Rankings"]
  W13["W13 · Filtrar rankings"]
  W14["W14 · Competições"]
  W15["W15 · Detalhes da competição"]
  W16["W16 · Competição cancelada"]
  W17["W17 · Notícias da WCA"]
  W18["W18 · Ler notícia"]
  W19["W19 · De onde vêm os dados"]
  W20["W20 · Perfil de competidor"]
  W21["W21 · Nenhuma competição encontrada"]
  W22["W22 · Falha com a WCA"]
  U02(["U02 · Falar com o suporte"])
  P06(["P06 · Perfil de outra pessoa"])
  S02(["S02 · Conta e segurança"])
  P04(["P04 · Meu perfil · WCA"])
  E01(["E01 · Explorar"])
  I01(["I01 · Atividade"])
  W01 --> W02
  W02 --> W03
  W03 --> W04
  W03 --> W05
  W03 --> W06
  W03 --> W07
  W03 --> W22
  W04 --> W14
  W05 --> W06
  W06 --> W11
  W06 --> W10
  W06 --> W19
  W07 --> U02
  W07 --> W01
  W08 --> W02
  W09 --> W19
  W10 --> W01
  W11 --> W15
  W11 --> W19
  W12 --> W13
  W12 --> W20
  W12 --> W09
  W13 --> W12
  W14 --> W15
  W14 --> W16
  W14 --> W17
  W15 --> W19
  W16 --> W14
  W17 --> W18
  W20 --> W11
  W20 --> P06
  W21 --> W14
  W22 --> W01
  W22 --> W09
  S02 --> W01
  P04 --> W01
  S02 --> W06
  P04 --> W06
  W06 --> W08
  S02 --> W08
  W06 --> W09
  P04 --> W09
  S02 --> W10
  P04 --> W11
  E01 --> W12
  E01 --> W14
  I01 --> W15
  I01 --> W16
  P04 --> W19
  W14 --> W21
  W12 --> W22
  W14 --> W22
```

## Metas

```mermaid
flowchart LR
  GOL1["GOL1 · Metas"]
  GOL2["GOL2 · Nova meta"]
  GOL3["GOL3 · Detalhes da meta"]
  GOL4["GOL4 · Meta concluída"]
  GOL5["GOL5 · Opções da meta"]
  GOL6["GOL6 · Apagar meta"]
  GOL7["GOL7 · Sem metas"]
  T01(["T01 · Timer pronto"])
  C01(["C01 · Novo post"])
  P03(["P03 · Meu perfil · Treino"])
  S42(["S42 · Aprendizado e progresso"])
  T16(["T16 · Resultado"])
  GOL1 --> GOL2
  GOL1 --> GOL3
  GOL2 --> GOL3
  GOL3 --> GOL4
  GOL3 --> GOL5
  GOL3 --> T01
  GOL4 --> C01
  GOL4 --> GOL2
  GOL5 --> GOL2
  GOL5 --> GOL6
  GOL6 --> GOL1
  GOL7 --> GOL2
  P03 --> GOL1
  S42 --> GOL1
  T16 --> GOL4
  P03 --> GOL7
```

## Conquistas

```mermaid
flowchart LR
  BAD1["BAD1 · Todas as conquistas"]
  BAD2["BAD2 · Detalhes da conquista"]
  BAD3["BAD3 · Nova conquista"]
  BAD4["BAD4 · Conquista em andamento"]
  C01(["C01 · Novo post"])
  S42(["S42 · Aprendizado e progresso"])
  P05(["P05 · Meu perfil · Conquistas"])
  T16(["T16 · Resultado"])
  BAD1 --> BAD2
  BAD1 --> BAD4
  BAD2 --> C01
  BAD3 --> BAD2
  BAD4 --> S42
  P05 --> BAD1
  P05 --> BAD2
  T16 --> BAD3
```

## Ajuda, termos e dados

```mermaid
flowchart LR
  U01["U01 · Ajuda"]
  U02["U02 · Falar com o suporte"]
  U03["U03 · Relatar um problema"]
  U04["U04 · Mensagem enviada"]
  U05["U05 · Artigo de ajuda"]
  U06["U06 · Enviar uma ideia"]
  U07["U07 · Termos de Uso"]
  U08["U08 · Política de Privacidade"]
  U09["U09 · Pedir meus dados"]
  U10["U10 · Segurança"]
  U11["U11 · Relato não enviado"]
  T34(["T34 · Ferramentas do Timer"])
  S17(["S17 · Privacidade e proteção"])
  D13(["D13 · Exportar"])
  R01(["R01 · Motivo da denúncia"])
  S25(["S25 · Pessoas bloqueadas"])
  S01(["S01 · Configurações"])
  D12(["D12 · Arquivo não reconhecido"])
  N09(["N09 · Serviço fora do ar"])
  A04(["A04 · Falha no provedor"])
  S16(["S16 · Conta suspensa"])
  M07(["M07 · Minhas denúncias"])
  W07(["W07 · Conta já conectada a outro perfil"])
  Y08(["Y08 · Identificação repetida"])
  N10(["N10 · Muitas tentativas"])
  A01(["A01 · Entrar"])
  O02(["O02 · Criar o perfil"])
  O09(["O09 · Só o que falta"])
  O15(["O15 · Criar um perfil protegido"])
  S13(["S13 · Excluir conta"])
  U01 --> U05
  U01 --> U02
  U01 --> U03
  U01 --> U06
  U01 --> U07
  U01 --> U10
  U02 --> U04
  U03 --> U04
  U03 --> U11
  U04 --> U01
  U05 --> U02
  U05 --> T34
  U06 --> U04
  U07 --> U08
  U08 --> U09
  U08 --> S17
  U09 --> U04
  U09 --> D13
  U10 --> R01
  U10 --> S25
  U10 --> U02
  U11 --> U03
  S01 --> U01
  D12 --> U01
  N09 --> U02
  A04 --> U02
  S16 --> U02
  M07 --> U02
  W07 --> U02
  Y08 --> U02
  N10 --> U03
  A01 --> U07
  O02 --> U07
  O09 --> U07
  O15 --> U07
  S01 --> U07
  A01 --> U08
  O02 --> U08
  O09 --> U08
  O15 --> U08
  S01 --> U08
  S13 --> U09
  U02 --> U11
```
