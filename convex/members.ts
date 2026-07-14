import { v, ConvexError } from "convex/values";
import { mutation, query, MutationCtx } from "./_generated/server";
import { getCaller, assertOwner, isMember } from "./lib/authz";
import { Id } from "./_generated/dataModel";

/** Generate a reusable invite link token for a server (FR-007). Owner-only. */
export const createInvite = mutation({
  args: { serverId: v.id("servers") },
  handler: async (ctx, args) => {
    await assertOwner(ctx, args.serverId);
    const userId = await getCaller(ctx);
    const token = crypto.randomUUID();
    await ctx.db.insert("invites", {
      serverId: args.serverId,
      token,
      createdBy: userId,
      revoked: false,
    });
    return { token };
  },
});

/** Resolve a token to a server name for the join screen. */
export const invitePreview = query({
  args: { token: v.string() },
  handler: async (ctx, args) => {
    const invite = await ctx.db
      .query("invites")
      .withIndex("by_token", (q) => q.eq("token", args.token))
      .unique();
    if (invite === null || invite.revoked) return { invalid: true as const };
    const server = await ctx.db.get(invite.serverId);
    if (server === null) return { invalid: true as const };
    return { serverId: server._id, serverName: server.name };
  },
});

/**
 * Join a server via invite token (FR-008, FR-009, FR-012a). Idempotent: already-members
 * succeed as a no-op. Rejects unknown/revoked tokens or deleted servers.
 */
export const join = mutation({
  args: { token: v.string() },
  handler: async (ctx, args) => {
    const userId = await getCaller(ctx);
    const invite = await ctx.db
      .query("invites")
      .withIndex("by_token", (q) => q.eq("token", args.token))
      .unique();
    if (invite === null || invite.revoked) {
      throw new ConvexError({ code: "InvalidInvite" });
    }
    const server = await ctx.db.get(invite.serverId);
    if (server === null) {
      throw new ConvexError({ code: "InvalidInvite" });
    }
    if (!(await isMember(ctx, invite.serverId, userId))) {
      await ctx.db.insert("memberships", {
        serverId: invite.serverId,
        userId,
        joinedAt: Date.now(),
      });
    }
    return { serverId: invite.serverId };
  },
});

/** Revoke an invite link so it can no longer be used to join (FR-012a). Owner-only. */
export const revokeInvite = mutation({
  args: { inviteId: v.id("invites") },
  handler: async (ctx, args) => {
    const invite = await ctx.db.get(args.inviteId);
    if (invite === null) throw new ConvexError({ code: "NotFound" });
    await assertOwner(ctx, invite.serverId);
    await ctx.db.patch(args.inviteId, { revoked: true });
    return { ok: true as const };
  },
});

/**
 * Owner removes a member (FR-012). Deletes the membership and the user's active call
 * rows in this server, after which authorization checks fail for them. The owner cannot
 * be removed.
 */
export const remove = mutation({
  args: { serverId: v.id("servers"), userId: v.id("users") },
  handler: async (ctx, args) => {
    const server = await assertOwner(ctx, args.serverId);
    if (args.userId === server.ownerId) {
      throw new ConvexError({ code: "CannotRemoveOwner" });
    }
    const membership = await ctx.db
      .query("memberships")
      .withIndex("by_server_and_user", (q) =>
        q.eq("serverId", args.serverId).eq("userId", args.userId),
      )
      .unique();
    if (membership !== null) await ctx.db.delete(membership._id);
    await endMemberCallsInServer(ctx, args.serverId, args.userId);
    return { ok: true as const };
  },
});

/** Remove a user's active call-participant rows for any channel in the given server. */
async function endMemberCallsInServer(
  ctx: MutationCtx,
  serverId: Id<"servers">,
  userId: Id<"users">,
): Promise<void> {
  const channels = await ctx.db
    .query("channels")
    .withIndex("by_server", (q) => q.eq("serverId", serverId))
    .collect();
  const channelIds = new Set(channels.map((c) => c._id));
  const rows = await ctx.db
    .query("callParticipants")
    .withIndex("by_user", (q) => q.eq("userId", userId))
    .collect();
  for (const r of rows) {
    if (r.channelId !== null && channelIds.has(r.channelId)) {
      await ctx.db.delete(r._id);
    }
  }
}
