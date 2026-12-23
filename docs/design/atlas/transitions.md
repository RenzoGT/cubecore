# Product atlas · Access transitions

[Atlas](README.md) · [Inventory](inventory.md) · [Navigation](navigation.md) · [Coverage](coverage.md)

Every exit of the sign-in, sign-up, recovery, age, guardian and deletion frames, with its condition. Generated and checked by [transitions.mjs](source/transitions.mjs) against the sources that draw the frames. A proposal is not an approval.

| Basis | Meaning |
| --- | --- |
| Current contract | The [identity contract](../../../services/api/docs/identity-contract.md) or an approved text already works this way |
| Founder decision | Renzo set the rule. The drawing still waits for review |
| Proposal | The option drawn, waiting for Renzo |
| Open decision | Depends on a technical, legal or product decision |

## Opening the app

N01 only reads the session on the device. With a session, the account checks below decide the destination.

| From | Condition | To | Basis |
| --- | --- | --- | --- |
| [N01](inventory.md#n01) Abertura do app | No valid session | [A01](inventory.md#a01) Entrar | Current contract |
| [N01](inventory.md#n01) Abertura do app | Valid session, finished sign-up, nothing pending | [H01](inventory.md#h01) Início · Seguindo | Founder decision |
| [N01](inventory.md#n01) Abertura do app | No network | [N05](inventory.md#n05) Aberto sem conexão<br>[N06](inventory.md#n06) Treino offline bloqueado | Proposal |
| [N01](inventory.md#n01) Abertura do app | No provider answers | [A05](inventory.md#a05) Provedores indisponíveis | Proposal |

## Account checks

Run after every accepted proof (A02, A08) and at the opening with a session (N01), before Início. The first condition that applies wins, in this order.

| From | Condition | To | Basis |
| --- | --- | --- | --- |
| [A02](inventory.md#a02) [A08](inventory.md#a08) | Suspended account | [S16](inventory.md#s16) Conta suspensa | Open decision |
| [N01](inventory.md#n01) [A02](inventory.md#a02) [A08](inventory.md#a08) | Deletion scheduled, still inside the 30 days | [S60](inventory.md#s60) Entrar durante o prazo | Founder decision |
| [A02](inventory.md#a02) [A08](inventory.md#a08) | Deletion scheduled, 30 days over | [S62](inventory.md#s62) Prazo encerrado | Proposal |
| [N01](inventory.md#n01) [A02](inventory.md#a02) [A08](inventory.md#a08) | Guardian link required and still waiting | [F02](inventory.md#f02) Esperando o responsável | Proposal |
| [N01](inventory.md#n01) [A02](inventory.md#a02) [A08](inventory.md#a08) | Guardian link required and ended | [F16](inventory.md#f16) Conta pausada sem responsável | Proposal |
| [N01](inventory.md#n01) [A02](inventory.md#a02) [A08](inventory.md#a08) | One required item is missing | [O09](inventory.md#o09) Só o que falta | Proposal |
| [A02](inventory.md#a02) [A08](inventory.md#a08) | The device holds training of another account | [Y09](inventory.md#y09) Treinos de outra conta | Proposal |
| [A02](inventory.md#a02) [A08](inventory.md#a08) | None of these | [H01](inventory.md#h01) Início · Seguindo | Current contract |

## Sign-in with a password

The code is asked at every password sign-in. Signing in without it is a proposal for the future (D52) and is not drawn.

| From | Condition | To | Basis |
| --- | --- | --- | --- |
| [A06](inventory.md#a06) Entrar com senha | Correct password | [A08](inventory.md#a08) Código por e-mail | Current contract |
| [A06](inventory.md#a06) Entrar com senha | Wrong email or password | [A07](inventory.md#a07) E-mail ou senha incorretos | Current contract |
| [A06](inventory.md#a06) Entrar com senha | Forgot the password | [A14](inventory.md#a14) Recuperar senha | Current contract |
| [A06](inventory.md#a06) Entrar com senha | Uses Google or Apple instead | [A02](inventory.md#a02) Aguardando o provedor | Proposal |
| [A06](inventory.md#a06) Entrar com senha | No network | [A11](inventory.md#a11) Sem conexão no login | Proposal |
| [A06](inventory.md#a06) Entrar com senha | Back | [A01](inventory.md#a01) Entrar | Proposal |
| [A08](inventory.md#a08) Código por e-mail | Wrong, expired or used code | [A09](inventory.md#a09) Código incorreto ou vencido | Current contract |
| [A08](inventory.md#a08) Código por e-mail | Too many codes or attempts | [A10](inventory.md#a10) Limite de códigos | Current contract |
| [A08](inventory.md#a08) Código por e-mail | Correct code, nothing pending, and the person came from A18 | [A19](inventory.md#a19) Vincular depois de entrar | Proposal |
| [A09](inventory.md#a09) Código incorreto ou vencido | Came from sign-in | [A08](inventory.md#a08) Código por e-mail | Current contract |
| [A09](inventory.md#a09) Código incorreto ou vencido | Came from sign-up | [A13](inventory.md#a13) Confirmar e-mail do cadastro | Current contract |
| [A09](inventory.md#a09) Código incorreto ou vencido | Too many codes or attempts | [A10](inventory.md#a10) Limite de códigos | Current contract |
| [A10](inventory.md#a10) Limite de códigos | Back to sign-in | [A01](inventory.md#a01) Entrar | Current contract |
| [A19](inventory.md#a19) Vincular depois de entrar | Links now | [S08](inventory.md#s08) Vincular a Apple | Current contract |
| [A19](inventory.md#a19) Vincular depois de entrar | Not now | [H01](inventory.md#h01) Início · Seguindo | Proposal |

## Google or Apple

A known member follows the account checks. Without a redundant code only when the proof is accepted and no required check is left (D55).

| From | Condition | To | Basis |
| --- | --- | --- | --- |
| [A02](inventory.md#a02) Aguardando o provedor | New member, a required check of the address is left | [A13](inventory.md#a13) Confirmar e-mail do cadastro | Current contract |
| [A02](inventory.md#a02) Aguardando o provedor | New member, no accepted age signal | [O01](inventory.md#o01) Data de nascimento | Proposal |
| [A02](inventory.md#a02) Aguardando o provedor | Address already belongs to a member | [A18](inventory.md#a18) Já existe uma conta com este e-mail | Current contract |
| [A02](inventory.md#a02) Aguardando o provedor | Cancelled | [A03](inventory.md#a03) Login cancelado no provedor | Current contract |
| [A02](inventory.md#a02) Aguardando o provedor | Provider failed | [A04](inventory.md#a04) Falha no provedor | Current contract |
| [A02](inventory.md#a02) Aguardando o provedor | Opened from Settings to link | [S08](inventory.md#s08) Vincular a Apple | Current contract |
| [A18](inventory.md#a18) Já existe uma conta com este e-mail | Signs in the usual way | [A06](inventory.md#a06) Entrar com senha | Proposal |
| [A18](inventory.md#a18) Já existe uma conta com este e-mail | Uses another address | [A12](inventory.md#a12) Criar conta com senha | Proposal |

## Sign-up with email

A13 is required. There is no way from A12 to the date or the profile without it.

| From | Condition | To | Basis |
| --- | --- | --- | --- |
| [A12](inventory.md#a12) Criar conta com senha | Email and password sent | [A13](inventory.md#a13) Confirmar e-mail do cadastro | Current contract |
| [A12](inventory.md#a12) Criar conta com senha | Uses Google or Apple instead | [A02](inventory.md#a02) Aguardando o provedor | Proposal |
| [A12](inventory.md#a12) Criar conta com senha | Already has an account | [A01](inventory.md#a01) Entrar | Proposal |
| [A13](inventory.md#a13) Confirmar e-mail do cadastro | Correct code, no accepted age signal | [O01](inventory.md#o01) Data de nascimento | Proposal |
| [A13](inventory.md#a13) Confirmar e-mail do cadastro | Correct code, address already belongs to a member | [A18](inventory.md#a18) Já existe uma conta com este e-mail | Current contract |
| [A13](inventory.md#a13) Confirmar e-mail do cadastro | Wrong, expired or used code | [A09](inventory.md#a09) Código incorreto ou vencido | Current contract |
| [A13](inventory.md#a13) Confirmar e-mail do cadastro | Too many codes or attempts | [A10](inventory.md#a10) Limite de códigos | Current contract |

## Age range

The same rule applies to an accepted signal (A02, A13), to the date (O01) and to a finished check (O10). When the signal is accepted, O01 is not shown and the next frame carries no step count.

| From | Condition | To | Basis |
| --- | --- | --- | --- |
| [A02](inventory.md#a02) [A13](inventory.md#a13) [O01](inventory.md#o01) [O10](inventory.md#o10) | Under 13 | [O06](inventory.md#o06) Conta indisponível nesta idade | Founder decision |
| [A02](inventory.md#a02) [A13](inventory.md#a13) [O01](inventory.md#o01) [O10](inventory.md#o10) | From 13 to 17 | [O15](inventory.md#o15) Criar um perfil protegido | Proposal |
| [A02](inventory.md#a02) [A13](inventory.md#a13) [O01](inventory.md#o01) [O10](inventory.md#o10) | 18 or older | [O02](inventory.md#o02) Criar o perfil | Proposal |
| [A02](inventory.md#a02) [A13](inventory.md#a13) [O01](inventory.md#o01) | The answer is not certain enough | [O10](inventory.md#o10) Confirmar a idade | Open decision |
| [O10](inventory.md#o10) Confirmar a idade | The check needs a person to review it | [O14](inventory.md#o14) Correção em análise | Open decision |
| [O10](inventory.md#o10) Confirmar a idade | Fazer depois, during sign-up: signs out, creates and opens nothing | [A01](inventory.md#a01) Entrar | Proposal |
| [O10](inventory.md#o10) Confirmar a idade | Fazer depois, from Settings: every protection stays on | [S55](inventory.md#s55) Proteções da conta | Proposal |
| [O06](inventory.md#o06) Conta indisponível nesta idade | Back to sign-in, nothing was created | [A01](inventory.md#a01) Entrar | Proposal |
| [O06](inventory.md#o06) Conta indisponível nesta idade | Typed the wrong date | [O13](inventory.md#o13) Corrigir a data de nascimento | Proposal |
| [O13](inventory.md#o13) Corrigir a data de nascimento | Asks for a second signal | [O10](inventory.md#o10) Confirmar a idade | Open decision |
| [O13](inventory.md#o13) Corrigir a data de nascimento | Needs a person to review it | [O14](inventory.md#o14) Correção em análise | Open decision |
| [O14](inventory.md#o14) Correção em análise | During sign-up | [A01](inventory.md#a01) Entrar | Proposal |
| [O14](inventory.md#o14) Correção em análise | From Settings | [S55](inventory.md#s55) Proteções da conta | Proposal |
| [O14](inventory.md#o14) Correção em análise | Asks for help | [U02](inventory.md#u02) Falar com o suporte | Proposal |
| [O15](inventory.md#o15) Criar um perfil protegido | Brazil, from 13 to 16 inclusive | [F01](inventory.md#f01) Convidar um responsável | Founder decision |
| [O15](inventory.md#o15) Criar um perfil protegido | No guardian link required | [H08](inventory.md#h08) Seguindo vazio | Proposal |
| [O02](inventory.md#o02) Criar o perfil | Profile created | [H08](inventory.md#h08) Seguindo vazio | Proposal |

## Guardian link

Profile, posts and messages stay closed until F06. A confirmed email, a declaration or a social login alone never proves the relationship.

| From | Condition | To | Basis |
| --- | --- | --- | --- |
| [F01](inventory.md#f01) Convidar um responsável | Invite sent | [F02](inventory.md#f02) Esperando o responsável | Proposal |
| [F01](inventory.md#f01) Convidar um responsável | Reads what the guardian will see, as a preview | [F14](inventory.md#f14) O que o responsável vê | Proposal |
| [F02](inventory.md#f02) Esperando o responsável | Sends it again | [F03](inventory.md#f03) Convite reenviado | Proposal |
| [F02](inventory.md#f02) Esperando o responsável | Changes the address or cancels the invite | [F01](inventory.md#f01) Convidar um responsável | Proposal |
| [F02](inventory.md#f02) Esperando o responsável | The invite expired | [F04](inventory.md#f04) Convite expirou | Proposal |
| [F02](inventory.md#f02) Esperando o responsável | The guardian refused | [F05](inventory.md#f05) Responsável recusou | Proposal |
| [F02](inventory.md#f02) Esperando o responsável | The link was accepted | [F06](inventory.md#f06) Vínculo aceito | Proposal |
| [F02](inventory.md#f02) Esperando o responsável | Leaves | [A01](inventory.md#a01) Entrar | Proposal |
| [F03](inventory.md#f03) Convite reenviado | Waits for the answer | [F02](inventory.md#f02) Esperando o responsável | Proposal |
| [F04](inventory.md#f04) Convite expirou | Sends another invite | [F03](inventory.md#f03) Convite reenviado | Proposal |
| [F04](inventory.md#f04) [F05](inventory.md#f05) [F16](inventory.md#f16) | Invites another person | [F01](inventory.md#f01) Convidar um responsável | Proposal |
| [F04](inventory.md#f04) [F05](inventory.md#f05) [F16](inventory.md#f16) | Leaves | [A01](inventory.md#a01) Entrar | Proposal |
| [F05](inventory.md#f05) Responsável recusou | Deletes the account | [S13](inventory.md#s13) Excluir conta | Proposal |
| [F06](inventory.md#f06) Vínculo aceito | Goes to Início | [H01](inventory.md#h01) Início · Seguindo | Proposal |
| [F06](inventory.md#f06) Vínculo aceito | Reads what the guardian sees | [F14](inventory.md#f14) O que o responsável vê | Proposal |

## Account in deletion

Signing in never reactivates. Only the button in S60 does, after the server confirms it.

| From | Condition | To | Basis |
| --- | --- | --- | --- |
| [S15](inventory.md#s15) Exclusão agendada | Every session ended | [A01](inventory.md#a01) Entrar | Founder decision |
| [S60](inventory.md#s60) Entrar durante o prazo | Reactivates, confirmed by the server | [S61](inventory.md#s61) Conta reativada | Founder decision |
| [S60](inventory.md#s60) Entrar durante o prazo | The request failed | [S63](inventory.md#s63) Falha ao reativar | Proposal |
| [S60](inventory.md#s60) Entrar durante o prazo | The deadline passed with the screen open | [S62](inventory.md#s62) Prazo encerrado | Proposal |
| [S60](inventory.md#s60) Entrar durante o prazo | Exports training, then returns to S60 | [D13](inventory.md#d13) Exportar | Proposal |
| [S60](inventory.md#s60) Entrar durante o prazo | Leaves and keeps the date | [A01](inventory.md#a01) Entrar | Proposal |
| [S61](inventory.md#s61) Conta reativada | Goes to Início, once nothing else is pending | [H01](inventory.md#h01) Início · Seguindo | Proposal |
| [S61](inventory.md#s61) Conta reativada | Reviews privacy | [S17](inventory.md#s17) Privacidade e proteção | Proposal |
| [S63](inventory.md#s63) Falha ao reativar | Tries again | [S61](inventory.md#s61) Conta reativada | Proposal |
| [S62](inventory.md#s62) [S63](inventory.md#s63) | Asks for help | [U02](inventory.md#u02) Falar com o suporte | Proposal |
| [S62](inventory.md#s62) Prazo encerrado | Creates a new account | [A12](inventory.md#a12) Criar conta com senha | Proposal |

## Suspended account

The contract answers with the generic sign-in error today. S16 depends on D30.

| From | Condition | To | Basis |
| --- | --- | --- | --- |
| [S16](inventory.md#s16) Conta suspensa | Contests the decision, then returns to S16 | [M06](inventory.md#m06) Decisão sobre meu conteúdo | Open decision |
| [S16](inventory.md#s16) Conta suspensa | Asks for help | [U02](inventory.md#u02) Falar com o suporte | Open decision |

## Recovery

Recovery never signs in. The person enters again with the new password and a code.

| From | Condition | To | Basis |
| --- | --- | --- | --- |
| [A14](inventory.md#a14) Recuperar senha | Request sent, same answer for any address | [A15](inventory.md#a15) Link de recuperação enviado | Current contract |
| [A15](inventory.md#a15) Link de recuperação enviado | Opens a valid link | [A16](inventory.md#a16) Escolher nova senha | Current contract |
| [A15](inventory.md#a15) Link de recuperação enviado | Back to sign-in | [A01](inventory.md#a01) Entrar | Current contract |
| [A16](inventory.md#a16) Escolher nova senha | New password saved, every session ended | [A06](inventory.md#a06) Entrar com senha | Current contract |
| [A16](inventory.md#a16) Escolher nova senha | The link expired or was used | [A17](inventory.md#a17) Link vencido ou já usado | Current contract |
| [A17](inventory.md#a17) Link vencido ou já usado | Asks for a new link | [A14](inventory.md#a14) Recuperar senha | Current contract |

## One missing item

The person is a member with an accepted proof. Answers already given are not asked again.

| From | Condition | To | Basis |
| --- | --- | --- | --- |
| [O09](inventory.md#o09) Só o que falta | The item was accepted | [H01](inventory.md#h01) Início · Seguindo | Proposal |
| [O09](inventory.md#o09) [O02](inventory.md#o02) [O15](inventory.md#o15) | Reads the terms and returns | [U07](inventory.md#u07) Termos de Uso | Proposal |
| [O09](inventory.md#o09) [O02](inventory.md#o02) [O15](inventory.md#o15) | Reads the privacy text and returns | [U08](inventory.md#u08) Política de Privacidade | Proposal |

## What was corrected in R2.1

| Before | Now | Why |
| --- | --- | --- |
| A06 to H01 | A06 to A08, then the account checks | The contract asks for the code at every password sign-in |
| A12 to O01 | A12 to A13 only | The address must be confirmed first |
| A01 to H01, S60, S62 and S16 | From N01, A02 or A08 | A01 has no proof of who is entering |
| A02 to O02 for any accepted signal | O02, O15, O06 or O10 by age range | A protected or refused age reached the common profile |
| A09 only back to A08 | Back to A08 or A13 | A sign-up code could end in the sign-in code |
| A16 without a way on | A16 to A06 | Recovery never signs in |
| O10 without a mapped Fazer depois | A01, or S55 from Settings | The way out unlocks nothing |
| F02 and F16 only right after the invite | Also after every sign-in and opening | A new sign-in skipped the pending link |
| S04 to A08 | Removed | A08 opens a session. The code for a new address has no frame yet |
| O02 to P19 | H08 to P19 | Sign-up ends in Início |
| N03 to signed-in posts | N03 to A01 only | A shared link opens after sign-in and the checks |
| Q02 to C26, G01 to G09 | Removed. C26 and G09 moved to the deferred page | They were post-MVP inside the MVP count |

## Checks

| Check | Result |
| --- | --- |
| Rows in the tables above | 129 transitions, all present in the sources |
| Exits of the 34 access frames without a written condition | 0 |
| Exits that must not exist | 0 of 24 found |
| A password sign-in opens nothing before the code | No path around A08 |
| An email sign-up opens nothing before the address is confirmed | No path around A13 |
| Recovery opens nothing before a new sign-in | No path around A06 |
| An unfinished age check opens nothing | No path around O02 or O15 |
| A pending guardian link opens nothing before it is accepted | No path around F06 |
| An ended guardian link opens nothing before a new one | No path around F06 |
| An account in deletion opens nothing before it is reactivated | No path around S61 |
| Links in the whole atlas | 1083, none to a frame that does not exist |
| Links between the MVP and a deferred or concept frame | 0 |
| Frames of the MVP that nothing opens | 0 |
| Frames of the MVP without a way on | [S47](inventory.md#s47), a notice over the same screen |
| Destinations and states | 407 MVP, 27 deferred, 8 concept, 442 in total |

Legal texts, support, export and the guardian preview return to where they were opened, so the path checks do not cross them. The checks read the documented connections. They do not test an app.
