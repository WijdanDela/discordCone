import { useEffect, useState } from "react";

export type RingOutcome = "ringing" | "answered" | "not-answered";

/**
 * Tracks the ring lifecycle for an outgoing 1:1 call (FR-032a): rings until the callee
 * joins, or resolves to "not-answered" after ~30s or immediately if the callee is offline.
 */
export function useRing(
  calleeOnline: boolean | undefined,
  answered: boolean,
  timeoutMs = 30_000,
): RingOutcome {
  const [outcome, setOutcome] = useState<RingOutcome>("ringing");

  useEffect(() => {
    if (answered) {
      setOutcome("answered");
      return;
    }
    if (calleeOnline === false) {
      setOutcome("not-answered");
      return;
    }
    const timer = setTimeout(() => setOutcome((o) => (o === "answered" ? o : "not-answered")), timeoutMs);
    return () => clearTimeout(timer);
  }, [answered, calleeOnline, timeoutMs]);

  return answered ? "answered" : outcome;
}

/** Banner shown while ringing or when a call was not answered. */
export function RingingBanner({
  name,
  outcome,
  onCancel,
}: {
  name: string;
  outcome: RingOutcome;
  onCancel: () => void;
}) {
  if (outcome === "answered") return null;
  return (
    <div className="ringing">
      {outcome === "ringing" ? (
        <p>Ringing {name}…</p>
      ) : (
        <p>{name} did not answer.</p>
      )}
      <button className="danger" onClick={onCancel}>
        {outcome === "ringing" ? "Cancel" : "Close"}
      </button>
    </div>
  );
}
