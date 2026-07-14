import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { errorMessage } from "../../lib/errors";

/** Join-via-invite screen: previews the server, then joins (FR-008, FR-009). */
export function JoinServer({
  token,
  onJoined,
  onCancel,
}: {
  token: string;
  onJoined: (serverId: Id<"servers">) => void;
  onCancel: () => void;
}) {
  const preview = useQuery(api.members.invitePreview, { token });
  const join = useMutation(api.members.join);
  const [error, setError] = useState<string | null>(null);
  const [joining, setJoining] = useState(false);

  if (preview === undefined) return <div className="panel">Loading invite…</div>;
  if ("invalid" in preview) {
    return (
      <div className="panel">
        <p className="error">This invite link is not valid.</p>
        <button onClick={onCancel}>Back</button>
      </div>
    );
  }

  async function doJoin() {
    setError(null);
    setJoining(true);
    try {
      const { serverId } = await join({ token });
      onJoined(serverId);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setJoining(false);
    }
  }

  return (
    <div className="panel">
      <h2>Join “{preview.serverName}”?</h2>
      {error && <div className="error">{error}</div>}
      <div className="row">
        <button disabled={joining} onClick={doJoin}>
          {joining ? "Joining…" : "Join server"}
        </button>
        <button className="secondary" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </div>
  );
}
