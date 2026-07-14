/** Small online/offline indicator (FR-005, FR-010). */
export function PresenceDot({ online }: { online: boolean }) {
  return (
    <span
      className={`presence-dot ${online ? "online" : "offline"}`}
      title={online ? "Online" : "Offline"}
      aria-label={online ? "Online" : "Offline"}
    />
  );
}
