import { v, ConvexError } from "convex/values";
import { paginationOptsValidator } from "convex/server";
import { mutation, query } from "./_generated/server";
import { getCaller, assertMember, assertAuthor, getChannelServer } from "./lib/authz";

function requireContent(content: string): string {
  const trimmed = content.trim();
  if (trimmed.length === 0) throw new ConvexError({ code: "EmptyContent" });
  return trimmed;
}

/**
 * Reactive, paginated channel history in chronological order (FR-019, FR-020, FR-023).
 * New messages stream into the live page via Convex reactivity.
 */
export const list = query({
  args: { channelId: v.id("channels"), paginationOpts: paginationOptsValidator },
  handler: async (ctx, args) => {
    const { channel } = await getChannelServer(ctx, args.channelId);
    await assertMember(ctx, channel.serverId);
    const page = await ctx.db
      .query("messages")
      .withIndex("by_channel", (q) => q.eq("channelId", args.channelId))
      .order("desc")
      .paginate(args.paginationOpts);
    const items = await Promise.all(
      page.page.map(async (m) => {
        const author = await ctx.db.get(m.authorId);
        return {
          messageId: m._id,
          authorId: m.authorId,
          authorName: author?.displayName ?? "Unknown",
          authorAvatar: author?.avatarUrl ?? null,
          content: m.content,
          createdAt: m._creationTime,
          edited: m.editedAt !== null,
        };
      }),
    );
    return { ...page, page: items };
  },
});

/** Send a message to a text channel (FR-018). Members-only. */
export const send = mutation({
  args: { channelId: v.id("channels"), content: v.string() },
  handler: async (ctx, args) => {
    const { channel } = await getChannelServer(ctx, args.channelId);
    await assertMember(ctx, channel.serverId);
    const authorId = await getCaller(ctx);
    const messageId = await ctx.db.insert("messages", {
      channelId: args.channelId,
      authorId,
      content: requireContent(args.content),
      editedAt: null,
    });
    return { messageId };
  },
});

/** Edit own message; marks it edited (FR-021, FR-022). Delete-wins: editing a gone message is a no-op. */
export const edit = mutation({
  args: { messageId: v.id("messages"), content: v.string() },
  handler: async (ctx, args) => {
    const message = await ctx.db.get(args.messageId);
    await assertAuthor(ctx, message?.authorId);
    await ctx.db.patch(args.messageId, {
      content: requireContent(args.content),
      editedAt: Date.now(),
    });
    return { ok: true as const };
  },
});

/** Hard-delete own message (FR-021, FR-021a): removed for everyone, no placeholder. */
export const remove = mutation({
  args: { messageId: v.id("messages") },
  handler: async (ctx, args) => {
    const message = await ctx.db.get(args.messageId);
    await assertAuthor(ctx, message?.authorId);
    await ctx.db.delete(args.messageId);
    return { ok: true as const };
  },
});
