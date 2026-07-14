# Phase 0 Research: Real-Time Chat and Video Calling Application

**Feature**: 001-realtime-chat-video | **Date**: 2026-07-14

This document resolves the open technical decisions for the plan. The two headline
choices (reactive backend = Convex; video = peer-to-peer WebRTC mesh) were made by the
product owner; the entries below record the rationale and resolve the remaining unknowns
they imply.

---

## D1. Reactive backend and data layer — Convex

**Decision**: Use Convex as the database, serverless function layer, and real-time
subscription engine.

**Rationale**: The constitution requires reactive subscriptions with no polling
(II), end-to-end type safety with DB access aligned to a typed schema (III), and
authorization on every backend operation (IV). Convex satisfies all three directly:
queries are reactive by default (subscribed React components re-render on data change),
types are generated from `convex/schema.ts` so client and server share one typed model,
and every function receives an auth context in which membership can be enforced. It
removes the need for a custom server, a websocket layer, and an ORM — the smallest
solution that meets the spec (I).

**Alternatives considered**: Supabase (Postgres + Realtime) — solid, but real-time is
per-channel/table subscription wiring and types are code-generated rather than intrinsic;
more manual for the pervasive live views this app needs. Custom Node + Socket.io +
Prisma — maximum control but the most infrastructure and hand-rolled real-time plumbing,
in tension with Simplicity First.

---

## D2. Frontend framework — Vite + React SPA

**Decision**: Single-page React 18 app built with Vite, TypeScript strict mode.

**Rationale**: The product has no SSR/SEO requirement — it is an authenticated
real-time app. Convex is the backend, so no Next.js server layer is needed. A Vite SPA
is the simplest thing that runs (I) and integrates with Convex's React client and
subscription hooks. TypeScript strict satisfies III.

**Alternatives considered**: Next.js — viable and Convex-compatible, but adds an SSR/
server runtime the app does not use. Recorded as an assumption; can migrate later if a
marketing/SEO surface is added.

---

## D3. Authentication — Convex Auth (password provider)

**Decision**: Use Convex Auth with the email/password provider for sign-up and sign-in.

**Rationale**: The spec assumes standard credential-based auth (email + password) and
no federated login for v1. Convex Auth is built into the chosen backend, keeps the app
self-contained (no third-party auth service or secrets to broker), and its auth context
is exactly what FR-034 authorization checks consume. Password provider covers signup,
login, and session lifecycle needed by FR-001–FR-002.

**Alternatives considered**: Clerk — richer UI and account management, integrates with
Convex, but adds an external dependency and keys for functionality v1 does not require.
Held as the fallback if built-in password flows prove insufficient.

---

## D4. Voice/video transport — WebRTC mesh (user-selected)

**Decision**: Peer-to-peer WebRTC in a full mesh: each participant holds a direct
`RTCPeerConnection` to every other participant. No media server (SFU).

**Rationale**: Product-owner selection. For the spec's target of up to 4 participants,
mesh avoids operating an SFU entirely (Simplicity First). Each client publishes its
audio/video once per peer; at 4 participants that is 3 outbound streams per client — a
known, bounded cost, acceptable at this cap.

**Bound**: Mesh cost grows N×N; do not exceed 4 participants (enforced per FR-033). If
larger rooms are ever required, revisit with an SFU (e.g., LiveKit/mediasoup) — out of
scope for v1.

**Alternatives considered**: SFU (LiveKit) — scales past mesh and provides speaking/mute
plumbing, but adds infrastructure the owner chose to avoid at this scale. Managed SDK
(Daily/Agora) — fastest but vendor-hosted media and usage cost.

---

## D5. WebRTC signaling channel — Convex tables

**Decision**: Exchange SDP offers/answers and ICE candidates as rows in a Convex
`signals` table. The intended recipient subscribes with a reactive query filtered to
signals addressed to them; each row is deleted once consumed so the table does not grow
unbounded.

**Rationale**: Signaling needs a low-latency, authenticated, real-time message path
between peers — which Convex already provides. Reusing it means no separate signaling
server or websocket service (Simplicity First), and signaling messages inherit the same
membership authorization as everything else (a user may only signal peers in a call they
are permitted to join). Ordering is not critical for ICE; SDP offer/answer handshake is
naturally serialized per peer pair.

**Cleanup**: Consumed signal rows are deleted by the recipient; stale rows (participant
left before handshake) are expired by timestamp on the next call query. This keeps the
table small.

**Alternatives considered**: A dedicated WebSocket signaling server — standard but adds
a service to run and secure. A public signaling SaaS — unnecessary given Convex.

---

## D6. NAT traversal — STUN always, TURN for reliability

**Decision**: Configure every `RTCPeerConnection` with a STUN server (public, e.g.
Google STUN, for local candidate discovery) and a TURN server (relay) for peers behind
symmetric NAT or restrictive firewalls. TURN credentials are supplied via environment
config, never committed.

**Rationale**: This is the connectivity gap that otherwise "works in the demo, fails for
real users." STUN alone lets many peers connect directly, but a meaningful fraction of
real networks (symmetric NAT, corporate firewalls) cannot traverse without a TURN relay.
Treating TURN as a first-class dependency prevents silent, network-dependent call
failures (supports SC-005 stability).

**Implementation notes**:
- Dev/local: STUN-only is acceptable; calls between machines on the same/permissive
  network will connect.
- Production: a hosted TURN server (self-run coturn, or a managed TURN provider) with
  credentials injected at runtime. Credentials are secrets (Constitution IV) — env only.
- The ICE server list is provided to the client at call start; short-lived TURN
  credentials are preferred over static ones.

**Alternatives considered**: STUN-only (rejected — unreliable across real networks);
embedding static TURN credentials in the client (rejected — secret exposure).

---

## D7. Presence (online/offline) — heartbeat rows

**Decision**: Represent presence with a per-user (per-session) heartbeat: the client
periodically writes a `lastSeen` timestamp via a Convex mutation; a user is "online" if
any of their sessions has a recent heartbeat. Presence is read through reactive queries
so member lists update live.

**Rationale**: The spec requires automatic presence derived from active connections,
visible to others within ~10s (SC-003), and correct across multiple simultaneous
sessions (edge case: two tabs → stays online until the last disconnects). A heartbeat +
recency window models this simply and needs no external presence service. Multiple
sessions are handled by keying heartbeats per session and treating the user as online if
any session is fresh.

**Parameters**: Online (staleness) window MUST be ≤10s to satisfy SC-003 (offline
reflected within 10s). Heartbeat interval is set well under the window (e.g., ~3s) so a
single missed beat does not flap. Final values tuned during implementation within the
≤10s bound.

**Alternatives considered**: A Convex presence component/library (viable; may adopt to
reduce custom code). Connection-lifecycle-only presence (rejected — harder to reason
about across tabs and reconnects).

---

## D8. Typing indicators — ephemeral recency rows

**Decision**: When a member is composing, the client writes/refreshes a typing record
keyed by channel (or conversation) + user with a timestamp. Viewers read active typers
via a reactive query filtered to records updated within the last few seconds; stale
records are ignored and lazily cleaned.

**Rationale**: Typing is transient and does not need durable storage. A short-lived
recency record reuses the reactive query path (no polling) and self-expires without a
background job. Satisfies FR-024.

**Alternatives considered**: Broadcasting typing over a separate ephemeral channel
(unnecessary — Convex reactivity suffices). Persisting typing history (pointless).

---

## D9. Message history pagination

**Decision**: Load a recent page of messages per channel/conversation and fetch older
pages on demand using Convex's built-in cursor pagination, ordered chronologically.

**Rationale**: FR-023 requires on-demand history loading in order. Convex paginated
queries are reactive (new messages still stream into the live page) and typed, matching
II and III. Page size tuned for a responsive first paint.

**Alternatives considered**: Loading all messages (rejected — unbounded). Offset
pagination (rejected — cursors are correct under concurrent inserts).

---

## D10. Testing strategy

**Decision**:
- **Backend logic & authorization** — `convex-test` harness exercises queries/mutations,
  including negative authorization cases (non-owner cannot manage; non-member cannot
  read/post; cross-server DM blocked). This is where most correctness lives.
- **Business logic** — Vitest unit tests for pure helpers (e.g., invite validity,
  speaking-state derivation) kept separate from React components (Constitution V).
- **Message smoke test (automated)** — end-to-end through Convex: send → appears in
  query; edit → marked; delete → gone.
- **Call smoke test (scoped)** — automated server-side portion: join → participant/room-
  state row created; signaling offer/answer/ICE rows exchanged and cleaned up; leave →
  participant removed and peers see departure. **Actual media (camera/mic/video tiles)
  is verified via a documented 2-browser manual procedure** in quickstart — a real
  WebRTC media session cannot be automated cheaply and the plan does not pretend to.

**Rationale**: Directly satisfies Constitution V's mandate for smoke tests on "sending
messages and joining calls" while being honest about what WebRTC media allows to be
automated.

---

## Resolved unknowns summary

| Unknown (from Technical Context) | Resolution |
|----------------------------------|-----------|
| Reactive backend / data layer | Convex (D1) |
| Frontend framework | Vite + React SPA (D2) |
| Auth method | Convex Auth password provider (D3) |
| Video transport | WebRTC mesh, ≤4 (D4) |
| Signaling channel | Convex `signals` table (D5) |
| NAT traversal | STUN + TURN, credentials via env (D6) |
| Presence model | Heartbeat + recency window (D7) |
| Typing indicators | Ephemeral recency rows (D8) |
| History loading | Convex cursor pagination (D9) |
| Testing approach | convex-test + Vitest; call media manual (D10) |

No unresolved NEEDS CLARIFICATION items remain.
