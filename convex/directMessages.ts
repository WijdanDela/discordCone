import { v, ConvexError } from "convex/values";
import { paginationOptsValidator } from "convex/server";
import { mutation, query, QueryCtx } from "./_generated/server";
import { Doc, Id } from "./_generated/dataModel";
import { getCaller, fail, shareAServer } from "./lib/authz";
import { isOnline } from "./lib/presence";

function requireContent(content: string): string {
  const trimmed = content.trim();
  if (trimmed.length === 0) throw new ConvexError({ code: "EmptyContent" });
  return trimmed;
}

/** Canonical ordering so each user pair maps to exactly one conversation. */
function orderPair(
  a: Id<"users">,
  b: Id<"users">,
): { userA: Id<"users">; userB: Id<"users"> } {
  return a < b ? { userA: a, userB: b } : { userA: b, userB: a };
}

/** Load a conversation the caller participates in, or throw. */
async function getParticipantConversation(
  ctx: QueryCtx,
  conversationId: Id<"directConversations">,
  caller: Id<"users">,
): Promise<Doc<"directConversations">> {
  const convo = await ctx.db.get(conversationId);
  if (convo === null) fail("NotFound");
  if (convo.userA !== caller && convo.userB !== caller) fail("NotMember");
  return convo;
}

/**
 * Create (or return existing) 1:1 conversation with another user who shares a server
 * (FR-025, FR-026).
 */
export const startConversation = mutation({
  args: { otherUserId: v.id("users") },
  handler: async (ctx, args) => {
    const caller = await getCaller(ctx);
    if (args.otherUserId === caller) throw new ConvexError({ code: "NoSharedServer" });
    if (!(await shareAServer(ctx, caller, args.otherUserId))) {
      throw new ConvexError({ code: "NoSharedServer" });
    }
    const { userA, userB } = orderPair(caller, args.otherUserId);
    const existing = await ctx.db
      .query("directConversations")
      .withIndex("by_pair", (q) => q.eq("userA", userA).eq("userB", userB))
      .unique();
    if (existing !== null) return { conversationId: existing._id };
    const conversationId = await ctx.db.insert("directConversations", { userA, userB });
    return { conversationId };
  },
});

/** The caller's direct conversations with the other participant's live status. */
export const listConversations = query({
  args: {},
  handler: async (ctx) => {
    const caller = await getCaller(ctx);
    const asA = await ctx.db
      .query("directConversations")
      .withIndex("by_pair", (q) => q.eq("userA", caller))
      .collect();
    const asB = (
      await ctx.db.query("directConversations").collect()
    ).filter((c) => c.userB === caller && c.userA !== caller);
    const all = [...asA, ...asB];
    const now = Date.now();
    return Promise.all(
      all.map(async (c) => {
        const otherId = c.userA === caller ? c.userB : c.userA;
        const other = await ctx.db.get(otherId);
        return {
          conversationId: c._id,
          otherUser: {
            userId: otherId,
            displayName: other?.displayName ?? "Unknown",
            avatarUrl: other?.avatarUrl ?? null,
            online: await isOnline(ctx, otherId, now),
          },
        };
      }),
    );
  },
});

/** Reactive, paginated messages in a conversation the caller participates in (FR-027). */
export const messages = query({
  args: {
    conversationId: v.id("directConversations"),
    paginationOpts: paginationOptsValidator,
  },
  handler: async (ctx, args) => {
    const caller = await getCaller(ctx);
    await getParticipantConversation(ctx, args.conversationId, caller);
    const page = await ctx.db
      .query("directMessages")
      .withIndex("by_conversation", (q) => q.eq("conversationId", args.conversationId))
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

/** Send a direct message (FR-027). Participant-only. */
export const send = mutation({
  args: { conversationId: v.id("directConversations"), content: v.string() },
  handler: async (ctx, args) => {
    const caller = await getCaller(ctx);
    await getParticipantConversation(ctx, args.conversationId, caller);
    const messageId = await ctx.db.insert("directMessages", {
      conversationId: args.conversationId,
      authorId: caller,
      content: requireContent(args.content),
      editedAt: null,
    });
    return { messageId };
  },
});

/** Edit own direct message; marks edited (FR-027). */
export const edit = mutation({
  args: { messageId: v.id("directMessages"), content: v.string() },
  handler: async (ctx, args) => {
    const caller = await getCaller(ctx);
    const message = await ctx.db.get(args.messageId);
    if (message === undefined || message === null) fail("NotFound");
    if (message.authorId !== caller) fail("NotAuthor");
    await ctx.db.patch(args.messageId, {
      content: requireContent(args.content),
      editedAt: Date.now(),
    });
    return { ok: true as const };
  },
});

/** Hard-delete own direct message (FR-027). */
export const remove = mutation({
  args: { messageId: v.id("directMessages") },
  handler: async (ctx, args) => {
    const caller = await getCaller(ctx);
    const message = await ctx.db.get(args.messageId);
    if (message === null) fail("NotFound");
    if (message.authorId !== caller) fail("NotAuthor");
    await ctx.db.delete(args.messageId);
    return { ok: true as const };
  },
});
