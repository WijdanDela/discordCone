import { v, ConvexError } from "convex/values";
import { mutation, query } from "./_generated/server";
import { getCaller, assertMember, assertOwner } from "./lib/authz";
import { isOnline } from "./lib/presence";
import { deleteServerCascade } from "./lib/cascade";

function requireName(name: string): string {
  const trimmed = name.trim();
  if (trimmed.length === 0) throw new ConvexError({ code: "InvalidName" });
  return trimmed;
}

/**
 * Create a server; the caller becomes owner and a member, and a default "general" text
 * channel is created (FR-006, FR-014).
 */
export const create = mutation({
  args: { name: v.string(), imageUrl: v.optional(v.union(v.string(), v.null())) },
  handler: async (ctx, args) => {
    const userId = await getCaller(ctx);
    const serverId = await ctx.db.insert("servers", {
      name: requireName(args.name),
      imageUrl: args.imageUrl ?? null,
      ownerId: userId,
    });
    await ctx.db.insert("memberships", {
      serverId,
      userId,
      joinedAt: Date.now(),
    });
    const defaultChannelId = await ctx.db.insert("channels", {
      serverId,
      name: "general",
      kind: "text",
      isDefault: true,
    });
    return { serverId, defaultChannelId };
  },
});

/** Servers the caller belongs to (FR-015). */
export const listMine = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getCaller(ctx);
    const memberships = await ctx.db
      .query("memberships")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .collect();
    const servers = await Promise.all(
      memberships.map((m) => ctx.db.get(m.serverId)),
    );
    return servers
      .filter((s): s is NonNullable<typeof s> => s !== null)
      .map((s) => ({
        serverId: s._id,
        name: s.name,
        imageUrl: s.imageUrl,
        isOwner: s.ownerId === userId,
      }));
  },
});

/** Rename a server (FR-011). Owner-only. */
export const rename = mutation({
  args: { serverId: v.id("servers"), name: v.string() },
  handler: async (ctx, args) => {
    await assertOwner(ctx, args.serverId);
    await ctx.db.patch(args.serverId, { name: requireName(args.name) });
    return { ok: true as const };
  },
});

/** Delete a server; cascades channels, messages, memberships, invites, calls (FR-013a). Owner-only. */
export const remove = mutation({
  args: { serverId: v.id("servers") },
  handler: async (ctx, args) => {
    await assertOwner(ctx, args.serverId);
    await deleteServerCascade(ctx, args.serverId);
    return { ok: true as const };
  },
});

/** Member list with live online status (FR-010). Members-only. */
export const members = query({
  args: { serverId: v.id("servers") },
  handler: async (ctx, args) => {
    await assertMember(ctx, args.serverId);
    const server = await ctx.db.get(args.serverId);
    const now = Date.now();
    const rows = await ctx.db
      .query("memberships")
      .withIndex("by_server", (q) => q.eq("serverId", args.serverId))
      .collect();
    const result = await Promise.all(
      rows.map(async (m) => {
        const user = await ctx.db.get(m.userId);
        return {
          userId: m.userId,
          displayName: user?.displayName ?? "Unknown",
          avatarUrl: user?.avatarUrl ?? null,
          online: await isOnline(ctx, m.userId, now),
          isOwner: server?.ownerId === m.userId,
        };
      }),
    );
    return result;
  },
});
