import { useEffect, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { errorMessage } from "../../lib/errors";

/**
 * Channel sidebar for the active server (FR-015). When the caller owns the server, it
 * also exposes create/rename/delete controls (FR-016, FR-017).
 */
export function ChannelList({
  serverId,
  activeChannelId,
  canManage,
  onSelect,
}: {
  serverId: Id<"servers">;
  activeChannelId: Id<"channels"> | null;
  canManage: boolean;
  onSelect: (channelId: Id<"channels">, kind: "text" | "voice") => void;
}) {
  const channels = useQuery(api.channels.list, { serverId });
  const createChannel = useMutation(api.channels.create);
  const renameChannel = useMutation(api.channels.rename);
  const removeChannel = useMutation(api.channels.remove);
  const [newName, setNewName] = useState("");
  const [newKind, setNewKind] = useState<"text" | "voice">("text");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (channels && channels.length > 0 && activeChannelId === null) {
      const first = channels.find((c) => c.kind === "text") ?? channels[0];
      if (first) onSelect(first.channelId, first.kind);
    }
  }, [channels, activeChannelId, onSelect]);

  if (channels === undefined) return <div className="channel-list">Loading…</div>;

  async function run(fn: () => Promise<unknown>) {
    setError(null);
    try {
      await fn();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <div className="channel-list">
      {channels.map((c) => (
        <div key={c.channelId} className="channel-row">
          <button
            className={`channel ${activeChannelId === c.channelId ? "active" : ""}`}
            onClick={() => onSelect(c.channelId, c.kind)}
          >
            {c.kind === "voice" ? "🔊" : "#"} {c.name}
          </button>
          {canManage && (
            <span className="channel-admin">
              <button
                className="link"
                title="Rename"
                onClick={() => {
                  const name = window.prompt("Rename channel", c.name);
                  if (name) void run(() => renameChannel({ channelId: c.channelId, name }));
                }}
              >
                ✎
              </button>
              <button
                className="link danger"
                title="Delete"
                onClick={() => {
                  if (window.confirm(`Delete #${c.name} and all its messages?`)) {
                    void run(() => removeChannel({ channelId: c.channelId }));
                  }
                }}
              >
                ✕
              </button>
            </span>
          )}
        </div>
      ))}

      {canManage && (
        <div className="channel-create">
          <input
            value={newName}
            placeholder="New channel name"
            onChange={(e) => setNewName(e.target.value)}
          />
          <select value={newKind} onChange={(e) => setNewKind(e.target.value as "text" | "voice")}>
            <option value="text">Text</option>
            <option value="voice">Voice</option>
          </select>
          <button
            onClick={() => {
              if (newName.trim() === "") return;
              void run(async () => {
                await createChannel({ serverId, name: newName, kind: newKind });
                setNewName("");
              });
            }}
          >
            Add
          </button>
        </div>
      )}
      {error && <div className="error">{error}</div>}
    </div>
  );
}
