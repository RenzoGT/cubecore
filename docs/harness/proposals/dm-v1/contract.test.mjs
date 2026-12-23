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

test("access matrix for A, B and an unrelated C", () => {
  const steps = {
    WAITING: () => {},
    DECLINED: (w, r) => w.decline(B, r),
    WITHDRAWN: (w, r) => w.withdraw(A, r),
    ACCEPTED: (w, r) => w.send(B, w.accept(B, r).id, "Sure"),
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
  const actions = {
    "A requests B": (w) => w.ask(A, B),
    "A requests B on another device": (w) => w.ask(A, B),
    "B requests A": (w) => w.ask(B, A),
    "B accepts": (w, r) => w.accept(B, r),
    "B accepts on another device": (w, r) => w.accept(B, r),
    "B declines": (w, r) => w.decline(B, r),
    "A withdraws": (w, r) => w.withdraw(A, r),
    "B blocks A": (w) => w.block(B, A),
  };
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
  assert.equal(w.ask(A, B, TEXT, key).route, "UNAVAILABLE");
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
