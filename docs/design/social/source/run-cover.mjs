import * as U from './ui.mjs';
import {S} from './screens.mjs';
import {put,exportPng,ensurePage} from './build.mjs';
const {tx,ic,c,chip,logo}=U;
const PG=await ensurePage('00 · Capa');
const item=(n,t,d)=>`<Frame w="fill" flex="row" gap={14} items="start" py={10} strokeWeights={{bottom:1}} stroke=${c('divider')}>${tx(n,{size:14,w:700,color:'link',tnum:true})}<Frame flex="col" grow={1} gap={2}>${tx(t,{size:16,w:650})}${tx(d,{size:14,color:'secondary',fill:true,lh:'145%'})}</Frame></Frame>`;
const pr=(t,d)=>`<Frame flex="col" gap={4} w="fill">${tx(t,{size:16,w:700})}${tx(d,{size:14,color:'secondary',fill:true,lh:'150%'})}</Frame>`;
const body = `<Frame name="Capa" w="hug" flex="row" gap={56} p={72} rounded={36} bg="#F4F7F9">
 <Frame name="Texto" w={980} flex="col" gap={36}>
  <Frame flex="col" gap={14}><Frame flex="row" items="center" gap={12}>${logo(52)}${tx('CubeCore',{size:34,w:700,ls:'-5.5%'})}</Frame>
   ${tx('Experiência social',{size:64,w:700})}
   ${tx('Proposta de design para os pacotes BE4 e WEB4: feed, post de resolução, composer, Timer → publicação, perfil, interações e navegação. Para revisão do fundador. Os arquivos aprovados do Studio e do System continuam intocados.',{size:20,color:'secondary',fill:true,lh:'150%'})}</Frame>
  <Frame name="Índice" w="fill" flex="col">${tx('PÁGINAS',{size:12,w:700,color:'secondary',ls:'6%'})}
   ${item('01','Explorações','Feed A/B/C, post de resolução S-A/S-B e composer K-A/K-B, com prós, contras e recomendação.')}
   ${item('02','Componentes','15 conjuntos com variantes; claro no principal e escuro por instâncias.')}
   ${item('03','Light','34 telas da direção recomendada: feed, post, composer, perfil, interações e fluxo.')}
   ${item('04','Dark','As mesmas 34 telas no modo escuro, pela variável Three faces.')}
   ${item('05','Fluxos e navegação','Timer → publicação em dez etapas, estados alternativos e arquitetura do MVP.')}</Frame>
  <Frame name="Princípios" w="fill" flex="col" gap={16}>${tx('PRINCÍPIOS',{size:12,w:700,color:'secondary',ls:'6%'})}
   <Frame w="fill" flex="row" gap={28}><Frame grow={1} flex="col" gap={16}>${pr('Conteúdo antes de enfeite','Sem cartões dentro de cartões. Divisória só entre posts, sombra só em camadas flutuantes.')}${pr('Resultado legível em um olhar','Tempo grande com ponto decimal, origem e recorde numa faixa abaixo da mídia.')}${pr('Publicar é sempre uma escolha','O Timer salva treino privado. Nada sai sem rascunho, prévia e toque em Publicar.')}</Frame>
   <Frame grow={1} flex="col" gap={16}>${pr('A pessoa controla o que sai','Campos opcionais desmarcados por padrão. Notas e histórico da sessão nunca saem.')}${pr('Evidência sem confusão','Timer, vídeo e WCA são coisas diferentes. Só a WCA é oficial.')}${pr('Uma mão, um polegar','Ações principais na metade inferior, alvos de 44 px, folhas em vez de telas novas.')}</Frame></Frame></Frame>
  <Frame name="Legenda de origem" w="fill" flex="col" gap={12}>${tx('ORIGEM DO TEMPO E SELO',{size:12,w:700,color:'secondary',ls:'6%'})}
   <Frame flex="row" gap={10} items="center">${chip('Timer',{icon:'timer'})}${chip('Manual',{icon:'edit',kind:'neutral'})}${chip('WCA oficial',{icon:'globe',kind:'success'})}${chip('Recorde pessoal',{icon:'cup',kind:'best'})}<Frame flex="row" items="center" gap={4} px={9} py={5} rounded={9} bg="#081D32C9">${ic('play',11,'#FFFFFF')}${tx('Solve',{size:12,w:600,color:'#FFFFFF'})}</Frame></Frame>
   ${tx('O selo Solve exige vídeo pronto, modalidade e tempo. Ninguém marca o próprio tempo como oficial: só resultados importados da WCA, com data, levam a origem WCA.',{size:14,color:'secondary',fill:true,lh:'150%'})}</Frame>
 </Frame>
 <Frame name="Amostra" flex="row" gap={24} items="start">${S['01-feed-seguindo'](false)}${S['01-feed-seguindo'](true)}</Frame>
</Frame>`;
const id=await put(PG,'Capa',body,{x:0,y:0});
for(const sc of [1,0.7,0.5]){ try{ await exportPng(PG,[id],'out/cover.png',sc); console.log('scale',sc); break;}catch(e){} }
console.log('ok',id);
