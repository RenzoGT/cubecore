// 02 · Estados e componentes: the cube loader and the social microinteractions, state by state.
import { ensurePage, put, exportPng, tx, c, ic, chip, img, board, head, eyebrow, U } from "./lib.mjs"
const PG = await ensurePage("02 · Estados e componentes")
const W = 1560
const vec = (n, s, col, filled = false, extra = "") => `<Vector name="Icon/${n}" w={${s}} h={${s}} d="${U.scaled(n, s)}"${filled ? ` bg=${c(col)}` : ""} stroke=${c(col)} strokeWidth={${(1.85 * s / 24).toFixed(2)}} strokeCap="round" strokeJoin="round" ${extra}/>`
const tile = (inner, { w = 172, h = 150, bg = "surface" } = {}) => `<Frame name="Palco" w={${w}} h={${h}} rounded={18} bg=${c(bg)} flex="col" justify="center" items="center" gap={10} overflow="hidden">${inner}</Frame>`
const state = (name, inner, spec, o) => `<Frame name="${name}" flex="col" gap={8} w={${(o && o.w) || 172}}>${tile(inner, o)}${tx(name, { size: 15, w: 650, color: "boardInk" })}${spec ? tx(spec, { size: 13, color: "boardMuted", fill: true, lh: "140%" }) : ""}</Frame>`
const group = (title, desc, states) => `<Frame name="${title}" w={${W}} flex="col" gap={16}>${eyebrow(title.toUpperCase())}${desc ? tx(desc, { size: 15, color: "boardMuted", fill: true }) : ""}<Frame flex="row" gap={20} items="start" wrap rowGap={24} w="fill">${states}</Frame></Frame>`
const label = (s, col = "secondary") => tx(s, { size: 12, w: 600, color: col })

const sizes = [["20 px · plano", "flat-solved", 20], ["28 px", "cube-solved", 28], ["40 px", "cube-solved", 40], ["64 px", "cube-solved", 64], ["96 px", "cube-solved", 96], ["160 px", "cube-solved", 128]]
  .map(([n, k, s]) => state(n, img(k, s, s), s <= 24 ? "Botões e linhas; SVG, 1 movimento a cada 380 ms" : s <= 48 ? "Paginação, página, puxar, sincronização" : "Splash, upload, sucesso e erro")).join("")
const states = [
  state("Antes de 400 ms", label("nada aparece"), "Trabalho rápido não mostra carregamento"),
  state("Carregando", img("cube-turn", 96, 96), "Laço de movimentos reais, 3,5 voltas/s"),
  state("Embaralhado", img("cube-scrambled", 96, 96), "Pausa de 320 ms no meio do laço"),
  state("Terminando", `${img("cube-turn", 96, 96)}`, "O resto do laço cabe em 250 ms"),
  state("Sucesso", `${img("cube-solved", 72, 72)}<Frame w={28} h={28} rounded={14} bg=${c("success")} flex="row" justify="center" items="center">${vec("check", 16, "surface")}</Frame>`, "Salto 1,08 e check com spring bouncy"),
  state("Erro", img("cube-jam", 96, 96), "Camada trava em 18° e volta; texto explica"),
  state("Offline", `${img("cube-solved", 56, 56)}${label("Sem conexão")}`, "Cubo parado, ícone e texto"),
  state("Reduzido", `${img("cube-solved", 72, 72)}${label("Carregando…")}`, "Pôster resolvido e rótulo que muda"),
  state("Econômico", img("flat-scrambled", 80, 80), "Cubo plano em SVG, mesmos tempos"),
].join("")
const uploadCard = (title, sub, pct, k, col = "link") => `<Frame w={220} flex="col" gap={10} p={14} rounded={18} bg=${c("surface")} stroke=${c("divider")} strokeWidth={1}>
  <Frame flex="row" items="center" gap={10}>${img(k, 36, 36)}<Frame flex="col" gap={2}>${tx(title, { size: 14, w: 650 })}${tx(sub, { size: 12, color: "secondary" })}</Frame></Frame>
  <Frame w="fill" h={6} rounded={3} bg=${c("disabled")}><Frame w={${Math.round(192 * pct)}} h={6} rounded={3} bg=${c(col)} /></Frame></Frame>`
const upload = [
  state("Enviando", uploadCard("Enviando vídeo", "40%", 0.4, "cube-scrambled"), "1 movimento a cada 12,5% enviado; nunca anda sozinho", { w: 248, h: 150 }),
  state("Processando", uploadCard("Processando", "Pode sair do app", 1, "cube-turn", "secondary"), "Laço até o servidor responder", { w: 248, h: 150 }),
  state("Pronto", uploadCard("Vídeo pronto", "Toque em Revisar post", 1, "cube-solved", "success"), "Cubo resolvido, salto e check", { w: 248, h: 150 }),
  state("Falhou", uploadCard("Envio pausado", "Tentar de novo", 0.64, "cube-jam", "danger"), "Trava e volta; o progresso fica", { w: 248, h: 150 }),
].join("")
const heart = (s, liked, n) => `<Frame flex="row" items="center" gap={6}>${vec("heart", s, liked ? "heart" : "ink", liked)}${tx(n, { size: 15, w: 600, tnum: true })}</Frame>`
const like = [
  state("Repouso", heart(24, false, "124"), "Contorno, cor ink"),
  state("Pressionado", heart(21, false, "124"), "Escala 0,88 em 90 ms (press)"),
  state("Ativando", heart(30, true, "125"), "1 → 1,25 com spring bouncy, cor heart"),
  state("Ativo", heart(24, true, "125"), "Volta a 1; o dígito rola"),
  state("Coração grande", `<Frame w={150} h={110} rounded={14} bg="#0B2D4C" flex="row" justify="center" items="center">${vec("heart", 64, "#FFFFFF", true)}</Frame>`, "Nasce no ponto do toque, 0 → 1 bouncy, fica 280 ms"),
  state("Saindo", `<Frame w={150} h={110} rounded={14} bg="#0B2D4C" flex="col" justify="start" items="center" pt={8}>${vec("heart", 52, "#FFFFFF", true, 'opacity={0.4} ')}</Frame>`, "Sobe 30 px e some em 240 ms"),
].join("")
const R = [["heart", "Curtir"], ["🔥", "Fogo"], ["👏", "Aplausos"], ["🤯", "Impressionante"], ["😂", "Risada"]]
const trayRow = (focus) => `<Frame name="Seletor" flex="row" items="end" gap={2} p={5} rounded={26} bg=${c("sheet")} stroke=${c("divider")} strokeWidth={1}>${R.map(([e, l], i) => { const z = i === focus ? 32 : 22; return `<Frame name="${l}" flex="col" items="center" gap={3}>${i === focus ? `<Frame px={6} py={2} rounded={6} bg=${c("ink")}>${tx(l, { size: 10, w: 650, color: "surface" })}</Frame>` : ""}<Frame w={${z + 8}} h={${z + 8}} rounded={${(z + 8) / 2}} bg=${i === focus ? c("tint") : c("#00000000")} flex="row" justify="center" items="center">${e === "heart" ? vec("heart", z, "heart", true) : tx(e, { size: z, ls: "0%" })}</Frame></Frame>` }).join("")}</Frame>`
const reactions = [
  state("Segurar 350 ms", heart(24, false, "124"), "Toque curto curte; segurar abre a bandeja"),
  state("Bandeja aberta", trayRow(-1), "Itens com spring bouncy, escada de 30 ms", { w: 260 }),
  state("Arrastando", trayRow(1), "Item sob o dedo 1,35 (snappy) e nome em 120 ms", { w: 260 }),
  state("Escolhida", `<Frame flex="row" items="center" gap={6}>${tx("🔥", { size: 22, ls: "0%" })}${tx("125", { size: 15, w: 600, tnum: true })}</Frame>`, "A escolhida pousa no botão; fechar em 150 ms"),
].join("")
const roll = (a, b, off) => `<Frame name="Dígitos" h={34} flex="row" items="start" overflow="hidden">${tx("12", { size: 26, w: 700, tnum: true })}<Frame flex="col" y={${off}}>${tx(a, { size: 26, w: 700, tnum: true })}${tx(b, { size: 26, w: 700, tnum: true })}</Frame></Frame>`
const counters = [
  state("124", tx("124", { size: 26, w: 700, tnum: true }), "Repouso"),
  state("Rolando", `<Frame h={34} overflow="hidden" flex="row">${tx("12", { size: 26, w: 700, tnum: true })}<Frame flex="col" gap={0} pt={0}>${tx("4", { size: 26, w: 700, tnum: true, extra: 'opacity={0.35}' })}${tx("5", { size: 26, w: 700, tnum: true })}</Frame></Frame>`, "Só o dígito que muda, para cima, snappy"),
  state("125", tx("125", { size: 26, w: 700, tnum: true }), "Largura acompanha o número"),
  state("Formato", `<Frame flex="col" items="center" gap={4}>${tx("999 → 1.000", { size: 15, w: 650, tnum: true })}${tx("12.400 → 12,4 mil", { size: 15, w: 650, tnum: true })}</Frame>`, "pt-BR; nunca em tempos de resolução"),
].join("")
const bm = (fill) => `<Frame w={30} h={30} overflow="hidden">${vec("save", 30, fill ? "link" : "ink", fill === 1)}${fill && fill < 1 ? `<Frame position="absolute" x={0} y={15} w={30} h={15} overflow="hidden"><Frame y={-15}>${vec("save", 30, "link", true)}</Frame></Frame>` : ""}</Frame>`
const save = [
  state("Vazio", bm(0), "Contorno"),
  state("Enchendo", bm(0.5), "De baixo para cima em 180 ms"),
  state("Salvo", bm(1), "Escala 1,2 → 1 com bouncy"),
  state("Aviso", `<Frame w={150} flex="row" items="center" gap={6} px={10} py={9} rounded={12} bg=${c("ink")}>${vec("check", 14, "surface")}${tx("Salvo. Só você vê.", { size: 11, w: 600, color: "surface" })}</Frame>`, "Entra com gentle, some após 2,4 s"),
].join("")
const pb = [
  state("Parado", `<Frame flex="col" items="center" gap={6}>${tx("8.42", { size: 40, w: 700, tnum: true })}</Frame>`, "O valor nunca anima; renderizado do tempo decorrido"),
  state("Salvo", `<Frame flex="col" items="center" gap={6}>${tx("8.42", { size: 40, w: 700, tnum: true })}${chip("Recorde pessoal", { icon: "cup", kind: "best" })}</Frame>`, "Celebração só depois do salvamento", { w: 200 }),
  state("Brilho", `<Frame flex="col" items="center" gap={6} p={10} rounded={20} bg=${c("bestSurface")}>${tx("8.42", { size: 40, w: 700, tnum: true })}${chip("Recorde pessoal", { icon: "cup", kind: "best" })}</Frame>`, "Brilho dourado atrás do tempo; selo 0,6 → 1 bouncy", { w: 200 }),
  state("Diferença", `<Frame flex="col" items="center" gap={4}>${tx("8.42", { size: 34, w: 700, tnum: true })}${tx("−0,36 s · anterior 8.78", { size: 12, w: 600, color: "success" })}</Frame>`, "Total ≤ 900 ms; qualquer toque cancela", { w: 200 }),
].join("")
const tabsState = (x, w) => `<Frame w={150} flex="col" gap={6}><Frame w="fill" flex="row" justify="between" px={6}>${tx("Seguindo", { size: 13, w: 650 })}${tx("Para você", { size: 13, w: 650, color: x ? "ink" : "secondary" })}</Frame><Frame w={150} h={3}><Frame position="absolute" x={${x}} y={0} w={${w}} h={3} rounded={2} bg=${c("tabMark")} /></Frame></Frame>`
const nav = [
  state("Aba ativa", tabsState(6, 56), "Indicador amarelo"),
  state("Trocando", tabsState(48, 76), "Posição e largura com snappy"),
  state("Outra aba", tabsState(82, 62), "Conteúdo entra 180 ms, 16 px"),
  state("Toque na barra", `<Frame flex="col" items="center" gap={4}>${vec("timer", 21, "link")}${tx("Timer", { size: 11, w: 600, color: "link" })}<Frame w={26} h={3} rounded={2} bg=${c("navMark")} /></Frame>`, "Ícone 0,88 em 90 ms; Timer abre em 0 ms"),
].join("")
const body = board("Componentes", `${head("Estados e componentes de movimento", "Cada componente aparece estado por estado, com o token que leva de um ao outro. O cubo usa o mesmo renderizador da galeria; os demais são vetores do kit social.", W)}
${group("Carregador · tamanhos", "", sizes)}
${group("Carregador · estados", "", states)}
${group("Upload e processamento", "", upload)}
${group("Curtir", "", like)}
${group("Reações", "", reactions)}
${group("Contador", "", counters)}
${group("Salvar", "", save)}
${group("Recorde pessoal", "", pb)}
${group("Abas e navegação", "", nav)}`)
const id = await put(PG, "Componentes", body)
console.log("scale", await exportPng(PG, id, new URL("../exports/components.png", import.meta.url).pathname.slice(1)), id)
