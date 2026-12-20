import {put,exportPng,topLevel,ensurePage,DOC} from './build.mjs';
import {call} from './mcplib.mjs';
import {E} from './explore.mjs';
import * as X from './explore.mjs';
const PG=await ensurePage('01 · Explorações');
const only = process.argv[2];

const N = {
 A:{id:'FEED · A',title:'Mídia em destaque',tag:'O vídeo ocupa a largura toda em 4:5 e o tempo fica sobre a imagem, como em apps de vídeo curto.',
   metrics:[['posts por tela','1,2'],['tempo sem rolar','Sim'],['texto e lições','Fracos']],
   pros:['Vídeo e resultado causam impacto imediato.','Bom para descoberta em Para você.'],
   cons:['Posts de texto e lições parecem de segunda classe.','Texto branco sobre vídeo depende de sombra para ter contraste.','Rompe a anatomia aprovada no Studio (mídia dentro das margens).','O Seguindo vira vitrine e perde a conversa.'],
   verdict:'Guardar para um futuro modo imersivo de vídeos, não para o feed principal.'},
 B:{id:'FEED · B',title:'Atividade em destaque',tag:'O resultado vem primeiro, com miniatura do vídeo ao lado, como um registro de atividade.',
   metrics:[['posts por tela','2,4'],['tempo sem rolar','Sim'],['vídeo','Pequeno']],
   pros:['Alta densidade para quem acompanha muitos cubistas.','Os campos compartilhados ficam explícitos.','Funciona bem mesmo sem vídeo.'],
   cons:['O vídeo vira detalhe e o selo Solve perde sentido.','Parece planilha e fica menos social.','Miniatura pequena dificulta o toque e a leitura do cubo.'],
   verdict:'Útil como lista compacta no histórico do perfil, não como feed.'},
 C:{id:'FEED · C',title:'Equilíbrio',tag:'Evolui a anatomia aprovada: autor, mídia dentro das margens, faixa de resultado, legenda e ações.',recommended:true,
   metrics:[['posts por tela','1,6'],['tempo sem rolar','Sim'],['consistência','Alta']],
   pros:['Respeita o Studio aprovado e o protótipo atual.','Texto, lição, tempo e vídeo dividem a mesma estrutura.','Resultado fora do vídeo: contraste garantido no claro e no escuro.','Ações ficam na zona do polegar.'],
   cons:['Menos impacto visual que A.','Densidade média: rola mais que B.'],
   verdict:'Recomendada. Mantém a identidade e equilibra vídeo, resultado e conversa.'},
 SA:{id:'POST · S-A',title:'Faixa de resultado',tag:'Tempo, origem e recorde numa faixa logo abaixo do vídeo. Detalhes abrem numa folha.',recommended:true,
   metrics:[['contraste','AA fixo'],['penalidade','Visível'],['sem vídeo','Igual']],
   pros:['Contraste não depende do quadro do vídeo.','A mesma faixa serve para tempo sem vídeo.','Penalidade, origem e recorde cabem sem abreviar.'],
   cons:['Ocupa cerca de 40 px a mais por post.'],
   verdict:'Recomendada. Leitura rápida do tempo e detalhes sob demanda.'},
 SB:{id:'POST · S-B',title:'Resultado sobre o vídeo',tag:'Tempo como terço inferior sobre o vídeo, no estilo de transmissão de competição.',
   metrics:[['contraste','Variável'],['penalidade','Apertada'],['sem vídeo','Muda']],
   pros:['Visual de transmissão, compacto.','Libera altura para a legenda.'],
   cons:['Contraste depende do quadro do vídeo.','Chips viram abreviações (PR) e a penalidade disputa com a imagem.','Post sem vídeo precisa de outro layout.','Na reprodução, controles e texto se sobrepõem.'],
   verdict:'Guardar para um futuro player em tela cheia.'},
 KA:{id:'COMPOSER · K-A',title:'Composer único',tag:'Uma tela reúne legenda, vídeo e escolhas. Os detalhes abrem em folhas sobre o rascunho.',recommended:true,
   metrics:[['toques até a prévia','4'],['telas','1 + folhas'],['tipos de post','Todos']],
   pros:['O mesmo composer serve para texto, mídia e resolução.','O rascunho fica visível e é salvo o tempo todo.','O vídeo é enviado enquanto a pessoa escreve.','Prévia obrigatória só quando há resolução vinculada.'],
   cons:['Mais elementos numa tela só.','Exige bons padrões para não parecer formulário.'],
   verdict:'Recomendada. Rápido para quem publica sempre e claro sobre o que fica privado.'},
 KB:{id:'COMPOSER · K-B',title:'Composer em etapas',tag:'Assistente com quatro etapas: tempo, vídeo, campos e público.',
   metrics:[['toques até a prévia','6+'],['telas','4'],['tipos de post','Só tempo']],
   pros:['Guia bem quem publica pela primeira vez.','Cada decisão fica isolada.'],
   cons:['Lento para quem publica com frequência.','Não serve para texto: gera dois composers.','Voltar etapas tira o rascunho de vista.'],
   verdict:'Considerar só como ajuda na primeira publicação.'},
};
const B = [
 ['Exploração · Feed','Feed · três direções','A mesma timeline (Seguindo) em três hierarquias. Todas usam tokens, tipografia e navegação aprovados; muda só o peso entre vídeo, resultado e conversa.',['A','B','C'],0],
 ['Exploração · Post de resolução','Post de resolução · duas direções','Onde mora o tempo: numa faixa abaixo do vídeo ou sobre ele. O primeiro post mostra penalidade +2, o caso mais difícil.',['SA','SB'],1800],
 ['Exploração · Composer','Composer · duas direções','Um composer único com folhas, ou um assistente em etapas. Os dois partem do mesmo rascunho privado criado no Timer.',['KA','KB'],3600],
];
for(const [name,title,sub,keys,y] of B){
  if(only && !keys.includes(only) && only!==name) continue;
  const body = X.board(name,title,sub,keys.map(k=>[E[k],X.notes(N[k])]));
  const id = await put(PG,name,body,{x:0,y});
  await exportPng(PG,[id],`out/x-${keys.join('')}.png`,1);
  console.log('ok',name,id);
}
const tl = await topLevel(PG);
const junk = tl.filter(n=>n.name==='emoji-test').map(n=>n.id);
if(junk.length){ await call('delete_nodes',{document_id:DOC,page_id:PG,ids:junk}); console.log('deleted',junk); }
