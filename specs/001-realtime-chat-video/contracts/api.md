# API Contract: Convex Function Surface

**Feature**: 001-realtime-chat-video | **Date**: 2026-07-14

For this project the "API" is the set of Convex functions the React client calls. This
single document is the full contract, grouped by domain.

Each entry lists:

- **Kind** — `query` (reactive read; the UI subscribes and auto-updates), `mutation`
  (transactional write), or `action` (side-effecting, e.g. issuing TURN credentials).
- **Args / Returns** — typed inputs and outputs (Convex validators).
- **Auth** — every function requires an authenticated caller unless marked `public`.
- **Authz** — the membership/owner/authorship gate enforced before any effect (FR-034).
- **Errors** — defined failure responses.

**Conventions (apply to every function):**

- Unauthenticated calls to non-`public` functions are rejected (`Unauthenticated`).
- Authorization is checked via `convex/lib/authz.ts` helpers (`getCaller`,
  `assertMember`, `assertOwner`, `assertAuthor`) server-side — never trusted from the
  client.
- Reads that power live views are `query` functions so subscriptions replace polling
  (Constitution II). No client polling loops.
- Deletes are hard deletes — rows removed, no placeholder (FR-021a).

| Domain | Spec refs |
|--------|-----------|
| Auth & Users | FR-001–FR-005 |
| Servers, Invites & Membership | FR-006–FR-013a |
| Channels | FR-014–FR-017 |
| Channel Messages, History & Typing | FR-018–FR-024 |
| Direct Messages | FR-025–FR-027 |
| Calls, Participant State & Signaling | FR-028–FR-033 |
| Presence & Typing | FR-005, FR-010, FR-024 |

---

## Auth & Users (FR-001–FR-005)

Authentication (register/login/logout/session) is provided by Convex Auth's password
provider and not re-specified here. On first successful auth a `users` row is linked.

### `users.ensureProfile` — mutation
Create or return the caller's profile after authentication (FR-001).
- **Args**: `{ displayName?: string }` (used on first creation)
- **Returns**: `{ userId, displayName, avatarUrl }`
- **Auth**: required. **Authz**: own profile only.
- **Errors**: `Unauthenticated`; `InvalidDisplayName` (empty on first creation).

### `users.updateProfile` — mutation
Update caller's display name and/or avatar (FR-004).
- **Args**: `{ displayName?: string, avatarUrl?: string | null }`
- **Returns**: updated profile.
- **Auth**: required. **Authz**: own profile only.
- **Errors**: `Unauthenticated`; `InvalidDisplayName`.

### `users.me` — query (reactive)
Caller's own profile.
- **Args**: `{}` → `{ userId, displayName, avatarUrl, email } | null`
- **Auth**: required.

### `users.get` — query (reactive)
Public profile of a user the caller can see.
- **Args**: `{ userId }` → `{ userId, displayName, avatarUrl, online }` (`online` derived
  from `presence`, FR-005).
- **Auth**: required. **Authz**: caller must share a server or DM with `userId`.
- **Errors**: `NotVisible`.

---

## Servers, Invites & Membership (FR-006–FR-013a)

### `servers.create` — mutation
Create a server; caller becomes owner; auto-create default "general" text channel
(FR-006, FR-014).
- **Args**: `{ name, imageUrl?: string | null }`
- **Returns**: `{ serverId, defaultChannelId }`
- **Auth**: required. **Errors**: `InvalidName` (empty).

### `servers.rename` — mutation (FR-011)
- **Args**: `{ serverId, name }` → `{ ok: true }`
- **Authz**: `assertOwner`. **Errors**: `NotOwner`, `InvalidName`.

### `servers.remove` — mutation
Delete a server; cascade channels, messages, memberships, invites, active call rows
(FR-013a).
- **Args**: `{ serverId }` → `{ ok: true }`
- **Authz**: `assertOwner`. **Errors**: `NotOwner`.

### `servers.listMine` — query (reactive)
Servers the caller belongs to.
- **Args**: `{}` → `Array<{ serverId, name, imageUrl, isOwner }>`
- **Auth**: required.

### `servers.members` — query (reactive)
Member list with live online status (FR-010).
- **Args**: `{ serverId }` → `Array<{ userId, displayName, avatarUrl, online, isOwner }>`
- **Authz**: `assertMember`. **Errors**: `NotMember`.

### `members.createInvite` — mutation (FR-007)
- **Args**: `{ serverId }` → `{ token }`
- **Authz**: `assertOwner`. **Errors**: `NotOwner`.

### `members.revokeInvite` — mutation (FR-012a)
- **Args**: `{ inviteId }` → `{ ok: true }`
- **Authz**: `assertOwner`. **Errors**: `NotOwner`.

### `members.join` — mutation
Join a server via invite token; creates membership if the token is valid and not revoked
(FR-008, FR-009, FR-012a).
- **Args**: `{ token }` → `{ serverId }`
- **Auth**: required. **Errors**: `InvalidInvite` (unknown/revoked/server deleted).
- **Note**: idempotent — rejoining when already a member is a no-op success.

### `members.remove` — mutation
Owner removes a member; deletes membership and any active call rows for that user in the
server (FR-012).
- **Args**: `{ serverId, userId }` → `{ ok: true }`
- **Authz**: `assertOwner`. **Errors**: `NotOwner`, `CannotRemoveOwner`.

### `members.invitePreview` — query
Resolve a token to server name for the join screen.
- **Args**: `{ token }` → `{ serverId, serverName } | { invalid: true }`
- **Auth**: required.

---

## Channels (FR-014–FR-017)

### `channels.list` — query (reactive)
- **Args**: `{ serverId }` → `Array<{ channelId, name, kind, isDefault }>`
- **Authz**: `assertMember`. **Errors**: `NotMember`.

### `channels.create` — mutation (FR-016)
- **Args**: `{ serverId, name, kind: "text" | "voice" }` → `{ channelId }`
- **Authz**: `assertOwner`. **Errors**: `NotOwner`, `InvalidName`.

### `channels.rename` — mutation (FR-016)
- **Args**: `{ channelId, name }` → `{ ok: true }`
- **Authz**: `assertOwner`. **Errors**: `NotOwner`, `InvalidName`.

### `channels.remove` — mutation
Delete channel; cascade messages; end any active call in it (FR-016, FR-017).
- **Args**: `{ channelId }` → `{ ok: true }`
- **Authz**: `assertOwner`. **Errors**: `NotOwner`, `CannotDeleteLastChannel?` (see note).
- **Note**: deleting the default channel is permitted; the "general" default is only
  guaranteed at creation.

---

## Channel Messages, History & Typing (FR-018–FR-024)

### `messages.list` — query (reactive, paginated)
Recent messages plus on-demand older pages, chronological (FR-023). New messages stream
into the live page (FR-019).
- **Args**: `{ channelId, paginationOpts }`
- **Returns**: page of `{ messageId, authorId, authorName, authorAvatar, content,
  createdAt, edited: boolean }` (FR-020, FR-022) + cursor.
- **Authz**: `assertMember` (of the channel's server). **Errors**: `NotMember`.

### `messages.send` — mutation (FR-018)
- **Args**: `{ channelId, content }` → `{ messageId }`
- **Authz**: `assertMember`. **Errors**: `NotMember`, `EmptyContent`.

### `messages.edit` — mutation (FR-021, FR-022)
- **Args**: `{ messageId, content }` → `{ ok: true }`
- **Authz**: `assertAuthor`. **Errors**: `NotAuthor`, `EmptyContent`, `NotFound`
  (deleted → no-op per edge case, delete wins).

### `messages.remove` — mutation (FR-021, FR-021a)
Hard delete.
- **Args**: `{ messageId }` → `{ ok: true }`
- **Authz**: `assertAuthor`. **Errors**: `NotAuthor`.

Typing indicators for channels are covered under **Presence & Typing** below (FR-024).

---

## Direct Messages (FR-025–FR-027)

### `dm.startConversation` — mutation
Create (or return existing) 1:1 conversation; requires the two users to share ≥1 server
(FR-025, FR-026).
- **Args**: `{ otherUserId }` → `{ conversationId }`
- **Auth**: required. **Authz**: caller and `otherUserId` must share a server.
- **Errors**: `NoSharedServer`.

### `dm.listConversations` — query (reactive)
- **Args**: `{}` → `Array<{ conversationId, otherUser: { userId, displayName, avatarUrl,
  online } }>`
- **Auth**: required.

### `dm.messages` — query (reactive, paginated) (FR-027)
- **Args**: `{ conversationId, paginationOpts }` → page of DM messages (same shape as
  channel messages) + cursor.
- **Authz**: caller must be a participant. **Errors**: `NotParticipant`.

### `dm.send` — mutation (FR-027)
- **Args**: `{ conversationId, content }` → `{ messageId }`
- **Authz**: participant. **Errors**: `NotParticipant`, `EmptyContent`.

### `dm.edit` / `dm.remove` — mutation (FR-027)
Author-only edit / hard delete, same semantics as channel messages.
- **Args**: `{ messageId, content? }` → `{ ok: true }`
- **Authz**: `assertAuthor`. **Errors**: `NotAuthor`, `EmptyContent`.

---

## Calls, Participant State & Signaling (FR-028–FR-033)

Calls are modeled by `callParticipants` rows; the room UI subscribes to the roster.
Signaling (SDP/ICE) flows through `signals` rows (research D5). WebRTC media is P2P and
never touches Convex.

### `calls.join` — mutation (FR-028, FR-033)
Join a voice channel call or a DM call; creates a participant row; enforces the cap.
- **Args**: `{ scope: "channel" | "dm", channelId?, conversationId?, micEnabled,
  cameraEnabled }` → `{ participantId, iceServers }`
- **Authz**: `assertMember` (channel) or participant (dm).
- **Errors**: `NotMember` / `NotParticipant`; `CallFull` (>4 channel, >2 dm, FR-033);
  `AlreadyInCall` (one call at a time).
- **Note**: `iceServers` includes STUN and short-lived TURN credentials (research D6).

### `calls.leave` — mutation (FR-028)
Remove the caller's participant row; peers observe departure via the reactive roster.
- **Args**: `{ participantId }` → `{ ok: true }`
- **Authz**: own participant row only.

### `calls.setMediaState` — mutation (FR-030, FR-031)
Update mic/camera/speaking (speaking throttled client-side).
- **Args**: `{ participantId, micEnabled?, cameraEnabled?, speaking? }` → `{ ok: true }`
- **Authz**: own participant row only.

### `calls.roster` — query (reactive) (FR-029, FR-031)
Live participants and their states; drives tiles and speaking/mute indicators.
- **Args**: `{ scope, channelId?, conversationId? }`
- **Returns**: `Array<{ participantId, userId, displayName, avatarUrl, micEnabled,
  cameraEnabled, speaking }>`
- **Authz**: `assertMember` / participant.

### `signaling.send` — mutation (research D5)
Post an offer/answer/ICE to a specific peer in the same call.
- **Args**: `{ scope, channelId?, conversationId?, toUserId, type: "offer" | "answer" |
  "ice", payload }` → `{ signalId }`
- **Authz**: both caller and `toUserId` must be participants of the same call.
- **Errors**: `NotParticipant`.

### `signaling.inbox` — query (reactive)
Signals addressed to the caller for a call (recipient subscribes).
- **Args**: `{ scope, channelId?, conversationId? }`
- **Returns**: `Array<{ signalId, fromUserId, type, payload }>`
- **Authz**: caller must be a participant.

### `signaling.consume` — mutation
Delete signals after applying them (keeps `signals` table small, research D5).
- **Args**: `{ signalIds: Id<"signals">[] }` → `{ ok: true }`
- **Authz**: recipient only.

---

## Presence & Typing (FR-005, FR-010, FR-024)

### `presence.heartbeat` — mutation (research D7)
Refresh the caller's session `lastSeen`; called periodically by the client.
- **Args**: `{ sessionId }` → `{ ok: true }`
- **Auth**: required.

### `presence.disconnect` — mutation
Mark a session offline immediately (best-effort on tab close).
- **Args**: `{ sessionId }` → `{ ok: true }`
- **Auth**: required.

> Online status is exposed through `users.get`, `servers.members`, and
> `dm.listConversations` (derived from fresh `presence` rows) — no separate presence
> query is required by the UI.

### `typing.ping` — mutation (FR-024)
Refresh the caller's typing record for a channel/conversation while composing.
- **Args**: `{ scope, channelId?, conversationId? }` → `{ ok: true }`
- **Authz**: `assertMember` / participant.

### `typing.active` — query (reactive) (FR-024)
Users currently typing in a channel/conversation (records fresh within a few seconds).
- **Args**: `{ scope, channelId?, conversationId? }`
- **Returns**: `Array<{ userId, displayName }>` (excludes the caller).
- **Authz**: `assertMember` / participant.
