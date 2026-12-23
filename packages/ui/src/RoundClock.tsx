import { useEffect, useState } from 'react';

/** Restzeit einer Zeitrunde (#2346) aus dem Zeitpunkt der Spielleitung (`BoardProps.systemDueAt`). */
export function RoundClock({ dueAt, seconds }: { dueAt: number | null | undefined; seconds: number }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, [dueAt]);
  const left = dueAt ? Math.max(0, Math.min(seconds, Math.ceil((dueAt - now) / 1000))) : seconds;
  return (
    <p className="bub-round-clock" role="timer" data-low={left <= 10 || undefined}>
      <span>⏱️ {left} s</span>
      <progress max={seconds} value={left} aria-label="Restzeit der Runde" />
    </p>
  );
}
