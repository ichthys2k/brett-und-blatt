import { ORDER_MAX, ORDER_PART_MAX, orderProblem, orderToolCode } from '@brett-und-blatt/engine';
import { ACTION_SECONDS_MAX, ACTION_TEXT_MAX, ACTION_TITLE_MAX, actionInfo, builtinAction, type BoardAction } from './actions';
import { isMediaId } from './media';

/*
 * Eigene Tafeln (Etappe 3): Aufbau, Grenzen, Prüfung, der Wert der verborgenen Option `tafel`, Ausgabe und Import. Reine Logik ohne
 * DOM. Die Datei zum Teilen hat dasselbe Format wie die JSON-Kataloge der früheren App; Import und eigene Ausgabe laufen über
 * denselben Leser. Fremde Dateien sind nicht vertrauenswürdig: Es zählt nur Text, jedes Feld wird geprüft und gekürzt.
 */

export const POINTS = [20, 40, 60, 80, 100] as const;
export type Points = (typeof POINTS)[number];

export const CATEGORIES_MAX = 6;
export const ENTRIES_MAX = 8;
export const WRONG_MAX = 3;
export const TITLE_MAX = 60;
export const CATEGORY_MAX = 40;
export const QUESTION_MAX = 200;
export const ANSWER_MAX = 120;
export const INFO_MAX = 200;
const TAG_MAX = 30;
const TAGS_MAX = 10;

/** Höchstlänge des Optionswerts `tafel`. */
export const BOARD_OPTION_MAX = 14_000;
/** So lang darf der Wert als Zeichenkette in der Raum-Nachricht höchstens sein (Nachrichten fassen 16 000 Zeichen). */
const BOARD_MESSAGE_MAX = 15_500;
/** Höchstgröße einer Datei oder eines entpackten Codes. */
export const BOARD_FILE_MAX = 512 * 1024;

export interface BoardEntry {
  points: Points;
  /** Joker-Feld: keine Frage, die Punkte gehen an das Team an der Reihe. */
  joker?: boolean;
  question: string;
  answer: string;
  /** Falsche Antworten für die Auswahl am Handy. */
  wrong: string[];
  /** Zusatz, der mit der Lösung erscheint. */
  info: string;
  /** „Reihenfolge legen“: die Teile in der richtigen Reihenfolge; dann sind `answer` und `wrong` leer. */
  order?: string[];
  /** Bild, Ton oder Video auf diesem Gerät: nur die zufällige Kennung (`media.ts`, `mediaStore.ts`). */
  media?: string;
  /** „Stelle im Bild zeigen“: Die Markierung liegt beim Bild; geantwortet wird mündlich. */
  spot?: true;
  /** Aktionsfeld statt Frage (`actions.ts`); dann sind die Texte leer. */
  action?: BoardAction;
}

export interface BoardCategory {
  name: string;
  entries: BoardEntry[];
}

export interface PrizeBoard {
  title: string;
  tags: string[];
  categories: BoardCategory[];
}

const isObject = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const rawText = (value: unknown): string => (typeof value === 'string' ? value : typeof value === 'number' && Number.isFinite(value) ? String(value) : '');
/** Eine Zeile ohne Steuer- und Richtungszeichen. */
export const cleanText = (value: unknown): string =>
  rawText(value)
    .slice(0, 4000)
    .replace(/[\u200B\u200E\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, '')
    .replace(/[\p{Cc}\s]+/gu, ' ')
    .trim();
const clip = (value: unknown, max: number): string => cleanText(value).slice(0, max).trim();

/** Nächster erlaubter Punktwert. */
export const toPoints = (value: number): Points => (Math.min(100, Math.max(20, Math.round((Number.isFinite(value) ? value : 20) / 20) * 20)) as Points);

export const emptyEntry = (points: Points = 20): BoardEntry => ({ points, question: '', answer: '', wrong: [], info: '' });
export const emptyBoard = (): PrizeBoard => ({ title: 'Neue Tafel', tags: [], categories: [{ name: 'Kategorie 1', entries: [] }] });

function sanitizeAction(value: unknown): BoardAction | null {
  if (typeof value === 'number') return builtinAction(value) ? value : null;
  if (!isObject(value)) return null;
  const seconds = Math.round(Number(value.seconds));
  return { title: clip(value.title, ACTION_TITLE_MAX), text: clip(value.text, ACTION_TEXT_MAX), seconds: Number.isFinite(seconds) ? Math.min(ACTION_SECONDS_MAX, Math.max(0, seconds)) : 0 };
}

function sanitizeEntry(value: unknown): BoardEntry | null {
  if (!isObject(value)) return null;
  const points = toPoints(Number(value.points));
  if (value.joker === true) return { ...emptyEntry(points), joker: true };
  const action = sanitizeAction(value.action);
  if (action !== null) return { ...emptyEntry(points), action };
  const media = isMediaId(value.media) ? value.media : null;
  if (Array.isArray(value.order)) {
    // Leere Teile bleiben beim Bearbeiten stehen; `boardProblem` meldet sie.
    const order = value.order.slice(0, ORDER_MAX).map((part) => clip(part, ORDER_PART_MAX));
    return { ...emptyEntry(points), question: clip(value.question, QUESTION_MAX), info: clip(value.info, INFO_MAX), order, ...(media ? { media } : {}) };
  }
  const answer = clip(value.answer, ANSWER_MAX);
  const wrong = [...new Set(list(value.wrong).map((w) => clip(w, ANSWER_MAX)))].filter((w) => w && w !== answer).slice(0, WRONG_MAX);
  return { points, question: clip(value.question, QUESTION_MAX), answer, wrong, info: clip(value.info, INFO_MAX), ...(media ? { media, ...(value.spot ? { spot: true as const } : {}) } : {}) };
}

/** Eine gespeicherte Tafel wieder in Form bringen; unfertige Fragen bleiben erhalten. */
export function sanitizeBoard(value: unknown): PrizeBoard | null {
  if (!isObject(value) || !Array.isArray(value.categories)) return null;
  return {
    title: clip(value.title, TITLE_MAX),
    tags: list(value.tags).map((t) => clip(t, TAG_MAX)).filter(Boolean).slice(0, TAGS_MAX),
    categories: value.categories.slice(0, CATEGORIES_MAX).filter(isObject).map((c) => ({
      name: clip(c.name, CATEGORY_MAX),
      entries: sortEntries(list(c.entries).slice(0, ENTRIES_MAX).flatMap((e) => sanitizeEntry(e) ?? [])),
    })),
  };
}

export const sortEntries = (entries: readonly BoardEntry[]): BoardEntry[] => [...entries].sort((a, b) => a.points - b.points);

export const questionCount = (board: PrizeBoard): number => board.categories.reduce((sum, c) => sum + c.entries.filter((e) => !e.joker && e.action === undefined).length, 0);
export const actionCount = (board: PrizeBoard): number => board.categories.reduce((sum, c) => sum + c.entries.filter((e) => !e.joker && e.action !== undefined).length, 0);

/** Kompakte Form für die Option: ohne Schlagwörter, leere Felder am Ende weggelassen. */
function compact(board: PrizeBoard): string {
  return JSON.stringify({
    t: board.title,
    c: board.categories.map((c) => [
      c.name,
      c.entries.map((e) => {
        if (e.joker) return [e.points];
        if (e.action !== undefined) return [e.points, typeof e.action === 'number' ? { a: e.action } : { t: e.action.title, d: e.action.text, s: e.action.seconds }];
        if (e.order) return [e.points, e.question, e.order, ...(e.info || e.media ? [[], e.info] : []), ...(e.media ? [e.media] : [])];
        const row: unknown[] = [e.points, e.question, e.answer];
        if (e.wrong.length || e.info || e.media) row.push(e.wrong);
        if (e.info || e.media) row.push(e.info);
        if (e.media) row.push(e.media, ...(e.spot ? [1] : []));
        return row;
      }),
    ]),
  });
}

/** Wie viel vom Platz die Tafel braucht (Zeichen), gemessen am strengeren der beiden Limits. */
export function boardSize(board: PrizeBoard): number {
  const value = compact(board);
  return Math.max(value.length, JSON.stringify(value).length - (BOARD_MESSAGE_MAX - BOARD_OPTION_MAX));
}

/** Warum sich die Tafel nicht spielen lässt; null, wenn sie spielbar ist. */
export function boardProblem(board: PrizeBoard): string | null {
  if (board.categories.length === 0) return 'Es fehlt eine Kategorie.';
  if (board.categories.length > CATEGORIES_MAX) return `Höchstens ${CATEGORIES_MAX} Kategorien.`;
  for (const [i, category] of board.categories.entries()) {
    const name = category.name || `Kategorie ${i + 1}`;
    if (!category.name) return `${name} braucht einen Namen.`;
    if (category.entries.length === 0) return `„${name}“ hat noch kein Feld.`;
    if (category.entries.length > ENTRIES_MAX) return `„${name}“ hat mehr als ${ENTRIES_MAX} Felder.`;
    for (const e of category.entries) {
      if (e.action !== undefined && !actionInfo(e.action).title) return `„${name}“, ${e.points} Punkte: Die Aktion braucht einen Titel.`;
      if (!e.order || e.joker) continue;
      const problem = !e.question ? 'Frage fehlt.' : (orderProblem(e.order) ?? (orderToolCode(e.order).length > 600 ? 'Die Teile sind zu lang.' : null));
      if (problem) return `„${name}“, ${e.points} Punkte: ${problem}`;
    }
    const open = category.entries.find((e) => !e.joker && !e.order && e.action === undefined && (!e.question || !e.answer));
    if (open) return `„${name}“, ${open.points} Punkte: Frage oder Lösung fehlt.`;
  }
  if (questionCount(board) + actionCount(board) === 0) return 'Die Tafel braucht mindestens eine Frage oder Aktion.';
  const size = boardSize(board);
  if (size > BOARD_OPTION_MAX) return `Die Tafel ist zu groß zum Spielen (${size} von ${BOARD_OPTION_MAX} Zeichen). Bitte Fragen oder Zusätze kürzen.`;
  return null;
}

/** Der Wert der Option `tafel`; nur für spielbare Tafeln. */
export function encodeBoard(board: PrizeBoard): string {
  const clean = sanitizeBoard(board);
  const problem = clean ? boardProblem(clean) : 'Die Tafel ist unvollständig.';
  if (!clean || problem) throw new Error(problem ?? '');
  return compact(clean);
}

export function decodeBoard(value: unknown): PrizeBoard | null {
  if (typeof value !== 'string' || !value || value.length > BOARD_OPTION_MAX) return null;
  try {
    const data: unknown = JSON.parse(value);
    if (!isObject(data) || !Array.isArray(data.c) || data.c.length > CATEGORIES_MAX) return null;
    const board = sanitizeBoard({
      title: data.t,
      categories: data.c.map((c) => ({
        name: list(c)[0],
        entries: list(list(c)[1]).map((row) => {
          const [points, question, answer, wrong, info, media, spot] = list(row);
          if (list(row).length === 1) return { points, joker: true };
          if (isObject(question)) return { points, action: 'a' in question ? question.a : { title: question.t, text: question.d, seconds: question.s } };
          return Array.isArray(answer) ? { points, question, order: answer, info, media } : { points, question, answer, wrong, info, media, spot };
        }),
      })),
    });
    return board && !boardProblem(board) ? board : null;
  } catch {
    return null;
  }
}

/** Kurzform für die Clients (online): Titel, Kategorien und Fragenzahl, ohne Inhalt. */
export function redactBoard(value: string): string {
  const board = decodeBoard(value);
  return board ? JSON.stringify({ n: board.title, k: board.categories.length, q: questionCount(board), ...(actionCount(board) ? { a: actionCount(board) } : {}) }) : '';
}

/** Titel und Größe aus dem vollen Wert oder der Kurzform; null ohne eigene Tafel. */
export function boardSummary(value: unknown): { title: string; categories: number; questions: number; actions?: number } | null {
  if (typeof value !== 'string' || !value) return null;
  const board = decodeBoard(value);
  if (board) return { title: board.title, categories: board.categories.length, questions: questionCount(board), ...(actionCount(board) ? { actions: actionCount(board) } : {}) };
  try {
    const v: unknown = JSON.parse(value);
    if (isObject(v) && typeof v.n === 'string' && typeof v.k === 'number' && typeof v.q === 'number') return { title: v.n, categories: v.k, questions: v.q, ...(typeof v.a === 'number' ? { actions: v.a } : {}) };
  } catch {
    // keine Kurzform
  }
  return null;
}

// ---------------------------------------------------------------- Datei: Ausgabe und Import

export function exportBoard(board: PrizeBoard): string {
  return JSON.stringify(
    {
      title: board.title,
      tags: board.tags,
      categories: board.categories.map((c) => ({
        name: c.name,
        questions: c.entries.map((e) =>
          e.joker
            ? { points: e.points, type: 'joker', question: '', answer: '', isJoker: true }
            : e.action !== undefined
              ? { points: e.points, type: 'action', ...(typeof e.action === 'number' ? { minigameId: e.action } : { action: { title: e.action.title, description: e.action.text, time: e.action.seconds } }) }
            : e.order
              ? { points: e.points, type: 'order', question: e.question, order: e.order, ...(e.info ? { info: e.info } : {}) }
              : {
                points: e.points,
                type: e.wrong.length ? 'choice' : 'classic',
                question: e.question,
                answer: e.answer,
                ...(e.wrong.length ? { options: [e.answer, ...e.wrong], correctOptionIndex: 0 } : {}),
                ...(e.info ? { info: e.info } : {}),
              },
        ),
      })),
    },
    null,
    2,
  );
}

/** Was beim Einlesen nicht oder nicht unverändert übernommen wurde. */
export interface ImportReport {
  /** Minispiel-Felder ohne passende Aktion (unbekannte Nummer, weggelassenes oder Handy-Spiel). */
  minigames: number;
  /** Deren Nummern, soweit angegeben. */
  minigameIds: string[];
  /** Reihenfolge-Fragen in einem Aufbau, der sich nicht sicher deuten lässt. */
  ordering: number;
  /** Fragen, deren Bild- oder Ton-Adresse weggelassen wurde (mit Fundort). */
  media: string[];
  /** Fragen ohne Text oder ohne Lösung. */
  incomplete: number;
  /** Über die Höchstzahl an Kategorien oder Feldern hinaus. */
  overflow: number;
  /** Angepasste Punktwerte. */
  points: number;
  /** Felder mit gekürzten Texten oder Antworten. */
  shortened: number;
}

export const importNotes = (report: ImportReport): string[] => {
  const n = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;
  return [
    ...(report.minigames
      ? [`${n(report.minigames, 'Minispiel-Feld übersprungen', 'Minispiel-Felder übersprungen')}: Dafür gibt es keine Aktion${report.minigameIds.length ? ` (Minispiel ${report.minigameIds.join(', ')})` : ''}.`]
      : []),
    ...(report.ordering ? [`${n(report.ordering, 'Reihenfolge-Frage übersprungen', 'Reihenfolge-Fragen übersprungen')} (Aufbau nicht erkannt, bitte im Editor neu anlegen).`] : []),
    ...(report.media.length
      ? [`${n(report.media.length, 'Frage ohne ihr Bild oder ihren Ton übernommen', 'Fragen ohne ihr Bild oder ihren Ton übernommen')} – es wird nichts aus dem Netz geladen. Bitte prüfen: ${report.media.slice(0, 8).join(', ')}${report.media.length > 8 ? ' …' : ''}`]
      : []),
    ...(report.incomplete ? [`${n(report.incomplete, 'Feld ohne Frage oder Lösung übersprungen', 'Felder ohne Frage oder Lösung übersprungen')}.`] : []),
    ...(report.overflow ? [`${n(report.overflow, 'Feld übersprungen', 'Felder übersprungen')}: höchstens ${CATEGORIES_MAX} Kategorien mit je ${ENTRIES_MAX} Feldern.`] : []),
    ...(report.points ? [`${n(report.points, 'Punktwert', 'Punktwerte')} auf 20 bis 100 angepasst.`] : []),
    ...(report.shortened ? [`${n(report.shortened, 'Feld', 'Felder')} gekürzt (zu lange Texte oder mehr als ${WRONG_MAX} falsche Antworten).`] : []),
  ];
};

export class BoardImportError extends Error {}

const kind = (value: unknown): string => cleanText(value).toLocaleLowerCase('de');
const isMinigame = (q: Record<string, unknown>): boolean => /mini[\s_-]?game|minispiel/.test(kind(q.type)) || q.isMinigame === true || !!cleanText(q.minigameId);
const hasMedia = (q: Record<string, unknown>): boolean => ['imageUrl', 'mediaUrl', 'audioUrl', 'videoUrl'].some((key) => !!cleanText(q[key])) || ['mediaStart', 'mediaEnd', 'mediaResolutionStart', 'mediaResolutionEnd'].some((key) => q[key] !== undefined && q[key] !== null && q[key] !== '');

/** Liest eine Tafel aus JSON-Text (frühere App oder eigene Ausgabe). Wirft `BoardImportError` mit verständlicher Meldung. */
export function parseBoard(source: string): { board: PrizeBoard; report: ImportReport } {
  if (source.length > BOARD_FILE_MAX) throw new BoardImportError(`Die Datei ist zu groß (höchstens ${BOARD_FILE_MAX / 1024} KB).`);
  let data: unknown;
  try {
    data = JSON.parse(source.replace(/^\uFEFF/, ''));
  } catch {
    throw new BoardImportError('Das ist keine lesbare JSON-Datei.');
  }
  if (!isObject(data) || !Array.isArray(data.categories)) throw new BoardImportError('Darin steht keine Tafel: Es fehlen die Kategorien („categories“).');
  const report: ImportReport = { minigames: 0, minigameIds: [], ordering: 0, media: [], incomplete: 0, overflow: 0, points: 0, shortened: 0 };
  const categories = data.categories.filter(isObject);
  // Andere Punktskalen (z. B. 100 bis 500) werden gemeinsam auf 20 bis 100 gebracht.
  const highest = categories.flatMap((c) => list(c.questions)).reduce<number>((max, q) => (isObject(q) && Number.isFinite(Number(q.points)) ? Math.max(max, Number(q.points)) : max), 0);
  const scale = highest > 100 ? 100 / highest : 1;
  const out: BoardCategory[] = [];
  categories.forEach((category, c) => {
    const name = clip(category.name, CATEGORY_MAX) || `Kategorie ${c + 1}`;
    const questions = list(category.questions).filter(isObject);
    const entries: BoardEntry[] = [];
    let tooMany = 0;
    for (const [i, q] of questions.entries()) {
      const type = kind(q.type);
      // Aktionsfelder: eigene Aktion oder ein Minispiel der früheren App, für das es eine eingebaute gibt.
      const own = type === 'action' && isObject(q.action) ? sanitizeAction({ title: q.action.title, text: q.action.description, seconds: q.action.time }) : null;
      const action = own && typeof own === 'object' && own.title ? own : sanitizeAction(Number(q.minigameId));
      if (action === null && (type === 'action' || isMinigame(q) || category.isMinigameOnly === true)) {
        report.minigames++;
        const id = clip(q.minigameId, 10);
        if (id && !report.minigameIds.includes(id)) report.minigameIds.push(id);
        continue;
      }
      // Sicher deutbar ist nur das eigene Feld `order` (Teile in richtiger Reihenfolge); alles andere wird gemeldet.
      const order = Array.isArray(q.order) ? q.order.map(cleanText) : null;
      const isOrder = action === null && /order|sort|sequence|reihenfolge/.test(type);
      if (isOrder && (!order || orderProblem(order) !== null || !cleanText(q.question))) {
        report.ordering++;
        continue;
      }
      const raw = Number(q.points);
      const points = toPoints(Number.isFinite(raw) && raw > 0 ? raw * scale : (i + 1) * 20);
      const joker = action === null && (q.isJoker === true || type === 'joker');
      let entry: BoardEntry = { ...emptyEntry(points), joker: true };
      let cut = false;
      if (action !== null) {
        entry = { ...emptyEntry(points), action };
      } else if (isOrder && !joker) {
        const question = cleanText(q.question);
        const info = cleanText(q.info);
        cut = question.length > QUESTION_MAX || info.length > INFO_MAX;
        entry = sanitizeEntry({ points, question, order, info })!;
      } else if (!joker) {
        const custom = cleanText(q.customText);
        const question = cleanText(q.question) || custom;
        const options = list(q.options).map(cleanText);
        const index = Number(q.correctOptionIndex);
        const indexed = typeof q.correctOptionIndex === 'number' && Number.isInteger(index) ? (options[index] ?? '') : '';
        const answer = indexed || cleanText(q.answer);
        // Falsche Antworten nur, wenn die Lösung zu den Antworten gehört.
        const wrong = indexed || options.includes(answer) || /choice|auswahl/.test(type) ? [...new Set(options)].filter((o) => o && o !== answer) : [];
        const info = cleanText(q.info) || (custom !== question ? custom : '');
        if (!question || !answer) {
          report.incomplete++;
          continue;
        }
        cut = question.length > QUESTION_MAX || answer.length > ANSWER_MAX || info.length > INFO_MAX || wrong.length > WRONG_MAX || wrong.some((w) => w.length > ANSWER_MAX);
        entry = sanitizeEntry({ points, question, answer, wrong, info })!;
      }
      if (out.length >= CATEGORIES_MAX || entries.length >= ENTRIES_MAX) {
        tooMany++;
        continue;
      }
      if (points !== raw) report.points++;
      if (cut) report.shortened++;
      if (!joker && action === null && hasMedia(q)) report.media.push(`${name} ${points}`);
      entries.push(entry);
    }
    report.overflow += tooMany;
    if (entries.length > 0) out.push({ name, entries: sortEntries(entries) });
  });
  if (out.length === 0) throw new BoardImportError(`Aus dieser Datei lässt sich keine Frage übernehmen. ${importNotes(report).join(' ')}`.trim());
  const board = sanitizeBoard({ title: clip(data.title, TITLE_MAX) || 'Eingelesene Tafel', tags: data.tags, categories: out })!;
  return { board, report };
}
