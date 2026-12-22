// Minimal MCP client for the local OpenPencil app. One session per process.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const URL_ = 'http://127.0.0.1:7600/mcp';
// The app caps open sessions, so the id is kept between runs and renewed only when it expires.
const SID = path.join(os.tmpdir(), 'cubecore-atlas-mcp.sid');
let sid = fs.existsSync(SID) ? fs.readFileSync(SID, 'utf8').trim() : null;
let seq = 0;
async function post(body) {
  const headers = { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' };
  if (sid) headers['mcp-session-id'] = sid;
  // A kept-alive socket the server already closed fails before anything runs, so one retry is safe.
  const send = () => fetch(URL_, { method: 'POST', headers, body: JSON.stringify(body) });
  const r = await send().catch(send);
  return { r, t: await r.text() };
}
async function init() {
  sid = null;
  const { r } = await post({ jsonrpc: '2.0', id: ++seq, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'atlas', version: '1' } } });
  sid = r.headers.get('mcp-session-id');
  if (!sid) throw new Error('OpenPencil MCP refused a session');
  fs.writeFileSync(SID, sid);
  await post({ jsonrpc: '2.0', method: 'notifications/initialized' });
}
export async function call(name, args = {}) {
  if (!sid) await init();
  const body = () => ({ jsonrpc: '2.0', id: ++seq, method: 'tools/call', params: { name, arguments: args } });
  let { t } = await post(body());
  if (/session not found/i.test(t.slice(0, 200))) { await init(); ({ t } = await post(body())); }
  if (t.includes('\ndata:') || t.startsWith('event:')) t = t.split('\n').filter((l) => l.startsWith('data:')).map((l) => l.slice(5)).join('');
  const j = JSON.parse(t);
  if (!j.result) throw new Error(`${name}: ${JSON.stringify(j).slice(0, 800)}`);
  const out = { text: '', images: [] };
  for (const c of j.result.content || []) { if (c.type === 'text') out.text += c.text; else if (c.type === 'image') out.images.push(c.data); }
  if (j.result.isError) throw new Error(`${name} error: ${out.text.slice(0, 1500)}`);
  try { out.json = JSON.parse(out.text); } catch {}
  return out;
}
export async function tools() {
  if (!sid) await init();
  const { t } = await post({ jsonrpc: '2.0', id: ++seq, method: 'tools/list' });
  return JSON.parse(t.startsWith('event') ? t.split('\n').find((l) => l.startsWith('data:')).slice(5) : t).result.tools;
}
