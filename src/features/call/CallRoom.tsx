import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { errorMessage } from "../../lib/errors";
import { useLocalMedia } from "../../lib/webrtc/useLocalMedia";
import { useMesh, type CallTarget } from "../../lib/webrtc/meshManager";

/** A single video tile (local or remote). */
function VideoTile({
  stream,
  label,
  muted,
  micOn,
  cameraOn,
  speaking,
}: {
  stream: MediaStream | null;
  label: string;
  muted: boolean;
  micOn: boolean;
  cameraOn: boolean;
  speaking: boolean;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    if (ref.current && stream) ref.current.srcObject = stream;
  }, [stream]);
  return (
    <div className={`tile ${speaking ? "speaking" : ""}`}>
      <video ref={ref} autoPlay playsInline muted={muted} />
      {!cameraOn && <div className="tile-avatar">{label.slice(0, 2).toUpperCase()}</div>}
      <div className="tile-label">
        {label} {micOn ? "🎤" : "🔇"}
      </div>
    </div>
  );
}

/**
 * A live voice/video call for a voice channel or DM (FR-028–FR-033). Joins on mount,
 * publishes local media over a WebRTC mesh, renders participant tiles with speaking/mute
 * states, and leaves on unmount or when the user clicks Leave.
 */
export function CallRoom({
  target,
  onLeave,
}: {
  target: CallTarget;
  onLeave: () => void;
}) {
  const me = useQuery(api.users.me);
  const join = useMutation(api.calls.join);
  const leaveCall = useMutation(api.calls.leave);
  const setMediaState = useMutation(api.calls.setMediaState);
  const roster = useQuery(api.calls.roster, {
    scope: target.scope,
    channelId: target.channelId,
    conversationId: target.conversationId,
  });

  const [participantId, setParticipantId] = useState<Id<"callParticipants"> | null>(null);
  const [iceServers, setIceServers] = useState<RTCIceServer[]>([]);
  const [error, setError] = useState<string | null>(null);
  const local = useLocalMedia(true);
  const joinedRef = useRef(false);

  // Join once.
  useEffect(() => {
    if (joinedRef.current) return;
    joinedRef.current = true;
    join({
      scope: target.scope,
      channelId: target.channelId,
      conversationId: target.conversationId,
      micEnabled: true,
      cameraEnabled: true,
    })
      .then((res) => {
        setParticipantId(res.participantId);
        setIceServers(res.iceServers as RTCIceServer[]);
      })
      .catch((err) => setError(errorMessage(err)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const selfId = me?.userId ?? null;
  const peerIds = (roster ?? [])
    .filter((p) => p.userId !== selfId)
    .map((p) => p.userId);

  const remoteStreams = useMesh(
    participantId !== null && selfId !== null,
    target,
    (selfId ?? "") as Id<"users">,
    peerIds,
    local.stream,
    iceServers,
  );

  // Mirror local mic/camera/speaking state to the backend so peers see it.
  useEffect(() => {
    if (participantId === null) return;
    void setMediaState({
      participantId,
      micEnabled: local.micEnabled,
      cameraEnabled: local.cameraEnabled,
      speaking: local.speaking,
    });
  }, [participantId, local.micEnabled, local.cameraEnabled, local.speaking, setMediaState]);

  function leave() {
    if (participantId !== null) void leaveCall({ participantId });
    onLeave();
  }

  // Leave on unmount.
  useEffect(() => {
    return () => {
      if (participantId !== null) void leaveCall({ participantId });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [participantId]);

  if (error) {
    return (
      <div className="call-room">
        <div className="error">{error}</div>
        <button onClick={onLeave}>Back</button>
      </div>
    );
  }

  const remoteById = new Map((roster ?? []).map((p) => [p.userId, p]));

  return (
    <div className="call-room">
      {local.error && <div className="error">Media: {local.error}</div>}
      <div className="tiles">
        <VideoTile
          stream={local.stream}
          label="You"
          muted
          micOn={local.micEnabled}
          cameraOn={local.cameraEnabled}
          speaking={local.speaking}
        />
        {peerIds.map((id) => {
          const p = remoteById.get(id);
          return (
            <VideoTile
              key={id}
              stream={remoteStreams[id] ?? null}
              label={p?.displayName ?? "Peer"}
              muted={false}
              micOn={p?.micEnabled ?? false}
              cameraOn={p?.cameraEnabled ?? false}
              speaking={p?.speaking ?? false}
            />
          );
        })}
      </div>
      <div className="call-controls">
        <button className="secondary" onClick={local.toggleMic}>
          {local.micEnabled ? "Mute" : "Unmute"}
        </button>
        <button className="secondary" onClick={local.toggleCamera}>
          {local.cameraEnabled ? "Camera off" : "Camera on"}
        </button>
        <button className="danger" onClick={leave}>
          Leave
        </button>
      </div>
    </div>
  );
}
