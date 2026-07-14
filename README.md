# Discord Clone

Real-time chat and video-calling app (Discord-style) built on **Convex** (reactive typed
backend), **Vite + React** (TypeScript strict), and WebRTC for calls. See
[`specs/001-realtime-chat-video/`](./specs/001-realtime-chat-video/) for the spec, plan,
and tasks, and [`.specify/memory/constitution.md`](./.specify/memory/constitution.md) for
the project principles.

## Status

Implemented: accounts + presence (US1), servers/invite/join (US2), real-time channel
messaging (US3), channel admin (US4), server admin (US5), direct messages (US6), and
voice/video calls in voice channels and DMs (US7/US8). See
`specs/001-realtime-chat-video/tasks.md` for per-task status. Code is written and the
frontend typechecks; backend tests require the Convex deployment (below) to generate
types before they can run.

## Prerequisites

- Node.js 18+ and npm
- A Convex account (free) — `npx convex dev` will prompt you to log in and create a project

## Setup

```bash
npm install

# 1) Provision the Convex dev deployment. This logs you in, creates the project,
#    writes VITE_CONVEX_URL into .env.local, and generates convex/_generated/ (the
#    types the app and tests import). Leave it running — it also watches backend code.
npx convex dev

# 2) Configure Convex Auth (one-time; sets JWT keys on the deployment).
npx @convex-dev/auth

# 3) In a second terminal, start the web app.
npm run dev
```

Open the printed local URL. Sign up, create a server, copy its invite link, open it in a
second browser profile, and chat — messages, presence, and typing update live with no
refresh.

## Verify

```bash
npm run test:convex   # backend function + authorization + message smoke tests
npm run lint          # eslint + tsc --noEmit (strict)
```

> These require `convex/_generated/` to exist, so run `npx convex dev` at least once first.

## Voice/video calls & NAT traversal (TURN)

Calls use peer-to-peer WebRTC in a mesh (≤4 in a voice channel, 2 in a DM). Peers need
ICE servers to connect:

- **STUN** (default `stun:stun.l.google.com:19302`) handles most home networks. Enough
  for local testing.
- **TURN** relays media for peers behind symmetric NAT / restrictive firewalls. Without
  it, some calls connect and others silently fail. Provide a TURN server for production.

Set these as **deployment environment variables** (not in the committed client):

```bash
npx convex env set STUN_URL "stun:your-stun:3478"
npx convex env set TURN_URL "turn:your-turn:3478"
npx convex env set TURN_USERNAME "user"
npx convex env set TURN_CREDENTIAL "secret"
```

The client fetches this config from the backend at call start (`convex/ice.ts`), so TURN
credentials never live in client code or the repo.

## Secrets

Never commit `.env.local` or TURN credentials (see `.env.local.example` and
`.gitignore`, Constitution IV). Set TURN credentials via `npx convex env set` as above.
