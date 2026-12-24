-- dm-v1 proposal. A sketch for review, not a migration. Goose never reads this folder.
-- Depends on members, follows, social_blocks and social_receipts from migrations 1 to 5.
-- Receipts store the digest and entity only. A replay projects the current state.
-- member_low < member_high identifies a pair in one way only.

CREATE TABLE dm_mailboxes (
    member_id      uuid   PRIMARY KEY REFERENCES members (id) ON DELETE CASCADE,
    request_policy text   NOT NULL DEFAULT 'MEMBERS' CHECK (request_policy IN ('MEMBERS', 'FOLLOWERS', 'NOBODY')),
    revision       bigint NOT NULL DEFAULT 0 CHECK (revision >= 0)
);

-- The text of a request lives here until acceptance copies it to dm_messages.
CREATE TABLE dm_requests (
    id           uuid        PRIMARY KEY,
    member_low   uuid        NOT NULL REFERENCES members (id) ON DELETE CASCADE,
    member_high  uuid        NOT NULL REFERENCES members (id) ON DELETE CASCADE,
    sender_id    uuid        NOT NULL,
    recipient_id uuid        NOT NULL GENERATED ALWAYS AS (CASE WHEN sender_id = member_low THEN member_high ELSE member_low END) STORED,
    body         text        NOT NULL CHECK (char_length(body) BETWEEN 1 AND 300),
    state        text        NOT NULL CHECK (state IN ('PENDING', 'ACCEPTED', 'DECLINED', 'WITHDRAWN')),
    sent_at      timestamptz NOT NULL,
    -- First time the server returned the text to the recipient. Internal proof for
    -- reports, copied on acceptance. Never exposed, not even to the sender.
    shown_at     timestamptz,
    CHECK (member_low < member_high),
    CHECK (sender_id IN (member_low, member_high))
);
-- One outstanding request per pair, whichever side sent it.
CREATE UNIQUE INDEX dm_requests_outstanding_key ON dm_requests (member_low, member_high) WHERE state IN ('PENDING', 'DECLINED');
-- Received box.
CREATE INDEX dm_requests_received_idx ON dm_requests (recipient_id, sent_at DESC, id DESC) WHERE state = 'PENDING';
-- Sent box.
CREATE INDEX dm_requests_sent_idx ON dm_requests (sender_id, sent_at DESC, id DESC) WHERE state IN ('PENDING', 'DECLINED');

-- One row per direction: member_id withdrew and cannot start contact with paused_for_id.
-- Opening the conversation deletes both directions. No expiry until D23 is decided.
CREATE TABLE dm_contact_pauses (
    member_id     uuid        NOT NULL REFERENCES members (id) ON DELETE CASCADE,
    paused_for_id uuid        NOT NULL REFERENCES members (id) ON DELETE CASCADE,
    paused_at     timestamptz NOT NULL,
    PRIMARY KEY (member_id, paused_for_id),
    CHECK (member_id <> paused_for_id)
);

-- CONTACT for a new contact, SEND for a text that reaches a conversation, CHECK for a
-- lookup or a refused start. Rows older than the longest window can be deleted.
CREATE TABLE dm_budget_events (
    id          bigint      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    member_id   uuid        NOT NULL REFERENCES members (id) ON DELETE CASCADE,
    budget      text        NOT NULL CHECK (budget IN ('CONTACT', 'SEND', 'CHECK')),
    occurred_at timestamptz NOT NULL
);
CREATE INDEX dm_budget_events_window_idx ON dm_budget_events (member_id, budget, occurred_at DESC);

CREATE TABLE dm_conversations (
    id            uuid    PRIMARY KEY,
    member_low    uuid    NOT NULL REFERENCES members (id) ON DELETE CASCADE,
    member_high   uuid    NOT NULL REFERENCES members (id) ON DELETE CASCADE,
    state         text    NOT NULL CHECK (state IN ('ACTIVE', 'ENDED')),
    last_position integer NOT NULL CHECK (last_position >= 0),
    CHECK (member_low < member_high),
    UNIQUE (member_low, member_high),
    UNIQUE (id, member_low, member_high)
);

-- The composite key and the CHECK leave no way to store a third participant.
CREATE TABLE dm_participants (
    conversation_id    uuid        NOT NULL,
    member_low         uuid        NOT NULL,
    member_high        uuid        NOT NULL,
    member_id          uuid        NOT NULL,
    counterpart_id     uuid        NOT NULL GENERATED ALWAYS AS (CASE WHEN member_id = member_low THEN member_high ELSE member_low END) STORED,
    last_read_position integer     NOT NULL DEFAULT 0 CHECK (last_read_position >= 0),
    last_activity_at   timestamptz NOT NULL,
    PRIMARY KEY (conversation_id, member_id),
    FOREIGN KEY (conversation_id, member_low, member_high) REFERENCES dm_conversations (id, member_low, member_high) ON DELETE CASCADE,
    CHECK (member_id IN (member_low, member_high))
);
CREATE INDEX dm_participants_inbox_idx ON dm_participants (member_id, last_activity_at DESC, conversation_id DESC);

CREATE TABLE dm_messages (
    conversation_id uuid        NOT NULL,
    position        integer     NOT NULL CHECK (position > 0),
    id              uuid        NOT NULL UNIQUE,
    sender_id       uuid        NOT NULL,
    body            text        NOT NULL CHECK (char_length(body) BETWEEN 1 AND 1000),
    sent_at         timestamptz NOT NULL,
    -- As in dm_requests, for the member who received the text.
    shown_at        timestamptz,
    PRIMARY KEY (conversation_id, position),
    FOREIGN KEY (conversation_id, sender_id) REFERENCES dm_participants (conversation_id, member_id) ON DELETE CASCADE
);

-- No text or sender. subject_id stays on the server so delivery can recheck access.
CREATE TABLE dm_outbox (
    id           uuid        PRIMARY KEY,
    recipient_id uuid        NOT NULL REFERENCES members (id) ON DELETE CASCADE,
    kind         text        NOT NULL CHECK (kind IN ('REQUEST_RECEIVED', 'REQUEST_ACCEPTED', 'MESSAGE')),
    subject_id   uuid        NOT NULL,
    created_at   timestamptz NOT NULL,
    delivered_at timestamptz,
    -- Final. Set by the command that closes contact, or by a refused delivery.
    cancelled_at timestamptz,
    CHECK (delivered_at IS NULL OR cancelled_at IS NULL)
);
CREATE INDEX dm_outbox_pending_idx ON dm_outbox (created_at, id) WHERE delivered_at IS NULL AND cancelled_at IS NULL;
-- Waiting notices of one request or conversation, to cancel them.
CREATE INDEX dm_outbox_subject_idx ON dm_outbox (subject_id) WHERE delivered_at IS NULL AND cancelled_at IS NULL;

-- Retention and the effect of account deletion are open, so nothing cascades from members.
CREATE TABLE dm_reports (
    id          uuid        PRIMARY KEY,
    reporter_id uuid        NOT NULL,
    reported_id uuid        NOT NULL,
    reason      text        NOT NULL CHECK (reason IN ('HARASSMENT', 'SPAM_OR_SCAM', 'INAPPROPRIATE', 'INVOLVES_MINOR', 'OTHER')),
    note        text        CHECK (char_length(note) BETWEEN 1 AND 1000),
    state       text        NOT NULL CHECK (state IN ('OPEN', 'CLOSED')),
    created_at  timestamptz NOT NULL,
    CHECK (reporter_id <> reported_id)
);
CREATE UNIQUE INDEX dm_reports_open_key ON dm_reports (reporter_id, reported_id) WHERE state = 'OPEN';

-- Server-side copies of the selected texts only. An incoming text needs shown_at.
CREATE TABLE dm_report_evidence (
    report_id uuid        NOT NULL REFERENCES dm_reports (id) ON DELETE CASCADE,
    source_id uuid        NOT NULL,
    sender_id uuid        NOT NULL,
    body      text        NOT NULL,
    sent_at   timestamptz NOT NULL,
    PRIMARY KEY (report_id, source_id)
);

-- Access is per report and expires. No role implies it. Who may insert here is open.
CREATE TABLE dm_report_grants (
    report_id   uuid        NOT NULL REFERENCES dm_reports (id) ON DELETE CASCADE,
    reviewer_id uuid        NOT NULL,
    granted_by  uuid        NOT NULL,
    expires_at  timestamptz NOT NULL,
    revoked_at  timestamptz,
    PRIMARY KEY (report_id, reviewer_id),
    CHECK (granted_by <> reviewer_id)
);

CREATE TABLE dm_report_reads (
    id          bigint      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    report_id   uuid        NOT NULL,
    reviewer_id uuid        NOT NULL,
    read_at     timestamptz NOT NULL
);
CREATE INDEX dm_report_reads_report_idx ON dm_report_reads (report_id, read_at);
