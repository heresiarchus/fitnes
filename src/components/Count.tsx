import { useEffect, useRef, useState } from "react";
import { whenSeen } from "../launch";
import { lastSeen, setSeen } from "../lib/seen";

const MS = 900;

/** A number that counts on from what was shown last (that day) to what it is now. */
export function Count({ id, value, day, show }: { /** What the number is, with the date in it. */ id: string; value: number; day: string; show: (v: number) => string }) {
  const [v, setV] = useState(() => lastSeen(id) ?? value);
  const now = useRef(v);
  useEffect(() => {
    const from = now.current;
    setSeen(id, value, day);
    if (from === value || window.matchMedia("(prefers-reduced-motion: reduce)").matches) { now.current = value; setV(value); return; }
    let t0 = 0, raf = 0;
    const off = whenSeen(() => { raf = requestAnimationFrame(function step(t) {
      t0 ||= t;
      const k = Math.min(1, (t - t0) / MS);
      now.current = k === 1 ? value : from + (value - from) * (1 - (1 - k) ** 3);
      setV(now.current);
      if (k < 1) raf = requestAnimationFrame(step);
    }); });
    return () => { off(); cancelAnimationFrame(raf); };
  }, [id, value, day]);
  return <>{show(v)}</>;
}
