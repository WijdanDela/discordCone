import { describe, it, expect } from "vitest";
import { api } from "../../convex/_generated/api";
import { testHarness, makeUser } from "./helpers";

/**
 * T031 — message smoke test + authorization (Constitution V, FR-018–FR-022, FR-021a).
 * Sets up a server with two members and its default channel.
 */
async function setup() {
  const t = testHarness();
  const owner = await makeUser(t, "Owner");
  const member = await makeUser(t, "Member");
  const { serverId, defaultChannelId } = await owner.as.mutation(api.servers.create, {
    name: "S",
  });
  const { token } = await owner.as.mutation(api.members.createInvite, { serverId });
  await member.as.mutation(api.members.join, { token });
  return { t, owner, member, channelId: defaultChannelId };
}

async function listMessages(as: Awaited<ReturnType<typeof setup>>["owner"]["as"], channelId: unknown) {
  const page = await as.query(api.messages.list, {
    channelId: channelId as never,
    paginationOpts: { numItems: 50, cursor: null },
  });
  return page.page;
}

describe("channel messages", () => {
  it("send → appears; edit → marked edited; delete → gone (hard delete)", async () => {
    const { owner, channelId } = await setup();
    const { messageId } = await owner.as.mutation(api.messages.send, {
      channelId,
      content: "hello",
    });

    let msgs = await listMessages(owner.as, channelId);
    expect(msgs.find((m) => m.messageId === messageId)?.content).toBe("hello");
    expect(msgs.find((m) => m.messageId === messageId)?.edited).toBe(false);

    await owner.as.mutation(api.messages.edit, { messageId, content: "hi there" });
    msgs = await listMessages(owner.as, channelId);
    const edited = msgs.find((m) => m.messageId === messageId);
    expect(edited?.content).toBe("hi there");
    expect(edited?.edited).toBe(true);

    await owner.as.mutation(api.messages.remove, { messageId });
    msgs = await listMessages(owner.as, channelId);
    expect(msgs.find((m) => m.messageId === messageId)).toBeUndefined();
  });

  it("a non-author cannot edit or delete another user's message (NotAuthor)", async () => {
    const { owner, member, channelId } = await setup();
    const { messageId } = await owner.as.mutation(api.messages.send, {
      channelId,
      content: "owned",
    });
    await expect(
      member.as.mutation(api.messages.edit, { messageId, content: "hax" }),
    ).rejects.toThrow();
    await expect(
      member.as.mutation(api.messages.remove, { messageId }),
    ).rejects.toThrow();
  });

  it("a non-member cannot send to the channel (NotMember)", async () => {
    const { t, channelId } = await setup();
    const outsider = await makeUser(t, "Outsider");
    await expect(
      outsider.as.mutation(api.messages.send, { channelId, content: "intrude" }),
    ).rejects.toThrow();
  });

  it("rejects empty content (EmptyContent)", async () => {
    const { owner, channelId } = await setup();
    await expect(
      owner.as.mutation(api.messages.send, { channelId, content: "   " }),
    ).rejects.toThrow();
  });
});
