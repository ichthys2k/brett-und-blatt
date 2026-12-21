/*
 * Fragenpakete der Schatzleiter. Die Fragen liegen nicht im Spielpaket, sondern unter `content/`:
 * Das Bibel-Paket teilt sich die Schatzleiter mit dem Bibel-Quiz (`content/bibelquiz/fragen.txt` (Anki-Text, #792),
 * Feld `level` = Schwierigkeitsklasse 1–5). `prepare` in `index.ts` lädt es vom Spieleserver oder aus
 * der mitgelieferten Datei. Wie beim Bibel-Quiz ist der Katalog ein veränderlicher Speicher; die
 * Regeln bleiben rein, sobald überall derselbe Katalog gesetzt ist.
 */

import { COMPENDIUM_CATEGORIES, COMPENDIUM_SPECIAL_CATEGORIES, compendiumGradeOf, toolField, type ChoiceItem, type TypingRule } from '@brett-und-blatt/engine';

/** Schwierigkeitsklasse: 1 sehr leicht … 5 sehr schwer. Je Klasse drei Stufen der Leiter. */
export type LadderLevel = 1 | 2 | 3 | 4 | 5;

export const LADDER_LEVELS: readonly LadderLevel[] = [1, 2, 3, 4, 5];

export interface LadderQuestion {
  /** Eindeutig über alle Pakete, z. B. `bibel:12`, `kompendium:4`, `star-trek:1`. */
  id: string;
  pack: string;
  level: LadderLevel;
  /** Klassenstufe (3–7) beim Kompendium; fehlt bei Bibel, Sonderkategorien und eigenem Stoff. */
  grade?: number;
  /** Die Frage als Satz. */
  prompt: string;
  /** Emoji-Rätsel zur Frage (Bibel-Paket), sonst leer. */
  emojis?: string;
  /** Bilddateiname aus dem Kompendium (z. B. `orte-eiffelturm.webp`), sonst leer. */
  image?: string;
  /** Antwort-Werkzeug (#1775) mit eingesetzten Zahlen, nur bei eigenem Stoff. */
  tool?: string;
  /** Antwortform (Hinweisstufe 1) und Hinweis zum Ansatz (Stufe 2), nur bei eigenem Stoff; beide ohne Lösung. */
  form?: string;
  hint?: string;
  /** Vier Antworten, die erste ist richtig. */
  options: readonly [string, string, string, string];
  /** Erklärung nach der Auflösung. */
  info: string;
  /** Link zum Nachlesen. */
  link?: string;
  /** Themenbereich zur Anzeige. */
  category: string;
  /** Eigener Stoff (#1128): Fehlerregel je Antwort wie `options` („-“ für keine); nur im Spielstand. */
  traps?: readonly string[];
  /** Getippte Antworten müssen wie die Lösung geschrieben sein (#1129). */
  strict?: boolean;
  /** Strenge Prüfung getippter Antworten dieser Karte (Schlagwort `tippen::…`), nur bei eigenem Stoff. */
  typing?: TypingRule;
  /** Alternativen aus „Auch richtig“, die getippt auch zählen; nur bei eigenem Stoff und nur im Spielstand. */
  aliases?: readonly string[];
}

export const PACKS = [
  { id: 'bibel', label: 'Bibel' },
  { id: 'kompendium', label: 'Allgemeinwissen' },
  { id: 'star-trek', label: 'Star Trek' },
  { id: 'star-wars', label: 'Star Wars' },
] as const;

/** Eigener Lernstoff (#793): so viele Auswahlfragen braucht eine Leiter (eine je Stufe). */
export const LADDER_LEARN_MIN = 15;

const isFileName = (text: string) => /\.(?:webp|png|jpe?g|gif|svg)$/i.test(text);

/**
 * Auswahlfragen aus eigenem Stoff (Option `lern`, #793) als Fragen der Schatzleiter. Die Klasse kommt aus der Stufe des Eintrags
 * (1–5), sonst aus der Reihenfolge im Stapel (vorn leicht, hinten schwer). Fragen ohne drei Falschantworten bleiben draußen; zu wenige
 * Kandidaten einer Klasse füllt die Leiter beim Planen aus den Nachbarklassen auf.
 */
export function ladderQuestionsFromLearn(items: readonly ChoiceItem[]): LadderQuestion[] {
  const usable = items.filter((item) => item.wrong.length >= 3 && new Set([item.correct, ...item.wrong.slice(0, 3)]).size === 4);
  return usable.map((item, index) => {
    const level = (item.level !== undefined ? Math.min(5, Math.max(1, Math.round(item.level))) : 1 + Math.floor((index * 5) / usable.length)) as LadderLevel;
    const rawImage = item.image?.trim() || undefined;
    const image = rawImage && isFileName(rawImage) ? rawImage : undefined;
    const emojis = rawImage && !isFileName(rawImage) ? rawImage : undefined;
    return {
      id: `lern:${item.id}`,
      pack: 'lern',
      level,
      prompt: item.question || 'Was zeigt das Bild?',
      ...(emojis ? { emojis } : {}),
      ...(image ? { image } : {}),
      ...toolField(item.tool, item.correct),
      ...(item.form ? { form: item.form } : {}),
      ...(item.hint ? { hint: item.hint } : {}),
      options: [item.correct, item.wrong[0]!, item.wrong[1]!, item.wrong[2]!] as const,
      info: item.info ?? '',
      ...(item.source ? { link: item.source } : {}),
      category: item.category ?? 'Eigener Stoff',
      ...(item.traps?.some((t) => t !== '-') ? { traps: ['-', ...item.traps.slice(0, 3)] } : {}),
      ...(item.strict ? { strict: true } : {}),
      ...(item.typing ? { typing: item.typing } : {}),
      ...(item.aliases?.length ? { aliases: item.aliases } : {}),
    };
  });
}
export type PackId = (typeof PACKS)[number]['id'];

let catalog: readonly LadderQuestion[] = [];
let byId = new Map<string, LadderQuestion>();

/** Setzt alle Fragen aller Pakete – aus `prepare` oder im Test. */
export function setLadderCatalog(questions: readonly LadderQuestion[]): void {
  catalog = questions;
  byId = new Map(questions.map((question) => [question.id, question]));
}

export function ladderCatalog(): readonly LadderQuestion[] {
  return catalog;
}

export function hasLadderCatalog(): boolean {
  return catalog.length > 0;
}

export function hasLadderPack(pack: PackId): boolean {
  return catalog.some((q) => q.pack === pack);
}

export function ladderQuestionById(id: string): LadderQuestion | undefined {
  return byId.get(id);
}

const BIBLE_PROMPTS: Record<string, string> = {
  'Altes Testament': 'Welche Geschichte aus dem Alten Testament zeigen diese Emojis?',
  'Neues Testament': 'Welche Geschichte aus dem Neuen Testament zeigen diese Emojis?',
  Gleichnisse: 'Welches Gleichnis zeigen diese Emojis?',
  Personen: 'Welche biblische Person zeigen diese Emojis?',
  Verse: 'Welchen Bibelvers zeigen diese Emojis?',
};

const COMPENDIUM_CATEGORY_NAMES = new Map<string, string>([
  ...COMPENDIUM_CATEGORIES.map((c) => [c.id, c.name] as const),
  ...COMPENDIUM_SPECIAL_CATEGORIES.map((c) => [c.id, c.name] as const),
]);

function isLevel(value: unknown): value is LadderLevel {
  return value === 1 || value === 2 || value === 3 || value === 4 || value === 5;
}

/**
 * Wandelt den Katalog des Bibel-Quiz (Serverantwort `{ questions }` oder die Datei) in Fragen der
 * Schatzleiter um. Fragen ohne gültige Klasse `level` bleiben draußen; kaputte Daten werfen.
 */
export function parseBiblePack(data: unknown): LadderQuestion[] {
  const list = Array.isArray(data) ? data : (data as { questions?: unknown } | null)?.questions;
  if (!Array.isArray(list) || list.length === 0) throw new Error('Schatzleiter: Bibel-Paket ohne Fragen');
  const questions: LadderQuestion[] = [];
  for (const [index, raw] of list.entries()) {
    if (typeof raw !== 'object' || raw === null) throw new Error(`Schatzleiter: Bibel-Frage ${index + 1} ist kein Objekt`);
    const q = raw as Record<string, unknown>;
    if (!isLevel(q.level)) continue;
    const options = q.options;
    if (!Array.isArray(options) || options.length !== 4 || !options.every((o) => typeof o === 'string' && o.length > 0)) {
      throw new Error(`Schatzleiter: Bibel-Frage ${index + 1} braucht vier Antworten`);
    }
    if (new Set(options).size !== 4) throw new Error(`Schatzleiter: Bibel-Frage ${index + 1} hat doppelte Antworten`);
    const category = typeof q.category === 'string' ? q.category : 'Bibel';
    questions.push({
      id: `bibel:${String(q.id)}`,
      pack: 'bibel',
      level: q.level,
      prompt: BIBLE_PROMPTS[category] ?? 'Was zeigen diese Emojis?',
      ...(typeof q.emojis === 'string' && q.emojis ? { emojis: q.emojis } : {}),
      options: options as unknown as readonly [string, string, string, string],
      info: typeof q.info === 'string' ? q.info : '',
      ...(typeof q.bibleLink === 'string' ? { link: q.bibleLink } : {}),
      category,
    });
  }
  if (new Set(questions.map((q) => q.id)).size !== questions.length) throw new Error('Schatzleiter: doppelte Frage-ids');
  if (questions.length === 0) throw new Error('Schatzleiter: Bibel-Paket ohne eingestufte Fragen');
  return questions;
}

/**
 * Wandelt das Fragen-Kompendium (Serverantwort `{ questions }` oder `kompendium/*.json`) in
 * Fragen eines Kompendium-Pakets (`kompendium`, `star-trek`, `star-wars`) um. Stufe = `level` (1–5),
 * Klassenstufe aus `grade` oder dem Tag `klasse::N`.
 */
export function parseCompendiumPack(data: unknown, pack: Exclude<PackId, 'bibel'> = 'kompendium'): LadderQuestion[] {
  const list = Array.isArray(data) ? data : (data as { questions?: unknown } | null)?.questions;
  if (!Array.isArray(list) || list.length === 0) throw new Error(`Schatzleiter: Paket „${pack}“ ohne Fragen`);
  const questions: LadderQuestion[] = [];
  for (const [index, raw] of list.entries()) {
    if (typeof raw !== 'object' || raw === null) throw new Error(`Schatzleiter: Kompendium-Frage ${index + 1} ist kein Objekt`);
    const q = raw as Record<string, unknown>;
    if (!isLevel(q.level)) continue;
    if (typeof q.question !== 'string' || q.question.trim().length === 0) {
      throw new Error(`Schatzleiter: Kompendium-Frage ${index + 1} hat keinen Fragetext`);
    }
    const options = q.options;
    if (!Array.isArray(options) || options.length !== 4 || !options.every((o) => typeof o === 'string' && o.trim().length > 0)) {
      throw new Error(`Schatzleiter: Kompendium-Frage ${index + 1} braucht vier Antworten`);
    }
    if (new Set(options).size !== 4) throw new Error(`Schatzleiter: Kompendium-Frage ${index + 1} hat doppelte Antworten`);
    if (q.grade !== undefined && (!Number.isInteger(q.grade) || (q.grade as number) < 1)) {
      throw new Error(`Schatzleiter: Kompendium-Frage ${index + 1} hat eine ungültige Klassenstufe`);
    }
    const grade =
      typeof q.grade === 'number'
        ? q.grade
        : Array.isArray(q.tags)
          ? compendiumGradeOf(q.tags.filter((t): t is string => typeof t === 'string'))
          : undefined;
    const rawCategory = typeof q.category === 'string' ? q.category : '';
    const category = COMPENDIUM_CATEGORY_NAMES.get(rawCategory) ?? (rawCategory || 'Allgemeinwissen');
    const rawImage = typeof q.image === 'string' && q.image.trim().length > 0 ? q.image.trim() : undefined;
    const image = rawImage && isFileName(rawImage) ? rawImage : undefined;
    const emojis = rawImage && !isFileName(rawImage) ? rawImage : undefined;
    questions.push({
      id: `${pack}:${String(q.id)}`,
      pack,
      level: q.level,
      ...(grade !== undefined ? { grade } : {}),
      prompt: q.question,
      ...(emojis ? { emojis } : {}),
      ...(image ? { image } : {}),
      options: options as unknown as readonly [string, string, string, string],
      info: typeof q.info === 'string' ? q.info : '',
      ...(typeof q.source === 'string' && q.source ? { link: q.source } : {}),
      category,
    });
  }
  if (new Set(questions.map((q) => q.id)).size !== questions.length) throw new Error('Schatzleiter: doppelte Frage-ids');
  if (questions.length === 0) throw new Error(`Schatzleiter: Paket „${pack}“ ohne eingestufte Fragen`);
  return questions;
}
