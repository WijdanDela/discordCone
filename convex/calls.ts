import { v, ConvexError } from "convex/values";
import { mutation, query, QueryCtx } from "./_generated/server";
import { Id } from "./_generated/dataModel";
import { getCaller, assertMember, getChannelServer, fail } from "./lib/authz";
import { iceServers } from "./ice";

const CHANNEL_CAP = 4; // FR-029, FR-033
const DM_CAP = 2; // one-to-one DM calls

const scopeValidator = v.union(v.literal("channel"), v.literal("dm"));

type CallTarget = {
  scope: "channel" | "dm";
  channelId: Id<"channels"> | null;
  conversationId: Id<"directConversations"> | null;
};

/** Authorize the caller for a call target and return the participant cap. */
async function authorizeCall(
  ctx: QueryCtx,
  caller: Id<"users">,
  scope: "channel" | "dm",
  channelId: Id<"channels"> | null | undefined,
  conversationId: Id<"directConversations"> | null | undefined,
): Promise<{ cap: number; target: CallTarget }> {
  if (scope === "channel") {
    if (!channelId) fail("NotFound");
    const { channel } = await getChannelServer(ctx, channelId);
    if (channel.kind !== "voice") throw new ConvexError({ code: "NotVoiceChannel" });
    await assertMember(ctx, channel.serverId);
    return { cap: CHANNEL_CAP, target: { scope, channelId, conversationId: null } };
  }
  if (!conversationId) fail("NotFound");
  const convo = await ctx.db.get(conversationId);
  if (convo === null) fail("NotFound");
  if (convo.userA !== caller && convo.userB !== caller) fail("NotMember");
  return { cap: DM_CAP, target: { scope, channelId: null, conversationId } };
}

/** Current participants of a call target. */
async function rosterRows(ctx: QueryCtx, target: CallTarget) {
  if (target.scope === "channel") {
    return ctx.db
      .query("callParticipants")
      .withIndex("by_channel", (q) => q.eq("channelId", target.channelId))
      .collect();
  }
  return ctx.db
    .query("callParticipants")
    .withIndex("by_conversation", (q) => q.eq("conversationId", target.conversationId))
    .collect();
}

/**
 * Join a voice-channel or DM call (FR-028, FR-032, FR-033). Enforces the participant cap
 * and one-call-at-a-time (auto-leaves any prior call). Returns the ICE config for the
 * client's peer connections.
 */
export const join = mutation({
  args: {
    scope: scopeValidator,
    channelId: v.optional(v.id("channels")),
    conversationId: v.optional(v.id("directConversations")),
    micEnabled: v.boolean(),
    cameraEnabled: v.boolean(),
  },
  handler: async (ctx, args) => {
    const caller = await getCaller(ctx);
    const { cap, target } = await authorizeCall(
      ctx,
      caller,
      args.scope,
      args.channelId,
      args.conversationId,
    );

    const existing = await rosterRows(ctx, target);
    const already = existing.find((p) => p.userId === caller);
    if (already === undefined && existing.length >= cap) {
      throw new ConvexError({ code: "CallFull" });
    }

    // One call at a time: drop any of the caller's other participant rows.
    const mine = await ctx.db
      .query("callParticipants")
      .withIndex("by_user", (q) => q.eq("userId", caller))
      .collect();
    for (const p of mine) await ctx.db.delete(p._id);

    const participantId = await ctx.db.insert("callParticipants", {
      scope: target.scope,
      channelId: target.channelId,
      conversationId: target.conversationId,
      userId: caller,
      micEnabled: args.micEnabled,
      cameraEnabled: args.cameraEnabled,
      speaking: false,
      joinedAt: Date.now(),
    });
    return { participantId, iceServers: iceServers() };
  },
});

/** Leave a call (FR-028). Own participant row only. */
export const leave = mutation({
  args: { participantId: v.id("callParticipants") },
  handler: async (ctx, args) => {
    const caller = await getCaller(ctx);
    const row = await ctx.db.get(args.participantId);
    if (row !== null && row.userId === caller) {
      await ctx.db.delete(args.participantId);
      // Clean up any signaling the caller had pending in this call.
      const signals = await ctx.db.query("signals").collect();
      for (const s of signals) {
        if (s.fromUserId === caller || s.toUserId === caller) {
          if (
            (row.scope === "channel" && s.channelId === row.channelId) ||
            (row.scope === "dm" && s.conversationId === row.conversationId)
          ) {
            await ctx.db.delete(s._id);
          }
        }
      }
    }
    return { ok: true as const };
  },
});

/** Update own mic/camera/speaking state (FR-030, FR-031). */
export const setMediaState = mutation({
  args: {
    participantId: v.id("callParticipants"),
    micEnabled: v.optional(v.boolean()),
    cameraEnabled: v.optional(v.boolean()),
    speaking: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const caller = await getCaller(ctx);
    const row = await ctx.db.get(args.participantId);
    if (row === null || row.userId !== caller) fail("NotAuthor");
    const patch: { micEnabled?: boolean; cameraEnabled?: boolean; speaking?: boolean } = {};
    if (args.micEnabled !== undefined) patch.micEnabled = args.micEnabled;
    if (args.cameraEnabled !== undefined) patch.cameraEnabled = args.cameraEnabled;
    if (args.speaking !== undefined) patch.speaking = args.speaking;
    await ctx.db.patch(args.participantId, patch);
    return { ok: true as const };
  },
});

/** Live roster for a call, driving tiles and speaking/mute indicators (FR-029, FR-031). */
export const roster = query({
  args: {
    scope: scopeValidator,
    channelId: v.optional(v.id("channels")),
    conversationId: v.optional(v.id("directConversations")),
  },
  handler: async (ctx, args) => {
    const caller = await getCaller(ctx);
    const { target } = await authorizeCall(
      ctx,
      caller,
      args.scope,
      args.channelId,
      args.conversationId,
    );
    const rows = await rosterRows(ctx, target);
    return Promise.all(
      rows.map(async (p) => {
        const user = await ctx.db.get(p.userId);
        return {
          participantId: p._id,
          userId: p.userId,
          displayName: user?.displayName ?? "Unknown",
          avatarUrl: user?.avatarUrl ?? null,
          micEnabled: p.micEnabled,
          cameraEnabled: p.cameraEnabled,
          speaking: p.speaking,
        };
      }),
    );
  },
});
