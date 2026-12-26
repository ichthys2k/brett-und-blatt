import { cardOrds, derivedCardId } from './collection';
import { answerCard, clampOptions, type LearnOptions } from './learn';
import type { ApkgCard, ApkgRevlog } from './apkg/types';
import type { AnkiCollection } from './types';

/*
 * Lernbuch (#101, L5): der Lernstand der eigenen Sammlung. Er liegt im Pass-Block `lernen` und wird mit anderen Geräten zusammengeführt:
 * je Karte gilt die jüngste Antwort, das Protokoll vereinigt sich (nach Kennung), Lerntage vereinigen sich. Platz sparen: je Karte ein
 * Zahlenfeld statt Objekt, Protokoll nur 30 Tage (Älteres als Zähler), höchstens 400 Lerntage. Die Zahl der Karten ist nicht begrenzt:
 * Passt das Lernbuch nicht mehr in einen Block der Sicherung, verteilt sie es auf Teile (`learnBookEntries`). Karten importierter
 * Pakete liegen nicht hier, sondern bei den Paketen.
 */

const DAY = 86400;
export const LEARN_LOG_DAYS = 30;
export const LEARN_MAX_DAYS = 400;
/** So viele Antworten bleiben einzeln im Protokoll (gut 600 am Tag); Älteres zählt nur noch als Summe. Schont den Gerätespeicher. */
export const LEARN_MAX_LOG = 20_000;

/** `[type, queue, due, ivl, factor, reps, lapses, left, mod, s, d, lrt]` */
export type StoredCard = [number, number, number, number, number, number, number, number, number, number, number, number];

export interface LearnBook {
  v: 1;
  /** Tag 0 (Sekunden), fest ab dem ersten Gebrauch. 0 = noch nicht benutzt. */
  crt: number;
  cards: Record<string, StoredCard>;
  /** Protokoll der letzten 30 Tage, jüngste zuletzt. */
  log: ApkgRevlog[];
  /** Antworten, die schon aus dem Protokoll herausgefallen sind. */
  older: number;
  /** Lerntage (Tageszahlen ab `crt`). */
  days: number[];
  options: LearnOptions;
  /** Wann die Einstellungen zuletzt geändert wurden (ms); die jüngeren gewinnen beim Zusammenführen. */
  optionsAt: number;
}

export const emptyLearnBook = (crt = 0): LearnBook => ({ v: 1, crt, cards: {}, log: [], older: 0, days: [], options: clampOptions(undefined), optionsAt: 0 });

const finite = (v: unknown, fallback = 0): number => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);

export function sanitizeLearnBook(value: unknown): LearnBook {
  if (!value || typeof value !== 'object') return emptyLearnBook();
  const raw = value as Record<string, unknown>;
  const cards: Record<string, StoredCard> = {};
  if (raw.cards && typeof raw.cards === 'object') {
    for (const [id, t] of Object.entries(raw.cards as Record<string, unknown>)) {
      if (!/^\d{1,16}$/.test(id) || !Array.isArray(t) || t.length !== 12) continue;
      const row = t.map((x) => finite(x)) as StoredCard;
      if (row[0] < 0 || row[0] > 3 || row[1] < -3 || row[1] > 3) continue;
      cards[id] = row;
    }
  }
  const log: ApkgRevlog[] = [];
  if (Array.isArray(raw.log)) {
    for (const e of raw.log) {
      if (!Array.isArray(e) || e.length !== 7) continue;
      const [id, cid, ease, ivl, lastIvl, time, type] = e.map((x) => finite(x));
      if (id! > 0 && cid! > 0 && ease! >= 1 && ease! <= 4) log.push({ id: id!, cid: cid!, usn: -1, ease: ease!, ivl: ivl!, lastIvl: lastIvl!, factor: 0, time: time!, type: type! });
    }
  }
  const days = Array.isArray(raw.days) ? [...new Set((raw.days as unknown[]).map((d) => Math.trunc(finite(d, -1))).filter((d) => d >= 0))].sort((a, b) => a - b).slice(-LEARN_MAX_DAYS) : [];
  return { v: 1, crt: Math.max(0, Math.trunc(finite(raw.crt))), cards, log: log.sort((a, b) => a.id - b.id), older: Math.max(0, Math.trunc(finite(raw.older))), days, options: clampOptions(raw.options as Partial<LearnOptions> | undefined), optionsAt: Math.max(0, finite(raw.optionsAt)) };
}

/** Die Form für die Speicherung (Protokolleinträge als Zahlenfelder). */
export function learnBookToStored(book: LearnBook): unknown {
  return { v: 1, crt: book.crt, cards: book.cards, log: book.log.map((e) => [e.id, e.cid, e.ease, e.ivl, e.lastIvl, e.time, e.type]), older: book.older, days: book.days, options: book.options, optionsAt: book.optionsAt };
}

/** Kürzt auf die Zeitfenster und die Länge des Protokolls; mit Sammlung fallen Karten gelöschter Notizen weg. */
export function compactLearnBook(book: LearnBook, now: number, col?: AnkiCollection): LearnBook {
  let log = book.log;
  let older = book.older;
  const cutoff = now - LEARN_LOG_DAYS * DAY * 1000;
  const kept = log.filter((e) => e.id >= cutoff);
  older += log.length - kept.length;
  log = kept;
  let cards = book.cards;
  if (col) {
    const alive = new Set<string>();
    const types = new Map(col.notetypes.map((nt) => [nt.id, nt]));
    for (const note of col.notes) {
      const nt = types.get(note.mid);
      if (nt) for (const ord of cardOrds(nt, note.fields)) alive.add(String(derivedCardId(note.id, ord)));
    }
    cards = Object.fromEntries(Object.entries(cards).filter(([id]) => alive.has(id)));
  }
  if (log.length > LEARN_MAX_LOG) {
    older += log.length - LEARN_MAX_LOG;
    log = log.slice(-LEARN_MAX_LOG);
  }
  return { ...book, cards, log, older, days: book.days.slice(-LEARN_MAX_DAYS) };
}

/** Schiebt Fälligkeitstage von Wiederholungskarten, wenn ein anderes Gerät einen anderen Tag 0 hat. */
function rebase(book: LearnBook, crt: number): LearnBook {
  if (book.crt === crt || book.crt === 0) return { ...book, crt };
  const delta = Math.round((book.crt - crt) / DAY);
  const cards = Object.fromEntries(Object.entries(book.cards).map(([id, c]) => [id, c[1] === 2 || c[1] === 3 ? ([...c.slice(0, 2), c[2] + delta, ...c.slice(3)] as StoredCard) : c]));
  return { ...book, crt, cards, days: book.days.map((d) => d + delta).filter((d) => d >= 0) };
}

export function mergeLearnBooks(a: LearnBook, b: LearnBook): LearnBook {
  if (b.crt === 0 && Object.keys(b.cards).length === 0 && b.log.length === 0 && b.days.length === 0) return a.crt === 0 ? { ...a, options: a.optionsAt >= b.optionsAt ? a.options : b.options } : a;
  if (a.crt === 0 && Object.keys(a.cards).length === 0 && a.log.length === 0 && a.days.length === 0) return b;
  const crt = Math.min(...[a.crt, b.crt].filter((c) => c > 0));
  const x = rebase(a, crt);
  const y = rebase(b, crt);
  const cards: Record<string, StoredCard> = { ...x.cards };
  for (const [id, c] of Object.entries(y.cards)) {
    const mine = cards[id];
    // je Karte die jüngste Antwort (Feld 8 = Änderungszeit), bei Gleichstand die mit mehr Wiederholungen; danach entscheidet der Text,
    // damit beide Geräte denselben Eintrag behalten
    if (!mine || c[8] > mine[8] || (c[8] === mine[8] && (c[5] > mine[5] || (c[5] === mine[5] && JSON.stringify(c) > JSON.stringify(mine))))) cards[id] = c;
  }
  const seen = new Set<number>();
  const log = [...x.log, ...y.log].filter((e) => (seen.has(e.id) ? false : (seen.add(e.id), true))).sort((p, q) => p.id - q.id);
  const [newer, other] = x.optionsAt >= y.optionsAt ? [x, y] : [y, x];
  return { v: 1, crt, cards, log, older: Math.max(x.older, y.older), days: [...new Set([...x.days, ...y.days])].sort((p, q) => p - q), options: newer.options, optionsAt: Math.max(newer.optionsAt, other.optionsAt) };
}

export function sameLearnBook(a: LearnBook, b: LearnBook): boolean {
  return JSON.stringify(learnBookToStored(a)) === JSON.stringify(learnBookToStored(b));
}

/*
 * Das Lernbuch als einzelne Einträge für eine Sicherung in Teilen: `<Karte>` mit dem Stand der Karte, `<Karte>/<Kennung>` je Antwort
 * (eine Antwort ändert so nur einen Teil) und `buch` für alles Übrige. Jede Karte trägt ihren eigenen Tag 0 mit, weil die Teile
 * nacheinander geschrieben werden: So stimmt die Fälligkeit auch dann, wenn ein anderer Teil schon einen anderen Tag 0 nennt.
 */
export function learnBookEntries(book: LearnBook): Record<string, unknown> {
  const { cards, log, ...rest } = learnBookToStored(book) as { cards: Record<string, StoredCard>; log: number[][] } & Record<string, unknown>;
  const out: Record<string, unknown> = { buch: rest };
  for (const [id, card] of Object.entries(cards)) out[id] = [...card, book.crt];
  for (const entry of log) out[`${entry[1]}/${entry[0]}`] = entry;
  return out;
}

/** Umkehrung von `learnBookEntries`; das Ergebnis läuft noch durch `sanitizeLearnBook`. */
export function learnBookFromEntries(entries: Record<string, unknown>): unknown {
  const rest = (entries.buch && typeof entries.buch === 'object' ? entries.buch : {}) as Record<string, unknown>;
  const rows = Object.entries(entries).filter((e): e is [string, number[]] => Array.isArray(e[1]));
  const cardRows = rows.filter(([key, row]) => !key.includes('/') && row.length === 13);
  const crt = finite(rest.crt) || cardRows[0]?.[1][12] || 0;
  const cards: Record<string, number[]> = {};
  for (const [id, row] of cardRows) {
    const card = row.slice(0, 12);
    // Fälligkeit von Wiederholungskarten zählt in Tagen ab Tag 0
    if (card[1] === 2 || card[1] === 3) card[2]! += Math.round((row[12]! - crt) / DAY);
    cards[id] = card;
  }
  return { ...rest, crt, cards, log: rows.filter(([key]) => key.includes('/')).map(([, row]) => row) };
}

// ---------------------------------------------------------------- Karten

function fromStored(id: number, nid: number, did: number, ord: number, t: StoredCard): ApkgCard {
  const data: Record<string, number> = {};
  if (t[9] > 0) Object.assign(data, { s: t[9], d: t[10], dr: 0.9, lrt: t[11] });
  return { id, nid, did, ord, mod: t[8], usn: -1, type: t[0], queue: t[1], due: t[2], ivl: t[3], factor: t[4], reps: t[5], lapses: t[6], left: t[7], odue: 0, odid: 0, flags: 0, data: t[9] > 0 ? JSON.stringify(data) : '' };
}

function toStoredCard(card: ApkgCard): StoredCard {
  let s = 0;
  let d = 0;
  let lrt = 0;
  try {
    const data = JSON.parse(card.data || '{}') as Record<string, unknown>;
    s = finite(data.s);
    d = finite(data.d);
    lrt = finite(data.lrt);
  } catch {
    // ohne lesbare Daten bleibt der FSRS-Zustand leer
  }
  return [card.type, card.queue, card.due, card.ivl, card.factor, card.reps, card.lapses, card.left, card.mod, s, d, lrt];
}

/** Alle Karten der Sammlung im Anki-Format, mit dem Lernstand aus dem Buch; Neues in der Reihenfolge der Notizen. */
export function learnCards(col: AnkiCollection, book: LearnBook): ApkgCard[] {
  const types = new Map(col.notetypes.map((nt) => [nt.id, nt]));
  const out: ApkgCard[] = [];
  let position = 1;
  for (const note of col.notes) {
    const nt = types.get(note.mid);
    if (!nt) continue;
    for (const ord of cardOrds(nt, note.fields)) {
      const id = derivedCardId(note.id, ord);
      const stored = book.cards[String(id)];
      if (stored && stored[0] !== 0) {
        out.push(fromStored(id, note.id, note.did, ord, stored));
        position++;
      } else out.push({ id, nid: note.id, did: note.did, ord, mod: stored?.[8] ?? 0, usn: -1, type: 0, queue: 0, due: position++, ivl: 0, factor: 0, reps: 0, lapses: 0, left: 0, odue: 0, odid: 0, flags: 0, data: '' });
    }
  }
  return out;
}

/** Trägt eine Antwort ins Buch ein (Karte, Protokoll, Lerntag). */
export function recordAnswer(book: LearnBook, card: ApkgCard, log: ApkgRevlog, now: number, col?: AnkiCollection): LearnBook {
  const crt = book.crt;
  const today = Math.floor((now / 1000 - crt) / DAY);
  const days = book.days.includes(today) ? book.days : [...book.days, today];
  return compactLearnBook({ ...book, cards: { ...book.cards, [String(card.id)]: toStoredCard(card) }, log: [...book.log, log], days }, now, col);
}

/** Trägt nur einen Protokolleintrag ein, ohne die Karte zu ändern (Üben einer Auswahl, Art 3 „Filterstapel“). */
export function recordPractice(book: LearnBook, log: ApkgRevlog, now: number, col?: AnkiCollection): LearnBook {
  const today = Math.floor((now / 1000 - book.crt) / DAY);
  const days = book.days.includes(today) ? book.days : [...book.days, today];
  return compactLearnBook({ ...book, log: [...book.log, log], days }, now, col);
}

/** Stellt eine Karte wieder auf „neu“. Der Eintrag bleibt (mit neuer Änderungszeit), damit andere Geräte die Karte nicht zurückbringen. */
export function forgetCard(book: LearnBook, cardId: number, now: number): LearnBook {
  return { ...book, cards: { ...book.cards, [String(cardId)]: [0, 0, 0, 0, 0, 0, 0, 0, Math.floor(now / 1000), 0, 0, 0] } };
}

// ---------------------------------------------------------------- Lernen beim Spielen (L6)

const NOTE_ROW = /^n-([0-9a-f]{6,16})$/;
/** Die Notiz hinter der Kennung einer Paar-Zeile (`n-<hex>`); null bei Kennungen anderer Herkunft. */
export const noteIdOfRow = (rowId: string): number | null => {
  const m = NOTE_ROW.exec(rowId);
  return m ? parseInt(m[1]!, 16) : null;
};

/** Die erste Karte einer Notiz (Vorderseite → Rückseite), die im Spiel abgefragt wird. */
function firstCardOf(col: AnkiCollection, noteId: number): number | null {
  const note = col.notes.find((n) => n.id === noteId);
  const nt = note && col.notetypes.find((t) => t.id === note.mid);
  if (!note || !nt) return null;
  const ords = cardOrds(nt, note.fields);
  return ords.length > 0 ? derivedCardId(note.id, Math.min(...ords)) : null;
}

/**
 * Kennungen der Paar-Zeilen, die heute zu lernen sind: fällige Wiederholungs- und Lernkarten, nicht die neuen (die kommen aus dem
 * Zufall dazu). Für die Option „Fällige Karten bevorzugen“.
 */
export function dueRowIds(col: AnkiCollection, book: LearnBook, rowIds: Iterable<string>, now: number): Set<string> {
  return dueRowsBy(rowIds, book.crt, now, (noteId) => {
    const cardId = firstCardOf(col, noteId);
    const c = cardId === null ? undefined : book.cards[String(cardId)];
    return c && { type: c[0], queue: c[1], due: c[2] };
  });
}

/**
 * Wie `dueRowIds`, aber für ein importiertes Anki-Paket (#581): Dessen Lernstand liegt nicht im Lernbuch, sondern in den Karten des
 * Pakets selbst. Je Notiz zählt die Karte mit der kleinsten Vorlagennummer (Vorderseite → Rückseite), wie im Spiel abgefragt.
 */
export function dueRowIdsOfCards(cards: readonly ApkgCard[], crt: number, rowIds: Iterable<string>, now: number): Set<string> {
  const first = new Map<number, ApkgCard>();
  for (const card of cards) {
    const known = first.get(card.nid);
    if (!known || card.ord < known.ord) first.set(card.nid, card);
  }
  return dueRowsBy(rowIds, crt, now, (noteId) => first.get(noteId));
}

function dueRowsBy(rowIds: Iterable<string>, crt: number, now: number, cardOf: (noteId: number) => { type: number; queue: number; due: number } | undefined): Set<string> {
  const today = Math.floor((now / 1000 - crt) / DAY);
  const nowSec = Math.floor(now / 1000);
  const out = new Set<string>();
  for (const row of rowIds) {
    const noteId = noteIdOfRow(row);
    const c = noteId === null ? undefined : cardOf(noteId);
    if (!c || c.type === 0) continue;
    // queue 1: Zeitpunkt (Sekunden), queue 2/3: Tageszahl
    if (c.queue === 1 ? c.due <= nowSec : (c.queue === 2 || c.queue === 3) && c.due <= today) out.add(row);
  }
  return out;
}

/** Was ein Spiel über eine Karte weiß. */
export interface GameResult {
  /** Kennung der Paar-Zeile (`n-<hex>`) oder `guid:<guid>` einer Notiz der eigenen Sammlung (#1131). */
  row: string;
  /** Sicher gewusst (Gut) oder unsicher (Schwer). */
  sure: boolean;
  /** Kennung des typischen Fehlers einer falschen Auswahl (#1128), z. B. `nenner-addiert`. */
  trap?: string;
}

/** Wie oft welcher typische Fehler gewählt wurde (#1128): Regel → Anzahl. Nur auf diesem Gerät, ohne Namen. */
export type TrapTally = Record<string, number>;

const TRAP_ID = /^[a-z0-9äöüß][a-z0-9äöüß-]{0,40}$/;
const TRAP_MAX_RULES = 80;

/** Zählt die Fehlerregeln aus Spielergebnissen dazu; fremde oder zu viele Kennungen fallen weg. */
export function addTraps(tally: unknown, results: readonly GameResult[]): TrapTally {
  const out: TrapTally = {};
  if (tally && typeof tally === 'object') {
    for (const [rule, n] of Object.entries(tally as Record<string, unknown>)) if (TRAP_ID.test(rule) && typeof n === 'number' && Number.isInteger(n) && n > 0) out[rule] = n;
  }
  for (const r of results) {
    if (!r.trap || r.sure || !TRAP_ID.test(r.trap)) continue;
    if (!(r.trap in out) && Object.keys(out).length >= TRAP_MAX_RULES) continue;
    out[r.trap] = (out[r.trap] ?? 0) + 1;
  }
  return out;
}

/**
 * Trägt Spielergebnisse als Wiederholungen ein. Das Gewicht ist niedriger als im Karteikasten: Spiele haben Glück im Spiel, deshalb zählt
 * „sicher“ nur als Gut, „unsicher“ nur als Schwer (nie als Nochmal), und eine Karte, die noch gar nicht fällig ist, bleibt unberührt
 * (zu frühes Wiederholen verfälscht den Plan). Neue Karten beginnen damit zu lernen.
 */
export function applyGameResults(col: AnkiCollection, book: LearnBook, results: readonly GameResult[], now: number): { book: LearnBook; applied: number } {
  const crt = book.crt;
  const today = Math.floor((now / 1000 - crt) / DAY);
  const nowSec = Math.floor(now / 1000);
  const seen = new Set<string>();
  let next = book;
  let applied = 0;
  for (const result of results) {
    if (seen.has(result.row)) continue;
    seen.add(result.row);
    // `guid:<guid>` (#1131): eingebaute Mathe-Spiele melden ihre Aufgabenart über die guid der übernommenen Vorlage.
    const byGuid = result.row.startsWith('guid:') ? col.notes.find((n) => n.guid === result.row.slice(5)) : undefined;
    const noteId = byGuid ? byGuid.id : noteIdOfRow(result.row);
    const note = noteId === null ? undefined : (byGuid ?? col.notes.find((n) => n.id === noteId));
    const cardId = noteId === null ? null : firstCardOf(col, noteId);
    if (!note || cardId === null) continue;
    const card = learnCards({ ...col, notes: [note] }, next).find((c) => c.id === cardId);
    if (!card) continue;
    const early = (card.queue === 2 || card.queue === 3) && card.due > today;
    const waiting = card.queue === 1 && card.due > nowSec + 20 * 60;
    if (early || waiting || card.queue < 0) continue;
    const r = answerCard(card, result.sure ? 3 : 2, crt, now, next.options, next.log.filter((e) => e.cid === card.id));
    next = recordAnswer(next, r.card, r.log, now, col);
    now += 1; // gleiche Millisekunde wäre dieselbe Protokoll-Kennung
    applied++;
  }
  return { book: next, applied };
}
