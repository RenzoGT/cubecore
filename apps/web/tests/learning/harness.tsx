// Isolated LEARN-3D demo. The feature is the production code. The post, the
// access checks, the Timer and the drill history around it are simulated in
// memory and disappear on reload.
import { StrictMode, useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import { Button } from "@repo/ui/button";
import { Choice } from "@repo/ui/choice";
import { LessonScreen } from "../../features/learning/index.ts";
import type {
  LessonAccess,
  LessonLocale,
  LessonRequest,
  LessonSource,
  PracticeIntent,
} from "../../features/learning/index.ts";
import type { Stage } from "../../features/learning/renderer/stage.ts";
import { suneCase, suneLesson } from "./fixtures.ts";
import "./harness.css";

const POST = "post-fixture-1";
const query = new URLSearchParams(location.search);

/** Simulated server state. Tests change it through window.learnFixture. */
const server = {
  offline: false,
  withdrawn: false,
  postRevoked: false,
  failing: false,
  requests: [] as LessonRequest[],
  /** Holds answers until release() to exercise late replies. */
  held: null as (() => void)[] | null,
};
let stage: Stage | null = null;
const intents: PracticeIntent[] = [];

const source: LessonSource = {
  async load(request): Promise<LessonAccess> {
    server.requests.push(request);
    const answer: LessonAccess = server.offline
      ? { status: "offline" }
      : server.failing
        ? { status: "failed" }
        : server.withdrawn ||
            request.id !== suneCase.id ||
            request.revision !== suneCase.revision
          ? { status: "gone" }
          : {
              status: "available",
              lesson: suneLesson(request.locale),
              originPostId: server.postRevoked ? null : request.originPostId,
            };
    if (server.held) await new Promise<void>((done) => server.held!.push(done));
    return answer;
  },
};

declare global {
  interface Window {
    learnFixture: {
      server: typeof server;
      intents: PracticeIntent[];
      stage(): Stage | null;
      release(): void;
      setLocale(locale: LessonLocale): void;
      /** The same lesson opened from another post, or through another source. */
      changePost(): void;
      changeSource(): void;
      unmount(): void;
    };
  }
}

const words = {
  "pt-BR": {
    simulated: "Simulado",
    postTitle: "Publicação com a aula marcada",
    post: "“O que mais ajudou no meu OLL foi treinar a Sune devagar.” Esta publicação é um exemplo e não vem de um membro real.",
    openLesson: "Abrir a aula Sune",
    postGone: "Esta publicação não está mais disponível.",
    drill: "Intenção de treino recebida",
    drillText:
      "Aqui entraria o Timer com o caso preparado. Nada é cronometrado nem salvo no treino real.",
    regular: "Intenção de 3×3 normal recebida",
    regularText:
      "O Timer pediria um embaralhamento novo. Nenhum dado da aula foi junto.",
    lesson: "Aula",
    setup: "Preparação",
    assisted: "Com ajuda",
    yes: "Sim",
    no: "Não",
    reps: "Treinos nesta demonstração",
    pbs: "Solves e recordes de 3×3 alterados",
    finish: "Registrar uma repetição simulada",
    back: "Voltar para a aula",
    controls: "Controles da demonstração",
    language: "Idioma",
    theme: "Tema da demonstração",
    system: "Sistema",
    light: "Claro",
    dark: "Escuro",
    diagram: "Desligar o cubo 3D",
    lose: "Simular perda de contexto 3D",
    offline: "Sem conexão",
    withdrawn: "Aula retirada",
    revoked: "Publicação revogada",
  },
  en: {
    simulated: "Simulated",
    postTitle: "Post with a tagged lesson",
    post: "“Drilling Sune slowly helped my OLL the most.” This post is a sample and does not come from a real member.",
    openLesson: "Open the Sune lesson",
    postGone: "This post is no longer available.",
    drill: "Drill intent received",
    drillText:
      "The Timer would open here with the case ready. Nothing is timed or saved to real training.",
    regular: "Regular 3×3 intent received",
    regularText:
      "The Timer would ask for a new scramble. No lesson data came along.",
    lesson: "Lesson",
    setup: "Setup",
    assisted: "Assisted",
    yes: "Yes",
    no: "No",
    reps: "Drills in this demo",
    pbs: "3×3 solves and bests changed",
    finish: "Record a simulated repetition",
    back: "Return to the lesson",
    controls: "Demo controls",
    language: "Language",
    theme: "Demo theme",
    system: "System",
    light: "Light",
    dark: "Dark",
    diagram: "Turn the 3D cube off",
    lose: "Simulate 3D context loss",
    offline: "Offline",
    withdrawn: "Lesson withdrawn",
    revoked: "Post revoked",
  },
} satisfies Record<LessonLocale, Record<string, string>>;

type Place =
  | { at: "post" }
  | { at: "lesson"; step: number }
  | { at: "timer"; intent: PracticeIntent; step: number };
type Theme = "system" | "light" | "dark";

function Demo() {
  const [locale, setLocale] = useState<LessonLocale>(
    query.get("locale") === "en" ? "en" : "pt-BR",
  );
  const [theme, setTheme] = useState<Theme>(
    (query.get("theme") as Theme | null) ?? "system",
  );
  const [diagram, setDiagram] = useState(query.get("webgl") === "off");
  const [place, setPlace] = useState<Place>(
    query.get("at") === "post"
      ? { at: "post" }
      : { at: "lesson", step: Number(query.get("step") ?? 0) },
  );
  const [drills, setDrills] = useState(0);
  const [post, setPost] = useState(POST);
  const [access, setAccess] = useState(source);
  const [, refresh] = useState(0);
  const t = words[locale];

  useEffect(() => {
    if (theme === "system") delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = theme;
    document.documentElement.lang = locale;
  }, [locale, theme]);

  useEffect(() => {
    window.learnFixture = {
      server,
      intents,
      stage: () => stage,
      release: () => {
        const held = server.held ?? [];
        server.held = null;
        for (const done of held) done();
      },
      setLocale,
      changePost: () => setPost("post-fixture-2"),
      changeSource: () => setAccess({ ...source }),
      unmount: () => root.unmount(),
    };
  }, []);

  const flag = (
    key: "offline" | "withdrawn" | "postRevoked",
    label: string,
  ) => (
    <label className="demo-check">
      <input
        type="checkbox"
        checked={server[key]}
        onChange={(event) => {
          server[key] = event.currentTarget.checked;
          refresh((n) => n + 1);
        }}
      />
      {label}
    </label>
  );

  const open = useMemo(
    () => ({
      back: () => setPlace({ at: "post" }),
      practice: (intent: PracticeIntent, { step }: { step: number }) => {
        intents.push(intent);
        setPlace({ at: "timer", intent, step });
      },
    }),
    [],
  );

  return (
    <div className="demo">
      {place.at === "post" && (
        <main className="demo-page">
          <span className="demo-tag">{t.simulated}</span>
          <h1>{t.postTitle}</h1>
          <p>{server.postRevoked ? t.postGone : t.post}</p>
          {!server.postRevoked && (
            <Button onClick={() => setPlace({ at: "lesson", step: 0 })}>
              {t.openLesson}
            </Button>
          )}
        </main>
      )}
      {place.at === "lesson" && (
        <LessonScreen
          lessonId={suneCase.id}
          revision={suneCase.revision}
          locale={locale}
          originPostId={post}
          source={access}
          initialStep={place.step}
          localDrills={drills}
          renderer={diagram ? "diagram" : "auto"}
          onStage={keepStage}
          onBack={open.back}
          onOpenPost={open.back}
          onPractice={open.practice}
        />
      )}
      {place.at === "timer" && (
        <main className="demo-page">
          <span className="demo-tag">{t.simulated}</span>
          <h1>{place.intent.kind === "drill" ? t.drill : t.regular}</h1>
          <p>{place.intent.kind === "drill" ? t.drillText : t.regularText}</p>
          <dl>
            {place.intent.kind === "drill" && (
              <>
                <dt>{t.lesson}</dt>
                <dd>
                  {place.intent.lessonId} · r{place.intent.revision}
                </dd>
                <dt>{t.setup}</dt>
                <dd>{place.intent.setup}</dd>
                <dt>{t.assisted}</dt>
                <dd>{place.intent.assisted ? t.yes : t.no}</dd>
              </>
            )}
            <dt>{t.reps}</dt>
            <dd data-testid="drills">{drills}</dd>
            <dt>{t.pbs}</dt>
            <dd>0</dd>
          </dl>
          {place.intent.kind === "drill" && (
            <Button
              variant="secondary"
              onClick={() => setDrills((count) => count + 1)}
            >
              {t.finish}
            </Button>
          )}
          <Button onClick={() => setPlace({ at: "lesson", step: place.step })}>
            {t.back}
          </Button>
        </main>
      )}
      {!query.has("clean") && (
        <details className="demo-panel">
          <summary>{t.controls}</summary>
          <form onSubmit={(event) => event.preventDefault()}>
            <Choice
              label={t.language}
              value={locale}
              onChange={setLocale}
              items={[
                { value: "pt-BR", label: "Português" },
                { value: "en", label: "English" },
              ]}
            />
            <Choice
              label={t.theme}
              value={theme}
              onChange={setTheme}
              items={[
                { value: "system", label: t.system },
                { value: "light", label: t.light },
                { value: "dark", label: t.dark },
              ]}
            />
            {flag("offline", t.offline)}
            {flag("withdrawn", t.withdrawn)}
            {flag("postRevoked", t.revoked)}
            <label className="demo-check">
              <input
                type="checkbox"
                checked={diagram}
                onChange={(event) => setDiagram(event.currentTarget.checked)}
              />
              {t.diagram}
            </label>
            <Button
              variant="secondary"
              onClick={() =>
                stage?.canvas
                  .getContext("webgl2")
                  ?.getExtension("WEBGL_lose_context")
                  ?.loseContext()
              }
            >
              {t.lose}
            </Button>
          </form>
        </details>
      )}
    </div>
  );
}

function keepStage(next: Stage | null) {
  stage = next;
}

const root = createRoot(document.getElementById("root")!);
root.render(
  <StrictMode>
    <Demo />
  </StrictMode>,
);
