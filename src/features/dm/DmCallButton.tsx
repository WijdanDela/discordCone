/** Starts a 1:1 video call from a direct conversation (FR-032). */
export function DmCallButton({ onStart }: { onStart: () => void }) {
  return (
    <button className="call-start" onClick={onStart} title="Start video call">
      📹 Call
    </button>
  );
}
