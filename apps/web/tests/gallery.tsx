import { useState } from "react";
import { createRoot } from "react-dom/client";
import { Badge } from "@repo/ui/badge";
import { Button } from "@repo/ui/button";
import { ConfirmationDialog } from "@repo/ui/confirmation-dialog";
import { FeedTabs } from "@repo/ui/feed-tabs";
import { Notice, UploadProgress } from "@repo/ui/feedback";
import { AppShell } from "@repo/ui/navigation";
import { Post } from "@repo/ui/post";
import { TextField } from "@repo/ui/text-field";
import { Brand } from "../components/brand";
import "@repo/ui/styles.css";
import "../app/globals.css";
import "./gallery.css";

const en = {
  gallery: "Component preview · Synthetic data",
  navigation: "Navigation",
  skip: "Skip to content",
  home: "Home",
  explore: "Explore",
  timer: "Timer",
  performance: "Performance",
  learn: "Learn",
  competitions: "Competitions",
  rankings: "Rankings",
  notifications: "Notifications",
  inbox: "Inbox",
  profile: "Profile",
  create: "Create",
  feeds: "Feeds",
  following: "Following",
  forYou: "For you",
  empty: "You’re all caught up",
  time: "8.42 s",
  elapsed: "12 min ago",
  solve: "Solve",
  manual: "Manual",
  wca: "WCA result",
  caption:
    "My first sub-9 on camera! Practicing the last layer has finally paid off.",
  video: "Demo video",
  like: "Like · 124",
  comment: "Comments · 18",
  save: "Save",
  controls: "Controls",
  email: "Email address",
  badEmail: "Enter a complete email address.",
  disabled: "Continue",
  feedback: "Feedback",
  loading: "Loading your feed",
  offline: "You’re offline",
  offlineDetail: "Reconnect to refresh your feed and publish.",
  success: "Session synced",
  successDetail: "Your solves are in your account.",
  uploading: "Uploading video",
  processing: "Processing video",
  ready: "Video ready",
  uploadDetail: "Keep this screen open until the upload finishes.",
  uploadError: "Upload interrupted",
  uploadRetry: "Retry upload",
  publish: "Publish solve",
  publishTitle: "Publish this solve?",
  audience:
    "Your followers will see the video and time. Your full session stays private.",
  cancel: "Cancel",
  publishError: "Publication failed. Try again.",
  reviewed: "Confirmation tested",
};
const ptBR: typeof en = {
  gallery: "Prévia de componentes · Dados fictícios",
  navigation: "Navegação",
  skip: "Pular para o conteúdo",
  home: "Início",
  explore: "Explorar",
  timer: "Timer",
  performance: "Desempenho",
  learn: "Aprender",
  competitions: "Competições",
  rankings: "Classificações",
  notifications: "Notificações",
  inbox: "Mensagens",
  profile: "Perfil",
  create: "Criar",
  feeds: "Feeds",
  following: "Seguindo",
  forYou: "Para você",
  empty: "Você está em dia com as novidades",
  time: "8,42 s",
  elapsed: "há 12 min",
  solve: "Solve",
  manual: "Manual",
  wca: "Resultado WCA",
  caption:
    "Meu primeiro sub-9 em vídeo! A prática da última camada finalmente deu resultado.",
  video: "Vídeo de demonstração",
  like: "Curtir · 124",
  comment: "Comentários · 18",
  save: "Salvar",
  controls: "Controles",
  email: "Endereço de e-mail",
  badEmail: "Informe um endereço de e-mail completo.",
  disabled: "Continuar",
  feedback: "Estados da interface",
  loading: "Carregando seu feed",
  offline: "Você está offline",
  offlineDetail: "Reconecte-se para atualizar o feed e publicar.",
  success: "Sessão sincronizada",
  successDetail: "Suas resoluções já estão na sua conta.",
  uploading: "Enviando vídeo",
  processing: "Processando vídeo",
  ready: "Vídeo pronto",
  uploadDetail: "Mantenha esta tela aberta até o envio do vídeo terminar.",
  uploadError: "O envio foi interrompido",
  uploadRetry: "Tentar enviar novamente",
  publish: "Publicar solve",
  publishTitle: "Publicar este solve?",
  audience:
    "Seus seguidores verão o vídeo e o tempo. A sessão completa de treinamento continuará privada.",
  cancel: "Cancelar",
  publishError: "A publicação falhou. Tente novamente.",
  reviewed: "Confirmação testada",
};

const copy = document.documentElement.lang === "en" ? en : ptBR;
const params = new URLSearchParams(location.search);
const keys = [
  "home",
  "explore",
  "timer",
  "performance",
  "learn",
  "competitions",
  "rankings",
  "notifications",
  "inbox",
  "profile",
  "create",
] as const;
type Destination = (typeof keys)[number];
const destinations = Object.fromEntries(
  keys.map((key) => {
    const query = new URLSearchParams(params);
    query.set("destination", key);
    return [key, { label: copy[key], href: `?${query}` }];
  }),
) as Record<Destination, { label: string; href: string }>;
const selected =
  keys.find((key) => key === params.get("destination")) ?? "home";
const uploadStates = ["uploading", "processing", "ready"] as const;

function Gallery() {
  const [liked, setLiked] = useState(false);
  const [saved, setSaved] = useState(false);
  const [comment, setComment] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [retry, setRetry] = useState(false);

  return (
    <AppShell
      brand={<Brand />}
      navigationLabel={copy.navigation}
      destinations={destinations}
      active={selected}
      skipLabel={copy.skip}
    >
      <p className="preview-label">{copy.gallery}</p>
      {selected !== "home" ? (
        <h1 className="preview-label">{copy[selected]}</h1>
      ) : (
        <FeedTabs
          label={copy.feeds}
          tabs={{
            following: {
              label: copy.following,
              content: (
                <Post
                  author={{ name: "Lu Martins", initials: "LM" }}
                  published={{
                    dateTime: "2026-12-18T12:00:00Z",
                    label: copy.elapsed,
                  }}
                  result={{ time: copy.time, event: "3×3", source: "timer" }}
                  video={{ src: "/fixture.webm", poster: "/art/cube-turn.webp" }}
                  labels={copy}
                  caption={copy.caption}
                  actions={{
                    heart: {
                      label: liked
                        ? copy.like.replace("124", "125")
                        : copy.like,
                      count: liked ? "125" : "124",
                      pressed: liked,
                      onClick: () => setLiked(!liked),
                    },
                    comment: {
                      label: copy.comment,
                      count: "18",
                      pressed: comment,
                      onClick: () => setComment(!comment),
                    },
                    bookmark: {
                      label: copy.save,
                      pressed: saved,
                      onClick: () => setSaved(!saved),
                    },
                  }}
                />
              ),
            },
            forYou: {
              label: copy.forYou,
              content: <p className="preview-label">{copy.empty}</p>,
            },
          }}
        />
      )}
      <div className="preview-specimens">
        <section aria-labelledby="controls">
          <h2 id="controls">{copy.controls}</h2>
          <TextField
            label={copy.email}
            type="email"
            defaultValue="cuber@"
            error={copy.badEmail}
          />
          <Button disabled>{copy.disabled}</Button>
          <div className="preview-badges">
            <Badge kind="solve">{copy.solve}</Badge>
            <Badge kind="timer">{copy.timer}</Badge>
            <Badge kind="manual">{copy.manual}</Badge>
            <Badge kind="wca">{copy.wca}</Badge>
          </div>
          <ConfirmationDialog
            title={copy.publishTitle}
            description={copy.audience}
            triggerLabel={copy.publish}
            confirmLabel={copy.publish}
            cancelLabel={copy.cancel}
            failureLabel={copy.publishError}
            onConfirm={async () => {
              if (params.has("confirmError"))
                throw new Error("Synthetic failure");
              setConfirmed(true);
            }}
          >
            <div className="preview-detail">
              <span>3×3 · {copy.timer}</span>
              <strong>{copy.time}</strong>
            </div>
          </ConfirmationDialog>
          {confirmed && <Notice tone="success" title={copy.reviewed} live />}
        </section>
        <section aria-labelledby="feedback">
          <h2 id="feedback">{copy.feedback}</h2>
          <Notice tone="loading" title={copy.loading} live />
          <Notice
            tone="offline"
            title={copy.offline}
            detail={copy.offlineDetail}
            live
          />
          <Notice
            tone="success"
            title={copy.success}
            detail={copy.successDetail}
          />
          <UploadProgress
            state={
              retry
                ? { status: "uploading" }
                : {
                    status: "error",
                    retry: {
                      label: copy.uploadRetry,
                      onClick: () => setRetry(true),
                    },
                  }
            }
            title={retry ? copy.uploading : copy.uploadError}
          />
          {uploadStates.map((status) => (
            <UploadProgress
              key={status}
              state={
                status === "uploading" ? { status, percent: 68 } : { status }
              }
              title={copy[status]}
              detail={status === "uploading" ? copy.uploadDetail : undefined}
            />
          ))}
        </section>
      </div>
    </AppShell>
  );
}

const root = document.getElementById("root");
if (root) createRoot(root).render(<Gallery />);
