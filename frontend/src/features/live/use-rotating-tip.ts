import { useEffect, useState } from "react";
import { shuffleTips } from "../sessions/practice-tips";

/** Un consejo que cambia cada `intervalMs`, sin repetir ninguno hasta haberlos mostrado todos. */
export function useRotatingTip(tips: readonly string[], intervalMs: number): string {
  const [{ queue, position }, setState] = useState(() => ({ queue: shuffleTips(tips), position: 0 }));
  useEffect(() => {
    const timer = window.setInterval(() => setState((current) => current.position + 1 < current.queue.length
      ? { queue: current.queue, position: current.position + 1 }
      : { queue: shuffleTips(tips, current.queue.at(-1)), position: 0 }), intervalMs);
    return () => window.clearInterval(timer);
  }, [tips, intervalMs]);
  return queue[position]!;
}
