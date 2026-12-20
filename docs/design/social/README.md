# Social experience · Design reference

**Status · [Accepted design reference](../../harness/reviews/social-motion.md). All ten open questions were answered on 2026-12-20; see [decisions](decisions.md#founder-answers--2026-12-20).** This package explores and specifies the social experience that BE4 and WEB4 will implement. It does not change production code, the approved [Studio screens](../studio/README.md), the [design system file](../system/README.md) or the delivery board. Product rules still come from the [PRD](../../product/prd.md), the [social spec](../../../specs/social/README.md) and the [profile spec](../../../specs/profiles/README.md).

UI copy is Brazilian Portuguese. Everything else in this folder is English.

## Contents

| File or folder | What it holds |
| --- | --- |
| `CubeCore-Social.fig` | Editable OpenPencil document with the six pages below |
| [research.md](research.md) | Reference products, the two design-skill repositories and the principles taken from them |
| [decisions.md](decisions.md) | Recommended directions, rationale, proposals that change accepted rules and open questions |
| [components.md](components.md) | Component inventory, variants and states |
| [interactions.md](interactions.md) | Motion, gestures, video playback, accessibility and responsive behavior |
| [implementation.md](implementation.md) | Data needed per screen, backend dependencies, WEB4 acceptance criteria and the MVP split |
| [explorations/](explorations) | Alternatives compared side by side with pros and cons |
| [light/](light) and [dark/](dark) | 35 screens of the recommended direction in each theme, 780 × 1688 (2×) |
| [flows/](flows) | Timer to post flow, alternate states and navigation architecture |
| [components/](components) | One board per component set, light master and dark instances |
| [source/](source) | The scripts that generate every page of the OpenPencil document |
| [Handoff](../../harness/design-social.md) | What BE4 and WEB4 executors need, in packet form |

## Document pages

| Page | Content |
| --- | --- |
| 00 · Capa | Cover, page index, principles and provenance legend |
| 01 · Explorações | Feed A/B/C, solve post S-A/S-B and composer K-A/K-B |
| 02 · Componentes | 15 component sets with variants. Light masters and dark instances bound to the `Three faces` variables |
| 03 · Light | 35 screens |
| 04 · Dark | The same 35 screens rendered in the `Dark` mode of `Three faces` |
| 05 · Fluxos e navegação | Ten-step Timer to post flow, five alternate states and the navigation map |

![Cover](cover.png)

## Recommendation in one paragraph

Keep the approved feed anatomy and evolve it (**Feed C · Equilíbrio**): author, media inside the 20 px gutters, a result strip below the media (**S-A**), caption, hashtags and actions. Publish through **one composer (K-A)** that holds text, media and a linked solve, with details in sheets and a mandatory preview only when a solve is linked. Keep the five-item bottom bar (Início, Explorar, Timer, Aprender, Perfil). Put Criar, Notificações and Mensagens in the Home header. Never publish from the Timer without a draft, a preview and a tap on **Publicar**.

## Screen index

| Area | Screens |
| --- | --- |
| Feed | [01 Seguindo](light/01-feed-seguindo.png) · [02 Para você](light/02-feed-para-voce.png) · [03 Vídeo em reprodução](light/03-feed-video.png) · [04 Carregando](light/04-feed-carregando.png) · [05 Seguindo vazio](light/05-feed-vazio.png) · [06 Sem conexão](light/06-feed-erro.png) |
| Post and interactions | [07 Detalhes e comentários](light/07-post-detalhe.png) · [08 Detalhes da resolução](light/08-detalhes-resolucao.png) · [09 Reações](light/09-reacoes.png) · [10 Compartilhar](light/10-compartilhar.png) · [11 Indisponível](light/11-indisponivel.png) |
| Composer | [12 Composer](light/12-composer.png) · [13 Vincular resolução](light/13-vincular-resolucao.png) · [14 Descartar](light/14-descartar.png) · [15 Rascunhos](light/15-rascunhos.png) · [23 Prévia do post](light/23-previa-post.png) |
| Profile | [16 Próprio](light/16-perfil-proprio.png) · [17 Outro membro](light/17-perfil-outro.png) · [18 Privado e pendente](light/18-perfil-privado-pendente.png) · [19 Seguidores](light/19-seguidores.png) · [20 Remover seguidor](light/20-remover-seguidor.png) · [21 Salvos](light/21-salvos.png) · [22 Notificações](light/22-notificacoes.png) |
| Timer to post | [F01](light/F01-timer-resultado.png) · [F02](light/F02-rascunho.png) · [F03](light/F03-adicionar-video.png) · [F04](light/F04-enviando.png) · [F05](light/F05-o-que-compartilhar.png) · [F06](light/F06-audiencia.png) · [F07](light/F07-previa.png) · [F08 vídeo processando](light/F08-video-processando.png) · [F09](light/F09-publicado.png) · [F10 offline](light/F10-offline.png) · [F11 falha](light/F11-falha-envio.png) · [F12 sem vídeo](light/F12-sem-video.png) |

Each light file has a dark twin with the same name in [dark/](dark).

## How it was made

The document was built directly in OpenPencil 0.18 through its local MCP server. Screens are auto-layout frames with editable text, named layers and colors bound to a `Three faces` variable collection whose values come from the [frontend standard](../studio/frontend.md) and [tokens.json](../system/tokens.json). Dark screens use the same layers with `mode=Dark`. Component sets are real OpenPencil components with variant properties. Artwork reuses `turn.png`, `sune.png`, the avatar and banner art from the Studio. Exports were checked one by one and corrected for clipping, overlap and contrast. PNGs are quantized to 256 colors to keep the repository small.

## Editable source

The [source scripts](source/README.md) regenerate the whole document in a running OpenPencil, so the design is never only in a screenshot.
