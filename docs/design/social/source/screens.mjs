import * as U from './ui.mjs';
import * as Q from './parts.mjs';
const {tx,ic,avatar,poster,homeHeader,feedTabs,screen,article,personRow,resultRow,caption,actions,chip,time,c,cubeImg,topBar,btn,notice,sheet,checkRow,radioRow,listRow,toggle,toast,div,sp,P}=U;
const {pad,row,spacer,vspacer,followBtn,heartFilled,solvePost,textPost,lessonPost,timeCard,reason,skelPost,suggestion,emptyState,comment,commentBar,prov,kv,shareAction,authorLine,tray,bottomBar,saved,composerText,attempt,draftRow,thumbVid,profileHead,record,profTabs,tile,grid,person,segTabs,searchField,notif,rich,thumb,chart,solveCard,checklist,capField,videoAdd,settingsRows,draftTop,vidAttached,pendingCard}=Q;
export const S = {};
const F2L = 'O que mais ajudou no meu F2L foi treinar devagar, sem parar entre os pares.';
// ---------- FEED
S['01-feed-seguindo'] = d=> screen('01 · Feed · Seguindo',{dark:d,nav:'Início',children:`${homeHeader()}${feedTabs('Seguindo')}${solvePost({pb:true})}${textPost({text:F2L})}`});
S['02-feed-para-voce'] = d=> screen('02 · Feed · Para você',{dark:d,nav:'Início',children:`${homeHeader()}${feedTabs('Para você')}
  ${article(`${reason('Popular em 3×3 nesta semana')}${personRow('rafa','3×3 · Roux · há 3 h',{right:followBtn('Seguir','tint'),more:false})}${poster({variant:'sunset',cube:'turn'})}${resultRow('9.91',{})}${caption('Primeira vez abaixo de 10 com Roux. Ainda perco tempo no CMLL.',{lines:2})}${actions({likes:'318',comments:'41'})}`)}
  ${article(`${reason('Porque você estuda OLL')}${personRow('mio','Aprender · há 2 h',{right:followBtn('Seguir','tint'),more:false})}${caption('Resumo de reconhecimento para quem está começando OLL.')}<Frame name="Anexo" w="fill" pt={12}>${Q.lessonCard()}</Frame>${actions({likes:'87',comments:'12'})}`)}`});
S['03-feed-video'] = d=> screen('03 · Feed · Vídeo em reprodução',{dark:d,nav:'Início',children:`${homeHeader()}${feedTabs('Seguindo')}${solvePost({pb:true,state:'playing',liked:true,likes:'125'})}${textPost({text:F2L})}`});
S['04-feed-carregando'] = d=> screen('04 · Feed · Carregando',{dark:d,nav:'Início',children:`${homeHeader()}${feedTabs('Seguindo')}${skelPost()}${skelPost()}`});
S['05-feed-vazio'] = d=> screen('05 · Feed · Seguindo vazio',{dark:d,nav:'Início',children:`${homeHeader()}${feedTabs('Seguindo')}
  ${pad(`<Frame name="Boas-vindas" w="fill" flex="col" items="center" gap={10} pt={24} pb={20}>${cubeImg('turn',104)}${tx('Seu feed começa aqui',{size:22,w:700,align:'center'})}${tx('Siga cubistas para ver resoluções, dicas e recordes de quem você acompanha.',{size:15,color:'secondary',align:'center',fill:true,lh:'150%'})}</Frame>
  ${tx('Sugestões para começar',{size:17,w:700})}${sp(4)}${suggestion('lu','@lumartins · 3×3 e OH')}${suggestion('mio','@mio · Ensina OLL e PLL')}${suggestion('bia','@biacosta · Iniciante, sub-15')}${sp(14)}${btn('Ver posts em Para você',{kind:'secondary'})}`)}`});
S['06-feed-erro'] = d=> screen('06 · Feed · Sem conexão',{dark:d,nav:'Início',children:`${homeHeader()}${feedTabs('Seguindo')}${emptyState({icon:'cloudOff',title:'Não foi possível carregar o feed',body:'Confira sua conexão e tente de novo. O Timer e seus treinos continuam funcionando offline.',buttons:`${btn('Tentar de novo',{icon:'refresh'})}${sp(10)}${btn('Abrir o Timer',{kind:'secondary',icon:'timer'})}`})}`});
// ---------- POST
const detailBody = () => `${topBar('Post',{right:[['more','Mais opções']]})}${solvePost({pb:true,last:true,feedback:true,lines:6})}
  ${pad(`${row(`${tx('Comentários',{size:17,w:700})}${tx('18',{size:15,w:600,color:'secondary'})}${spacer}${tx('Mais relevantes',{size:13,w:600,color:'link'})}${ic('down',16,'link',2)}`,{gap:6,extra:'pt={8} pb={4}'})}
  ${comment('bia','Que cruz limpa! Você planeja a cruz inteira na inspeção?','12 min',{likes:'4',liked:true})}
  ${comment('lu','Planejo a cruz e tento achar o primeiro par. Ainda erro bastante.','8 min',{reply:true,author:true,likes:'2'})}
  ${comment('mio','Dica: no segundo par, tenta não girar o cubo. Fica bem mais fluido.','5 min',{likes:'7'})}`)}`;
S['07-post-detalhe'] = d=> screen('07 · Post · Detalhes e comentários',{dark:d,children:detailBody(),overlay:`<Frame name="Rodapé" position="absolute" x={0} y={766} w={390} h={78} bg=${c('surface')}>${commentBar()}</Frame>`});
S['08-detalhes-resolucao'] = d=> screen('08 · Post · Detalhes da resolução',{dark:d,children:detailBody(),overlay:sheet(`
  ${row(`${time('8.42',{size:40})}${chip('Recorde pessoal',{icon:'cup',kind:'best'})}`,{gap:12})}
  ${tx('3×3 · CFOP · 19 dez, 18:21',{size:14,color:'secondary'})}${sp(14)}
  ${tx('COMO ESTE TEMPO FOI REGISTRADO',{size:11,w:700,color:'secondary',ls:'6%'})}
  ${prov('timer','Timer do CubeCore','Cronometrado no dispositivo da autora, com inspeção de 15 s.')}
  ${prov('video','Vídeo da autora','0:12, anexado ao post. Mostra a resolução, mas não a valida.')}
  ${prov('globe','Sem resultado oficial','Resultados oficiais vêm apenas da WCA, com a data da importação.','off')}
  ${sp(6)}${div()}${sp(10)}
  ${tx('COMPARTILHADO PELA AUTORA',{size:11,w:700,color:'secondary',ls:'6%'})}${sp(6)}
  ${tx("U2 R' F2 L D2 B' U R2 F D' L2 B2 D F' R2 U' L2 B U2 R",{size:15,w:550,fill:true,lh:'150%',tnum:true})}
  ${kv('Penalidade','Nenhuma')}${kv('Método','CFOP')}${sp(10)}
  ${btn('Treinar com este scramble',{kind:'secondary',icon:'timer'})}`,{title:'Detalhes da resolução',top:150})});
S['09-reacoes'] = d=> screen('09 · Post · Escolher reação',{dark:d,nav:'Início',children:`${homeHeader()}${feedTabs('Seguindo')}${solvePost({pb:true,reaction:'🔥',likes:'125'})}${textPost({text:F2L})}`,
  overlay:`<Frame name="Seletor de reações" position="absolute" x={14} y={486} flex="row" items="center" gap={2} p={6} rounded={30} bg=${c('sheet')} stroke=${c('divider')} strokeWidth={1} shadow="0 10 30 #0B121C33">${[['heart','Curtir'],['🔥','Fogo'],['👏','Aplausos'],['🤯','Impressionante'],['😂','Risada']].map(([e,l],i)=>`<Frame name="${l}" w={48} h={48} rounded={24} bg=${i===1?c('tint'):c('#00000000')} flex="row" justify="center" items="center">${e==='heart'?heartFilled(26):tx(e,{size:26,ls:'0%'})}</Frame>`).join('')}</Frame>
  <Frame name="Rótulo da reação" position="absolute" x={71} y={448} px={10} py={5} rounded={8} bg=${c('ink')}>${tx('Fogo',{size:12,w:650,color:'surface'})}</Frame>`});
S['10-compartilhar'] = d=> screen('10 · Post · Compartilhar',{dark:d,nav:'Início',children:`${homeHeader()}${feedTabs('Seguindo')}${solvePost({pb:true})}`,overlay:sheet(`
  <Frame name="Imagem para exportar · depois do WEB4" w="fill" h={176} rounded={20} bg="#0B121C" flex="row" items="center" pl={22} pr={10} gap={8} overflow="hidden">
    <Frame flex="col" gap={6} grow={1}>${row(`${U.logo(22)}${tx('CubeCore',{size:14,w:700,color:'#FFFFFF',ls:'-4%'})}`,{gap:6})}${tx('3×3 · TIMER',{size:11,w:700,color:'#A3B3C2',ls:'8%'})}<Text font="Inter" size={46} weight={700} color="#FFFFFF" letterSpacing="-5.5%" fontFeatures={{tnum:true}}>8.42<Span size={28}> s</Span></Text><Frame flex="row" items="center" gap={5} px={9} py={4} rounded={8} bg="#372C18">${ic('cup',13,'#FFD570',2.1)}${tx('Recorde pessoal',{size:12,w:650,color:'#FFD570'})}</Frame></Frame>${cubeImg('turn',120)}</Frame>
  ${sp(8)}${tx('A imagem mostrará só o que o post já exibe.',{size:13,color:'secondary',align:'center',fill:true})}${sp(16)}
  ${row(`${shareAction('link','Copiar link')}${shareAction('send','Enviar mensagem')}${shareAction('download','Salvar imagem',true)}${shareAction('share','Mais')}`,{justify:'between'})}${sp(16)}
  ${notice('O link só abre para quem já pode ver este post, depois do login.',{icon:'lock'})}`,{title:'Compartilhar',top:296})});
S['11-indisponivel'] = d=> screen('11 · Post · Indisponível',{dark:d,nav:'Início',children:`${topBar('Post')}${emptyState({icon:'lock',iconColor:'secondary',iconBg:'raised',title:'Este post não está disponível',body:'Ele pode ter sido apagado ou o autor mudou quem pode ver. Links salvos deixam de abrir quando o acesso termina.',buttons:btn('Voltar ao feed',{kind:'secondary'})})}`});
// ---------- COMPOSER
S['12-composer'] = d=> screen('12 · Composer · Novo post',{dark:d,children:`${topBar('Novo post',{left:'close',right:[`<Frame name="Rascunhos" h={44} flex="row" items="center" pr={9}>${tx('Rascunhos',{size:15,w:600,color:'link'})}</Frame>`]})}
  ${pad(`${authorLine()}${composerText}${tray([['image','Foto ou vídeo'],['timer','Resolução'],['learn','Lição']])}${sp(14)}
  ${row(`${chip('Pedir feedback',{icon:'question',kind:'outline'})}${chip('#oll')}${chip('#iniciante')}`,{gap:8})}${sp(12)}
  ${tx('Uma resolução com vídeo ganha o selo Solve. Texto e foto continuam sendo posts normais. Todo post passa pela prévia antes de publicar.',{size:13,color:'secondary',fill:true,lh:'145%'})}`)}`,
  overlay:bottomBar(`${btn('Revisar post')}${saved()}`)});
S['13-vincular-resolucao'] = d=> screen('13 · Composer · Vincular resolução',{dark:d,children:`${topBar('Novo post',{left:'close'})}${pad(`${authorLine()}${composerText}`)}`,overlay:sheet(`
  ${tx('Sessão 04 · 3×3 · hoje',{size:13,w:600,color:'secondary'})}${sp(10)}
  <Frame name="Tentativas" w="fill" flex="col" gap={8}>${attempt('8.42','18:21 · sem penalidade',{sel:true,pb:true})}${attempt('10.13','18:19 · sem penalidade')}${attempt('13.02','18:16 · 11.02 + 2',{pen:'+2'})}${attempt('DNF','18:12 · 12.40 não conta')}</Frame>${sp(12)}
  ${notice('Só o tempo escolhido entra no post. O resto da sessão continua privado.',{icon:'lock'})}${sp(14)}${btn('Vincular 8.42')}`,{title:'Vincular resolução',top:200})});
S['14-descartar'] = d=> screen('14 · Composer · Fechar com alterações',{dark:d,children:`${topBar('Novo post',{left:'close'})}${pad(`${authorLine()}${composerText}${tray([['image','Foto ou vídeo'],['timer','Resolução'],['learn','Lição']])}`)}`,overlay:sheet(`
  ${tx('Salvar este rascunho?',{size:20,w:700})}${sp(6)}${tx('Ele fica guardado só neste dispositivo, sem ninguém ver, até você publicar ou apagar.',{size:15,color:'secondary',fill:true,lh:'150%'})}${sp(20)}
  ${btn('Salvar rascunho')}${sp(10)}${btn('Descartar',{kind:'danger'})}${sp(10)}${btn('Continuar editando',{kind:'ghost'})}`,{top:466})});
S['15-rascunhos'] = d=> screen('15 · Composer · Rascunhos',{dark:d,children:`${topBar('Rascunhos')}${pad(`${notice('Rascunhos ficam só neste dispositivo. Ninguém mais vê.',{icon:'lock'})}${sp(8)}
  ${draftRow(thumbVid(),'8.42 s · 3×3 · Recorde pessoal','Editado há 4 min · vídeo anexado',{state:{label:'Falha no envio do vídeo',icon:'alert'},stateKind:'danger'})}
  ${draftRow(`<Frame w={64} h={80} rounded={12} bg=${c('raised')} flex="row" justify="center" items="center">${ic('edit',22,'secondary')}</Frame>`,'Alguém tem dica para reconhecer OLL mais rápido?','Editado há 12 min · texto')}
  ${draftRow(`<Frame w={64} h={80} rounded={12} bg=${c('raised')} flex="col" justify="center" items="center" gap={4}>${ic('timer',20,'secondary')}${tx('10.13',{size:12,w:650,tnum:true})}</Frame>`,'10.13 s · 3×3','Ontem · sem vídeo',{state:{label:'Salvo offline',icon:'cloudOff'}})}`)}`});
// ---------- PROFILE
S['16-perfil-proprio'] = d=> screen('16 · Perfil · Próprio',{dark:d,nav:'Perfil',children:`${topBar('@ada',{left:null,right:[['settings','Configurações']]})}
  ${profileHead({who:'ada',actionsRow:followBtn('Editar perfil','secondary'),chips:chip('WCA vinculada',{icon:'globe',size:11}),bio:'Treino 3×3 todos os dias. Um pouquinho mais perto do sub-10.'})}
  ${pad(row(`${record('Melhor no treino','8.42','3×3 · Timer · 19 dez')}${record('Oficial WCA','11.31','3×3 · Brasil Open 2026',{kind:'wca'})}`,{gap:10,items:'start'}),{pt:14,pb:10})}
  ${profTabs('Solves',['Posts','Solves','Treino','WCA'],`<Frame name="Salvos" w={48} h={48} flex="row" justify="center" items="center">${ic('save',20,'secondary')}</Frame>`)}
  ${grid([tile('8.42'),tile('9.87','sunset'),tile('10.13','night'),tile('11.02','ocean',true,'sune'),tile('9.95','night'),tile('10.40','sunset')])}`});
S['17-perfil-outro'] = d=> screen('17 · Perfil · Outro membro',{dark:d,nav:'Explorar',children:`${topBar('@lumartins',{right:[['more','Mais opções']]})}
  ${profileHead({who:'lu',actionsRow:row(`${followBtn('Seguir de volta')}<Frame name="Mensagem" w={34} h={34} rounded={11} bg=${c('raised')} flex="row" justify="center" items="center">${ic('send',17)}</Frame>`,{gap:8,extra:'w="hug"'}),chips:chip('Segue você',{kind:'neutral',size:11}),bio:'3×3 e OH. Gravo tudo, até os DNFs.'})}
  ${pad(row(`${['3×3','OH','2×2'].map(e=>chip(e,{kind:'neutral'})).join('')}${spacer}${tx('Seguida por Rafa e Mio',{size:13,color:'secondary'})}`,{gap:6}),{pt:12,pb:12})}
  ${profTabs('Posts')}${solvePost({who:'lu',pb:true,lines:2,tags:null})}`});
S['18-perfil-privado-pendente'] = d=> screen('18 · Perfil · Privado, solicitação pendente',{dark:d,nav:'Explorar',children:`${topBar('@biacosta',{right:[['more','Mais opções']]})}
  ${profileHead({who:'bia',actionsRow:followBtn('Solicitado','secondary'),chips:row(`${ic('lock',13,'secondary',2)}${tx('Perfil privado',{size:13,color:'secondary'})}`,{gap:4,extra:'w="hug"'}),counts:false})}
  ${emptyState({icon:'clock',title:'Solicitação enviada',body:'Se Bia aprovar, você passa a ver os posts e os treinos que ela compartilha.',buttons:btn('Cancelar solicitação',{kind:'ghost'})})}`});
const followersBody = () => `${topBar('@ada')}${segTabs('128 seguidores','84 seguindo')}${pad(`${sp(12)}${searchField('Buscar seguidores')}${sp(6)}
  ${listRow('Solicitações para seguir',{icon:'userPlus',value:'3',dot:true})}
  ${['rafa','mio','lu','bia'].map(k=>person(k,`<Frame name="Remover" h={34} px={14} rounded={11} bg=${c('raised')} flex="row" items="center">${tx('Remover',{size:14,w:650})}</Frame>`)).join('')}`)}`;
S['19-seguidores'] = d=> screen('19 · Perfil · Seguidores',{dark:d,nav:'Perfil',children:followersBody()});
S['20-remover-seguidor'] = d=> screen('20 · Perfil · Remover seguidor',{dark:d,nav:'Perfil',children:followersBody(),overlay:`<Rectangle name="Fundo escurecido" position="absolute" x={0} y={0} w={390} h={844} bg=${c('scrim')} />
  <Frame name="Diálogo" position="absolute" x={20} y={236} w={350} flex="col" items="center" p={24} rounded={24} bg=${c('sheet')}>${avatar('rafa',56)}${sp(12)}${tx('Remover Rafa Lima?',{size:20,w:700,align:'center'})}${sp(8)}${tx('Rafa deixa de ver seus posts, vídeos e treinos, inclusive por links e itens salvos. Rafa não recebe aviso.',{size:15,color:'secondary',align:'center',fill:true,lh:'150%'})}${sp(20)}${btn('Remover seguidor',{kind:'danger'})}${sp(10)}${btn('Cancelar',{kind:'secondary'})}</Frame>`});
S['21-salvos'] = d=> screen('21 · Perfil · Salvos',{dark:d,nav:'Perfil',children:`${topBar('Salvos',{sub:'Só você vê'})}
  ${pad(notice('Quem publicou não sabe que você salvou. Se o acesso acabar, o item some da lista.',{icon:'lock'}),{pt:4,pb:12})}
  ${grid([tile('8.42','ocean'),tile('9.91','sunset'),tile('7.98','sunset'),`<Frame name="Lição salva" w={115} h={144} rounded={6} bg=${c('stage')} flex="col" justify="center" items="center" gap={4}>${cubeImg('sune',64)}${tx('Sune',{size:13,w:700})}</Frame>`,tile('11.02','night'),`<Frame name="Post de texto" w={115} h={144} rounded={6} bg=${c('raised')} flex="col" p={10} gap={6}>${tx('“Treine devagar, sem parar entre os pares.”',{size:12,w:550,fill:true,lh:'140%'})}${tx('@rafacube',{size:11,color:'secondary'})}</Frame>`])}`});
S['22-notificacoes'] = d=> screen('22 · Notificações',{dark:d,nav:'Início',children:`${topBar('Notificações')}${pad(`
  ${listRow('Solicitações para seguir',{icon:'userPlus',detail:'Mio Santos e mais 2',value:'3',dot:true})}${sp(6)}
  ${tx('Hoje',{size:17,w:700})}
  ${notif('lu',rich('Lu Martins',' reagiu com 🔥 ao seu post.'),'há 4 min',thumb())}
  ${notif('bia',rich('Bia Costa',' comentou: “Que cruz limpa! Você planeja tudo na inspeção?”'),'há 12 min',thumb())}
  ${notif('rafa',rich('Rafa Lima',' começou a seguir você.'),'há 1 h',followBtn('Seguir de volta','tint'))}
  ${sp(6)}${tx('Esta semana',{size:17,w:700})}
  ${notif('mio',rich('Mio Santos',' mencionou você: “@ada, esse é o Sune que eu falei.”'),'ter',thumb('night'))}
  ${row(`<Frame w={44} h={44} rounded={22} bg=${c('bestSurface')} flex="row" justify="center" items="center">${ic('cup',22,'bestInk',2)}</Frame><Frame flex="col" grow={1} gap={2}>${rich('Novo recorde pessoal',' de treino em 3×3: 8.42. Quer compartilhar?')}${tx('seg',{size:13,color:'secondary'})}</Frame>`,{gap:11,extra:'py={10}'})}`)}`});
// ---------- FLOW
S['F01-timer-resultado'] = d=> screen('F01 · Timer · Resultado',{dark:d,nav:'Timer',children:`${topBar('Timer',{right:[['history','Histórico']]})}
  ${pad(`<Frame w="fill" flex="col" items="center"><Frame name="Sessão" h={44} px={16} rounded={22} bg=${c('raised')} flex="row" items="center" gap={8}>${ic('cube',18)}${tx('3×3',{size:15,w:650})}<Rectangle w={1} h={16} bg=${c('divider')} />${tx('Sessão 04',{size:15,w:650})}${ic('down',16,'ink',2)}</Frame>${sp(20)}
  ${tx("U2 R' F2 L D2 B' U R2 F D'",{size:16,w:550,align:'center',ls:'2%'})}${tx("L2 B2 D F' R2 U' L2 B U2 R",{size:16,w:550,align:'center',ls:'2%'})}${sp(22)}
  <Text name="Tempo" font="Inter" size={112} weight={600} color=${c('ink')} letterSpacing="-4.5%" fontFeatures={{tnum:true}}>8.42</Text>
  ${chip('Recorde pessoal',{icon:'cup',kind:'best',size:13})}${sp(26)}
  <Frame name="Últimos 12" w="fill" flex="col" gap={10} p={16} rounded={20} bg=${c('raised')}>${row(`${tx('Últimos 12 solves',{size:15,w:650})}${spacer}${tx('Ver todos',{size:13,w:600,color:'link'})}`)}${chart()}${row(['Ao5:10.21','Ao12:10.87','Melhor:8.42'].map(s=>{const[a,b]=s.split(':');return `<Frame grow={1} flex="col" items="center" gap={2}>${tx(a,{size:13,color:'secondary'})}${tx(b,{size:20,w:650,tnum:true})}</Frame>`}).join(''))}</Frame>${sp(16)}
  ${btn('Compartilhar tempo',{icon:'share'})}${sp(10)}${saved('Salvo neste dispositivo')}</Frame>`,{pt:4})}`});
S['F02-rascunho'] = d=> screen('F02 · Publicar · Rascunho preenchido',{dark:d,children:`${draftTop()}${pad(`${authorLine()}${solveCard()}${sp(12)}${capField(false)}${sp(12)}${videoAdd}${checklist('todo')}${sp(4)}${settingsRows()}`)}`,overlay:bottomBar(`${btn('Revisar post')}${saved()}`)});
S['F03-adicionar-video'] = d=> screen('F03 · Publicar · Adicionar vídeo',{dark:d,children:`${draftTop()}${pad(`${authorLine()}${solveCard()}${sp(12)}${capField(false)}${sp(12)}${videoAdd}`)}`,overlay:sheet(`
  ${listRow('Gravar agora',{icon:'camera',detail:'Abre a câmera do dispositivo'})}${listRow('Escolher da galeria',{icon:'image',detail:'Vídeos salvos no dispositivo'})}${sp(10)}
  ${notice('Use um vídeo seu desta resolução. O vídeo mostra como foi, mas não torna o tempo oficial.',{icon:'info',kind:'tint'})}${sp(10)}
  ${tx('Use o vídeo completo da resolução, do início da inspeção até parar o tempo.',{size:13,color:'secondary',fill:true})}`,{title:'Adicionar vídeo',top:436})});
S['F04-enviando'] = d=> screen('F04 · Publicar · Vídeo enviando',{dark:d,children:`${draftTop()}${pad(`${authorLine()}${solveCard({video:vidAttached({state:'uploading'})})}${checklist('wait')}${sp(12)}${capField(true)}${sp(4)}${settingsRows()}`)}`,overlay:bottomBar(`${btn('Revisar post')}${saved('O envio continua enquanto você revisa','cloud')}`)});
S['F05-o-que-compartilhar'] = d=> screen('F05 · Publicar · O que compartilhar',{dark:d,children:`${draftTop()}${pad(`${authorLine()}${solveCard({video:vidAttached({state:'ready'})})}`)}`,overlay:sheet(`
  ${checkRow('Tempo e modalidade',{locked:true,detail:'Sempre aparecem em um post de resolução',value:'8.42 · 3×3'})}
  ${checkRow('Penalidade',{locked:true,detail:'Aparece sempre que existir',value:'Nenhuma'})}
  ${checkRow('Scramble')}${checkRow('Método',{checked:true,value:'CFOP'})}${checkRow('Cubo',{value:'GAN 12'})}
  ${checkRow('Ao5 da sessão',{value:'10.21'})}${checkRow('Ao12 da sessão',{value:'10.87'})}${sp(8)}
  ${notice('Só tempo e modalidade vêm marcados. Aqui a pessoa marcou o método. Notas e histórico da sessão nunca entram.',{icon:'lock'})}${sp(14)}${btn('Confirmar')}`,{title:'O que compartilhar',top:112})});
S['F06-audiencia'] = d=> screen('F06 · Publicar · Quem pode ver',{dark:d,children:`${draftTop()}${pad(`${authorLine()}${solveCard({video:vidAttached({state:'ready'})})}`)}`,overlay:sheet(`
  <Frame name="Opções" w="fill" flex="col" gap={8}>${radioRow('Todos os membros',{icon:'globe',detail:'Qualquer pessoa com conta no CubeCore'})}${radioRow('Seguidores aprovados',{icon:'people',selected:true,detail:'Só quem você aprovou. Padrão do seu perfil privado.'})}</Frame>${sp(12)}
  ${tx('Para manter só com você, feche e salve como rascunho.',{size:13,color:'secondary',fill:true})}${sp(16)}${btn('Confirmar')}`,{title:'Quem pode ver',top:446})});
S['F07-previa'] = d=> screen('F07 · Publicar · Prévia',{dark:d,children:`${topBar('Prévia',{sub:'Ninguém vê ainda'})}
  ${pad(notice('É assim que seu post aparece no feed.',{icon:'eye',kind:'tint'}),{pb:4})}
  ${solvePost({who:'ada',meta:'3×3 · CFOP · agora',pb:true,tags:null,last:true,bottom:false,more:false,text:'Primeiro sub-9 gravado! A cruz saiu do jeito que eu treinei.'})}
  ${pad(`${kv('Visível para','Seguidores aprovados')}${kv('Compartilha','Tempo, modalidade e método')}${kv('Fica privado','Scramble, cubo, médias e notas')}`)}`,overlay:bottomBar(`${btn('Publicar')}${row(tx('Voltar e editar',{size:15,w:650,color:'link'}),{justify:'center'})}`)});
S['F08-video-processando'] = d=> screen('F08 · Publicar · Vídeo processando',{dark:d,children:`${topBar('Prévia',{sub:'Ninguém vê ainda'})}
  ${pad(notice('O vídeo ainda está processando. Publicar libera quando ele ficar pronto. Nada sai sozinho.',{icon:'clock',kind:'tint'}),{pb:4})}
  ${solvePost({who:'ada',meta:'3×3 · CFOP · agora',pb:true,tags:null,last:true,bottom:false,more:false,solve:false,processing:'Processando vídeo',progress:0.8,text:'Primeiro sub-9 gravado! A cruz saiu do jeito que eu treinei.'})}
  ${pad(`${kv('Visível para','Seguidores aprovados')}${kv('Compartilha','Tempo, modalidade e método')}${kv('Selo Solve','Quando o vídeo ficar pronto')}`)}`,overlay:bottomBar(`${btn('Aguardando o vídeo',{disabled:true})}${row(tx('Salvar rascunho e sair',{size:15,w:650,color:'link'}),{justify:'center'})}`)});
S['F09-publicado'] = d=> screen('F09 · Publicar · Publicado no feed',{dark:d,nav:'Início',children:`${homeHeader()}${feedTabs('Seguindo')}${solvePost({who:'ada',meta:'3×3 · CFOP · agora',pb:true,tags:null,likes:'0',comments:'0',text:'Primeiro sub-9 gravado! A cruz saiu do jeito que eu treinei.'})}${textPost({text:F2L})}`,overlay:toast('Publicado para seguidores aprovados',{action:'Ver',y:676})});
S['F10-offline'] = d=> screen('F10 · Publicar · Offline',{dark:d,children:`${draftTop('Rascunho privado · offline')}${pad(`${notice('Você está offline. O rascunho fica salvo aqui e você publica quando a conexão voltar.',{icon:'cloudOff'})}${sp(4)}${authorLine()}${solveCard()}${sp(12)}${capField(true)}${sp(12)}${videoAdd}${checklist('todo')}`)}`,overlay:bottomBar(`${btn('Aguardando conexão',{disabled:true})}${saved('Rascunho salvo neste dispositivo')}`)});
S['F11-falha-envio'] = d=> screen('F11 · Publicar · Falha no envio',{dark:d,children:`${draftTop()}${pad(`${authorLine()}${solveCard({video:vidAttached({state:'failed'})})}${checklist('err')}${sp(10)}${notice('A conexão caiu durante o envio. O rascunho e o vídeo continuam salvos aqui.',{icon:'alert',kind:'danger'})}${sp(10)}${capField(true)}`)}`,overlay:bottomBar(`${btn('Revisar post')}${saved()}`)});
S['F12-sem-video'] = d=> screen('F12 · Publicar · Prévia sem vídeo',{dark:d,children:`${topBar('Prévia',{sub:'Ninguém vê ainda'})}
  ${pad(notice('Sem vídeo, o tempo aparece em um post normal, sem o selo Solve.',{icon:'info',kind:'tint',action:'Adicionar'}),{pb:4})}
  ${article(`${personRow('ada','3×3 · CFOP · agora',{more:false})}${timeCard({v:'8.42',stats:[['Método','CFOP']]})}<Frame w="fill" pt={10} pb={14}>${caption('Primeiro sub-9! Não gravei, mas fica o registro.')}</Frame>`,{last:true})}
  ${pad(`${kv('Visível para','Seguidores aprovados')}${kv('Compartilha','Tempo, modalidade e método')}${kv('Selo Solve','Não, falta vídeo')}`)}`,overlay:bottomBar(`${btn('Publicar')}${row(tx('Voltar e editar',{size:15,w:650,color:'link'}),{justify:'center'})}`)});
S['23-previa-post'] = d=> screen('23 · Composer · Prévia do post',{dark:d,children:`${topBar('Prévia',{sub:'Ninguém vê ainda'})}
  ${pad(notice('Todo post novo passa por aqui antes de publicar.',{icon:'eye',kind:'tint'}),{pb:4})}
  ${article(`${personRow('ada','agora',{more:false})}<Frame w="fill" pt={2} pb={14}>${caption('Qual cruz vocês treinam primeiro no OH? Estou entre branca e amarela.')}</Frame>`,{last:true})}
  ${pad(`${kv('Visível para','Todos os membros')}${kv('Tipo','Post de texto')}${kv('Pedir feedback','Sim')}`)}`,overlay:bottomBar(`${btn('Publicar')}${row(tx('Voltar e editar',{size:15,w:650,color:'link'}),{justify:'center'})}`)});
