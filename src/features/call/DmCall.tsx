import { useQuery } from "convex/react";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { CallRoom } from "./CallRoom";
import { RingingBanner, useRing } from "./RingingState";

/**
 * Active 1:1 DM call overlay (FR-032, FR-032a). Renders the shared CallRoom and, for the
 * caller, a ring banner that resolves to "not answered" if the callee stays offline or
 * doesn't join within ~30s.
 */
export function DmCall({
  conversationId,
  other,
  onClose,
}: {
  conversationId: Id<"directConversations">;
  other: { userId: Id<"users">; displayName: string; online: boolean };
  onClose: () => void;
}) {
  const roster = useQuery(api.calls.roster, { scope: "dm", conversationId });
  const answered = (roster ?? []).some((p) => p.userId === other.userId);
  const outcome = useRing(other.online, answered);

  return (
    <div className="call-overlay">
      <CallRoom target={{ scope: "dm", conversationId }} onLeave={onClose} />
      <RingingBanner name={other.displayName} outcome={outcome} onCancel={onClose} />
    </div>
  );
}
