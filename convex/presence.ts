import { v } from "convex/values";
import { mutation } from "./_generated/server";
import { getCaller } from "./lib/authz";

/**
 * Heartbeat-based presence (research D7, FR-005). The client calls `heartbeat` on an
 * interval (~3s, well under the ≤10s online window) with a stable per-session id.
 */
export const heartbeat = mutation({
  args: { sessionId: v.string() },
  handler: async (ctx, args) => {
    const userId = await getCaller(ctx);
    const existing = await ctx.db
      .query("presence")
      .withIndex("by_session", (q) => q.eq("sessionId", args.sessionId))
      .unique();
    const now = Date.now();
    if (existing === null) {
      await ctx.db.insert("presence", {
        userId,
        sessionId: args.sessionId,
        lastSeen: now,
      });
    } else {
      // Guard: a session id belongs to its owner only.
      if (existing.userId === userId) {
        await ctx.db.patch(existing._id, { lastSeen: now });
      }
    }
    return { ok: true as const };
  },
});

/** Best-effort immediate offline on tab close. */
export const disconnect = mutation({
  args: { sessionId: v.string() },
  handler: async (ctx, args) => {
    const userId = await getCaller(ctx);
    const existing = await ctx.db
      .query("presence")
      .withIndex("by_session", (q) => q.eq("sessionId", args.sessionId))
      .unique();
    if (existing !== null && existing.userId === userId) {
      await ctx.db.delete(existing._id);
    }
    return { ok: true as const };
  },
});
