import { describe, it, expect } from "vitest";
import { api } from "../../convex/_generated/api";
import { testHarness, makeUser } from "./helpers";

/** T034 — channel management authz + cascade (FR-016, FR-017). */
async function serverWithMember() {
  const t = testHarness();
  const owner = await makeUser(t, "Owner");
  const member = await makeUser(t, "Member");
  const { serverId } = await owner.as.mutation(api.servers.create, { name: "S" });
  const { token } = await owner.as.mutation(api.members.createInvite, { serverId });
  await member.as.mutation(api.members.join, { token });
  return { t, owner, member, serverId };
}

describe("channel management", () => {
  it("owner can create, rename, and the change is visible", async () => {
    const { owner, serverId } = await serverWithMember();
    const { channelId } = await owner.as.mutation(api.channels.create, {
      serverId,
      name: "random",
      kind: "text",
    });
    await owner.as.mutation(api.channels.rename, { channelId, name: "off-topic" });
    const channels = await owner.as.query(api.channels.list, { serverId });
    expect(channels.find((c) => c.channelId === channelId)?.name).toBe("off-topic");
  });

  it("a non-owner cannot create, rename, or delete channels (NotOwner)", async () => {
    const { owner, member, serverId } = await serverWithMember();
    await expect(
      member.as.mutation(api.channels.create, { serverId, name: "x", kind: "text" }),
    ).rejects.toThrow();
    const { channelId } = await owner.as.mutation(api.channels.create, {
      serverId,
      name: "x",
      kind: "text",
    });
    await expect(
      member.as.mutation(api.channels.rename, { channelId, name: "y" }),
    ).rejects.toThrow();
    await expect(
      member.as.mutation(api.channels.remove, { channelId }),
    ).rejects.toThrow();
  });

  it("deleting a channel removes its messages (cascade)", async () => {
    const { t, owner, serverId } = await serverWithMember();
    const { channelId } = await owner.as.mutation(api.channels.create, {
      serverId,
      name: "temp",
      kind: "text",
    });
    await owner.as.mutation(api.messages.send, { channelId, content: "bye" });
    await owner.as.mutation(api.channels.remove, { channelId });

    const remainingMessages = await t.run(async (ctx) =>
      ctx.db
        .query("messages")
        .withIndex("by_channel", (q) => q.eq("channelId", channelId))
        .collect(),
    );
    expect(remainingMessages).toHaveLength(0);
    const channels = await owner.as.query(api.channels.list, { serverId });
    expect(channels.find((c) => c.channelId === channelId)).toBeUndefined();
  });
});
