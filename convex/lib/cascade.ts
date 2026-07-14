import { Id } from "../_generated/dataModel";
import { MutationCtx } from "../_generated/server";

/**
 * Cascade helpers for hard deletes (FR-013a, FR-017). Deleting a channel or server must
 * remove all dependent rows and end any active call, leaving no orphaned data.
 */

/** Delete a channel and everything scoped to it: messages, typing, call rows, signals. */
export async function deleteChannelCascade(
  ctx: MutationCtx,
  channelId: Id<"channels">,
): Promise<void> {
  const messages = await ctx.db
    .query("messages")
    .withIndex("by_channel", (q) => q.eq("channelId", channelId))
    .collect();
  for (const m of messages) await ctx.db.delete(m._id);

  const typing = await ctx.db
    .query("typing")
    .withIndex("by_channel", (q) => q.eq("channelId", channelId))
    .collect();
  for (const t of typing) await ctx.db.delete(t._id);

  // End any active call in this voice channel (participants + signals).
  const participants = await ctx.db
    .query("callParticipants")
    .withIndex("by_channel", (q) => q.eq("channelId", channelId))
    .collect();
  for (const p of participants) await ctx.db.delete(p._id);

  // Signals are indexed by recipient, not channel; the table is small and ephemeral,
  // so sweep it and drop any addressed to this channel's call.
  const signals = await ctx.db.query("signals").collect();
  for (const s of signals) {
    if (s.channelId === channelId) await ctx.db.delete(s._id);
  }

  await ctx.db.delete(channelId);
}

/** Delete a server and all of its channels, memberships, and invites (FR-013a). */
export async function deleteServerCascade(
  ctx: MutationCtx,
  serverId: Id<"servers">,
): Promise<void> {
  const channels = await ctx.db
    .query("channels")
    .withIndex("by_server", (q) => q.eq("serverId", serverId))
    .collect();
  for (const c of channels) await deleteChannelCascade(ctx, c._id);

  const memberships = await ctx.db
    .query("memberships")
    .withIndex("by_server", (q) => q.eq("serverId", serverId))
    .collect();
  for (const m of memberships) await ctx.db.delete(m._id);

  const invites = await ctx.db
    .query("invites")
    .withIndex("by_server", (q) => q.eq("serverId", serverId))
    .collect();
  for (const i of invites) await ctx.db.delete(i._id);

  await ctx.db.delete(serverId);
}
