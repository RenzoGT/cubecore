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
    !["requests", "windowMs", "sendsPerMinute", "contactChecksPerMinute"].every(
      (name) => quotas?.[name] > 0,
    )
  )
    throw new Error("configure all message quotas before opening messaging");
  let clock = now;
  let counter = 0;
  // Kept outside state because a refused attempt writes its debit and nothing else.
  const debits = [];
  let state = {
    members: Object.fromEntries(members.map((m) => [m.id, m])),
    follows: follows.map((f) => f.join(">")),
    // "P>C": protected member P has an explicitly authorized contact C.
    authorized: authorized.map((a) => a.join(">")),
    blocks: [],
    mailboxes: {},
    requests: [],
    // "A>B": A withdrew from B, so A cannot start contact with B.
    pauses: [],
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
  // At most one per pair, waiting or declined, whichever side sent it.
  const outstanding = (a, b) =>
    state.requests.find(
      (r) => samePair(r, a, b) && ["PENDING", "DECLINED"].includes(r.state),
    );
  function withdraw(r) {
    r.state = "WITHDRAWN";
    const direction = `${r.sender}>${other(r, r.sender)}`;
    if (!state.pauses.includes(direction)) state.pauses.push(direction);
  }

  const spent = (id, budget) =>
    debits.filter(
      (d) =>
        d.member === id &&
        d.budget === budget &&
        d.at > clock - (budget === "CONTACT" ? quotas.windowMs : 60_000),
    ).length;
  const debit = (id, budget) => debits.push({ member: id, budget, at: clock });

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
    const request = outstanding(viewer, peer);
    // The sender sees one answer, whether the request waits or was declined.
    if (request?.sender === viewer)
      return { route: "REQUEST_SENT", requestId: request.id };
    if (request?.state === "PENDING")
      return { route: "REQUEST_RECEIVED", requestId: request.id };
    // The member who declined may still write, because the other side asked.
    if (request) return { route: "DIRECT" };
    // The pause belongs to one direction and has no approved length, so only
    // an opened conversation ends it.
    if (has("pauses", viewer, peer)) return { route: "UNAVAILABLE" };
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
  // Records on the server that a query returned a text to the member it was
  // sent to. Only then may that member report it. Never exposed to anyone.
  // Mutations never call this, so a replay cannot change what is reportable.
  const show = (viewer, rows) =>
    rows.forEach((r) => {
      if (r.sender !== viewer) r.shown = true;
    });
  const showConversation = (viewer, c) => {
    show(viewer, [messagesOf(c).at(-1)]);
    return conversationView(viewer, c);
  };
  const inboxOf = (viewer) =>
    state.conversations.filter(
      (c) => c.pair.includes(viewer) && visible(viewer, other(c, viewer)),
    );
  const boxOf = (viewer, name) =>
    state.requests.filter(
      (r) =>
        r.pair.includes(viewer) &&
        (r.sender === viewer) === (name === "SENT") &&
        route(viewer, other(r, viewer)).requestId === r.id,
    );

  // What the revision covers: lists, counters and access, not profile names.
  const surface = (viewer) =>
    JSON.stringify(
      active(viewer) && [
        ...["SENT", "RECEIVED"].map((n) => boxOf(viewer, n).map((r) => r.id)),
        ...inboxOf(viewer).map((c) => ({
          ...conversationView(viewer, c),
          member: null,
        })),
      ],
    );
  const cancel = (match) =>
    state.outbox.forEach((e) => {
      if (!e.delivered && match(e)) e.cancelled = true;
    });
  const subjectOf = (e) =>
    [...state.requests, ...state.conversations].find((r) => r.id === e.subject);
  const deliverable = (e) =>
    open(e.recipient, other(subjectOf(e), e.recipient));
  // Every change of block, authorization, eligibility or status runs in here,
  // in the transaction of its owner. One ID means all counterparts of a member.
  function accessChange([id, peer], apply) {
    const peers = peer
      ? [peer]
      : [...state.requests, ...state.conversations]
          .filter((r) => r.pair.includes(id))
          .map((r) => other(r, id));
    const watched = [...new Set([id, ...peers])];
    const before = watched.map(surface);
    apply();
    bump(...watched.filter((who, i) => surface(who) !== before[i]));
    // Contact that closes ends its waiting notices for good.
    cancel((e) => subjectOf(e).pair.includes(id) && !deliverable(e));
  }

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
    state.outbox.push({
      id: newId(),
      recipient,
      kind,
      subject,
      delivered: false,
      cancelled: false,
    });
  function append(
    c,
    { sender, text, id = newId(), sentAt = stamp(), shown = false },
  ) {
    const position = (messagesOf(c).at(-1)?.position ?? 0) + 1;
    const message = {
      id,
      conversation: c.id,
      position,
      sender,
      text,
      sentAt,
      shown,
    };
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
    // Both sides took part in opening it, so no earlier withdrawal remains.
    state.pauses = state.pauses.filter(
      (p) => p !== `${a}>${b}` && p !== `${b}>${a}`,
    );
    return c;
  }
  function acceptRequest(r) {
    r.state = "ACCEPTED";
    cancel((e) => e.subject === r.id);
    const c = openConversation(...r.pair);
    append(c, r);
    emit(r.sender, "REQUEST_ACCEPTED", c.id);
    return c;
  }

  // One serial command with a receipt per member and operation. The receipt
  // holds an entity, never a result. replayed() checks access again, projects
  // the current state and writes nothing.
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
    // Every check in run() comes before its first change, so a failure stores
    // no receipt and no messaging state.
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
    const inbox = () => inboxOf(viewer);
    const box = (name) => boxOf(viewer, name);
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
        checkId(memberId);
        // Decided before looking at the contact, so the limit tells nothing.
        if (spent(viewer, "CHECK") >= quotas.contactChecksPerMinute)
          fail("RATE_LIMITED");
        debit(viewer, "CHECK");
        return contact(viewer, memberId);
      },
      messageRequests: ({ box: name, ...page }) => {
        session(viewer);
        const rows = box(name).map((r) => ({
          key: `${r.sentAt} ${r.id}`,
          node: () => (show(viewer, [r]), requestView(viewer, r)),
        }));
        return connection(viewer, name, rows, page);
      },
      conversations: (page = {}) => {
        session(viewer);
        const rows = inbox().map((c) => ({
          key: `${c.activity} ${c.id}`,
          node: () => showConversation(viewer, c),
        }));
        return connection(viewer, "CONVERSATIONS", rows, page);
      },
      conversation: ({ id }) => {
        session(viewer);
        return showConversation(viewer, readable(checkId(id)));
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
        show(viewer, rows.slice(0, first));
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
            // UNAVAILABLE is always the error here, never a successful route.
            replayed: () => {
              const current = contact(viewer, memberId);
              return current.route === "UNAVAILABLE" ? unavailable() : current;
            },
            run: () => {
              if (spent(viewer, "CHECK") >= quotas.contactChecksPerMinute)
                fail("RATE_LIMITED");
              // Every refusal costs one check, as asking messageContact would.
              const refuse = (...error) => {
                debit(viewer, "CHECK");
                fail(...error);
              };
              const current = route(viewer, memberId).route;
              if (current === "UNAVAILABLE") refuse("UNAVAILABLE");
              if (current !== expectedRoute)
                refuse("CONFLICT", "ROUTE_CHANGED");
              // Writing after declining answers old contact and starts none.
              const declined = outstanding(viewer, memberId);
              if (!declined && spent(viewer, "CONTACT") >= quotas.requests)
                refuse("RATE_LIMITED");
              if (!asRequest && spent(viewer, "SEND") >= quotas.sendsPerMinute)
                refuse("RATE_LIMITED");
              if (!declined) debit(viewer, "CONTACT");
              if (!asRequest) debit(viewer, "SEND");
              if (asRequest) {
                const r = {
                  id: newId(),
                  pair: [viewer, memberId],
                  sender: viewer,
                  text: body,
                  state: "PENDING",
                  sentAt: stamp(),
                  shown: false,
                };
                state.requests.push(r);
                emit(memberId, "REQUEST_RECEIVED", r.id);
              } else {
                const c = declined
                  ? acceptRequest(declined)
                  : openConversation(viewer, memberId);
                append(c, { sender: viewer, text: body });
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
      // true says that this command was committed, not what the state is now.
      declineMessageRequest: ({ requestId, operationId }) =>
        write(viewer, "dm-decline", operationId, [checkId(requestId)], {
          replayed: (id) => Boolean(answer(id, false)),
          run: () => {
            const r = answer(requestId, false);
            if (r.state === "WITHDRAWN") unavailable();
            if (r.state === "ACCEPTED") fail("CONFLICT", "REQUEST_ANSWERED");
            if (r.state === "PENDING") {
              r.state = "DECLINED";
              cancel((e) => e.subject === r.id);
              // Only the recipient's view changed. A bump here would tell the sender.
              bump(viewer);
            }
            return { entity: r.id, result: true };
          },
        }),
      withdrawMessageRequest: ({ requestId, operationId }) =>
        write(viewer, "dm-withdraw", operationId, [checkId(requestId)], {
          replayed: (id) => Boolean(answer(id, true)),
          run: () => {
            const r = answer(requestId, true);
            if (r.state === "ACCEPTED") fail("CONFLICT", "REQUEST_ANSWERED");
            if (r.state !== "WITHDRAWN") {
              // A declined request already left the recipient's list.
              bump(...(r.state === "PENDING" ? r.pair : [viewer]));
              cancel((e) => e.subject === r.id);
              withdraw(r);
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
              if (spent(viewer, "SEND") >= quotas.sendsPerMinute)
                fail("RATE_LIMITED");
              debit(viewer, "SEND");
              const m = append(c, { sender: viewer, text: body });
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
      // Sets a whole value, so repeating it is harmless and it has no receipt.
      // It governs new contact only. A waiting request stays answerable.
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
              ].filter((m) => m.sender === viewer || m.shown);
              // An incoming text never returned to the reporter answers like an
              // unknown ID, so nobody learns that it existed.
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
          replayed: () => (active(memberId) ? blocked : unavailable()),
          run: () => {
            if (memberId === viewer) fail("INVALID_INPUT", "SELF_BLOCK");
            if (!active(memberId)) unavailable();
            const edges = [`${viewer}>${memberId}`, `${memberId}>${viewer}`];
            accessChange([viewer, memberId], () => {
              state.blocks = state.blocks.filter((b) => b !== edges[0]);
              if (!blocked) return;
              state.blocks.push(edges[0]);
              state.follows = state.follows.filter((f) => !edges.includes(f));
              const c = conversationOf(viewer, memberId);
              if (c) c.state = "ENDED";
              const r = outstanding(viewer, memberId);
              if (r?.sender === viewer) withdraw(r);
              else if (r) r.state = "DECLINED";
            });
            return { entity: memberId, result: blocked };
          },
        }),
    };
  }

  return {
    as,
    advance: (ms) => void (clock += ms),
    snapshot: () => structuredClone(state),
    spent: (id) =>
      Object.fromEntries(
        ["CONTACT", "SEND", "CHECK"].map((b) => [b, spent(id, b)]),
      ),
    // Existing or future owners outside messaging.
    setFollow: (a, b, on) => {
      state.follows = state.follows.filter((f) => f !== `${a}>${b}`);
      if (on) state.follows.push(`${a}>${b}`);
    },
    setAuthorized: (a, b, on) =>
      accessChange([a, b], () => {
        state.authorized = state.authorized.filter((f) => f !== `${a}>${b}`);
        if (on) state.authorized.push(`${a}>${b}`);
      }),
    setMember: (id, patch) =>
      accessChange([id], () => Object.assign(state.members[id], patch)),
    // One delivery attempt. It carries no content and repeats until acknowledged.
    // A refused attempt cancels the event, so later consent cannot revive it.
    deliver: (eventId) => {
      const e = state.outbox.find((x) => x.id === eventId);
      const live =
        e.kind === "REQUEST_RECEIVED"
          ? subjectOf(e).state === "PENDING"
          : subjectOf(e).state === "ACTIVE";
      if (!e.delivered && !(live && deliverable(e))) e.cancelled = true;
      return e.delivered || e.cancelled
        ? null
        : { recipientId: e.recipient, kind: e.kind };
    },
    acknowledge: (eventId) => {
      const e = state.outbox.find((x) => x.id === eventId);
      e.delivered = !e.cancelled;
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
