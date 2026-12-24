import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { createModel, LIMITS } from "./model.mjs";
import { row, estimate } from "./costs.mjs";

// A Windows checkout may hold CRLF. Every document is normalized before parsing.
const lf = (text) => text.replace(/\r\n/g, "\n");
const read = (path) => lf(readFileSync(new URL(path, import.meta.url), "utf8"));
const schemaPath = "../../../../services/api/schema/";
const documents = {
  sdl: read("./proposal.graphql"),
  readme: read("./README.md"),
  examples: read("./examples.json"),
  schema: readdirSync(new URL(schemaPath, import.meta.url))
    .map((file) => read(schemaPath + file))
    .join("\n"),
};
const examples = JSON.parse(documents.examples);
const ids = Object.fromEntries(
  Object.entries(examples.members).map(([key, m]) => [key, m.id]),
);
const { A, B, C, P, Q, U, S } = ids;
const TEXT = examples.requestText;

let operations = 0;
const op = () =>
  `a0000000-0000-4000-8000-${String(++operations).padStart(12, "0")}`;

// Every call through here is also checked for its exact SDL result shape.
function world(options = {}) {
  const model = createModel({
    members: structuredClone(Object.values(examples.members)),
    quotas: examples.quotas,
    now: Date.parse(examples.now),
    ...options,
  });
  const as = (id) => model.as(id);
  const w = {
    ...model,
    as,
    ask: (from, to, text = TEXT, operationId = op()) =>
      as(from).startConversation({
        memberId: to,
        text,
        expectedRoute: "REQUEST",
        operationId,
      }),
    direct: (from, to, text = "Hello again", operationId = op()) =>
      as(from).startConversation({
        memberId: to,
        text,
        expectedRoute: "DIRECT",
        operationId,
      }),
    accept: (who, requestId, operationId = op()) =>
      as(who).acceptMessageRequest({ requestId, operationId }),
    decline: (who, requestId, operationId = op()) =>
      as(who).declineMessageRequest({ requestId, operationId }),
    withdraw: (who, requestId, operationId = op()) =>
      as(who).withdrawMessageRequest({ requestId, operationId }),
    send: (who, conversationId, text, operationId = op()) =>
      as(who).sendMessage({ conversationId, text, operationId }),
    block: (who, memberId, blocked = true) =>
      as(who).setMemberBlocked({ memberId, blocked, operationId: op() }),
    report: (who, memberId, messageIds, extra = {}) =>
      as(who).reportMessages({
        memberId,
        messageIds,
        reason: "HARASSMENT",
        operationId: op(),
        ...extra,
      }),
    route: (from, to) => as(from).messageContact({ memberId: to }),
    box: (who, box) => as(who).messageRequests({ box }).nodes,
    read: (who, conversationId) => as(who).messages({ conversationId }).nodes,
    revision: (who) => model.snapshot().mailboxes[who]?.revision ?? 0,
    open: () => {
      const { requestId } = w.ask(A, B);
      const conversation = w.accept(B, requestId);
      return { requestId, id: conversation.id };
    },
  };
  return w;
}

function outcome(run) {
  try {
    run();
    return "OK";
  } catch (error) {
    if (!error.code) throw error;
    return error.message;
  }
}
const denied = (run, expected = "UNAVAILABLE") =>
  assert.equal(outcome(run), expected);

// Everything one member can observe, for before and after comparisons.
const view = (w, who, others) => ({
  contacts: others.map((id) => w.route(who, id)),
  received: w.as(who).messageRequests({ box: "RECEIVED" }),
  sent: w.as(who).messageRequests({ box: "SENT" }),
  conversations: w.as(who).conversations(),
  summary: w.as(who).messageSummary(),
});

// Named steps shared by the ordered fixtures in examples.json. Answers go to
// the request that is outstanding when the step runs.
const actions = {
  "A requests B": (w) => w.ask(A, B),
  "A requests B on another device": (w) => w.ask(A, B),
  "B requests A": (w) => w.ask(B, A),
  "A accepts": (w, r) => w.accept(A, r),
  "B accepts": (w, r) => w.accept(B, r),
  "B accepts on another device": (w, r) => w.accept(B, r),
  "A declines": (w, r) => w.decline(A, r),
  "B declines": (w, r) => w.decline(B, r),
  "A withdraws": (w, r) => w.withdraw(A, r),
  "B withdraws": (w, r) => w.withdraw(B, r),
  "A writes to B": (w) => w.direct(A, B),
  "A blocks B": (w) => w.block(A, B),
  "A unblocks B": (w) => w.block(A, B, false),
  "B blocks A": (w) => w.block(B, A),
  "B unblocks A": (w) => w.block(B, A, false),
  "B sets NOBODY": (w) =>
    w.as(B).updateMessageSettings({ requestPolicy: "NOBODY" }),
};

test("access matrix for A, B and an unrelated C", () => {
  const steps = {
    WAITING: () => {},
    DECLINED: (w, r) => w.decline(B, r),
    WITHDRAWN: (w, r) => w.withdraw(A, r),
    WITHDRAWN_UNSEEN: (w, r) => w.withdraw(A, r),
    ACCEPTED: (w, r) => {
      const { id } = w.accept(B, r);
      w.send(B, id, "Sure");
      w.read(A, id);
    },
  };
  steps.B_BLOCKED_A = (w, r) => (steps.ACCEPTED(w, r), w.block(B, A));
  steps.B_UNBLOCKED_A = (w, r) => (
    steps.B_BLOCKED_A(w, r),
    w.block(B, A, false)
  );

  const observe = (w, actor, peer, requestId) => {
    const conversationId =
      w.snapshot().conversations[0]?.id ?? examples.unknownMemberId;
    const boxes = ["SENT", "RECEIVED"].filter((b) =>
      w.box(actor, b).some((r) => r.id === requestId),
    );
    const history = outcome(() => w.as(actor).messages({ conversationId }));
    const texts = [
      ...w.snapshot().requests.map((r) => r.id),
      ...w
        .snapshot()
        .messages.filter((m) => m.sender === B)
        .map((m) => m.id),
    ];
    const send = outcome(() => w.send(actor, conversationId, "Probe"));
    const report = outcome(() => w.report(actor, peer, texts));
    return {
      route: w.route(actor, peer).route,
      request: boxes[0] ?? "NONE",
      history: history === "OK" ? "READ" : "NONE",
      send: send === "OK" ? "YES" : send.replace("CONFLICT / ", ""),
      report:
        { OK: "YES", "INVALID_INPUT / INVALID_SELECTION": "NO_TEXT" }[report] ??
        report,
    };
  };
  const prepare = (situation) => {
    const w = world();
    const { requestId } = w.ask(A, B);
    if (situation !== "WITHDRAWN_UNSEEN") w.box(B, "RECEIVED");
    steps[situation](w, requestId);
    return [w, requestId];
  };

  for (const [
    situation,
    actor,
    route,
    request,
    history,
    send,
    report,
  ] of examples.access.rows) {
    const [w, requestId] = prepare(situation);
    assert.deepEqual(
      observe(w, ids[actor], actor === "A" ? B : A, requestId),
      { route, request, history, send, report },
      `${situation} ${actor}`,
    );
  }
  const { actor, ...third } = examples.access.third;
  assert.equal(actor, "C");
  for (const situation of Object.keys(steps)) {
    const [w, requestId] = prepare(situation);
    const nothing = view(world(), C, [A, B]);
    assert.deepEqual(
      view(w, C, [A, B]),
      nothing,
      `${situation} is invisible to C`,
    );
    assert.deepEqual(observe(w, C, A, requestId), third, situation);
    assert.deepEqual(observe(w, C, B, requestId), third, situation);
  }
});

test("a third member cannot act on known request and conversation IDs", () => {
  const w = world();
  const { requestId } = w.ask(A, B);
  for (const run of [w.accept, w.decline, w.withdraw])
    denied(() => run(C, requestId));
  denied(() => w.accept(A, requestId));
  denied(() => w.withdraw(B, requestId));
  const { id } = w.accept(B, requestId);
  const c = w.as(C);
  denied(() => c.conversation({ id }));
  denied(() => c.messages({ conversationId: id }));
  denied(() => c.markConversationRead({ conversationId: id, position: 1 }));
  denied(() => w.send(C, id, "Hi"));
  denied(() => w.report(C, A, [requestId]));
  // A missing ID and a foreign ID give the same answer.
  assert.equal(
    outcome(() => c.conversation({ id })),
    outcome(() => c.conversation({ id: examples.unknownMemberId })),
  );
  assert.equal(w.snapshot().reports.length, 0);
});

test("eligible adults may ask without a follow, and requests stay apart from conversations", () => {
  const w = world();
  assert.equal(w.route(A, B).route, "REQUEST");
  const { requestId, route } = w.ask(A, B);
  assert.equal(route, "REQUEST_SENT");
  assert.deepEqual(
    w.box(B, "RECEIVED").map((r) => [r.id, r.text]),
    [[requestId, TEXT]],
  );
  for (const id of [A, B]) assert.deepEqual(w.as(id).conversations().nodes, []);
  assert.deepEqual(
    [
      w.as(B).messageSummary().pendingRequests,
      w.as(B).messageSummary().unreadConversations,
    ],
    [1, 0],
  );
  const conversation = w.accept(B, requestId);
  assert.equal(conversation.lastMessage.id, requestId);
  assert.deepEqual([w.box(A, "SENT"), w.box(B, "RECEIVED")], [[], []]);
  const reply = w.send(B, conversation.id, "Mostly CFOP");
  assert.deepEqual([reply.position, reply.sentByViewer], [2, true]);
  assert.equal(w.as(A).messageSummary().unreadConversations, 1);
});

test("request preference and mutual follows decide the route", () => {
  const w = world();
  const prefer = (requestPolicy) =>
    w.as(B).updateMessageSettings({ requestPolicy });
  prefer("FOLLOWERS");
  assert.equal(w.route(A, B).route, "UNAVAILABLE");
  w.setFollow(A, B, true);
  assert.equal(w.route(A, B).route, "REQUEST");
  w.setFollow(B, A, true);
  assert.equal(w.route(A, B).route, "DIRECT");
  prefer("NOBODY");
  denied(() => w.direct(A, B));
  prefer("MEMBERS");
  const { conversationId } = w.direct(A, B);
  prefer("NOBODY");
  // Closing the door to requests keeps accepted conversations.
  assert.equal(w.send(A, conversationId, "Still here").position, 2);
  denied(() => prefer("STRANGERS"), "INVALID_INPUT / INVALID_POLICY");
});

test("the route shown before writing must still hold when sending", () => {
  const w = world();
  w.setFollow(A, B, true);
  w.setFollow(B, A, true);
  assert.equal(w.route(A, B).route, "DIRECT");
  w.setFollow(B, A, false);
  const before = w.snapshot();
  denied(() => w.direct(A, B), "CONFLICT / ROUTE_CHANGED");
  assert.deepEqual(w.snapshot(), before);
});

test("a refusal is invisible to the sender", () => {
  const waiting = world();
  const declined = world();
  for (const w of [waiting, declined]) w.ask(A, B);
  const { requestId } = declined.route(A, B);
  const before = view(declined, A, [B, C]);
  const events = declined.snapshot().outbox.length;
  declined.decline(B, requestId);
  assert.deepEqual(view(declined, A, [B, C]), before);
  assert.equal(declined.snapshot().outbox.length, events);
  assert.equal(declined.box(B, "RECEIVED").length, 0);
  // Trying again and withdrawing answer the same way in both worlds.
  for (const w of [waiting, declined]) {
    denied(() => w.ask(A, B), "CONFLICT / ROUTE_CHANGED");
    assert.equal(w.withdraw(A, requestId), true);
    assert.equal(w.route(A, B).route, "UNAVAILABLE");
    denied(() => w.ask(A, B));
  }
  assert.deepEqual(view(declined, A, [B, C]), view(waiting, A, [B, C]));
});

test("a member who declined may still open the conversation", () => {
  const w = world();
  const { requestId } = w.ask(A, B);
  w.decline(B, requestId);
  const { conversationId } = w.direct(B, A, "Changed my mind");
  const { nodes } = w.as(A).messages({ conversationId });
  assert.deepEqual(
    nodes.map((m) => [m.position, m.sentByViewer]),
    [
      [2, false],
      [1, true],
    ],
  );
});

test("blocking cannot reset a refusal or a withdrawal", () => {
  for (const undo of ["decline", "withdraw"]) {
    const w = world();
    const { requestId } = w.ask(A, B);
    w[undo](undo === "decline" ? B : A, requestId);
    w.block(A, B);
    w.block(A, B, false);
    denied(() => w.ask(A, B));
  }
});

test("a block ends contact both ways and an unblock needs new consent", () => {
  const w = world();
  const { id } = w.open();
  w.send(B, id, "See you");
  assert.equal(w.as(A).messageSummary().unreadConversations, 1);
  w.block(B, A);
  denied(() => w.send(A, id, "Hello?"));
  denied(() => w.send(B, id, "Bye"), "CONFLICT / CONVERSATION_CLOSED");
  assert.deepEqual(w.as(A).conversations().nodes, []);
  assert.equal(w.as(A).messageSummary().unreadConversations, 0);
  assert.equal(w.as(B).conversation({ id }).blockedByViewer, true);
  w.block(B, A, false);
  denied(() => w.send(A, id, "Hello?"), "CONFLICT / CONVERSATION_CLOSED");
  const { requestId } = w.ask(A, B, "Sorry, can we talk?");
  // The new text waits outside the old history until accepted.
  assert.equal(w.as(B).messages({ conversationId: id }).nodes.length, 2);
  assert.equal(w.accept(B, requestId).id, id);
  assert.deepEqual(
    w
      .as(A)
      .messages({ conversationId: id })
      .nodes.map((m) => m.position),
    [3, 2, 1],
  );
});

test("concurrent decisions commit in one order with one result", () => {
  for (const [first, second, expected, route] of examples.races) {
    const w = world();
    const requestId = /accepts|declines|withdraws/.test(first + second)
      ? w.ask(A, B).requestId
      : undefined;
    assert.equal(
      outcome(() => actions[first](w, requestId)),
      "OK",
      first,
    );
    assert.equal(
      outcome(() => actions[second](w, requestId)),
      expected,
      `${first}, ${second}`,
    );
    assert.equal(w.route(A, B).route, route, `${first}, ${second}`);
    const { requests, conversations, outbox } = w.snapshot();
    assert.ok(requests.length <= 1 && conversations.length <= 1);
    assert.ok(outbox.filter((e) => e.kind === "REQUEST_ACCEPTED").length <= 1);
  }
});

test("retries return the first result, changed input conflicts and failures leave nothing", () => {
  const w = world();
  const key = op();
  const first = w.ask(A, B, TEXT, key);
  assert.deepEqual(w.ask(A, B, `  ${TEXT} `, key), first);
  denied(() => w.ask(A, B, "Other text", key), "IDEMPOTENCY_CONFLICT");
  assert.equal(w.snapshot().requests.length, 1);
  assert.equal(w.snapshot().outbox.length, 1);
  const acceptKey = op();
  const { id } = w.accept(B, first.requestId, acceptKey);
  assert.equal(w.accept(B, first.requestId, acceptKey).id, id);
  // A late retry of the request reports the current state and sends nothing new.
  assert.equal(w.ask(A, B, TEXT, key).conversationId, id);
  const sendKey = op();
  const sent = w.send(A, id, "One", sendKey);
  assert.deepEqual(w.send(A, id, "One", sendKey), sent);
  // The same key used by another member is a different operation.
  assert.equal(w.send(B, id, "One", sendKey).position, sent.position + 1);
  const before = w.snapshot();
  denied(
    () => w.send(A, id, "x".repeat(LIMITS.messageText + 1)),
    "INVALID_INPUT / INVALID_TEXT",
  );
  denied(() => w.send(A, id, "   "), "INVALID_INPUT / INVALID_TEXT");
  denied(
    () => w.send(A, id, "One", "not-a-uuid"),
    "INVALID_INPUT / INVALID_ID",
  );
  assert.deepEqual(w.snapshot(), before);
  // A replay rechecks access before returning text.
  w.block(B, A);
  denied(() => w.send(A, id, "One", sendKey));
  denied(() => w.ask(A, B, TEXT, key));
});

test("quotas are required, count withdrawn requests and spare conversations", () => {
  const base = { members: Object.values(examples.members), now: 0 };
  assert.throws(() => createModel(base), /quotas/);
  const adults = [21, 22, 23, 24].map((n) => ({
    ...examples.members.C,
    id: `10000000-0000-4000-8000-${String(n).padStart(12, "0")}`,
  }));
  const w = world({
    members: structuredClone([...Object.values(examples.members), ...adults]),
  });
  const { id } = w.open();
  w.withdraw(A, w.ask(A, adults[0].id).requestId);
  w.ask(A, adults[1].id);
  denied(() => w.ask(A, adults[2].id), "RATE_LIMITED");
  assert.equal(w.send(A, id, "Still fine").position, 2);
  w.advance(examples.quotas.windowMs + 1);
  assert.equal(w.ask(A, adults[2].id).route, "REQUEST_SENT");
  for (let i = 0; i < examples.quotas.sendsPerMinute; i++)
    w.send(A, id, `n${i}`);
  denied(() => w.send(A, id, "Too fast"), "RATE_LIMITED");
});

test("history pages are stable and a returning client reads only what it missed", () => {
  const w = world({ quotas: { ...examples.quotas, sendsPerMinute: 100 } });
  const { id: conversationId } = w.open();
  for (let i = 2; i <= 7; i++)
    w.send(i % 2 ? A : B, conversationId, `Message ${i}`);
  const a = w.as(A);
  const page = a.messages({ conversationId, first: 3 });
  assert.deepEqual(
    [page.nodes.map((m) => m.position), page.hasMore],
    [[7, 6, 5], true],
  );
  w.send(B, conversationId, "Message 8");
  const older = a.messages({ conversationId, first: 10, olderThan: 5 });
  assert.deepEqual(
    [older.nodes.map((m) => m.position), older.hasMore],
    [[4, 3, 2, 1], false],
  );
  const missed = a.messages({ conversationId, newerThan: 7 });
  assert.deepEqual(
    [missed.nodes.map((m) => m.position), missed.hasMore],
    [[8], false],
  );
  const gap = a.messages({ conversationId, first: 2, newerThan: 1 });
  assert.deepEqual(
    [gap.nodes.map((m) => m.position), gap.hasMore],
    [[2, 3], true],
  );
  denied(
    () => a.messages({ conversationId, olderThan: 5, newerThan: 1 }),
    "INVALID_INPUT / INVALID_PAGE",
  );
  denied(
    () => a.messages({ conversationId, first: 51 }),
    "INVALID_INPUT / INVALID_PAGE",
  );
  w.block(B, A);
  denied(() => a.messages({ conversationId, olderThan: 5 }));
});

test("list cursors filter before paging and belong to one member, list and day", () => {
  const w = world();
  for (const from of [A, C]) w.ask(from, B);
  w.advance(1000);
  const b = w.as(B);
  const first = b.messageRequests({ box: "RECEIVED", first: 1 });
  assert.equal(first.pageInfo.hasNextPage, true);
  const after = first.pageInfo.endCursor;
  const second = b.messageRequests({ box: "RECEIVED", first: 1, after });
  assert.notEqual(second.nodes[0].id, first.nodes[0].id);
  assert.equal(second.pageInfo.hasNextPage, false);
  const invalid = "INVALID_INPUT / INVALID_CURSOR";
  denied(() => w.as(C).messageRequests({ box: "RECEIVED", after }), invalid);
  denied(() => b.messageRequests({ box: "SENT", after }), invalid);
  denied(() => b.conversations({ after }), invalid);
  denied(
    () => b.messageRequests({ box: "RECEIVED", after: `${after}x` }),
    invalid,
  );
  // A sender blocked between pages leaves no gap, count or placeholder.
  w.block(B, second.nodes[0].member.id);
  assert.deepEqual(b.messageRequests({ box: "RECEIVED", after }), {
    nodes: [],
    pageInfo: { endCursor: null, hasNextPage: false },
  });
  w.advance(LIMITS.cursorMs);
  denied(() => b.messageRequests({ box: "RECEIVED", after }), invalid);
});

test("read state stays private and only moves forward", () => {
  const w = world();
  const { id: conversationId } = w.open();
  w.send(A, conversationId, "Two");
  const before = view(w, A, [B]);
  const b = w.as(B);
  assert.equal(
    b.markConversationRead({ conversationId, position: 99 }).unreadCount,
    0,
  );
  assert.equal(
    b.markConversationRead({ conversationId, position: 0 }).unreadCount,
    0,
  );
  assert.deepEqual(view(w, A, [B]), before);
});

test("undefined or protected contact never opens access and never says why", () => {
  const w = world();
  w.as(B).updateMessageSettings({ requestPolicy: "NOBODY" });
  w.block(C, A);
  // Closed inbox, block, protected, unresolved, suspended and unknown members.
  for (const id of [B, C, P, U, S, examples.unknownMemberId]) {
    assert.deepEqual(w.route(A, id), examples.responses.unavailableContact);
    denied(() => w.ask(A, id));
  }
  for (const [from, to] of [
    [P, A],
    [U, B],
    [P, Q],
  ])
    denied(() => w.ask(from, to));
  assert.equal(w.snapshot().requests.length, 0);
  denied(() => w.as(S).messageSummary(), "UNAUTHENTICATED");
});

test("a protected member talks only to authorized contacts, by request and while it lasts", () => {
  const w = world({
    authorized: [
      [P, A],
      [P, Q],
    ],
  });
  for (const [x, y] of [
    [A, P],
    [P, A],
  ])
    w.setFollow(x, y, true);
  // A mutual follow is not enough to skip the request.
  assert.equal(w.route(A, P).route, "REQUEST");
  assert.equal(w.route(B, P).route, "UNAVAILABLE");
  // Two protected members need both authorizations.
  assert.equal(w.route(P, Q).route, "UNAVAILABLE");
  w.setAuthorized(Q, P, true);
  assert.equal(w.route(P, Q).route, "REQUEST");
  const { id } = w.accept(P, w.ask(A, P).requestId);
  w.send(A, id, "Hi");
  const notice = w.snapshot().outbox.at(-1);
  assert.equal(w.deliver(notice.id).recipientId, P);
  w.setAuthorized(P, A, false);
  assert.equal(w.deliver(notice.id), null);
  for (const who of [A, P]) {
    denied(() => w.as(who).messages({ conversationId: id }));
    denied(() => w.send(who, id, "Hello"));
    assert.equal(w.as(who).messageSummary().unreadConversations, 0);
  }
  assert.deepEqual(w.route(A, P), examples.responses.unavailableContact);
});

test("notices carry no content and are rechecked at delivery", () => {
  const w = world();
  const { requestId } = w.ask(A, B);
  const [event] = w.snapshot().outbox;
  assert.deepEqual(w.deliver(event.id), {
    recipientId: B,
    kind: "REQUEST_RECEIVED",
  });
  w.withdraw(A, requestId);
  assert.equal(w.deliver(event.id), null);

  const x = world();
  const { id } = x.open();
  x.send(A, id, "Private text");
  const message = x.snapshot().outbox.at(-1);
  assert.equal(
    JSON.stringify(x.snapshot().outbox).includes("Private text"),
    false,
  );
  assert.deepEqual(x.deliver(message.id), { recipientId: B, kind: "MESSAGE" });
  x.block(B, A);
  assert.equal(x.deliver(message.id), null);
  assert.ok(x.snapshot().outbox.every((e) => [A, B].includes(e.recipient)));
});

test("a report copies only selected text, merges duplicates and survives a block", () => {
  const w = world();
  const { id, requestId } = w.open();
  const bad = w.send(B, id, "Reported line");
  w.send(B, id, "Unselected line");
  const later = w.send(B, id, "Another reported line");
  w.read(A, id);
  const { reportId } = w.report(A, B, [bad.id], { note: "Please check" });
  // The reported member blocks to hide the evidence.
  w.block(B, A);
  assert.equal(w.report(A, B, [bad.id, later.id]).reportId, reportId);
  const [report, ...rest] = w.snapshot().reports;
  assert.equal(rest.length, 0);
  assert.deepEqual(
    report.evidence.map((e) => e.text),
    ["Reported line", "Another reported line"],
  );
  // One foreign ID rejects the whole selection.
  denied(() => w.report(A, B, [bad.id, examples.unknownMemberId]));
  denied(
    () => w.report(A, B, [requestId]),
    "INVALID_INPUT / INVALID_SELECTION",
  );
  denied(() => w.report(A, B, []), "INVALID_INPUT / INVALID_SELECTION");
  denied(() => w.report(A, C, [bad.id]));
});

test("reporting changes nothing the reported member can see", () => {
  const w = world();
  const { id } = w.open();
  const bad = w.send(B, id, "Reported line");
  w.read(A, id);
  const before = view(w, B, [A]);
  const events = w.snapshot().outbox.length;
  w.report(A, B, [bad.id]);
  assert.deepEqual(view(w, B, [A]), before);
  assert.equal(w.snapshot().outbox.length, events);
});

test("a reviewer reads only the evidence of a granted report, and each read is recorded", () => {
  const reviewer = "20000000-0000-4000-8000-000000000001";
  const now = Date.parse(examples.now);
  const w = world();
  const { id } = w.open();
  const bad = w.send(B, id, "Reported line");
  w.send(A, id, "Private and unselected");
  w.read(A, id);
  const { reportId } = w.report(A, B, [bad.id]);
  denied(() => w.readEvidence(reviewer, reportId));
  w.grantReview({ reviewer: A, report: reportId, expires: now + 1000 });
  denied(() => w.readEvidence(A, reportId));
  w.grantReview({ reviewer, report: reportId, expires: now + 1000 });
  const evidence = w.readEvidence(reviewer, reportId);
  assert.deepEqual(
    evidence.items.map((i) => [i.author, i.text]),
    [["REPORTED", "Reported line"]],
  );
  assert.equal(JSON.stringify(evidence).includes("unselected"), false);
  assert.equal(JSON.stringify(evidence).includes(A), false);
  // A grant is not membership and does not cover other reports.
  denied(
    () => w.as(reviewer).messages({ conversationId: id }),
    "UNAUTHENTICATED",
  );
  const other = w.report(B, A, [
    w.as(B).messages({ conversationId: id }).nodes[0].id,
  ]);
  denied(() => w.readEvidence(reviewer, other.reportId));
  assert.equal(w.snapshot().reads.length, 1);
  w.advance(1000);
  denied(() => w.readEvidence(reviewer, reportId));
});

// Ordered fixtures. Each step commits before the next one starts.
test("a withdrawal pauses its own direction until a conversation opens", () => {
  for (const [steps, routeA, routeB] of examples.pauses) {
    const w = world({ quotas: { ...examples.quotas, requests: 10 } });
    for (const step of steps) {
      const r = w
        .snapshot()
        .requests.find((x) => ["PENDING", "DECLINED"].includes(x.state));
      assert.equal(
        outcome(() => actions[step](w, r?.id)),
        "OK",
        step,
      );
    }
    const name = steps.join();
    assert.equal(w.route(A, B).route, routeA, name);
    assert.equal(w.route(B, A).route, routeB, name);
    // The commands agree with the route that was shown.
    for (const [from, to, route] of [
      [A, B, routeA],
      [B, A, routeB],
    ])
      if (route === "UNAVAILABLE")
        for (const start of [w.ask, w.direct]) denied(() => start(from, to));
    // No other pair is affected.
    assert.equal(w.route(A, C).route, "REQUEST", name);
  }
});

// The database suite runs the same rows against its SQL transactions.
test("a block moves the revision of each member whose view it changes", () => {
  for (const [steps, a, b, state] of examples.blockRevisions.rows) {
    const w = world();
    let before;
    for (const step of steps) {
      before = [A, B].map(w.revision);
      actions[step](w, w.snapshot().requests[0]?.id);
    }
    const added = [A, B].map((id, i) => w.revision(id) - before[i]);
    assert.deepEqual(added, [a, b], steps.join());
    assert.equal(w.snapshot().requests[0].state, state, steps.join());
  }
});

test("a suspension moves the member's own revision and only the views it changes", () => {
  for (const [steps, who, ...expected] of examples.statusRevisions.rows) {
    const w = world();
    for (const step of steps) actions[step](w, w.snapshot().requests[0]?.id);
    const added = ["suspended", "active"].map((status) => {
      const before = [A, B].map(w.revision);
      w.setMember(ids[who], { status });
      return [A, B].map((id, i) => w.revision(id) - before[i]);
    });
    assert.deepEqual(added, expected, `${steps.join()}, ${who}`);
  }
});

test("time, follows and authorization do not end a pause, but contact from the other side does", () => {
  const w = world({ authorized: [[P, A]] });
  w.withdraw(A, w.ask(A, P).requestId);
  w.setAuthorized(P, A, false);
  w.setAuthorized(P, A, true);
  w.advance(10 * examples.quotas.windowMs);
  denied(() => w.ask(A, P));
  assert.equal(w.route(P, A).route, "REQUEST");

  w.withdraw(A, w.ask(A, B).requestId);
  w.setFollow(A, B, true);
  w.setFollow(B, A, true);
  denied(() => w.direct(A, B));
  // B was never paused and writes on its own initiative.
  const { conversationId } = w.direct(B, A);
  assert.equal(w.send(A, conversationId, "Hello").position, 2);
  assert.deepEqual(w.snapshot().pauses, [`${A}>${P}`]);
});

// A web client as the README describes it. The revision alone decides whether
// everything it holds is still valid.
function client(w, who) {
  const c = { revision: null, conversations: [], requests: [], texts: {} };
  c.poll = () => {
    const as = w.as(who);
    let revision = null;
    try {
      ({ revision } = as.messageSummary());
    } catch (error) {
      assert.equal(error.code, "UNAUTHENTICATED");
    }
    if (revision !== null && revision === c.revision) return false;
    Object.assign(c, { revision, conversations: [], requests: [], texts: {} });
    if (revision === null) return true;
    c.requests = [...w.box(who, "SENT"), ...w.box(who, "RECEIVED")];
    c.conversations = as.conversations().nodes;
    for (const { id } of c.conversations) c.texts[id] = w.read(who, id);
    return true;
  };
  c.empty = () =>
    !c.conversations.length &&
    !c.requests.length &&
    !Object.keys(c.texts).length;
  c.poll();
  return c;
}

const revocations = {
  authorization: [
    (w) => w.setAuthorized(P, A, false),
    (w) => w.setAuthorized(P, A, true),
  ],
  "eligibility of the protected side": [
    (w) => w.setMember(P, { eligibility: "UNRESOLVED" }),
    (w) => w.setMember(P, { eligibility: "PROTECTED" }),
  ],
  "eligibility of the adult": [
    (w) => w.setMember(A, { eligibility: "UNRESOLVED" }),
    (w) => w.setMember(A, { eligibility: "ADULT" }),
  ],
  "suspension of the other member": [
    (w) => w.setMember(P, { status: "suspended" }),
    (w) => w.setMember(P, { status: "active" }),
  ],
};

for (const [cause, [revoke, restore]] of Object.entries(revocations))
  test(`lost ${cause} invalidates lists and text already fetched by both sides`, () => {
    for (const accepted of [true, false]) {
      const w = world({ authorized: [[P, A]] });
      const { requestId } = w.ask(A, P);
      if (accepted) w.send(A, w.accept(P, requestId).id, "Private line");
      w.ask(C, B);
      const [a, p, b, c] = [A, P, B, C].map((id) => client(w, id));
      for (const held of [a, p]) {
        assert.equal(held.empty(), false);
        assert.equal(held.poll(), false);
      }
      revoke(w);
      for (const held of [a, p]) {
        assert.equal(held.poll(), true, "the revision must change");
        assert.equal(held.empty(), true, "no fetched data may remain");
      }
      for (const held of [b, c]) assert.equal(held.poll(), false);
      // Saying the same thing again is not a change.
      const before = [A, P].map(w.revision);
      revoke(w);
      assert.deepEqual([A, P].map(w.revision), before);
      restore(w);
      for (const held of [a, p]) {
        assert.equal(held.poll(), true);
        assert.equal(held.empty(), false);
      }
    }
  });

test("a revoked open conversation denies the next read and leaves other contacts alone", () => {
  const w = world({ authorized: [[P, A]] });
  const { id: conversationId } = w.accept(P, w.ask(A, P).requestId);
  const { id: other } = w.open();
  w.setAuthorized(P, A, false);
  for (const id of [A, P])
    denied(() => w.as(id).messages({ conversationId, newerThan: 1 }));
  assert.deepEqual(
    w
      .as(A)
      .conversations()
      .nodes.map((c) => c.id),
    [other],
  );
  assert.equal(w.send(A, other, "Unaffected").position, 2);
});

test("a revision changes exactly when that member's lists, counters or access change", () => {
  const everyone = [A, B, C, P];
  // A pause has no end, so each short run starts from a new world.
  const start = () =>
    world({
      follows: [
        [A, B],
        [B, A],
      ],
      authorized: [
        [P, A],
        [P, B],
      ],
      quotas: Object.fromEntries(
        Object.keys(examples.quotas).map((name) => [name, 1e9]),
      ),
    });
  let w = start();
  const seen = (id, state) => {
    if (state.members[id].status !== "active") return null;
    const as = w.as(id);
    const { revision, ...counters } = as.messageSummary();
    return JSON.stringify([
      counters,
      as.conversations({ first: 50 }).nodes,
      as.messageRequests({ box: "SENT", first: 50 }).nodes,
      as.messageRequests({ box: "RECEIVED", first: 50 }).nodes,
    ]);
  };
  // A fixed seed keeps the sequence and any failure reproducible.
  let seed = 20261224;
  const pick = (list) => {
    seed = (Math.imul(seed, 1103515245) + 12345) >>> 0;
    return list[(seed >>> 16) % list.length];
  };
  const some = (rows) => pick(rows.length ? rows : [{}]).id;
  const missing = examples.unknownMemberId;
  const steps = {
    ask: (x, y) => w.ask(x, y),
    direct: (x, y) => w.direct(x, y),
    accept: (x) => w.accept(x, some(w.box(x, "RECEIVED")) ?? missing),
    decline: (x) => w.decline(x, some(w.box(x, "RECEIVED")) ?? missing),
    withdraw: (x) => w.withdraw(x, some(w.box(x, "SENT")) ?? missing),
    send: (x) => w.send(x, some(w.as(x).conversations().nodes) ?? missing, "."),
    read: (x) =>
      w.as(x).markConversationRead({
        conversationId: some(w.as(x).conversations().nodes) ?? missing,
        position: 1000,
      }),
    block: (x, y) => w.block(x, y),
    unblock: (x, y) => w.block(x, y, false),
    policy: (x) =>
      w.as(x).updateMessageSettings({
        requestPolicy: pick(["MEMBERS", "FOLLOWERS", "NOBODY"]),
      }),
    follow: (x, y) => w.setFollow(x, y, pick([true, true, false])),
    authorize: (x) => w.setAuthorized(P, x, pick([true, true, false])),
    status: (x) =>
      w.setMember(x, { status: pick(["active", "active", "suspended"]) }),
    eligibility: (x) =>
      w.setMember(x, {
        eligibility: pick([
          examples.members[x === P ? "P" : "A"].eligibility,
          "UNRESOLVED",
        ]),
      }),
  };
  // Contact steps come up more often than the changes that close contact.
  const contact = "ask direct accept decline withdraw send read".split(" ");
  const names = [...Object.keys(steps), ...Array(5).fill(contact).flat()];
  const done = {};
  let ended = 0;
  const silenced = new Set();
  for (let i = 0; i < 3000; i++) {
    if (i % 50 === 0) {
      w = start();
      silenced.clear();
    }
    const name = pick(names);
    const actor = pick(everyone);
    const target = pick(everyone.filter((id) => id !== actor));
    w.advance(1000);
    const view = () => {
      const state = w.snapshot();
      return everyone.map((id) => [
        seen(id, state),
        state.mailboxes[id]?.revision ?? 0,
      ]);
    };
    const before = view();
    const result = outcome(() => steps[name](actor, target));
    if (result === "OK") done[name] = (done[name] ?? 0) + 1;
    const now = view();
    everyone.forEach((id, n) => {
      const [content, revision] = before[n];
      const changed = now[n][0] !== content;
      const label = `step ${i}: ${name}, ${result}`;
      if (changed) assert.notEqual(now[n][1], revision, label);
      // A change without a visible cause would hint at someone else's action.
      else if (id !== actor || result !== "OK")
        assert.equal(now[n][1], revision, label);
    });
    // A notice refused once stays refused, whatever consent follows.
    for (const { id, cancelled } of w.snapshot().outbox) {
      if (cancelled) silenced.add(id);
      if (silenced.has(id)) assert.equal(w.deliver(id), null);
    }
    ended += silenced.size;
  }
  // The sequence only proves something if every step also succeeded.
  for (const name of Object.keys(steps)) assert.ok(done[name] >= 10, name);
  assert.ok(ended > 0);
});

// Lost acknowledgement: the command committed, the client repeats its ID later.
test("a replay checks current access and projects the current state", () => {
  const w = world({ authorized: [[P, A]] });
  const keys = { ask: op(), accept: op(), send: op() };
  const { requestId } = w.ask(A, P, TEXT, keys.ask);
  const { id } = w.accept(P, requestId, keys.accept);
  // The sender's own retry reports the acceptance it had not heard about.
  assert.deepEqual(w.ask(A, P, TEXT, keys.ask), {
    route: "CONVERSATION",
    conversationId: id,
    requestId: null,
  });
  const sent = w.send(P, id, "One", keys.send);
  w.send(A, id, "Two");
  assert.equal(w.accept(P, requestId, keys.accept).lastMessage.text, "Two");
  assert.deepEqual(w.send(P, id, "One", keys.send), sent);

  const replays = [
    () => w.ask(A, P, TEXT, keys.ask),
    () => w.accept(P, requestId, keys.accept),
    () => w.send(P, id, "One", keys.send),
  ];
  w.setAuthorized(P, A, false);
  let before = w.snapshot();
  replays.forEach((replay) => denied(replay));
  // A new ID gets the same answer as the replay.
  denied(() => w.ask(A, P));
  denied(() => w.accept(P, requestId));
  denied(() => w.send(P, id, "One"));
  assert.deepEqual(w.snapshot(), before);
  w.setAuthorized(P, A, true);
  before = w.snapshot();
  replays.forEach((replay) => replay());
  assert.deepEqual(w.snapshot(), before);

  // P closes contact and keeps the history. A loses both.
  w.block(P, A);
  denied(replays[0]);
  assert.equal(replays[1]().canSend, false);
  assert.equal(replays[2]().text, "One");
});

test("replayed answers follow access too and never repeat their effect", () => {
  const cases = {
    decline: [P, (w, r, key) => w.decline(P, r, key)],
    withdraw: [A, (w, r, key) => w.withdraw(A, r, key)],
  };
  for (const [name, [who, run]] of Object.entries(cases)) {
    const w = world({ authorized: [[P, A]] });
    const { requestId } = w.ask(A, P);
    const key = op();
    assert.equal(run(w, requestId, key), true);
    let before = w.snapshot();
    assert.equal(run(w, requestId, key), true);
    assert.deepEqual(w.snapshot(), before);
    w.setAuthorized(P, A, false);
    denied(() => run(w, requestId, key), "UNAVAILABLE");
    denied(() => run(w, requestId, op()), "UNAVAILABLE");
    w.setAuthorized(P, A, true);
    assert.equal(run(w, requestId, key), true, name);
    w.block(who === A ? P : A, who);
    denied(() => run(w, requestId, key), "UNAVAILABLE");
  }

  // true reports the committed command, even after a later one overtook it.
  const w = world();
  const { requestId } = w.ask(A, B);
  const key = op();
  w.decline(B, requestId, key);
  const { conversationId } = w.direct(B, A);
  assert.equal(w.decline(B, requestId, key), true);
  assert.equal(w.route(A, B).conversationId, conversationId);
  denied(() => w.decline(B, requestId), "CONFLICT / REQUEST_ANSWERED");

  // A withdrawn request does not come back as sent.
  const x = world();
  const startKey = op();
  x.withdraw(A, x.ask(A, B, TEXT, startKey).requestId);
  denied(() => x.ask(A, B, TEXT, startKey));
  assert.equal(x.snapshot().requests.length, 1);
});

test("block and report receipts survive revocation, and two operations need no receipt", () => {
  const w = world({ authorized: [[P, A]] });
  const { id } = w.accept(P, w.ask(A, P).requestId);
  const bad = w.send(A, id, "Reported line");
  w.read(P, id);
  const report = {
    memberId: A,
    messageIds: [bad.id],
    reason: "HARASSMENT",
    operationId: op(),
  };
  const block = { memberId: A, blocked: true, operationId: op() };
  const receipt = w.as(P).reportMessages(report);
  w.setAuthorized(P, A, false);
  // Safety actions depend only on the member's own session.
  assert.equal(w.as(P).setMemberBlocked(block), true);
  const before = w.snapshot();
  assert.deepEqual(w.as(P).reportMessages(report), receipt);
  assert.equal(w.as(P).setMemberBlocked(block), true);
  assert.deepEqual(w.snapshot(), before);

  const settings = () =>
    w.as(P).updateMessageSettings({ requestPolicy: "NOBODY" });
  assert.deepEqual(settings(), settings());
  assert.equal(w.revision(P), before.mailboxes[P].revision + 1);
  const mutations = documents.sdl.split("extend type Mutation {")[1];
  const inputs = documents.sdl
    .match(/^input \w+ \{\n[^}]*\}/gm)
    .filter((i) => i.includes("operationId: ID!"))
    .map((i) => i.match(/^input (\w+)/)[1]);
  const exempt = [...mutations.matchAll(/^  (\w+)\((.*)\): /gm)]
    .filter(
      ([, , args]) =>
        !args.includes("operationId: ID!") &&
        !inputs.some((i) => args.includes(`${i}!`)),
    )
    .map(([, name]) => name);
  assert.deepEqual(exempt, ["markConversationRead", "updateMessageSettings"]);
});

// Extra eligible adults for fan-out, all in mutual follows with A.
function crowd(quotas, size = 6) {
  const others = Array.from({ length: size }, (_, i) => ({
    ...examples.members.C,
    id: `10000000-0000-4000-8000-${String(i + 21).padStart(12, "0")}`,
  }));
  const w = world({
    members: structuredClone([...Object.values(examples.members), ...others]),
    quotas: { ...examples.quotas, ...quotas },
  });
  const friends = others.map((m) => m.id);
  for (const id of friends) {
    w.setFollow(A, id, true);
    w.setFollow(id, A, true);
  }
  return [w, friends];
}
const costs = (w, who, run) => {
  const before = w.spent(who);
  const result = outcome(run);
  const after = w.spent(who);
  return [
    result,
    ...["CONTACT", "SEND", "CHECK"].map((b) => after[b] - before[b]),
  ];
};

test("a direct first text spends the send and contact budgets", () => {
  const [w, [d, e, f]] = crowd({ sendsPerMinute: 1, requests: 10 });
  assert.deepEqual(
    costs(w, A, () => w.direct(A, d)),
    ["OK", 1, 1, 0],
  );
  // The review sent two of these and one ordinary message within a minute.
  denied(() => w.direct(A, e), "RATE_LIMITED");
  const { conversationId } = w.route(A, d);
  denied(() => w.send(A, conversationId, "Second"), "RATE_LIMITED");
  w.advance(60_001);
  w.send(A, conversationId, "Second");
  denied(() => w.direct(A, f), "RATE_LIMITED");
  assert.equal(w.snapshot().conversations.length, 1);

  // Waiting a minute between texts does not make the fan-out free.
  const [x, friends] = crowd({});
  for (const id of friends.slice(0, examples.quotas.requests)) {
    x.direct(A, id);
    x.advance(60_001);
  }
  denied(() => x.direct(A, friends[3]), "RATE_LIMITED");
  denied(() => x.ask(A, B), "RATE_LIMITED");
  const open = x.route(A, friends[0]).conversationId;
  assert.equal(x.send(A, open, "Still fine").position, 2);
  x.advance(examples.quotas.windowMs);
  assert.equal(x.direct(A, friends[3]).route, "CONVERSATION");
});

test("requests, acceptance, answers and retries debit once and only their author", () => {
  const w = world();
  const key = op();
  const ask = () => w.ask(A, B, TEXT, key);
  assert.deepEqual(costs(w, A, ask), ["OK", 1, 0, 0]);
  assert.deepEqual(costs(w, A, ask), ["OK", 0, 0, 0]);
  const { requestId } = w.route(A, B);
  const accept = () => w.accept(B, requestId);
  // Accepting turns the text into a message without charging it again.
  const spentByA = w.spent(A);
  assert.deepEqual(costs(w, B, accept), ["OK", 0, 0, 0]);
  assert.deepEqual(w.spent(A), spentByA);
  const { conversationId } = w.route(A, B);
  const sendKey = op();
  const send = () => w.send(A, conversationId, "One", sendKey);
  assert.deepEqual(costs(w, A, send), ["OK", 0, 1, 0]);
  assert.deepEqual(costs(w, A, send), ["OK", 0, 0, 0]);

  // Writing after declining is an answer. It starts no new contact.
  const x = world({ quotas: { ...examples.quotas, requests: 1 } });
  x.ask(B, C);
  x.decline(B, x.ask(A, B).requestId);
  assert.deepEqual(
    costs(x, B, () => x.direct(B, A)),
    ["OK", 0, 1, 0],
  );
  // Neither a withdrawal nor a block gives a contact back.
  const y = world({ quotas: { ...examples.quotas, requests: 1 } });
  y.withdraw(A, y.ask(A, B).requestId);
  y.block(A, B);
  denied(() => y.ask(A, C), "RATE_LIMITED");
});

test("lookups and refused attempts spend a separate budget that tells nothing", () => {
  const quotas = { ...examples.quotas, contactChecksPerMinute: 4 };
  const w = world({ quotas });
  w.block(C, A);
  assert.deepEqual(
    costs(w, A, () => w.route(A, B)),
    ["OK", 0, 0, 1],
  );
  assert.deepEqual(
    costs(w, A, () => w.ask(A, C)),
    ["UNAVAILABLE", 0, 0, 1],
  );
  assert.deepEqual(
    costs(w, A, () => w.direct(A, B)),
    ["CONFLICT / ROUTE_CHANGED", 0, 0, 1],
  );
  // Malformed input reaches no contact rule.
  assert.deepEqual(
    costs(w, A, () => w.ask(A, B, " ")),
    ["INVALID_INPUT / INVALID_TEXT", 0, 0, 0],
  );
  const key = op();
  const { requestId } = w.ask(A, B, TEXT, key);
  w.route(A, B);
  // Once spent, an open, closed, blocked or unknown contact looks the same.
  const before = w.snapshot();
  for (const id of [B, C, P, U, S, examples.unknownMemberId])
    for (const run of [() => w.route(A, id), () => w.ask(A, id)])
      assert.deepEqual(costs(w, A, run), ["RATE_LIMITED", 0, 0, 0]);
  assert.deepEqual(w.snapshot(), before);
  // A retry, an open conversation, a report and a block still work.
  assert.equal(w.ask(A, B, TEXT, key).route, "REQUEST_SENT");
  const { id } = w.accept(B, requestId);
  const reply = w.send(B, id, "Hi");
  assert.equal(w.read(A, id)[0].id, reply.id);
  assert.equal(w.send(A, id, "Hello").position, 3);
  assert.ok(w.report(A, B, [reply.id]).reportId);
  assert.equal(w.block(A, B), true);
  w.advance(60_001);
  assert.equal(w.route(A, B).route, "UNAVAILABLE");

  // Running out of contacts or sends does not turn into a free probe.
  const x = world({ quotas: { ...quotas, requests: 1 } });
  x.ask(A, B);
  assert.deepEqual(
    costs(x, A, () => x.ask(A, C)),
    ["RATE_LIMITED", 0, 0, 1],
  );
  for (const name of Object.keys(quotas).filter((k) => k !== "note"))
    assert.throws(() => world({ quotas: { ...quotas, [name]: 0 } }), /quotas/);
});

test("a report accepts only texts the server returned to the reporter", () => {
  // Known but never shown, waiting or withdrawn.
  for (const withdraw of [false, true]) {
    const w = world();
    const { requestId } = w.ask(A, B);
    w.as(B).messageSummary();
    if (withdraw) w.withdraw(A, requestId);
    denied(() => w.report(B, A, [requestId]));
    // It answers like a foreign or unknown ID.
    denied(() => w.report(C, A, [requestId]));
    denied(() => w.report(B, A, [examples.unknownMemberId]));
    assert.equal(w.snapshot().reports.length, 0);
  }

  // Shown, then withdrawn. Leaving does not erase what B saw.
  const w = world();
  const { requestId } = w.ask(A, B);
  const sender = view(w, A, [B]);
  w.box(B, "RECEIVED");
  assert.deepEqual(view(w, A, [B]), sender);
  w.withdraw(A, requestId);
  // A second text that B never saw rejects the whole selection.
  const other = w.ask(C, B).requestId;
  denied(() => w.report(B, A, [requestId, other]));
  denied(() => w.report(B, A, [requestId, examples.unknownMemberId]));
  assert.equal(w.snapshot().reports.length, 0);
  assert.ok(w.report(B, A, [requestId]).reportId);
  assert.deepEqual(
    w.snapshot().reports[0].evidence.map((e) => e.text),
    [TEXT],
  );
});

test("message evidence follows the same rule for each text", () => {
  const w = world();
  const { id } = w.open();
  const [one, two, three] = ["One", "Two", "Three"].map((text) =>
    w.send(B, id, text),
  );
  // The list shows only the last text. The counter shows none.
  assert.equal(w.as(A).messageSummary().unreadConversations, 1);
  denied(() => w.report(A, B, [three.id]));
  assert.equal(w.as(A).conversations().nodes[0].lastMessage.id, three.id);
  denied(() => w.report(A, B, [one.id, three.id]));
  w.as(A).messages({ conversationId: id, first: 1, newerThan: 1 });
  // B blocks before A reads the second text.
  w.block(B, A);
  denied(() => w.report(A, B, [two.id]));
  denied(() => w.report(A, B, [one.id, two.id, three.id]));
  assert.ok(w.report(A, B, [one.id, three.id]).reportId);
  assert.deepEqual(
    w.snapshot().reports[0].evidence.map((e) => e.text),
    ["One", "Three"],
  );
});

test("only a query makes a text reportable, never an acceptance or its replay", () => {
  const w = world();
  const { requestId } = w.ask(A, B);
  const key = op();
  const { id } = w.accept(B, requestId, key);
  denied(() => w.report(B, A, [requestId]));
  const later = w.send(A, id, "Later line");
  denied(() => w.report(B, A, [later.id]));
  // The replay projects the later text and still writes nothing at all.
  const before = [w.snapshot(), w.spent(B)];
  assert.equal(w.accept(B, requestId, key).lastMessage.id, later.id);
  assert.deepEqual([w.snapshot(), w.spent(B)], before);
  denied(() => w.report(B, A, [later.id]));
  // Moving the read position proves nothing about the text either.
  w.as(B).markConversationRead({ conversationId: id, position: 2 });
  denied(() => w.report(B, A, [later.id]));
  // The client loads the messages before it displays them.
  w.read(B, id);
  assert.ok(w.report(B, A, [requestId, later.id]).reportId);
  assert.equal(w.accept(B, requestId, key).lastMessage.id, later.id);
});

test("a waiting notice dies with the consent it was created under", () => {
  const w = world();
  w.setFollow(A, B, true);
  w.setFollow(B, A, true);
  const { conversationId } = w.direct(A, B);
  const [old] = w.snapshot().outbox;
  // A worker already took this event and lost its connection.
  assert.ok(w.deliver(old.id));
  w.block(B, A);
  w.block(B, A, false);
  // No attempt ran while contact was closed.
  assert.equal(w.accept(B, w.ask(A, B).requestId).id, conversationId);
  for (let attempt = 0; attempt < 3; attempt++)
    assert.equal(w.deliver(old.id), null);
  // A late acknowledgement does not record it as delivered.
  w.acknowledge(old.id);
  assert.equal(w.snapshot().outbox[0].delivered, false);
  // New texts under the new consent notify as usual, until acknowledged.
  w.send(A, conversationId, "Hello again");
  const fresh = w.snapshot().outbox.at(-1);
  const notice = { recipientId: B, kind: "MESSAGE" };
  assert.deepEqual(w.deliver(fresh.id), notice);
  assert.deepEqual(w.deliver(fresh.id), notice);
  w.acknowledge(fresh.id);
  assert.equal(w.deliver(fresh.id), null);
});

test("revocation, suspension and answers also end waiting notices", () => {
  for (const [revoke, restore] of Object.values(revocations)) {
    const w = world({ authorized: [[P, A]] });
    const { id } = w.accept(P, w.ask(A, P).requestId);
    w.send(A, id, "Private line");
    const waiting = w.snapshot().outbox.map((e) => e.id);
    revoke(w);
    restore(w);
    for (const event of waiting) assert.equal(w.deliver(event), null);
    w.send(A, id, "After");
    assert.ok(w.deliver(w.snapshot().outbox.at(-1).id));
  }
  for (const answer of ["accept", "decline", "withdraw"]) {
    const w = world();
    const { requestId } = w.ask(A, B);
    w[answer](answer === "withdraw" ? A : B, requestId);
    assert.equal(w.snapshot().outbox[0].cancelled, true, answer);
  }
});

test("a stricter preference leaves waiting requests answerable and says nothing", () => {
  for (const requestPolicy of ["NOBODY", "FOLLOWERS"]) {
    const prepare = () => {
      const w = world();
      const { requestId } = w.ask(A, B);
      const before = view(w, A, [B]);
      w.as(B).updateMessageSettings({ requestPolicy });
      assert.deepEqual(view(w, A, [B]), before);
      assert.equal(w.route(B, A).route, "REQUEST_RECEIVED");
      assert.equal(w.box(B, "RECEIVED").length, 1);
      assert.ok(w.deliver(w.snapshot().outbox[0].id));
      denied(() => w.ask(C, B));
      return [w, requestId, before];
    };
    const [accepted, first] = prepare();
    const { id } = accepted.accept(B, first);
    assert.equal(accepted.send(A, id, "Thanks").position, 2);
    const [declined, second, before] = prepare();
    declined.decline(B, second);
    assert.deepEqual(view(declined, A, [B]), before);
    // Withdrawing after the change opens nothing for either request policy.
    const [withdrawn, third] = prepare();
    withdrawn.withdraw(A, third);
    denied(() => withdrawn.ask(A, B));
  }
});

function typeFields(text, type, source) {
  const match = text.match(new RegExp(`^type ${type} \\{\\n([^}]*)\\}`, "m"));
  assert.ok(match, `type ${type} not found in ${source}`);
  return [...match[1].matchAll(/^  (\w+)[(:]/gm)].map((m) => m[1]).sort();
}

// Takes raw texts, so the tests below can vary line endings and content.
function checkDocuments(raw) {
  const sdl = lf(raw.sdl);
  const readme = lf(raw.readme);
  const current = lf(raw.schema);
  const examples = JSON.parse(lf(raw.examples));
  const names = (text) =>
    [...text.matchAll(/^(?:type|enum|input|scalar) (\w+)/gm)].map((m) => m[1]);
  const own = names(sdl);
  assert.equal(
    own.filter((n) => names(current).includes(n)).length,
    0,
    "no redefinition",
  );
  const known = new Set([
    ...own,
    ...names(current),
    "ID",
    "Int",
    "String",
    "Boolean",
  ]);
  for (const [, type] of sdl.matchAll(/: \[?(\w+)!?\]?!?/g))
    assert.ok(known.has(type), type);
  const same = (value, type, text = sdl) => {
    const source = text === sdl ? "proposal.graphql" : "services/api/schema";
    assert.deepEqual(
      Object.keys(value).sort(),
      typeFields(text, type, source),
      `${type} differs from ${source}`,
    );
  };

  const w = world();
  same(w.ask(A, B), "MessageContact");
  const requests = w.as(B).messageRequests({ box: "RECEIVED" });
  const [request] = requests.nodes;
  same(requests, "MessageRequestConnection");
  same(requests.pageInfo, "PageInfo", current);
  same(request, "MessageRequest");
  same(request.member, "MemberSummary", current);
  const conversation = w.accept(B, request.id);
  same(conversation, "Conversation");
  same(conversation.lastMessage, "Message");
  same(w.as(A).conversations(), "ConversationConnection");
  same(w.as(A).messages({ conversationId: conversation.id }), "MessagePage");
  same(w.as(A).messageSummary(), "MessageSummary");
  same(w.as(A).messageSettings(), "MessageSettings");
  same(w.report(B, A, [request.id]), "MessageReportReceipt");
  // Nothing a member can read names a refusal, an age rule or a reviewer.
  assert.doesNotMatch(
    sdl.replace(/#.*|"[^"\n]*"/g, ""),
    /declined|eligib|protected|adult|\bage\b|guardian|review|seenAt|readAt/i,
  );
  // Every root field has a model operation, and the only extra one already exists.
  const roots = [
    ...sdl.matchAll(/^  (\w+)(?:\(.*\))?: .*@authenticated$/gm),
  ].map((m) => m[1]);
  assert.deepEqual(
    Object.keys(w.as(A)).sort(),
    [...roots, "setMemberBlocked"].sort(),
    "root fields differ from the model",
  );
  assert.match(current, /setMemberBlocked\(/);

  for (const r of examples.access.rows)
    assert.ok(readme.includes(`| ${r.join(" | ")} |`), r.join());
  const { actor, ...third } = examples.access.third;
  assert.ok(
    readme.includes(
      `| Any | ${[actor, ...Object.values(third)].join(" | ")} |`,
    ),
  );
  for (const r of examples.races)
    assert.ok(readme.includes(`| ${r.join(" | ")} |`), r.join());
  for (const [steps, ...routes] of examples.pauses)
    assert.ok(
      readme.includes(`| ${[steps.join(", "), ...routes].join(" | ")} |`),
      steps.join(),
    );
  for (const members of [100, 1000, 10000])
    assert.ok(readme.includes(row(members)), row(members));
  assert.ok(
    estimate(1000, { openSeconds: 5 }).requests > estimate(1000).requests,
  );
  for (const [key, text] of Object.entries(examples.copy)) {
    assert.ok(text["pt-BR"] && text.en, key);
    assert.doesNotMatch(
      text["pt-BR"] + text.en,
      /menor|adolescente|idade|recus|minor|teen|\bage\b|declin/i,
    );
  }
}

const crlf = (text) => text.replace(/\n/g, "\r\n");
const variant = (convert, base = documents) =>
  Object.fromEntries(
    Object.entries(base).map(([name, text]) => [name, convert(text, name)]),
  );
const endings = {
  LF: (text) => text,
  CRLF: crlf,
  // One converted document beside untouched ones, as after a partial checkout.
  "mixed files": (text, name) => (name === "sdl" ? text : crlf(text)),
};

for (const [name, convert] of Object.entries(endings)) {
  test(`SDL, projections, examples and README agree with ${name}`, () => {
    const raw = variant(convert);
    for (const [file, text] of Object.entries(raw)) {
      const converted = convert === crlf || (name !== "LF" && file !== "sdl");
      assert.equal(/\r\n/.test(text), converted, file);
      assert.equal(/(?<!\r)\n/.test(text), !converted, file);
    }
    checkDocuments(raw);
  });

  test(`document differences are still detected with ${name}`, () => {
    const accessRow = `| ${examples.access.rows[0].join(" | ")} |`;
    const changes = [
      [
        "sdl",
        "  canSend: Boolean!",
        "  canWrite: Boolean!",
        /^Conversation differs from proposal/,
      ],
      [
        "sdl",
        "  hasMore: Boolean!",
        "  hasMore: Boolean!\n  total: Int!",
        /^MessagePage differs from proposal/,
      ],
      [
        "sdl",
        "type MessageSummary {",
        "type MessageTotals {",
        /^MessageSummary$/,
      ],
      [
        "sdl",
        "  messageSettings: MessageSettings! @authenticated\n",
        "",
        /^root fields differ/,
      ],
      [
        "schema",
        "type MemberSummary {\n  id: ID!",
        "type MemberSummary {\n  key: ID!",
        /^MemberSummary differs from services/,
      ],
      [
        "readme",
        accessRow,
        accessRow.replace("WAITING", "OPEN"),
        /^WAITING,A,/,
      ],
      [
        "examples",
        '"UNAVAILABLE", "NO_TEXT"]',
        '"UNAVAILABLE", "YES"]',
        /^WAITING,A,/,
      ],
      [
        "readme",
        "| A requests B, A withdraws | UNAVAILABLE |",
        "| A requests B, A withdraws | REQUEST |",
        /^A requests B,A withdraws$/,
      ],
    ];
    for (const [file, from, to, message] of changes) {
      assert.ok(documents[file].includes(from), `${file} has ${from}`);
      const changed = {
        ...documents,
        [file]: documents[file].replace(from, to),
      };
      assert.throws(() => checkDocuments(variant(convert, changed)), {
        name: "AssertionError",
        message,
      });
    }
  });
}

test("a missing type names itself and the file searched", () => {
  for (const convert of Object.values(endings))
    assert.throws(
      () =>
        typeFields(lf(convert(documents.sdl)), "Missing", "proposal.graphql"),
      {
        name: "AssertionError",
        message: "type Missing not found in proposal.graphql",
      },
    );
});
