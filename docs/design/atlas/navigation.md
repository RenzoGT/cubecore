# Product atlas · Navigation map

[Atlas](README.md) · [Inventory](inventory.md)

One diagram per area. Rounded boxes belong to another area. The same connections are drawn on the **Mapa de navegação** page of [CubeCore-Atlas.fig](CubeCore-Atlas.fig). OpenPencil 0.18 has no frame-to-frame prototype links, so the connections are documented here and as arrows on that page.

## Abertura, navegação e bloqueios

```mermaid
flowchart LR
  N01["N01 · Abertura do app"]
  N02["N02 · Carregando uma página"]
  N03["N03 · Link compartilhado, antes do login"]
  N04["N04 · Sessão encerrada"]
  N05["N05 · Aberto sem conexão"]
  N06["N06 · Treino offline bloqueado"]
  N07["N07 · Sem permissão"]
  N08["N08 · Página indisponível"]
  N09["N09 · Serviço fora do ar"]
  N10["N10 · Muitas tentativas"]
  N11["N11 · Nova versão disponível"]
  A01(["A01 · Entrar"])
  S01(["S01 · Configurações"])
  A09(["A09 · Código incorreto ou vencido"])
  N01 --> A01
  N01 --> N05
  N02 --> N08
  N03 --> A01
  N04 --> A01
  N06 --> A01
  N11 --> N01
  S01 --> N04
  N01 --> N06
  A09 --> N10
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
  O01(["O01 · Idade e termos"])
  S08(["S08 · Vincular a Apple"])
  S06(["S06 · Formas de entrar"])
  N01(["N01 · Abertura do app"])
  N04(["N04 · Sessão encerrada"])
  S51(["S51 · Sair da conta"])
  A01 --> A02
  A01 --> A06
  A01 --> A12
  A01 --> O01
  A02 --> O01
  A02 --> A03
  A02 --> A04
  A03 --> A02
  A03 --> A06
  A04 --> A02
  A04 --> A06
  A05 --> A06
  A05 --> A12
  A06 --> A08
  A06 --> A07
  A06 --> A14
  A06 --> A01
  A07 --> A06
  A07 --> A14
  A08 --> A09
  A08 --> A10
  A09 --> A08
  A10 --> A01
  A11 --> A01
  A12 --> A13
  A12 --> O01
  A13 --> O01
  A13 --> A09
  A13 --> A18
  A14 --> A15
  A15 --> A16
  A15 --> A01
  A16 --> A17
  A17 --> A14
  A18 --> A19
  A18 --> A06
  A19 --> S08
  A20 --> S06
  A20 --> A01
  N01 --> A01
  N04 --> A01
  S51 --> A01
  N01 --> A05
  A01 --> A11
  A06 --> A11
  A02 --> A18
  S08 --> A20
```

## Primeiro acesso

```mermaid
flowchart LR
  O01["O01 · Idade e termos"]
  O02["O02 · Nome e usuário"]
  O03["O03 · Seus interesses"]
  O04["O04 · Quem vê seu perfil"]
  O05["O05 · Tudo pronto"]
  O06["O06 · Idade mínima não atendida"]
  O07["O07 · Usuário indisponível"]
  O08["O08 · Falha ao criar o perfil"]
  S39(["S39 · Treino offline"])
  A01(["A01 · Entrar"])
  A02(["A02 · Aguardando o provedor"])
  A13(["A13 · Confirmar e-mail do cadastro"])
  O01 --> O02
  O01 --> O06
  O02 --> O03
  O02 --> O07
  O03 --> O04
  O04 --> O05
  O05 --> S39
  O06 --> A01
  O07 --> O02
  O08 --> O05
  A02 --> O01
  A13 --> O01
  O04 --> O08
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
  S18["S18 · Perfil e posts"]
  S19["S19 · Tornar o perfil privado"]
  S20["S20 · Treinos e estatísticas"]
  S21["S21 · Escolher quem vê"]
  S22["S22 · Quem pode mandar mensagem"]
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
  A08(["A08 · Código por e-mail"])
  A20(["A20 · Conta já vinculada a outra pessoa"])
  A02(["A02 · Aguardando o provedor"])
  A01(["A01 · Entrar"])
  A19(["A19 · Vincular depois de entrar"])
  O05(["O05 · Tudo pronto"])
  S01 --> S02
  S01 --> S17
  S01 --> S26
  S01 --> S30
  S01 --> S42
  S01 --> S45
  S01 --> S51
  S02 --> S03
  S02 --> S04
  S02 --> S05
  S02 --> S06
  S02 --> S10
  S02 --> S13
  S03 --> S02
  S04 --> S09
  S04 --> A08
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
  S09 --> S15
  S10 --> S11
  S10 --> S12
  S11 --> S10
  S12 --> S10
  S13 --> S14
  S14 --> S09
  S14 --> S15
  S15 --> A01
  S17 --> S18
  S17 --> S20
  S17 --> S22
  S17 --> S25
  S18 --> S19
  S18 --> S48
  S19 --> S47
  S19 --> S18
  S20 --> S47
  S21 --> S20
  S22 --> S47
  S25 --> S23
  S25 --> S24
  S23 --> S25
  S24 --> S17
  S26 --> S47
  S27 --> S47
  S28 --> S47
  S30 --> S31
  S30 --> S32
  S30 --> S34
  S30 --> S35
  S31 --> S47
  S32 --> S33
  S33 --> S32
  S34 --> S30
  S35 --> S39
  S35 --> S36
  S36 --> S35
  S39 --> S40
  S39 --> S41
  S40 --> S39
  S40 --> S41
  S41 --> S40
  S42 --> S47
  S43 --> S42
  S45 --> S47
  S48 --> S18
  S49 --> S02
  S50 --> S27
  S50 --> S30
  S51 --> A01
  S52 --> A01
  A19 --> S08
  S10 --> S09
  S11 --> S12
  A01 --> S16
  S20 --> S21
  S17 --> S24
  S01 --> S27
  S01 --> S28
  S01 --> S35
  O05 --> S39
  S42 --> S43
  S18 --> S47
  S45 --> S48
  S04 --> S49
  S05 --> S49
  S01 --> S50
  S01 --> S52
```
