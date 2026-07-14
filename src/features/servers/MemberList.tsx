import { useQuery } from "convex/react";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { PresenceDot } from "../../components/PresenceDot";

/** Server member sidebar with live online status (FR-010) and a start-DM action (FR-025). */
export function MemberList({
  serverId,
  onStartDm,
}: {
  serverId: Id<"servers">;
  onStartDm: (userId: Id<"users">) => void;
}) {
  const me = useQuery(api.users.me);
  const members = useQuery(api.servers.members, { serverId });
  if (members === undefined) return <div className="member-list">Loading…</div>;
  const online = members.filter((m) => m.online);
  const offline = members.filter((m) => !m.online);
  return (
    <div className="member-list">
      <h3>Members — {members.length}</h3>
      {[...online, ...offline].map((m) => (
        <div key={m.userId} className="member">
          <PresenceDot online={m.online} />
          {m.avatarUrl && <img className="avatar sm" src={m.avatarUrl} alt="" />}
          <span>{m.displayName}</span>
          {m.isOwner && <span className="badge">owner</span>}
          {me && me.userId !== m.userId && (
            <button className="link" title="Message" onClick={() => onStartDm(m.userId)}>
              💬
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
