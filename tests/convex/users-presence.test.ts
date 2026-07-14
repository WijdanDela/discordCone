import { describe, it, expect, vi, afterEach } from "vitest";
import { api } from "../../convex/_generated/api";
import { ONLINE_WINDOW_MS } from "../../convex/lib/constants";
import { testHarness, makeUser } from "./helpers";

/** T017 — profile visibility + presence derivation (FR-004, FR-005, SC-003). */
describe("users & presence", () => {
  afterEach(() => vi.useRealTimers());

  it("lets a user update their own display name and avatar", async () => {
    const t = testHarness();
    const a = await makeUser(t, "Ann");
    const res = await a.as.mutation(api.users.updateProfile, {
      displayName: "Annie",
      avatarUrl: "https://example.com/a.png",
    });
    expect(res.displayName).toBe("Annie");
    expect(res.avatarUrl).toBe("https://example.com/a.png");
  });

  it("rejects an empty display name", async () => {
    const t = testHarness();
    const a = await makeUser(t, "Ann");
    await expect(
      a.as.mutation(api.users.updateProfile, { displayName: "   " }),
    ).rejects.toThrow();
  });

  it("shows a shared-server peer as online after a heartbeat and offline once stale", async () => {
    const t = testHarness();
    const owner = await makeUser(t, "Owner");
    const member = await makeUser(t, "Member");
    const { serverId } = await owner.as.mutation(api.servers.create, { name: "S" });
    const { token } = await owner.as.mutation(api.members.createInvite, { serverId });
    await member.as.mutation(api.members.join, { token });

    await member.as.mutation(api.presence.heartbeat, { sessionId: "s1" });
    const online = await owner.as.query(api.users.get, { userId: member.userId });
    expect(online.online).toBe(true);

    // Advance real clock past the online window → offline.
    vi.useFakeTimers();
    vi.setSystemTime(Date.now() + ONLINE_WINDOW_MS + 1000);
    const offline = await owner.as.query(api.users.get, { userId: member.userId });
    expect(offline.online).toBe(false);
  });

  it("keeps the user online while any session is fresh (multi-session)", async () => {
    const t = testHarness();
    const a = await makeUser(t, "Ann");
    await a.as.mutation(api.presence.heartbeat, { sessionId: "tab1" });
    await a.as.mutation(api.presence.heartbeat, { sessionId: "tab2" });
    await a.as.mutation(api.presence.disconnect, { sessionId: "tab1" });
    const self = await a.as.query(api.users.get, { userId: a.userId });
    expect(self.online).toBe(true);
  });
});
