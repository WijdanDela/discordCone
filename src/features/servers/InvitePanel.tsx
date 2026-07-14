import { useState } from "react";
import { useMutation } from "convex/react";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { errorMessage } from "../../lib/errors";

/** Generate and copy an invite link for a server (FR-007). Owner-only (enforced server-side). */
export function InvitePanel({ serverId }: { serverId: Id<"servers"> }) {
  const createInvite = useMutation(api.members.createInvite);
  const [link, setLink] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  async function generate() {
    setError(null);
    setCopied(false);
    try {
      const { token } = await createInvite({ serverId });
      setLink(`${window.location.origin}/invite/${token}`);
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <div className="invite-panel">
      <button onClick={generate}>Create invite link</button>
      {error && <div className="error">{error}</div>}
      {link && (
        <div className="row">
          <input readOnly value={link} onFocus={(e) => e.currentTarget.select()} />
          <button
            onClick={() => {
              void navigator.clipboard.writeText(link);
              setCopied(true);
            }}
          >
            {copied ? "Copied" : "Copy"}
          </button>
        </div>
      )}
    </div>
  );
}
