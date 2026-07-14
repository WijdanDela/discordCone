# Phase 1 Data Model: Real-Time Chat and Video Calling Application

**Feature**: 001-realtime-chat-video | **Date**: 2026-07-14

The data model is expressed as a Convex typed schema (`convex/schema.ts`). Convex assigns
each document a system `_id` (typed `Id<"table">`) and `_creationTime`; those are implied
and not repeated below. Field types use Convex validators (`v.string()`, `v.id(...)`,
etc.). "→" denotes a reference (`v.id("table")`). Indexes listed are those needed for the
reactive queries and authorization lookups the features require.

---

## Entity: `users`

The authenticated person and their profile. (Auth identities/sessions are managed by
Convex Auth in its own tables; this table holds app profile data linked to the auth user.)

| Field | Type | Notes |
|-------|------|-------|
| `authId` | string | Link to the Convex Auth identity (subject). Unique. |
| `displayName` | string | Shown wherever identity appears (FR-003). Required, non-empty. |
| `avatarUrl` | string \| null | Avatar image reference (FR-003, FR-004). |
| `email` | string | From auth provider; used for login. Unique. |

**Indexes**: `by_authId`, `by_email`.

**Rules**: `displayName` and `avatarUrl` are user-editable (FR-004). Online/offline
status is **derived** from `presence`, not stored here.

---

## Entity: `servers`

A named community with a single owner (FR-006). Ownership is not transferable in v1.

| Field | Type | Notes |
|-------|------|-------|
| `name` | string | Required, non-empty (FR-006, FR-011). |
| `imageUrl` | string \| null | Optional server image (FR-006). |
| `ownerId` | → users | Creator/owner (FR-006). |

**Indexes**: `by_owner`.

**Lifecycle**: Created with owner set. Owner may rename (FR-011) and delete (FR-013a).
Deletion cascades to `channels`, `messages`, `memberships`, `invites`, and active
`callParticipants`/`signals` for the server.

---

## Entity: `memberships`

Join table establishing a user's access to a server (FR-008, FR-034). Owner is also a
member.

| Field | Type | Notes |
|-------|------|-------|
| `serverId` | → servers | |
| `userId` | → users | |
| `joinedAt` | number | Timestamp. |

**Indexes**: `by_server`, `by_user`, `by_server_and_user` (uniqueness + fast authz check).

**Rules**: A user has at most one membership per server. Removal (FR-012) deletes the row,
after which authz checks fail for that user on that server. A removed user may rejoin via
a still-valid invite (FR-012a) — no ban record is kept.

---

## Entity: `invites`

A shareable token granting membership to one server (FR-007). Reusable; valid until the
server is deleted or the owner revokes it.

| Field | Type | Notes |
|-------|------|-------|
| `serverId` | → servers | |
| `token` | string | Unique, unguessable; used in the invite link. |
| `createdBy` | → users | Owner who generated it. |
| `revoked` | boolean | True once the owner revokes (blocks re-entry per FR-012a). |

**Indexes**: `by_token`, `by_server`.

**Rules**: Joining requires `revoked === false` and the server to exist (FR-008, FR-009).

---

## Entity: `channels`

A text or voice space within a server (FR-014–FR-016).

| Field | Type | Notes |
|-------|------|-------|
| `serverId` | → servers | |
| `name` | string | Required, non-empty. |
| `kind` | `"text" \| "voice"` | Determines whether it holds messages or hosts calls. |
| `isDefault` | boolean | True for the auto-created "general" text channel (FR-014). |

**Indexes**: `by_server`.

**Lifecycle**: The default "general" text channel is created with the server (FR-014).
Owner creates/renames/deletes channels (FR-016). Deleting a channel cascades to its
`messages` (FR-017) and ends any active call in it (`callParticipants`/`signals`).

---

## Entity: `messages`

A text message in a text channel (FR-018–FR-023).

| Field | Type | Notes |
|-------|------|-------|
| `channelId` | → channels | Text channel. |
| `authorId` | → users | Author (FR-020). |
| `content` | string | Required, non-empty. |
| `editedAt` | number \| null | Set on edit; presence of value marks "edited" (FR-022). |

**Indexes**: `by_channel` (ordered by `_creationTime` for chronological history + cursor
pagination, FR-023).

**Rules**: Only the author may edit/delete (FR-021). Delete is **hard delete** — the row
is removed and never rendered again, no placeholder (FR-021a). On an edit-vs-delete race,
delete wins (edge case): editing a non-existent message is a no-op.

---

## Entity: `directConversations`

A private 1:1 conversation between two users who share a server (FR-025, FR-026).

| Field | Type | Notes |
|-------|------|-------|
| `userA` | → users | Canonical-ordered pair member (e.g., smaller id first). |
| `userB` | → users | The other participant. |

**Indexes**: `by_pair` (on `userA`,`userB`) to find/create the unique conversation for a
pair.

**Rules**: A conversation may be created only if the two users share ≥1 server at creation
time (FR-026). Canonical ordering of the pair guarantees a single conversation per pair.

---

## Entity: `directMessages`

A message within a direct conversation (FR-027). Same author-edit/hard-delete semantics as
channel messages.

| Field | Type | Notes |
|-------|------|-------|
| `conversationId` | → directConversations | |
| `authorId` | → users | |
| `content` | string | Required, non-empty. |
| `editedAt` | number \| null | Marks edited (FR-027). |

**Indexes**: `by_conversation` (chronological + pagination).

**Rules**: Only the author edits/deletes; delete is hard delete.

---

## Entity: `callParticipants`

A user's live presence and media state in a call — either a voice channel call or a 1:1
direct call (FR-028–FR-033). Presence in this table *is* the call roster that the room UI
subscribes to.

| Field | Type | Notes |
|-------|------|-------|
| `scope` | `"channel" \| "dm"` | Which kind of call. |
| `channelId` | → channels \| null | Set when `scope === "channel"` (voice channel). |
| `conversationId` | → directConversations \| null | Set when `scope === "dm"`. |
| `userId` | → users | Participant. |
| `micEnabled` | boolean | Mic on/off (FR-030). |
| `cameraEnabled` | boolean | Camera on/off (FR-030). |
| `speaking` | boolean | Client-detected speaking state (FR-031), throttled updates. |
| `joinedAt` | number | For ordering / stale cleanup. |

**Indexes**: `by_channel`, `by_conversation`, `by_user`.

**Rules**: Joining creates the row; leaving deletes it (FR-028). The call is "active"
while ≥1 participant row exists. **Participant cap**: a join into a channel call that
already has 4 participants MUST be rejected (FR-033); a DM call is capped at 2. A user is
in at most one call at a time (assumption). Owner deleting the channel / removing the
member / server deletion removes the relevant rows and ends the call for those users
(edge cases).

---

## Entity: `signals`

Ephemeral WebRTC signaling messages between two peers in a call (research D5). Deleted
once consumed.

| Field | Type | Notes |
|-------|------|-------|
| `scope` | `"channel" \| "dm"` | Same call scoping as `callParticipants`. |
| `channelId` | → channels \| null | |
| `conversationId` | → directConversations \| null | |
| `fromUserId` | → users | Sender. |
| `toUserId` | → users | Intended recipient (subscribes to their signals). |
| `type` | `"offer" \| "answer" \| "ice"` | Signaling message kind. |
| `payload` | string | SDP or ICE candidate (serialized). |

**Indexes**: `by_recipient` (on `toUserId` + call scope) for the recipient's reactive
query.

**Rules**: A user may only create/read signals for a call they are an authorized
participant of (FR-034). Recipient deletes rows after applying them; stale rows are
expired by `_creationTime` when the call roster is next read (prevents unbounded growth).

---

## Entity: `presence`

Heartbeat-based online/offline tracking (research D7). One row per active session.

| Field | Type | Notes |
|-------|------|-------|
| `userId` | → users | |
| `sessionId` | string | Distinguishes multiple simultaneous sessions/tabs. |
| `lastSeen` | number | Refreshed by periodic heartbeat mutation. |

**Indexes**: `by_user`, `by_session`.

**Rules**: A user is **online** if any of their sessions has `lastSeen` within the online
window, which MUST be ≤10s to satisfy SC-003 (offline reflected within 10s); the
heartbeat interval is set well under the window to avoid flapping. Handles the
multi-session edge case (online until the last session goes stale). Reactive queries over
this table drive member-list online indicators (FR-005, FR-010, SC-003).

---

## Entity: `typing`

Ephemeral typing indicators (research D8). One row per (target, user) refreshed while
composing.

| Field | Type | Notes |
|-------|------|-------|
| `scope` | `"channel" \| "dm"` | |
| `channelId` | → channels \| null | |
| `conversationId` | → directConversations \| null | |
| `userId` | → users | |
| `updatedAt` | number | Refreshed on keystroke activity. |

**Indexes**: `by_channel`, `by_conversation`.

**Rules**: A user is "typing" if `updatedAt` is within the last few seconds (FR-024).
Stale rows ignored and lazily removed.

---

## Relationship overview

```text
users ──owns──> servers ──has──> channels ──has──> messages
  │                │                 │
  │                ├──has──> memberships <──belongs── users
  │                └──has──> invites
  │
  ├──pair──> directConversations ──has──> directMessages
  │
  ├──joins──> callParticipants ──(channel voice call | dm call)
  ├──exchanges──> signals ──(peer ↔ peer, per call)
  ├──heartbeats──> presence  (→ derives online/offline)
  └──refreshes──> typing     (→ derives typing indicators)
```

## Validation & authorization rules (cross-cutting)

- Every query/mutation resolves the caller via Convex Auth and maps to a `users` row;
  unauthenticated calls are rejected (FR-034).
- **Membership gate**: reading/posting in a server's channels, or reading its member list,
  requires an active `memberships` row for (caller, server) (FR-015, FR-018, FR-034).
- **Owner gate**: create/rename/delete channel, rename server, remove member, delete
  server, generate/revoke invite require `server.ownerId === caller` (FR-013, FR-016).
- **Authorship gate**: edit/delete a message or direct message requires
  `message.authorId === caller` (FR-021, FR-027).
- **DM gate**: creating a `directConversations` row requires the two users to share ≥1
  server at creation time (FR-026).
- **Call cap gate**: joining enforces ≤4 (channel) / ≤2 (DM) participants (FR-033).
- Non-empty validation on `displayName`, `servers.name`, `channels.name`, message
  `content`.
