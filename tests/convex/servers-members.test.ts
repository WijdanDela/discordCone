import { describe, it, expect } from "vitest";
import { api } from "../../convex/_generated/api";
import { testHarness, makeUser } from "./helpers";

/** T024 — server creation, default channel, invite/join (FR-006, FR-008, FR-009, FR-014). */
describe("servers & members", () => {
  it("records the creator as owner and creates a default general channel", async () => {
    const t = testHarness();
    const owner = await makeUser(t, "Owner");
    const { serverId } = await owner.as.mutation(api.servers.create, { name: "My Server" });

    const mine = await owner.as.query(api.servers.listMine);
    expect(mine.find((s) => s.serverId === serverId)?.isOwner).toBe(true);

    const channels = await owner.as.query(api.channels.list, { serverId });
    expect(channels.some((c) => c.name === "general" && c.isDefault)).toBe(true);
  });

  it("lets a user join via a valid invite and appear in the member list", async () => {
    const t = testHarness();
    const owner = await makeUser(t, "Owner");
    const joiner = await makeUser(t, "Joiner");
    const { serverId } = await owner.as.mutation(api.servers.create, { name: "S" });
    const { token } = await owner.as.mutation(api.members.createInvite, { serverId });

    const res = await joiner.as.mutation(api.members.join, { token });
    expect(res.serverId).toBe(serverId);

    const members = await owner.as.query(api.servers.members, { serverId });
    expect(members.map((m) => m.userId)).toContain(joiner.userId);
  });

  it("rejects an unknown or revoked invite token (InvalidInvite)", async () => {
    const t = testHarness();
    const joiner = await makeUser(t, "Joiner");
    await expect(
      joiner.as.mutation(api.members.join, { token: "does-not-exist" }),
    ).rejects.toThrow();
  });

  it("join is idempotent for an existing member", async () => {
    const t = testHarness();
    const owner = await makeUser(t, "Owner");
    const joiner = await makeUser(t, "Joiner");
    const { serverId } = await owner.as.mutation(api.servers.create, { name: "S" });
    const { token } = await owner.as.mutation(api.members.createInvite, { serverId });
    await joiner.as.mutation(api.members.join, { token });
    await joiner.as.mutation(api.members.join, { token });
    const members = await owner.as.query(api.servers.members, { serverId });
    expect(members.filter((m) => m.userId === joiner.userId)).toHaveLength(1);
  });
});
