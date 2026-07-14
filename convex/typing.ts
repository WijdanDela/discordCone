import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { getCaller, assertMember, getChannelServer } from "./lib/authz";
import { TYPING_WINDOW_MS } from "./lib/constants";

/**
 * Ephemeral typing indicators for text channels (FR-024, research D8). Refreshed on
 * keystroke activity; readers see anyone whose row is fresh within TYPING_WINDOW_MS.
 * (DM-scope typing is part of the P2 slice.)
 */
export const ping = mutation({
  args: { channelId: v.id("channels") },
  handler: async (ctx, args) => {
    const { channel } = await getChannelServer(ctx, args.channelId);
    await assertMember(ctx, channel.serverId);
    const userId = await getCaller(ctx);
    const existing = await ctx.db
      .query("typing")
      .withIndex("by_channel", (q) => q.eq("channelId", args.channelId))
      .collect();
    const mine = existing.find((t) => t.userId === userId);
    const now = Date.now();
    if (mine === undefined) {
      await ctx.db.insert("typing", {
        scope: "channel",
        channelId: args.channelId,
        conversationId: null,
        userId,
        updatedAt: now,
      });
    } else {
      await ctx.db.patch(mine._id, { updatedAt: now });
    }
    return { ok: true as const };
  },
});

/** Users currently typing in a channel, excluding the caller (FR-024). */
export const active = query({
  args: { channelId: v.id("channels") },
  handler: async (ctx, args) => {
    const { channel } = await getChannelServer(ctx, args.channelId);
    const caller = await assertMember(ctx, channel.serverId);
    const threshold = Date.now() - TYPING_WINDOW_MS;
    const rows = await ctx.db
      .query("typing")
      .withIndex("by_channel", (q) => q.eq("channelId", args.channelId))
      .collect();
    const fresh = rows.filter((t) => t.updatedAt >= threshold && t.userId !== caller);
    return Promise.all(
      fresh.map(async (t) => {
        const user = await ctx.db.get(t.userId);
        return { userId: t.userId, displayName: user?.displayName ?? "Unknown" };
      }),
    );
  },
});
