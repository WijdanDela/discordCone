import { useState } from "react";
import { usePaginatedQuery, useMutation, useQuery } from "convex/react";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { MESSAGE_PAGE_SIZE } from "../../../convex/lib/constants";
import { errorMessage } from "../../lib/errors";
import { Composer } from "./Composer";
import { History } from "./History";
import { TypingIndicator } from "./TypingIndicator";

/** Live message view for a text channel (FR-019, FR-020, FR-021, FR-022, FR-023). */
export function MessageList({ channelId }: { channelId: Id<"channels"> }) {
  const me = useQuery(api.users.me);
  const { results, status, loadMore } = usePaginatedQuery(
    api.messages.list,
    { channelId },
    { initialNumItems: MESSAGE_PAGE_SIZE },
  );
  const editMessage = useMutation(api.messages.edit);
  const removeMessage = useMutation(api.messages.remove);
  const [editingId, setEditingId] = useState<Id<"messages"> | null>(null);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);

  // `results` is newest-first (query orders desc); render oldest-first.
  const ordered = [...results].reverse();

  async function saveEdit(id: Id<"messages">) {
    setError(null);
    try {
      await editMessage({ messageId: id, content: draft });
      setEditingId(null);
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <div className="message-list">
      <History
        canLoadMore={status === "CanLoadMore"}
        loading={status === "LoadingMore"}
        onLoadMore={() => loadMore(MESSAGE_PAGE_SIZE)}
      />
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
                    <button onClick={() => void saveEdit(m.messageId)}>Save</button>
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
                      onClick={() => void removeMessage({ messageId: m.messageId })}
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
      <TypingIndicator channelId={channelId} />
      <Composer channelId={channelId} />
    </div>
  );
}
