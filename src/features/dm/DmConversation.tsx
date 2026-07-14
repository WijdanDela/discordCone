import { useState } from "react";
import { usePaginatedQuery, useMutation, useQuery } from "convex/react";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { MESSAGE_PAGE_SIZE } from "../../../convex/lib/constants";
import { errorMessage } from "../../lib/errors";
import { DmCallButton } from "./DmCallButton";
import { DmCall } from "../call/DmCall";

type OtherUser = { userId: Id<"users">; displayName: string; online: boolean };

/** Real-time 1:1 conversation view with edit/delete and a 1:1 video call (FR-027, FR-032). */
export function DmConversation({
  conversationId,
  other,
}: {
  conversationId: Id<"directConversations">;
  other: OtherUser;
}) {
  const me = useQuery(api.users.me);
  const roster = useQuery(api.calls.roster, { scope: "dm", conversationId });
  const [inCall, setInCall] = useState(false);
  const inRoster = (roster ?? []).some((p) => p.userId === me?.userId);
  const incoming = !inCall && !inRoster && (roster ?? []).length > 0;
  const { results, status, loadMore } = usePaginatedQuery(
    api.directMessages.messages,
    { conversationId },
    { initialNumItems: MESSAGE_PAGE_SIZE },
  );
  const send = useMutation(api.directMessages.send);
  const editMessage = useMutation(api.directMessages.edit);
  const removeMessage = useMutation(api.directMessages.remove);
  const [content, setContent] = useState("");
  const [editingId, setEditingId] = useState<Id<"directMessages"> | null>(null);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);

  const ordered = [...results].reverse();

  async function run(fn: () => Promise<unknown>) {
    setError(null);
    try {
      await fn();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  if (inCall) {
    return (
      <DmCall conversationId={conversationId} other={other} onClose={() => setInCall(false)} />
    );
  }

  return (
    <div className="message-list">
      <div className="dm-header">
        <span>{other.displayName}</span>
        {incoming ? (
          <button className="call-start" onClick={() => setInCall(true)}>
            📞 Answer call
          </button>
        ) : (
          <DmCallButton onStart={() => setInCall(true)} />
        )}
      </div>
      {status === "CanLoadMore" && (
        <div className="history">
          <button className="link" onClick={() => loadMore(MESSAGE_PAGE_SIZE)}>
            Load older messages
          </button>
        </div>
      )}
      {error && <div className="error">{error}</div>}
      <ul>
        {ordered.map((m) => {
          const mine = me?.userId === m.authorId;
          return (
            <li key={m.messageId} className="message">
              {m.authorAvatar && <img className="avatar" src={m.authorAvatar} alt="" />}
              <div className="message-body">
                <div className="message-head">
                  <span className="author">{m.authorName}</span>
                  <span className="time">{new Date(m.createdAt).toLocaleString()}</span>
                  {m.edited && <span className="edited">(edited)</span>}
                </div>
                {editingId === m.messageId ? (
                  <div className="row">
                    <input value={draft} onChange={(e) => setDraft(e.target.value)} />
                    <button
                      onClick={() =>
                        void run(async () => {
                          await editMessage({ messageId: m.messageId, content: draft });
                          setEditingId(null);
                        })
                      }
                    >
                      Save
                    </button>
                    <button className="secondary" onClick={() => setEditingId(null)}>
                      Cancel
                    </button>
                  </div>
                ) : (
                  <div className="content">{m.content}</div>
                )}
                {mine && editingId !== m.messageId && (
                  <div className="message-actions">
                    <button
                      className="link"
                      onClick={() => {
                        setEditingId(m.messageId);
                        setDraft(m.content);
                      }}
                    >
                      Edit
                    </button>
                    <button
                      className="link danger"
                      onClick={() => void run(() => removeMessage({ messageId: m.messageId }))}
                    >
                      Delete
                    </button>
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      <form
        className="composer"
        onSubmit={(e) => {
          e.preventDefault();
          if (content.trim() === "") return;
          const text = content;
          setContent("");
          void run(() => send({ conversationId, content: text })).catch(() => setContent(text));
        }}
      >
        <input
          value={content}
          placeholder="Message"
          onChange={(e) => setContent(e.target.value)}
        />
        <button type="submit">Send</button>
      </form>
    </div>
  );
}
