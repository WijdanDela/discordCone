import { v } from "convex/values";
import { mutation, query, QueryCtx } from "./_generated/server";
import { Id } from "./_generated/dataModel";
import { getCaller, assertMember, getChannelServer, fail } from "./lib/authz";

const scopeValidator = v.union(v.literal("channel"), v.literal("dm"));
const typeValidator = v.union(v.literal("offer"), v.literal("answer"), v.literal("ice"));

/** Confirm the caller is an active participant of the given call. */
async function assertParticipant(
  ctx: QueryCtx,
  caller: Id<"users">,
  scope: "channel" | "dm",
  channelId: Id<"channels"> | null | undefined,
  conversationId: Id<"directConversations"> | null | undefined,
): Promise<void> {
  if (scope === "channel") {
    if (!channelId) fail("NotFound");
    const { channel } = await getChannelServer(ctx, channelId);
    await assertMember(ctx, channel.serverId);
    const inCall = await ctx.db
      .query("callParticipants")
      .withIndex("by_channel", (q) => q.eq("channelId", channelId))
      .collect();
    if (!inCall.some((p) => p.userId === caller)) fail("NotMember");
  } else {
    if (!conversationId) fail("NotFound");
    const convo = await ctx.db.get(conversationId);
    if (convo === null) fail("NotFound");
    if (convo.userA !== caller && convo.userB !== caller) fail("NotMember");
  }
}

/** Post an SDP offer/answer or ICE candidate to a specific peer in the same call (research D5). */
export const send = mutation({
  args: {
    scope: scopeValidator,
    channelId: v.optional(v.id("channels")),
    conversationId: v.optional(v.id("directConversations")),
    toUserId: v.id("users"),
    type: typeValidator,
    payload: v.string(),
  },
  handler: async (ctx, args) => {
    const caller = await getCaller(ctx);
    await assertParticipant(ctx, caller, args.scope, args.channelId, args.conversationId);
    const signalId = await ctx.db.insert("signals", {
      scope: args.scope,
      channelId: args.channelId ?? null,
      conversationId: args.conversationId ?? null,
      fromUserId: caller,
      toUserId: args.toUserId,
      type: args.type,
      payload: args.payload,
    });
    return { signalId };
  },
});

/** Reactive inbox of signals addressed to the caller for a call (recipient subscribes). */
export const inbox = query({
  args: {
    scope: scopeValidator,
    channelId: v.optional(v.id("channels")),
    conversationId: v.optional(v.id("directConversations")),
  },
  handler: async (ctx, args) => {
    const caller = await getCaller(ctx);
    const rows = await ctx.db
      .query("signals")
      .withIndex("by_recipient", (q) => q.eq("toUserId", caller).eq("scope", args.scope))
      .collect();
    const scoped = rows.filter((s) =>
      args.scope === "channel"
        ? s.channelId === (args.channelId ?? null)
        : s.conversationId === (args.conversationId ?? null),
    );
    return scoped.map((s) => ({
      signalId: s._id,
      fromUserId: s.fromUserId,
      type: s.type,
      payload: s.payload,
    }));
  },
});

/** Delete signals after applying them, keeping the table small (research D5). Recipient only. */
export const consume = mutation({
  args: { signalIds: v.array(v.id("signals")) },
  handler: async (ctx, args) => {
    const caller = await getCaller(ctx);
    for (const id of args.signalIds) {
      const s = await ctx.db.get(id);
      if (s !== null && s.toUserId === caller) await ctx.db.delete(id);
    }
    return { ok: true as const };
  },
});
