// Executable reading of the dm-v1 proposal, for the contract tests only.
// It keeps everything in memory. No runtime may import it.
import { createHash, createHmac } from "node:crypto";

export const LIMITS = {
  requestText: 300,
  messageText: 1000,
  noteText: 1000,
  reportItems: 20,
  page: 50,
  counter: 100,
  cursorMs: 24 * 60 * 60 * 1000,
};
const UUID =
  /^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const POLICIES = ["MEMBERS", "FOLLOWERS", "NOBODY"];
const REASONS = [
  "HARASSMENT",
  "SPAM_OR_SCAM",
  "INAPPROPRIATE",
  "INVOLVES_MINOR",
  "OTHER",
];

export class ContractError extends Error {
  constructor(code, reason) {
    super(reason ? `${code} / ${reason}` : code);
    this.code = code;
    this.reason = reason;
  }
}
const fail = (code, reason) => {
  throw new ContractError(code, reason);
};
const unavailable = () => fail("UNAVAILABLE");

// quotas has no default on purpose: the product values are undecided, so a
// service without configured values must not open messaging.
export function createModel({
  members,
  follows = [],
  authorized = [],
  quotas,
  now,
}) {
  if (
    !(quotas?.requests > 0 && quotas.windowMs > 0 && quotas.sendsPerMinute > 0)
  )
    throw new Error(
      "configure request and send quotas before opening messaging",
    );
  let clock = now;
  let counter = 0;
  let state = {
    members: Object.fromEntries(members.map((m) => [m.id, m])),
    follows: follows.map((f) => f.join(">")),
    // "P>C": protected member P has an explicitly authorized contact C.
    authorized: authorized.map((a) => a.join(">")),
    blocks: [],
    mailboxes: {},
    requests: [],
    conversations: [],
    messages: [],
    receipts: {},
    outbox: [],
    reports: [],
    grants: [],
    reads: [],
  };

  const newId = () =>
    `90000000-0000-4000-8000-${String(++counter).padStart(12, "0")}`;
  const member = (id) => state.members[id];
  const active = (id) => member(id)?.status === "active";
  const has = (list, a, b) => state[list].includes(`${a}>${b}`);
  const mailbox = (id) =>
    (state.mailboxes[id] ??= { policy: "MEMBERS", revision: 0 });
  const bump = (...ids) => ids.forEach((id) => mailbox(id).revision++);
  const samePair = (row, a, b) => row.pair.includes(a) && row.pair.includes(b);
  const other = (row, id) => row.pair.find((m) => m !== id);
  const conversationOf = (a, b) =>
    state.conversations.find((c) => samePair(c, a, b));
  const messagesOf = (c) =>
    state.messages.filter((m) => m.conversation === c.id);

  // Eligibility comes from a policy that does not exist yet. Anything other
  // than ADULT or PROTECTED denies, and a protected side needs a record.
  const eligible = (a, b) =>
    [
      [a, b],
      [b, a],
    ].every(([self, peer]) => {
      const kind = member(self)?.eligibility;
      return (
        kind === "ADULT" ||
        (kind === "PROTECTED" && has("authorized", self, peer))
      );
    });
  // What `viewer` may still see of the pair. The viewer's own block keeps history.
  const visible = (viewer, peer) =>
    viewer !== peer &&
    active(viewer) &&
    active(peer) &&
    !has("blocks", peer, viewer) &&
    eligible(viewer, peer);
  const open = (viewer, peer) =>
    visible(viewer, peer) && !has("blocks", viewer, peer);

  function route(viewer, peer) {
    if (!open(viewer, peer)) return { route: "UNAVAILABLE" };
    const conversation = conversationOf(viewer, peer);
    if (conversation?.state === "ACTIVE")
      return { route: "CONVERSATION", conversationId: conversation.id };
    const last = state.requests.findLast((r) => samePair(r, viewer, peer));
    const mine = last?.sender === viewer;
    if (last?.state === "PENDING")
      return {
        route: mine ? "REQUEST_SENT" : "REQUEST_RECEIVED",
        requestId: last.id,
      };
    // The sender sees the same answer as while the request waits. The member
    // who declined may still write, because the other side already asked.
    if (last?.state === "DECLINED")
      return mine
        ? { route: "REQUEST_SENT", requestId: last.id }
        : { route: "DIRECT" };
    // The pause after a withdrawal has no approved length, so it does not end.
    if (last?.state === "WITHDRAWN" && mine) return { route: "UNAVAILABLE" };
    const policy = mailbox(peer).policy;
    const followed = has("follows", viewer, peer);
    if (policy === "NOBODY" || (policy === "FOLLOWERS" && !followed))
      return { route: "UNAVAILABLE" };
    const adults = [viewer, peer].every(
      (id) => member(id).eligibility === "ADULT",
    );
    return {
      route:
        adults && followed && has("follows", peer, viewer)
          ? "DIRECT"
          : "REQUEST",
    };
  }

  // Projections. Their keys are checked against proposal.graphql.
  const card = (id) => {
    const { handle, displayName } = member(id);
    return { id, handle, displayName };
  };
  const contact = (viewer, peer) => ({
    conversationId: null,
    requestId: null,
    ...route(viewer, peer),
  });
  const requestView = (viewer, r) => ({
    id: r.id,
    member: card(other(r, viewer)),
    text: r.text,
    sentAt: r.sentAt,
  });
  const messageView = (viewer, m) => ({
    id: m.id,
    position: m.position,
    sentByViewer: m.sender === viewer,
    text: m.text,
    sentAt: m.sentAt,
  });
  const conversationView = (viewer, c) => {
    const peer = other(c, viewer);
    const last = messagesOf(c).at(-1);
    return {
      id: c.id,
      member: card(peer),
      canSend: c.state === "ACTIVE" && open(viewer, peer),
      blockedByViewer: has("blocks", viewer, peer),
      lastMessage: messageView(viewer, last),
      unreadCount: last.position - c.read[viewer],
    };
  };

  const clean = (value, max, reason = "INVALID_TEXT") => {
    const text = typeof value === "string" ? value.trim() : "";
    if (!text || [...text].length > max || /[\p{Cc}--[\n]]/v.test(text))
      fail("INVALID_INPUT", reason);
    return text;
  };
  const checkId = (id) =>
    typeof id === "string" && UUID.test(id)
      ? id
      : fail("INVALID_INPUT", "INVALID_ID");
  const checkPage = (first) =>
    Number.isInteger(first) && first >= 1 && first <= LIMITS.page
      ? first
      : fail("INVALID_INPUT", "INVALID_PAGE");
  const sign = (body) =>
    createHmac("sha256", "synthetic-key").update(body).digest("base64url");

  // Filter first, then page. The cursor names its viewer and list.
  function connection(viewer, list, rows, { first = 20, after = null }) {
    checkPage(first);
    if (after !== null) {
      const [body = "", mac] = String(after).split(".");
      if (mac !== sign(body)) fail("INVALID_INPUT", "INVALID_CURSOR");
      const c = JSON.parse(Buffer.from(body, "base64url"));
      if (c.viewer !== viewer || c.list !== list || c.expires <= clock)
        fail("INVALID_INPUT", "INVALID_CURSOR");
      rows = rows.filter((r) => r.key < c.key);
    }
    rows.sort((a, b) => (a.key < b.key ? 1 : -1));
    const page = rows.slice(0, first);
    let endCursor = null;
    if (page.length) {
      const body = Buffer.from(
        JSON.stringify({
          viewer,
          list,
          key: page.at(-1).key,
          expires: clock + LIMITS.cursorMs,
        }),
      ).toString("base64url");
      endCursor = `${body}.${sign(body)}`;
    }
    return {
      nodes: page.map((r) => r.node()),
      pageInfo: { endCursor, hasNextPage: rows.length > first },
    };
  }

  const stamp = () => new Date(clock).toISOString();
  const emit = (recipient, kind, subject) =>
    state.outbox.push({ id: newId(), recipient, kind, subject });
  function append(c, sender, text, id = newId(), sentAt = stamp()) {
    const position = (messagesOf(c).at(-1)?.position ?? 0) + 1;
    const message = { id, conversation: c.id, position, sender, text, sentAt };
    state.messages.push(message);
    c.read[sender] = position;
    c.activity = stamp();
    return message;
  }
  function openConversation(a, b) {
    let c = conversationOf(a, b);
    if (!c) {
      c = { id: newId(), pair: [a, b], read: { [a]: 0, [b]: 0 } };
      state.conversations.push(c);
    }
    c.state = "ACTIVE";
    return c;
  }
  function acceptRequest(r) {
    r.state = "ACCEPTED";
    const c = openConversation(...r.pair);
    append(c, r.sender, r.text, r.id, r.sentAt);
    emit(r.sender, "REQUEST_ACCEPTED", c.id);
    return c;
  }

  // One serial command with a receipt per member and operation.
  function write(viewer, name, operationId, args, { replayed, run }) {
    session(viewer);
    checkId(operationId);
    const key = `${viewer}/${name}/${operationId}`;
    const digest = createHash("sha256")
      .update(JSON.stringify(args))
      .digest("hex");
    const old = state.receipts[key];
    if (old)
      return old.digest === digest
        ? replayed(old.entity)
        : fail("IDEMPOTENCY_CONFLICT");
    // Every check in run() comes before its first change, so a failure stores nothing.
    const { entity, result } = run();
    state.receipts[key] = { digest, entity, at: clock };
    return result;
  }
  const session = (viewer) => active(viewer) || fail("UNAUTHENTICATED");

  function as(viewer) {
    const readable = (id) => {
      const c = state.conversations.find(
        (x) => x.id === id && x.pair.includes(viewer),
      );
      return c && visible(viewer, other(c, viewer)) ? c : unavailable();
    };
    const inbox = () =>
      state.conversations.filter(
        (c) => c.pair.includes(viewer) && visible(viewer, other(c, viewer)),
      );
    const box = (name) =>
      state.requests.filter(
        (r) =>
          r.pair.includes(viewer) &&
          (r.sender === viewer) === (name === "SENT") &&
          route(viewer, other(r, viewer)).requestId === r.id,
      );
    // Requests that `viewer` answers (RECEIVED) or withdraws (SENT).
    const answer = (requestId, sent) => {
      const r = state.requests.find(
        (x) =>
          x.id === requestId &&
          x.pair.includes(viewer) &&
          (x.sender === viewer) === sent,
      );
      return r && open(viewer, other(r, viewer)) ? r : unavailable();
    };

    return {
      messageContact: ({ memberId }) => {
        session(viewer);
        return contact(viewer, checkId(memberId));
      },
      messageRequests: ({ box: name, ...page }) => {
        session(viewer);
        const rows = box(name).map((r) => ({
          key: `${r.sentAt} ${r.id}`,
          node: () => requestView(viewer, r),
        }));
        return connection(viewer, name, rows, page);
      },
      conversations: (page = {}) => {
        session(viewer);
        const rows = inbox().map((c) => ({
          key: `${c.activity} ${c.id}`,
          node: () => conversationView(viewer, c),
        }));
        return connection(viewer, "CONVERSATIONS", rows, page);
      },
      conversation: ({ id }) => {
        session(viewer);
        return conversationView(viewer, readable(checkId(id)));
      },
      messages: ({
        conversationId,
        first = 20,
        olderThan = null,
        newerThan = null,
      }) => {
        session(viewer);
        checkPage(first);
        const bounds = [olderThan, newerThan].filter((p) => p !== null);
        if (
          bounds.length > 1 ||
          bounds.some((p) => !Number.isInteger(p) || p < 0)
        )
          fail("INVALID_INPUT", "INVALID_PAGE");
        let rows = messagesOf(readable(checkId(conversationId)));
        if (newerThan !== null)
          rows = rows.filter((m) => m.position > newerThan);
        else
          rows = rows
            .filter((m) => m.position < (olderThan ?? Infinity))
            .reverse();
        return {
          nodes: rows.slice(0, first).map((m) => messageView(viewer, m)),
          hasMore: rows.length > first,
        };
      },
      messageSummary: () => {
        session(viewer);
        const cap = (rows) => Math.min(rows.length, LIMITS.counter);
        return {
          unreadConversations: cap(
            inbox().filter(
              (c) =>
                c.state === "ACTIVE" &&
                conversationView(viewer, c).unreadCount > 0,
            ),
          ),
          pendingRequests: cap(box("RECEIVED")),
          revision: String(mailbox(viewer).revision),
        };
      },
      messageSettings: () => {
        session(viewer);
        return { requestPolicy: mailbox(viewer).policy };
      },

      startConversation: ({ memberId, text, expectedRoute, operationId }) => {
        session(viewer);
        if (checkId(memberId) === viewer) fail("INVALID_INPUT", "SELF_CONTACT");
        if (!["DIRECT", "REQUEST"].includes(expectedRoute))
          fail("INVALID_INPUT", "INVALID_ROUTE");
        const asRequest = expectedRoute === "REQUEST";
        const body = clean(
          text,
          asRequest ? LIMITS.requestText : LIMITS.messageText,
        );
        return write(
          viewer,
          "dm-start",
          operationId,
          [memberId, body, expectedRoute],
          {
            replayed: () => contact(viewer, memberId),
            run: () => {
              const current = route(viewer, memberId).route;
              if (current === "UNAVAILABLE") unavailable();
              if (current !== expectedRoute) fail("CONFLICT", "ROUTE_CHANGED");
              if (asRequest) {
                const recent = state.requests.filter(
                  (r) =>
                    r.sender === viewer &&
                    Date.parse(r.sentAt) > clock - quotas.windowMs,
                );
                if (recent.length >= quotas.requests) fail("RATE_LIMITED");
                const r = {
                  id: newId(),
                  pair: [viewer, memberId],
                  sender: viewer,
                  text: body,
                  state: "PENDING",
                  sentAt: stamp(),
                };
                state.requests.push(r);
                emit(memberId, "REQUEST_RECEIVED", r.id);
              } else {
                const declined = state.requests.findLast(
                  (r) =>
                    samePair(r, viewer, memberId) && r.state === "DECLINED",
                );
                const c = declined
                  ? acceptRequest(declined)
                  : openConversation(viewer, memberId);
                append(c, viewer, body);
                emit(memberId, "MESSAGE", c.id);
              }
              bump(viewer, memberId);
              return { entity: memberId, result: contact(viewer, memberId) };
            },
          },
        );
      },
      acceptMessageRequest: ({ requestId, operationId }) =>
        write(viewer, "dm-accept", operationId, [checkId(requestId)], {
          replayed: (id) => conversationView(viewer, readable(id)),
          run: () => {
            const r = answer(requestId, false);
            if (r.state === "WITHDRAWN") unavailable();
            if (r.state === "DECLINED") fail("CONFLICT", "REQUEST_ANSWERED");
            let c = conversationOf(...r.pair);
            if (r.state === "PENDING") {
              c = acceptRequest(r);
              c.read[viewer] = messagesOf(c).at(-1).position;
              bump(...r.pair);
            }
            return { entity: c.id, result: conversationView(viewer, c) };
          },
        }),
      declineMessageRequest: ({ requestId, operationId }) =>
        write(viewer, "dm-decline", operationId, [checkId(requestId)], {
          replayed: () => true,
          run: () => {
            const r = answer(requestId, false);
            if (r.state === "WITHDRAWN") unavailable();
            if (r.state === "ACCEPTED") fail("CONFLICT", "REQUEST_ANSWERED");
            if (r.state === "PENDING") {
              r.state = "DECLINED";
              // Only the recipient's view changed. A bump here would tell the sender.
              bump(viewer);
            }
            return { entity: r.id, result: true };
          },
        }),
      withdrawMessageRequest: ({ requestId, operationId }) =>
        write(viewer, "dm-withdraw", operationId, [checkId(requestId)], {
          replayed: () => true,
          run: () => {
            const r = answer(requestId, true);
            if (r.state === "ACCEPTED") fail("CONFLICT", "REQUEST_ANSWERED");
            if (r.state !== "WITHDRAWN") {
              r.state = "WITHDRAWN";
              bump(...r.pair);
            }
            return { entity: r.id, result: true };
          },
        }),
      sendMessage: ({ conversationId, text, operationId }) => {
        session(viewer);
        const body = clean(text, LIMITS.messageText);
        return write(
          viewer,
          "dm-send",
          operationId,
          [checkId(conversationId), body],
          {
            replayed: (id) => {
              readable(conversationId);
              return messageView(
                viewer,
                state.messages.find((m) => m.id === id),
              );
            },
            run: () => {
              const c = readable(conversationId);
              const peer = other(c, viewer);
              if (c.state !== "ACTIVE" || !open(viewer, peer))
                fail("CONFLICT", "CONVERSATION_CLOSED");
              const recent = Object.entries(state.receipts).filter(
                ([key, r]) =>
                  key.startsWith(`${viewer}/dm-send/`) && r.at > clock - 60_000,
              );
              if (recent.length >= quotas.sendsPerMinute) fail("RATE_LIMITED");
              const m = append(c, viewer, body);
              emit(peer, "MESSAGE", c.id);
              bump(viewer, peer);
              return { entity: m.id, result: messageView(viewer, m) };
            },
          },
        );
      },
      markConversationRead: ({ conversationId, position }) => {
        session(viewer);
        const c = readable(checkId(conversationId));
        if (!Number.isInteger(position) || position < 0)
          fail("INVALID_INPUT", "INVALID_POSITION");
        const next = Math.min(position, messagesOf(c).at(-1).position);
        if (next > c.read[viewer]) {
          c.read[viewer] = next;
          bump(viewer);
        }
        return conversationView(viewer, c);
      },
      updateMessageSettings: ({ requestPolicy }) => {
        session(viewer);
        if (!POLICIES.includes(requestPolicy))
          fail("INVALID_INPUT", "INVALID_POLICY");
        if (mailbox(viewer).policy !== requestPolicy) {
          mailbox(viewer).policy = requestPolicy;
          bump(viewer);
        }
        return { requestPolicy };
      },
      // Works after a block, a refusal or a withdrawal, so nobody can silence a
      // report by leaving. It returns no conversation data.
      reportMessages: ({
        memberId,
        messageIds,
        reason,
        note = null,
        operationId,
      }) => {
        session(viewer);
        checkId(memberId);
        const ids = [...new Set(messageIds)].map(checkId).sort();
        if (!ids.length || ids.length > LIMITS.reportItems)
          fail("INVALID_INPUT", "INVALID_SELECTION");
        if (!REASONS.includes(reason)) fail("INVALID_INPUT", "INVALID_REASON");
        const detail = note === null ? null : clean(note, LIMITS.noteText);
        return write(
          viewer,
          "dm-report",
          operationId,
          [memberId, ids, reason, detail],
          {
            replayed: (reportId) => ({ reportId }),
            run: () => {
              const conversation = conversationOf(viewer, memberId);
              const pool = [
                ...state.requests.filter((r) => samePair(r, viewer, memberId)),
                ...(conversation ? messagesOf(conversation) : []),
              ];
              const items = ids.map(
                (id) => pool.find((m) => m.id === id) ?? unavailable(),
              );
              if (!items.some((m) => m.sender === memberId))
                fail("INVALID_INPUT", "INVALID_SELECTION");
              let report = state.reports.find(
                (r) =>
                  r.reporter === viewer &&
                  r.reported === memberId &&
                  r.state === "OPEN",
              );
              if (!report) {
                report = {
                  id: newId(),
                  reporter: viewer,
                  reported: memberId,
                  reason,
                  note: detail,
                  state: "OPEN",
                  evidence: [],
                };
                state.reports.push(report);
              }
              for (const { id, sender, text, sentAt } of items)
                if (!report.evidence.some((e) => e.id === id))
                  report.evidence.push({ id, sender, text, sentAt });
              return { entity: report.id, result: { reportId: report.id } };
            },
          },
        );
      },
      // Existing be4-posts-1 operation plus the messaging step it must commit with.
      setMemberBlocked: ({ memberId, blocked, operationId }) =>
        write(viewer, "block", operationId, [checkId(memberId), blocked], {
          replayed: () => blocked,
          run: () => {
            if (memberId === viewer) fail("INVALID_INPUT", "SELF_BLOCK");
            if (!active(memberId)) unavailable();
            const edges = [`${viewer}>${memberId}`, `${memberId}>${viewer}`];
            state.blocks = state.blocks.filter((b) => b !== edges[0]);
            if (blocked) {
              state.blocks.push(edges[0]);
              state.follows = state.follows.filter((f) => !edges.includes(f));
              const c = conversationOf(viewer, memberId);
              if (c) c.state = "ENDED";
              for (const r of state.requests.filter((x) =>
                samePair(x, viewer, memberId),
              )) {
                if (
                  r.sender === viewer &&
                  ["PENDING", "DECLINED"].includes(r.state)
                )
                  r.state = "WITHDRAWN";
                if (r.sender === memberId && r.state === "PENDING")
                  r.state = "DECLINED";
              }
            }
            bump(viewer, memberId);
            return { entity: memberId, result: blocked };
          },
        }),
    };
  }

  return {
    as,
    advance: (ms) => void (clock += ms),
    snapshot: () => structuredClone(state),
    // Existing or future owners outside messaging.
    setFollow: (a, b, on) => {
      state.follows = state.follows.filter((f) => f !== `${a}>${b}`);
      if (on) state.follows.push(`${a}>${b}`);
    },
    setAuthorized: (a, b, on) => {
      state.authorized = state.authorized.filter((f) => f !== `${a}>${b}`);
      if (on) state.authorized.push(`${a}>${b}`);
    },
    setMember: (id, patch) => Object.assign(state.members[id], patch),
    // Delivery worker: rechecks the recipient's access and carries no content.
    deliver: (eventId) => {
      const e = state.outbox.find((x) => x.id === eventId);
      const row = [...state.requests, ...state.conversations].find(
        (x) => x.id === e.subject,
      );
      const peer = other(row, e.recipient);
      const live =
        e.kind === "REQUEST_RECEIVED"
          ? row.state === "PENDING"
          : row.state === "ACTIVE";
      return live && open(e.recipient, peer)
        ? { recipientId: e.recipient, kind: e.kind }
        : null;
    },
    // Report review. Granting is a fixture here because its owner is undecided.
    grantReview: (grant) => void state.grants.push(grant),
    readEvidence: (reviewer, reportId) => {
      const report = state.reports.find((r) => r.id === reportId);
      const grant = state.grants.find(
        (g) =>
          g.reviewer === reviewer &&
          g.report === reportId &&
          !g.revoked &&
          g.expires > clock,
      );
      if (
        !report ||
        !grant ||
        [report.reporter, report.reported].includes(reviewer)
      )
        unavailable();
      state.reads.push({ reviewer, report: reportId, at: stamp() });
      return {
        reportId,
        reportedId: report.reported,
        reason: report.reason,
        note: report.note,
        items: report.evidence.map((e) => ({
          author: e.sender === report.reporter ? "REPORTER" : "REPORTED",
          text: e.text,
          sentAt: e.sentAt,
        })),
      };
    },
  };
}
