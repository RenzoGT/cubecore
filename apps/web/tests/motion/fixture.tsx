// Isolated motion fixtures. Every demo consumes the production components
// from packages/ui; the data, timings and network outcomes are synthetic and
// labelled as such. Nothing here ships in the app.
import { useCallback, useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { Button } from "@repo/ui/button";
import { CubePolicy } from "@repo/ui/cube";
import {
  ActivityStatus,
  LoopingCube,
  PageLoader,
  PaginationLoader,
  Splash,
} from "@repo/ui/cube-loader";
import type { Activity, Progress } from "@repo/ui/cube-loader";
import { Icon } from "@repo/ui/icon";
import { UploadProgress } from "@repo/ui/feedback";
import {
  ExpandableVideo,
  PullToRefresh,
  SlidingPages,
} from "@repo/ui/motion-gestures";
import {
  AnimatedCount,
  BookmarkButton,
  DoubleTapLike,
  NewPostEnter,
  ReactionButton,
  sharedTransition,
  UploadCube,
} from "@repo/ui/motion-social";
import type { UploadPhase } from "@repo/ui/motion-social";
import { PersonalBest } from "@repo/ui/personal-best";
import type { BestCelebration } from "@repo/ui/personal-best";
import { activeFrames, manualClock } from "@repo/ui/motion/engine";
import "@repo/ui/styles.css";
import "@repo/ui/motion-social.css";
import "./fixture.css";

const params = new URLSearchParams(location.search);
const locale = params.get("lang") === "en" ? "en" : "pt-BR";
if (params.get("theme")) document.documentElement.dataset.theme = params.get("theme")!;
document.documentElement.lang = locale;
const t = (pt: string, en: string) => (locale === "pt-BR" ? pt : en);
// Three.js is only fetched when a cube first asks for WebGL.
let webgl: typeof import("@repo/ui/motion/cube-webgl") | undefined;
const policy = {
  loadWebgl: () =>
    import("@repo/ui/motion/cube-webgl").then((module) => {
      webgl = module;
      return module;
    }),
};

const motionFixture: Record<string, unknown> = {
  activeFrames,
  webglViews: () => webgl?.webglViews() ?? 0,
  webglLoaded: () => webgl !== undefined,
  manualClock: params.has("virtual") ? manualClock() : null,
};
Object.defineProperty(window, "motionFixture", { value: motionFixture });

function Section({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section className="fx-card" id={id} aria-labelledby={id + "-title"}>
      <h2 id={id + "-title"}>{title}</h2>
      {children}
    </section>
  );
}

function Cubes() {
  const [webgl, setWebgl] = useState(params.get("webgl") === "1");
  return (
    <Section id="cubes" title={t("Cubo · Sune e inverso", "Cube · Sune and inverse")}>
      <div className="fx-row" data-testid="cube-sizes">
        {[20, 24, 32, 40].map((size) => (
          <LoopingCube key={size} size={size} />
        ))}
        <LoopingCube size={96} renderer="css" />
        {webgl && (
          <span data-testid="webgl-cubes" className="fx-row">
            <LoopingCube size={96} renderer="webgl" />
            <LoopingCube size={160} renderer="webgl" />
          </span>
        )}
        <LoopingCube size={40} renderer="flat" />
      </div>
      <Button variant="secondary" onClick={() => setWebgl(!webgl)}>
        {webgl ? t("Remover cubos WebGL", "Remove WebGL cubes") : t("Mostrar cubos WebGL", "Show WebGL cubes")}
      </Button>
    </Section>
  );
}

function Work() {
  const [state, setState] = useState<Activity>("idle");
  const [ms, setMs] = useState(1500);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  function start(outcome: "done" | "failed") {
    clearTimeout(timer.current);
    setState("working");
    timer.current = setTimeout(() => setState(outcome), ms);
  }
  return (
    <Section id="inline" title={t("Carregamento inline, sucesso e erro", "Inline loading, success and error")}>
      <div className="fx-row">
        {[300, 1500, 4000].map((value) => (
          <label key={value} className="fx-choice">
            <input type="radio" name="work" checked={ms === value} onChange={() => setMs(value)} />
            {value} ms
          </label>
        ))}
      </div>
      <div className="fx-row">
        <Button onClick={() => start("done")}>{t("Trabalho com sucesso", "Work that succeeds")}</Button>
        <Button variant="secondary" onClick={() => start("failed")}>
          {t("Trabalho com falha", "Work that fails")}
        </Button>
        <Button variant="quiet" onClick={() => setState("working")}>
          {t("Iniciar", "Start")}
        </Button>
        <Button variant="quiet" onClick={() => setState("done")}>
          {t("Concluir", "Complete")}
        </Button>
      </div>
      <div data-testid="inline-status">
        <ActivityStatus
          state={state}
          label={
            state === "working"
              ? t("Salvando tempo…", "Saving time…")
              : state === "done"
                ? t("Tempo salvo", "Time saved")
                : t("Não foi possível salvar", "Could not save")
          }
        />
      </div>
    </Section>
  );
}

function Sync() {
  const [progress, setProgress] = useState<Progress | undefined>();
  const [state, setState] = useState<Activity>("idle");
  return (
    <Section id="sync" title={t("Sincronização com itens confirmados", "Sync with confirmed items")}>
      <div className="fx-row">
        <Button
          onClick={() => {
            setState("working");
            setProgress({ done: 0, total: 5 });
          }}
        >
          {t("Iniciar (5 tempos)", "Start (5 times)")}
        </Button>
        <Button
          variant="secondary"
          disabled={state !== "working"}
          onClick={() => {
            const next = Math.min(5, (progress?.done ?? 0) + 1);
            setProgress({ done: next, total: 5 });
            if (next === 5) setState("done");
          }}
        >
          {t("Servidor confirmou 1", "Server confirmed 1")}
        </Button>
        <Button variant="quiet" disabled={state !== "working"} onClick={() => setState("failed")}>
          {t("Falha de rede", "Network failure")}
        </Button>
      </div>
      <div data-testid="sync-status">
        <ActivityStatus
          state={state}
          tempo="calm"
          size={40}
          progress={state === "working" ? progress : undefined}
          label={
            state === "done"
              ? t("Tudo sincronizado", "All synced")
              : state === "failed"
                ? t("Sincronização pausada", "Sync paused")
                : t(`Sincronizando ${progress?.done ?? 0} de 5 tempos`, `Syncing ${progress?.done ?? 0} of 5 times`)
          }
        />
      </div>
    </Section>
  );
}

function Pages() {
  const [loading, setLoading] = useState(false);
  const [more, setMore] = useState(false);
  const [splash, setSplash] = useState(params.has("splash"));
  useEffect(() => {
    Object.assign(motionFixture, { setSplash });
  }, []);
  return (
    <Section id="page" title={t("Página, paginação e splash", "Page, pagination and splash")}>
      <div className="fx-row">
        <Button onClick={() => setLoading(!loading)}>{loading ? t("Página pronta", "Page ready") : t("Carregar página", "Load page")}</Button>
        <Button variant="secondary" onClick={() => setMore(!more)}>
          {more ? t("Página seguinte pronta", "Next page ready") : t("Carregar mais", "Load more")}
        </Button>
        <Button variant="quiet" onClick={() => setSplash(!splash)}>
          {splash ? t("App pronto", "App ready") : t("Abrir splash", "Open splash")}
        </Button>
      </div>
      <header className="fx-header">
        <span className="fx-brand">
          <span className="fx-mark" />
          CubeCore
        </span>
      </header>
      <div className="fx-page" data-testid="page-host">
        <PageLoader active={loading} label={t("Carregando feed", "Loading feed")} />
        {!loading && <p className="cc-enter">{t("Conteúdo pronto (fixture).", "Content ready (fixture).")}</p>}
        <div className="fx-post">{t("Último post", "Last post")}</div>
        <PaginationLoader active={more} label={t("Carregando mais posts", "Loading more posts")} />
      </div>
      <Splash ready={!splash} label={t("Abrindo o CubeCore", "Opening CubeCore")} target={() => document.querySelector(".fx-mark")} />
    </Section>
  );
}

function Best() {
  const [celebration, setCelebration] = useState<BestCelebration | null>(null);
  return (
    <Section id="pb" title={t("Recorde pessoal", "Personal best")}>
      <PersonalBest celebration={celebration} className="fx-best">
        <b className="fx-time">8.42</b>
      </PersonalBest>
      <div className="fx-row">
        <Button
          onClick={() =>
            setCelebration({
              id: String(Date.now()),
              chip: t("Recorde pessoal · −0.31 s", "Personal best · −0.31 s"),
              detail: t("Anterior 8.73", "Previous 8.73"),
              announcement: t("Recorde pessoal: 8.42 segundos, 0.31 mais rápido", "Personal best: 8.42 seconds, 0.31 faster"),
            })
          }
        >
          {t("Salvar recorde", "Save a record")}
        </Button>
        <Button variant="secondary" onClick={() => setCelebration(null)}>
          {t("Próxima tentativa", "Next attempt")}
        </Button>
      </div>
    </Section>
  );
}

// The shared Notice through the exported UploadProgress, as WEB4 would use it.
function Processing() {
  const [status, setStatus] = useState<"processing" | "ready" | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  function run(ms: number) {
    clearTimeout(timer.current);
    setStatus("processing");
    timer.current = setTimeout(() => setStatus("ready"), ms);
  }
  return (
    <Section id="notice" title={t("Aviso de processamento", "Processing notice")}>
      <div className="fx-row">
        {[300, 400, 1500].map((ms) => (
          <Button key={ms} variant="secondary" onClick={() => run(ms)}>
            {t("Processar", "Process")} {ms} ms
          </Button>
        ))}
      </div>
      <div data-testid="notice">
        {status && (
          <UploadProgress
            state={{ status }}
            title={status === "ready" ? t("Vídeo pronto", "Video ready") : t("Processando vídeo", "Processing video")}
          />
        )}
      </div>
    </Section>
  );
}

function Upload() {
  const [phase, setPhase] = useState<UploadPhase>({ status: "uploading", percent: 0 });
  const percent = "percent" in phase ? phase.percent : 100;
  return (
    <Section id="upload" title={t("Envio e processamento de vídeo", "Video upload and processing")}>
      <UploadCube
        phase={phase}
        label={
          phase.status === "uploading"
            ? t(`Enviando vídeo · ${percent}%`, `Uploading video · ${percent}%`)
            : phase.status === "processing"
              ? t("Processando vídeo", "Processing video")
              : phase.status === "ready"
                ? t("Vídeo pronto", "Video ready")
                : t(`Envio interrompido em ${percent}%`, `Upload interrupted at ${percent}%`)
        }
      />
      <div className="fx-row">
        <Button onClick={() => setPhase({ status: "uploading", percent: Math.min(100, percent + 25) })}>
          {t("+25% de bytes", "+25% bytes")}
        </Button>
        <Button variant="secondary" onClick={() => setPhase({ status: "processing" })}>
          {t("Processando", "Processing")}
        </Button>
        <Button variant="secondary" onClick={() => setPhase({ status: "ready" })}>
          {t("Pronto", "Ready")}
        </Button>
        <Button variant="quiet" onClick={() => setPhase({ status: "failed", percent })}>
          {t("Falhar", "Fail")}
        </Button>
        <Button variant="quiet" onClick={() => setPhase({ status: "uploading", percent: 0 })}>
          {t("Reiniciar", "Restart")}
        </Button>
      </div>
    </Section>
  );
}

const reactions = [
  { id: "like", label: t("Curtir", "Like"), symbol: "❤️" },
  { id: "fire", label: t("Fogo", "Fire"), symbol: "🔥" },
  { id: "clap", label: t("Aplausos", "Clap"), symbol: "👏" },
  { id: "wow", label: t("Uau", "Wow"), symbol: "😮" },
  { id: "cube", label: t("Cubo", "Cube"), symbol: "🧊" },
];

function Social() {
  const [reaction, setReaction] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [base, setBase] = useState(999);
  const [posts, setPosts] = useState<string[]>([]);
  const count = base + (reaction ? 1 : 0);
  return (
    <Section id="social" title={t("Post: curtir, reações, contadores e salvar", "Post: like, reactions, counters and save")}>
      <article className="fx-social-post">
        <DoubleTapLike liked={!!reaction} onLike={() => setReaction("like")}>
          <div className="fx-media" data-testid="media">
            <span>{t("Mídia (fixture) · toque duas vezes", "Media (fixture) · double tap")}</span>
          </div>
        </DoubleTapLike>
        <div className="fx-actions">
          <ReactionButton
            reaction={reaction}
            reactions={reactions}
            onReact={setReaction}
            label={t("Curtir", "Like")}
            trayLabel={t("Reações", "Reactions")}
            count={<AnimatedCount value={count} locale={locale} label={t("curtidas", "likes")} />}
          />
          <BookmarkButton
            saved={saved}
            onChange={setSaved}
            label={t("Salvar", "Save")}
            savedMessage={t("Salvo. Só você vê.", "Saved. Only you can see it.")}
            action={{ label: t("Ver salvos", "View saved"), href: "#social" }}
          />
          <Button variant="quiet" onClick={() => setBase(base === 999 ? 12_399 : 999)}>
            {t("Mudar contagem", "Change count")}
          </Button>
        </div>
      </article>
      <div className="fx-row">
        <Button
          variant="secondary"
          onClick={() => setPosts([`${t("Post confirmado pelo servidor (fixture)", "Post confirmed by the server (fixture)")} #${posts.length + 1}`, ...posts])}
        >
          {t("Servidor confirmou a publicação", "Server confirmed the post")}
        </Button>
      </div>
      <div className="fx-feed" data-testid="feed">
        {posts.map((post) => (
          <NewPostEnter key={post}>
            <div className="fx-post">{post}</div>
          </NewPostEnter>
        ))}
        <div className="fx-post">{t("Post anterior", "Earlier post")}</div>
      </div>
    </Section>
  );
}

function List({ label, count = 12 }: { label: string; count?: number }) {
  return (
    <ol className="fx-list">
      {Array.from({ length: count }, (_, i) => (
        <li key={i}>
          {label} {i + 1}
        </li>
      ))}
    </ol>
  );
}

function Navigation() {
  const [tab, setTab] = useState("following");
  const [destination, setDestination] = useState("home");
  const [refreshes, setRefreshes] = useState(0);
  // Pull regressions count requests when they start, not when they settle.
  const [starts, setStarts] = useState(0);
  const refresh = useCallback(() => {
    setStarts((n) => n + 1);
    return new Promise<void>((done) => setTimeout(() => { setRefreshes((n) => n + 1); done(); }, 900));
  }, []);
  return (
    <Section id="navigation" title={t("Abas, navegação e puxar para atualizar", "Tabs, navigation and pull to refresh")}>
      <div className="fx-phone" data-testid="tabs">
        <SlidingPages
          label={t("Feeds", "Feeds")}
          active={tab}
          onChange={setTab}
          pages={[
            {
              id: "following",
              label: t("Seguindo", "Following"),
              content: (
                <PullToRefresh onRefresh={refresh} label={t("Atualizar", "Refresh")} refreshingLabel={t("Atualizando feed", "Refreshing feed")}>
                  <p data-testid="refreshes">{t("Atualizações", "Refreshes")}: {refreshes}</p>
                  <p data-testid="refresh-starts" hidden>{starts}</p>
                  <List label={t("Seguindo · post", "Following · post")} />
                </PullToRefresh>
              ),
            },
            { id: "forYou", label: t("Para você", "For you"), content: <List label={t("Para você · post", "For you · post")} /> },
          ]}
        />
      </div>
      <div className="fx-phone" data-testid="destinations">
        <SlidingPages
          variant="destinations"
          draggable={false}
          label={t("Navegação", "Navigation")}
          active={destination}
          onChange={setDestination}
          instant={["timer"]}
          pages={[
            ["home", t("Início", "Home")],
            ["explore", t("Explorar", "Explore")],
            ["timer", "Timer"],
            ["learn", t("Aprender", "Learn")],
            ["profile", t("Perfil", "Profile")],
          ].map(([id, label]) => ({ id: id!, label: label!, content: <List label={label!} count={4} /> }))}
        />
      </div>
    </Section>
  );
}

function Moments() {
  const [composer, setComposer] = useState(false);
  return (
    <Section id="moments" title={t("Vídeo em tela cheia e Timer → composer", "Full-screen video and Timer → composer")}>
      <ExpandableVideo src="/solve.webm" poster="/solve.webp" label={t("Vídeo da resolução", "Solve video")} closeLabel={t("Fechar vídeo", "Close video")} />
      {!composer ? (
        <div className="fx-timer">
          <div className="fx-time-card" style={{ viewTransitionName: "cc-time-card" }}>
            <b>8.42</b>
          </div>
          <Button onClick={() => void sharedTransition(() => setComposer(true))}>
            <Icon name="share" />
            {t("Compartilhar tempo", "Share time")}
          </Button>
        </div>
      ) : (
        <div className="fx-composer" role="dialog" aria-label={t("Novo post", "New post")}>
          <div className="fx-time-card fx-time-card-small" style={{ viewTransitionName: "cc-time-card" }}>
            <b>8.42</b>
          </div>
          <p>{t("Rascunho privado (fixture). Nada é publicado.", "Private draft (fixture). Nothing is published.")}</p>
          <Button variant="secondary" onClick={() => void sharedTransition(() => setComposer(false))}>
            {t("Voltar ao Timer", "Back to Timer")}
          </Button>
        </div>
      )}
    </Section>
  );
}

function App() {
  useEffect(() => {
    document.title = "CubeCore motion fixtures";
  }, []);
  return (
    <CubePolicy value={policy}>
      <main className="fx">
        <p className="fx-banner" role="note">
          {t("Fixtures de motion · dados sintéticos, sem rede, sem publicação", "Motion fixtures · synthetic data, no network, nothing is published")}
        </p>
        <Cubes />
        <Work />
        <Sync />
        <Pages />
        <Upload />
        <Processing />
        <Best />
        <Social />
        <Navigation />
        <Moments />
      </main>
    </CubePolicy>
  );
}

createRoot(document.getElementById("root")!).render(<App />);
