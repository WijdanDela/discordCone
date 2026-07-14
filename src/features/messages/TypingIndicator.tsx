import { useQuery } from "convex/react";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";

/** Shows who is currently typing in the channel (FR-024). */
export function TypingIndicator({ channelId }: { channelId: Id<"channels"> }) {
  const typers = useQuery(api.typing.active, { channelId });
  if (!typers || typers.length === 0) return <div className="typing" />;
  const names = typers.map((t) => t.displayName);
  const text =
    names.length === 1
      ? `${names[0]} is typing…`
      : names.length === 2
        ? `${names[0]} and ${names[1]} are typing…`
        : "Several people are typing…";
  return <div className="typing">{text}</div>;
}
