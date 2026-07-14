import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { errorMessage } from "../../lib/errors";

/** Owner-only server administration: rename, delete, remove members (FR-011, FR-012, FR-013a). */
export function ServerSettings({
  serverId,
  onClose,
  onDeleted,
}: {
  serverId: Id<"servers">;
  onClose: () => void;
  onDeleted: () => void;
}) {
  const members = useQuery(api.servers.members, { serverId });
  const rename = useMutation(api.servers.rename);
  const removeServer = useMutation(api.servers.remove);
  const removeMember = useMutation(api.members.remove);
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function run(fn: () => Promise<unknown>) {
    setError(null);
    try {
      await fn();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <div className="panel">
      <h2>Server settings</h2>

      <label>Rename server</label>
      <div className="row">
        <input value={name} placeholder="New name" onChange={(e) => setName(e.target.value)} />
        <button
          onClick={() => {
            if (name.trim() === "") return;
            void run(async () => {
              await rename({ serverId, name });
              setName("");
            });
          }}
        >
          Rename
        </button>
      </div>

      <label>Members</label>
      <div className="member-admin">
        {members?.map((m) => (
          <div key={m.userId} className="row">
            <span>
              {m.displayName} {m.isOwner && <span className="badge">owner</span>}
            </span>
            {!m.isOwner && (
              <button
                className="link danger"
                onClick={() => {
                  if (window.confirm(`Remove ${m.displayName}?`)) {
                    void run(() => removeMember({ serverId, userId: m.userId }));
                  }
                }}
              >
                Remove
              </button>
            )}
          </div>
        ))}
      </div>

      {error && <div className="error">{error}</div>}

      <div className="row">
        <button className="secondary" onClick={onClose}>
          Close
        </button>
        <button
          className="danger"
          onClick={() => {
            if (window.confirm("Delete this server and everything in it? This cannot be undone.")) {
              void run(async () => {
                await removeServer({ serverId });
                onDeleted();
              });
            }
          }}
        >
          Delete server
        </button>
      </div>
    </div>
  );
}
