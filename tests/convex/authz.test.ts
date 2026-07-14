import { describe, it, expect } from "vitest";
import { api } from "../../convex/_generated/api";
import { testHarness, makeUser } from "./helpers";

/** T010 — authorization spine: member/owner/author/shared-server gates (FR-034). */
describe("authorization gates", () => {
  it("blocks unauthenticated callers from creating a server", async () => {
    const t = testHarness();
    await expect(t.mutation(api.servers.create, { name: "X" })).rejects.toThrow();
  });

  it("blocks a non-member from reading the member list (NotMember)", async () => {
    const t = testHarness();
    const owner = await makeUser(t, "Owner");
    const outsider = await makeUser(t, "Outsider");
    const { serverId } = await owner.as.mutation(api.servers.create, { name: "S" });
    await expect(
      outsider.as.query(api.servers.members, { serverId }),
    ).rejects.toThrow();
  });

  it("blocks a non-owner from creating an invite (NotOwner)", async () => {
    const t = testHarness();
    const owner = await makeUser(t, "Owner");
    const member = await makeUser(t, "Member");
    const { serverId } = await owner.as.mutation(api.servers.create, { name: "S" });
    const { token } = await owner.as.mutation(api.members.createInvite, { serverId });
    await member.as.mutation(api.members.join, { token });
    await expect(
      member.as.mutation(api.members.createInvite, { serverId }),
    ).rejects.toThrow();
  });

  it("hides a user who shares no server (NotVisible)", async () => {
    const t = testHarness();
    const a = await makeUser(t, "Ann");
    const b = await makeUser(t, "Bob");
    await expect(a.as.query(api.users.get, { userId: b.userId })).rejects.toThrow();
  });
});
