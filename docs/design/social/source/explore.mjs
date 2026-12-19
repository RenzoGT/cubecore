import * as U from './ui.mjs';
import * as Q from './parts.mjs';
import {S} from './screens.mjs';
const {tx,ic,avatar,poster,homeHeader,feedTabs,screen,article,personRow,resultRow,caption,actions,chip,time,c,topBar,btn,notice,sp,hashtags}=U;
const {pad,row,spacer,textPost,solvePost,followBtn,bottomBar,authorLine,capField,checklist,settingsRows,draftTop}=Q;
export const E = {};
const F2L = 'O que mais ajudou no meu F2L foi treinar devagar, sem parar entre os pares.';
const W = '#FFFFFF';
const glass = (inner,extra='') => `<Frame flex="row" items="center" gap={4} px={8} py={4} rounded={8} bg="#081D32B3" ${extra}>${inner}</Frame>`;

// ---------- annotation panel
export function notes({id,title,tag,pros,cons,metrics,verdict,recommended=false}){
  const li = (s,sign,col) => `<Frame name="Item" w="fill" flex="row" items="start" gap={10}><Frame w={20} h={20} rounded={10} bg=${c(sign==='+'?'successSurface':'dangerSurface')} flex="row" justify="center" items="center">${tx(sign,{size:14,w:700,color:col})}</Frame>${tx(s,{size:14,fill:true,lh:'150%'})}</Frame>`;
  return `<Frame name="Notas ${id}" w={390} flex="col" gap={14} p={24} rounded={24} bg=${c(recommended?'tint':'raised')}>
   ${row(`${tx(id,{size:13,w:700,color:'link',ls:'6%'})}${spacer}${recommended?chip('Recomendada',{icon:'check',kind:'solid'}):chip('Alternativa',{kind:'outline'})}`)}
   ${tx(title,{size:22,w:700})}${tx(tag,{size:15,color:'secondary',fill:true,lh:'150%'})}
   <Frame name="Métricas" w="fill" flex="row" gap={8}>${metrics.map(([k,v])=>`<Frame flex="col" grow={1} gap={2} p={12} rounded={14} bg=${c('surface')}>${tx(v,{size:16,w:700,tnum:true})}${tx(k,{size:12,color:'secondary',fill:true})}</Frame>`).join('')}</Frame>
   ${tx('A favor',{size:13,w:700,color:'secondary',ls:'4%'})}${pros.map(p=>li(p,'+','success')).join('')}
   ${tx('Contra',{size:13,w:700,color:'secondary',ls:'4%'})}${cons.map(p=>li(p,'−','danger')).join('')}
   <Frame name="Veredito" w="fill" pt={6} strokeWeights={{top:1}} stroke=${c('divider')}>${tx(verdict,{size:14,w:600,fill:true,lh:'150%'})}</Frame></Frame>`;
}
export function board(name,title,sub,cols){
  return `<Frame name="${name}" w="hug" flex="col" gap={36} p={56} rounded={32} bg="#F4F7F9">
   <Frame name="Título" flex="col" gap={8} w={1266}>${tx(title,{size:40,w:700})}${tx(sub,{size:18,color:'secondary',fill:true,lh:'150%'})}</Frame>
   <Frame name="Alternativas" flex="row" gap={48} items="start">${cols.map(([scr,n])=>`<Frame name="Coluna" flex="col" gap={24}>${scr}${n}</Frame>`).join('')}</Frame></Frame>`;
}

// ---------- FEED A · Mídia
function mediaPost({who='lu',meta='3×3 · CFOP · há 12 min',v='8.42',pb=true,variant='ocean',text='Meu primeiro sub-9 gravado! A cruz saiu do jeito que eu treinei.'}={}){
  return `<Frame name="Post · mídia" w="fill" flex="col">
   <Frame w="fill" px={20}>${personRow(who,meta)}</Frame>
   <Frame name="Mídia 4:5" w={390} h={440}>${poster({w:390,h:440,radius:0,variant,state:'none',solve:true})}
     <Frame name="Som" position="absolute" x={338} y={12} w={36} h={36} rounded={18} bg="#081D32C9" flex="row" justify="center" items="center">${ic('mute',18,W)}</Frame>
     <Frame name="Resultado sobreposto" position="absolute" x={16} y={364} flex="row" items="end" gap={8}>${tx(v,{size:40,w:700,color:W,tnum:true,ls:'-4.5%'})}${tx('s',{size:20,w:600,color:W})}<Frame flex="row" gap={6} pb={6}>${glass(`${ic('timer',12,W)}${tx('Timer',{size:12,w:600,color:W})}`)}${pb?glass(`${ic('cup',12,'#FFD570')}${tx('Recorde pessoal',{size:12,w:600,color:'#FFD570'})}`):''}</Frame></Frame>
     <Rectangle name="Progresso" position="absolute" x={0} y={437} w={160} h={3} bg="#FFBE17" /></Frame>
   <Frame w="fill" px={20} flex="col">${actions({likes:'124',comments:'18'})}${caption(text,{lines:2})}</Frame>${sp(14)}</Frame>`;
}
E['A'] = screen('A · Feed · Mídia em destaque',{nav:'Início',children:`${homeHeader()}${feedTabs('Seguindo')}${mediaPost()}${mediaPost({who:'rafa',meta:'3×3 · Roux · há 35 min',v:'9.91',pb:false,variant:'sunset'})}`});

// ---------- FEED B · Atividade
function activityPost({who='lu',meta='3×3 · CFOP · há 12 min',v='8.42',pb=true,variant='ocean',text='Meu primeiro sub-9 gravado! A cruz saiu do jeito que eu treinei.',fields=[['Scramble','incluído'],['Método','CFOP']]}={}){
  return article(`${personRow(who,meta)}
   <Frame name="Resultado em destaque" w="fill" flex="row" items="center" gap={14}>
     <Frame flex="col" grow={1} gap={8}>${tx('3×3 · TIMER',{size:11,w:700,color:'secondary',ls:'6%'})}${time(v,{size:44})}<Frame flex="row" gap={6}>${pb?chip('Recorde pessoal',{icon:'cup',kind:'best'}):chip('Treino',{kind:'neutral'})}</Frame></Frame>
     <Frame name="Miniatura" w={104} h={128}>${poster({w:104,h:128,radius:14,variant,state:'none',solve:false})}<Frame position="absolute" x={34} y={46} w={36} h={36} rounded={18} bg="#081D32B3" flex="row" justify="center" items="center" pl={2}>${ic('play',14,W)}</Frame><Frame position="absolute" x={8} y={8} w={22} h={22} rounded={7} bg="#081D32C9" flex="row" justify="center" items="center">${ic('play',9,W)}</Frame></Frame></Frame>
   <Frame name="Campos compartilhados" w="fill" flex="row" gap={20} pt={12}>${fields.map(([k,vv])=>`<Frame flex="col" gap={1}>${tx(k,{size:12,color:'secondary'})}${tx(vv,{size:14,w:650})}</Frame>`).join('')}</Frame>
   <Frame w="fill" pt={10}>${caption(text,{lines:2})}</Frame>${actions({likes:'124',comments:'18'})}`);
}
E['B'] = screen('B · Feed · Atividade em destaque',{nav:'Início',children:`${homeHeader()}${feedTabs('Seguindo')}${activityPost()}${textPost({text:F2L})}${activityPost({who:'rafa',meta:'3×3 · Roux · há 1 h',v:'9.91',pb:false,variant:'sunset',text:'Primeira vez abaixo de 10 com Roux.',fields:[['Método','Roux'],['Cubo','GAN 12']]})}`});
E['C'] = S['01-feed-seguindo'](false).replace('name="01 · Feed · Seguindo"','name="C · Feed · Equilíbrio"');

// ---------- SOLVE POST
const PEN = {who:'rafa',meta:'3×3 · Roux · há 1 h',v:'11.02',pb:false,variant:'night',penalty:'+2',text:'Errei o AUF no final e levei +2. Mesmo assim, melhor média do mês.',tags:null,likes:'38',comments:'6'};
E['SA'] = screen('S-A · Post de resolução · Faixa de resultado',{nav:'Início',children:`${homeHeader()}${feedTabs('Seguindo')}${solvePost(PEN)}${solvePost({pb:true})}`});
function overlayPost({who='lu',meta='3×3 · CFOP · há 12 min',v='8.42',pb=true,variant='ocean',penalty,text='Meu primeiro sub-9 gravado! A cruz saiu do jeito que eu treinei.',tags=['#3x3','#recordepessoal'],likes='124',comments='18'}={}){
  return article(`${personRow(who,meta)}<Frame name="Vídeo com resultado" w={350} h={238}>${poster({w:350,h:238,variant,state:'none'})}
    <Frame name="Terço inferior" position="absolute" x={14} y={172} flex="row" items="end" gap={6}>${tx(v,{size:32,w:700,color:W,tnum:true,ls:'-4.5%'})}${tx('s',{size:17,w:600,color:W})}<Frame flex="row" gap={6} pb={5} pl={4}>${penalty?glass(tx(penalty,{size:12,w:700,color:'#FF9E93'})):''}${glass(`${ic('timer',12,W)}${tx('Timer',{size:12,w:600,color:W})}`)}${pb?glass(`${ic('cup',12,'#FFD570')}${tx('PR',{size:12,w:700,color:'#FFD570'})}`):''}</Frame></Frame>
    <Frame name="Duração" position="absolute" x={294} y={200} w={44} h={26} rounded={9} bg="#081D32C9" flex="row" justify="center" items="center">${tx('0:12',{size:12,w:600,color:W,tnum:true})}</Frame></Frame>
    <Frame w="fill" pt={12}>${caption(text,{lines:3})}</Frame>${tags?hashtags(tags):''}${actions({likes,comments})}`);
}
E['SB'] = screen('S-B · Post de resolução · Resultado sobre o vídeo',{nav:'Início',children:`${homeHeader()}${feedTabs('Seguindo')}${overlayPost({...PEN,tags:null})}${overlayPost()}`});

// ---------- COMPOSER
E['KA'] = S['F04-enviando'](false).replace(/name="F04[^"]*"/,'name="K-A · Composer único"');
const steps = (n) => `<Frame name="Etapas" w="fill" flex="row" gap={6} px={20} pt={4}>${[1,2,3,4].map(i=>`<Rectangle w="fill" grow={1} h={4} rounded={2} bg=${c(i<=n?'link':'divider')} />`).join('')}</Frame>`;
E['KB'] = screen('K-B · Composer em etapas',{children:`${topBar('Compartilhar tempo',{left:'close',sub:'Etapa 2 de 4 · Vídeo'})}${steps(2)}
  ${pad(`${sp(22)}${tx('Adicione o vídeo da resolução',{size:26,w:700,fill:true})}${sp(8)}${tx('Com vídeo, modalidade e tempo, o post ganha o selo Solve.',{size:15,color:'secondary',fill:true,lh:'150%'})}${sp(20)}
  ${poster({w:350,h:300,radius:20,state:'none',solve:false})}${sp(16)}
  ${row(`${btn('Gravar agora',{kind:'secondary',icon:'camera',w:'fill',h:48})}${btn('Galeria',{kind:'secondary',icon:'image',w:'fill',h:48})}`,{gap:10})}`)}`,
  overlay: bottomBar(`${btn('Continuar')}<Frame w="fill" flex="row" justify="center">${tx('Pular, publicar sem vídeo',{size:14,w:650,color:'link'})}</Frame>`)});
