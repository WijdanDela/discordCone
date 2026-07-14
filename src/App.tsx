import { useEffect, useState } from "react";
import {
  Authenticated,
  Unauthenticated,
  AuthLoading,
  useMutation,
  useQuery,
} from "convex/react";
import { api } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import { usePresence } from "./lib/usePresence";
import { errorMessage } from "./lib/errors";
import { AuthScreen } from "./features/auth/AuthScreen";
import { ProfileSettings } from "./features/auth/ProfileSettings";
import { ServerList } from "./features/servers/ServerList";
import { MemberList } from "./features/servers/MemberList";
import { InvitePanel } from "./features/servers/InvitePanel";
import { JoinServer } from "./features/servers/JoinServer";
import { ServerSettings } from "./features/servers/ServerSettings";
import { ChannelList } from "./features/channels/ChannelList";
import { MessageList } from "./features/messages/MessageList";
import { CallRoom } from "./features/call/CallRoom";
import { DmView } from "./features/dm/DmView";

/** Reads an `/invite/:token` path, if present. */
function useInviteToken(): [string | null, () => void] {
  const [token, setToken] = useState<string | null>(() => {
    const match = window.location.pathname.match(/^\/invite\/(.+)$/);
    return match ? (match[1] ?? null) : null;
  });
  const clear = () => {
    window.history.replaceState({}, "", "/");
    setToken(null);
  };
  return [token, clear];
}

type View =
  | { type: "server"; serverId: Id<"servers"> }
  | { type: "dm"; conversationId: Id<"directConversations"> | null }
  | { type: "home" };

function Workspace() {
  const ensureProfile = useMutation(api.users.ensureProfile);
  const startConversation = useMutation(api.directMessages.startConversation);
  const servers = useQuery(api.servers.listMine);
  const [view, setView] = useState<View>({ type: "home" });
  const [channelId, setChannelId] = useState<Id<"channels"> | null>(null);
  const [channelKind, setChannelKind] = useState<"text" | "voice">("text");
  const [showProfile, setShowProfile] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [inviteToken, clearInvite] = useInviteToken();

  usePresence(true);

  useEffect(() => {
    void ensureProfile({});
  }, [ensureProfile]);

  const activeServerId = view.type === "server" ? view.serverId : null;
  const isOwner =
    activeServerId !== null &&
    (servers?.find((s) => s.serverId === activeServerId)?.isOwner ?? false);

  function openServer(id: Id<"servers">) {
    setView({ type: "server", serverId: id });
    setChannelId(null);
    setChannelKind("text");
  }

  function selectChannel(id: Id<"channels">, kind: "text" | "voice") {
    setChannelId(id);
    setChannelKind(kind);
  }

  async function startDm(userId: Id<"users">) {
    setError(null);
    try {
      const { conversationId } = await startConversation({ otherUserId: userId });
      setView({ type: "dm", conversationId });
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  if (inviteToken) {
    return (
      <div className="centered">
        <JoinServer
          token={inviteToken}
          onJoined={(id) => {
            clearInvite();
            openServer(id);
          }}
          onCancel={clearInvite}
        />
      </div>
    );
  }

  return (
    <div className="workspace">
      <ServerList
        activeServerId={activeServerId}
        homeActive={view.type === "dm" || view.type === "home"}
        onHome={() => setView({ type: "dm", conversationId: null })}
        onSelect={openServer}
      />

      {view.type === "server" ? (
        <>
          <div className="sidebar">
            <div className="sidebar-head">
              <ChannelList
                serverId={view.serverId}
                activeChannelId={channelId}
                canManage={isOwner}
                onSelect={selectChannel}
              />
            </div>
            <InvitePanel serverId={view.serverId} />
            {isOwner && (
              <button className="link" onClick={() => setShowSettings(true)}>
                Server settings
              </button>
            )}
            <button className="link" onClick={() => setShowProfile(true)}>
              Profile &amp; settings
            </button>
          </div>

          <main className="main">
            {channelId ? (
              channelKind === "voice" ? (
                <CallRoom
                  key={channelId}
                  target={{ scope: "channel", channelId }}
                  onLeave={() => setChannelId(null)}
                />
              ) : (
                <MessageList channelId={channelId} />
              )
            ) : (
              <div className="empty">Select a channel</div>
            )}
          </main>

          <MemberList serverId={view.serverId} onStartDm={startDm} />
        </>
      ) : (
        <DmView
          initialConversationId={view.type === "dm" ? view.conversationId : null}
        />
      )}

      {error && <div className="toast error">{error}</div>}

      {showProfile && (
        <div className="modal">
          <ProfileSettings onClose={() => setShowProfile(false)} />
        </div>
      )}
      {showSettings && view.type === "server" && (
        <div className="modal">
          <ServerSettings
            serverId={view.serverId}
            onClose={() => setShowSettings(false)}
            onDeleted={() => {
              setShowSettings(false);
              setView({ type: "home" });
            }}
          />
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <>
      <AuthLoading>
        <div className="centered">Loading…</div>
      </AuthLoading>
      <Unauthenticated>
        <AuthScreen />
      </Unauthenticated>
      <Authenticated>
        <Workspace />
      </Authenticated>
    </>
  );
}
