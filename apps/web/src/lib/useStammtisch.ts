import type { GameSession, SeatId } from '@brett-und-blatt/engine';
import { HOST_LINES, createNarrator, figureName, figureOfBot, lineAudioFile, pickConversation, readingTimeMs, speakerFigure, type Chattiness, type Conversation, type QuietTable, type QuietTableFigure, type Utterance } from '@brett-und-blatt/ui';
import { botPortraitUrl } from './botPortraits';
import { setSoundSettings, sound } from './sound';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

type Speaker = SeatId | 'host';

/** Was gerade gesagt wird: je Platz eine Sprechblase, dazu die Zeile des Gastgebers; am ruhigen Tisch mehr. */
export interface Chatter {
  seats: Partial<Record<SeatId, string>>;
  host: string | null;
  /** Wer gerade hörbar spricht; `null`, wenn niemand. */
  speaking?: Speaker | null;
  table?: QuietTable;
}

/** Figur je Platz aus der Sitzordnung (`botId` = `mst-<figur>`); `null` für Menschen und gewöhnliche Bots. */
export function seatFigures(session: GameSession): (string | null)[] {
  return session.config.seats.map((seat) => (seat.kind === 'bot' ? figureOfBot(seat.botId) : null));
}

/** Gesprächsfäden (F2): welcher Schritt je Faden schon lief, auf diesem Gerät. */
const THREADS_KEY = 'brett-und-blatt:stammtisch-faeden';
export function loadThreadProgress(): Record<string, number> {
  try {
    const raw = JSON.parse(localStorage.getItem(THREADS_KEY) ?? '{}') as unknown;
    if (!raw || typeof raw !== 'object') return {};
    return Object.fromEntries(Object.entries(raw).filter(([, v]) => Number.isInteger(v) && (v as number) > 0)) as Record<string, number>;
  } catch {
    return {};
  }
}
function saveThreadProgress(progress: Record<string, number>): void {
  try {
    localStorage.setItem(THREADS_KEY, JSON.stringify(progress));
  } catch {
    /* privater Modus: dann eben ohne Gedächtnis */
  }
}

/** Wie oft in einer Pause ein Gespräch beginnt, je nach Gesprächigkeit. */
const CONVERSATION_CHANCE: Record<Chattiness, number> = { chatty: 0.75, sometimes: 0.45, quiet: 0 };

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
  // Wer gerade hörbar spricht (Hervorhebung am Tisch, solange der Ton läuft).
  const [speaking, setSpeaking] = useState<Speaker | null>(null);
  // Ein laufendes Gespräch hört auf, sobald gegeben wird.
  const stopConversation = useRef<() => void>(() => {});

  useEffect(() => {
    if (!active) return;
    const narrator = createNarrator({ figures, names: session.config.seats.map((s) => s.name), chattiness });
    const timers = new Set<number>();
    // Gesprochen wird nacheinander, damit sich Gastgeber und Figuren nicht ins Wort fallen. Solange eine Zeile mit
    // Stimme läuft oder wartet, halten die Bots still (`holdBots`): Jede Figur spricht aus, bevor die nächste zieht.
    let queue: Promise<void> = Promise.resolve();
    let stopped = false;
    let pending = 0;
    let lastSpeaker: Speaker | null = null;
    const wait = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms));
    const hold = (delta: number) => {
      pending = Math.max(0, pending + delta);
      session.holdBots?.(pending > 0);
    };
    const showBubble = (speaker: Speaker, text: string) =>
      setChatter((now) => (speaker === 'host' ? { ...now, host: text } : { ...now, seats: { ...now.seats, [speaker]: text } }));
    const hideBubble = (speaker: Speaker, text: string) =>
      setChatter((now) => {
        if (speaker === 'host') return now.host === text ? { ...now, host: null } : now;
        if (now.seats[speaker] !== text) return now;
        const seats = { ...now.seats };
        delete seats[speaker];
        return { ...now, seats };
      });
    const hideLater = (speaker: Speaker, text: string, ms: number) => {
      const id = window.setTimeout(() => {
        timers.delete(id);
        hideBubble(speaker, text);
      }, ms);
      timers.add(id);
    };
    /**
     * Eine Zeile mit Stimme: Blase und Hervorhebung beginnen mit dem Ton. Danach eine natürliche Pause wie im
     * Gespräch – kurz, wenn dieselbe Figur weiterspricht, länger beim Sprecherwechsel.
     */
    const voiced = async (speaker: Speaker, file: string, text: string, isAborted: () => boolean = () => false) => {
      if (stopped || isAborted()) return;
      const change = lastSpeaker !== null && lastSpeaker !== speaker;
      if (change) await wait(450 + Math.random() * 450);
      if (stopped || isAborted()) return;
      lastSpeaker = speaker;
      showBubble(speaker, text);
      setSpeaking(speaker);
      // Spielt der Ton nicht (gesperrt, fehlt), hält das den Tisch höchstens kurz auf.
      const seconds = await Promise.race([sound.playFile(file, { volume: 1 }).catch(() => 0), wait(8000).then(() => 0)]);
      await wait(seconds > 0 ? seconds * 1000 + 100 : readingTimeMs(text));
      setSpeaking((now) => (now === speaker ? null : now));
      hideLater(speaker, text, 1400);
      await wait(change || lastSpeaker === null ? 650 + Math.random() * 500 : 350 + Math.random() * 300);
    };
    const enqueue = (task: () => Promise<void>) => {
      hold(1);
      queue = queue
        .then(task)
        .catch(() => {})
        .finally(() => hold(-1));
    };
    const show = (lines: Utterance[]) => {
      for (const line of lines) {
        const file = voices ? lineAudioFile(line.figure, line.text) : null;
        if (file) {
          enqueue(() => voiced(line.speaker, file, line.text));
          continue;
        }
        // Ohne Stimme: nur die Blase, so lange man zum Lesen braucht.
        showBubble(line.speaker, line.text);
        hideLater(line.speaker, line.text, readingTimeMs(line.text));
      }
    };
    // Gespräche zwischen den Händen (F2): nur am ruhigen Tisch, in der Pause vor dem Geben.
    const seatOf = new Map(figures.flatMap((figure, seat) => (figure ? [[figure, seat] as const] : [])));
    const playedTonight = new Set<string>();
    const runConversation = (conversation: Conversation) => {
      let aborted = false;
      stopConversation.current = () => {
        aborted = true;
      };
      // Nicht zweimal am Abend; ein Faden gilt als weiter, sobald seine letzte Zeile beginnt.
      playedTonight.add(conversation.id);
      conversation.lines.forEach((line, index) => {
        const speaker = line.who === 'host' ? 'host' : seatOf.get(line.who);
        if (speaker === undefined) return;
        const last = index === conversation.lines.length - 1;
        enqueue(async () => {
          if (aborted || stopped) return;
          if (last && conversation.thread && conversation.step) saveThreadProgress({ ...loadThreadProgress(), [conversation.thread]: conversation.step });
          const file = voices ? lineAudioFile(speakerFigure(line.who), line.text) : null;
          if (file) return voiced(speaker, file, line.text, () => aborted);
          // Ohne Stimme: Lesetempo statt Ton, mit derselben Pause zwischen den Sprechern.
          if (lastSpeaker !== null && lastSpeaker !== speaker) await wait(450 + Math.random() * 450);
          lastSpeaker = speaker;
          showBubble(speaker, line.text);
          await wait(readingTimeMs(line.text));
          hideBubble(speaker, line.text);
        });
      });
    };
    const betweenHands = () => {
      if (Math.random() >= CONVERSATION_CHANCE[chattiness]) return;
      const present = figures.filter((f): f is string => f !== null);
      const conversation = pickConversation(present, loadThreadProgress(), playedTonight);
      if (conversation) {
        window.setTimeout(() => runConversation(conversation), 1800);
        return;
      }
      const pool = HOST_LINES.pause ?? [];
      const text = pool[Math.floor(Math.random() * pool.length)];
      if (text) window.setTimeout(() => show([{ speaker: 'host', figure: 'ruebezahl', kind: 'pause', text } as Utterance]), 1800);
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
        betweenHands();
      }
      if (events.some((event) => event.type === 'resumed')) setDealPending(false);
    });
    return () => {
      stopped = true;
      stopConversation.current();
      unsubscribe();
      for (const id of timers) window.clearTimeout(id);
      setChatter({ seats: {}, host: null });
      setSpeaking(null);
      session.holdBots?.(false);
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
    stopConversation.current();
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

  return active ? { ...chatter, speaking, ...(table ? { table } : {}) } : undefined;
}
