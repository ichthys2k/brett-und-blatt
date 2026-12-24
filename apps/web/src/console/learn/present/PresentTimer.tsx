import { KnsButton } from '@brett-und-blatt/ui';
import { useEffect, useState } from 'react';

/* Zeitschalter fürs Vorführen (#2247): Dauer wählen, starten, anhalten. */

const MINUTES = [0, 1, 2, 3, 5, 10, 15];

export function useTimer(initial = 0) {
  const [minutes, setMinutes] = useState(initial);
  /** Rest in Millisekunden, wenn die Zeit steht; läuft sie, zählt `end`. */
  const [left, setLeft] = useState(initial * 60_000);
  const [end, setEnd] = useState<number | null>(null);
  const [now, setNow] = useState(0);
  useEffect(() => {
    if (end === null) return;
    const tick = setInterval(() => {
      const time = Date.now();
      setNow(time);
      if (time >= end) {
        setLeft(0);
        setEnd(null);
      }
    }, 250);
    return () => clearInterval(tick);
  }, [end]);
  const rest = end === null ? left : Math.max(0, end - now);
  return {
    minutes,
    seconds: Math.ceil(rest / 1000),
    running: end !== null,
    over: minutes > 0 && end === null && left === 0,
    cycle() {
      // Der nächstgrößere Wert; auch von einer eigenen Dauer aus (Stundenplaner).
      const next = MINUTES.find((m) => m > minutes) ?? 0;
      setMinutes(next);
      setEnd(null);
      setLeft(next * 60_000);
    },
    toggle() {
      const time = Date.now();
      setNow(time);
      if (end !== null) {
        setLeft(Math.max(0, end - time));
        setEnd(null);
      } else {
        // Ohne gewählte Dauer gelten 2 Minuten; abgelaufen beginnt von vorn.
        const duration = left > 0 ? left : (minutes || 2) * 60_000;
        if (!minutes) setMinutes(2);
        setEnd(time + duration);
      }
    },
  };
}

export function PresentTimer({ timer }: { timer: ReturnType<typeof useTimer> }) {
  const clock = `${Math.floor(timer.seconds / 60)}:${String(timer.seconds % 60).padStart(2, '0')}`;
  return (
    <>
      <KnsButton variant="quiet" aria-label={`Dauer des Zeitschalters: ${timer.minutes ? `${timer.minutes} Minuten` : 'aus'}, ändern`} onClick={timer.cycle}>
        ⏱️ {timer.minutes ? `${timer.minutes} min` : 'Zeit'}
      </KnsButton>
      {timer.minutes > 0 && (
        <KnsButton aria-label={timer.running ? 'Zeit anhalten' : 'Zeit starten'} onClick={timer.toggle}>
          {timer.running ? '⏸' : '▶'}{' '}
          <span className="kns-vf-clock" data-over={timer.over || undefined}>
            {timer.over ? 'Zeit ist um' : clock}
          </span>
        </KnsButton>
      )}
    </>
  );
}
