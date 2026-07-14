# Quickstart & Validation Guide

**Feature**: 001-realtime-chat-video | **Date**: 2026-07-14

This guide shows how to run the app and validate each user story end to end. It is a
run/validation guide — implementation details (function bodies, schema code, tests) live
in `tasks.md` and the code itself. See [data-model.md](./data-model.md) and
[contracts/api.md](./contracts/api.md) for the schema and function surface referenced
below.

## Prerequisites

- Node.js LTS and a package manager (npm/pnpm).
- A Convex account/deployment (`npx convex dev` provisions a dev deployment).
- Two browsers or two profiles/incognito windows for real-time and call testing.
- For call testing across restrictive networks: a TURN server + credentials (research
  D6). STUN-only is fine on a permissive/local network.

## Setup

```bash
npm install
npx convex dev        # provisions dev deployment, pushes schema + functions, watches
npm run dev           # starts the Vite SPA
```

Environment (never committed — `.env.local`, gitignored):

- `VITE_CONVEX_URL` — Convex deployment URL (written by `convex dev`).
- TURN credentials / ICE config for production call connectivity (research D6).

## Automated checks

```bash
npm run test          # Vitest unit tests (business logic)
npm run test:convex   # convex-test: function behavior + authorization gates
npm run lint          # TypeScript strict + lint
```

The automated suite MUST include, at minimum (Constitution V smoke tests):

- **Message smoke test**: send → appears via `messages.list`; edit → `edited` true;
  delete → gone (hard delete).
- **Call smoke test (server-side scope)**: `calls.join` → `calls.roster` shows the
  participant; `signaling.send`/`signaling.inbox`/`signaling.consume` round-trip;
  `calls.leave` → participant removed. **Real media (camera/mic/video tiles) is verified
  manually below — not automated** (research D10).
- **Authorization negatives**: non-owner blocked from server/channel management;
  non-member blocked from reading/posting; cross-server DM blocked; editing another
  user's message blocked.

## Manual validation by user story

Each maps to a spec user story and its acceptance scenarios. "Live/no refresh" means the
second window updates without reloading (Constitution II).

### US1 — Accounts, sign-in, presence (P1)
1. Sign up in window A (display name + avatar); sign out and back in — profile persists.
2. Sign up as a different user in window B.
3. In a shared server, confirm A shows **online** in B's member list; close A →
   B shows A **offline** within ~10s (SC-003). Open A in two tabs → stays online until
   both close.

### US2 — Create servers, invite, join (P1)
1. In A, create a server → it appears with a default **general** channel (US4/FR-014).
2. Generate an invite link; open it in B → B joins and sees channels.
3. B appears in the member list with correct online status (FR-010).
4. Try a revoked/garbage token → join fails with a clear message (FR-009).

### US3 — Real-time messaging (P1)
1. A and B open the same text channel. A sends a message → appears in B within ~1s, no
   refresh (SC-002).
2. Message shows author name, avatar, timestamp, content (FR-020).
3. A edits its message → B sees update marked **edited** (FR-022); A deletes → gone for
   both, no placeholder (FR-021a).
4. B cannot edit/delete A's message (FR-021).
5. Scroll up → older history loads in order (FR-023).
6. While A types, B sees a typing indicator (FR-024).

### US4 — Channel management (P2)
1. As owner, create a text and a voice channel; rename one → all members see changes.
2. Delete a channel containing messages → channel and its messages gone for all
   (FR-017).
3. Non-owner cannot create/rename/delete (FR-016).

### US5 — Server & member management (P2)
1. Owner renames the server → all members see the new name (FR-011).
2. Owner removes B → B loses access to channels/messages (FR-012). B can rejoin via a
   still-valid link (FR-012a); revoke the link → rejoin blocked.
3. Owner deletes the server → it disappears for all members; its channels/messages gone
   (FR-013a).

### US6 — Direct messages (P2)
1. From A and B (sharing a server), start a DM → real-time send both ways (FR-025).
2. Edit/delete own DM → reflected for the other, edits marked (FR-027).
3. A user sharing no server cannot start a DM (FR-026).

### US7 — Voice/video calls in a voice channel (P2)
1. A and B join the same voice channel → each sees the other's video and hears audio
   (permissive network / STUN, or TURN if needed).
2. Toggle mic/camera → the other sees muted / video-off state (FR-030).
3. Speak → the other sees a speaking indicator (FR-031).
4. Add a 3rd and 4th participant → all see each other (FR-029). A 5th join is rejected
   (`CallFull`, FR-033).
5. Leave → others see the departure (FR-028).

### US8 — 1:1 video call from a DM (P3)
1. From an open DM, A starts a video call → B is prompted and joins (FR-032).
2. Both see each other's video; toggle mic/camera works.
3. Either leaves → the call ends for both.

## Expected outcomes (traceability)

| Check | Success criterion |
|-------|-------------------|
| Message appears in the other window | SC-002 (~1s) |
| Presence flips on disconnect | SC-003 (~10s) |
| Invite → join succeeds | SC-004 (≥95%) |
| 4-participant call stays stable | SC-005 |
| Edit/delete reflected & marked | SC-006 (~1s) |
| Unauthorized actions blocked | SC-008 (100%) |

## Notes

- If a call connects on localhost but not across networks, the missing piece is almost
  always **TURN** — verify ICE config (research D6), not the signaling path.
- Signaling rows should not accumulate: confirm `signaling.consume` deletes applied
  signals and stale rows expire (research D5).
