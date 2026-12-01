import type { GameSession, SeatId } from '@brett-und-blatt/engine';
import { createNarrator, figureName, figureOfBot, lineAudioFile, readingTimeMs, type Chattiness, type QuietTable, type QuietTableFigure, type Utterance } from '@brett-und-blatt/ui';
import { botPortraitUrl } from './botPortraits';
import { setSoundSettings, sound } from './sound';
import { useCallback, useEffect, useMemo, useState } from 'react';

/** Was gerade gesagt wird: je Platz eine Sprechblase, dazu die Zeile des Gastgebers; am ruhigen Tisch mehr. */
export interface Chatter {
  seats: Partial<Record<SeatId, string>>;
  host: string | null;
  table?: QuietTable;
}

/** Figur je Platz aus der Sitzordnung (`botId` = `mst-<figur>`); `null` für Menschen und gewöhnliche Bots. */
export function seatFigures(session: GameSession): (string | null)[] {
  return session.config.seats.map((seat) => (seat.kind === 'bot' ? figureOfBot(seat.botId) : null));
}

/** Höchstens so viele Figuren sitzen am ruhigen Tisch (Abschnitt 6a, Cornelius 1.12.2026). */
export const QUIET_TABLE_MAX_FIGURES = 4;

/**
 * Ruhiger Tisch (#1069, Abschnitt 6a): genau ein Mensch, alle anderen Plätze Figuren, höchstens vier davon.
 * Online und im Hot-Seat bleibt der gewöhnliche Tisch.
 */
export function quietTableEligible(seats: GameSession['config']['seats']): boolean {
  const humans = seats.filter((s) => s.kind === 'human').length;
  const bots = seats.filter((s) => s.kind === 'bot');
  return humans === 1 && bots.length >= 1 && bots.length <= QUIET_TABLE_MAX_FIGURES && bots.every((s) => s.kind === 'bot' && figureOfBot(s.botId) !== null);
}

export interface StammtischOptions {
  chattiness: Chattiness;
  voices: boolean;
  /** Darf der ruhige Tisch erscheinen (Spiel kennt ihn, Partie auf diesem Gerät)? */
  quiet: boolean;
  autoDeal: boolean;
}

/**
 * Märchenstammtisch (#1069): hört auf die Züge einer Partie und lässt die Figuren reden. Jede Zeile bleibt so
 * lange stehen, wie man zum Lesen braucht. Ohne Figuren am Tisch liefert der Hook `undefined` und tut nichts.
 * Am ruhigen Tisch hält er die Partie nach jeder Hand an, bis „Tippen zum Geben“ (`table.deal`).
 */
export function useStammtisch(session: GameSession, options: StammtischOptions): Chatter | undefined {
  const { chattiness, voices, quiet, autoDeal } = options;
  const figures = useMemo(() => seatFigures(session), [session]);
  const active = figures.some((f) => f !== null);
  const quietTable = active && quiet && quietTableEligible(session.config.seats);
  const [chatter, setChatter] = useState<Omit<Chatter, 'table'>>({ seats: {}, host: null });
  const [dealPending, setDealPending] = useState(false);

  useEffect(() => {
    if (!active) return;
    const narrator = createNarrator({ figures, names: session.config.seats.map((s) => s.name), chattiness });
    const timers = new Set<number>();
    // Gesprochen wird nacheinander, damit sich Gastgeber und Figuren nicht ins Wort fallen.
    let queue: Promise<void> = Promise.resolve();
    let stopped = false;
    const speak = (line: Utterance) => {
      const file = voices ? lineAudioFile(line.figure, line.text) : null;
      if (!file) return;
      queue = queue
        .then(async () => {
          if (stopped) return;
          const seconds = await sound.playFile(file, { volume: 1 });
          if (seconds > 0) await new Promise((resolve) => window.setTimeout(resolve, seconds * 1000 + 150));
        })
        .catch(() => {});
    };
    const show = (lines: Utterance[]) => {
      for (const line of lines) {
        speak(line);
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
      // Ruhiger Tisch: nach jeder Hand Pause zum Reden, bis „Tippen zum Geben“.
      if (quietTable && !autoDeal && !session.result && events.some((event) => event.type === 'handEnd')) {
        session.pause();
        setDealPending(true);
      }
      if (events.some((event) => event.type === 'resumed')) setDealPending(false);
    });
    return () => {
      stopped = true;
      unsubscribe();
      for (const id of timers) window.clearTimeout(id);
      setChatter({ seats: {}, host: null });
    };
  }, [session, figures, active, chattiness, voices, quietTable, autoDeal]);

  // Wer „automatisch weiter“ einschaltet, während die Partie wartet, gibt gleich.
  useEffect(() => {
    if (dealPending && autoDeal) {
      setDealPending(false);
      session.resume();
    }
  }, [dealPending, autoDeal, session]);

  const deal = useCallback(() => {
    setDealPending(false);
    session.resume();
  }, [session]);

  const table = useMemo<QuietTable | undefined>(() => {
    if (!quietTable) return undefined;
    const quietFigures: Partial<Record<SeatId, QuietTableFigure>> = {};
    figures.forEach((figure, seat) => {
      if (!figure) return;
      const botId = `mst-${figure}`;
      quietFigures[seat] = { figure, name: session.config.seats[seat]?.name || figureName(botId) || figure, portrait: botPortraitUrl(`bot:${botId}`) };
    });
    return {
      figures: quietFigures,
      dealPending: dealPending && session.paused,
      deal,
      settings: { chatter: chattiness, voices, autoDeal },
      setSettings: (next) =>
        setSoundSettings({
          ...(next.chatter ? { chatter: next.chatter } : {}),
          ...(next.voices !== undefined ? { chatterVoices: next.voices } : {}),
          ...(next.autoDeal !== undefined ? { chatterAutoDeal: next.autoDeal } : {}),
        }),
    };
  }, [quietTable, figures, session, dealPending, deal, chattiness, voices, autoDeal]);

  return active ? { ...chatter, ...(table ? { table } : {}) } : undefined;
}
