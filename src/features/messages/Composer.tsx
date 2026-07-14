import { useRef, useState } from "react";
import { useMutation } from "convex/react";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { errorMessage } from "../../lib/errors";

/** Message composer; sends on submit and pings the typing indicator while composing (FR-018, FR-024). */
export function Composer({ channelId }: { channelId: Id<"channels"> }) {
  const send = useMutation(api.messages.send);
  const pingTyping = useMutation(api.typing.ping);
  const [content, setContent] = useState("");
  const [error, setError] = useState<string | null>(null);
  const lastPing = useRef(0);

  function onChange(value: string) {
    setContent(value);
    const now = Date.now();
    // Throttle typing pings to ~once per 2s.
    if (value.trim() !== "" && now - lastPing.current > 2000) {
      lastPing.current = now;
      void pingTyping({ channelId });
    }
  }

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (content.trim() === "") return;
    setError(null);
    const text = content;
    setContent("");
    try {
      await send({ channelId, content: text });
    } catch (err) {
      setContent(text);
      setError(errorMessage(err));
    }
  }

  return (
    <form className="composer" onSubmit={onSubmit}>
      {error && <div className="error">{error}</div>}
      <input
        value={content}
        placeholder="Message #channel"
        onChange={(e) => onChange(e.target.value)}
      />
      <button type="submit">Send</button>
    </form>
  );
}
