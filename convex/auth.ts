import { convexAuth } from "@convex-dev/auth/server";
import { Password } from "@convex-dev/auth/providers/Password";

/**
 * Convex Auth with the email/password provider (research D3, FR-001, FR-002).
 * `getAuthUserId(ctx)` (used in convex/lib/authz.ts) returns the signed-in user's
 * `Id<"users">`, which is the identity the authorization gates are built on.
 */
export const { auth, signIn, signOut, store, isAuthenticated } = convexAuth({
  providers: [Password],
});
