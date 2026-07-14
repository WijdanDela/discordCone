import { describe, it, expect } from "vitest";
import { api } from "../../convex/_generated/api";
import { testHarness, makeUser } from "./helpers";

/** T038 — server admin: rename, remove member + rejoin/revoke, delete cascade (FR-011, FR-012, FR-012a, FR-013a). */
async function serverWithMember() {
  const t = testHarness();
  const owner = await makeUser(t, "Owner");
  const member = await makeUser(t, "Member");
  const { serverId } = await owner.as.mutation(api.servers.create, { name: "S" });
  const { token } = await owner.as.mutation(api.members.createInvite, { serverId });
  await member.as.mutation(api.members.join, { token });
  return { t, owner, member, serverId, token };
}

describe("server administration", () => {
  it("owner can rename the server and members see it", async () => {
    const { owner, member, serverId } = await serverWithMember();
    await owner.as.mutation(api.servers.rename, { serverId, name: "Renamed" });
    const mine = await member.as.query(api.servers.listMine);
    expect(mine.find((s) => s.serverId === serverId)?.name).toBe("Renamed");
  });

  it("removing a member revokes access; they can rejoin with a valid link", async () => {
    const { owner, member, serverId, token } = await serverWithMember();
    await owner.as.mutation(api.members.remove, { serverId, userId: member.userId });
    await expect(member.as.query(api.channels.list, { serverId })).rejects.toThrow();

    // Still-valid link lets them back in (FR-012a).
    await member.as.mutation(api.members.join, { token });
    const channels = await member.as.query(api.channels.list, { serverId });
    expect(channels.length).toBeGreaterThan(0);
  });

  it("a revoked invite blocks re-entry (FR-012a)", async () => {
    const { t, owner, member, serverId, token } = await serverWithMember();
    await owner.as.mutation(api.members.remove, { serverId, userId: member.userId });
    const inviteId = await findInviteId(t, serverId);
    await owner.as.mutation(api.members.revokeInvite, { inviteId });
    await expect(member.as.mutation(api.members.join, { token })).rejects.toThrow();
  });

  it("cannot remove the owner", async () => {
    const { owner, serverId } = await serverWithMember();
    await expect(
      owner.as.mutation(api.members.remove, { serverId, userId: owner.userId }),
    ).rejects.toThrow();
  });

  it("non-owner cannot rename or delete the server", async () => {
    const { member, serverId } = await serverWithMember();
    await expect(
      member.as.mutation(api.servers.rename, { serverId, name: "Hax" }),
    ).rejects.toThrow();
    await expect(member.as.mutation(api.servers.remove, { serverId })).rejects.toThrow();
  });

  it("deleting a server cascades its channels and memberships (FR-013a)", async () => {
    const { t, owner, member, serverId } = await serverWithMember();
    await owner.as.mutation(api.servers.remove, { serverId });
    const mine = await member.as.query(api.servers.listMine);
    expect(mine.find((s) => s.serverId === serverId)).toBeUndefined();
    const channels = await t.run(async (ctx) =>
      ctx.db
        .query("channels")
        .withIndex("by_server", (q) => q.eq("serverId", serverId))
        .collect(),
    );
    expect(channels).toHaveLength(0);
  });
});

/** Helper: resolve the (single) invite id for a server via a direct DB read. */
async function findInviteId(
  t: ReturnType<typeof testHarness>,
  serverId: import("../../convex/_generated/dataModel").Id<"servers">,
) {
  const invite = await t.run(async (ctx) =>
    ctx.db
      .query("invites")
      .withIndex("by_server", (q) => q.eq("serverId", serverId))
      .first(),
  );
  if (invite === null) throw new Error("no invite");
  return invite._id;
}
