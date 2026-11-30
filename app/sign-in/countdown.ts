import { useEffect, useState } from "react";

/** Whole seconds from `now` until `until`, clamped to 0..`maxSeconds`; 0 when there is no deadline. */
export function secondsLeft(until: number | null, now: number, maxSeconds: number): number {
  if (until === null) return 0;
  return Math.min(maxSeconds, Math.max(0, Math.ceil((until - now) / 1000)));
}

/**
 * Counts down to `until` once a second, clamped to 0..`maxSeconds`. Restarts when `until`
 * changes and stops ticking once it reaches 0.
 */
export function useCountdownSeconds(until: number | null, maxSeconds: number): number {
  const [seconds, setSeconds] = useState(() => secondsLeft(until, Date.now(), maxSeconds));
  const [countingTo, setCountingTo] = useState(until);
  if (countingTo !== until) {
    // New deadline: correct the count during this render, before the first paint shows it.
    setCountingTo(until);
    setSeconds(secondsLeft(until, Date.now(), maxSeconds));
  }

  useEffect(() => {
    if (until === null || secondsLeft(until, Date.now(), maxSeconds) === 0) return;
    const id = setInterval(() => {
      const left = secondsLeft(until, Date.now(), maxSeconds);
      setSeconds(left);
      if (left === 0) clearInterval(id);
    }, 1000);
    return () => clearInterval(id);
  }, [until, maxSeconds]);

  return seconds;
}
