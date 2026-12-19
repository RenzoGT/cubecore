import {call} from './mcplib.mjs';
import {PRE} from './ui.mjs';
import fs from 'fs';
// Id of the open OpenPencil document, as list_documents reports it (for example tab-4).
export const DOC = process.env.OPENPENCIL_DOC;
if(!DOC) throw new Error('Set OPENPENCIL_DOC to the id of the open document (see list_documents).');
const IMG={turn:new URL('../../studio/turn.png',import.meta.url), sune:new URL('../../studio/sune.png',import.meta.url)};
const IMGDATA=Object.fromEntries(Object.entries(IMG).map(([k,v])=>[k,fs.readFileSync(v).toString('base64')]));
export async function pages(){ const r=await call('list_pages',{document_id:DOC}); return r.json; }
export async function ensurePage(name){
  const l=(await call('list_documents',{})).json.documents.find(d=>d.id===DOC).pages;
  let p=l.find(x=>x.name===name); if(p) return p.id;
  const r=await call('create_page',{document_id:DOC,name}); return r.json.id || r.json.pageId || JSON.stringify(r.json);
}
export async function topLevel(pageId){ const t=await call('get_page_tree',{document_id:DOC,page_id:pageId,depth:1}); return t.json.children||[]; }
function walk(n,f){ f(n); (n.children||[]).forEach(ch=>walk(ch,f)); }
export async function fillImages(pageId,rootId){
  const nd = await call('get_page_tree',{document_id:DOC,page_id:pageId,root_id:rootId,node_types:['RECTANGLE']});
  const targets=[]; walk(nd.json.tree||nd.json,n=>{ if(n.name && n.name.startsWith('IMG:')) targets.push(n); });
  for(const n of targets){ await call('set_image_fill',{document_id:DOC,page_id:pageId,id:n.id,image_data:IMGDATA[n.name.slice(4)],scale_mode:'FIT'}); }
  return targets.length;
}
export async function put(pageId,name,body,{x=0,y=0,replace=true}={}){
  if(replace){ const ex=(await topLevel(pageId)).filter(c=>c.name===name).map(c=>c.id); if(ex.length) await call('delete_nodes',{document_id:DOC,page_id:pageId,ids:ex}); }
  const jsx = PRE + 'return ' + body;
  let r;
  try{ r = await call('render',{document_id:DOC,page_id:pageId,jsx,x,y}); }
  catch(e){ fs.writeFileSync('last-error.jsx',jsx); throw e; }
  const id=r.json.id; const n=await fillImages(pageId,id);
  if(r.json.warnings) console.log('warn',name,JSON.stringify(r.json.warnings).slice(0,400));
  return id;
}
export async function exportPng(pageId,ids,file,scale=2){
  fs.mkdirSync('out',{recursive:true});
  const ex=await call('export_image',{document_id:DOC,page_id:pageId,ids,scale,maxEdge:4096});
  fs.writeFileSync(file,Buffer.from(ex.images[0],'base64'));
}
