import type { GameSession, SeatId } from '@brett-und-blatt/engine';
import { createNarrator, figureOfBot, readingTimeMs, type Chattiness, type Utterance } from '@brett-und-blatt/ui';
import { useEffect, useMemo, useState } from 'react';

/** Was gerade gesagt wird: je Platz eine Sprechblase, dazu die Zeile des Gastgebers. */
export interface Chatter {
  seats: Partial<Record<SeatId, string>>;
  host: string | null;
}

/** Figur je Platz aus der Sitzordnung (`botId` = `mst-<figur>`); `null` für Menschen und gewöhnliche Bots. */
export function seatFigures(session: GameSession): (string | null)[] {
  return session.config.seats.map((seat) => (seat.kind === 'bot' ? figureOfBot(seat.botId) : null));
}

/**
 * Märchenstammtisch (#1069, F1): hört auf die Züge einer Partie und lässt die Figuren reden. Jede Zeile bleibt so
 * lange stehen, wie man zum Lesen braucht. Ohne Figuren am Tisch liefert der Hook `undefined` und tut nichts.
 */
export function useStammtisch(session: GameSession, chattiness: Chattiness): Chatter | undefined {
  const figures = useMemo(() => seatFigures(session), [session]);
  const active = figures.some((f) => f !== null);
  const [chatter, setChatter] = useState<Chatter>({ seats: {}, host: null });

  useEffect(() => {
    if (!active) return;
    const narrator = createNarrator({ figures, names: session.config.seats.map((s) => s.name), chattiness });
    const timers = new Set<number>();
    const show = (lines: Utterance[]) => {
      for (const line of lines) {
        setChatter((now) =>
          line.speaker === 'host' ? { ...now, host: line.text } : { ...now, seats: { ...now.seats, [line.speaker]: line.text } },
        );
        const id = window.setTimeout(() => {
          timers.delete(id);
          setChatter((now) => {
            if (line.speaker === 'host') return now.host === line.text ? { ...now, host: null } : now;
            if (now.seats[line.speaker] !== line.text) return now;
            const seats = { ...now.seats };
            delete seats[line.speaker];
            return { ...now, seats };
          });
        }, readingTimeMs(line.text));
        timers.add(id);
      }
    };
    let finished = Boolean(session.result);
    // Die erste Hand ist schon gegeben, bevor wir zuhören: Begrüßung gleich zum Start (nur einmal je Partie-Ansicht).
    if (!finished) show(narrator.handle([{ type: 'deal' }]));
    const unsubscribe = session.subscribe(({ events }) => {
      if (events.some((event) => event.type === 'undo')) return;
      const lines = narrator.handle(events);
      if (!finished && session.result) {
        finished = true;
        const winner = session.result.kind === 'win' ? (session.result.winners[0] ?? null) : null;
        lines.push(...narrator.finish(winner));
      }
      show(lines);
    });
    return () => {
      unsubscribe();
      for (const id of timers) window.clearTimeout(id);
      setChatter({ seats: {}, host: null });
    };
  }, [session, figures, active, chattiness]);

  return active ? chatter : undefined;
}
