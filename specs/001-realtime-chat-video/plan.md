# Implementation Plan: Real-Time Chat and Video Calling Application

**Branch**: `001-realtime-chat-video` | **Date**: 2026-07-14 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/001-realtime-chat-video/spec.md`

## Summary

A Discord-style application for real-time text chat, servers/channels, direct messages,
and 2–4 participant voice/video calls. The reactive backend (Convex) holds the typed
data model and drives every live view through query subscriptions — messages, presence,
member lists, typing indicators, and call room state update automatically with no
polling. Voice/video uses peer-to-peer WebRTC in a mesh topology (bounded by the spec's
4-participant target), with Convex tables acting as the signaling channel (SDP/ICE
exchange). The frontend is a Vite + React single-page app in TypeScript strict mode.

## Technical Context

**Language/Version**: TypeScript 5.x (strict mode) on both client and Convex backend.

**Primary Dependencies**: Convex (reactive database + serverless functions + auth),
React 18 + Vite (SPA), Convex Auth (password provider) for email/password sign-in, and
the browser WebRTC API for peer-to-peer media. No custom application server.

**Storage**: Convex document database with a typed schema (`convex/schema.ts`). All
persistent entities (users, servers, memberships, invites, channels, messages, direct
conversations/messages, call participants, signaling rows, presence, typing) live here.

**Testing**: `convex-test` (or Convex's function testing harness) for backend query/
mutation logic and authorization rules; Vitest for isolated business logic; a scripted
2-browser manual procedure for real WebRTC media verification (see quickstart).

**Target Platform**: Modern evergreen desktop browsers (Chromium, Firefox, Safari) with
WebRTC and getUserMedia support. Native mobile is out of scope for v1.

**Project Type**: Web application (SPA client + reactive serverless backend).

**Performance Goals**: Message and edit/delete propagation to other viewers within ~1s
(SC-002, SC-006); presence changes reflected within ~10s (SC-003); stable 4-participant
calls (SC-005). These are met by Convex subscription latency and direct P2P media.

**Constraints**:
- Real-time views MUST derive from Convex reactive queries — no polling or manual
  refresh (Constitution II).
- Every Convex query/mutation MUST verify authentication and membership authorization
  before returning or mutating data (Constitution IV).
- WebRTC mesh scales as N×N connections; bounded to ≤4 participants per the spec.
- **NAT traversal**: WebRTC requires STUN for candidate discovery and, for peers behind
  symmetric NAT / restrictive firewalls, a TURN relay. Without TURN, some calls connect
  and others silently fail. STUN/TURN is a real dependency (see research.md).

**Scale/Scope**: Small-to-moderate — on the order of hundreds of users, dozens of
servers, a handful of channels per server, and calls capped at 4 participants. Not
designed for large-scale broadcast.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

Constitution v1.0.0 (`.specify/memory/constitution.md`).

| # | Principle | Assessment |
|---|-----------|------------|
| I | Simplicity First | **PASS** — Reactive BaaS (Convex) + SPA + P2P mesh avoids a custom server, an SFU, and a separate signaling service. Convex doubles as the signaling channel. Smallest infrastructure that satisfies the spec. |
| II | Real-Time Correctness | **PASS** — All live views (messages, presence, members, typing, call room state, signaling) come from Convex reactive query subscriptions. No polling or manual refresh anywhere. |
| III | End-to-End Type Safety | **PASS** — TypeScript strict on client and backend; Convex generates types from `schema.ts`, so DB access is aligned with the typed schema end to end. |
| IV | Security Basics | **PASS** — Every Convex function verifies `ctx.auth` identity and re-checks server/channel/conversation membership before reading or mutating (FR-034). Secrets (deployment URL, TURN credentials) live in gitignored env files. |
| V | Incremental Delivery & Testing | **PASS** — Work maps to the spec's prioritized user stories, each leaving the app runnable. Message and DM flows get automated smoke tests via the Convex test harness; call join/leave/signaling/room-state is smoke-tested server-side, with media verified via a documented 2-browser manual procedure. Business logic in Convex functions is separated from React UI. |

**Result (pre-research gate)**: PASS. No violations requiring justification. The mesh
topology is a deliberate, bounded tradeoff the user selected (avoids an SFU dependency —
favorable to Simplicity First); its only ceiling is N×N connections at 4 peers, tracked
below.

**Re-evaluation (post-Phase 1 design)**: PASS. The design reinforces every principle and
introduces no new violations:
- II — All UI-driving reads in [contracts/api.md](./contracts/api.md) are `query`
  (reactive) functions; signaling itself uses reactive `signaling.inbox`. No polling.
- III — [data-model.md](./data-model.md) is a single typed Convex schema; contract
  args/returns are typed end to end.
- IV — Every non-`public` contract entry names an explicit auth + authz gate
  (`assertMember` / `assertOwner` / `assertAuthor` / participant), satisfying FR-034;
  TURN credentials and deployment URL are env-only.
- I & V — One typed backend + SPA, no extra services; smoke tests (messages + call
  join/leave/signaling) are specified in [quickstart.md](./quickstart.md), with WebRTC
  media honestly scoped to manual 2-browser verification.

## Project Structure

### Documentation (this feature)

```text
specs/001-realtime-chat-video/
├── plan.md              # This file
├── research.md          # Phase 0 output
├── data-model.md        # Phase 1 output
├── quickstart.md        # Phase 1 output
├── contracts/           # Phase 1 output (Convex function API contract)
│   └── api.md           # Consolidated Convex function surface (all domains)
├── checklists/
│   └── requirements.md
└── tasks.md             # Phase 2 output (/speckit-tasks — NOT created here)
```

### Source Code (repository root)

```text
convex/                      # Reactive backend (typed schema + serverless functions)
├── schema.ts                # Typed data model — single source of truth for DB types
├── auth.ts                  # Convex Auth configuration (password provider)
├── auth.config.ts
├── users.ts                 # User profile queries/mutations (display name, avatar)
├── servers.ts               # Server create/rename/delete + ownership
├── members.ts               # Membership, invites (generate/revoke/join), remove member
├── channels.ts              # Text/voice channel CRUD (owner-gated), default "general"
├── messages.ts              # Channel message send/edit/delete + paginated history
├── directMessages.ts        # DM conversations + messages
├── calls.ts                 # Call participant join/leave + mic/camera/speaking state
├── signaling.ts             # WebRTC SDP/ICE signaling rows (create + consume/cleanup)
├── presence.ts              # Online/offline via heartbeat
├── typing.ts                # Ephemeral typing indicators
├── lib/
│   └── authz.ts             # Shared auth/authorization helpers (assertMember, etc.)
└── _generated/              # Convex-generated types & API (not hand-edited)

src/                         # Vite + React SPA (TypeScript strict)
├── main.tsx
├── App.tsx
├── lib/
│   ├── convex.ts            # Convex client provider
│   └── webrtc/              # Mesh peer-connection manager, media, speaking detection
├── features/
│   ├── auth/                # Sign up / sign in / profile
│   ├── servers/             # Server list, create, settings, invites, members
│   ├── channels/            # Channel list + management
│   ├── messages/            # Channel message view, composer, typing indicator
│   ├── dm/                  # Direct conversations
│   └── call/                # Call room UI, participant tiles, mic/camera controls
└── components/              # Shared UI primitives

tests/
├── convex/                  # Backend function + authorization tests (convex-test)
└── unit/                    # Isolated business-logic tests (Vitest)
```

**Structure Decision**: Web application. Two top-level source roots: `convex/` (the
reactive backend and typed schema — the system's real-time engine and authorization
boundary) and `src/` (the React SPA). There is intentionally no separate backend server
or signaling service — Convex provides data, real-time subscriptions, auth, and WebRTC
signaling. Backend logic is organized one file per domain area so authorization lives
next to the data it guards; shared authz helpers are centralized in `convex/lib/authz.ts`
to keep FR-034 enforcement consistent.

## Complexity Tracking

> Only bounded tradeoffs are noted; there are no Constitution violations to justify.

| Item | Why accepted | Bound / mitigation |
|------|-------------|--------------------|
| WebRTC mesh (N×N peer connections) | User-selected; avoids standing up an SFU (Simplicity First) | Spec caps calls at 4 participants; the plan enforces the cap (FR-033). Revisit with an SFU only if participant limits grow. |
| TURN relay dependency | Required for reliable connectivity across restrictive NATs | Documented in research.md; credentials via env (never committed). STUN-only acceptable for local/dev. |
