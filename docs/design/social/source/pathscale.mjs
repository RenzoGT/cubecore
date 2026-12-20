export function scalePath(d,k){
  if(k===1) return d;
  const toks = d.match(/[a-zA-Z]|-?(?:\d*\.\d+|\d+\.?)(?:e-?\d+)?/g);
  // arc flags can be packed like "0 0 1" or "011"; handle by special parsing for arcs
  let out=[], cmd=null, i=0, params=[];
  const n = x=>+(x*k).toFixed(3);
  const counts={m:2,l:2,h:1,v:1,c:6,s:4,q:4,t:2,a:7,z:0};
  // re-tokenize with arc awareness
  const s=d; let p=0; const res=[];
  const num=()=>{ const m=s.slice(p).match(/^[\s,]*(-?(?:\d*\.\d+|\d+\.?\d*)(?:e-?\d+)?)/); if(!m) return null; p+=m[0].length; return m[1]; };
  const flag=()=>{ const m=s.slice(p).match(/^[\s,]*([01])/); p+=m[0].length; return m[1]; };
  while(p<s.length){
    const m=s.slice(p).match(/^[\s,]*([a-zA-Z])/);
    if(m){ cmd=m[1]; p+=m[0].length; res.push(cmd); if(cmd.toLowerCase()==='z') continue; }
    else if(/^[\s,]*$/.test(s.slice(p))) break;
    const lc=cmd.toLowerCase();
    if(lc==='a'){ const rx=num(),ry=num(),rot=num(),la=flag(),sw=flag(),x=num(),y=num(); res.push([n(+rx),n(+ry),rot,la,sw,n(+x),n(+y)].join(' ')); }
    else { const c=counts[lc]; const arr=[]; for(let j=0;j<c;j++){ const v=num(); if(v===null) throw new Error('bad path '+d); arr.push(n(+v)); } res.push(arr.join(' ')); }
  }
  return res.join(' ').replace(/ ([a-zA-Z]) /g,'$1').replace(/([a-zA-Z]) /g,'$1');
}
