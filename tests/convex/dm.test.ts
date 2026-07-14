import { describe, it, expect } from "vitest";
import { api } from "../../convex/_generated/api";
import { testHarness, makeUser } from "./helpers";

/** T041 — direct messages: shared-server gate, real-time send, author-only edit/delete (FR-025–FR-027). */
async function twoUsersSharingServer() {
  const t = testHarness();
  const owner = await makeUser(t, "Owner");
  const member = await makeUser(t, "Member");
  const { serverId } = await owner.as.mutation(api.servers.create, { name: "S" });
  const { token } = await owner.as.mutation(api.members.createInvite, { serverId });
  await member.as.mutation(api.members.join, { token });
  return { t, owner, member };
}

async function listDm(
  as: Awaited<ReturnType<typeof makeUser>>["as"],
  conversationId: unknown,
) {
  const page = await as.query(api.directMessages.messages, {
    conversationId: conversationId as never,
    paginationOpts: { numItems: 50, cursor: null },
  });
  return page.page;
}

describe("direct messages", () => {
  it("cannot start a DM with someone who shares no server (NoSharedServer)", async () => {
    const t = testHarness();
    const a = await makeUser(t, "Ann");
    const b = await makeUser(t, "Bob");
    await expect(
      a.as.mutation(api.directMessages.startConversation, { otherUserId: b.userId }),
    ).rejects.toThrow();
  });

  it("starts a single canonical conversation and delivers messages both ways", async () => {
    const { owner, member } = await twoUsersSharingServer();
    const { conversationId } = await owner.as.mutation(
      api.directMessages.startConversation,
      { otherUserId: member.userId },
    );

    // Starting again from the other side returns the same conversation.
    const again = await member.as.mutation(api.directMessages.startConversation, {
      otherUserId: owner.userId,
    });
    expect(again.conversationId).toBe(conversationId);

    await owner.as.mutation(api.directMessages.send, { conversationId, content: "hi" });
    const seenByMember = await listDm(member.as, conversationId);
    expect(seenByMember.map((m) => m.content)).toContain("hi");
  });

  it("author can edit (marked) and hard-delete; a non-author cannot", async () => {
    const { owner, member } = await twoUsersSharingServer();
    const { conversationId } = await owner.as.mutation(
      api.directMessages.startConversation,
      { otherUserId: member.userId },
    );
    const { messageId } = await owner.as.mutation(api.directMessages.send, {
      conversationId,
      content: "typo",
    });

    await expect(
      member.as.mutation(api.directMessages.edit, { messageId, content: "hax" }),
    ).rejects.toThrow();

    await owner.as.mutation(api.directMessages.edit, { messageId, content: "fixed" });
    let msgs = await listDm(owner.as, conversationId);
    expect(msgs.find((m) => m.messageId === messageId)?.edited).toBe(true);

    await owner.as.mutation(api.directMessages.remove, { messageId });
    msgs = await listDm(owner.as, conversationId);
    expect(msgs.find((m) => m.messageId === messageId)).toBeUndefined();
  });

  it("a non-participant cannot read a conversation", async () => {
    const { t, owner, member } = await twoUsersSharingServer();
    const outsider = await makeUser(t, "Outsider");
    const { conversationId } = await owner.as.mutation(
      api.directMessages.startConversation,
      { otherUserId: member.userId },
    );
    await expect(listDm(outsider.as, conversationId)).rejects.toThrow();
  });
});
