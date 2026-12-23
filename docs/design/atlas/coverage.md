# Product atlas · Coverage report

[Atlas](README.md) · [Inventory](inventory.md) · [Settings](settings.md)

442 destinations and states, each in light and dark, of which 407 belong to the MVP, 27 are deferred and 8 are a concept, plus 109 check frames. Acceptance IDs with a drawn surface: 43 of 43. A drawn surface shows the intended behavior. It does not prove that the acceptance case passes in the app.

## Decisions and open questions

Every question has one ID, and each frame points to it. **Founder decision** means Renzo set the rule in R1 or R2. **Proposal** is the option drawn, not an approval. The answers suggested in R2.1 (D14, D50, D52 and D54) stay proposals until Renzo confirms them. **Technical dependency** needs a contract or a service change. **Open** has no answer yet. A question that is not marked as a founder decision is not approved, even when nobody objected to it.

| Class | MVP | Future | Legal text |
| --- | --- | --- | --- |
| Founder decision | 8 | 1 | 0 |
| Proposal | 14 | 2 | 0 |
| Technical dependency | 15 | 0 | 0 |
| Open | 13 | 1 | 2 |

### MVP

| ID | Decision | Class | What the drawing does | What is missing | Frames |
| --- | --- | --- | --- | --- | --- |
| <a id="d01"></a>D01 | Minimum age for an individual social account | Founder decision | From 13, as a design direction. It is not a statement about the legal minimum in Brazil. | Legal review before launch | [O01](inventory.md#o01) [O06](inventory.md#o06) |
| <a id="d02"></a>D02 | Guardian link in Brazil, 13 to 16 | Founder decision | Invite, pending, accept, decline, expiry and resend are drawn. The link is required up to 16, inclusive. | Legal review of how a guardian is verified. Contract for the link | [O15](inventory.md#o15) [F01](inventory.md#f01) [F02](inventory.md#f02) [F03](inventory.md#f03) [F04](inventory.md#f04) [F05](inventory.md#f05) [F06](inventory.md#f06) [F07](inventory.md#f07) [F08](inventory.md#f08) [F09](inventory.md#f09) [F10](inventory.md#f10) [F11](inventory.md#f11) [F12](inventory.md#f12) [F14](inventory.md#f14) [F15](inventory.md#f15) [F16](inventory.md#f16) |
| <a id="d03"></a>D03 | How age is confirmed and corrected | Open | A date of birth alone, a checkbox, a verified email or a Google or Apple sign-in is not proof of age or of a guardian. An accepted age signal, when one exists, skips the question. O10 only marks the place of the check and names no method. Its way out opens nothing. Data already verified is not asked again. | Technical and legal decision on methods, accepted signals, provider, cost and what is stored | [A02](inventory.md#a02) [O01](inventory.md#o01) [O10](inventory.md#o10) [O13](inventory.md#o13) [O14](inventory.md#o14) [F08](inventory.md#f08) |
| <a id="d04"></a>D04 | Protections from 13 to 17 | Proposal | Private profile, contact, comments and mentions only with approved connections, no suggestions. Unavailable contact never gives a reason. | Renzo and a safety review | [O15](inventory.md#o15) [F09](inventory.md#f09) [F13](inventory.md#f13) [S55](inventory.md#s55) [S56](inventory.md#s56) [S58](inventory.md#s58) [S64](inventory.md#s64) [I12](inventory.md#i12) [I17](inventory.md#i17) [K29](inventory.md#k29) [K31](inventory.md#k31) [P24](inventory.md#p24) [H29](inventory.md#h29) |
| <a id="d05"></a>D05 | Loosening those protections | Open | No control is offered yet. | Which ones, from what age and by whom | [O15](inventory.md#o15) [F09](inventory.md#f09) [F12](inventory.md#f12) [F13](inventory.md#f13) [S55](inventory.md#s55) [I17](inventory.md#i17) [K31](inventory.md#k31) |
| <a id="d07"></a>D07 | Profile private by default | Founder decision | Clear choice at onboarding. Public means visible to signed-in members. | — | [O02](inventory.md#o02) [S17](inventory.md#s17) [S18](inventory.md#s18) [O11](inventory.md#o11) [O12](inventory.md#o12) [S53](inventory.md#s53) [S57](inventory.md#s57) [C12](inventory.md#c12) [P21](inventory.md#p21) [P22](inventory.md#p22) [P23](inventory.md#p23) [P25](inventory.md#p25) |
| <a id="d08"></a>D08 | Accepted followers when a profile closes | Proposal | They stay, and the member may review or remove them. | Renzo | [S19](inventory.md#s19) [S53](inventory.md#s53) [S54](inventory.md#s54) |
| <a id="d09"></a>D09 | Statistics audience per item | Proposal | Each item starts as only me and never follows the profile. | Contract has a single statistics audience | [S17](inventory.md#s17) [S20](inventory.md#s20) [P23](inventory.md#p23) |
| <a id="d10"></a>D10 | The service creates public profiles | Technical dependency | The backend default is public today. The drawings show the target. | Change of default in the identity service | [O02](inventory.md#o02) [S18](inventory.md#s18) |
| <a id="d11"></a>D11 | Who can create a community | Founder decision | Any eligible member, in one step, with no approval by the team. Creating gives no administrator or moderator role. | The proposed meaning of eligible is in D54 | [E05](inventory.md#e05) [K01](inventory.md#k01) [K04](inventory.md#k04) [K08](inventory.md#k08) [K09](inventory.md#k09) [K14](inventory.md#k14) [K15](inventory.md#k15) [K07](inventory.md#k07) [K12](inventory.md#k12) |
| <a id="d13"></a>D13 | Internal CubeCore operation for reports | Open | Every report goes to the CubeCore team. Members see the progress, the result and how to contest. The work of the team is not drawn as an app screen. The queue drawn in R1 is deferred. | Who answers, how cases are handled and what is recorded | [R01](inventory.md#r01) [M06](inventory.md#m06) [M07](inventory.md#m07) [M01](inventory.md#m01) [M02](inventory.md#m02) [M03](inventory.md#m03) [M04](inventory.md#m04) [M05](inventory.md#m05) [K26](inventory.md#k26) [K27](inventory.md#k27) [M13](inventory.md#m13) [M14](inventory.md#m14) |
| <a id="d14"></a>D14 | Contesting a decision | Proposal | Always available from the decision, with a different reviewer when possible. No fixed deadline for the member, no answer time and no legal deadline is shown for now. | Renzo. How many times a decision can be contested | [M06](inventory.md#m06) [M08](inventory.md#m08) [M09](inventory.md#m09) [M10](inventory.md#m10) [M11](inventory.md#m11) [K24](inventory.md#k24) [K25](inventory.md#k25) [M12](inventory.md#m12) [M13](inventory.md#m13) |
| <a id="d15"></a>D15 | Posts inside a community | Technical dependency | posts-v1 has no community audience. | Contract change | [K02](inventory.md#k02) [K03](inventory.md#k03) |
| <a id="d16"></a>D16 | 30 days to give up deletion | Founder decision | The exact date and time appear before and after confirming. | — | [S13](inventory.md#s13) [S14](inventory.md#s14) [S15](inventory.md#s15) [S60](inventory.md#s60) [S61](inventory.md#s61) [S62](inventory.md#s62) |
| <a id="d17"></a>D17 | What happens during the 30 days | Proposal | Profile and content hidden at once, sessions ended. Signing in only opens the choice, and returning needs an explicit reactivation. | Renzo, then a contract | [S13](inventory.md#s13) [S14](inventory.md#s14) [S15](inventory.md#s15) [S59](inventory.md#s59) [S60](inventory.md#s60) [S61](inventory.md#s61) [S63](inventory.md#s63) |
| <a id="d19"></a>D19 | Video up to 500 MB and 10 minutes | Founder decision | Both limits apply together and the exact limit is accepted. **The current service still enforces 32 MiB and 10 minutes.** | Storage, transfer and processing capacity, and cost | [C05](inventory.md#c05) [C27](inventory.md#c27) [C28](inventory.md#c28) [C29](inventory.md#c29) [C30](inventory.md#c30) [C31](inventory.md#c31) [C32](inventory.md#c32) [C33](inventory.md#c33) [C34](inventory.md#c34) |
| <a id="d20"></a>D20 | Video formats and resolution | Open | MOV, 1080p and new formats are not presented as accepted. | Codec tests and cost | [C05](inventory.md#c05) [C35](inventory.md#c35) |
| <a id="d21"></a>D21 | Message requests between adults | Founder decision | No mutual follow needed. The first contact waits in Solicitações. | — | [S22](inventory.md#s22) [I04](inventory.md#i04) [I05](inventory.md#i05) [I06](inventory.md#i06) [I11](inventory.md#i11) [I12](inventory.md#i12) [I18](inventory.md#i18) [I20](inventory.md#i20) [I21](inventory.md#i21) [I22](inventory.md#i22) [P25](inventory.md#p25) |
| <a id="d22"></a>D22 | A single first message | Proposal | One text, no attachments and no read receipt before the answer. | Renzo | [S22](inventory.md#s22) [I06](inventory.md#i06) [I18](inventory.md#i18) [I19](inventory.md#i19) [I23](inventory.md#i23) |
| <a id="d23"></a>D23 | Request limits and pause after a refusal | Open | The frames show the state without a promised number. | Values against spam | [I16](inventory.md#i16) [I19](inventory.md#i19) [I21](inventory.md#i21) |
| <a id="d24"></a>D24 | Messaging service | Technical dependency | No messaging contract exists. | Contract and moderation of private content | [I04](inventory.md#i04) |
| <a id="d26"></a>D26 | Profile photo, cover and bio | Technical dependency | Drawn as the target. | Upload and fields in the contract | [P14](inventory.md#p14) [P15](inventory.md#p15) |
| <a id="d27"></a>D27 | Interests from onboarding | Technical dependency | Skippable step. | Where they are stored | [O03](inventory.md#o03) |
| <a id="d28"></a>D28 | Email change | Technical dependency | The old address stays until the new one is confirmed. | Contract | [S04](inventory.md#s04) |
| <a id="d29"></a>D29 | List of open sessions | Technical dependency | Drawn as the target. | Public contract | [S10](inventory.md#s10) |
| <a id="d30"></a>D30 | Suspended account at sign-in | Open | The service gives a generic error today. | Product and security choice between generic and specific text | [S16](inventory.md#s16) |
| <a id="d31"></a>D31 | Reduced motion | Proposal | Seguir o sistema is the default and Sempre reduzir is optional. A device that asks for less motion always wins. | Renzo. The approved motion document is system only today | [S28](inventory.md#s28) |
| <a id="d32"></a>D32 | Preferences across devices | Technical dependency | Saved on the device first. | Contract | [S30](inventory.md#s30) |
| <a id="d33"></a>D33 | Events with dates | Technical dependency | FTO enters on 2 January 2027 and Clock leaves after Worlds 2027. | Dated catalogue | [S31](inventory.md#s31) [T02](inventory.md#t02) |
| <a id="d34"></a>D34 | Daily streak rules | Open | Off and private by default. | Time zone, pause and recovery | [S42](inventory.md#s42) [BAD4](inventory.md#bad4) |
| <a id="d36"></a>D36 | Editing and removing comments | Technical dependency | Drawn as the target. | Contract | [H17](inventory.md#h17) |
| <a id="d37"></a>D37 | Photo in posts | Technical dependency | Drawn as the target. | be4-posts-1 has no photo upload | [C04](inventory.md#c04) |
| <a id="d38"></a>D38 | Achievement rules | Open | Names are examples. | Names, rules and removal | [P05](inventory.md#p05) [BAD1](inventory.md#bad1) [BAD2](inventory.md#bad2) [BAD3](inventory.md#bad3) |
| <a id="d39"></a>D39 | Report reasons | Open | The list is an example. | Policy review | [R01](inventory.md#r01) |
| <a id="d40"></a>D40 | Repeated scrambles outside averages | Proposal | The drawing leaves them out. | Renzo | [T23](inventory.md#t23) |
| <a id="d41"></a>D41 | Memorization time in blind events | Proposal | Optional split. | Renzo. Not in training-v1 | [T31](inventory.md#t31) |
| <a id="d42"></a>D42 | Rename and delete a session | Technical dependency | Drawn as the target. | training-v1 has neither | [Q03](inventory.md#q03) [Q04](inventory.md#q04) [Q05](inventory.md#q05) |
| <a id="d43"></a>D43 | Backup from another account | Proposal | The drawing blocks it. | Renzo | [D15](inventory.md#d15) |
| <a id="d44"></a>D44 | Interval between case reviews | Open | The drawing shows an example queue. | Learning rule | [L17](inventory.md#l17) |
| <a id="d45"></a>D45 | Videos from other creators in Learn | Open | Shown as an external link. | Rights and selection rules | [L27](inventory.md#l27) |
| <a id="d46"></a>D46 | Support channel | Open | No answer time is promised. | Channel and capacity | [U02](inventory.md#u02) |
| <a id="d47"></a>D47 | Old app versions | Technical dependency | The frame asks for an update. | Policy and contract | [N11](inventory.md#n11) |
| <a id="d49"></a>D49 | Free entry to communities | Proposal | Everyone joins at once, with no request. Each post keeps the audience its author chose, and protected accounts keep limited contact. | Renzo, then a contract | [K01](inventory.md#k01) [K02](inventory.md#k02) [K03](inventory.md#k03) [K04](inventory.md#k04) [K05](inventory.md#k05) [K08](inventory.md#k08) |
| <a id="d50"></a>D50 | Upkeep of a community | Proposal | Nobody manages it. Any member can point out an error to the CubeCore team, through the report in K04 with Outro motivo. The team may correct clear errors, duplicates or abuse. Inactivity alone never removes a community: it may lose prominence in suggestions, and search and history stay. No panel and no automatic closing rule. | Renzo | [K04](inventory.md#k04) [K06](inventory.md#k06) [K08](inventory.md#k08) |
| <a id="d51"></a>D51 | Least friction at sign-in | Founder decision | Google and Apple first, email as the alternative. A valid session with a finished sign-up and nothing pending goes straight to Início. First access asks only for what is missing and interests wait. The two steps drawn, O01 and O02, are a proposal. | Contract for which items are still missing. Legal review of whether the notice on A01 and the checkbox on O02 are both needed | [N01](inventory.md#n01) [A01](inventory.md#a01) [A02](inventory.md#a02) [O01](inventory.md#o01) [O02](inventory.md#o02) [O03](inventory.md#o03) [O09](inventory.md#o09) [H08](inventory.md#h08) |
| <a id="d53"></a>D53 | Bottom bar with large text | Proposal | At 390 px the five labels stay up to 135%. From the size at which they no longer fit, the bar shows the current area, Timer in the centre and Menu, which opens the five destinations. | Renzo, then a test on devices | [H01](inventory.md#h01) |
| <a id="d54"></a>D54 | Who is eligible to create a community | Proposal | Active account, finished sign-up, social features allowed and no restriction that applies to creating. WCA link, reputation, followers, account age, manual approval and administrator role are not asked. | Renzo, then a contract | [K08](inventory.md#k08) [K29](inventory.md#k29) |
| <a id="d55"></a>D55 | Code after Google or Apple | Technical dependency | No redundant code only when the proof is accepted and no required check is left. It is not a promise that a code never appears. | Today a new Google identity gets the sign-up code. Apple has no contract | [A02](inventory.md#a02) [A13](inventory.md#a13) |
| <a id="d56"></a>D56 | Account checks after sign-in | Technical dependency | After every proof, and at the opening with a session, the app checks suspension, deletion in progress, guardian link and missing items, in this order, before Início. | The identity contract has no state for scheduled deletion or a pending guardian. What an offline grant opens in those states is open | [N01](inventory.md#n01) [A02](inventory.md#a02) [A08](inventory.md#a08) [S16](inventory.md#s16) [O09](inventory.md#o09) [F02](inventory.md#f02) [F16](inventory.md#f16) [S60](inventory.md#s60) |
| <a id="d48"></a>D48 | Emergency contacts and safety guidance | Open | The page has no invented phone or service. | Reviewed content | [U10](inventory.md#u10) [M14](inventory.md#m14) |

### Proposals for later

Nothing in this table is part of the MVP or has a date.

| ID | Decision | Class | What the drawing does | What is missing | Frames |
| --- | --- | --- | --- | --- | --- |
| <a id="d06"></a>D06 | Guardian-led experience under 13 | Proposal | A separate concept page with Timer and lessons. No profile, messages, posts or discovery. Not promised in the app. | Product decision after the MVP and legal review | [O06](inventory.md#o06) [J01](inventory.md#j01) [J02](inventory.md#j02) [J03](inventory.md#j03) [J04](inventory.md#j04) [J05](inventory.md#j05) [J06](inventory.md#j06) [J07](inventory.md#j07) [J08](inventory.md#j08) |
| <a id="d12"></a>D12 | Community management, roles and transfer | Founder decision | Deferred in R2. The R1 drawings stay on the post-MVP pages and nothing in the MVP links to them. | Product decision after the MVP | [K12](inventory.md#k12) [K16](inventory.md#k16) [K17](inventory.md#k17) [K18](inventory.md#k18) [K19](inventory.md#k19) [K20](inventory.md#k20) [K21](inventory.md#k21) [K22](inventory.md#k22) [K23](inventory.md#k23) [K24](inventory.md#k24) [K25](inventory.md#k25) [K26](inventory.md#k26) [K28](inventory.md#k28) [K30](inventory.md#k30) |
| <a id="d35"></a>D35 | Push and email digests | Open | Not offered. | After the MVP | [S45](inventory.md#s45) |
| <a id="d52"></a>D52 | Password sign-in without a code when no new check is needed | Proposal | Not drawn. The current flow asks for the code at every password sign-in: A06, A08, account checks. This row does not authorize a change in security. | Renzo, a security review and a change in the identity contract | [A06](inventory.md#a06) [A08](inventory.md#a08) |

### Provisional legal content

These texts show where the information goes. They are not a policy and need a legal review.

| ID | Decision | Class | What the drawing does | What is missing | Frames |
| --- | --- | --- | --- | --- | --- |
| <a id="d18"></a>D18 | What remains after deletion | Open | Retention, comments on other posts, WCA link and backups. The text does not promise that every copy disappears on day 30. | Legal and technical review | [S13](inventory.md#s13) [S62](inventory.md#s62) |
| <a id="d25"></a>D25 | Terms, privacy and data texts | Open | All legal texts are placeholders. | Legal review | [O01](inventory.md#o01) [O02](inventory.md#o02) [O06](inventory.md#o06) [O09](inventory.md#o09) [U07](inventory.md#u07) [U08](inventory.md#u08) [U09](inventory.md#u09) |

### Where the drawing and the current service differ

| Topic | Drawing | Service today |
| --- | --- | --- |
| Video size | Up to 500 MB, a product target | 32 MiB |
| Video length | Up to 10 minutes | 10 minutes |
| New profile | Private | Public |
| Age | Accepted signal or date of birth, then a check only when needed | One confirmation, `ageConfirmed` |
| New member with Google | Straight to the date or the profile when no check is left | Sign-up code for every new identity |
| Apple | Same buttons as Google | No contract |
| Deletion in progress, pending guardian | Checked after sign-in, with their own frames | No such account state |
| Reduced motion | System, or always reduced | System only |
| Messages, communities, guardian link | Full flow | No contract |

### The 60 questions of R0

The first version listed 60 frames in one table. Each one now points to its decision. Deferred frames point to the decision that moved them out of the MVP.

| Frame | Decision and class |
| --- | --- |
| [N11](inventory.md#n11) Nova versão disponível | [D47](#d47) technical dependency |
| [O01](inventory.md#o01) Data de nascimento | [D01](#d01) founder decision, [D03](#d03) open, [D25](#d25) open, [D51](#d51) founder decision |
| [O03](inventory.md#o03) Seus interesses | [D27](#d27) technical dependency, [D51](#d51) founder decision |
| O04 | Removed in R2. The choice of audience is part of O02 |
| [O06](inventory.md#o06) Conta indisponível nesta idade | [D01](#d01) founder decision, [D06](#d06) proposal, [D25](#d25) open |
| [S04](inventory.md#s04) Trocar e-mail | [D28](#d28) technical dependency |
| [S10](inventory.md#s10) Sessões abertas | [D29](#d29) technical dependency |
| [S13](inventory.md#s13) Excluir conta | [D16](#d16) founder decision, [D17](#d17) proposal, [D18](#d18) open |
| [S14](inventory.md#s14) Confirmar exclusão | [D16](#d16) founder decision, [D17](#d17) proposal |
| [S15](inventory.md#s15) Exclusão agendada | [D16](#d16) founder decision, [D17](#d17) proposal |
| [S16](inventory.md#s16) Conta suspensa | [D30](#d30) open, [D56](#d56) technical dependency |
| [S19](inventory.md#s19) Tornar o perfil privado | [D08](#d08) proposal |
| [S20](inventory.md#s20) Treinos e estatísticas | [D09](#d09) proposal |
| [S22](inventory.md#s22) Quem pode mandar solicitação | [D21](#d21) founder decision, [D22](#d22) proposal |
| [S28](inventory.md#s28) Movimento e acessibilidade | [D31](#d31) proposal |
| [S30](inventory.md#s30) Timer e modalidades | [D32](#d32) technical dependency |
| [S31](inventory.md#s31) Modalidade preferida | [D33](#d33) technical dependency |
| [S42](inventory.md#s42) Aprendizado e progresso | [D34](#d34) open |
| [S45](inventory.md#s45) Notificações | [D35](#d35) open |
| [H17](inventory.md#h17) Opções do comentário | [D36](#d36) technical dependency |
| [C04](inventory.md#c04) Adicionar foto | [D37](#d37) technical dependency |
| [C05](inventory.md#c05) Adicionar vídeo | [D19](#d19) founder decision, [D20](#d20) open |
| [P05](inventory.md#p05) Meu perfil · Conquistas | [D38](#d38) open |
| [P14](inventory.md#p14) Editar perfil | [D26](#d26) technical dependency |
| [P15](inventory.md#p15) Trocar foto | [D26](#d26) technical dependency |
| [K02](inventory.md#k02) Comunidade, antes de entrar | [D49](#d49) proposal, [D15](#d15) technical dependency |
| [K03](inventory.md#k03) Comunidade, como membro | [D49](#d49) proposal, [D15](#d15) technical dependency |
| [K04](inventory.md#k04) Sobre a comunidade | [D11](#d11) founder decision, [D49](#d49) proposal, [D50](#d50) proposal |
| [K07](inventory.md#k07) Pedido para entrar | [D11](#d11) founder decision |
| [K08](inventory.md#k08) Criar comunidade | [D11](#d11) founder decision, [D49](#d49) proposal, [D50](#d50) proposal, [D54](#d54) proposal |
| [I04](inventory.md#i04) Mensagens | [D21](#d21) founder decision, [D24](#d24) technical dependency |
| [I16](inventory.md#i16) Muitas solicitações enviadas | [D23](#d23) open |
| [I17](inventory.md#i17) Contato com conta protegida | [D04](#d04) proposal, [D05](#d05) open |
| [R01](inventory.md#r01) Motivo da denúncia | [D39](#d39) open, [D13](#d13) open |
| [M01](inventory.md#m01) Fila de moderação | [D13](#d13) open |
| [M02](inventory.md#m02) Analisar um caso | [D13](#d13) open |
| [M03](inventory.md#m03) Decidir o caso | [D13](#d13) open |
| [M04](inventory.md#m04) Caso fechado | [D13](#d13) open |
| [M05](inventory.md#m05) Fila vazia | [D13](#d13) open |
| [M06](inventory.md#m06) Decisão sobre meu conteúdo | [D13](#d13) open, [D14](#d14) proposal |
| [M07](inventory.md#m07) Minhas denúncias | [D13](#d13) open |
| [M08](inventory.md#m08) Contestar decisão | [D14](#d14) proposal |
| [T02](inventory.md#t02) Escolher modalidade | [D33](#d33) technical dependency |
| [T23](inventory.md#t23) Repetir um embaralhamento | [D40](#d40) proposal |
| [T31](inventory.md#t31) Modalidade vendada | [D41](#d41) proposal |
| [Q03](inventory.md#q03) Opções da sessão | [D42](#d42) technical dependency |
| [Q04](inventory.md#q04) Renomear sessão | [D42](#d42) technical dependency |
| [Q05](inventory.md#q05) Apagar sessão | [D42](#d42) technical dependency |
| [D15](inventory.md#d15) Restaurar backup | [D43](#d43) proposal |
| [L17](inventory.md#l17) Revisão do dia | [D44](#d44) open |
| [L27](inventory.md#l27) Vídeos recomendados | [D45](#d45) open |
| [BAD1](inventory.md#bad1) Todas as conquistas | [D38](#d38) open |
| [BAD2](inventory.md#bad2) Detalhes da conquista | [D38](#d38) open |
| [BAD3](inventory.md#bad3) Nova conquista | [D38](#d38) open |
| [BAD4](inventory.md#bad4) Conquista em andamento | [D34](#d34) open |
| [U02](inventory.md#u02) Falar com o suporte | [D46](#d46) open |
| [U07](inventory.md#u07) Termos de Uso | [D25](#d25) open |
| [U08](inventory.md#u08) Política de Privacidade | [D25](#d25) open |
| [U09](inventory.md#u09) Pedir meus dados | [D25](#d25) open |
| [U10](inventory.md#u10) Segurança | [D48](#d48) open |

### References for the age rules

- [Instagram, minimum age and teen protections](https://about.fb.com/br/news/2026/05/novas-medidas-para-garantir-que-adolescentes-tenham-experiencias-adequadas-a-faixa-etaria/), used as a product reference.
- [Law 15.211 of 2025](https://www.planalto.gov.br/ccivil_03/_ato2023-2026/2025/lei/l15211.htm), articles 7, 16 and 24, for the legal review. This atlas does not interpret the law.

## What was measured

These values come from node sizes in the file or from exported pixels.

| Check | Result |
| --- | --- |
| Touch areas | The four areas from R0 now reach the minimum of 44 × 44 px: notice action 44 × 44, toast action 61 × 44, “Responder” 68 × 44, audience selector 186 × 44. The V-TQ panels draw the real rectangle over each one. Icons kept their size. With text at 200%, the three targets of the bottom bar are 141 × 81, 92 × 81 and 141 × 81 px, all above the 34 px of the system |
| Contrast over covers | Lowest text value 8.1:1 (video time in full screen, busy cover), target 4.5:1. Lowest control value 6.6:1 (feed progress bar, busy cover), target 3:1. Badges, thumbnail times and feed durations: 8.7:1. Captions: 13.9:1. Full screen icons: 11.8:1. Measured pixel by pixel on the bright, dark and busy covers, in light and dark, over 150 texts and controls (panels V-CPa and V-CPb). Measured in R1 and not repeated in R2 or R2.1: the exported panels are byte-identical |
| Active tab line | `#A86B00` on white has 4.4:1, against 1.7:1 in R0. In dark, `#FFBE17` has 11.3:1. The active tab also changes weight and color, and the active item of the bottom navigation changes icon color and weight |
| Text and background pairs | The OpenPencil contrast rule found no failure on any page |
| Navigation labels | 12 px fits at 320 and 390 px in Portuguese and English, light and dark. V-NAV shows both sizes side by side. At 200% each label is drawn at 24 px without a cut, at both widths. At 135% the five labels fit at 390 px, and at 320 px the compact bar takes over (V-2Xc and V-2Xd) |
| Saved file | Closed, reopened from disk and compared: all 993 frames and 235 panels of the index are there, with no empty frames. The overlap analysis flags only items that cross their box on purpose: the avatar over the cover, the last point of a chart, map connectors, icon strokes, a touch area inside its card, and lines that wrap or scroll |

## What was only checked by eye

| Check | Frames | Result |
| --- | --- | --- |
| Keyboard open | 6, light and dark | Sign-in, composer, messages, comments, search and settings keep the field and its main action above the keyboard |
| Visible focus | 5 controls | 2 px outline with a 2 px gap |
| Landscape | 10 | 844 × 390 with 50 px on each side and 24 px at the bottom. The main action moves to a side column |
| Text at 200% | 16 | Buttons, titles and chips break into lines and screens scroll. The bottom bar no longer limits its labels |
| Text 35% larger | 8 | No cut text |
| 320 px | 15 | No text runs off the screen |
| Sign-up without the date | 2, light | No step count and no way back to a screen that was not shown |
| English | 17 | Every label fits. Posts written by members stay in their own language |
| Reduced motion | 4 | The cube is still and each lesson step shows before and after |
| Safe areas | 5 | 47 px at the top and 34 px at the bottom stay free |
| Desktop, 1280 px | 10 | Side navigation from 1024 px, two-column messages and centered dialogs |

## Not covered, or covered only in part

- **Real devices.** Every check runs on the drawing. Keyboard height, safe areas and text scaling still need a test on iOS and Android.
- **Prototype links.** OpenPencil 0.18 has no frame-to-frame links. Connections are arrows on the map page and the entry and exit columns of the inventory.
- **Motion.** Frames are still. Durations and curves stay in the motion system, and each animated state names its rule in the inventory.
- **Emoji.** Reactions use vector drawings, because the editor turns system emoji into cropped bitmaps. The app uses the system emoji.
- **Covers.** Contrast was measured on three synthetic covers. A member's video can have other colors, but the panels behind text bound the result: on pure white they keep the same minimum as the light cover.
- **Size checks.** They cover the most demanding screens of each family, not every frame.
- **Install flow.** Installation, push and splash assets of a PWA are left out as asked.


## Acceptance IDs

| ID | Frames |
| --- | --- |
| AUTH-01 | [A01](inventory.md#a01) [A12](inventory.md#a12) [A13](inventory.md#a13) [O01](inventory.md#o01) [O02](inventory.md#o02) [O08](inventory.md#o08) [O09](inventory.md#o09) |
| AUTH-02 | [A04](inventory.md#a04) [A06](inventory.md#a06) [A07](inventory.md#a07) [A08](inventory.md#a08) |
| AUTH-03 | [A08](inventory.md#a08) [A09](inventory.md#a09) [A10](inventory.md#a10) |
| AUTH-04 | [A01](inventory.md#a01) [A18](inventory.md#a18) [A19](inventory.md#a19) [A20](inventory.md#a20) [S06](inventory.md#s06) [S08](inventory.md#s08) [S09](inventory.md#s09) |
| AUTH-05 | [A07](inventory.md#a07) [A14](inventory.md#a14) [A15](inventory.md#a15) [A16](inventory.md#a16) [A17](inventory.md#a17) [S05](inventory.md#s05) [S16](inventory.md#s16) [T32](inventory.md#t32) |
| AUTH-06 | [N03](inventory.md#n03) [A02](inventory.md#a02) |
| AUTH-07 | [N04](inventory.md#n04) [S10](inventory.md#s10) [S11](inventory.md#s11) [S51](inventory.md#s51) |
| AUTH-08 | [N04](inventory.md#n04) [N05](inventory.md#n05) [N06](inventory.md#n06) [S39](inventory.md#s39) [S41](inventory.md#s41) [S52](inventory.md#s52) |
| AUTH-09 | [A05](inventory.md#a05) |
| PROFILE-01 | [O02](inventory.md#o02) [O07](inventory.md#o07) |
| PROFILE-02 | [S56](inventory.md#s56) [P06](inventory.md#p06) [P07](inventory.md#p07) [P08](inventory.md#p08) [P11](inventory.md#p11) [P22](inventory.md#p22) [P25](inventory.md#p25) |
| PROFILE-03 | [P08](inventory.md#p08) [P09](inventory.md#p09) |
| PROFILE-04 | [S54](inventory.md#s54) [H13](inventory.md#h13) [H26](inventory.md#h26) [P09](inventory.md#p09) [P10](inventory.md#p10) [P12](inventory.md#p12) |
| PROFILE-05 | [N08](inventory.md#n08) [O02](inventory.md#o02) [S17](inventory.md#s17) [S18](inventory.md#s18) [S19](inventory.md#s19) [S20](inventory.md#s20) [S21](inventory.md#s21) [O11](inventory.md#o11) [O12](inventory.md#o12) [O15](inventory.md#o15) [S53](inventory.md#s53) [S55](inventory.md#s55) [P03](inventory.md#p03) [P07](inventory.md#p07) [P16](inventory.md#p16) [E03](inventory.md#e03) [P21](inventory.md#p21) [P22](inventory.md#p22) [P23](inventory.md#p23) [P24](inventory.md#p24) [P25](inventory.md#p25) |
| PROFILE-06 | [N03](inventory.md#n03) [H15](inventory.md#h15) |
| TIMER-01 | [N05](inventory.md#n05) [N06](inventory.md#n06) [S39](inventory.md#s39) [S40](inventory.md#s40) [S41](inventory.md#s41) [T01](inventory.md#t01) [T02](inventory.md#t02) [T03](inventory.md#t03) [T04](inventory.md#t04) [T05](inventory.md#t05) [T07](inventory.md#t07) [T23](inventory.md#t23) [Q01](inventory.md#q01) |
| TIMER-02 | [S30](inventory.md#s30) [S34](inventory.md#s34) [T08](inventory.md#t08) [T09](inventory.md#t09) [T10](inventory.md#t10) [T11](inventory.md#t11) [T12](inventory.md#t12) [T13](inventory.md#t13) [T14](inventory.md#t14) [T15](inventory.md#t15) [T16](inventory.md#t16) [T20](inventory.md#t20) [T35](inventory.md#t35) [T37](inventory.md#t37) |
| TIMER-03 | [S30](inventory.md#s30) [T16](inventory.md#t16) [T17](inventory.md#t17) [T18](inventory.md#t18) [T21](inventory.md#t21) [T22](inventory.md#t22) [T24](inventory.md#t24) [T25](inventory.md#t25) [T27](inventory.md#t27) [T28](inventory.md#t28) [Q02](inventory.md#q02) |
| TIMER-04 | [G01](inventory.md#g01) [G02](inventory.md#g02) [G03](inventory.md#g03) [G04](inventory.md#g04) [G05](inventory.md#g05) [G06](inventory.md#g06) [G08](inventory.md#g08) |
| TIMER-05 | [S35](inventory.md#s35) [T19](inventory.md#t19) [T20](inventory.md#t20) [T28](inventory.md#t28) [T33](inventory.md#t33) [D16](inventory.md#d16) [Y01](inventory.md#y01) [Y02](inventory.md#y02) [Y03](inventory.md#y03) [Y04](inventory.md#y04) [Y05](inventory.md#y05) [Y06](inventory.md#y06) [Y07](inventory.md#y07) [Y08](inventory.md#y08) |
| TIMER-06 | [D01](inventory.md#d01) [D02](inventory.md#d02) [D03](inventory.md#d03) [D04](inventory.md#d04) [D05](inventory.md#d05) [D06](inventory.md#d06) [D07](inventory.md#d07) [D08](inventory.md#d08) [D09](inventory.md#d09) [D10](inventory.md#d10) [D11](inventory.md#d11) [D12](inventory.md#d12) [D13](inventory.md#d13) [D14](inventory.md#d14) [D15](inventory.md#d15) |
| TIMER-07 | [S36](inventory.md#s36) [S52](inventory.md#s52) [T29](inventory.md#t29) [T30](inventory.md#t30) [T31](inventory.md#t31) [G07](inventory.md#g07) |
| TIMER-08 | [S35](inventory.md#s35) [T32](inventory.md#t32) [D13](inventory.md#d13) [Y09](inventory.md#y09) |
| SOCIAL-01 | [C09](inventory.md#c09) [C11](inventory.md#c11) [C18](inventory.md#c18) [C19](inventory.md#c19) [C20](inventory.md#c20) [C22](inventory.md#c22) [C28](inventory.md#c28) [C29](inventory.md#c29) [C30](inventory.md#c30) [C35](inventory.md#c35) |
| SOCIAL-02 | [C01](inventory.md#c01) [C05](inventory.md#c05) [C06](inventory.md#c06) [C07](inventory.md#c07) [C08](inventory.md#c08) [C10](inventory.md#c10) [C13](inventory.md#c13) [C23](inventory.md#c23) [C27](inventory.md#c27) [C28](inventory.md#c28) [C29](inventory.md#c29) [C30](inventory.md#c30) [C31](inventory.md#c31) [C32](inventory.md#c32) [C33](inventory.md#c33) [C34](inventory.md#c34) [C35](inventory.md#c35) |
| SOCIAL-03 | [S57](inventory.md#s57) [H10](inventory.md#h10) [H27](inventory.md#h27) [C11](inventory.md#c11) [C12](inventory.md#c12) [C13](inventory.md#c13) [C14](inventory.md#c14) [C15](inventory.md#c15) [C16](inventory.md#c16) [C17](inventory.md#c17) [C24](inventory.md#c24) [C34](inventory.md#c34) |
| SOCIAL-04 | [S64](inventory.md#s64) [H14](inventory.md#h14) [H15](inventory.md#h15) [H16](inventory.md#h16) [H25](inventory.md#h25) [H29](inventory.md#h29) |
| SOCIAL-05 | [N08](inventory.md#n08) [H01](inventory.md#h01) [H02](inventory.md#h02) [H25](inventory.md#h25) [H26](inventory.md#h26) [P12](inventory.md#p12) [E04](inventory.md#e04) [E08](inventory.md#e08) [I01](inventory.md#i01) |
| SOCIAL-06 | [S22](inventory.md#s22) [S25](inventory.md#s25) [S55](inventory.md#s55) [P18](inventory.md#p18) [I04](inventory.md#i04) [I05](inventory.md#i05) [I06](inventory.md#i06) [I07](inventory.md#i07) [I11](inventory.md#i11) [I12](inventory.md#i12) [I14](inventory.md#i14) [I17](inventory.md#i17) [R02](inventory.md#r02) [R04](inventory.md#r04) [K31](inventory.md#k31) [I18](inventory.md#i18) [I19](inventory.md#i19) [I20](inventory.md#i20) [I21](inventory.md#i21) [I23](inventory.md#i23) [M02](inventory.md#m02) |
| SOCIAL-07 | [R01](inventory.md#r01) [R02](inventory.md#r02) [R03](inventory.md#r03) [M07](inventory.md#m07) [M01](inventory.md#m01) [M02](inventory.md#m02) [M03](inventory.md#m03) [M04](inventory.md#m04) [M14](inventory.md#m14) |
| LEARN-01 | [H10](inventory.md#h10) [L01](inventory.md#l01) [L02](inventory.md#l02) [L03](inventory.md#l03) [L04](inventory.md#l04) [L05](inventory.md#l05) [L06](inventory.md#l06) [L07](inventory.md#l07) [L11](inventory.md#l11) [L12](inventory.md#l12) [L13](inventory.md#l13) [L25](inventory.md#l25) |
| LEARN-02 | [L03](inventory.md#l03) [L07](inventory.md#l07) [L08](inventory.md#l08) [L09](inventory.md#l09) [L22](inventory.md#l22) |
| LEARN-03 | [L08](inventory.md#l08) [L10](inventory.md#l10) [L23](inventory.md#l23) [L26](inventory.md#l26) |
| LEARN-04 | [N01](inventory.md#n01) [S28](inventory.md#s28) [L11](inventory.md#l11) [L14](inventory.md#l14) [L15](inventory.md#l15) [L16](inventory.md#l16) [L18](inventory.md#l18) |
| LEARN-05 | [L05](inventory.md#l05) [L16](inventory.md#l16) [L17](inventory.md#l17) [L19](inventory.md#l19) [L20](inventory.md#l20) [L24](inventory.md#l24) |
| LEARN-06 | [H26](inventory.md#h26) [L07](inventory.md#l07) [L21](inventory.md#l21) |
| WCA-01 | [W01](inventory.md#w01) [W02](inventory.md#w02) [W03](inventory.md#w03) [W04](inventory.md#w04) [W07](inventory.md#w07) [W08](inventory.md#w08) [W10](inventory.md#w10) [W22](inventory.md#w22) |
| WCA-02 | [P04](inventory.md#p04) [W04](inventory.md#w04) [W05](inventory.md#w05) [W06](inventory.md#w06) [W08](inventory.md#w08) [W11](inventory.md#w11) |
| WCA-03 | [W14](inventory.md#w14) [W15](inventory.md#w15) [W16](inventory.md#w16) [W21](inventory.md#w21) |
| WCA-04 | [P04](inventory.md#p04) [W11](inventory.md#w11) [W12](inventory.md#w12) [W13](inventory.md#w13) [W19](inventory.md#w19) [W20](inventory.md#w20) |
| WCA-05 | [W09](inventory.md#w09) [W12](inventory.md#w12) [W22](inventory.md#w22) |
| WCA-06 | [W17](inventory.md#w17) [W18](inventory.md#w18) |
| WCA-07 | [W19](inventory.md#w19) |
