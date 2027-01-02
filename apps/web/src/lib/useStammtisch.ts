import type { GameSession, SeatId } from '@brett-und-blatt/engine';
import { balance, buyCocoa, cocoaCost } from '@brett-und-blatt/brezelbach';
import { ROOMS, SECRET_STEPS, hostName, secretStepAt, secretStepsReached, unlockedRooms, winsToNextStep, ALBUM_CHAPTER_STAMMTISCH, HOST_LINES, MAEXLE_HOST_LINES, ROUND_END_EVENT, SKAT_HOST_LINES, eliminations, stammtischGame, TELL_CHANCE, TREASURES, createNarrator, figureName, figureOfBot, lineAudioFile, mouthTrack, pickConversation, pickTell, readingTimeMs, speakerFigure, treasureOf, type Chattiness, type Conversation, type QuietTable, type QuietTableFigure, type Utterance } from '@brett-und-blatt/ui';
import { botPortraitUrl } from './botPortraits';
import { updateBrezelbach, useBrezelbach } from './brezelbachStore';
import { deviceCounterId } from './deviceCounter';
import { saveFinds } from './passRecorder';
import { addStammtischWin, loadStammtischRoom, loadStammtischWins, roomImage, roomVideo, saveStammtischRoom } from './stammtischSecret';
import { setSoundSettings, sound } from './sound';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

type Speaker = SeatId | 'host';

/** Was gerade gesagt wird: je Platz eine Sprechblase, dazu die Zeile des Gastgebers; am ruhigen Tisch mehr. */
export interface Chatter {
  /** Laufende Aufnahme als Mundformen (siehe `BoardProps.chatter.voice`). */
  voice?: { seat: SeatId; track: Uint8Array; startedAt: number } | null;
  seats: Partial<Record<SeatId, string>>;
  host: string | null;
  /** Wer gerade hörbar spricht; `null`, wenn niemand. */
  speaking?: Speaker | null;
  /** So heißt der Gastgeber gerade (F6). */
  hostName?: string;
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
 * Ruhiger Tisch (#1069, Abschnitt 6a): Auf diesem Gerät genau ein Mensch, alle anderen Plätze Figuren, höchstens vier
 * davon; im Hot-Seat bleibt der gewöhnliche Tisch. Online (`online`) dürfen mehrere Menschen mitspielen: höchstens fünf
 * Plätze, mindestens eine Figur, und alle Computergegner sind Figuren.
 */
export function quietTableEligible(seats: GameSession['config']['seats'], online = false): boolean {
  const humans = seats.filter((s) => s.kind === 'human').length;
  const bots = seats.filter((s) => s.kind === 'bot');
  const allFigures = bots.length >= 1 && bots.every((s) => s.kind === 'bot' && figureOfBot(s.botId) !== null);
  if (online) return humans >= 1 && allFigures && seats.length <= QUIET_TABLE_MAX_FIGURES + 1;
  return humans === 1 && allFigures && bots.length <= QUIET_TABLE_MAX_FIGURES;
}

export interface StammtischOptions {
  chattiness: Chattiness;
  voices: boolean;
  /** Darf der ruhige Tisch erscheinen (Spiel kennt ihn, Partie auf diesem Gerät)? */
  quiet: boolean;
  autoDeal: boolean;
  /**
   * Marotten (F3): Stärke der eigenen Hand eines Platzes aus seiner Sicht (`GameUi.figureStrength`). Nur lokal reichen,
   * denn nur dort liegt die Sicht des Bots vor; online bleibt es `undefined`.
   */
  strength?: (view: unknown, seat: SeatId) => number | null;
  /** Online-Runde: kein Anhalten zwischen den Händen (der Server gibt), Mitspieler mit Bild am Tisch. */
  online?: boolean;
  /** Online: eigener Platz (für Lieblingsstücke und das Geheimnis des Gastgebers). */
  ownSeat?: SeatId | null;
  /** Online: Bild je Platz (Avatar-Emoji), für Mitspieler am ruhigen Tisch. */
  avatarOf?: (emoji: string, seat: SeatId) => string | undefined;
}

/**
 * Märchenstammtisch (#1069): hört auf die Züge einer Partie und lässt die Figuren reden. Jede Zeile bleibt so
 * lange stehen, wie man zum Lesen braucht. Ohne Figuren am Tisch liefert der Hook `undefined` und tut nichts.
 * Am ruhigen Tisch hält er die Partie nach jeder Hand an, bis „Tippen zum Geben“ (`table.deal`).
 */
export function useStammtisch(session: GameSession, options: StammtischOptions): Chatter | undefined {
  const { chattiness, voices, quiet, autoDeal, strength, online = false, ownSeat = null, avatarOf } = options;
  const figures = useMemo(() => seatFigures(session), [session]);
  // Spiele mit Figuren-Zeilen (#1069): Poker, Mäxle; sonst bleibt der Tisch still.
  const game = stammtischGame(session.config.gameId);
  const active = game !== null && figures.some((f) => f !== null);
  const quietTable = active && quiet && quietTableEligible(session.config.seats, online);
  const [chatter, setChatter] = useState<Omit<Chatter, 'table'>>({ seats: {}, host: null });
  const [dealPending, setDealPending] = useState(false);
  // Wer gerade hörbar spricht (Hervorhebung am Tisch, solange der Ton läuft).
  const [speaking, setSpeaking] = useState<Speaker | null>(null);
  // Ein laufendes Gespräch hört auf, sobald gegeben wird.
  const stopConversation = useRef<() => void>(() => {});
  // Kakao beim Wirt (F3): gilt für diese Partie; die Figuren reden öfter und zeigen öfter Marotten.
  const [cocoa, setCocoa] = useState(false);
  const cocoaRef = useRef(false);
  cocoaRef.current = cocoa;
  // Eine Zeile ohne Stimme von außen (Kakao), solange der Erzähler läuft.
  const sayRef = useRef<(speaker: Speaker, text: string) => void>(() => {});
  const brezelbach = useBrezelbach();
  // Geheimnis des Gastgebers und Raum (F6): gewonnene Abende auf diesem Gerät.
  const [wins, setWins] = useState(loadStammtischWins);
  const [room, setRoom] = useState(() => loadStammtischRoom(loadStammtischWins()));
  // Wer sammelt Lieblingsstücke? Nur ein Mensch an diesem Gerät, und nur lokal (wie die Marotten).
  const humanSeat = useMemo(() => {
    if (online) return ownSeat;
    const humans = session.config.seats.flatMap((s, i) => (s.kind === 'human' ? [i] : []));
    return humans.length === 1 && strength ? (humans[0] as SeatId) : null;
  }, [session, strength, online, ownSeat]);

  useEffect(() => {
    if (!active || !game) return;
    const narrator = createNarrator({ figures, names: session.config.seats.map((s) => s.name), chattiness, boosted: () => cocoaRef.current, game });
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
      const seconds = await Promise.race([sound.playFile(file, {
        volume: 1,
        onStart: (samples, rate) => {
          if (speaker !== 'host' && !stopped) setChatter((now) => ({ ...now, voice: { seat: speaker, track: mouthTrack(text, samples, rate), startedAt: performance.now() } }));
        },
      }).catch(() => 0), wait(8000).then(() => 0)]);
      await wait(seconds > 0 ? seconds * 1000 + 100 : readingTimeMs(text));
      setSpeaking((now) => (now === speaker ? null : now));
      setChatter((now) => (now.voice?.seat === speaker ? { ...now, voice: null } : now));
      hideLater(speaker, text, 1400);
      await wait(change || lastSpeaker === null ? 650 + Math.random() * 500 : 350 + Math.random() * 300);
    };
    const showBriefly = (speaker: Speaker, text: string) => {
      showBubble(speaker, text);
      hideLater(speaker, text, readingTimeMs(text));
    };
    sayRef.current = showBriefly;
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
      const conversation = pickConversation(present, loadThreadProgress(), playedTonight, Math.random, game);
      if (conversation) {
        window.setTimeout(() => runConversation(conversation), 1800);
        return;
      }
      const pool = (game === 'maexle' ? MAEXLE_HOST_LINES : game === 'skat' ? SKAT_HOST_LINES : HOST_LINES).pause ?? [];
      const text = pool[Math.floor(Math.random() * pool.length)];
      if (text) window.setTimeout(() => show([{ speaker: 'host', figure: 'ruebezahl', kind: 'pause', text } as Utterance]), 1800);
    };
    // Marotten (F3): Ist eine Figur am Zug, zeigt sie ab und zu eine Geste – höchstens einmal je Straße.
    let told = new Set<SeatId>();
    const tellTurn = () => {
      if (!strength || session.paused) return;
      for (const seat of session.currentSeats()) {
        const figure = figures[seat];
        if (!figure || told.has(seat)) continue;
        told.add(seat);
        if (Math.random() >= TELL_CHANCE[cocoaRef.current ? 'cocoa' : 'normal']) continue;
        const value = strength(session.view(seat), seat);
        const gesture = value === null ? null : pickTell(figure, value);
        if (gesture) showBriefly(seat, gesture);
      }
    };
    // Lieblingsstücke (F3): Wirft der Mensch eine Figur hinaus (er gewinnt die Hand, in der sie ausscheidet), gehört
    // ihr Stück ins Album-Kapitel „Märchenstammtisch“.
    let lastWinners: SeatId[] = [];
    const awardTreasures = (events: Parameters<typeof eliminations>[1]) => {
      const { out, by, winners } = eliminations(game, events, lastWinners);
      lastWinners = winners;
      if (humanSeat === null || !by.includes(humanSeat)) return;
      for (const gone of out) {
        const treasure = figures[gone] ? treasureOf(figures[gone]!) : undefined;
        if (!treasure) continue;
        saveFinds(ALBUM_CHAPTER_STAMMTISCH, TREASURES.length, [treasure.id]);
        const who = session.config.seats[gone]?.name || figureName(`mst-${figures[gone]}`) || '';
        window.setTimeout(() => showBriefly('host', `Ihr habt ${who} hinausgeworfen. Das Pfand gehört Euch: ${treasure.name}.`), 2600);
      }
    };
    let finished = Boolean(session.result);
    // Die erste Hand ist schon gegeben, bevor wir zuhören: Begrüßung gleich zum Start (nur einmal je Partie-Ansicht).
    if (!finished) show(narrator.handle([{ type: 'deal' }]));
    const unsubscribe = session.subscribe(({ events }) => {
      if (events.some((event) => event.type === 'undo')) return;
      if (events.some((event) => event.type === 'deal' || event.type === 'street' || event.type === 'rolled' || event.type === 'newDeal')) told = new Set();
      awardTreasures(events);
      const lines = narrator.handle(events);
      if (!finished && session.result) {
        finished = true;
        const winner = session.result.kind === 'win' ? (session.result.winners[0] ?? null) : null;
        lines.push(...narrator.finish(winner));
        // Geheimnis (F6): Ein Sieg des Menschen am Stammtisch bringt die Geschichte voran.
        if (humanSeat !== null && session.result.kind === 'win' && session.result.winners.includes(humanSeat)) {
          const total = addStammtischWin();
          setWins(total);
          const step = secretStepAt(total);
          if (step) window.setTimeout(() => showBriefly('host', step.line), 5000);
        }
      }
      show(lines);
      // Ruhiger Tisch: nach jeder Hand Pause zum Reden, bis „Tippen zum Geben“.
      // Online gibt der Server; dort hält nichts an.
      if (quietTable && !online && !autoDeal && !session.result && events.some((event) => event.type === ROUND_END_EVENT[game])) {
        session.pause();
        setDealPending(true);
        betweenHands();
      }
      if (events.some((event) => event.type === 'resumed')) setDealPending(false);
      tellTurn();
    });
    tellTurn();
    return () => {
      stopped = true;
      stopConversation.current();
      unsubscribe();
      for (const id of timers) window.clearTimeout(id);
      setChatter({ seats: {}, host: null });
      setSpeaking(null);
      session.holdBots?.(false);
    };
  }, [session, figures, active, game, chattiness, voices, quietTable, autoDeal, strength, humanSeat, online]);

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

  const orderCocoa = useCallback(() => {
    if (cocoa) return;
    let paid = false;
    updateBrezelbach((state) => {
      const next = buyCocoa(state, deviceCounterId());
      paid = next !== null;
      return next ?? state;
    });
    if (!paid) return;
    setCocoa(true);
    sayRef.current('host', 'Der Wirt bringt heißen Kakao für alle. Jetzt wird geplaudert.');
  }, [cocoa]);

  const table = useMemo<QuietTable | undefined>(() => {
    if (!quietTable) return undefined;
    const quietFigures: Partial<Record<SeatId, QuietTableFigure>> = {};
    figures.forEach((figure, seat) => {
      if (!figure) return;
      const botId = `mst-${figure}`;
      quietFigures[seat] = { figure, name: session.config.seats[seat]?.name || figureName(botId) || figure, portrait: botPortraitUrl(`bot:${botId}`) };
    });
    // Online sitzen weitere Menschen mit am Tisch: Name und Avatar (gemalt, sonst Emoji).
    const people: NonNullable<QuietTable['people']> = {};
    if (online) {
      session.config.seats.forEach((seat, i) => {
        if (seat.kind !== 'human' || i === ownSeat) return;
        const emoji = seat.avatar || '🙂';
        people[i as SeatId] = { name: seat.name, emoji, ...(avatarOf?.(emoji, i as SeatId) ? { portrait: avatarOf(emoji, i as SeatId) } : {}) };
      });
    }
    return {
      ...(online ? { online: true, people } : {}),
      figures: quietFigures,
      dealPending: dealPending && session.paused,
      deal,
      settings: { chatter: chattiness, voices, autoDeal },
      room: {
        id: room,
        // Der Startraum (Gewölbekeller) zeigt das Märchenwald-Bild (und Loop-Video), damit der Tisch von Anfang an einen Hintergrund hat.
        image: roomImage(room === 'keller' ? 'maerchenwald' : room),
        video: roomVideo(room === 'keller' ? 'maerchenwald' : room),
        rooms: ROOMS.map((r) => ({ id: r.id, name: r.name, unlocked: unlockedRooms(wins).includes(r.id) })),
        choose: (id: string) => {
          saveStammtischRoom(id);
          setRoom(id);
        },
      },
      secret: { steps: secretStepsReached(wins), total: SECRET_STEPS.length, nextIn: winsToNextStep(wins) },
      cocoa: { cost: cocoaCost(brezelbach), balance: Math.floor(balance(brezelbach)), served: cocoa, order: orderCocoa },
      setSettings: (next) =>
        setSoundSettings({
          ...(next.chatter ? { chatter: next.chatter } : {}),
          ...(next.voices !== undefined ? { chatterVoices: next.voices } : {}),
          ...(next.autoDeal !== undefined ? { chatterAutoDeal: next.autoDeal } : {}),
        }),
    };
  }, [quietTable, figures, session, dealPending, deal, chattiness, voices, autoDeal, brezelbach, cocoa, orderCocoa, room, wins, online, ownSeat, avatarOf]);

  return active ? { ...chatter, speaking, hostName: hostName(wins), ...(table ? { table } : {}) } : undefined;
}
