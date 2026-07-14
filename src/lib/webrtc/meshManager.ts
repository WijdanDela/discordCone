import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";

export type CallTarget = {
  scope: "channel" | "dm";
  channelId?: Id<"channels">;
  conversationId?: Id<"directConversations">;
};

type SignalType = "offer" | "answer" | "ice";

/**
 * Full-mesh WebRTC manager (research D4, D5). Holds one RTCPeerConnection per remote peer
 * and exchanges SDP/ICE through Convex `signaling.*`. To avoid offer glare, the peer with
 * the lexicographically smaller user id is the sole initiator for each pair; the other
 * side creates its connection when the offer arrives. ICE candidates that arrive before
 * the remote description are buffered.
 */
class Mesh {
  private pcs = new Map<string, RTCPeerConnection>();
  private pendingIce = new Map<string, RTCIceCandidateInit[]>();

  constructor(
    private selfId: string,
    private iceServers: RTCIceServer[],
    private localStream: MediaStream,
    private send: (toUserId: string, type: SignalType, payload: string) => void,
    private onStream: (userId: string, stream: MediaStream | null) => void,
  ) {}

  private ensurePeer(remoteId: string): RTCPeerConnection {
    let pc = this.pcs.get(remoteId);
    if (pc) return pc;
    pc = new RTCPeerConnection({ iceServers: this.iceServers });
    this.pcs.set(remoteId, pc);

    for (const track of this.localStream.getTracks()) {
      pc.addTrack(track, this.localStream);
    }

    const remoteStream = new MediaStream();
    pc.ontrack = (e) => {
      e.streams[0]?.getTracks().forEach((t) => remoteStream.addTrack(t));
      this.onStream(remoteId, remoteStream);
    };
    pc.onicecandidate = (e) => {
      if (e.candidate) this.send(remoteId, "ice", JSON.stringify(e.candidate));
    };
    pc.onconnectionstatechange = () => {
      if (pc && (pc.connectionState === "failed" || pc.connectionState === "closed")) {
        this.removePeer(remoteId);
      }
    };
    return pc;
  }

  /** Reconcile connections against the current peer list. */
  async sync(peerIds: string[]): Promise<void> {
    // Remove peers that left.
    for (const id of [...this.pcs.keys()]) {
      if (!peerIds.includes(id)) this.removePeer(id);
    }
    // Initiate toward new peers where we are the designated offerer.
    for (const remoteId of peerIds) {
      if (this.pcs.has(remoteId)) continue;
      if (this.selfId < remoteId) {
        const pc = this.ensurePeer(remoteId);
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        this.send(remoteId, "offer", JSON.stringify(offer));
      }
    }
  }

  async handleSignal(fromId: string, type: SignalType, payload: string): Promise<void> {
    if (type === "offer") {
      const pc = this.ensurePeer(fromId);
      await pc.setRemoteDescription(JSON.parse(payload) as RTCSessionDescriptionInit);
      await this.drainIce(fromId);
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      this.send(fromId, "answer", JSON.stringify(answer));
    } else if (type === "answer") {
      const pc = this.pcs.get(fromId);
      if (pc) {
        await pc.setRemoteDescription(JSON.parse(payload) as RTCSessionDescriptionInit);
        await this.drainIce(fromId);
      }
    } else {
      const candidate = JSON.parse(payload) as RTCIceCandidateInit;
      const pc = this.pcs.get(fromId);
      if (pc && pc.remoteDescription) {
        await pc.addIceCandidate(candidate).catch(() => undefined);
      } else {
        const queue = this.pendingIce.get(fromId) ?? [];
        queue.push(candidate);
        this.pendingIce.set(fromId, queue);
      }
    }
  }

  private async drainIce(fromId: string): Promise<void> {
    const pc = this.pcs.get(fromId);
    const queue = this.pendingIce.get(fromId);
    if (!pc || !queue) return;
    for (const c of queue) await pc.addIceCandidate(c).catch(() => undefined);
    this.pendingIce.delete(fromId);
  }

  private removePeer(remoteId: string): void {
    const pc = this.pcs.get(remoteId);
    if (pc) {
      pc.ontrack = null;
      pc.onicecandidate = null;
      pc.onconnectionstatechange = null;
      pc.close();
    }
    this.pcs.delete(remoteId);
    this.pendingIce.delete(remoteId);
    this.onStream(remoteId, null);
  }

  close(): void {
    for (const id of [...this.pcs.keys()]) this.removePeer(id);
  }
}

/**
 * React hook wiring the mesh to Convex signaling. Returns remote streams keyed by user id.
 * Only runs once local media is available (so peer connections have tracks to publish).
 */
export function useMesh(
  active: boolean,
  target: CallTarget,
  selfId: Id<"users">,
  peerIds: Id<"users">[],
  localStream: MediaStream | null,
  iceServers: RTCIceServer[],
): Record<string, MediaStream> {
  const sendSignal = useMutation(api.signaling.send);
  const consumeSignals = useMutation(api.signaling.consume);
  const inbox = useQuery(
    api.signaling.inbox,
    active
      ? {
          scope: target.scope,
          channelId: target.channelId,
          conversationId: target.conversationId,
        }
      : "skip",
  );

  const meshRef = useRef<Mesh | null>(null);
  const [streams, setStreams] = useState<Record<string, MediaStream>>({});

  // Create / tear down the mesh with the call session.
  useEffect(() => {
    if (!active || !localStream) return;
    const mesh = new Mesh(
      selfId,
      iceServers,
      localStream,
      (toUserId, type, payload) =>
        void sendSignal({
          scope: target.scope,
          channelId: target.channelId,
          conversationId: target.conversationId,
          toUserId: toUserId as Id<"users">,
          type,
          payload,
        }),
      (userId, stream) =>
        setStreams((prev) => {
          const next = { ...prev };
          if (stream) next[userId] = stream;
          else delete next[userId];
          return next;
        }),
    );
    meshRef.current = mesh;
    return () => {
      mesh.close();
      meshRef.current = null;
      setStreams({});
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, localStream, selfId]);

  // Reconcile peers as the roster changes.
  useEffect(() => {
    if (!meshRef.current) return;
    void meshRef.current.sync(peerIds.map((id) => id as string));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [peerIds.join(","), localStream]);

  // Apply and then clear inbound signals.
  useEffect(() => {
    const mesh = meshRef.current;
    if (!mesh || !inbox || inbox.length === 0) return;
    (async () => {
      for (const s of inbox) {
        await mesh.handleSignal(s.fromUserId as string, s.type, s.payload);
      }
      await consumeSignals({ signalIds: inbox.map((s) => s.signalId) });
    })().catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inbox]);

  return streams;
}
