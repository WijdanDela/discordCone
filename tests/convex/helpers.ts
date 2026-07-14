import { convexTest } from "convex-test";
import schema from "../../convex/schema";
import type { Id } from "../../convex/_generated/dataModel";

// convex-test needs the backend module map (Vite glob).
export const modules = import.meta.glob("../../convex/**/*.*s");

export function testHarness() {
  return convexTest(schema, modules);
}

type Harness = ReturnType<typeof testHarness>;

/**
 * Create a user row and return an identity-bound view of the harness.
 * @convex-dev/auth derives the user id from `identity.subject` (before the "|"), so we
 * mimic that here.
 */
export async function makeUser(
  t: Harness,
  displayName: string,
): Promise<{ userId: Id<"users">; as: Harness }> {
  const userId = await t.run(async (ctx) =>
    ctx.db.insert("users", {
      displayName,
      avatarUrl: null,
      email: `${displayName.toLowerCase()}@example.com`,
    }),
  );
  const as = t.withIdentity({ subject: `${userId}|session_${displayName}` });
  return { userId, as };
}
