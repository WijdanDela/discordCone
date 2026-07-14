import { useState } from "react";
import { useQuery } from "convex/react";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { PresenceDot } from "../../components/PresenceDot";
import { DmConversation } from "./DmConversation";

/** Direct-messages home: conversation list + the selected conversation (FR-025, FR-027). */
export function DmView({
  initialConversationId,
}: {
  initialConversationId: Id<"directConversations"> | null;
}) {
  const conversations = useQuery(api.directMessages.listConversations);
  const [activeId, setActiveId] = useState<Id<"directConversations"> | null>(
    initialConversationId,
  );

  const active = activeId ?? initialConversationId;
  const activeConvo = conversations?.find((c) => c.conversationId === active);

  return (
    <>
      <div className="sidebar">
        <h3>Direct Messages</h3>
        {conversations === undefined && <div>Loading…</div>}
        {conversations?.length === 0 && (
          <p className="muted">Start a DM from a server member list.</p>
        )}
        {conversations?.map((c) => (
          <button
            key={c.conversationId}
            className={`channel ${active === c.conversationId ? "active" : ""}`}
            onClick={() => setActiveId(c.conversationId)}
          >
            <PresenceDot online={c.otherUser.online} /> {c.otherUser.displayName}
          </button>
        ))}
      </div>
      <main className="main">
        {active && activeConvo ? (
          <DmConversation
            conversationId={active}
            other={{
              userId: activeConvo.otherUser.userId,
              displayName: activeConvo.otherUser.displayName,
              online: activeConvo.otherUser.online,
            }}
          />
        ) : (
          <div className="empty">Select a conversation</div>
        )}
      </main>
    </>
  );
}
