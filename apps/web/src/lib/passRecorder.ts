import type { GameSession, Result, SeatConfig } from '@brett-und-blatt/engine';
import type { AlbumSpec } from '@brett-und-blatt/ui';
import { useEffect, useRef, useState } from 'react';
import { ALBUM_KEY, recordFinds, sanitizeAlbum } from './album';
import { emptyBook, isRated, localMode, outcomeFor, recordGame, sanitizeBook, strongestBot, type Mode, type PlayedGame } from './partiebuch';
import { passBook } from './passes';
import { rememberReplay } from './chronikStore';
import { addTrophy, sanitizeTrophies, trophyFor } from './pokale';
import { recordGameLearning } from './learnStore';
import { offerAccountAfterProgress, passSyncSoon } from './playerPass';
import { checkNotice } from './rewards';
import { deviceCounterId } from './deviceCounter';
import { bakeNoteFor, creditBrezelbach } from './brezelbachReward';
import { stampsFor } from './stamps';
import { resignedSeats } from './resigned';
import { countQuestEvent } from './questStore';
import { recordRank } from './tafelRank';
import { countLearnAnswers } from './questLearning';
import { isVrBooked } from './vrBooked';
import { GARDEN_GAME, noteGardenGame } from './hofGarden';

/*
 * Der Recorder (Vorhaben #135, Schritt #142): Eine Stelle in der Web-App zeichnet jedes Partieende im Partiebuch des Passes auf –
 * für alle Spiele ohne Arbeit im Spiel. Lokal und im Hot-Seat eine Zeile je beteiligtem Pass, online nur der eigene Platz.
 * Abgebrochene Partien ohne Ergebnis zählen nicht, Aufgeben ist eine Niederlage (das Ergebnis sagt es).
 */

export const BOOK_KEY = 'brett-und-blatt:partiebuch';
export const TROPHIES_KEY = 'brett-und-blatt:pokale';
/** Zeile in der Siegerehrung, wenn das Aufgeben keine Backzeit bringt (#2378). */
export const NO_BAKE_NOTE = 'Nach dem Aufgeben gibt es keine Backzeit.';
/** Spiele mit dauerhafter Rangliste (`GameInfo.ranking`). */
const RANKED_GAMES: readonly string[] = ['tafelrunde'];

export interface RecordRow {
  /** Pass, dem die Zeile gehört; null: der aktive. */
  passId: string | null;
  game: PlayedGame;
  /** Gewertete Partie (Mindestdauer und -züge, #570): zählt für die Stufen. */
  rated: boolean;
  /** Aufgegeben (#2378): keine Backzeit und kein Quest-Fortschritt. */
  gaveUp?: boolean;
  /** Keine Backzeit (#2378): selbst aufgegeben oder die Partie war durch Aufgeben oder online zu schnell vorbei. */
  noReward?: boolean;
  /** Festes Blatt (#2369): Kennung des Blatts, damit jeder weitere Versuch keine Backzeit mehr bringt. */
  rewardId?: string;
}

export interface RecordInput {
  gameId: string;
  sessionId: string;
  result: Result;
  seats: readonly SeatConfig[];
  endedAt: number;
  durationMs: number;
  /** Punkte je Platz (aus `GameUi.seatScore`), soweit vorhanden. */
  scores?: readonly (number | string | null | undefined)[];
  /** Plätze je Sitz (nur Spiele mit Rangliste, `GameUi.seatPlace`). */
  places?: readonly (number | null)[];
  /** Züge im Zuglog der lokalen Sitzung; online unbekannt (dort zählt nur die Dauer). */
  moves?: number;
  /** Schwellen des Spiels für „gewertet“ (`GameInfo.ratedAfter`); sonst die der Plattform. */
  ratedAfter?: { ms: number; moves: number };
  /** Plätze, die auf diesem Gerät aufgegeben haben (`resignedSeats`). */
  resigned?: readonly number[];
  /** Startwert eines festen Blatts (#2369). */
  sheetSeed?: string;
  /** Online: der eigene Platz (null: Zuschauer, dann wird nichts aufgezeichnet). */
  online?: { yourSeat: number | null; tournament: boolean };
}

/**
 * Zählt dieses Ende überhaupt als Partie? Eine Serie (Skat-Serie) ist eine Sitzung über mehrere Runden: Gibt jemand
 * auf oder läuft die Zeit ab, bevor die erste Runde fertig war, ist das ein Abbruch und kein Ergebnis (#560).
 * Das Ende der ganzen Serie (`reason` fehlt) und eine Aufgabe nach mindestens einer fertigen Runde zählen.
 */
export function countsAsGame(result: Result, seriesRoundsDone?: number | null): boolean {
  if (seriesRoundsDone === undefined || seriesRoundsDone === null) return true;
  if (result.reason === undefined) return true;
  return seriesRoundsDone > 0;
}

/** Hat dieser Platz selbst aufgegeben (#2378)? */
export function gaveUp(input: RecordInput, index: number): boolean {
  if ((input.resigned ?? []).includes(index)) return true;
  return input.result.reason === 'resign' && outcomeFor(input.result, index) === 'loss';
}

/**
 * Bringt diese Zeile keine Backzeit (#2378)? Wer aufgibt, bekommt nichts, auch nach langer Partie. Damit auch niemand den
 * Gegner durch dessen sofortiges Aufgeben füttert, zählt eine durch Aufgeben oder Zeitablauf beendete Partie erst, wenn sie
 * gewertet ist; online ebenso jede Partie, weil dort nicht jedes Ausscheiden am Ergebnis zu erkennen ist.
 */
export function earnsNothing(input: RecordInput, index: number, rated: boolean): boolean {
  if (gaveUp(input, index)) return true;
  const forfeited = input.result.reason === 'resign' || input.result.reason === 'time';
  return !rated && (Boolean(input.online) || forfeited || (input.resigned ?? []).length > 0);
}

/**
 * Spiele, die nur festhalten, wer gewonnen hat (Tischpartie): Ein Sieg ist dort gemeldet, gelost oder verschenkt und ließe
 * sich beliebig oft holen. Sie zählen deshalb für nichts Eigenes: kein Partiebuch, keine Backzeit, kein Pokal, kein Stempel,
 * kein Quest-Fortschritt. Die Turniertabelle zählt der Server, unabhängig davon.
 */
export const UNREWARDED_GAMES: readonly string[] = ['table-match'];

/** Welche Zeilen entstehen aus einem Partieende? Rein, ohne Speicher. */
export function rowsFor(input: RecordInput): RecordRow[] {
  const { seats, result } = input;
  if (UNREWARDED_GAMES.includes(input.gameId)) return [];
  const mode: Mode = input.online ? (input.online.tournament ? 'tournament' : 'online') : localMode(seats);
  const humansSeats = seats.map((seat, index) => ({ seat, index })).filter(({ seat }) => seat.kind === 'human');
  const mine = input.online ? (input.online.yourSeat === null ? [] : humansSeats.filter(({ index }) => index === input.online!.yourSeat).map((entry) => ({ ...entry, passId: null as string | null }))) : [];
  let activeTaken = false;
  const local = input.online
    ? []
    : humansSeats.flatMap(({ seat, index }) => {
        if (seat.passId) return [{ seat, index, passId: seat.passId as string | null }];
        // Plätze mit freiem Namen zählen nicht; der erste gehört dem aktiven Pass.
        if (activeTaken) return [];
        activeTaken = true;
        return [{ seat, index, passId: null as string | null }];
      });
  const rated = isRated({ durationMs: input.durationMs, moves: input.online ? undefined : input.moves }, input.ratedAfter);
  return [...mine, ...local].map(({ index, passId }) => {
    const outcome = outcomeFor(result, index);
    const score = input.scores?.[index];
    return {
      passId,
      rated,
      ...(gaveUp(input, index) ? { gaveUp: true } : {}),
      ...(earnsNothing(input, index, rated) ? { noReward: true } : {}),
      ...(input.sheetSeed ? { rewardId: `blatt:${input.gameId}:${input.sheetSeed}` } : {}),
      game: {
        id: input.sessionId,
        gameId: input.gameId,
        endedAt: input.endedAt,
        durationMs: Math.max(0, input.durationMs),
        mode,
        seats: seats.slice(0, 10).map((seat, i) => ({ name: seat.name, ...(seat.avatar ? { avatar: seat.avatar } : {}), kind: seat.kind, ...(seat.kind === 'bot' && seat.level ? { level: seat.level } : {}), ...(i === index ? { you: true } : {}) })),
        outcome,
        ...(input.places?.[index] ? { place: input.places[index]! } : outcome === 'win' && seats.length > 1 && result.kind === 'win' && result.winners.length === 1 ? { place: 1 } : {}),
        ...(typeof score === 'number' || typeof score === 'string' ? { score } : {}),
      },
    };
  });
}

type RecordListener = () => void;
let recordListeners: Set<RecordListener> | undefined;
function getRecordListeners(): Set<RecordListener> {
  return (recordListeners ??= new Set<RecordListener>());
}

export function onGameRecorded(listener: RecordListener): () => void {
  const set = getRecordListeners();
  set.add(listener);
  return () => set.delete(listener);
}
function notifyRecordListeners(): void {
  if (!recordListeners) return;
  for (const l of recordListeners) {
    try {
      l();
    } catch {
      // still
    }
  }
}

/** Schreibt die Zeilen ins Partiebuch ihrer Pässe und legt Pokale ab. Liefert, ob der aktive Pass einen Pokal bekam. */
export function saveRows(rows: readonly RecordRow[], seats: readonly SeatConfig[]): boolean {
  if (rows.length === 0) return false;
  const level = strongestBot(seats);
  const device = deviceCounterId();
  let trophyForActive = false;
  const guestId = passBook.activeIsGuest() ? passBook.activeId() : undefined;
  for (const row of rows) {
    // Ein Gast zeichnet nichts auf (#558): weder Buch noch Pokal, auch kein „Pokal“-Jubel.
    if (guestId !== undefined && (row.passId === null || row.passId === guestId)) continue;
    let firstHardWin = false;
    passBook.updateStored(row.passId, BOOK_KEY, (raw) => {
      let book = emptyBook();
      try {
        book = sanitizeBook(raw ? JSON.parse(raw) : null);
      } catch {
        // kaputtes Buch: neu anfangen
      }
      firstHardWin = !stampsFor(book, row.game.gameId).find((stamp) => stamp.kind === 'win-hard')!.earned;
      return JSON.stringify(recordGame(book, row.game, device, level, row.rated));
    });
    // Rangliste der Tafelrunde: nur gewertete Partien mit bekanntem Platz.
    if (row.rated && row.game.place && RANKED_GAMES.includes(row.game.gameId)) {
      recordRank(row.passId, device, { place: row.game.place, players: row.game.seats.length, humans: row.game.seats.filter((seat) => seat.kind === 'human').length });
    }
    // Quests (#1650): das Partieende zählt für die Quests des Passes dieser Zeile (nie für Gäste, siehe oben).
    // Nach Aufgeben nicht (#2378), denn Quests können Backzeit bringen.
    try {
      if (!row.gaveUp)
      countQuestEvent(row.passId, {
        kind: 'gameFinished',
        at: row.game.endedAt,
        gameId: row.game.gameId,
        mode: row.game.mode,
        outcome: row.game.outcome,
        rated: row.rated,
        ...(level ? { botLevel: level } : {}),
      });
    } catch {
      // Quests sind eine Zugabe und dürfen nie den Tisch stören.
    }
    const trophy = trophyFor(row.game, level, firstHardWin);
    if (trophy) {
      passBook.updateStored(row.passId, TROPHIES_KEY, (raw) => {
        let list = sanitizeTrophies(null);
        try {
          list = sanitizeTrophies(raw ? JSON.parse(raw) : null);
        } catch {
          // kaputte Liste: neu anfangen
        }
        return JSON.stringify(addTrophy(list, trophy));
      });
      if (row.passId === null) trophyForActive = true;
    }
  }
  // Erster gewerteter Fortschritt des aktiven Passes: jetzt darf das Konto-Angebot erscheinen (#1081), nie mittendrin.
  if (guestId === undefined && rows.some((row) => row.passId === null && row.rated)) offerAccountAfterProgress();
  passSyncSoon();
  notifyRecordListeners();
  return trophyForActive;
}

/** Welcher Platz sammelt fürs Album? Online der eigene, lokal der erste Platz mit freiem Namen (er gehört dem aktiven Pass), sonst der des aktiven Passes. */
export function albumSeat(seats: readonly SeatConfig[], online?: { yourSeat: number | null }): number | null {
  if (online) return online.yourSeat;
  const humans = seats.map((seat, index) => ({ seat, index })).filter(({ seat }) => seat.kind === 'human');
  const free = humans.find(({ seat }) => !seat.passId);
  if (free) return free.index;
  const active = passBook.activeId();
  return humans.find(({ seat }) => seat.passId === active)?.index ?? null;
}

/** Trägt Funde eines Kapitels ins Album des aktiven Passes ein. */
export function saveFinds(chapter: string, total: number, ids: readonly string[]): void {
  if (ids.length === 0) return;
  let changed = false;
  passBook.updateStored(null, ALBUM_KEY, (raw) => {
    let album = sanitizeAlbum(null);
    try {
      album = sanitizeAlbum(raw ? JSON.parse(raw) : null);
    } catch {
      // kaputtes Album: neu anfangen
    }
    const next = recordFinds(album, chapter, total, ids, Date.now());
    // Nichts Neues (`recordFinds` gibt dasselbe Objekt zurück): nichts schreiben und nicht abgleichen (WEB-L-1).
    if (next === album && raw !== null) return raw;
    changed = true;
    return JSON.stringify(next);
  });
  if (!changed) return;
  passSyncSoon();
  notifyRecordListeners();
}

/*
 * Welche Partien dieses Fenster schon verbucht hat. Der Tisch wird für eine beendete Partie mehrmals eingebaut (Menü und
 * zurück, Neuladen in einem beendeten Raum); Zähler ohne eigene Kennungsprüfung (Quests, Lernantworten, Klassenzähler) dürfen
 * dabei nicht noch einmal steigen. Die Merkliste lebt im Arbeitsspeicher und in `sessionStorage` (nur dieses Fenster, bis es
 * schließt) – an den gespeicherten Ständen ändert sie nichts.
 */
const RECORDED_KEY = 'brett-und-blatt:verbucht';
const RECORDED_MAX = 200;

interface RecordedStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/** Merkliste verbuchter Partien: `claim` gibt je Kennung genau einmal true zurück, auch über ein Neuladen hinweg. */
export function createRecordedList(storage: RecordedStorage | null): { claim(sessionId: string): boolean; has(sessionId: string): boolean } {
  const ids = new Set<string>();
  try {
    const raw = JSON.parse(storage?.getItem(RECORDED_KEY) ?? '[]') as unknown;
    if (Array.isArray(raw)) for (const id of raw) if (typeof id === 'string') ids.add(id);
  } catch {
    // unlesbar: Die Liste beginnt leer.
  }
  return {
    has: (sessionId) => ids.has(sessionId),
    claim(sessionId) {
      if (ids.has(sessionId)) return false;
      ids.add(sessionId);
      try {
        storage?.setItem(RECORDED_KEY, JSON.stringify([...ids].slice(-RECORDED_MAX)));
      } catch {
        // ohne Speicher gilt die Liste bis zum Neuladen
      }
      return true;
    },
  };
}

let recordedList: ReturnType<typeof createRecordedList> | null = null;
function recorded(): ReturnType<typeof createRecordedList> {
  if (!recordedList) {
    let storage: RecordedStorage | null = null;
    try {
      storage = typeof window !== 'undefined' ? window.sessionStorage : null;
    } catch {
      storage = null;
    }
    recordedList = createRecordedList(storage);
  }
  return recordedList;
}

/** Hat dieses Fenster die Partie schon verbucht? */
export const hasRecorded = (sessionId: string): boolean => recorded().has(sessionId);
/** Genau einmal true je Kennung. */
export const claimRecording = (sessionId: string): boolean => recorded().claim(sessionId);

/** Haken im Spieltisch: zeichnet das Ergebnis genau einmal je Partie auf. */
export function usePassRecorder(options: {
  session: GameSession;
  gameId: string;
  seatScore?: (view: never, seat: number) => number | string | null;
  /** Serienspiele: beendete Runden (siehe `GameUi.seriesRoundsDone`, #560). */
  seriesRoundsDone?: (view: never) => number;
  /** Spiele mit Rangliste (`GameUi.seatPlace`). */
  seatPlace?: (view: never, seat: number) => number | null;
  /** Kapitel des Spiels im Sammelalbum (#148). */
  album?: AlbumSpec<never>;
  /** Lernen beim Spielen (#223): was die Partie über das Wissen des eigenen Platzes zeigt. */
  learning?: { report: (view: never, seat: number) => { row: string; sure: boolean }[] };
  online?: { yourSeat: number | null; tournament: boolean; display?: boolean };
  /** Schwellen für „gewertet“ aus dem Steckbrief (`GameInfo.ratedAfter`). */
  ratedAfter?: { ms: number; moves: number };
}): { trophy: boolean; reward: string | null; bake: string | null } {
  const { session, gameId, seatScore, seatPlace, seriesRoundsDone, album, learning, online, ratedAfter } = options;
  const [trophy, setTrophy] = useState(false);
  const [reward, setReward] = useState<string | null>(null);
  const [bake, setBake] = useState<string | null>(null);
  const started = useRef<{ id: string; at: number }>({ id: session.id, at: Date.now() });
  // Stickerbuch: Stand beim Betreten des Tisches merken, damit am Ende genau das Neue angekündigt wird.
  const stickers = useRef<Promise<() => void> | null>(null);
  useEffect(() => {
    if (online?.display || passBook.activeIsGuest()) return;
    stickers.current = Promise.all([import('./stickerbook/announce'), import('./stickerbook/collect')]).then(([announce, collect]) => announce.watchStickers(collect.currentBook));
    stickers.current.catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session.id]);
  const done = useRef<string | null>(null);
  if (started.current.id !== session.id) started.current = { id: session.id, at: Date.now() };
  const result = session.result;
  useEffect(() => {
    if (!result || done.current === session.id || online?.display) return;
    done.current = session.id;
    // Wer nur zusieht, bucht nichts: Das darf eine Übernahme aus der VR-Brille nicht sperren.
    if (!claimRecording(online && online.yourSeat === null ? `zuschauer:${session.id}` : session.id)) return;
    // Schon aus der VR-Brille übernommen (eigener Zweitplatz am selben Tisch): nicht noch einmal buchen.
    if (online && isVrBooked(session.id)) return;
    const seats = session.config.seats;
    const view = session.view('spectator') as never;
    const scores = seats.map((_, index) => {
      try {
        return seatScore?.(view, index) ?? null;
      } catch {
        return null;
      }
    });
    const config = session.config as { sheet?: unknown; seed?: unknown };
    const sheetSeed = config.sheet && typeof config.seed === 'string' ? config.seed : null;
    const places = seatPlace ? seats.map((_, index) => seatPlace(view, index)) : undefined;
    let roundsDone: number | null = null;
    try {
      roundsDone = seriesRoundsDone ? seriesRoundsDone(view) : null;
    } catch {
      roundsDone = null;
    }
    const now = Date.now();
    // Anzahl der Züge für „gewertet“ (#570): nur lokal bekannt, online zählt allein die Dauer.
    let moves: number | undefined;
    try {
      const local = session as unknown as { snapshot?: () => { log: unknown } };
      if (!online && typeof local.snapshot === 'function') {
        const snap = local.snapshot();
        if (Array.isArray(snap.log)) moves = snap.log.length;
      }
    } catch {
      // Zugabe, darf nie stören
    }
    const rows = rowsFor({ resigned: resignedSeats(session.id), ...(sheetSeed ? { sheetSeed } : {}), gameId, sessionId: session.id, result, seats, endedAt: now, durationMs: now - started.current.at, scores, ...(places ? { places } : {}), ...(moves !== undefined ? { moves } : {}), ...(ratedAfter ? { ratedAfter } : {}), ...(online ? { online: { yourSeat: online.yourSeat, tournament: online.tournament } } : {}) });
    // Lokale Partien: Zugliste für das Anheften in der Chronik merken (online kennt der Browser Seed und Züge nicht, siehe #99).
    // Im Hot-Seat bekommt jeder beteiligte Pass die Zugliste in seine Ablage (#561); ein Gast zeichnet nichts auf (#558).
    try {
      const local = session as unknown as { snapshot?: () => { config: unknown; log: unknown } };
      if (!online && typeof local.snapshot === 'function') {
        const snap = local.snapshot();
        rememberReplay(session.id, { config: snap.config as never, log: snap.log as never }, [null, ...rows.map((row) => row.passId)]);
      }
    } catch {
      // Zugabe, darf nie stören
    }
    // Lernen beim Spielen: das Ergebnis des eigenen Platzes zählt als Wiederholung der Karten (mit niedrigem Gewicht).
    try {
      const seat = learning && !passBook.activeIsGuest() ? albumSeat(seats, online ? { yourSeat: online.yourSeat } : undefined) : null;
      if (learning && seat !== null && !online?.tournament) recordGameLearning(learning.report(view, seat));
    } catch {
      // Zugabe, darf nie stören
    }
    // Quests (#1667): richtig beantwortete Lernfragen zählen als Ereignis `answerCorrect` im eigenen Pass (nur Zähler und Themen-Schlüssel).
    try {
      if (learning) countLearnAnswers({ gameId, seats, options: session.config.options, report: (seat) => learning.report(view, seat), ...(online ? { online: { yourSeat: online.yourSeat, tournament: online.tournament } } : {}), at: now });
    } catch {
      // Zugabe, darf nie stören
    }
    try {
      if (!countsAsGame(result, roundsDone)) return;
      const saved = saveRows(rows, seats);
      if (saved) setTrophy(true);
      // Brezelbach (#825): jede gewertete Zeile bringt dem Dorf ihres Passes Backzeit.
      try {
        const credited = bakeNoteFor(creditBrezelbach(rows, seats, now));
        const active = passBook.activeId();
        const own = rows.filter((row) => row.passId === null || row.passId === active);
        setBake(credited ?? (own.length > 0 && own.every((row) => row.gaveUp) ? NO_BAKE_NOTE : null));
      } catch {
        // Brezelbach ist eine Zugabe und darf nie den Tisch stören.
      }
      // Stufenaufstieg (#574): ruhige Zeile, nur wenn der aktive Pass mitgespielt hat (Gäste und „nicht anzeigen“ regelt `checkNotice`).
      const activeId = passBook.activeId();
      if (rows.some((row) => row.passId === null || row.passId === activeId)) {
        setReward(checkNotice('game')?.text ?? null);
        void stickers.current?.then((announce) => announce()).catch(() => undefined);
      }
    } catch {
      // Das Partiebuch ist eine Zugabe und darf nie den Tisch stören.
    }
  }, [result, session, gameId, seatScore, seatPlace, seriesRoundsDone, learning, online, ratedAfter]);
  useEffect(() => {
    if (!result) {
      setTrophy(false);
      setReward(null);
      setBake(null);
    }
  }, [result]);
  // Sammelalbum (#148): Funde nach jeder Änderung (und einmal beim Öffnen des Tisches).
  const wantsAlbum = Boolean(album?.finds) && !online?.display;
  const yourSeat = online?.yourSeat;
  const isOnline = Boolean(online); // nur der Wahrheitswert zählt: das Objekt selbst wird in Play bei jedem Zeichnen neu gebaut (WEB-L-1)
  useEffect(() => {
    if (!album?.finds || !wantsAlbum) return;
    const seat = albumSeat(session.config.seats, isOnline ? { yourSeat: yourSeat ?? null } : undefined);
    if (seat === null) return;
    let total: number | null = null;
    const look = (events: readonly import('@brett-und-blatt/engine').GameEvent[]) => {
      try {
        const ids = album.finds!({ view: session.view(seat as never) as never, events, seat, result: session.result });
        if (ids.length === 0) return;
        total ??= album.catalog().length;
        saveFinds(gameId, total, ids);
      } catch {
        // Das Album ist eine Zugabe und darf nie den Tisch stören.
      }
    };
    look([]);
    return session.subscribe((change) => look(change.events));
  }, [session, album, wantsAlbum, gameId, yourSeat, isOnline]);
  // Klostergarten (#1015): gezogene Pflanzen ins Pflanzen-Album des Hofs, einmal je Partie und nur für den eigenen Platz.
  const gardenDone = useRef<string | null>(null);
  useEffect(() => {
    if (!result || gameId !== GARDEN_GAME || online?.display || gardenDone.current === session.id) return;
    gardenDone.current = session.id;
    const seat = albumSeat(session.config.seats, online ? { yourSeat: yourSeat ?? null } : undefined);
    if (seat === null) return;
    try {
      noteGardenGame(session.view(seat as never), seat);
    } catch {
      // Das Album ist eine Zugabe und darf nie den Tisch stören.
    }
  }, [result, session, gameId, online, yourSeat]);
  return { trophy, reward, bake };
}
