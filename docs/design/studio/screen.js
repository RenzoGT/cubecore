const q = (s) => document.querySelector(s),
  params = new URLSearchParams(location.search);
const view = params.get("view") || "feed",
  main = q("main"),
  dlg = q("dialog");
let dark = params.get("theme") === "dark";
const theme = () =>
  (document.documentElement.dataset.theme = dark ? "dark" : "light");
theme();
window.addEventListener("message", (e) => {
  if (e.source === parent && typeof e.data?.dark === "boolean") {
    dark = e.data.dark;
    theme();
  }
});
const url = (v) =>
  "screen.html?view=" + v + "&theme=" + (dark ? "dark" : "light");
function go(v) {
  location.replace(url(v));
}
const btn = (key, action, name, cls = "") =>
  `<button type="button" aria-label="${name}" title="${name}" data-a="${action}" class="icon ${cls}">${icon(key)}</button>`;
const cta = (name, act, ico = "", cls = "") =>
  `<button class="cta ${cls}" data-a="${act}">${ico ? icon(ico, 19) : ""}${name}</button>`;
const link = (name, act) =>
  `<button class="link" data-a="${act}">${name}</button>`;
const brand = `<span class="brand"><img src="../three-faces-small.svg" alt="">CubeCore</span>`;
const bar = (title, right = "", back = "feed") =>
  `<header>${btn("back", back, "Voltar")}<b>${title}</b>${right || "<span></span>"}</header>`;
const tag = (name, key = "") =>
  `<span class="tag">${key ? icon(key, 15) : ""}${name}</span>`;
const row = (id, sub, act = "") =>
  `<div class="row person"><button data-a="${id === 2 ? "profile" : "private&id=" + id}" class="identity">${avatar(id)}<span><b>${people[id][0]}</b><small>${sub}</small></span></button>${act}</div>`;
const dock = [
  ["feed", "home", "Início"],
  ["members", "members", "Explorar"],
  ["timer", "timer", "Timer"],
  ["learn", "learn", "Aprender"],
  ["profile", "profile", "Perfil"],
];
function navigation() {
  const section =
    {
      private: "members",
      privacy: "profile",
      requests: "profile",
      draft: "timer",
    }[view] || view;
  if (!dock.some(([v]) => v === section)) return;
  q("#dock").innerHTML =
    `<nav aria-label="Principal">${dock.map(([v, k, t]) => `<button data-a="${v}" ${section === v ? 'aria-current="page"' : ""}>${icon(k, 23)}${t}</button>`).join("")}</nav>`;
}
const toolbar = () =>
  `<header class="home">${brand}<div>${btn("plus", "draft", "Criar post") + btn("bell", "requests", "Solicitações", "dot")}</div></header>`;
const tabs = (arr) =>
  `<div class="tabs">${arr.map(([a, t], i) => `<button data-a="${a}" aria-pressed="${i === 0}">${t}</button>`).join("")}</div>`;
function post() {
  return `<article>${row(0, "3×3  ·  há 12 min", btn("more", "more", "Opções da publicação"))}
<button class="poster" data-a="video" aria-label="Ver prévia do solve">${banner()}<img src="turn.png" alt=""><span class="plate">${icon("play", 14)} Solve</span><span class="videoPlay">${icon("play", 26)}</span><span class="length">0:12</span></button>
<div class="row result"><strong>8,42 <span>s</span></strong>${tag("Timer", "timer")}<small>CFOP</small></div>
<p>Meu primeiro sub-9 gravado! A cruz saiu do jeito que eu treinei.</p>
<div class="hash">#3x3 &nbsp; #recordepessoal</div>
<div class="actions"><button data-a="like" aria-pressed="false">${icon("heart")}<span>124</span></button><button data-a="comments" aria-label="18 comentários">${icon("comment")}18</button>${btn("send", "send", "Compartilhar") + btn("save", "save", "Salvar post")}</div></article>`;
}
const tip = () =>
  `<article>${row(1, "Aprender  ·  há 35 min", btn("more", "more", "Opções"))}<p>O que mais ajudou no meu F2L foi treinar devagar, sem parar entre os pares.</p><button class="lessonLink" data-a="learn"><img src="sune.png" alt=""><span><small>OLL · 7 movimentos</small>Praticar Sune</span>${icon("right")}</button></article>`;
function feed() {
  return (
    toolbar() +
    tabs([
      ["following", "Seguindo"],
      ["foryou", "Para você"],
    ]) +
    `<div id="posts">${post() + tip()}</div>`
  );
}
function graph() {
  return `<svg class="trend" viewBox="0 0 330 72" role="img" aria-label="Os últimos 12 tempos caíram de 12,42 para 8,42 segundos"><defs><linearGradient id="area" x2="0" y2="1"><stop stop-color="#168ed0" stop-opacity=".25"/><stop offset="1" stop-color="#168ed0" stop-opacity="0"/></linearGradient></defs><path d="M4 35h322" stroke="currentColor" opacity=".26" stroke-dasharray="4 5"/><path d="M4 10 33 21 62 14 91 31 120 23 149 40 178 23 207 27 236 33 265 46 294 32 323 59V72H4Z" fill="url(#area)"/><path d="M4 10 33 21 62 14 91 31 120 23 149 40 178 23 207 27 236 33 265 46 294 32 323 59" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linejoin="round" stroke-linecap="round"/><circle cx="323" cy="59" r="6" fill="#ffbe17" stroke="currentColor" stroke-width="2"/></svg>`;
}
const metrics = () =>
  `<div class="metrics"><div><small>Ao5</small>10,21</div><div><small>Ao12</small>10,87</div><div><small>Melhor</small>8,42</div></div>`;
function timer() {
  return (
    bar("Timer", btn("history", "history", "Histórico")) +
    `<section class="timerScreen">
<button class="session" data-a="session">${icon("cube", 18)} 3×3 <span></span><b id="session">${params.has("case") ? "Sune" : "Sessão 04"}</b>${icon("down", 16)}</button>
<div class="scramble"><span id="scramble">${params.has("case") ? "R U2 R′ U′ R U′ R′" : "U2 R′ F2 L D2 B′ U R2 F D′ L2 B2 D F′ R2 U′ L2 B U2 R"}</span>${btn("shuffle", "shuffle", "Novo embaralhamento")}</div>
<button class="time" data-a="measure" aria-label="Iniciar timer"><strong id="digits">8,42</strong><span class="pb" id="record">${icon("cup", 17)} Recorde pessoal</span></button>
<div class="summary"><div class="row"><b>Últimos 12 solves</b>${link("Ver todos", "history")}</div>${graph() + metrics()}</div>
<div class="bottom">${cta("Compartilhar tempo", "draft", "share")}<small id="status">${icon("cloud", 17)} Salvo neste dispositivo</small></div></section>`
  );
}
function learn() {
  return (
    bar("Aprender", btn("save", "save", "Salvar aula")) +
    `<section class="lesson">
<div class="kicker">3×3 &nbsp; / &nbsp; OLL &nbsp; / &nbsp; CASO 27</div><h1>Sune</h1><p>Oriente os cantos da última camada.</p>
<div class="board"><canvas id="cube" tabindex="0" aria-label="Cubo 3D interativo. Arraste para girar."></canvas><span id="count"></span>${btn("expand", "none", "Ampliar").replace("type=", 'id="full" type=')}<button id="resetView" aria-label="Redefinir vista">${icon("cube", 19)}</button><img id="failure" hidden src="sune.png" alt="Sune"><button id="theme" hidden></button></div>
<div id="moves"></div><input type="range" id="progress" min="0" max="7" step=".01" value="0" aria-label="Posição">
<div class="controls"><button id="rewind" aria-label="Reiniciar">${icon("restart", 20)}</button><button id="prev" aria-label="Anterior">${icon("prev")}</button><button id="play" aria-label="Reproduzir">${icon("play")}</button><button id="next" aria-label="Próximo">${icon("next")}</button><select id="speed" aria-label="Velocidade"><option value=".5">0,5×</option><option value="1" selected>1×</option><option value="1.5">1,5×</option></select></div>
<div class="instruction" aria-live="polite"><strong id="token"></strong><div><b id="explain"></b><small id="detail"></small></div></div>
${cta("Praticar este caso", "timer&case=sune", "timer")}</section>`
  );
}
const id = [0, 1, 3, 4].includes(Number(params.get("id")))
  ? Number(params.get("id"))
  : 0;
function profile(other = false) {
  const n = other ? id : 2;
  return (
    bar(
      "@" + people[n][1],
      btn(
        other ? "more" : "settings",
        other ? "more" : "privacy",
        other ? "Opções" : "Privacidade",
      ),
      other ? "members" : "feed",
    ) +
    `<section class="profile"><div class="cover">${banner()}<img src="turn.png" alt=""></div><div class="row face">${avatar(n, 88)}${other ? cta("Solicitar", "follow", "plus") : cta("Privacidade", "privacy", "lock", "soft")}</div><h1>${people[n][0]}</h1>
${
  other
    ? `<div class="muted">${icon("lock", 16)} Perfil privado</div><div class="empty"><span>${icon("lock", 29)}</span><h2>Somente para seguidores</h2><p id="requestInfo">Envie uma solicitação para ver os posts e os treinos de ${people[n][0].split(" ")[0]}.</p></div>`
    : `<p>Treino 3×3 todos os dias. Um pouquinho mais perto do sub-10.</p><div class="counts"><b>128</b> seguidores &nbsp;&nbsp; <b>84</b> seguindo</div>
<button class="requests" data-a="requests">${icon("people", 20)} Solicitações <span>3</span>${icon("right", 17)}</button>
<div class="row"><h2>Treino · 3×3</h2>${link("Ver tempos", "history")}</div>${metrics()}
<h2>Publicações</h2><button class="lessonLink" data-a="learn"><img src="sune.png" alt=""><span><small>Há 2 dias</small>Aprendendo Sune</span>${icon("right")}</button>`
}
</section>`
  );
}
function members() {
  return (
    bar("Explorar", btn("people", "requests", "Solicitações")) +
    `<section><label class="search">${icon("search")}<input id="search" placeholder="Buscar cubistas" aria-label="Buscar cubistas"></label><h2>Cubistas da comunidade</h2><div id="members">${[0, 1, 3, 4].map((i) => row(i, "@" + people[i][1], btn("right", "private&id=" + i, "Ver perfil"))).join("")}</div>
<p id="empty" hidden>Ninguém com esse nome. Tente outro apelido.</p><h2>Aprender</h2><button class="lessonLink" data-a="learn"><img src="sune.png" alt=""><span><small>3×3 · OLL</small>Sune</span>${icon("right")}</button></section>`
  );
}
function requests() {
  return (
    bar("Solicitações", "", "profile") +
    `<section><h1>Seguidores</h1><p class="muted">Escolha quem pode acompanhar seu perfil.</p><h2 id="pending">Pendentes (3)</h2><div id="pendingList">${[3, 1, 4].map((i) => row(i, "@" + people[i][1], `<div class="row">${btn("close", "decline", "Recusar " + people[i][0], "circle") + btn("check", "approve", "Aceitar " + people[i][0], "circle blue")}</div>`)).join("")}</div><h2>Seguindo você</h2><div id="accepted">${row(0, "@lumartins", link("Remover", "remove"))}</div></section>`
  );
}
function options(name, title, values) {
  return `<fieldset><legend>${title}</legend>${values.map(([i, l], n) => `<label>${icon(i, 20)}${l}<input type="radio" name="${name}" value="${n}" ${n === 1 ? "checked" : ""}></label>`).join("")}</fieldset>`;
}
function privacy() {
  const audience = [
    ["globe", "Todos os membros"],
    ["people", "Seguidores aprovados"],
  ];
  return (
    bar("Privacidade", "", "profile") +
    `<section><h1>Quem pode ver?</h1><p class="muted">Ajuste o acesso ao perfil e aos treinos.</p>
<form id="privacy">${options("audience", "Perfil e publicações", audience) + options("stats", "Estatísticas de treino", [...audience, ["lock", "Somente eu"]])}
<p class="note" id="limit">Seu perfil privado também limita quem vê os treinos.</p><div role="status" id="saved">Preferências salvas</div><button class="cta" disabled>Salvar alterações</button></form></section>`
  );
}
function draft() {
  return (
    bar("Novo post", "", "timer") +
    `<section>${row(2, "@ada")}<div class="shareCard">${banner()}<span>3×3 &nbsp; / &nbsp; TIMER</span><strong>${safeTime()} s</strong><img src="turn.png" alt=""></div>
<textarea maxlength="280" aria-label="Legenda" placeholder="Como foi o solve?"></textarea>
<button class="requests" data-a="clip">${icon("plus")}<b id="clip">Adicionar vídeo de exemplo</b></button><p class="note">O selo Solve aparece só em posts com vídeo.</p><div class="muted">${icon("people", 18)} Seguidores aprovados</div>${cta("Visualizar post", "preview", "eye")}</section>`
  );
}
function safeTime() {
  const v = params.get("time");
  return /^\d{1,3},\d{2}$/.test(v) ? v : "8,42";
}
const field = (label, type, placeholder) =>
  `<label class="field">${label}<span><input aria-label="${label}" type="${type}" readonly value="${placeholder}">${type === "password" ? btn("eye", "reveal", "Exibir ou ocultar senha") : ""}</span></label>`;
const authMap = {
  login: [
    "Boas-vindas!",
    "Entre para acompanhar seus amigos e treinar.",
    "Entrar",
    "code",
  ],
  signup: [
    "Crie sua conta",
    "Comece com seu nome e e-mail.",
    "Continuar",
    "handle",
  ],
  handle: [
    "Seu nome de usuário",
    "É assim que a comunidade vai te encontrar.",
    "Criar conta",
    "code",
  ],
  code: [
    "Confira seu e-mail",
    "Digite o código enviado para ada@cubecore.example.",
    "Confirmar código",
    "profile",
  ],
  forgot: [
    "Recupere sua senha",
    "Informe o e-mail que você usou no cadastro.",
    "Enviar link",
    "mail",
  ],
  mail: [
    "Confira sua caixa de entrada",
    "Se a conta existir, você vai receber um link para criar uma nova senha.",
    "Abrir link de exemplo",
    "reset",
  ],
  reset: [
    "Crie uma nova senha",
    "Use pelo menos 15 caracteres.",
    "Salvar nova senha",
    "login&done=1",
  ],
};
function auth() {
  let [title, desc, submit, to] = authMap[view];
  const email = field("E-mail", "email", "ada@cubecore.example"),
    pass = field("Senha", "password", "exemplo-de-senha"),
    login = view === "login";
  return `<header class="home">${login ? brand : btn("back", view === "handle" ? "signup" : "login", "Voltar")}${login ? btn("globe", "language", "Idioma") : brand}</header>
<section class="auth">${login || view === "signup" ? `<div class="splash">${banner()}<img src="turn.png" alt=""></div>` : `<div class="stamp">${icon(view === "handle" ? "profile" : view === "code" || view === "mail" ? "mail" : "lock", 32)}</div>`}
<h1>${title}</h1><p class="muted">${params.has("done") ? "Senha alterada. Entre com a nova senha." : desc}</p>
${{ login: email + pass + link("Esqueci minha senha", "forgot"), signup: field("Nome de exibição", "text", "Ada Cuber") + email + pass, handle: field("Nome de usuário", "text", "ada"), forgot: email, mail: "", reset: field("Nova senha", "password", "outra-senha-de-teste") + field("Confirmar senha", "password", "outra-senha-de-teste"), code: `<div class="otp" role="group" aria-label="Código de exemplo">${[1, 2, 3, 4, 5, 6].map((i) => "<span>" + i + "</span>").join("")}</div><p id="clock">O código expira em 4:59</p>` }[view]}
${cta(submit, to)}
${login ? `<div class="or">ou</div><button class="cta soft" data-a="google"><b class="google">G</b> Continuar com Google</button><div class="footer">Novo por aqui? ${link("Criar conta", "signup")}</div>` : view === "code" ? link("Reenviar código", "resend") : link("Voltar para o login", "login")}
<small class="demo">Protótipo · dados de exemplo</small></section>`;
}
const pages = {
  feed,
  timer,
  learn,
  profile,
  private: () => profile(true),
  members,
  requests,
  privacy,
  draft,
};
main.innerHTML = Object.hasOwn(pages, view)
  ? pages[view]()
  : Object.hasOwn(authMap, view)
    ? auth()
    : feed();
navigation();
parent.postMessage({ view }, "*");
if (view === "learn") {
  const player = document.createElement("script");
  player.src = "../cube-3d/player.js";
  document.body.append(player);
  player.onload = () => {
    theme();
    if (!q("#failure").hidden) {
      q("#count").textContent = "Sune · 3D indisponível";
      q("#cube").hidden = true;
      q("#moves").innerHTML = "R U R′ U R U2 R′";
      q(".controls").hidden = q("#progress").hidden = true;
      q("#detail").textContent = "Ative WebGL para reproduzir.";
    }
  };
}
let pendingRemoval,
  flash,
  run = 0,
  frame,
  lastTime,
  initial = "1,1";
function notify(msg) {
  q("#toast").textContent = msg;
  clearTimeout(flash);
  flash = setTimeout(() => (q("#toast").textContent = ""), 2200);
}
function sheet(title, body) {
  q("#sheet").innerHTML =
    `<div class="row"><h2>${title}</h2>${btn("close", "close", "Fechar")}</div>${body}`;
  dlg.showModal();
}
function tick() {
  lastTime = ((performance.now() - run) / 1000).toFixed(2).replace(".", ",");
  q("#digits").textContent = lastTime;
  q("#digits").style.fontSize =
    lastTime.length >= 6 ? "19cqw" : lastTime.length >= 5 ? "24cqw" : "";
  frame = requestAnimationFrame(tick);
}
function measure() {
  if (!run) {
    run = performance.now();
    tick();
    q("#record").textContent = "Toque para parar";
    q("#status").textContent = "Cronometrando";
    q(".time").ariaLabel = "Parar timer";
    q(".summary").style.visibility = "hidden";
    q(".bottom button").disabled = true;
  } else {
    cancelAnimationFrame(frame);
    run = 0;
    q("#record").textContent = "Toque para iniciar";
    q("#status").textContent = "Apenas nesta prévia";
    q(".time").ariaLabel = "Iniciar timer";
    q(".summary").style.visibility = "visible";
    q(".summary .row b").textContent = "12 solves de exemplo";
    q(".bottom button").disabled = false;
  }
}
if (view === "timer")
  document.addEventListener("keydown", (e) => {
    if (
      e.code === "Space" &&
      !e.repeat &&
      !dlg.open &&
      e.target === document.body
    ) {
      e.preventDefault();
      measure();
    }
  });
const read = () => [...new FormData(q("#privacy")).values()].join(",");
if (view === "privacy") {
  q("#privacy").onchange = () => {
    const dirty = read() !== initial;
    q("#saved").textContent = dirty
      ? "Alterações não salvas"
      : "Preferências salvas";
    q("#privacy button").disabled = !dirty;
    q("#limit").textContent =
      read()[0] === "1"
        ? "Seu perfil privado também limita quem vê os treinos."
        : "Todos os membros podem abrir seu perfil.";
  };
  q("#privacy").onsubmit = (e) => {
    e.preventDefault();
    initial = read();
    q("#privacy").onchange();
    notify("Privacidade atualizada nesta prévia");
  };
}
if (view === "members")
  q("#search").oninput = (e) => {
    let count = 0;
    document.querySelectorAll("#members .person").forEach((p) => {
      p.hidden = !p.textContent
        .toLowerCase()
        .includes(e.target.value.toLowerCase());
      if (!p.hidden) count++;
    });
    q("#empty").hidden = !!count;
  };
let seconds = 299;
if (view === "code")
  setInterval(() => {
    seconds = Math.max(seconds - 1, 0);
    q("#clock").textContent = seconds
      ? "O código expira em " +
        Math.floor(seconds / 60) +
        ":" +
        String(seconds % 60).padStart(2, "0")
      : "Código expirado. Peça outro.";
    q(".auth .cta").disabled = !seconds;
  }, 1000);
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-a]");
  if (!b) return;
  const a = b.dataset.a,
    line = b.closest(".person");
  if (a === "none") return;
  if (a === "close") return dlg.close();
  if (a === "measure") return measure();
  if (a === "draft" && lastTime) return go("draft&time=" + lastTime);
  if (
    Object.hasOwn(pages, a.split("&")[0]) ||
    Object.hasOwn(authMap, a.split("&")[0])
  )
    return go(a);
  if (["following", "foryou"].includes(a)) {
    document
      .querySelectorAll(".tabs button")
      .forEach((x) => x.setAttribute("aria-pressed", x === b));
    const posts = q("#posts");
    if (posts.dataset.order !== a) {
      posts.dataset.order = a;
      const first = posts
        .querySelector(a === "following" ? ".poster" : ".lessonLink")
        .closest("article");
      posts.prepend(first);
    }
    return;
  }
  if (a === "like" || a === "save") {
    const on = b.getAttribute("aria-pressed") !== "true";
    b.setAttribute("aria-pressed", on);
    if (a === "like") b.querySelector("span").textContent = on ? 125 : 124;
    else notify(on ? "Salvo na prévia" : "Removido dos salvos");
    return;
  }
  if (a === "follow") {
    const pending = b.textContent.trim() === "Solicitar";
    b.textContent = pending ? "Cancelar pedido" : "Solicitar";
    q("#requestInfo").textContent = pending
      ? "Solicitação enviada. Aguarde a aprovação para ver os posts e treinos."
      : "Envie uma solicitação para ver os posts e os treinos.";
    return;
  }
  if (a === "approve" || a === "decline") {
    if (a === "approve") {
      line.lastElementChild.remove();
      line.insertAdjacentHTML("beforeend", link("Remover", "remove"));
      q("#accepted").prepend(line);
    } else line.remove();
    const n = q("#pendingList").children.length;
    q("#pending").textContent = n
      ? "Pendentes (" + n + ")"
      : "Nenhum pedido pendente";
    notify(a === "approve" ? "Solicitação aceita" : "Solicitação recusada");
    return;
  }
  if (a === "remove") {
    pendingRemoval = line;
    return sheet(
      "Remover seguidor?",
      `<p>${line.querySelector("small").textContent} perderá acesso ao seu perfil privado.</p>${cta("Remover", "confirm") + cta("Cancelar", "close", "", "soft")}`,
    );
  }
  if (a === "confirm") {
    pendingRemoval.remove();
    dlg.close();
    return notify("Seguidor removido");
  }
  if (a === "reveal") {
    let f = b.previousElementSibling;
    f.type = f.type === "text" ? "password" : "text";
    return;
  }
  if (a === "resend") {
    seconds = 299;
    q("#clock").textContent = "O código expira em 4:59";
    q(".auth .cta").disabled = false;
    return notify("Novo código de exemplo enviado");
  }
  if (a === "shuffle") {
    const t = q("#scramble");
    t.textContent = t.textContent.startsWith("U2")
      ? "B2 U′ R2 F D′ L2 B D2 R U2 L F2 D R2 B′ U2 B2 R F′ U"
      : "U2 R′ F2 L D2 B′ U R2 F D′ L2 B2 D F′ R2 U′ L2 B U2 R";
    return;
  }
  if (a === "session")
    return sheet(
      "Sessões",
      cta("3×3 · Sessão 04", "timer", "cube", "soft") +
        cta("Treino de Sune", "timer&case=sune", "learn", "soft"),
    );
  if (a === "history")
    return sheet(
      "Sessão 04",
      metrics() +
        "<p>Últimos tempos · 3×3</p><p>8,42 · 10,62 · 9,46 · 10,55 · 11,01 · 11,36 · 9,94 · 11,38 · 10,74 · 12,09 · 11,55 · 12,42</p>" +
        graph(),
    );
  if (a === "video")
    return sheet(
      "8,42 s · 3×3",
      '<div class="videoSample"><img src="turn.png" alt="Capa do solve"></div><p>Capa ilustrativa. O protótipo não inclui uma gravação.</p>',
    );
  if (a === "clip") {
    q("#clip").textContent = q("#clip").textContent.startsWith("Adicionar")
      ? "Remover vídeo de exemplo"
      : "Adicionar vídeo de exemplo";
    return;
  }
  if (a === "preview") {
    sheet(
      "Prévia do post",
      q(".shareCard").outerHTML +
        '<p id="caption"></p>' +
        (q("#clip").textContent.startsWith("Remover")
          ? tag("Solve", "play")
          : "") +
        cta("Voltar à edição", "close"),
    );
    q("#caption").textContent = q("textarea").value;
    return;
  }
  if (a === "comments")
    return sheet(
      "Comentários",
      row(1, "Mandou muito!") + row(3, "Essa cruz ficou boa demais."),
    );
  if (a === "more" || a === "send")
    return sheet(
      a === "more" ? "Opções" : "Compartilhar",
      cta("Ver perfil", "private", "profile", "soft") +
        cta("Fechar", "close", "", "soft"),
    );
  if (a === "google")
    return sheet(
      "Conta de exemplo",
      row(2, "ada@cubecore.example") + cta("Continuar como Ada", "profile"),
    );
  if (a === "language")
    return sheet(
      "Idioma",
      "<p>Este estudo usa português do Brasil.</p>" + cta("Continuar", "close"),
    );
});
