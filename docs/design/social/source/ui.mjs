import {avatarSvg,bannerSvg,P} from './art.mjs';
import {scalePath} from './pathscale.mjs';
export {P};
export const TOK = {
 surface:['#FFFFFF','#0B121C'], raised:['#F1F5F7','#172634'], ink:['#102436','#F6F9FB'], secondary:['#536574','#A3B3C2'],
 divider:['#E0E7EB','#273847'], primary:['#102436','#FFBE17'], onPrimary:['#FFFFFF','#0B121C'], link:['#00699D','#82D1FD'],
 tint:['#E5F3FB','#163953'], bestInk:['#805000','#FFD570'], bestSurface:['#FFF2CD','#372C18'], stage:['#EDF4F8','#152537'],
 success:['#126449','#71DFAC'], successSurface:['#E4F6EF','#11382F'], danger:['#AC2E27','#FF9E93'], dangerSurface:['#FFF0EB','#41252A'],
 stroke:['#74828D','#8498AC'], disabled:['#E4E9ED','#2C3B49'], onDisabled:['#53616A','#ABBDCB'], navMark:['#00699D','#FFBE17'],
 tabMark:['#FFBE17','#FFBE17'], toastAction:['#FFD570','#00699D'], heart:['#E0482A','#FF7A5C'], scrim:['#0B121C66','#000000A6'], skeleton:['#E9EEF1','#1A2938'],
 board:['#E9EEF1','#060B12'], boardInk:['#102436','#F6F9FB'], boardMuted:['#536574','#A3B3C2'], sheet:['#FFFFFF','#132130'],
};
export const PRE = `const t = defineVars('Three faces', {${Object.entries(TOK).map(([k,v])=>`'Color/${k}':'${v[0]}'`).join(',')}}, { mode: 'Light' })
const dk = defineMode(t, 'Dark', {${Object.entries(TOK).map(([k,v])=>`'Color/${k}':'${v[1]}'`).join(',')}})
`;
export const c = k => k.startsWith('#') ? `"${k}"` : `{t['Color/${k}']}`;
export const ICONS = {
  home:"M3 10 12 3l9 7v9a2 2 0 0 1-2 2h-5v-7h-4v7H5a2 2 0 0 1-2-2Z",
  explore:"M21.5 12a9.5 9.5 0 1 1-19 0 9.5 9.5 0 1 1 19 0ZM16 8l-2.5 5.5L8 16l2.5-5.5Z",
  timer:"M20 14a8 8 0 1 1-16 0 8 8 0 1 1 16 0ZM12 6V2M9 2h6m3 6 2-2m-8 8 3-3",
  learn:"M12 6C9 4 6 4 2 5v14c4-1 7-1 10 1 3-2 6-2 10-1V5c-4-1-7-1-10 1v14",
  profile:"M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM4 21v-2a5 5 0 0 1 5-5h6a5 5 0 0 1 5 5v2",
  plus:"M5 12h14M12 5v14", send:"M21 3 3 10l8 3 3 8 7-18Zm0 0L11 13",
  bell:"M5 10a7 7 0 0 1 14 0q0 5 2 7H3q2-2 2-7M10 21h4",
  heart:"M20.8 5.8a5 5 0 0 0-7 0L12 7.6l-1.8-1.8a5 5 0 0 0-7 7L12 21l8.8-8.2a5 5 0 0 0 0-7Z",
  save:"M6 4q0-1 1-1h10q1 0 1 1v17l-6-4-6 4Z",
  comment:"M21 11.5a9 9 0 0 1-9 9 9 9 0 0 1-4-.9L3 21l1.4-5A9 9 0 1 1 21 11.5Z",
  more:"M5 12h.01M12 12h.01M19 12h.01", back:"M20 12H4m7-7-7 7 7 7", right:"m10 6 6 6-6 6", down:"m6 9 6 6 6-6", up:"m6 15 6-6 6 6",
  play:"M7 4.5v15L19 12Z", pause:"M7 5h3.5v14H7ZM13.5 5H17v14h-3.5Z",
  restart:"M3 4v6h6M3 10a9 9 0 1 1 2 8", shuffle:"M3 6h2c6 0 8 12 14 12h2m-3-3 3 3-3 3M3 18h2c2 0 3-1 4-3m6-6c1-2 2-3 4-3h2m-3-3 3 3-3 3",
  check:"m5 12 4 4L19 6", close:"M6 6l12 12M18 6 6 18",
  share:"M12 15V3m-4 4 4-4 4 4M5 10H4v9q0 2 2 2h12q2 0 2-2v-9h-1",
  cup:"M7 4h10v5a5 5 0 0 1-10 0Zm0 1H3v2a4 4 0 0 0 4 4m10-6h4v2a4 4 0 0 1-4 4m-5 3v6m-4 0h8",
  settings:"M3 6h5m4 0h9M3 18h10m4 0h4M12 6a2 2 0 1 1-4 0 2 2 0 1 1 4 0Zm5 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0Z",
  lock:"M5 10h14v11H5Zm3 0V7a4 4 0 0 1 8 0v3m-4 5v2",
  globe:"M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM3 12h18m-9-9q-8 9 0 18 8-9 0-18Z",
  search:"M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0Zm-2 5 6 6", eye:"M2 12Q12-3 22 12 12 27 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z",
  cube:"M12 2 3 7v10l9 5 9-5V7ZM3 7l9 5 9-5m-9 5v10", expand:"M3 9V3h6m6 0h6v6m0 6v6h-6M9 21H3v-6",
  mute:"M11 4 5 9H2v6h3l6 5ZM16 9l6 6m-6 0 6-6", volume:"M11 4 5 9H2v6h3l6 5ZM15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13",
  cloud:"M7 18a5 5 0 0 1-1-10 7 7 0 0 1 13 2 4 4 0 0 1-1 8M9 16l3 3 5-6", cloudOff:"M7 18a5 5 0 0 1-1-10 7 7 0 0 1 1.5-1.8M10.5 4.6A7 7 0 0 1 19 10a4 4 0 0 1 1.6 7.4M3 3l18 18",
  people:"M13 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM2 20a7 6 0 0 1 14 0M17 5q5 3 0 6m1 4q4 1 4 5",
  history:"M3 4v6h6M3 10a9 9 0 1 1 2 8M12 7v6l3 2",
  inbox:"M3 13h5l2 3h4l2-3h5M5.5 5h13L21 13v6a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-6Z",
  image:"M3 5h18v14H3ZM3 16l5-5 4 4 3-3 6 6M15.5 8.5h.01", video:"M3 6h12v12H3ZM15 10l6-3v10l-6-3",
  link:"M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1",
  download:"M12 3v12m-5-5 5 5 5-5M4 21h16", info:"M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM12 11v6M12 7.5h.01",
  alert:"M12 3 2 20h20ZM12 10v4M12 17h.01", refresh:"M21 12a9 9 0 1 1-3-6.7L21 8M21 3v5h-5",
  edit:"M4 20h4L19 9l-4-4L4 16ZM13.5 6.5l4 4", trash:"M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3",
  userPlus:"M14 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM2 21v-2a5 5 0 0 1 5-5h6M19 8v6M16 11h6",
  userX:"M14 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM2 21v-2a5 5 0 0 1 5-5h6M17 9l5 5m0-5-5 5",
  clock:"M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM12 7v5l3 2", sparkle:"M12 3l2 6 6 2-6 2-2 6-2-6-6-2 6-2Z",
  hash:"M5 9h14M4 15h14M10 3 8 21M16 3l-2 18", grid:"M4 4h7v7H4ZM13 4h7v7h-7ZM4 13h7v7H4ZM13 13h7v7h-7Z",
  flag:"M5 21V4h12l-2 4 2 4H5", mail:"M3 5h18v14H3ZM3 6l9 7 9-7", chart:"M4 20V10m8 10V4m8 16v-7",
  question:"M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6v.6M12 17h.01",
  shield:"M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6Z", award:"M18 9a6 6 0 1 1-12 0 6 6 0 1 1 12 0ZM8.5 14 7 22l5-3 5 3-1.5-8",
  camera:"M3 8h4l2-3h6l2 3h4v12H3ZM16 13.5a4 4 0 1 1-8 0 4 4 0 1 1 8 0Z", minus:"M5 12h14",
};
const FILLED = new Set(['play','pause']);
export function ic(name,size=24,color='ink',sw){ if(!ICONS[name]) throw new Error('icon '+name); const d=scalePath(ICONS[name],size/24);
  if(FILLED.has(name)) return `<Vector name="Icon/${name}" w={${size}} h={${size}} d="${d}" bg=${c(color)} />`;
  const w = sw ?? (name==='more'?3.5:1.85);
  return `<Vector name="Icon/${name}" w={${size}} h={${size}} d="${d}" stroke=${c(color)} strokeWidth={${w}} strokeCap="round" strokeJoin="round" />`; }
export const esc = s => String(s).replace(/[{}<>]/g, m=>({'{':'&#123;','}':'&#125;','<':'&lt;','>':'&gt;'}[m]));
export function tx(s,{size=15,w=400,color='ink',ls,lh,align,name,fill,tnum,maxLines,extra=''}={}){
  const lsv = ls ?? (size>=28?'-4.5%': size>=18?'-3%':'-1.5%');
  return `<Text${name?` name="${name}"`:''} font="Inter" size={${size}} weight={${w}} color=${c(color)} letterSpacing="${lsv}"${lh?` lineHeight="${lh}"`:''}${align?` textAlign="${align}"`:''}${fill?` w="fill"`:''}${tnum?` fontFeatures={{tnum:true}}`:''}${maxLines?` maxLines={${maxLines}} truncate`:''} ${extra}>${esc(s)}</Text>`; }
export function avatar(key,size=44){ return `<Frame name="Avatar/${P[key].name}" w={${size}} h={${size}} rounded={${size/2}} overflow="hidden">${avatarSvg(key).replace('<svg ',`<svg w={${size}} h={${size}} `)}</Frame>`; }
export function logo(size=34){ return `<svg name="Three faces" w={${size}} h={${size}} viewBox="0 0 40 40"><path fill="#FFBE17" d="M18.97 1.86 Q20 1.31 21.03 1.86 L26.62 4.85 Q27.65 5.4 26.62 5.95 L21.03 8.94 Q20 9.49 18.97 8.94 L13.38 5.95 Q12.35 5.4 13.38 4.85ZM27.57 6.46 Q28.6 5.91 29.63 6.46 L35.22 9.45 Q36.25 10 35.22 10.55 L29.63 13.54 Q28.6 14.09 27.57 13.54 L21.98 10.55 Q20.95 10 21.98 9.45ZM10.37 6.46 Q11.4 5.91 12.43 6.46 L18.02 9.45 Q19.05 10 18.02 10.55 L12.43 13.54 Q11.4 14.09 10.37 13.54 L4.78 10.55 Q3.75 10 4.78 9.45ZM18.97 11.06 Q20 10.51 21.03 11.06 L26.62 14.05 Q27.65 14.6 26.62 15.15 L21.03 18.14 Q20 18.69 18.97 18.14 L13.38 15.15 Q12.35 14.6 13.38 14.05Z"/><path fill="#FA5B1C" d="M3.27 11.97 Q3.27 10.79 4.31 11.34 L9.89 14.33 Q10.93 14.89 10.93 16.06 L10.93 22.43 Q10.93 23.61 9.89 23.06 L4.31 20.07 Q3.27 19.51 3.27 18.34ZM11.87 16.57 Q11.87 15.39 12.91 15.94 L18.49 18.93 Q19.53 19.49 19.53 20.66 L19.53 27.03 Q19.53 28.21 18.49 27.66 L12.91 24.67 Q11.87 24.11 11.87 22.94ZM3.27 21.77 Q3.27 20.59 4.31 21.14 L9.89 24.13 Q10.93 24.69 10.93 25.86 L10.93 32.23 Q10.93 33.41 9.89 32.86 L4.31 29.87 Q3.27 29.31 3.27 28.14ZM11.87 26.37 Q11.87 25.19 12.91 25.74 L18.49 28.73 Q19.53 29.29 19.53 30.46 L19.53 36.83 Q19.53 38.01 18.49 37.46 L12.91 34.47 Q11.87 33.91 11.87 32.74Z"/><path fill="#00699D" d="M20.47 20.66 Q20.47 19.49 21.51 18.93 L27.09 15.94 Q28.13 15.39 28.13 16.57 L28.13 22.94 Q28.13 24.11 27.09 24.67 L21.51 27.66 Q20.47 28.21 20.47 27.03ZM29.07 16.06 Q29.07 14.89 30.11 14.33 L35.69 11.34 Q36.73 10.79 36.73 11.97 L36.73 18.34 Q36.73 19.51 35.69 20.07 L30.11 23.06 Q29.07 23.61 29.07 22.43ZM20.47 30.46 Q20.47 29.29 21.51 28.73 L27.09 25.74 Q28.13 25.19 28.13 26.37 L28.13 32.74 Q28.13 33.91 27.09 34.47 L21.51 37.46 Q20.47 38.01 20.47 36.83ZM29.07 25.86 Q29.07 24.69 30.11 24.13 L35.69 21.14 Q36.73 20.59 36.73 21.77 L36.73 28.14 Q36.73 29.31 35.69 29.87 L30.11 32.86 Q29.07 33.41 29.07 32.23Z"/></svg>`; }
// media poster
export function poster({w=350,h=238,variant='ocean',cube='turn',solve=true,duration='0:12',state='paused',progress=0.42,radius=20,name='Vídeo',processing=false}={}){
  const bw = Math.max(w, h*700/420), bh = bw*420/700, bx=(w-bw)/2, by=(h-bh)/2;
  const cs = Math.min(w,h*1.25)*0.6, cx=(w-cs)/2+ w*0.04, cy=(h-cs)/2;
  let k = `<Frame name="${name}" w={${w}} h={${h}} rounded={${radius}} overflow="hidden" bg="#00699D">`;
  k += `<Frame name="Arte" x={${bx.toFixed(1)}} y={${by.toFixed(1)}} w={${bw.toFixed(1)}} h={${bh.toFixed(1)}}>${bannerSvg(variant).replace('<svg ',`<svg w={${bw.toFixed(1)}} h={${bh.toFixed(1)}} `)}</Frame>`;
  k += `<Rectangle name="IMG:${cube}" x={${cx.toFixed(1)}} y={${cy.toFixed(1)}} w={${cs.toFixed(1)}} h={${cs.toFixed(1)}} rotate={13} bg="#00000000" />`;
  k += `<Rectangle name="Sombra inferior" x={0} y={${(h*0.55).toFixed(1)}} w={${w}} h={${(h*0.45).toFixed(1)}} fills={[linearGradient([['#001D3900',0],['#001D398C',1]],{transform:[[0,1,0],[-1,0,1]]})]} />`;
  if(solve) k += `<Frame name="Selo Solve" x={12} y={12} flex="row" items="center" gap={4} px={9} py={5} rounded={9} bg="#081D32C9">${ic('play',11,'#FFFFFF')}${tx('Solve',{size:12,w:600,color:'#FFFFFF',ls:'1%'})}</Frame>`;
  if(processing){
    k += `<Rectangle name="Véu" x={0} y={0} w={${w}} h={${h}} bg="#081D32A6" />`;
    k += `<Frame name="Processando" x={0} y={${h/2-28}} w={${w}} flex="col" items="center" gap={8}>${tx(processing,{size:13,w:600,color:'#FFFFFF'})}<Frame w={160} h={4} rounded={2} bg="#FFFFFF40"><Rectangle w={${(160*progress).toFixed(0)}} h={4} rounded={2} bg="#FFBE17" /></Frame></Frame>`;
  } else if(state==='paused'){
    k += `<Frame name="Reproduzir" x={${w/2-26}} y={${h/2-26}} w={52} h={52} rounded={26} bg="#081D32B3" stroke="#FFFFFF73" strokeWidth={1} flex="row" justify="center" items="center" pl={3}>${ic('play',22,'#FFFFFF')}</Frame>`;
    if(duration) k += `<Frame name="Duração" x={${w-12-44}} y={${h-12-26}} w={44} h={26} rounded={9} bg="#081D32C9" flex="row" justify="center" items="center">${tx(duration,{size:12,w:600,color:'#FFFFFF',tnum:true,ls:'1%'})}</Frame>`;
  } else if(state==='playing' || state==='muted'){
    k += `<Frame name="Som" x={12} y={${h-12-36}} w={36} h={36} rounded={18} bg="#081D32C9" flex="row" justify="center" items="center">${ic(state==='muted'?'mute':'volume',18,'#FFFFFF')}</Frame>`;
    k += `<Frame name="Tempo restante" x={${w-12-44}} y={${h-12-31}} w={44} h={26} rounded={9} bg="#081D32C9" flex="row" justify="center" items="center">${tx('0:07',{size:12,w:600,color:'#FFFFFF',tnum:true,ls:'1%'})}</Frame>`;
    k += `<Rectangle name="Trilha" x={0} y={${h-3}} w={${w}} h={3} bg="#FFFFFF40" /><Rectangle name="Progresso" x={0} y={${h-3}} w={${(w*progress).toFixed(0)}} h={3} bg="#FFBE17" />`;
  }
  return k + `</Frame>`;
}
export function cubeImg(name='turn',size=56){ return `<Rectangle name="IMG:${name}" w={${size}} h={${size}} bg="#00000000" />`; }
// ---------- chrome
export function homeHeader({dot=true,msgDot=false}={}){
  return `<Frame name="Cabeçalho" w="fill" h={64} flex="row" items="center" justify="between" pl={20} pr={8} pt={4}>
  <Frame name="Marca" flex="row" items="center" gap={6}>${logo(32)}${tx('CubeCore',{size:23,w:700,ls:'-5.5%'})}</Frame>
  <Frame name="Ações" flex="row" items="center">${iconBtn('plus','Criar post')}${iconBtn('bell','Notificações',dot)}${iconBtn('inbox','Mensagens',msgDot)}</Frame></Frame>`;
}
export function iconBtn(icon,label,dot=false,color='ink',size=22){
  return `<Frame name="${label}" w={44} h={44} flex="row" justify="center" items="center">${ic(icon,size,color)}${dot?`<Ellipse name="Indicador" x={27} y={9} w={9} h={9} bg="#FA5B1C" stroke=${c('surface')} strokeWidth={2} />`:''}</Frame>`;
}
export function topBar(title,{left='back',right=[],sub}={}){
  const r = right.map(x=> typeof x==='string' ? x : iconBtn(x[0],x[1],x[2])).join('');
  return `<Frame name="Barra superior" w="fill" h={64} flex="row" items="center" justify="between" px={11} pt={4}>
  <Frame name="Esquerda" w={88} flex="row" items="center">${left? iconBtn(left, left==='back'?'Voltar':'Fechar'):''}</Frame>
  <Frame name="Título" flex="col" items="center" grow={1}>${tx(title,{size:17,w:650,ls:'-3%'})}${sub?tx(sub,{size:12,w:500,color:'secondary',ls:'0%'}):''}</Frame>
  <Frame name="Direita" w={88} flex="row" items="center" justify="end">${r}</Frame></Frame>`;
}
export function feedTabs(active='Seguindo'){
  const tab=(l)=>{const a=l===active; return `<Frame name="Aba ${l}" h={48} flex="col" justify="center" items="center"><Frame flex="col" items="center" h={48} justify="center">${tx(l,{size:15,w:a?700:500,color:a?'ink':'secondary'})}</Frame>${a?`<Rectangle name="Indicador" position="absolute" x={0} y={45} w={${l==='Seguindo'?67:68}} h={3} rounded={2} bg=${c('tabMark')} />`:''}</Frame>`;};
  return `<Frame name="Abas Seguindo · Para você" w="fill" h={49} flex="row" justify="center" gap={26} strokeWeights={{bottom:1}} stroke=${c('divider')}>${tab('Seguindo')}${tab('Para você')}</Frame>`;
}
const NAV=[['home','Início'],['explore','Explorar'],['timer','Timer'],['learn','Aprender'],['profile','Perfil']];
export function bottomNav(active='Início'){
  return `<Frame name="Navegação inferior" w="fill" h={78} flex="row" px={5} pt={6} pb={14} bg=${c('surface')} strokeWeights={{top:1}} stroke=${c('divider')}>${NAV.map(([i,l])=>{const a=l===active;return `<Frame name="${l}" grow={1} h="fill" flex="col" items="center" justify="center" gap={4}>${a?`<Rectangle name="Marca ativa" position="absolute" x={${(390-10)/5/2-15}} y={-7} w={30} h={3} roundedBL={4} roundedBR={4} bg=${c('navMark')} />`:''}${ic(i,24,a?'link':'secondary',a?2.35:1.85)}${tx(l,{size:11,w:a?700:500,color:a?'link':'secondary',ls:'0%'})}</Frame>`}).join('')}</Frame>`;
}
// screen wrapper: content scroll area + optional nav
export function screen(name,{children,nav,bg='surface',dark=false,overlay=''}){
  return `<Frame name="${name}"${dark?' mode={dk}':''} w={390} h={844} flex="col" bg=${c(bg)} overflow="hidden" rounded={0}>
  <Frame name="Conteúdo" w="fill" grow={1} flex="col" overflow="hidden">${children}</Frame>
  ${nav?bottomNav(nav):''}${overlay}</Frame>`;
}
// ---------- atoms
export function chip(label,{icon,kind='tint',size=12}={}){
  const map={tint:['tint','link'],best:['bestSurface','bestInk'],neutral:['raised','ink'],success:['successSurface','success'],danger:['dangerSurface','danger'],solid:['primary','onPrimary'],outline:['surface','ink']};
  const [bg,fg]=map[kind];
  return `<Frame name="Selo ${label}" flex="row" items="center" gap={5} px={9} py={4} rounded={8} bg=${c(bg)}${kind==='outline'?` stroke=${c('divider')} strokeWidth={1}`:''}>${icon?ic(icon,13,fg,2.1):''}${tx(label,{size,w:650,color:fg,ls:'-1%'})}</Frame>`;
}
export function btn(label,{kind='primary',icon,w='fill',h=52,disabled=false}={}){
  const map={primary:['primary','onPrimary'],secondary:['raised','ink'],tint:['tint','link'],danger:['dangerSurface','danger'],ghost:['#00000000','link'],disabled:['disabled','onDisabled']};
  const [bg,fg]=map[disabled?'disabled':kind];
  return `<Frame name="Botão ${label}" w=${typeof w==='number'?`{${w}}`:`"${w}"`} h={${h}} rounded={15} bg=${c(bg)} flex="row" justify="center" items="center" gap={9} px={14}>${icon?ic(icon,20,fg,2):''}${tx(label,{size:16,w:650,color:fg,ls:'-2%'})}</Frame>`;
}
export function time(v,{size=30,unit=true,color='ink'}={}){
  return `<Text name="Tempo" font="Inter" size={${size}} weight={700} color=${c(color)} letterSpacing="-5.5%" fontFeatures={{tnum:true}}>${v}${unit?`<Span size={${Math.round(size*0.7)}} weight={650}> s</Span>`:''}</Text>`;
}
export const div = (inset=0) => `<Frame name="Divisória" w="fill" h={1} px={${inset}}><Rectangle w="fill" h={1} bg=${c('divider')} /></Frame>`;
export function personRow(key,meta,{more=true,right='',size=44}={}){
  return `<Frame name="Autor" w="fill" flex="row" items="center" gap={11} pt={16} pb={13}>${avatar(key,size)}<Frame flex="col" grow={1} gap={1}>${tx(P[key].name,{size:15,w:650})}${tx(meta,{size:13,w:450,color:'secondary'})}</Frame>${right}${more?`<Frame name="Mais opções" w={44} h={44} flex="row" justify="center" items="center" pl={10}>${ic('more',22,'ink')}</Frame>`:''}</Frame>`;
}
export function actions({likes='124',comments='18',liked=false,saved=false,reaction=null}={}){
  const heartIcon = liked ? `<Vector name="Icon/heart" w={24} h={24} d="${ICONS.heart}" bg=${c('heart')} stroke=${c('heart')} strokeWidth={1.85} strokeJoin="round" />` : ic('heart',24);
  const saveIcon = saved ? `<Vector name="Icon/save" w={24} h={24} d="${ICONS.save}" bg=${c('link')} stroke=${c('link')} strokeWidth={1.85} strokeJoin="round" />` : ic('save',24);
  const react = reaction ? `<Frame name="Reação" w={24} h={24} flex="row" justify="center" items="center">${tx(reaction,{size:19,ls:'0%'})}</Frame>` : heartIcon;
  return `<Frame name="Ações do post" w="fill" h={44} flex="row" items="center" gap={17}>
   <Frame name="Reagir" flex="row" items="center" gap={6} h={44}>${react}${tx(likes,{size:14,w:600,tnum:true,color:liked||reaction?'ink':'ink'})}</Frame>
   <Frame name="Comentar" flex="row" items="center" gap={6} h={44}>${ic('comment',24)}${tx(comments,{size:14,w:600,tnum:true})}</Frame>
   <Frame name="Compartilhar" w={36} h={44} flex="row" items="center">${ic('send',23)}</Frame>
   <Frame w="fill" h={1} grow={1} />
   <Frame name="Salvar" w={44} h={44} flex="row" justify="end" items="center">${saveIcon}</Frame></Frame>`;
}
export function hashtags(tags){ return `<Frame name="Hashtags" flex="row" gap={10} pt={4}>${tags.map(h=>tx(h,{size:14,w:550,color:'link'})).join('')}</Frame>`; }
export function caption(s,{lines}={}){ return tx(s,{size:15,fill:true,lh:'155%',maxLines:lines}); }
export function article(inner,{pb=8,last=false}={}){ return `<Frame name="Post" w="fill" flex="col" px={20} pb={${pb}}${last?'':` strokeWeights={{bottom:1}} stroke=${c('divider')}`}>${inner}</Frame>`; }
export function resultRow(v,{source='Timer',pb=false,right=null,penalty,event}={}){
  const srcIcon = source==='Timer'?'timer': source==='Manual'?'edit':'globe';
  return `<Frame name="Resultado" w="fill" flex="row" items="center" gap={10} pt={12} pb={4}>${time(v)}${penalty?chip(penalty,{kind:'danger'}):''}${chip(source,{icon:srcIcon,kind:source.startsWith('WCA')?'success':source==='Manual'?'neutral':'tint'})}${pb?chip('Recorde pessoal',{icon:'cup',kind:'best'}):''}<Frame name="Espaçador" grow={1} h={1} />${right?tx(right,{size:13,w:600,color:'secondary'}):''}</Frame>`;
}
export function notice(text,{kind='neutral',icon='info',action}={}){
  const map={neutral:['raised','ink','secondary'],tint:['tint','link','link'],success:['successSurface','success','success'],danger:['dangerSurface','danger','danger'],best:['bestSurface','bestInk','bestInk']};
  const [bg,fg,icc]=map[kind];
  return `<Frame name="Aviso" w="fill" flex="row" items="center" gap={10} px={14} py={12} rounded={14} bg=${c(bg)}>${ic(icon,20,icc,2)}${tx(text,{size:13,w:500,color:fg,fill:true,lh:'145%'})}${action?tx(action,{size:13,w:700,color:'link'}):''}</Frame>`;
}
export const sp = (h) => `<Frame name="Espaço" w={1} h={${h}} />`;
export function sheet(inner,{title,top=360,grabber=true,dim=true,pad=20}={}){
  return `${dim?`<Rectangle name="Fundo escurecido" position="absolute" x={0} y={0} w={390} h={844} bg=${c('scrim')} />`:''}<Frame name="Folha" position="absolute" x={0} y={${top}} w={390} h={${844-top}} flex="col" bg=${c('sheet')} roundedTL={24} roundedTR={24} px={${pad}} pb={28} gap={0}>${grabber?`<Frame w="fill" h={22} flex="row" justify="center" items="center"><Rectangle name="Alça" w={36} h={5} rounded={3} bg=${c('divider')} /></Frame>`:''}${title?`<Frame w="fill" flex="row" items="center" justify="between" pb={8}>${tx(title,{size:19,w:700})}<Frame w={44} h={44} flex="row" justify="end" items="center">${ic('close',22,'secondary')}</Frame></Frame>`:''}${inner}</Frame>`;
}
export function checkRow(label,{checked=false,locked=false,detail,value}={}){
  const box = locked ? `<Frame name="Fixo" w={24} h={24} flex="row" justify="center" items="center">${ic('lock',18,'secondary',2)}</Frame>`
    : checked ? `<Frame name="Caixa marcada" w={24} h={24} rounded={7} bg=${c('link')} flex="row" justify="center" items="center">${ic('check',16,'surface',2.6)}</Frame>`
    : `<Frame name="Caixa" w={24} h={24} rounded={7} stroke=${c('stroke')} strokeWidth={1.75} />`;
  return `<Frame name="Opção ${label}" w="fill" flex="row" items="center" gap={14} py={11} minH={52}><Frame flex="col" grow={1} gap={2}>${tx(label,{size:15,w:550})}${detail?tx(detail,{size:13,color:'secondary',fill:true}):''}</Frame>${value?tx(value,{size:15,w:600,tnum:true,color:'secondary'}):''}${box}</Frame>`;
}
export function radioRow(label,{selected=false,icon,detail}={}){
  return `<Frame name="Opção ${label}" w="fill" flex="row" items="center" gap={12} px={14} py={12} rounded={15} bg=${selected?c('tint'):c('#00000000')}${selected?'':` stroke=${c('divider')} strokeWidth={1}`}>${icon?ic(icon,22,selected?'link':'ink'):''}<Frame flex="col" grow={1} gap={2}>${tx(label,{size:15,w:selected?650:550,color:selected?'link':'ink'})}${detail?tx(detail,{size:13,color:'secondary',fill:true,lh:'140%'}):''}</Frame>${selected?`<Frame w={22} h={22} rounded={11} bg=${c('link')} flex="row" justify="center" items="center"><Ellipse w={8} h={8} bg=${c('surface')} /></Frame>`:`<Ellipse w={22} h={22} stroke=${c('stroke')} strokeWidth={1.75} />`}</Frame>`;
}
export function listRow(label,{icon,value,detail,chevron=true,color='ink',dot}={}){
  return `<Frame name="Linha ${label}" w="fill" flex="row" items="center" gap={12} py={10} minH={52}>${icon?`<Frame w={40} h={40} rounded={12} bg=${c('raised')} flex="row" justify="center" items="center">${ic(icon,20,color==='danger'?'danger':'ink')}</Frame>`:''}<Frame flex="col" grow={1} gap={2}>${tx(label,{size:15,w:550,color})}${detail?tx(detail,{size:13,color:'secondary',fill:true}):''}</Frame>${value?tx(value,{size:14,w:500,color:'secondary'}):''}${dot?`<Ellipse w={8} h={8} bg="#FA5B1C" />`:''}${chevron?ic('right',20,'secondary'):''}</Frame>`;
}
export function toggle(on){ return on?`<Frame name="Chave ligada" w={44} h={26} rounded={13} bg=${c('link')} px={3} flex="row" items="center" justify="end"><Ellipse w={20} h={20} bg="#FFFFFF" /></Frame>`:`<Frame name="Chave desligada" w={44} h={26} rounded={13} bg=${c('disabled')} px={3} flex="row" items="center"><Ellipse w={20} h={20} bg="#FFFFFF" /></Frame>`; }
export function skel(w,h,r=8){ return `<Rectangle name="Esqueleto" w=${typeof w==='number'?`{${w}}`:`"${w}"`} h={${h}} rounded={${r}} bg=${c('skeleton')} />`; }
export function toast(text,{action,icon='check',y=680}={}){
  return `<Frame name="Toast" position="absolute" x={16} y={${y}} w={358} flex="row" items="center" gap={10} px={16} py={13} rounded={16} bg=${c('ink')}>${ic(icon,20,'surface',2.2)}${tx(text,{size:14,w:550,color:'surface',fill:true})}${action?tx(action,{size:14,w:700,color:'toastAction'}):''}</Frame>`;
}
export const scaled = (n,s)=>scalePath(ICONS[n],s/24);
