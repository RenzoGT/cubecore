import { readFile } from "node:fs/promises";

export const panelCss = await readFile(
  new URL("./panel.css", import.meta.url),
  "utf8",
);

export function panelTheme(cookie) {
  return /(?:^|;\s*)cc-theme=(light|dark)(?:;|$)/u.exec(cookie ?? "")?.[1];
}

export function panel({ state, fixtures, theme, notice, logo }) {
  const ready = state === "ready";
  function card(name, fixture, description, suffix = "") {
    const query = new URLSearchParams(suffix);
    if (theme) query.set("theme", theme);
    const params = query.toString();
    // Fixture URLs are constructed by listeners bound to numeric loopback.
    const href =
      fixture?.url +
      "/" +
      (params ? "?" + params.replaceAll("&", "&amp;") : "");
    return `<article><h2>${name}</h2><div class="state">${fixture ? "Simulado" : "Indisponível"}</div><p>${description}</p>${fixture ? `<a class="link" href="${href}" target="_blank" rel="noreferrer">Abrir ${name.toLowerCase()}</a>` : ""}</article>`;
  }
  return `<!doctype html><html lang="pt-BR"${theme ? ` data-theme="${theme}"` : ""}>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Prévia local · CubeCore</title><link rel="stylesheet" href="/__preview/panel.css">
<header><div class="brand">${logo ? '<img src="/three-faces-small.svg" alt="">' : ""}CubeCore</div></header>
<main><h1>Prévia local</h1><p>Use perfis descartáveis do Chrome e somente dados de teste.</p>
${notice ? `<p role="alert" class="notice">${notice}</p>` : ""}
<section aria-labelledby="training"><h2 id="training">Entrada e treino</h2>
<div class="state">${ready ? "Sessão, treino e sincronização reais · identidade simulada" : "Treino indisponível"}</div>
${
  ready
    ? `<p>Escolha uma conta sintética. Volte a este painel depois de usar Sair no treino.</p>
<div class="actions"><form action="/__preview/sign-in" method="post"><button name="account" value="a">Entrar como A</button> <button name="account" value="b">Entrar como B</button></form>
<a class="link" href="/training">Abrir treino</a><a class="link" href="/login">Ver tela de login</a></div>`
    : "<p>Consulte o estado pelo comando status e recarregue a página.</p>"
}</section>
<div class="cards">
${card("Feed", fixtures.feed, "Posts e vídeos de teste com navegação e reprodução locais.")}
${card("Rascunhos", fixtures.composer, "Compositor com rascunhos neste navegador e publicação simulada.", "lang=pt-BR")}
<article><h2>Comunidade</h2><div class="state">Indisponível</div><p>O módulo aprovado ainda não está presente nesta revisão.</p></article>
</div></main></html>`;
}
