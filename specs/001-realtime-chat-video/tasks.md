---

description: "Task list for Real-Time Chat and Video Calling Application"
---

# Tasks: Real-Time Chat and Video Calling Application

**Input**: Design documents from `specs/001-realtime-chat-video/`

**Prerequisites**: plan.md, spec.md (required); research.md, data-model.md, contracts/api.md, quickstart.md

**Tests**: The constitution (Principle V) mandates smoke tests for sending messages and
joining calls, and authorization is security-critical (Principle IV, SC-008). Targeted
test tasks are therefore included for message flows, call flows, and authorization
gates. Broader TDD is not imposed elsewhere.

**Organization**: Tasks are grouped by user story (US1–US8) in priority order so each
story is an independently testable increment.

> **Implementation status (2026-07-14, updated)**: **All user stories US1–US8 are
> implemented and now verified against a real local Convex deployment** (`npx convex dev`
> — no login required for local dev). This surfaced and fixed 4 real bugs the offline
> pass couldn't catch: missing `@types/node` (backend `process.env` typecheck), missing
> `@edge-runtime/vm` (vitest environment for `convex-test`), an unguarded possibly-`undefined`
> array access in `ChannelList.tsx`, and a `vite.config.ts` missing the `vitest/config`
> type reference for its `test` field. After fixes: **backend typecheck passes, all 9
> test files / 37 tests pass, `npm run lint` is clean, and `npm run build` succeeds.**
> All test tasks (T010/T017/T024/T031/T034/T038/T041/T048/T051) are now `[X]`. **Still
> open:** T052 (optional stale-signal expiry — not implemented, low priority) and T056
> (manual 2-browser media verification — needs two real browsers, cannot be automated).
> See README for `npm run dev` + `npx convex dev` to try it live.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies on incomplete tasks)
- **[Story]**: US1–US8 (setup/foundational/polish have no story label)
- Exact file paths are included in each task.

## Path Conventions

- Backend (reactive Convex): `convex/`
- Frontend (Vite + React SPA): `src/`
- Tests: `tests/convex/` (function + authz), `tests/unit/` (business logic)
- Per plan.md "Project Structure".

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Project initialization and toolchain.

- [X] T001 Initialize Vite + React + TypeScript SPA at repo root (`package.json`, `index.html`, `src/main.tsx`, `src/App.tsx`, `vite.config.ts`)
- [X] T002 [P] Enable TypeScript strict mode and lint/format config (`tsconfig.app.json` with `"strict": true` + `noUncheckedIndexedAccess`, `eslint.config.js`, `.prettierrc`)
- [X] T003 [P] Add and initialize Convex; scaffold `convex/` and run `npx convex dev` to create the dev deployment (`convex/`, `convex.json`) — local dev deployment provisioned (no login needed for local mode); `.env.local` written with `VITE_CONVEX_URL`
- [X] T004 [P] Add `.gitignore` entries for `.env.local` and secrets; create `.env.local.example` documenting `VITE_CONVEX_URL` and TURN placeholders (research D6, Constitution IV)
- [X] T005 Configure Convex Auth password provider (`convex/auth.ts`, `convex/auth.config.ts`, `convex/http.ts`) per research D3 — code written; deployment-side `npx @convex-dev/auth` env setup pending (user)

**Checkpoint**: App builds, Convex dev deployment reachable, auth provider configured.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Typed schema, authorization spine, and app shell that ALL stories depend on.

**⚠️ CRITICAL**: No user story work can begin until this phase is complete.

- [X] T006 Define the full typed Convex schema — all entities and indexes from data-model.md (users, servers, memberships, invites, channels, messages, directConversations, directMessages, callParticipants, signals, presence, typing) in `convex/schema.ts` (users table reconciled to Convex Auth's owned `users` table)
- [X] T007 [P] Implement shared authorization helpers `getCaller`, `assertMember`, `assertOwner`, `assertAuthor`, and shared-server check in `convex/lib/authz.ts` (FR-034)
- [X] T008 [P] Implement Convex client provider + auth wiring (reactive client, `ConvexAuthProvider`) in `src/main.tsx` (deliverable moved here from `src/lib/convex.ts`)
- [X] T009 App shell: authenticated-route guard (`Authenticated`/`Unauthenticated`), top-level layout, and invite-path routing in `src/App.tsx` and `src/main.tsx`
- [X] T010 [P] Authz helper unit/function tests (member/owner/author/shared-server pass + fail cases) in `tests/convex/authz.test.ts` — passing (4/4)

**Checkpoint**: Schema deployed, authz helpers available, signed-in shell renders.

---

## Phase 3: User Story 1 - Accounts, sign-in & presence (Priority: P1) 🎯 MVP

**Goal**: Users sign up, sign in, set display name + avatar, and show live online/offline
status to others.

**Independent Test**: Register, sign out/in (profile persists); from a second account,
see the first user online while connected and offline within ~10s after disconnect;
two tabs stay online until both close.

- [X] T011 [P] [US1] Implement `users.ensureProfile`, `users.updateProfile`, `users.me`, `users.get` (with derived `online`) in `convex/users.ts` (FR-001–FR-005)
- [X] T012 [P] [US1] Implement `presence.heartbeat` and `presence.disconnect` + online-derivation window (staleness window ≤10s per SC-003; heartbeat interval well under it) in `convex/presence.ts` + `convex/lib/presence.ts` + `convex/lib/constants.ts` (research D7, FR-005, SC-003)
- [X] T013 [US1] Sign-up / sign-in / sign-out UI in `src/features/auth/AuthScreen.tsx` + sign-out in `ProfileSettings.tsx` (calls Convex Auth + `users.ensureProfile`)
- [X] T014 [P] [US1] Profile editor (display name + avatar URL) in `src/features/auth/ProfileSettings.tsx` (FR-004)
- [X] T015 [P] [US1] Presence heartbeat hook (interval writes + tab-close disconnect, per-session id) in `src/lib/usePresence.ts`
- [X] T016 [P] [US1] Reusable online-status indicator component in `src/components/PresenceDot.tsx`
- [X] T017 [US1] Function tests: `users.get` blocks non-visible users (`NotVisible`); presence flips online→offline after the window; multi-session stays online in `tests/convex/users-presence.test.ts` — passing (4/4)

**Checkpoint**: Auth + identity + live presence work end to end.

---

## Phase 4: User Story 2 - Create servers, invite & join (Priority: P1)

**Goal**: A user creates a server (auto default "general" channel), generates an invite
link, others join, and the member list shows live online status.

**Independent Test**: Create a server, open its invite link as a second user who joins
and sees channels; both appear in the member list with correct status; an invalid token
is rejected.

- [X] T018 [P] [US2] Implement `servers.create` (with default "general" text channel), `servers.listMine`, `servers.members` (live presence) in `convex/servers.ts` (FR-006, FR-010, FR-014)
- [X] T019 [P] [US2] Implement `members.createInvite`, `members.join` (idempotent, validates not-revoked/exists), `members.invitePreview` in `convex/members.ts` (FR-007–FR-009)
- [X] T020 [US2] Server list + create-server UI in `src/features/servers/ServerList.tsx` (FR-006). Also `convex/channels.ts` `list` + `src/features/channels/ChannelList.tsx` for channel selection (FR-015; US4 management deferred)
- [X] T021 [P] [US2] Invite link generation + copy UI in `src/features/servers/InvitePanel.tsx` (FR-007)
- [X] T022 [P] [US2] Join-via-invite screen using `members.invitePreview` + `members.join` in `src/features/servers/JoinServer.tsx` (FR-008, FR-009)
- [X] T023 [P] [US2] Member list sidebar with online indicators in `src/features/servers/MemberList.tsx` (FR-010)
- [X] T024 [US2] Function tests: owner recorded; default channel created; join rejects revoked/unknown token; non-member cannot read `servers.members` in `tests/convex/servers-members.test.ts` — passing (4/4)

**Checkpoint**: MVP reachable after US1–US3 — communities can be created and joined.

---

## Phase 5: User Story 3 - Real-time text messaging (Priority: P1)

**Goal**: Members exchange live channel messages (author, avatar, timestamp, content),
edit/delete their own (edits marked, hard delete), load history, and see typing
indicators.

**Independent Test**: Two members in a channel; a sent message appears for the other in
~1s without refresh; edit marks it, delete removes it for both; older history loads;
typing shows.

- [X] T025 [P] [US3] Implement `messages.list` (reactive cursor pagination), `messages.send`, `messages.edit` (marks edited; delete-wins no-op), `messages.remove` (hard delete) in `convex/messages.ts` (FR-018–FR-023, FR-021a)
- [X] T026 [P] [US3] Implement `typing.ping` and `typing.active` (recency-filtered) in `convex/typing.ts` (FR-024, research D8)
- [X] T027 [US3] Channel message view (live list, author/avatar/timestamp, edited marker) in `src/features/messages/MessageList.tsx` (FR-019, FR-020, FR-022)
- [X] T028 [P] [US3] Message composer with send + edit/delete own-message controls in `src/features/messages/Composer.tsx` (FR-021)
- [X] T029 [P] [US3] "Load older" history pagination control in `src/features/messages/History.tsx` (FR-023)
- [X] T030 [P] [US3] Typing-indicator display + composer ping wiring in `src/features/messages/TypingIndicator.tsx` (FR-024)
- [X] T031 [US3] **Message smoke test** (send → appears; edit → `edited` true; delete → gone) + authz (non-member cannot send/read; non-author cannot edit/delete) in `tests/convex/messages.test.ts` (Constitution V, FR-021) — passing (4/4)

**Checkpoint**: 🎯 **MVP complete** — accounts, servers, and real-time messaging function.

---

## Phase 6: User Story 4 - Owner management of channels (Priority: P2)

**Goal**: Owner creates/renames/deletes text and voice channels; deleting a channel
removes its messages and ends any active call in it.

**Independent Test**: As owner, create a text and a voice channel, rename one, delete a
channel with messages (channel + messages gone for all); non-owner blocked.

- [X] T032 [P] [US4] Implement `channels.list`, `channels.create`, `channels.rename`, `channels.remove` (cascade messages + end active call) in `convex/channels.ts` + `convex/lib/cascade.ts` (FR-015–FR-017)
- [X] T033 [US4] Channel list + owner channel-management UI (create/rename/delete, text vs voice) in `src/features/channels/ChannelList.tsx` (FR-016)
- [X] T034 [US4] Function tests: non-owner blocked on create/rename/delete; delete cascades messages and ends call in `tests/convex/channels.test.ts` (FR-016, FR-017) — passing (3/3)

**Checkpoint**: Servers support full channel organization.

---

## Phase 7: User Story 5 - Owner management of server & members (Priority: P2)

**Goal**: Owner renames the server, removes members, and deletes the server (cascade);
removed members may rejoin via a still-valid link, or be blocked by revoking it.

**Independent Test**: Owner renames server (all see it); removes a member (loses access,
can rejoin via valid link, blocked after revoke); deletes server (cascades) — all
non-owner attempts blocked.

- [X] T035 [P] [US5] Implement `servers.rename`, `servers.remove` (cascade channels/messages/memberships/invites/calls) in `convex/servers.ts` + `convex/lib/cascade.ts` (FR-011, FR-013a)
- [X] T036 [P] [US5] Implement `members.remove` (delete membership + user's active call rows) and `members.revokeInvite` in `convex/members.ts` (FR-012, FR-012a)
- [X] T037 [US5] Server settings UI (rename, delete) and member-management UI (remove, revoke invite) in `src/features/servers/ServerSettings.tsx` (FR-011, FR-012, FR-013a)
- [X] T038 [US5] Function tests: rename visible to members; removed member loses access and can rejoin via valid link but not revoked link; server delete cascades; non-owner blocked in `tests/convex/server-admin.test.ts` (FR-012, FR-012a, FR-013a) — passing (6/6)

**Checkpoint**: Full server administration under the owner/member model.

---

## Phase 8: User Story 6 - Direct messages (Priority: P2)

**Goal**: A user starts a 1:1 DM with someone who shares a server; real-time send, edit,
and delete; cross-server (no shared server) is blocked.

**Independent Test**: Two users sharing a server DM in real time; edit/delete own DM
reflects for the other (edits marked); a user sharing no server cannot start a DM.

- [X] T039 [P] [US6] Implement `directMessages.startConversation` (requires shared server, canonical pair), `listConversations`, `messages`, `send`, `edit`, `remove` in `convex/directMessages.ts` (FR-025–FR-027)
- [X] T040 [US6] DM list + conversation view + composer in `src/features/dm/DmView.tsx` + `DmConversation.tsx`; start-DM action added to `MemberList.tsx` and DM home in `App.tsx` (FR-025, FR-027)
- [X] T041 [US6] Function tests: start blocked without shared server (`NoSharedServer`); real-time send; author-only edit/hard-delete in `tests/convex/dm.test.ts` (FR-026) — passing (4/4)

**Checkpoint**: Private messaging alongside channels.

---

## Phase 9: User Story 7 - Voice/video calls in voice channels (Priority: P2)

**Goal**: Members join a voice channel for a 2–4 party WebRTC mesh call; toggle
mic/camera, see others' video and speaking/muted states, and leave; cap enforced.

**Independent Test**: Two members join a voice channel and see/hear each other; toggling
mic/camera and speaking states reflect for others; a 3rd and 4th join; a 5th is
rejected; leaving is observed. (Media verified via the 2-browser manual procedure.)

- [X] T042 [P] [US7] Implement `calls.join` (cap ≤4, one-call-at-a-time, issue ICE config), `calls.leave` (+ signal cleanup), `calls.setMediaState`, `calls.roster` in `convex/calls.ts` (FR-028–FR-031, FR-033, research D6)
- [X] T043 [P] [US7] Implement `signaling.send`, `signaling.inbox` (reactive), `signaling.consume` (delete applied rows) in `convex/signaling.ts` (research D5)
- [X] T044 [P] [US7] ICE/TURN config from env (STUN always, TURN when configured) in `convex/ice.ts` — `iceServers()` helper + `config` query (research D6, Constitution IV)
- [X] T045 [US7] WebRTC mesh peer-connection manager (per-peer RTCPeerConnection, lower-id-initiates to avoid glare, offer/answer/ICE over Convex signaling, buffered ICE) in `src/lib/webrtc/meshManager.ts` (research D4, D5)
- [X] T046 [P] [US7] Local media + speaking detection (getUserMedia, audio-level analyser → throttled `calls.setMediaState`) in `src/lib/webrtc/useLocalMedia.ts` (FR-030, FR-031)
- [X] T047 [US7] Call room UI: participant tiles (video), mic/camera controls, speaking/muted indicators, join/leave in `src/features/call/CallRoom.tsx`; voice-channel calls wired via `App.tsx` + `ChannelList.tsx` (FR-028–FR-031)
- [X] T048 [US7] **Call smoke test (server-side scope)**: `calls.join` → roster shows participant; signaling send/inbox/consume round-trip; `calls.leave` → removed; `CallFull` at 5th join in `tests/convex/calls-signaling.test.ts` (Constitution V, FR-033) — passing (4/4). Real media still requires the manual 2-browser check (T056).

**Checkpoint**: Multi-party voice/video calling in servers.

---

## Phase 10: User Story 8 - One-to-one video call from a DM (Priority: P3)

**Goal**: Start a 1:1 video call from a direct conversation, reusing call controls; DM
call capped at 2.

**Independent Test**: From an open DM, one user starts a video call, the other joins;
both see each other's video and toggle mic/camera; either leaving ends the call. When the
callee is offline or does not answer within ~30s, the caller is told "not answered" and
the attempt ends.

- [X] T049 [US8] Call functions handle `scope: "dm"` (cap ≤2, conversation-scoped roster/signaling authz) in `convex/calls.ts` and `convex/signaling.ts` (FR-032)
- [X] T050 [US8] "Start video call" entry from DM + reuse `CallRoom` for dm scope in `src/features/dm/DmCallButton.tsx`, `DmConversation.tsx` (incoming-call detection + answer), `src/features/call/DmCall.tsx` (FR-032)
- [X] T050a [US8] DM-call ring/timeout/offline flow: roster-based answer detection, ring up to ~30s, and on no-answer or offline callee show the caller "not answered" and end (no missed-call record) in `src/features/call/RingingState.tsx` + `DmCall.tsx` (FR-032a)
- [X] T051 [US8] Function tests: DM call cap ≤2; only participants can join/signal; leave ends call in `tests/convex/dm-call.test.ts` (FR-032) — passing (4/4). (Ring timeout is client-side `useRing`, FR-032a; not covered by these backend tests — verify via T056.)

**Checkpoint**: All user stories independently functional.

---

## Phase 11: Polish & Cross-Cutting Concerns

**Purpose**: Hardening and validation across stories.

- [X] T053 [P] Authorization coverage review — confirm every non-public function enforces an authz gate (FR-034, SC-008); documented in `tests/convex/authz-coverage.md`
- [X] T054 [P] Production TURN configuration + docs (env-based credentials via `npx convex env set`, never committed) in `README.md` (research D6, Constitution IV)
- [X] T055 [P] Edge-case handling: member removed ends their calls (`members.remove`); channel/server delete ends calls (cascade); message send to lost-access channel rejected (`assertMember`); edit-vs-delete race → edit on gone message throws (delete-wins) (spec Edge Cases)
- [X] T057 [P] Developer README: setup, `convex dev`, test commands, env template in `README.md`
- [ ] T052 [P] Signal-row cleanup: consumed rows deleted (`signaling.consume`) and swept on leave/cascade — ✓ implemented; **stale-row expiry on roster read not added** (minor; signals are small & ephemeral). Left open.
- [ ] T056 Run `quickstart.md` manual validation for all user stories (incl. 2-browser media check for US7/US8) — automated checks now pass (`npm run test:convex`: 37/37; `npm run lint`: clean; `npm run build`: succeeds) against a real local Convex deployment. **Manual 2-browser media verification still open** — needs a human at two browsers.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies — start immediately.
- **Foundational (Phase 2)**: Depends on Setup — **BLOCKS all user stories** (schema + authz + shell).
- **User Stories (Phase 3–10)**: All depend on Foundational. Then:
  - US1, US2, US3 (P1) form the MVP.
  - US4/US5 depend on US2 (need a server/owner context) but are independent of each other.
  - US6 depends on US1 (identity) + US2 (shared-server check).
  - US7 depends on US2/US4 (voice channels exist); US8 depends on US6 (DM) + US7 (call stack).
- **Polish (Phase 11)**: After the desired stories are complete.

### Story Dependency Notes

- US3 messaging can be tested in the default "general" channel without US4.
- US7's call/signaling backend is reused by US8 (dm scope) — build US7 first.

### Within Each User Story

- Backend functions (Convex) before the UI that calls them.
- Reactive `query` reads before components that subscribe.
- Mandated tests (messages, calls, authz) alongside their story.

### Parallel Opportunities

- Setup: T002, T003, T004 in parallel.
- Foundational: T007, T008, T010 in parallel (after T006 schema).
- Within a story, `[P]` tasks touch different files (e.g., backend file vs. distinct UI components) and can run together.
- After Foundational, P1 stories US1/US2/US3 can be staffed in parallel; P2 stories likewise.

---

## Parallel Example: User Story 2

```bash
# Backend (different files) in parallel:
Task: "T018 servers.ts — create/listMine/members"
Task: "T019 members.ts — createInvite/join/invitePreview"

# Then UI components (different files) in parallel:
Task: "T021 InvitePanel.tsx"
Task: "T022 JoinServer.tsx"
Task: "T023 MemberList.tsx"
```

---

## Implementation Strategy

### MVP First (P1 stories)

1. Phase 1 Setup → Phase 2 Foundational (CRITICAL, blocks all).
2. US1 (accounts + presence) → US2 (servers + join) → US3 (real-time messaging).
3. **STOP and VALIDATE**: quickstart US1–US3 — a usable Discord-like MVP.

### Incremental Delivery

1. Foundation ready → US1–US3 = MVP (demo).
2. Add US4 (channels) → US5 (server admin) → US6 (DMs) → validate each.
3. Add US7 (voice channel calls) → US8 (DM calls) → validate (2-browser media).
4. Polish (Phase 11).

### Notes

- `[P]` = different files, no incomplete dependencies.
- `[Story]` label maps each task to its user story for traceability.
- Commit after each task or logical group; keep the app runnable at each checkpoint (Constitution V).
- Never commit secrets (TURN credentials, deployment env) — env files only (Constitution IV).
