import { net, top, solved, apply } from "../atlas/source/cube.mjs"
import fixture from "../../architecture/fixtures/sune-facelets.json"

export const moves = fixture.solution.split(" ")
export const setup = fixture.setup.split(" ")
const scramble = "U2 R' F2 L D2 B' U R2 F D' L2 B2 D F' R2 U' L2 B U2 R"
const next = "D2 F' L2 U B2 R' D F2 U' R2 B L' U2 F D' R B2 U L2 F'"
const diagram = top(fixture.states[0], 90, { only: "U" })
const mark = '<img src="../three-faces-small.svg" width="34">'
Object.assign(icons, {
  pause: "M9 5v14m6-14v14",
  sun: "M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5",
  moon: "M20.7 14.4A9 9 0 0 1 9.6 3.3a9 9 0 1 0 11.1 11.1Z",
  phone: "M7 2h10q1 0 1 1v18q0 1-1 1H7q-1 0-1-1V3q0-1 1-1Zm4 17h2",
  inbox: "M2 14l3-9h14l3 9v5H2zM2 14h6l2 2h4l2-2h6",
  shield: "M12 2L3 6v6q1 6 9 10 8-4 9-10V6Z",
})
const i = icon
const flex = '<div class="grow"></div>'
const pill = (key, name, gold = false) =>
  `<div class="badge ${gold ? "yellow" : ""}">${i(key, 14)}${name}</div>`
const bar = (title, id, actions = "") =>
  `<div class="line head">${id ? `<span id="${id}">${i("back")}</span>` : ""}
   <div class="mid">${title}</div>${flex}${actions}</div>`
const author = (n, time) =>
  `<div class="line author">${avatar(n, 41)}<div><b>${people[n][0]}</b><div class="sub">${time}</div></div>${flex}${i("more")}</div>`
function reactions(count, comments, live = false) {
  const like = live ? `<div id="reaction">${i("heart",23)}</div>4<div class="digit"><div id="roll">8<br>9</div></div>` : i("heart",23) + count
  const save = live ? `<div id="bookmark">${i("save",23)}<span id="ink">${i("save",23)}</span></div>` : i("save",23)
  return `<div class="line reactions"><div>${like}</div><div>${i("comment")}${comments}</div>${i("send")}${flex}${save}</div>`
}
const lu = `<div class="post">${author(0,"3×3 · CFOP · há 12 min")}
  <div class="media">${banner()}<img src="../studio/turn.png">
    <span class="stamp">${i("play",13)} Solve</span><span class="lengthTag">0:12</span>
    <div class="watch">${i("play",24)}</div></div>
  <div class="line reading"><strong>8.42 <small>s</small></strong>${pill("timer","Timer")}${pill("cup","Recorde pessoal",true)}</div>
  Meu primeiro sub-9 gravado! A cruz saiu do jeito que eu treinei.
  <div class="hashes">#3x3 &nbsp; #recordepessoal</div>${reactions(124,18)}</div>`
const warm = banner().replaceAll("ocean","copper").replaceAll("dots","texture")
  .replace("#07325e","#8e2f16").replace("#006fa9","#e65616").replace("#122952","#7b2514")
  .replace("#0b99cb","#ff8c32").replace("#50cae8","#ffcd87").replace("#045685","#b8390f")
  .replace("#ffbd19","#00699d").replace("#fa5b1c","#ffe075").replace("#62cfe9","#ffce91")
const feed = `<div id="feed" class="screen">
  <div class="line head"><span class="brand">${mark}CubeCore</span>${flex}${i("plus")}<span class="alert">${i("bell")}</span>${i("inbox")}</div>
  <div class="line choices"><b>Seguindo</b>Para você</div>
  <div id="viewport"><div id="stream">
    <div id="refresh"><canvas id="mini"></canvas><span id="hint"></span></div>
    <div id="newPost" class="post">${author(3,"Aprender · agora")}
      <div class="media warm">${warm}<canvas id="picture"></canvas><span id="love">${i("heart",89)}</span></div>
      <div class="caption">Um canto amarelo pra cima e os outros três de lado. Reconheceu o Sune?</div>
      <div id="lesson" class="line">${diagram}<div><div class="eyebrow">3×3 · OLL · Caso 27</div><b>Sune</b></div>${flex}${i("right")}</div>
      ${reactions(48,7,true)}</div>
    ${lu}<div class="post">${author(1,"3×3 · há 35 min")}O que mais ajudou no meu F2L foi treinar devagar, sem parar entre os pares.${reactions(42,7)}</div>
  </div></div>
  <div id="savedToast" class="line">${i("check",18)} Salvo. Só você vê. ${flex}<b>Ver salvos</b></div>
</div>`
function row(key, label, detail = "", right = "", id = "") {
  return `<div class="line item" ${id ? `id="${id}"` : ""}><div class="tile">${i(key,19)}</div>
    <div><b>${label}</b>${detail ? `<div class="sub">${detail}</div>` : ""}</div>${flex}<span>${right}</span>${i("right",18)}</div>`
}
const learn = `<div id="learn" class="screen">
  ${bar('Sune<div class="sub" id="subtitle"></div>',"lessonBack",`<div id="caseIcons" class="line">${i("save")}${i("share")}</div><div id="expand">${i("expand")}</div>`)}
  <div id="stage"><canvas id="model"></canvas><canvas id="initial"></canvas><div id="pattern">${diagram}</div></div>
  <div id="moves">${moves.map(m=>`<div>${m.replace("'","′")}</div>`).join("")}</div>
  <div id="info">
    <div class="line chips"><b>7 movimentos</b><b>Aprendendo</b></div>
    ${row("eye","Como reconhecer","Um canto amarelo virado para cima")}
    ${row("profile","Dicas de dedo","Sem trocar a pegada")}
    ${row("shuffle","Outros algoritmos","","2")}
    <div class="foot"><div class="primary" id="steps">Ver passo a passo</div><div class="soft">${i("timer",19)}Praticar este caso</div></div>
  </div>
  <div id="player">
    <div class="line"><b id="step"></b>${flex}<span id="tip"></span></div>
    <div id="track"><div></div></div>
    <div class="line controls">${i("restart")}${i("prev",19)}<div id="play"></div>${i("next",19)}<b>1×</b></div>
    <div class="line extra"><div class="soft">${i("cube",17)}Voltar para a frente</div>${flex}<div class="soft">Ver em 2D</div></div>
  </div>
</div>`
const timer = `<div id="timer" class="screen">
  <div class="line timerHead"><div class="soft">${i("cube",18)}3×3 ${i("right",15)}</div>
    <div class="soft">${i("history",18)}Sessão 04 ${i("right",15)}</div>${flex}${i("settings")}</div>
  <div id="ready"><div class="notation">${scramble}</div>${net(apply(solved(),scramble))}
    <div class="line tools">${i("right",18)}${i("expand")}${i("right",18)}</div>
    <div class="digits" id="zero">0.00</div><div id="hold"></div></div>
  <div id="result">
    <div id="glow"></div><div id="pb">${pill("cup","Recorde de treino",true)}</div>
    <div class="digits">8.42</div><div id="status"></div>
    <div class="line penalties"><div class="soft">+2</div><div class="soft">DNF</div><div class="soft">Nota</div></div>
    <div class="line penalties"><div class="soft">${i("share",18)}Compartilhar</div><div class="soft">Apagar</div></div>
    <div id="next"><div class="sub">Próximo</div>${next}</div>
  </div>
  <div class="line" id="stats"></div>
</div>
<div id="focus" class="screen">${mark}<div class="digits" id="clock"></div></div>`
const profile = `<div id="profile" class="screen">${bar("@ada","",i("save")+`<span id="gear">${i("settings")}</span>`)}
  <div class="media coverArt">${banner()}<img src="../studio/turn.png"></div>
  <div class="line edit">${avatar(2,94)}${flex}<div class="soft">Editar perfil</div></div>
  <div class="bio"><h1>Ada Cuber</h1><div class="sub">@ada</div>Treino 3×3 todos os dias. Um pouquinho mais perto do sub-10.
  <div class="numbers"><b>128</b> seguidores &nbsp;&nbsp; <b>84</b> seguindo &nbsp;&nbsp; <b>46</b> posts</div></div>
  <div class="line choices"><b>Posts</b>Solves<span>Treino</span>WCA<span>Conquistas</span></div>
  <div class="post">${author(2,"3×3 · há 1 dia")}Qual cruz vocês treinam primeiro no OH? Estou entre branca e amarela.${reactions(12,6)}</div>
  <div class="post">${author(2,"3×3 · há 3 dias")}Hoje foi dia de treinar F2L.</div></div>`
const settings = `<div id="settings" class="screen">${bar("Configurações","settingsBack")}
  <div class="pad"><div class="line user">${avatar(2,56)}<div><b>Ada Cuber</b><div class="sub">@ada · ada@cubecore.example</div></div></div>
  <div class="label">Sua conta</div>${row("lock","Conta e segurança")}${row("shield","Privacidade e proteção")}
  <div class="label">Seu CubeCore</div>${row("globe","Idioma","","Português")}
  ${row("sun","Aparência","",'<span id="mode"></span>',"appearanceRow")}
  ${row("eye","Movimento e acessibilidade")}${row("bell","Notificações")}
  <div class="label">Treino</div>${row("timer","Timer e modalidades")}${row("cloud","Dados, backup e sincronização")}
  ${row("learn","Aprendizado e progresso")}</div></div>`
function appearance(dark) {
  return `<div class="screen appearance" id="${dark ? "dark" : "light"}" data-theme="${dark ? "dark" : "light"}">
    ${bar("Aparência",dark ? "themeBack" : "lightBack")}
    <div class="pad">${["Igual ao sistema","Claro","Escuro"].map((s,n)=>
      `<div class="line option ${n===(dark?2:0) ? "chosen":""}">${i(["phone","sun","moon"][n])}<div><b>${s}</b>
      ${n===0 ? '<div class="sub">Usar o tema do aparelho</div>':""}</div>${flex}<div class="radio"></div></div>`).join("")}
      <div class="label">Prévia</div><div class="sample"><div class="line">Média de 5 ${flex}${pill("timer","Timer")}</div>
      <strong>10.21 <small>s</small></strong></div></div></div>`
}
const dock = `<div id="bottom"><div id="indicator"></div>${["Início","Explorar","Timer","Aprender","Perfil"].map((s,n)=>
  `<div>${i(["home","members","timer","learn","profile"][n],23)}${s}</div>`).join("")}</div>`
document.querySelector("#app").innerHTML = feed + timer + profile + dock + learn + settings +
  appearance(false) + appearance(true) + `<div id="splash"><div>CubeCore</div><canvas id="hero"></canvas></div>
    <div id="end"><div class="brand">${mark}CubeCore</div></div>`
