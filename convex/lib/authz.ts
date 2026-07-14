import { getAuthUserId } from "@convex-dev/auth/server";
import { ConvexError } from "convex/values";
import { Doc, Id } from "../_generated/dataModel";
import { QueryCtx } from "../_generated/server";

/**
 * Shared authorization helpers (FR-034). Every non-public function resolves the caller
 * through these and enforces the relevant gate BEFORE any read/effect. Failures throw a
 * ConvexError with a stable `code` the client maps to a message.
 */

export type AuthzCode =
  | "Unauthenticated"
  | "NotFound"
  | "NotMember"
  | "NotOwner"
  | "NotAuthor"
  | "NotVisible"
  | "NoSharedServer";

export function fail(code: AuthzCode): never {
  throw new ConvexError({ code });
}

/** The signed-in user's id, or throw Unauthenticated. */
export async function getCaller(ctx: QueryCtx): Promise<Id<"users">> {
  const userId = await getAuthUserId(ctx);
  if (userId === null) fail("Unauthenticated");
  return userId;
}

/** The signed-in user's profile document, or throw. */
export async function getCallerUser(ctx: QueryCtx): Promise<Doc<"users">> {
  const userId = await getCaller(ctx);
  const user = await ctx.db.get(userId);
  if (user === null) fail("Unauthenticated");
  return user;
}

/** True if `userId` has an active membership in `serverId`. */
export async function isMember(
  ctx: QueryCtx,
  serverId: Id<"servers">,
  userId: Id<"users">,
): Promise<boolean> {
  const membership = await ctx.db
    .query("memberships")
    .withIndex("by_server_and_user", (q) =>
      q.eq("serverId", serverId).eq("userId", userId),
    )
    .unique();
  return membership !== null;
}

/** Require the caller to be a member of `serverId`; returns the caller id. */
export async function assertMember(
  ctx: QueryCtx,
  serverId: Id<"servers">,
): Promise<Id<"users">> {
  const userId = await getCaller(ctx);
  if (!(await isMember(ctx, serverId, userId))) fail("NotMember");
  return userId;
}

/** Require the caller to be the owner of `serverId`; returns the server doc. */
export async function assertOwner(
  ctx: QueryCtx,
  serverId: Id<"servers">,
): Promise<Doc<"servers">> {
  const userId = await getCaller(ctx);
  const server = await ctx.db.get(serverId);
  if (server === null) fail("NotFound");
  if (server.ownerId !== userId) fail("NotOwner");
  return server;
}

/** Resolve the server a channel belongs to (or throw NotFound). */
export async function getChannelServer(
  ctx: QueryCtx,
  channelId: Id<"channels">,
): Promise<{ channel: Doc<"channels">; server: Doc<"servers"> }> {
  const channel = await ctx.db.get(channelId);
  if (channel === null) fail("NotFound");
  const server = await ctx.db.get(channel.serverId);
  if (server === null) fail("NotFound");
  return { channel, server };
}

/**
 * Require the caller to be the author of a message (channel or direct).
 * Returns null-safe: throws NotFound if the message is gone (delete-wins), NotAuthor
 * if someone else authored it.
 */
export async function assertAuthor(
  ctx: QueryCtx,
  authorId: Id<"users"> | undefined,
): Promise<Id<"users">> {
  const userId = await getCaller(ctx);
  if (authorId === undefined) fail("NotFound");
  if (authorId !== userId) fail("NotAuthor");
  return userId;
}

/** True if the two users share at least one server (FR-026). */
export async function shareAServer(
  ctx: QueryCtx,
  a: Id<"users">,
  b: Id<"users">,
): Promise<boolean> {
  const aServers = await ctx.db
    .query("memberships")
    .withIndex("by_user", (q) => q.eq("userId", a))
    .collect();
  const aSet = new Set(aServers.map((m) => m.serverId));
  const bServers = await ctx.db
    .query("memberships")
    .withIndex("by_user", (q) => q.eq("userId", b))
    .collect();
  return bServers.some((m) => aSet.has(m.serverId));
}
