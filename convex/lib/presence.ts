import { Id } from "../_generated/dataModel";
import { QueryCtx } from "../_generated/server";
import { ONLINE_WINDOW_MS } from "./constants";

/**
 * Derived online status (FR-005, SC-003): a user is online if any of their sessions has
 * a `lastSeen` within the ≤10s window. Handles the multi-session edge case (online until
 * the last session goes stale).
 */
export async function isOnline(
  ctx: QueryCtx,
  userId: Id<"users">,
  now: number,
): Promise<boolean> {
  const sessions = await ctx.db
    .query("presence")
    .withIndex("by_user", (q) => q.eq("userId", userId))
    .collect();
  const threshold = now - ONLINE_WINDOW_MS;
  return sessions.some((s) => s.lastSeen >= threshold);
}
