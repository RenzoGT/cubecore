# Components

The OpenPencil page **02 · Componentes** holds 15 component sets under `Social/`. Each board shows the light master and dark instances of every variant ([boards](components)). All fills, strokes and text colors are bound to the `Three faces` variable collection, so the same component renders in both modes.

These are design components. WEB4 should map them onto the existing `packages/ui` components where one exists (Badge, Button, Notice, Progress, Dialog, Navigation and Post in the [design system](../system/README.md)) and add only what is missing.

## Tokens used

Values come from the [frontend standard](../studio/frontend.md) and [tokens.json](../system/tokens.json). Three tokens were added to the working collection for social states. They are design proposals and should enter `tokens.json` only through the normal review.

| Token | Light | Dark | Use |
| --- | --- | --- | --- |
| `heart` | `#E0482A` | `#FF7A5C` | Filled heart after a like |
| `sheet` | `#FFFFFF` | `#132130` | Bottom sheets and the reaction picker, one step above `surface` in dark |
| `toastAction` | `#FFD570` | `#00699D` | Action text inside the inverted toast |

## Inventory

| Set | Variants | Notes |
| --- | --- | --- |
| [Origem do tempo](components/01-time-source.png) | Timer · Manual · WCA oficial | Timer uses `tint`, Manual `raised`, WCA `successSurface`. Only an imported, dated WCA result may use the WCA variant |
| [Marcadores do post](components/02-post-markers.png) | Recorde pessoal · Penalidade +2 · DNF · Pede feedback · Selo Solve | The Solve badge lives only on a ready video, top left, on a fixed dark glass so it reads over any frame |
| [Faixa de resultado](components/03-result-strip.png) | Timer com recorde · Com penalidade · Manual · WCA oficial | 30 px tabular time with a 17 px `s`, then penalty, source and PB. Wraps chips to a second line below 340 px |
| [Vídeo do post](components/04-post-video.png) | Pausado · Reproduzindo sem som · Reproduzindo com som · Processando | 350 × 238, radius 20, bottom gradient for the duration and sound controls, 3 px yellow progress |
| [Ações do post](components/05-post-actions.png) | Padrão · Curtido · Com reação · Salvo | 44 px row. Reaction, comment and share on the left, save on the right |
| [Seletor de reações](components/06-reaction-picker.png) | Fogo · Nenhuma | 48 px cells, the current reaction on `tint`, label bubble above the finger |
| [Botão seguir](components/07-follow-button.png) | Seguir · Seguir de volta · Solicitado · Seguindo | 34 px high. `Seguir` is primary; `Solicitado` and `Seguindo` are secondary and open a confirmation only when undoing removes access |
| [Abas do feed](components/08-feed-tabs.png) | Seguindo · Para você | Centered pair with the yellow `tabMark` under the active tab |
| [Barra de navegação](components/09-bottom-nav.png) | Início · Timer · Perfil (and the other two) | Active item uses `link` in light and `navMark` in dark plus a top mark, so state never relies on color alone |
| [Requisitos do selo Solve](components/10-solve-requirements.png) | Falta · Enviando · Com falha · Pronto | Modalidade, Tempo and Vídeo with icons for done, waiting and error, plus the badge status text |
| [Envio de vídeo](components/11-video-upload.png) | Enviando · Falha · Pronto | Upload cancels with the corner button. Failure offers **Tentar de novo** and **Remover** |
| [Comentário](components/12-comment.png) | Comentário · Resposta | Replies indent 46 px with a 28 px avatar. Like on the right with its count |
| [Escolha de campo](components/13-field-choice.png) | Travado · Marcado · Desmarcado · Rádio | Locked rows show the value and a lock. Radio rows are used for the audience |
| [Avisos e toast](components/14-notices-toast.png) | Informação · Neutro · Erro · Toast | Notices sit in content; the toast floats above the bottom bar for 4 s with one action |
| [Esqueleto](components/15-skeleton.png) | Post | Mirrors the real post: avatar, two lines, media, chips, caption |

## Composite patterns

These are assembled from the sets above and appear on the screen pages.

| Pattern | Screens | Anatomy |
| --- | --- | --- |
| Post | 01, 02, 03, 07 | Author row (44 px avatar, name, meta, more) → media or attachment → result strip → feedback chip → caption (3 lines, then "mais") → hashtags → actions |
| Time card | F12 | `raised` block with event and source label, 44 px time, chosen fields. Used when there is no video |
| Lesson attachment | 02 | Sune art, case label, title, "Lição revisada", chevron |
| Composer header | 12, F02 | Close, title, "Rascunho privado" subtitle, author with an audience pill |
| Linked solve card | F02, F04 | Event, source and date label, time, PB chip, remove button, then video slot or upload |
| Bottom action bar | F02 to F07, 12 | Fixed 112 px bar with one primary button and a status line such as "Rascunho salvo neste dispositivo" |
| Sheet | F03, F05, F06, 08, 10, 13, 14 | Grabber, title, close, content, one primary action. Dims the screen with `scrim` |
| Profile header | 16, 17, 18 | Cover art, large avatar, name, handle, bio, counts, WCA chip, favorite events, follow or edit button |
| Record pair | 16 | "Melhor no treino" (Timer) and "Oficial WCA" side by side, never merged |
| Notification row | 22 | Avatar, rich sentence, relative time, optional thumbnail or button |

## States checklist

Every component that loads, fails or changes ownership has the states below somewhere in the document.

| State | Where |
| --- | --- |
| Loading | 04 skeleton, F04 upload, F08 processing in the draft |
| Empty | 05 Following empty, 18 private profile, 21 saved with an unavailable item |
| Error | 06 feed offline, F11 upload failure, 11 unavailable post |
| Offline | 06, F10 |
| Pending | 18 follow requested, F08 waiting for the video, 19 follow requests |
| Disabled | F10 **Aguardando conexão** |
| Selected | 09 reaction, 05 actions saved, F05 checks, F06 radio |
| Destructive | 14 discard, 20 remove follower |
