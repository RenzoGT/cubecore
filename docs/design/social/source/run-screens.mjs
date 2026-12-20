import {put,exportPng,ensurePage} from './build.mjs';
import {S} from './screens.mjs';
const L=await ensurePage('03 · Light'), D=await ensurePage('04 · Dark');
const all = Object.keys(S);
const keys = process.argv.slice(2).length? process.argv.slice(2) : all;
for(const k of keys){
  const i = all.indexOf(k); const col=i%8, rowi=Math.floor(i/8);
  const x = col*450, y=rowi*960;
  const name = S[k](false).match(/name="([^"]+)"/)[1];
  try{
    const a=await put(L,name,S[k](false),{x,y}); await exportPng(L,[a],`out/l-${k}.png`);
    const b=await put(D,name,S[k](true),{x,y}); await exportPng(D,[b],`out/d-${k}.png`);
    console.log('ok',k);
  }catch(e){ console.log('FAIL',k,e.message.slice(0,700)); }
}
