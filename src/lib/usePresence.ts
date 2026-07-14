import { useEffect, useRef } from "react";
import { useMutation } from "convex/react";
import { api } from "../../convex/_generated/api";
import { HEARTBEAT_INTERVAL_MS } from "../../convex/lib/constants";

/** Stable per-tab session id (regenerated each page load). */
function makeSessionId(): string {
  return crypto.randomUUID();
}

/**
 * Drives presence (FR-005): sends a heartbeat every ~3s while signed in, and best-effort
 * disconnects on tab close. Multiple tabs each keep their own session, so the user stays
 * online until the last tab closes (edge case). Call once from an authenticated shell.
 */
export function usePresence(enabled: boolean): void {
  const heartbeat = useMutation(api.presence.heartbeat);
  const disconnect = useMutation(api.presence.disconnect);
  const sessionId = useRef<string>(makeSessionId());

  useEffect(() => {
    if (!enabled) return;
    const id = sessionId.current;
    let cancelled = false;

    const beat = () => {
      if (!cancelled) void heartbeat({ sessionId: id });
    };
    beat();
    const interval = setInterval(beat, HEARTBEAT_INTERVAL_MS);

    const onHidden = () => {
      if (document.visibilityState === "hidden") void disconnect({ sessionId: id });
      else beat();
    };
    document.addEventListener("visibilitychange", onHidden);
    window.addEventListener("beforeunload", onHidden);

    return () => {
      cancelled = true;
      clearInterval(interval);
      document.removeEventListener("visibilitychange", onHidden);
      window.removeEventListener("beforeunload", onHidden);
      void disconnect({ sessionId: id });
    };
  }, [enabled, heartbeat, disconnect]);
}
