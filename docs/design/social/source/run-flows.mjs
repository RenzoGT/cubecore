import * as U from './ui.mjs';
import {S} from './screens.mjs';
import {put,exportPng,ensurePage} from './build.mjs';
const {tx,ic,c,chip,logo}=U;
const PG=await ensurePage('05 · Fluxos e navegação');
const only=process.argv[2];

const stepHead = (n,title,note) => `<Frame name="Etapa ${n}" w={390} flex="col" gap={6}>
  <Frame flex="row" items="center" gap={10}><Frame h={32} px={11} rounded={16} bg=${c('primary')} flex="row" justify="center" items="center">${tx(String(n),{size:14,w:700,color:'onPrimary'})}</Frame>${tx(title,{size:20,w:700})}</Frame>
  ${tx(note,{size:14,color:'secondary',fill:true,lh:'150%'})}</Frame>`;
const arrow = `<Frame name="Seta" w={40} h={844} flex="col" justify="center" items="center" pt={90}>${ic('right',28,'stroke',2)}</Frame>`;
const col = (head,scr) => `<Frame name="Passo" flex="col" gap={20} w={390}>${head}${scr}</Frame>`;
const board = (name,title,sub,inner,w) => `<Frame name="${name}" flex="col" gap={32} p={56} rounded={32} bg="#F4F7F9">
  <Frame flex="col" gap={8} w={${w}}>${tx(title,{size:40,w:700})}${tx(sub,{size:18,color:'secondary',fill:true,lh:'150%'})}</Frame>${inner}</Frame>`;

const MAIN = [
 ['F01-timer-resultado','1–3 · Resolver, ver e decidir','O tempo é salvo como treino privado. O botão Compartilhar tempo é a única entrada; nada é publicado sozinho.'],
 ['F02-rascunho','4 · Rascunho preenchido','Tempo, modalidade e origem vêm do Timer e ficam travados. O rascunho é privado e salvo no dispositivo.'],
 ['F03-adicionar-video','5 · Anexar vídeo','Gravar ou escolher da galeria. O aviso lembra que vídeo mostra a resolução, mas não a torna oficial.'],
 ['F04-enviando','5 · Envio em segundo plano','O envio segue enquanto a pessoa escreve. O checklist mostra o que falta para o selo Solve.'],
 ['F05-o-que-compartilhar','6 · Escolher o que compartilhar','Nada opcional vem marcado. A pessoa escolhe scramble, método, cubo ou médias. Notas e histórico nunca saem.'],
 ['F06-audiencia','7 · Quem pode ver','Todos os membros ou seguidores aprovados. Para manter privado, salvar como rascunho.'],
 ['F07-previa','8 · Prévia obrigatória','Mostra o post como os outros verão e resume o que é compartilhado e o que fica privado.'],
 ['F08-video-processando','9 · Se o vídeo não terminou','A mesma prévia, com Publicar bloqueado até o vídeo ficar pronto. Antes disso não existe post, selo nem notificação.'],
 ['F09-publicado','10 · Ver no feed','A pessoa toca Publicar com tudo pronto. Repetir após falha devolve o mesmo post.'],
];
const BR = [
 ['F10-offline','Sem conexão','A partir da etapa 4. O rascunho fica salvo e a publicação espera a conexão; nada sai sem a pessoa confirmar de novo.'],
 ['F11-falha-envio','Falha no envio','Etapa 5. Tentar de novo retoma de onde parou; remover mantém o rascunho sem vídeo.'],
 ['F12-sem-video','Sem vídeo','Etapa 8. Publica um post normal com cartão de tempo, sem selo Solve. A prévia explica o motivo.'],
 ['14-descartar','Fechar com alterações','Qualquer etapa. Salvar rascunho é a opção principal; descartar pede confirmação.'],
 ['15-rascunhos','Retomar rascunhos','Pelo composer ou pelo Timer. Rascunhos ficam só com a autora, neste dispositivo.'],
];
export const BOARDS = {
 main: () => board('Fluxo · Timer → Publicação','Fluxo · do Timer à publicação','Dez etapas, nenhuma automática. Cada tela é a mesma da página Light; números indicam as etapas pedidas no brief.',
   `<Frame name="Etapas" flex="row" gap={12} items="start">${MAIN.map(([k,t,n],i)=>col(stepHead(t.split(' · ')[0],t.split(' · ')[1],n),S[k](false))+(i<MAIN.length-1?arrow:'')).join('')}</Frame>`, 3600),
 branches: () => board('Fluxo · Estados alternativos','Fluxo · estados alternativos','Caminhos de exceção do mesmo fluxo. Nenhum deles perde o rascunho ou publica sem confirmação.',
   `<Frame name="Ramos" flex="row" gap={40} items="start">${BR.map(([k,t,n],i)=>col(stepHead(String.fromCharCode(65+i),t,n),S[k](false))).join('')}</Frame>`, 2100),
};

// ---------- navigation architecture
const node = (label,{sub,icon,kind='raised',w=220}={}) => `<Frame name="${label}" w={${w}} flex="row" items="center" gap={10} px={14} py={12} rounded={14} bg=${c(kind)}${kind==='surface'?` stroke=${c('divider')} strokeWidth={1}`:''}>${icon?ic(icon,20,kind==='primary'?'onPrimary':'link',2):''}<Frame flex="col" grow={1} gap={2}>${tx(label,{size:15,w:650,color:kind==='primary'?'onPrimary':'ink'})}${sub?tx(sub,{size:12,color:kind==='primary'?'onPrimary':'secondary',fill:true}):''}</Frame></Frame>`;
const colN = (head,items) => `<Frame name="Destino ${head[0]}" flex="col" gap={10} w={240}>${node(head[0],{icon:head[1],kind:'primary',w:240,sub:head[2]})}<Frame flex="col" gap={8} pl={20}>${items.map(i=>node(i[0],{sub:i[1],kind:'surface'})).join('')}</Frame></Frame>`;
const why = (t,b) => `<Frame flex="col" gap={4} w="fill">${tx(t,{size:15,w:700})}${tx(b,{size:14,color:'secondary',fill:true,lh:'150%'})}</Frame>`;
BOARDS.nav = () => board('Navegação · Arquitetura do MVP','Navegação · arquitetura do MVP','Cinco destinos fixos na barra inferior. Ações frequentes mas não destinos (criar, notificações, mensagens) ficam no cabeçalho do Início. Telas empilhadas escondem a barra quando há campo de texto fixo.',
 `<Frame flex="row" gap={40} items="start">
   <Frame name="Mapa" flex="col" gap={28}>
     <Frame name="Cabeçalho do Início" flex="row" gap={10} items="center" p={16} rounded={18} bg=${c('surface')} stroke=${c('divider')} strokeWidth={1}>${tx('CABEÇALHO DO INÍCIO',{size:11,w:700,color:'secondary',ls:'6%'})}${node('Criar',{icon:'plus',sub:'Composer único'})}${node('Notificações',{icon:'bell',sub:'Atividade e solicitações'})}${node('Mensagens',{icon:'inbox',sub:'Caixa de entrada (fase B4)'})}</Frame>
     <Frame name="Barra inferior" flex="row" gap={16} items="start">
      ${colN(['Início','home','Seguindo · Para você'],[['Post','Detalhes e comentários'],['Detalhes da resolução','Folha'],['Perfil de membro','Empilhado']])}
      ${colN(['Explorar','explore','Busca e descoberta'],[['Buscar','Pessoas, posts, hashtags'],['Hashtag','Lista de posts'],['Sugestões','Quem seguir']])}
      ${colN(['Timer','timer','Treino privado'],[['Resultado','Compartilhar tempo'],['Rascunho','Composer preenchido'],['Histórico','Sessões']])}
      ${colN(['Aprender','learn','Lições e casos'],[['Caso','Algoritmos'],['Compartilhar lição','Composer com anexo']])}
      ${colN(['Perfil','profile','Próprio'],[['Salvos','Privado, aba do perfil'],['Seguidores','Remover, solicitações'],['Configurações','Cabeçalho do perfil'],['Rascunhos','Composer']])}
     </Frame></Frame>
   <Frame name="Justificativa" w={520} flex="col" gap={16} p={28} rounded={24} bg=${c('surface')}>
     ${tx('Por que assim',{size:22,w:700})}
     ${why('Cinco itens cabem com rótulo','Cinco destinos com ícone e texto ficam acima de 44 px de toque em 360 px de largura. Um sexto item forçaria ícones sem rótulo.')}
     ${why('Criar não é destino','Criar abre uma tarefa e volta para onde a pessoa estava. No cabeçalho do Início e como ação do Timer e das lições, perto do contexto.')}
     ${why('Notificações e mensagens no topo','Segue o Studio aprovado e o PRD (acesso direto a caixa de entrada e notificações). O ponto laranja avisa novidade sem número alto.')}
     ${why('Timer continua no centro','É o hábito diário e a origem das resoluções. O post nasce de lá, sem trocar de aba.')}
     ${why('Salvos e configurações no Perfil','São privados e pouco frequentes. Ficam a um toque do Perfil, sem ocupar a barra.')}
     ${why('Desktop','Mesma hierarquia em barra lateral: Início, Explorar, Timer, Desempenho, Aprender, Competições, Rankings, Notificações, Perfil e Criar, como no PRD.')}
   </Frame></Frame>`, 2200);

for(const [k,f] of Object.entries(BOARDS)){
  if(only && only!==k) continue;
  const y = {main:0,branches:1300,nav:2600}[k];
  const body=f(); const name=body.match(/name="([^"]+)"/)[1];
  const id=await put(PG,name,body,{x:0,y:{main:0,branches:1300,nav:2600}[k]});
  for(const sc of [1,0.7,0.5,0.35]){ try{ await exportPng(PG,[id],`out/flow-${k}.png`,sc); console.log('scale',sc); break; }catch(e){} }
  console.log('ok',k,id);
}
