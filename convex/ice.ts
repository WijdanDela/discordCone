import { query } from "./_generated/server";

/**
 * ICE server configuration for WebRTC (research D6). STUN is always present for candidate
 * discovery; a TURN relay is added when configured, which is required for peers behind
 * symmetric NAT / restrictive firewalls. TURN credentials are secrets and come from the
 * deployment environment only (Constitution IV) — never committed or hard-coded.
 */
export function iceServers(): { urls: string; username?: string; credential?: string }[] {
  const servers: { urls: string; username?: string; credential?: string }[] = [
    { urls: process.env.STUN_URL ?? "stun:stun.l.google.com:19302" },
  ];
  const turnUrl = process.env.TURN_URL;
  if (turnUrl) {
    servers.push({
      urls: turnUrl,
      username: process.env.TURN_USERNAME,
      credential: process.env.TURN_CREDENTIAL,
    });
  }
  return servers;
}

/** Expose the ICE configuration to the client (used when joining a call). */
export const config = query({
  args: {},
  handler: async () => {
    return { iceServers: iceServers() };
  },
});
