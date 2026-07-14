import { v, ConvexError } from "convex/values";
import { getAuthUserId } from "@convex-dev/auth/server";
import { mutation, query } from "./_generated/server";
import { getCaller, getCallerUser, fail, shareAServer } from "./lib/authz";
import { isOnline } from "./lib/presence";
import { Id } from "./_generated/dataModel";

function requireNonEmpty(name: string): string {
  const trimmed = name.trim();
  if (trimmed.length === 0) throw new ConvexError({ code: "InvalidDisplayName" });
  return trimmed;
}

/** Create or return the caller's profile after authentication (FR-001). */
export const ensureProfile = mutation({
  args: { displayName: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const user = await getCallerUser(ctx);
    if (user.displayName === undefined || user.displayName === null) {
      const fallback =
        args.displayName?.trim() ||
        user.name?.trim() ||
        user.email?.split("@")[0] ||
        "New User";
      await ctx.db.patch(user._id, {
        displayName: requireNonEmpty(fallback),
        avatarUrl: user.avatarUrl ?? user.image ?? null,
      });
    }
    const fresh = await ctx.db.get(user._id);
    return {
      userId: user._id,
      displayName: fresh?.displayName ?? null,
      avatarUrl: fresh?.avatarUrl ?? null,
    };
  },
});

/** Update the caller's display name and/or avatar URL (FR-004). */
export const updateProfile = mutation({
  args: {
    displayName: v.optional(v.string()),
    avatarUrl: v.optional(v.union(v.string(), v.null())),
  },
  handler: async (ctx, args) => {
    const userId = await getCaller(ctx);
    const patch: { displayName?: string; avatarUrl?: string | null } = {};
    if (args.displayName !== undefined) patch.displayName = requireNonEmpty(args.displayName);
    if (args.avatarUrl !== undefined) patch.avatarUrl = args.avatarUrl;
    await ctx.db.patch(userId, patch);
    const fresh = await ctx.db.get(userId);
    return {
      userId,
      displayName: fresh?.displayName ?? null,
      avatarUrl: fresh?.avatarUrl ?? null,
    };
  },
});

/** The caller's own profile (null if not signed in). */
export const me = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (userId === null) return null;
    const user = await ctx.db.get(userId);
    if (user === null) return null;
    return {
      userId: user._id,
      displayName: user.displayName ?? null,
      avatarUrl: user.avatarUrl ?? null,
      email: user.email ?? null,
    };
  },
});

/** Public profile of a user the caller can see (shares a server) with live online status. */
export const get = query({
  args: { userId: v.id("users") },
  handler: async (ctx, args) => {
    const caller = await getCaller(ctx);
    const target: Id<"users"> = args.userId;
    if (caller !== target && !(await shareAServer(ctx, caller, target))) {
      fail("NotVisible");
    }
    const user = await ctx.db.get(target);
    if (user === null) fail("NotFound");
    return {
      userId: user._id,
      displayName: user.displayName ?? null,
      avatarUrl: user.avatarUrl ?? null,
      online: await isOnline(ctx, target, Date.now()),
    };
  },
});
