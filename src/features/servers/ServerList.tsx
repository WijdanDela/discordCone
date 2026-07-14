import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { errorMessage } from "../../lib/errors";

/** Server rail: list of the caller's servers + create-server form (FR-006, FR-015). */
export function ServerList({
  activeServerId,
  homeActive,
  onHome,
  onSelect,
}: {
  activeServerId: Id<"servers"> | null;
  homeActive: boolean;
  onHome: () => void;
  onSelect: (serverId: Id<"servers">) => void;
}) {
  const servers = useQuery(api.servers.listMine);
  const createServer = useMutation(api.servers.create);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function onCreate() {
    setError(null);
    try {
      const { serverId } = await createServer({
        name,
        imageUrl: imageUrl.trim() === "" ? null : imageUrl.trim(),
      });
      setName("");
      setImageUrl("");
      setCreating(false);
      onSelect(serverId);
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <div className="server-list">
      <button
        className={`server-icon ${homeActive ? "active" : ""}`}
        title="Direct messages"
        onClick={onHome}
      >
        DM
      </button>
      <div className="rail-divider" />
      {servers?.map((s) => (
        <button
          key={s.serverId}
          className={`server-icon ${activeServerId === s.serverId ? "active" : ""}`}
          title={s.name}
          onClick={() => onSelect(s.serverId)}
        >
          {s.imageUrl ? <img src={s.imageUrl} alt="" /> : s.name.slice(0, 2).toUpperCase()}
        </button>
      ))}
      <button className="server-icon add" title="Create a server" onClick={() => setCreating(true)}>
        +
      </button>

      {creating && (
        <div className="modal">
          <div className="panel">
            <h2>Create a server</h2>
            <label>Name</label>
            <input value={name} onChange={(e) => setName(e.target.value)} />
            <label>Image URL (optional)</label>
            <input
              value={imageUrl}
              placeholder="https://…"
              onChange={(e) => setImageUrl(e.target.value)}
            />
            {error && <div className="error">{error}</div>}
            <div className="row">
              <button onClick={onCreate}>Create</button>
              <button className="secondary" onClick={() => setCreating(false)}>
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
