import * as U from './ui.mjs';
import * as Q from './parts.mjs';
import {call} from './mcplib.mjs';
import {fillImages,topLevel,exportPng,ensurePage,DOC} from './build.mjs';
import fs from 'fs';
const {tx,ic,avatar,poster,feedTabs,bottomNav,resultRow,actions,chip,time,c,btn,notice,checkRow,radioRow,listRow,toggle,sp,PRE}=U;
const {row,spacer,followBtn,heartFilled,comment,skelPost,checklist,vidAttached,timeCard}=Q;
const PG=await ensurePage('02 · Componentes');
const W='#FFFFFF';
const glass = (inner) => `<Frame flex="row" items="center" gap={4} px={8} py={4} rounded={8} bg="#081D32B3">${inner}</Frame>`;
const pickerInner = (sel=1) => `<Frame name="Seletor" flex="row" items="center" gap={2} p={6} rounded={30} bg=${c('sheet')} stroke=${c('divider')} strokeWidth={1} shadow="0 10 30 #0B121C33">${[['heart','Curtir'],['🔥','Fogo'],['👏','Aplausos'],['🤯','Impressionante'],['😂','Risada']].map(([e,l],i)=>`<Frame name="${l}" w={48} h={48} rounded={24} bg=${i===sel?c('tint'):c('#00000000')} flex="row" justify="center" items="center">${e==='heart'?heartFilled(26):tx(e,{size:26,ls:'0%'})}</Frame>`).join('')}</Frame>`;
const toastC = (text,action,icon='check') => `<Frame name="Toast" w={358} flex="row" items="center" gap={10} px={16} py={13} rounded={16} bg=${c('ink')}>${ic(icon,20,'surface',2.2)}${tx(text,{size:14,w:550,color:'surface',fill:true})}${action?tx(action,{size:14,w:700,color:'toastAction'}):''}</Frame>`;

// sections: [title, desc, propName, width|null, [[value, inner]]]
export const SECTIONS = [
 ['Origem do tempo','Diz de onde veio o tempo. Timer e Manual nunca são oficiais; WCA só aparece com resultado importado, datado e atribuível.','Origem',null,[
   ['Timer',chip('Timer',{icon:'timer'})],['Manual',chip('Manual',{icon:'edit',kind:'neutral'})],['WCA oficial',chip('WCA oficial',{icon:'globe',kind:'success'})]]],
 ['Marcadores do post','Recorde pessoal, penalidade e pedido de feedback. O selo Solve só existe sobre vídeo pronto.','Tipo',null,[
   ['Recorde pessoal',chip('Recorde pessoal',{icon:'cup',kind:'best'})],['Penalidade +2',chip('+2',{kind:'danger'})],['DNF',chip('DNF',{kind:'danger'})],['Pede feedback',chip('Pede feedback',{icon:'question',kind:'outline'})],
   ['Selo Solve',`<Frame flex="row" items="center" gap={4} px={9} py={5} rounded={9} bg="#081D32C9">${ic('play',11,W)}${tx('Solve',{size:12,w:600,color:W,ls:'1%'})}</Frame>`]]],
 ['Faixa de resultado','Fica sempre abaixo da mídia (direção S-A). Mostra o tempo com ponto decimal, penalidade, origem e recorde.','Variante',350,[
   ['Timer com recorde',resultRow('8.42',{pb:true})],['Com penalidade',resultRow('11.02',{penalty:'+2'})],['Manual',resultRow('12.30',{source:'Manual'})],['WCA oficial',resultRow('9.18',{source:'WCA oficial'})]]],
 ['Vídeo do post','Começa sem som quando aparece na tela (se o sistema permitir). Um toque liga o som para todo o feed.','Estado',null,[
   ['Pausado',poster({w:300,h:204})],['Reproduzindo sem som',poster({w:300,h:204,state:'muted'})],['Reproduzindo com som',poster({w:300,h:204,state:'playing'})],['Processando',poster({w:300,h:204,solve:false,processing:'Processando vídeo · 72%',progress:0.72})]]],
 ['Ações do post','Reagir, comentar, compartilhar e salvar. Toque curto curte; toque longo abre as reações.','Estado',350,[
   ['Padrão',actions()],['Curtido',actions({liked:true,likes:'125'})],['Com reação',actions({reaction:'🔥',likes:'125'})],['Salvo',actions({saved:true})]]],
 ['Seletor de reações','Abre com toque longo sobre o coração. Uma reação por pessoa, reversível.','Selecionada',null,[
   ['Fogo',pickerInner(1)],['Nenhuma',pickerInner(-1)]]],
 ['Botão seguir','Perfil privado gera solicitação. Cancelar ou deixar de seguir pede confirmação só quando há perda de acesso.','Estado',null,[
   ['Seguir',followBtn('Seguir','primary')],['Seguir de volta',followBtn('Seguir de volta','tint')],['Solicitado',followBtn('Solicitado','secondary')],['Seguindo',followBtn('Seguindo','secondary')]]],
 ['Abas do feed','Seguindo e Para você, centralizadas. A marca amarela acompanha a aba ativa.','Ativa',390,[
   ['Seguindo',feedTabs('Seguindo')],['Para você',feedTabs('Para você')]]],
 ['Barra de navegação','Cinco destinos fixos. Criar, notificações e mensagens ficam no cabeçalho do Início.','Ativa',390,[
   ['Início',bottomNav('Início')],['Timer',bottomNav('Timer')],['Perfil',bottomNav('Perfil')]]],
 ['Requisitos do selo Solve','Mostra no composer o que falta para o selo. Nunca bloqueia a publicação de um post sem selo.','Vídeo',350,[
   ['Falta',checklist('todo')],['Enviando',checklist('wait')],['Com falha',checklist('err')],['Pronto',checklist('ok')]]],
 ['Envio de vídeo','O envio continua enquanto a pessoa revisa. Falha nunca apaga o rascunho.','Estado',350,[
   ['Enviando',vidAttached({state:'uploading'})],['Falha',vidAttached({state:'failed'})],['Pronto',vidAttached({state:'ready'})]]],
 ['Comentário','Um nível de resposta. A autora do post ganha marcação.','Nível',350,[
   ['Comentário',comment('bia','Que cruz limpa! Você planeja a cruz inteira na inspeção?','12 min',{likes:'4',liked:true})],['Resposta',comment('lu','Planejo a cruz e tento achar o primeiro par.','8 min',{reply:true,author:true,likes:'2'})]]],
 ['Escolha de campo','Para escolher o que compartilhar. Campos obrigatórios aparecem travados.','Tipo',350,[
   ['Travado',checkRow('Tempo e modalidade',{locked:true,value:'8.42 · 3×3'})],['Marcado',checkRow('Scramble',{checked:true})],['Desmarcado',checkRow('Ao5 da sessão',{value:'10.21'})],['Rádio',radioRow('Seguidores aprovados',{selected:true,icon:'people',detail:'Só quem você aprovou.'})]]],
 ['Avisos e toast','Avisos ficam no conteúdo; o toast confirma uma ação e oferece desfazer ou ver.','Tipo',358,[
   ['Informação',notice('Use um vídeo seu desta resolução.',{kind:'tint'})],['Neutro',notice('Notas e histórico da sessão nunca entram no post.',{icon:'lock'})],['Erro',notice('A conexão caiu durante o envio.',{kind:'danger',icon:'alert'})],['Toast',toastC('Publicado para seguidores aprovados','Ver')]]],
 ['Esqueleto','Aparece no carregamento inicial e na paginação. Respeita a forma do post real.','Tipo',390,[
   ['Post',skelPost()]]],
];

export function section([title,desc,prop,w,vars],i){
  const comps = vars.map(([v,inner])=>`<Component name="${prop}=${v}"${w?` w={${w}}`:''} flex="col">${inner}</Component>`).join('');
  const insts = vars.map(([v])=>`<Instance of={r${i}} ${prop}="${v}" />`).join('');
  return `<Frame name="Componente · ${title}" w={1340} flex="col" gap={20} p={40} rounded={28} bg="#F4F7F9">
   <Frame flex="col" gap={6} w="fill">${tx(title,{size:28,w:700})}${tx(desc,{size:16,color:'secondary',fill:true,lh:'150%'})}</Frame>
   <Frame name="Claro e escuro" w="fill" flex="row" gap={20} items="start">
     <Frame name="Claro · componente principal" grow={1} flex="col" gap={10} p={24} rounded={20} bg=${c('surface')}>${tx('CLARO · COMPONENTE PRINCIPAL',{size:11,w:700,color:'secondary',ls:'6%'})}<ComponentSet name="Social/${title}" ref={r${i}} flex="col" gap={16} items="start">${comps}</ComponentSet></Frame>
     <Frame name="Escuro · instâncias" mode={dk} grow={1} flex="col" gap={10} p={24} rounded={20} bg=${c('surface')}>${tx('ESCURO · INSTÂNCIAS',{size:11,w:700,color:'secondary',ls:'6%'})}<Frame flex="col" gap={16} items="start">${insts}</Frame></Frame>
   </Frame></Frame>`;
}
const only = process.argv[2];
let y=0;
const out=[];
for(let i=0;i<SECTIONS.length;i++){
  const s=SECTIONS[i]; const name=`Componente · ${s[0]}`;
  if(only && !s[0].startsWith(only)) { continue; }
  const ex=(await topLevel(PG)).filter(n=>n.name===name).map(n=>n.id);
  if(ex.length) await call('delete_nodes',{document_id:DOC,page_id:PG,ids:ex});
  const jsx = PRE + `const r${i} = ref()\nreturn ` + section(s,i);
  try{
    const r = await call('render',{document_id:DOC,page_id:PG,jsx,x:(i%2)*1400,y:Math.floor(i/2)*1100});
    const id=r.json.id; await fillImages(PG,id);
    await exportPng(PG,[id],`out/c-${i}.png`,1);
    if(r.json.warnings) console.log('warn',JSON.stringify(r.json.warnings).slice(0,300));
    console.log('ok',i,s[0],id);
  }catch(e){ fs.writeFileSync('last-error.jsx',jsx); console.log('FAIL',i,s[0],e.message.slice(0,600)); }
}
