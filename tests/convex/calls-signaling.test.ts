import { describe, it, expect } from "vitest";
import { api } from "../../convex/_generated/api";
import { testHarness, makeUser } from "./helpers";
import type { Id } from "../../convex/_generated/dataModel";

/**
 * T048 — call smoke test (server-side scope) + cap enforcement (Constitution V, FR-028,
 * FR-029, FR-033). Real WebRTC media is verified via the 2-browser manual procedure.
 */
async function serverWithVoiceChannel(memberCount: number) {
  const t = testHarness();
  const owner = await makeUser(t, "Owner");
  const { serverId } = await owner.as.mutation(api.servers.create, { name: "S" });
  const { token } = await owner.as.mutation(api.members.createInvite, { serverId });
  const { channelId } = await owner.as.mutation(api.channels.create, {
    serverId,
    name: "voice",
    kind: "voice",
  });
  const members = [];
  for (let i = 0; i < memberCount; i++) {
    const u = await makeUser(t, `M${i}`);
    await u.as.mutation(api.members.join, { token });
    members.push(u);
  }
  return { t, owner, channelId: channelId as Id<"channels">, members };
}

async function joinVoice(
  as: Awaited<ReturnType<typeof makeUser>>["as"],
  channelId: Id<"channels">,
) {
  return as.mutation(api.calls.join, {
    scope: "channel",
    channelId,
    micEnabled: true,
    cameraEnabled: true,
  });
}

describe("calls & signaling", () => {
  it("join → roster shows participant; leave → removed", async () => {
    const { channelId, members } = await serverWithVoiceChannel(1);
    const m = members[0];
    const { participantId } = await joinVoice(m.as, channelId);

    let roster = await m.as.query(api.calls.roster, { scope: "channel", channelId });
    expect(roster.map((p) => p.userId)).toContain(m.userId);

    await m.as.mutation(api.calls.leave, { participantId });
    roster = await m.as.query(api.calls.roster, { scope: "channel", channelId });
    expect(roster).toHaveLength(0);
  });

  it("rejects a 5th participant once the channel call is full (CallFull, FR-033)", async () => {
    const { channelId, members } = await serverWithVoiceChannel(5);
    for (let i = 0; i < 4; i++) await joinVoice(members[i].as, channelId);
    await expect(joinVoice(members[4].as, channelId)).rejects.toThrow();
  });

  it("signaling round-trips between two participants and is consumed", async () => {
    const { channelId, members } = await serverWithVoiceChannel(2);
    const [a, b] = members;
    await joinVoice(a.as, channelId);
    await joinVoice(b.as, channelId);

    await a.as.mutation(api.signaling.send, {
      scope: "channel",
      channelId,
      toUserId: b.userId,
      type: "offer",
      payload: "SDP",
    });

    let inbox = await b.as.query(api.signaling.inbox, { scope: "channel", channelId });
    expect(inbox).toHaveLength(1);
    expect(inbox[0].type).toBe("offer");

    await b.as.mutation(api.signaling.consume, { signalIds: [inbox[0].signalId] });
    inbox = await b.as.query(api.signaling.inbox, { scope: "channel", channelId });
    expect(inbox).toHaveLength(0);
  });

  it("a non-member cannot join or read the call roster", async () => {
    const { t, channelId } = await serverWithVoiceChannel(0);
    const outsider = await makeUser(t, "Outsider");
    await expect(joinVoice(outsider.as, channelId)).rejects.toThrow();
    await expect(
      outsider.as.query(api.calls.roster, { scope: "channel", channelId }),
    ).rejects.toThrow();
  });
});
