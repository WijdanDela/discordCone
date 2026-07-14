import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { useAuthActions } from "@convex-dev/auth/react";
import { api } from "../../../convex/_generated/api";
import { errorMessage } from "../../lib/errors";

/** Edit display name + avatar URL, and sign out (FR-004, FR-002). */
export function ProfileSettings({ onClose }: { onClose: () => void }) {
  const me = useQuery(api.users.me);
  const updateProfile = useMutation(api.users.updateProfile);
  const { signOut } = useAuthActions();
  const [displayName, setDisplayName] = useState<string | null>(null);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  if (me === undefined) return <div className="panel">Loading…</div>;
  if (me === null) return null;

  const nameValue = displayName ?? me.displayName ?? "";
  const avatarValue = avatarUrl ?? me.avatarUrl ?? "";

  async function onSave() {
    setError(null);
    setSaved(false);
    try {
      await updateProfile({
        displayName: nameValue,
        avatarUrl: avatarValue.trim() === "" ? null : avatarValue.trim(),
      });
      setSaved(true);
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <div className="panel">
      <h2>Profile</h2>
      <label>Display name</label>
      <input value={nameValue} onChange={(e) => setDisplayName(e.target.value)} />
      <label>Avatar image URL</label>
      <input
        value={avatarValue}
        placeholder="https://…"
        onChange={(e) => setAvatarUrl(e.target.value)}
      />
      {error && <div className="error">{error}</div>}
      {saved && <div className="success">Saved.</div>}
      <div className="row">
        <button onClick={onSave}>Save</button>
        <button className="secondary" onClick={onClose}>
          Close
        </button>
      </div>
      <button className="danger" onClick={() => void signOut()}>
        Sign out
      </button>
    </div>
  );
}
