import fs from 'fs';
import os from 'os';
import path from 'path';
const SID=path.join(os.tmpdir(),'openpencil-mcp.sid');
const URL='http://127.0.0.1:7600/mcp';
let sid=null;
async function post(body){
  const h={'Content-Type':'application/json','Accept':'application/json, text/event-stream'};
  if(sid) h['mcp-session-id']=sid;
  const r=await fetch(URL,{method:'POST',headers:h,body:JSON.stringify(body)});
  const t=await r.text(); return {r,t};
}
async function init(){
  try{sid=fs.readFileSync(SID,'utf8').trim(); return;}catch{}
  const {r}=await post({jsonrpc:'2.0',id:1,method:'initialize',params:{protocolVersion:'2025-06-18',capabilities:{},clientInfo:{name:'claude-thread',version:'1'}}});
  sid=r.headers.get('mcp-session-id'); fs.writeFileSync(SID,sid);
  await post({jsonrpc:'2.0',method:'notifications/initialized'});
}
export async function call(name,args={}){
  if(!sid) await init();
  let {r,t}=await post({jsonrpc:'2.0',id:Date.now(),method:'tools/call',params:{name,arguments:args}});
  if(t.includes('\ndata:')||t.startsWith('event:')) t=t.split('\n').filter(l=>l.startsWith('data:')).map(l=>l.slice(5)).join('');
  const j=JSON.parse(t);
  if(!j.result) throw new Error(name+': '+JSON.stringify(j).slice(0,800));
  const out={text:'',images:[],isError:!!j.result.isError};
  for(const c of j.result.content||[]){ if(c.type==='text') out.text+=c.text; else if(c.type==='image') out.images.push(c.data); }
  if(out.isError) throw new Error(name+' error: '+out.text.slice(0,1500));
  try{out.json=JSON.parse(out.text)}catch{}
  return out;
}
