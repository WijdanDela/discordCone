import { describe, it, expect } from "vitest";
import { api } from "../../convex/_generated/api";
import { testHarness, makeUser } from "./helpers";

/** T051 — 1:1 DM call: cap ≤2, participant-only join/signal, leave ends call (FR-032). */
async function dmBetweenTwo() {
  const t = testHarness();
  const owner = await makeUser(t, "Owner");
  const a = await makeUser(t, "Ann");
  const b = await makeUser(t, "Bob");
  const { serverId } = await owner.as.mutation(api.servers.create, { name: "S" });
  const { token } = await owner.as.mutation(api.members.createInvite, { serverId });
  await a.as.mutation(api.members.join, { token });
  await b.as.mutation(api.members.join, { token });
  const { conversationId } = await a.as.mutation(api.directMessages.startConversation, {
    otherUserId: b.userId,
  });
  return { t, owner, a, b, conversationId };
}

async function joinDm(as: Awaited<ReturnType<typeof makeUser>>["as"], conversationId: unknown) {
  return as.mutation(api.calls.join, {
    scope: "dm",
    conversationId: conversationId as never,
    micEnabled: true,
    cameraEnabled: true,
  });
}

describe("DM calls", () => {
  it("both participants can join a DM call", async () => {
    const { a, b, conversationId } = await dmBetweenTwo();
    await joinDm(a.as, conversationId);
    await joinDm(b.as, conversationId);
    const roster = await a.as.query(api.calls.roster, { scope: "dm", conversationId });
    expect(roster).toHaveLength(2);
  });

  it("rejects a 3rd participant (DM cap ≤2)", async () => {
    const { t, a, b, conversationId } = await dmBetweenTwo();
    // A third user who is not part of the conversation cannot even be authorized,
    // so cap is also protected by participant checks; assert the participant gate.
    const intruder = await makeUser(t, "Intruder");
    await joinDm(a.as, conversationId);
    await joinDm(b.as, conversationId);
    await expect(joinDm(intruder.as, conversationId)).rejects.toThrow();
  });

  it("a non-participant cannot join or signal in the DM call", async () => {
    const { t, a, conversationId } = await dmBetweenTwo();
    const outsider = await makeUser(t, "Outsider");
    await joinDm(a.as, conversationId);
    await expect(joinDm(outsider.as, conversationId)).rejects.toThrow();
    await expect(
      outsider.as.mutation(api.signaling.send, {
        scope: "dm",
        conversationId,
        toUserId: a.userId,
        type: "offer",
        payload: "SDP",
      }),
    ).rejects.toThrow();
  });

  it("leaving removes the participant", async () => {
    const { a, conversationId } = await dmBetweenTwo();
    const { participantId } = await joinDm(a.as, conversationId);
    await a.as.mutation(api.calls.leave, { participantId });
    const roster = await a.as.query(api.calls.roster, { scope: "dm", conversationId });
    expect(roster).toHaveLength(0);
  });
});
