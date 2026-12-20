// Shared helpers for the motion OpenPencil file. Reuses the social package's MCP client and UI kit.
import fs from "node:fs"
import { call } from "../../social/source/mcplib.mjs"
import * as U from "../../social/source/ui.mjs"
import { duration, easing, spring, cube, simulate, dampingRatio } from "../prototypes/src/tokens.mjs"
export { call, U, duration, easing, spring, cube, simulate, dampingRatio }
export const DOC = process.env.OPENPENCIL_DOC
if (!DOC) throw new Error("Set OPENPENCIL_DOC to the id of the open motion document (see list_documents).")
const KEY = new URL("../exports/keyframes/", import.meta.url)
export const { tx, c, ic, chip } = U
export const img = (name, w, h, r = 0) => `<Rectangle name="IMG:${name}" w={${w}} h={${h}}${r ? ` rounded={${r}}` : ""} bg="#00000000" />`
export async function ensurePage(name) {
  const doc = (await call("list_documents", {})).json.documents.find(d => d.id === DOC)
  const p = doc.pages.find(x => x.name === name)
  if (p) return p.id
  if (doc.pages.length === 1 && /^Page 1$/.test(doc.pages[0].name)) { await call("update_node", { document_id: DOC, page_id: doc.pages[0].id, id: doc.pages[0].id, name }).catch(() => {}); const again = (await call("list_documents", {})).json.documents.find(d => d.id === DOC).pages.find(x => x.name === name); if (again) return again.id }
  const r = await call("create_page", { document_id: DOC, name })
  return r.json.id || r.json.pageId
}
function walk(n, f) { f(n); (n.children || []).forEach(ch => walk(ch, f)) }
export async function put(pageId, name, body, { x = 0, y = 0 } = {}) {
  const top = (await call("get_page_tree", { document_id: DOC, page_id: pageId, depth: 1 })).json.children || []
  const ex = top.filter(n => n.name === name).map(n => n.id)
  if (ex.length) await call("delete_nodes", { document_id: DOC, page_id: pageId, ids: ex })
  const jsx = U.PRE + "return " + body
  let r
  try { r = await call("render", { document_id: DOC, page_id: pageId, jsx, x, y }) } catch (e) { fs.writeFileSync("last-error.jsx", jsx); throw e }
  const id = r.json.id
  const tree = await call("get_page_tree", { document_id: DOC, page_id: pageId, root_id: id, node_types: ["RECTANGLE"] })
  const targets = []; walk(tree.json.tree || tree.json, n => { if (n.name && n.name.startsWith("IMG:")) targets.push(n) })
  for (const n of targets) {
    const file = new URL(n.name.slice(4) + ".png", KEY)
    await call("set_image_fill", { document_id: DOC, page_id: pageId, id: n.id, image_data: fs.readFileSync(file).toString("base64"), scale_mode: "FILL" })
  }
  if (r.json.warnings) console.log("warn", name, JSON.stringify(r.json.warnings).slice(0, 300))
  return id
}
export async function exportPng(pageId, id, file) {
  for (const scale of [2, 1.5, 1, 0.7, 0.5]) {
    try { const ex = await call("export_image", { document_id: DOC, page_id: pageId, ids: [id], scale, maxEdge: 4096 }); fs.writeFileSync(file, Buffer.from(ex.images[0], "base64")); return scale } catch {}
  }
  throw new Error("export failed " + file)
}
export const eyebrow = s => tx(s, { size: 12, w: 700, color: "secondary", ls: "6%" })
export const board = (name, inner, { w = "hug", gap = 32, p = 56 } = {}) => `<Frame name="${name}" w=${typeof w === "number" ? `{${w}}` : `"${w}"`} flex="col" gap={${gap}} p={${p}} rounded={32} bg=${c("board")}>${inner}</Frame>`
export const head = (title, desc, w = 1100) => `<Frame name="Título" w={${w}} flex="col" gap={10}>${tx(title, { size: 40, w: 700, color: "boardInk" })}${desc ? tx(desc, { size: 18, color: "boardMuted", fill: true, lh: "150%" }) : ""}</Frame>`
