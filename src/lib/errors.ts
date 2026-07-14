import { ConvexError } from "convex/values";

/** Human-readable messages for the stable error codes thrown by Convex functions. */
const MESSAGES: Record<string, string> = {
  Unauthenticated: "You need to sign in to do that.",
  NotFound: "That item no longer exists.",
  NotMember: "You are not a member of this server.",
  NotOwner: "Only the server owner can do that.",
  NotAuthor: "You can only edit or delete your own messages.",
  NotVisible: "You cannot view this user.",
  NoSharedServer: "You can only message people who share a server with you.",
  InvalidInvite: "This invite link is not valid.",
  InvalidName: "Please enter a name.",
  InvalidDisplayName: "Please enter a display name.",
  EmptyContent: "Message cannot be empty.",
};

export function errorMessage(err: unknown): string {
  if (err instanceof ConvexError) {
    const data = err.data as { code?: string } | undefined;
    if (data?.code) {
      return MESSAGES[data.code] ?? data.code;
    }
  }
  return "Something went wrong. Please try again.";
}
