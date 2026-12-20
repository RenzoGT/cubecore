// 00 · Capa: what the file holds and the seven rules.
import { ensurePage, put, exportPng, tx, c, img, eyebrow, U } from "./lib.mjs"
const PG = await ensurePage("00 · Capa")
const item = (n, t, d) => `<Frame w="fill" flex="row" gap={14} items="start" py={10} strokeWeights={{bottom:1}} stroke=${c("divider")}>${tx(n, { size: 14, w: 700, color: "link", tnum: true })}<Frame flex="col" grow={1} gap={2}>${tx(t, { size: 16, w: 650 })}${tx(d, { size: 14, color: "secondary", fill: true, lh: "145%" })}</Frame></Frame>`
const rule = (n, t, d) => `<Frame w="fill" flex="row" gap={12} items="start">${tx(n, { size: 15, w: 700, color: "link", tnum: true })}<Frame flex="col" grow={1} gap={3}>${tx(t, { size: 16, w: 700 })}${tx(d, { size: 14, color: "secondary", fill: true, lh: "145%" })}</Frame></Frame>`
const rules = [
  ["Nunca custar um timestamp", "Foco no quadro do toque, relógio sem animação, celebração só depois de salvar."],
  ["Nunca esperar para parecer ocupado", "Nada antes de 400 ms, saída em até 250 ms, sem tempo mínimo."],
  ["Movimento explica algo", "De onde veio, o que mudou, deu certo, quanto falta."],
  ["O cubo é a assinatura", "Só voltas reais de camada, sempre voltando ao resolvido."],
  ["Seguir o dedo", "Gestos 1:1, interrompíveis, a velocidade passa para a spring."],
  ["Pequeno pode saltar, grande desliza", "Bouncy só abaixo de 48 px; telas e mídia sem rebote."],
  ["Menos movimento é completo", "Reduzido e econômico são estados desenhados, não cortes."],
]
const body = `<Frame name="Capa" w="hug" flex="row" gap={64} p={72} rounded={36} bg="#F4F7F9">
 <Frame name="Texto" w={900} flex="col" gap={36}>
  <Frame flex="col" gap={14}><Frame flex="row" items="center" gap={12}>${U.logo(52)}${tx("CubeCore", { size: 34, w: 700, ls: "-5.5%" })}</Frame>
   ${tx("Motion Design System", { size: 64, w: 700 })}
   ${tx("Proposta para revisão do fundador. O cubo 3×3 embaralha e se resolve com movimentos reais; em volta dele, um sistema curto de durações, curvas e springs. Experimente tudo na galeria interativa (docs/design/motion/index.html) antes de aprovar.", { size: 20, color: "secondary", fill: true, lh: "150%" })}</Frame>
  <Frame name="Índice" w="fill" flex="col">${eyebrow("PÁGINAS")}
   ${item("01", "Storyboards", "Nove animações quadro a quadro, capturadas da galeria com tempo virtual: cubo, splash, upload, recorde, curtida, reações, Timer → composer, tela cheia e novo post.")}
   ${item("02", "Estados e componentes", "Carregador em tamanhos e estados, upload, curtir, reações, contador, salvar, recorde e navegação, com o token de cada passagem.")}
   ${item("03", "Tokens", "Durações, curvas, springs e o laço do cubo, desenhados a partir de prototypes/src/tokens.mjs.")}</Frame>
  <Frame name="Princípios" w="fill" flex="col" gap={14}>${eyebrow("SETE REGRAS")}${rules.map(([t, d], i) => rule(String(i + 1), t, d)).join("")}</Frame>
 </Frame>
 <Frame name="Cubo" w={520} h={760} rounded={32} bg=${c("surface")} flex="col" justify="center" items="center" gap={24}>${img("cube-solved", 360, 360)}${tx("Sune e inverso · R U R′ U R U2 R′ e o inverso exato", { size: 16, w: 600, color: "secondary" })}</Frame>
</Frame>`
const id = await put(PG, "Capa", body)
console.log("scale", await exportPng(PG, id, new URL("../exports/cover.png", import.meta.url).pathname.slice(1)))
