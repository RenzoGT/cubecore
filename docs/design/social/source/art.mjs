const people = {
  lu:["Lu Martins","lumartins","#ffcd8c","#ad5637","#351d28","#f46126",0],
  rafa:["Rafa Lima","rafacube","#b0dbec","#e29a67","#132a40","#00699d",1],
  ada:["Ada Cuber","ada","#ffd15a","#f4ad79","#512e2d","#00699d",2],
  mio:["Mio Santos","mio","#afdacf","#945741","#211d28","#1a786e",3],
  bia:["Bia Costa","biacosta","#f4b9b7","#d59061","#362542","#923c66",4],
};
export const P = Object.fromEntries(Object.entries(people).map(([k,v])=>[k,{name:v[0],handle:v[1]}]));
export function avatarSvg(key){
  const [name,,bg,skin,hair,shirt,i]=people[key]; const long=i%2===0;
  return `<svg width="80" height="80" viewBox="0 0 80 80"><path fill="${bg}" d="M0 0h80v80H0z"/><g transform="rotate(${long?6:-6} 40 40)"><path fill="${hair}" d="${long?"M13 69Q19 51 16 33C11 0 61-4 63 29Q65 45 70 65Z":"M20 41Q7 8 29 11Q34 3 46 8Q62 3 64 19Q70 23 60 40Z"}"/><path fill="${shirt}" d="M4 86Q8 61 32 59H48Q73 60 78 86Z"/><path fill="${skin}" d="M33 49H47L50 61Q40 73 30 61Z"/><path opacity=".2" d="M32 51L48 53 33 61Z"/><path fill="${skin}" d="M22 33Q11 29 18 43L23 44Q27 56 42 57Q57 55 58 43Q67 39 62 32L59 33V26Q38 5 22 30Z"/><path fill="${hair}" d="${long?"M18 37Q12 11 36 12Q62 8 62 37Q53 32 45 19Q38 30 18 37":"M19 32Q18 15 42 14L62 20L59 36L54 24Q38 31 27 23Z"}"/><g fill="#211a21"><ellipse cx="33" cy="37" rx="1.7" ry="2.5"/><ellipse cx="50" cy="37" rx="1.7" ry="2.5"/></g><path d="M29 32q3-2 7-1m10 0q4-1 7 1M37 47q5 4 10-1" fill="none" stroke="#2b1a20" stroke-width="1.8" stroke-linecap="round"/>${i===1||i===2?'<path d="M24 34h14v8H25Zm14 2h5m0-2h14l-1 8H43Z" fill="none" stroke="#162438" stroke-width="2"/>':''}${long?'<circle fill="#ffe175" cx="20" cy="44" r="2.7"/>':''}<path d="M31 63Q40 72 50 63" fill="none" stroke="#fff" stroke-width="2.5"/></g></svg>`;
}
// banner without pattern (dots drawn as circles)
export function bannerSvg(variant='ocean'){
  const pal = variant==='ocean' ? ['#07325e','#006fa9','#122952','#0b99cb','#50cae8','#045685','#ffbd19','#fa5b1c','#ffcb3f','#62cfe9']
    : variant==='sunset' ? ['#5a1d0c','#d2491a','#3b1208','#f07a2c','#ffb067','#8a2a10','#00699d','#ffbd19','#7fd0f5','#ffd27a']
    : ['#0d1d2c','#1c3a52','#0a1520','#24506f','#3e7ea3','#132b3f','#ffbd19','#fa5b1c','#ffcb3f','#5aa9cf'];
  let dots='';
  for(let y=0;y<420;y+=14) for(let x=0;x<700;x+=14){ if((x+y*0.65<330) || (x>440 && y>420-(x-440)*0.8)) dots+=`<circle cx="${x+3}" cy="${y+3}" r="1.6"/>`; }
  return `<svg width="700" height="420" viewBox="0 0 700 420"><defs><linearGradient id="g${variant}" x1="0" y1="0" x2="1" y2="1"><stop stop-color="${pal[0]}"/><stop offset=".54" stop-color="${pal[1]}"/><stop offset="1" stop-color="${pal[2]}"/></linearGradient></defs><path fill="url(#g${variant})" d="M0 0h700v420H0Z"/><path fill="${pal[3]}" d="M-50 244 464-44H324L-50 95ZM71 448 738 86v92L286 448Z"/><path fill="${pal[4]}" d="M-30 238 540-35H410L-30 152Z"/><path fill="${pal[5]}" d="M-40 422 648-20h67L200 420Z"/><g fill="#fff" opacity=".28">${dots}</g><g transform="rotate(-27 350 210)"><rect fill="${pal[6]}" x="-135" y="153" width="404" height="62" rx="31"/><rect fill="${pal[7]}" x="466" y="170" width="442" height="63" rx="31"/><rect fill="${pal[8]}" x="536" y="143" width="360" height="16" rx="8"/><path stroke="#fff" stroke-width="3" d="M-30 228H92m364-100h250M0 137h250M534 248h220"/><path stroke="${pal[9]}" stroke-width="12" d="M10 307h278m130-240h350"/></g><g fill="#fff"><path d="m132 187 5 18 18 5-18 5-5 18-5-18-18-5 18-5zm407 63 4 13 13 4-13 4-4 13-4-13-13-4 13-4zM483 33l3 10 10 3-10 3-3 10-3-10-10-3 10-3Z"/></g></svg>`;
}
export const logoSmallPath = null;
