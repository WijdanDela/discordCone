import { v, ConvexError } from "convex/values";
import { mutation, query } from "./_generated/server";
import { assertMember, assertOwner, getChannelServer } from "./lib/authz";
import { deleteChannelCascade } from "./lib/cascade";

function requireName(name: string): string {
  const trimmed = name.trim();
  if (trimmed.length === 0) throw new ConvexError({ code: "InvalidName" });
  return trimmed;
}

/** List the channels of a server the caller belongs to (FR-015). */
export const list = query({
  args: { serverId: v.id("servers") },
  handler: async (ctx, args) => {
    await assertMember(ctx, args.serverId);
    const channels = await ctx.db
      .query("channels")
      .withIndex("by_server", (q) => q.eq("serverId", args.serverId))
      .collect();
    return channels.map((c) => ({
      channelId: c._id,
      name: c.name,
      kind: c.kind,
      isDefault: c.isDefault,
    }));
  },
});

/** Create a text or voice channel (FR-016). Owner-only. */
export const create = mutation({
  args: {
    serverId: v.id("servers"),
    name: v.string(),
    kind: v.union(v.literal("text"), v.literal("voice")),
  },
  handler: async (ctx, args) => {
    await assertOwner(ctx, args.serverId);
    const channelId = await ctx.db.insert("channels", {
      serverId: args.serverId,
      name: requireName(args.name),
      kind: args.kind,
      isDefault: false,
    });
    return { channelId };
  },
});

/** Rename a channel (FR-016). Owner-only. */
export const rename = mutation({
  args: { channelId: v.id("channels"), name: v.string() },
  handler: async (ctx, args) => {
    const { channel } = await getChannelServer(ctx, args.channelId);
    await assertOwner(ctx, channel.serverId);
    await ctx.db.patch(args.channelId, { name: requireName(args.name) });
    return { ok: true as const };
  },
});

/** Delete a channel; cascades messages and ends any active call in it (FR-016, FR-017). Owner-only. */
export const remove = mutation({
  args: { channelId: v.id("channels") },
  handler: async (ctx, args) => {
    const { channel } = await getChannelServer(ctx, args.channelId);
    await assertOwner(ctx, channel.serverId);
    await deleteChannelCascade(ctx, args.channelId);
    return { ok: true as const };
  },
});
