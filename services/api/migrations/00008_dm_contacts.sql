-- +goose Up
-- Private contact and requests, internal and inactive. 00007 belongs to the
-- Learn progress migration and must reach a persistent database first.
-- No route or service opens these tables. Retention and account deletion are
-- undecided, so nothing here cascades from members or expires a pause.
-- member_low < member_high names a pair in one way only.
CREATE TABLE dm_mailboxes (
    member_id      uuid   PRIMARY KEY REFERENCES members (id),
    request_policy text   NOT NULL DEFAULT 'MEMBERS' CHECK (request_policy IN ('MEMBERS', 'FOLLOWERS', 'NOBODY')),
    revision       bigint NOT NULL DEFAULT 0 CHECK (revision >= 0)
);

-- The text of a request stays here until acceptance copies it to dm_messages.
CREATE TABLE dm_requests (
    id          uuid        PRIMARY KEY,
    member_low  uuid        NOT NULL REFERENCES members (id),
    member_high uuid        NOT NULL REFERENCES members (id),
    sender_id   uuid        NOT NULL,
    body        text        NOT NULL CHECK (char_length(body) BETWEEN 1 AND 300),
    state       text        NOT NULL CHECK (state IN ('PENDING', 'ACCEPTED', 'DECLINED', 'WITHDRAWN')),
    sent_at     timestamptz NOT NULL,
    CHECK (member_low < member_high),
    CHECK (sender_id IN (member_low, member_high))
);
-- One waiting or declined request per pair, whichever side sent it.
CREATE UNIQUE INDEX dm_requests_outstanding_key ON dm_requests (member_low, member_high) WHERE state IN ('PENDING', 'DECLINED');
CREATE INDEX dm_requests_high_idx ON dm_requests (member_high) WHERE state IN ('PENDING', 'DECLINED');

-- One row per direction: member_id withdrew and cannot start contact with
-- paused_for_id. Only an opened conversation deletes both directions.
CREATE TABLE dm_contact_pauses (
    member_id     uuid        NOT NULL REFERENCES members (id),
    paused_for_id uuid        NOT NULL REFERENCES members (id),
    paused_at     timestamptz NOT NULL,
    PRIMARY KEY (member_id, paused_for_id),
    CHECK (member_id <> paused_for_id)
);

-- CONTACT for a new contact, SEND for a text that reaches a conversation and
-- CHECK for a lookup or a refused start.
CREATE TABLE dm_budget_events (
    id          bigint      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    member_id   uuid        NOT NULL REFERENCES members (id),
    budget      text        NOT NULL CHECK (budget IN ('CONTACT', 'SEND', 'CHECK')),
    occurred_at timestamptz NOT NULL
);
CREATE INDEX dm_budget_events_window_idx ON dm_budget_events (member_id, budget, occurred_at);

CREATE TABLE dm_conversations (
    id            uuid    PRIMARY KEY,
    member_low    uuid    NOT NULL REFERENCES members (id),
    member_high   uuid    NOT NULL REFERENCES members (id),
    state         text    NOT NULL CHECK (state IN ('ACTIVE', 'ENDED')),
    last_position integer NOT NULL CHECK (last_position >= 0),
    CHECK (member_low < member_high),
    UNIQUE (member_low, member_high),
    UNIQUE (id, member_low, member_high)
);
CREATE INDEX dm_conversations_high_idx ON dm_conversations (member_high);

-- The composite key and the CHECK leave no way to store a third participant.
CREATE TABLE dm_participants (
    conversation_id    uuid        NOT NULL,
    member_low         uuid        NOT NULL,
    member_high        uuid        NOT NULL,
    member_id          uuid        NOT NULL,
    last_read_position integer     NOT NULL DEFAULT 0 CHECK (last_read_position >= 0),
    last_activity_at   timestamptz NOT NULL,
    PRIMARY KEY (conversation_id, member_id),
    FOREIGN KEY (conversation_id, member_low, member_high) REFERENCES dm_conversations (id, member_low, member_high),
    CHECK (member_id IN (member_low, member_high))
);

CREATE TABLE dm_messages (
    conversation_id uuid        NOT NULL,
    position        integer     NOT NULL CHECK (position > 0),
    id              uuid        NOT NULL UNIQUE,
    sender_id       uuid        NOT NULL,
    body            text        NOT NULL CHECK (char_length(body) BETWEEN 1 AND 1000),
    sent_at         timestamptz NOT NULL,
    PRIMARY KEY (conversation_id, position),
    FOREIGN KEY (conversation_id, sender_id) REFERENCES dm_participants (conversation_id, member_id)
);

-- +goose Down
-- A kept receipt would let a later repeat succeed without its request.
DELETE FROM social_receipts WHERE operation IN ('dm-start', 'dm-accept', 'dm-decline', 'dm-withdraw');
DROP TABLE dm_messages;
DROP TABLE dm_participants;
DROP TABLE dm_conversations;
DROP TABLE dm_budget_events;
DROP TABLE dm_contact_pauses;
DROP TABLE dm_requests;
DROP TABLE dm_mailboxes;
