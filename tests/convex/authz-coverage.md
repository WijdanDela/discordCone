# Authorization Coverage (FR-034, SC-008)

Every non-`public` Convex function verifies authentication and the appropriate
membership/owner/authorship/participant gate before any read or effect. Gates come from
`convex/lib/authz.ts` (`getCaller`, `assertMember`, `assertOwner`, `assertAuthor`,
`shareAServer`) and inline participant checks. This table is the coverage review; the
negative cases are exercised by the `tests/convex/*.test.ts` suites.

| Function | Auth | Authz gate | Tested (negative) |
|----------|------|-----------|-------------------|
| `users.ensureProfile` | ✓ | own profile | — |
| `users.updateProfile` | ✓ | own profile | empty name rejected |
| `users.me` | ✓ | returns null if anon | — |
| `users.get` | ✓ | shares a server (`NotVisible`) | authz.test, users-presence.test |
| `presence.heartbeat/disconnect` | ✓ | own session | — |
| `servers.create` | ✓ | authenticated | authz.test (anon blocked) |
| `servers.rename/remove` | ✓ | `assertOwner` | server-admin.test |
| `servers.listMine` | ✓ | own memberships | — |
| `servers.members` | ✓ | `assertMember` | authz.test |
| `members.createInvite/revokeInvite` | ✓ | `assertOwner` | authz.test, server-admin.test |
| `members.join` | ✓ | valid invite | servers-members.test |
| `members.remove` | ✓ | `assertOwner`, not owner | server-admin.test |
| `channels.list` | ✓ | `assertMember` | server-admin.test (removed member) |
| `channels.create/rename/remove` | ✓ | `assertOwner` | channels.test |
| `messages.list/send` | ✓ | `assertMember` | messages.test |
| `messages.edit/remove` | ✓ | `assertAuthor` | messages.test |
| `typing.ping/active` | ✓ | `assertMember` | — |
| `directMessages.startConversation` | ✓ | `shareAServer` (`NoSharedServer`) | dm.test |
| `directMessages.messages/send` | ✓ | conversation participant | dm.test |
| `directMessages.edit/remove` | ✓ | `assertAuthor` | dm.test |
| `calls.join` | ✓ | member (channel) / participant (dm) + cap | calls-signaling.test, dm-call.test |
| `calls.leave/setMediaState` | ✓ | own participant row | calls-signaling.test |
| `calls.roster` | ✓ | member / participant | calls-signaling.test |
| `signaling.send/inbox/consume` | ✓ | in-call participant / recipient | dm-call.test |
| `ice.config` | ✓ | authenticated | — |

Public (no gate by design): Convex Auth's own HTTP routes (`convex/http.ts`).
