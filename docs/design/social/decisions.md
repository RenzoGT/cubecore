# Decisions

**Status · Proposal.** Nothing here is accepted until the founder reviews it. Decided product rules are listed first so the proposals can be checked against them.

## Decided rules this design respects

| Rule | How the design keeps it |
| --- | --- |
| Login is mandatory | Every screen assumes a signed-in member. Shared links resume after login and recheck access ([PROFILE-06](../../../specs/profiles/README.md)) |
| Everything is a post | Text, media, lesson and solve posts share one anatomy and one composer |
| Solve badge needs video, event and result | The badge sits on the video only when all three exist and the video is ready. A DNF counts as a result. The composer shows the three requirements ([F02](light/F02-rascunho.png)) |
| Publishing a solve is always explicit | The Timer offers **Compartilhar tempo** only. A linked solve always passes through **Revisar post**, a preview and **Publicar** |
| Training data is private by default | Optional fields start unchecked. Notes, other attempts and session history are not selectable ([F05](light/F05-o-que-compartilhar.png)) |
| Times use a decimal point (UI-01) | `8.42`, `11.02`, `1:02.34` everywhere, including notifications |
| Full-screen focus from inspection (UI-02) | Untouched. The flow begins after the solve, on the result screen |
| Avoid generic selects (UI-04) | Audience uses two radio rows, fields use check rows, the follower list uses a search field. No dropdown appears |
| Reduced motion | Every animation has a reduced variant in [interactions](interactions.md#reduced-motion) |
| Visual identity | Three faces palette, Inter, original logo, Studio art, centered Seguindo and Para você |
| WCA is the source of official data | Only imported WCA results show the green **WCA oficial** source. Video and Timer never imply validation |
| The member controls what is shared | Per-post field selection, preview summary of shared and private fields |

## Recommended directions

### Feed · C Equilíbrio

Three directions were drawn on the same timeline ([board](explorations/feed-directions.png)).

| | A · Mídia em destaque | B · Atividade em destaque | **C · Equilíbrio** |
| --- | --- | --- | --- |
| Idea | Full-bleed 4:5 video, time over the image | Result first, small video thumbnail | Approved anatomy, media in gutters, result strip below |
| Posts per screen | 1.2 | 2.4 | 1.6 |
| Strength | Impact, discovery | Density, works without video | Consistency across post types, guaranteed contrast |
| Weakness | Text and lessons look secondary; contrast depends on the frame | Video becomes a detail; reads like a spreadsheet | Less impact than A, scrolls more than B |
| Future use | Immersive video mode | Compact list in the profile's Treino tab | **MVP feed** |

C keeps the founder-approved feed and only adds what the social scope needs: feedback chip, penalties and reactions. Upload and processing states stay in the private draft.

### Solve post · S-A Faixa de resultado

The time, source and PB sit in a strip below the video ([board](explorations/solve-post-directions.png)). S-B places them over the video like a broadcast lower third. S-A wins because its contrast never depends on the video frame, a penalty fits without abbreviation, and the same strip works for a time card without video. S-B is kept for a future full-screen player.

Details are on demand: tapping the result strip or the **Solve** badge opens the [resolution details sheet](light/08-detalhes-resolucao.png). It separates three facts: how the time was recorded (Timer or Manual), what the video shows, and whether an official WCA result exists. It also shows the shared scramble and offers **Treinar com este scramble**.

### Composer · K-A Composer único

One composer holds text, media, a linked solve and a lesson attachment ([board](explorations/composer-directions.png)). Choices open in sheets over the draft: what to share, who can see, add video. K-B, a four-step wizard, was rejected because it is slow for frequent posters and cannot serve text posts without a second composer. Its guidance survives as copy inside K-A.

- Every new post, including text and media, shows **Revisar post**, then a preview with the final audience, **Publicar** and **Voltar e editar** ([23](light/23-previa-post.png), [F07](light/F07-previa.png)). This follows the [architecture](../../architecture/overview.md) rule that a new post needs its own preview.
- Closing with changes opens [Salvar este rascunho?](light/14-descartar.png) with Save as the primary action. Discard is secondary and destructive.
- Drafts are listed in [Rascunhos](light/15-rascunhos.png), with upload failures and offline drafts flagged.

### Navigation

Keep the five-item bottom bar from the approved Studio: Início, Explorar, Timer, Aprender, Perfil ([map](flows/navigation.png)).

| Destination or action | Where it lives | Why |
| --- | --- | --- |
| Criar | `+` in the Home header, **Compartilhar tempo** in the Timer, share actions in lessons | Creating is a task, not a place. Entry points sit next to their context |
| Notificações | Bell in the Home header with an orange dot | Matches the approved header and the PRD's direct access requirement |
| Mensagens | Inbox icon in the Home header | The approved header has `+` and bell only. The PRD asks for direct inbox access. **Founder decision:** show it in the frontend now and connect it when messaging (B4 in the roadmap) ships |
| Buscar | Inside Explorar | Search is discovery |
| Salvos | Bookmark tab in the own profile | Private, low frequency |
| Configurações | Gear in the own profile header | Low frequency |
| Desktop | Sidebar with the PRD list: Início, Explorar, Timer, Desempenho, Aprender, Competições, Rankings, Notificações, Perfil, Criar, plus inbox | Same hierarchy, more room |

Pushed screens with a persistent text field, such as post details, hide the bottom bar so the comment field sits on the keyboard.

## Interaction decisions

- **Reactions** · Tap the heart to like. Long-press opens the picker with heart, fogo, aplausos, impressionante and risada. One current reaction per person; choosing again replaces it; tapping the active reaction removes it. The count is the total of all reactions. ([09](light/09-reacoes.png))
- **Comments** · One reply level. Replies to a reply attach to the same thread with an @mention. The post author gets an **Autora** or **Autor** tag.
- **Save** · Private. When access ends or the post is deleted, the item drops out of the list on the next refresh ([21](light/21-salvos.png), SOCIAL-05). An old link to it opens the neutral [unavailable screen](light/11-indisponivel.png).
- **Unavailable content** · Deleted, revoked and never-authorized posts show the same neutral screen so access state never leaks ([11](light/11-indisponivel.png)).
- **Remove follower** · Silent for the removed member. Confirmation explains that posts, videos and training disappear for them, including through links and saves ([20](light/20-remover-seguidor.png)).
- **Follow requests** · Grouped at the top of Notificações and of the followers list ([19](light/19-seguidores.png), [22](light/22-notificacoes.png)).
- **Upload** · Video uploads while the member writes, privately, as part of the draft. **Publicar** stays disabled as **Aguardando o vídeo** until the media is ready and owned by the author ([F08](light/F08-video-processando.png)). Only then, after the member confirms in the preview, the client submits one publish. Before that there is no post, badge or notification for anyone (SOCIAL-02). If processing fails, the draft keeps the video flagged with **Tentar de novo** and **Remover**.
- **Offline** · Drafts are saved on the device. **Publicar** turns into **Aguardando conexão**. Reconnecting never publishes by itself; the member taps Publicar again ([F10](light/F10-offline.png), SOCIAL-01).

## Proposals that adjust approved material

| Proposal | Approved state | Reason |
| --- | --- | --- |
| Add an inbox icon to the Home header | `+` and bell | PRD asks for direct inbox access. Accepted by the founder: visible now, integrated later |
| Move the method (CFOP) from the result row to the author meta line | Method right-aligned in the result row | The row must also hold a penalty and PB chip at 320 px |
| Add a feedback chip **Pede feedback** | Not in the Studio | Speedcubers routinely ask for reconstruction feedback. Optional, off by default |
| Penalty chip always visible when a penalty exists | Not specified | The member chooses optional fields, but a time without its penalty misrepresents the result |

## Founder answers · 2026-12-20

| Question | Answer |
| --- | --- |
| May a DNF solve with video carry the Solve badge? | **Yes.** A DNF with video, event and result is a Solve. The post shows the DNF chip next to the result |
| Does a time without video become a standard post with a time card? | **Yes.** No Solve badge ([F12](light/F12-sem-video.png)) |
| Does the default audience follow the profile setting? | **Yes.** Private profile means approved followers; public profile means all members |
| Video limits | **None for now.** The UI states no duration or format limit. BE4 may still enforce technical safeguards and report them as errors |
| Do only public posts enter For you and Explore? | **Yes.** Posts from public profiles with audience "Todos os membros" |
| Messages icon before B4 | **Show it in the frontend now.** Integrate with the backend when messaging ships |
| Image export | **Yes, after WEB4.** A secondary "Salvar como imagem" action in the preview |
| Session summary posts | **Yes, after WEB4.** Same composer and field selection |
| Who reacted | **Only the post author sees the list for now.** Others see the total |
| Editing after publish | **Yes.** Caption and audience are editable; the shared solve snapshot is not. Deleting a post never deletes training |

No founder questions remain open for WEB4.
