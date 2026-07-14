/** Presence staleness window — MUST be ≤10s to satisfy SC-003 (research D7). */
export const ONLINE_WINDOW_MS = 10_000;

/** Client heartbeat cadence — well under the online window to avoid flapping. */
export const HEARTBEAT_INTERVAL_MS = 3_000;

/** A user is "typing" if their typing row was refreshed within this window (FR-024). */
export const TYPING_WINDOW_MS = 5_000;

/** Default first page size for message history (research D9). */
export const MESSAGE_PAGE_SIZE = 30;
