import { createRoot } from "react-dom/client";
import {
  ComposerScreen,
  DraftList,
  createComposerController,
} from "../../../features/social/composer/index.ts";
import type {
  ComposerClient,
  ComposerController,
  ComposerEntry,
  ComposerSession,
  Receipt,
  ServerPreview,
} from "../../../features/social/composer/index.ts";
import { draftFixture as drafts } from "../../post-drafts/harness.ts";
import type { UploadStatus } from "../../../features/social/composer/contracts.ts";

const params = new URLSearchParams(location.search);
const locale = params.get("lang") === "pt-BR" ? "pt-BR" : "en";
document.documentElement.lang = locale;
document.documentElement.dataset.theme = params.get("theme") ?? "light";
const root = createRoot(document.getElementById("app")!);
const postId = "40000000-0000-4000-8000-000000000001";
let owner = drafts.ownerA;
let store: Awaited<ReturnType<typeof drafts.use>>;
let controller: ComposerController;
let lifetime: AbortController;
let session: ComposerSession;
let revision = 1;
let confirmed = 0;
const flags = {
  privateProfile: true,
  lostAck: false,
  deleted: false,
  expiredPreview: false,
  stale: false,
  failTransfer: false,
  failProcessing: false,
  neverReady: false,
  foreignMedia: false,
  hold: "",
};
let release = () => {};
let held = "";
let transferAborted = 0;
const requests = {
  previews: 0,
  transfers: 0,
  status: 0,
  navigations: 0,
  abandons: 0,
  creates: [] as Parameters<ComposerClient["createPost"]>[0][],
  edits: [] as Parameters<ComposerClient["editPost"]>[0][],
  uploads: [] as string[],
};
const uploads = new Map<
  string,
  UploadStatus & { owner: string; polls: number }
>();
const mediaForOperation = new Map<string, string>();
const previews = new Map<string, number>();

const reply = (code: string, outcome = "rejected") =>
  Object.assign(new Error(code), { code, outcome });
const delay = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));
async function gate(label: string) {
  if (flags.hold !== label) return;
  flags.hold = "";
  held = label;
  await new Promise<void>((resolve) => {
    release = resolve;
  });
  held = "";
}

function status(mediaId: string, actor: string) {
  const upload = uploads.get(mediaId);
  if (!upload || upload.owner !== actor) throw reply("UNAVAILABLE");
  const {
    mediaId: id,
    state,
    bytesExpected,
    bytesReceived,
    uploadExpiresAt,
    failure,
  } = upload;
  return {
    mediaId: id,
    state,
    bytesExpected,
    bytesReceived,
    uploadExpiresAt,
    failure,
  };
}

const client: ComposerClient = {
  async beginUpload({ input }) {
    const actor = owner;
    const id = mediaForOperation.get(input.operationId) ?? crypto.randomUUID();
    if (!uploads.has(id)) {
      uploads.set(id, {
        mediaId: id,
        owner: actor,
        polls: 0,
        state: "UPLOADING",
        bytesExpected: input.bytes,
        bytesReceived: 0,
        uploadExpiresAt: new Date(Date.now() + 900_000).toISOString(),
        failure: null,
      });
      mediaForOperation.set(input.operationId, id);
    }
    requests.uploads.push(input.operationId);
    await gate("begin");
    return {
      upload: status(id, actor),
      capability: {
        url: "fixture:" + id,
        contentType: input.mediaType === "WEBM" ? "video/webm" : "video/mp4",
        expiresAt: status(id, actor).uploadExpiresAt,
      },
    };
  },
  async putUpload({ capability, file, onProgress }, signal) {
    requests.transfers++;
    const upload = uploads.get(capability.url.slice("fixture:".length))!;
    const first = await file.slice(0, Math.floor(file.size / 2)).arrayBuffer();
    onProgress?.(first.byteLength, file.size);
    signal?.addEventListener(
      "abort",
      () => {
        transferAborted++;
      },
      { once: true },
    );
    await gate("put");
    await delay(450);
    const rest = await file.slice(first.byteLength).arrayBuffer();
    // Deliberately deliver one late callback after an obsolete request.
    onProgress?.(first.byteLength + rest.byteLength, file.size);
    signal?.throwIfAborted();
    if (flags.failTransfer) throw reply("TRANSPORT", "unknown");
    upload.bytesReceived = file.size;
    upload.state = "PROCESSING";
  },
  async uploadStatus({ mediaId }) {
    requests.status++;
    const actor = owner;
    const upload = uploads.get(mediaId);
    await gate("status");
    if (flags.foreignMedia) throw reply("UNAVAILABLE");
    if (upload?.owner === actor && upload.state === "PROCESSING") {
      upload.polls++;
      if (flags.failProcessing) {
        upload.state = "FAILED";
        upload.failure = "PROCESSING_FAILED";
      } else if (!flags.neverReady && upload.polls >= 3) upload.state = "READY";
    }
    return status(mediaId, actor);
  },
  async abandonUpload({ mediaId }) {
    requests.abandons++;
    const upload = uploads.get(mediaId);
    if (upload?.owner === owner) upload.state = "EXPIRED";
    return status(mediaId, owner);
  },
  async post({ id }) {
    if (id !== postId) return null;
    return {
      id,
      author: { id: drafts.ownerA },
      revision,
      caption: "Fixture post",
      audience: "MEMBERS",
    };
  },
  async previewPost({ candidate }) {
    const projection = candidate.attempt
      ? await store.preview(controller.getSnapshot().draft!.draftId)
      : null;
    const result = projection?.result;
    return preview({
      caption: candidate.caption,
      audience: candidate.audience,
      requestFeedback: candidate.requestFeedback,
      shared: candidate.share,
      media: candidate.mediaId ? { id: candidate.mediaId } : null,
      result: result
        ? {
            ...result,
            scramble: candidate.share.includes("SCRAMBLE") ? "R U F" : null,
            method: null,
            equipment: null,
            ao5: candidate.share.includes("AO5")
              ? { dnf: false, effectiveMs: 9000 }
              : null,
            ao12: null,
          }
        : null,
      solve: !!result && !!candidate.mediaId,
    });
  },
  async previewPostEdit({ expectedRevision, candidate }) {
    if (expectedRevision !== revision) throw reply("STALE_PREVIEW");
    return preview({
      ...candidate,
      requestFeedback: false,
      shared: [],
      media: null,
      result: null,
      solve: false,
    });
  },
  async createPost(args) {
    requests.creates.push(structuredClone(args));
    const actor = owner;
    const key = "fixture-receipt:" + actor + ":" + args.idempotencyKey;
    const old = localStorage.getItem(key);
    if (old) {
      const receipt: Receipt = JSON.parse(old);
      return flags.deleted ? { ...receipt, deleted: true } : receipt;
    }
    if (flags.stale || flags.expiredPreview || !previews.has(args.previewId))
      throw reply("STALE_PREVIEW");
    const receipt = { postId, revision: 1, deleted: false };
    localStorage.setItem(key, JSON.stringify(receipt));
    confirmed++;
    await gate("create");
    if (flags.lostAck) throw reply("TRANSPORT", "unknown");
    return receipt;
  },
  async editPost(args) {
    requests.edits.push(structuredClone(args));
    const key = "fixture-edit:" + owner + ":" + args.operationId;
    const old = localStorage.getItem(key);
    if (old) return JSON.parse(old) as Receipt;
    if (args.expectedRevision !== revision || flags.stale)
      throw reply("STALE_PREVIEW");
    const receipt = { postId, revision: ++revision, deleted: false };
    localStorage.setItem(key, JSON.stringify(receipt));
    if (flags.lostAck) throw reply("TRANSPORT", "unknown");
    return receipt;
  },
};

function preview(
  card: Omit<ServerPreview, "previewId" | "expiresAt" | "excluded">,
): ServerPreview {
  const previewId = crypto.randomUUID();
  requests.previews++;
  previews.set(previewId, revision);
  return {
    ...card,
    previewId,
    excluded: [],
    audience: flags.privateProfile ? "APPROVED_FOLLOWERS" : card.audience,
    expiresAt: new Date(
      Date.now() + (flags.expiredPreview ? -1 : 600_000),
    ).toISOString(),
  };
}

const getSession = () => session ?? null;
async function selectAccount(actor: string, enroll = true) {
  lifetime?.abort();
  controller?.close();
  owner = actor;
  store = await drafts.use(actor, enroll);
  lifetime = new AbortController();
  session = {
    viewerId: actor,
    generation: crypto.randomUUID(),
    signal: lifetime.signal,
  };
}

function list() {
  controller?.close();
  root.render(
    <DraftList
      key={session.generation}
      viewerId={owner}
      locale={locale}
      session={session}
      getSession={getSession}
      store={store}
      onNavigate={(destination) => {
        if (destination.kind === "composer" || destination.kind === "edit")
          void open(destination);
      }}
    />,
  );
}

async function open(
  entry: ComposerEntry,
  online = navigator.onLine,
  show = true,
) {
  controller?.close();
  controller = createComposerController({
    store,
    session,
    getSession,
    client,
    online,
    profileVisibility: flags.privateProfile ? "followers" : "members",
    onNavigate: () => {
      requests.navigations++;
    },
  });
  if (show)
    root.render(
      <ComposerScreen
        key={crypto.randomUUID()}
        controller={controller}
        locale={locale}
        viewerId={owner}
        displayName={
          locale === "pt-BR" ? "Ada · conta de teste" : "Ada · test account"
        }
        onClose={list}
      />,
    );
  await controller.open(entry);
  return controller.getSnapshot().draft?.draftId;
}

window.addEventListener("online", () => controller?.setOnline(true));
window.addEventListener("offline", () => controller?.setOnline(false));

const fixture = {
  flags,
  requests,
  drafts,
  use: selectAccount,
  list,
  open,
  getSession,
  postId,
  snapshot: () => {
    const { draft, issue, busy, upload } = controller.getSnapshot();
    return { draft, issue, busy, upload, held, transferAborted, confirmed };
  },
  saved: () => store.list(),
  release: () => release(),
  bumpRevision: () => ++revision,
  changeElsewhere: (id: string, rev: number) =>
    store.edit(id, rev, { caption: "Newer synthetic draft" }),
  denyStorage() {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...args) {
      if (this.name === "drafts")
        throw new DOMException("Fixture quota", "QuotaExceededError");
      return put.apply(this, args);
    };
    return () => {
      IDBObjectStore.prototype.put = put;
    };
  },
};

Object.assign(window, { composerFixture: fixture });
if (params.has("demo")) {
  await selectAccount(drafts.ownerA);
  await drafts.seed(5);
  await drafts.acknowledge();
  await open({ kind: "composer", attemptId: drafts.attemptId });
}
