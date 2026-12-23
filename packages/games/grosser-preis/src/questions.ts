/*
 * Fragen auf die Tafel verteilen: Kategorien werden Spalten, die Stufe 1–5 bestimmt den Punktwert. Reine Logik, Zufall nur über
 * den Seed-Rng. Die Quelle ist eigener Lernstoff (Lernart `choice`) oder – ohne Stoff – das Kompendium des Wissensrads.
 */
import { decodeLearnOption, stemFromChoice, typedFieldsOf, type ChoiceItem, type LearnItem, type Rng, type TypedFields } from '@brett-und-blatt/engine';
import { CATEGORIES, hasQuestionCatalog, questionCatalog } from '@brett-und-blatt/game-knowledge-wheel';

export const VALUES = [20, 40, 60, 80, 100] as const;
export const LEARN_MIN = 15;
/** So viele Kategorien mit genug Fragen kommen beim Kürzen auf die Länge der Option nach vorn. */
const ARRANGE_CATEGORIES = 6;

export interface PrizeQuestion extends TypedFields {
  id: string;
  question: string;
  /** Emoji, Bilddatei oder Zeichnung (`figur:…`). */
  image?: string;
  answer: string;
  info?: string;
  /** Falsche Antworten für die Auswahl am Handy (Etappe 2). */
  wrong?: string[];
  /** „Reihenfolge legen“ aus eigenen Tafeln: Teile in richtiger Reihenfolge. Nur in der Quelle, nie im Spielstand. */
  order?: string[];
  /** Eigene Tafeln: Kennung einer Datei auf dem Gerät der Leitung (`media.ts`). */
  media?: string;
  /** „Stelle im Bild zeigen“: nur mündlich. */
  spot?: boolean;
}

export interface SourceQuestion extends PrizeQuestion {
  category?: string;
  level?: number;
}

export interface Column {
  name: string;
  /** Eine Frage je Punktwert, nach Stufe aufsteigend. */
  questions: PrizeQuestion[];
}

/** Fragen, die auf vorgegebene Antworten zeigen, gehen mündlich ohne Auswahl nicht. */
const needsOptions = (question: string): boolean => /welche\p{L}*\s+(\S+\s+)?(dieser|diesen|der folgenden|von diesen)(?!\p{L})|welche aussage/iu.test(question);

export function sourceFromLearn(items: readonly ChoiceItem[]): SourceQuestion[] {
  const seen = new Set<string>();
  const all: (SourceQuestion & { oral: boolean })[] = [];
  for (const item of items) {
    const stem = stemFromChoice(item);
    const question = stem.question.trim();
    const answer = item.correct.trim();
    const key = `${question}|${stem.image ?? ''}|${answer}`;
    if ((!question && !stem.image) || !answer || seen.has(key)) continue;
    seen.add(key);
    all.push({
      id: stem.id,
      question,
      answer,
      ...(stem.image ? { image: stem.image } : {}),
      ...typedFieldsOf(stem),
      ...(stem.info ? { info: stem.info } : {}),
      ...(item.wrong.length > 0 ? { wrong: item.wrong.map((w) => w.trim()).slice(0, 3) } : {}),
      ...(item.category ? { category: item.category } : {}),
      ...(item.level !== undefined ? { level: item.level } : {}),
      // Antippen auf dem Bild oder im Satz geht nur am eigenen Gerät.
      oral: !needsOptions(question) && !/^(zone|satz)\(/.test(item.tool ?? ''),
    });
  }
  const oral = all.filter((q) => q.oral);
  return (oral.length >= LEARN_MIN ? oral : all).map(({ oral: _oral, ...q }) => q);
}

export function sourceFromCatalog(): SourceQuestion[] {
  if (!hasQuestionCatalog()) throw new Error('Der große Preis: Fragenkatalog nicht geladen');
  return questionCatalog()
    .filter((q) => !needsOptions(q.question))
    .map((q) => {
      // Die Stufe 1–5 steht im Kompendium; der Katalogtyp nennt nur die Schwierigkeit 1–3.
      const level = (q as { level?: number }).level ?? q.difficulty * 2 - 1;
      return {
        id: `k${q.id}`,
        question: q.question,
        answer: q.options[0],
        wrong: q.options.slice(1, 4),
        ...(q.image ? { image: q.image } : {}),
        info: q.info,
        category: q.category,
        level,
      };
    });
}

/** Spaltenüberschrift: bekannte Kompendium-Kennungen bekommen ihren Namen. */
function columnName(category: string): string {
  const known = CATEGORIES.find((c) => c.id === category.toLocaleLowerCase('de'));
  if (known) return known.name;
  const text = category.replace(/_/g, ' ').trim();
  return text ? text[0]!.toLocaleUpperCase('de') + text.slice(1) : text;
}

function groupByCategory<T extends { category?: string }>(items: readonly T[]): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const name = item.category ? columnName(item.category) : '';
    if (!name) continue;
    const list = groups.get(name);
    if (list) list.push(item);
    else groups.set(name, [item]);
  }
  return groups;
}

/** Fünf Fragen, je Wert eine mit möglichst passender Stufe; ohne Stufen zufällig. Aufsteigend nach Stufe. */
function pickColumn(pool: readonly SourceQuestion[], rng: Rng): SourceQuestion[] {
  const rest = rng.shuffle([...pool]);
  const picked: SourceQuestion[] = [];
  VALUES.forEach((_, row) => {
    const wanted = row + 1;
    const distance = (q: SourceQuestion) => (q.level === undefined ? 2 : Math.abs(q.level - wanted));
    let best = 0;
    for (let i = 1; i < rest.length; i++) if (distance(rest[i]!) < distance(rest[best]!)) best = i;
    picked.push(...rest.splice(best, 1));
  });
  return picked.sort((a, b) => (a.level ?? 3) - (b.level ?? 3));
}

const strip = ({ category: _c, level: _l, ...q }: SourceQuestion): PrizeQuestion => q;

/**
 * Baut höchstens `wanted` Spalten mit je fünf Fragen. Zuerst Kategorien mit mindestens fünf Fragen; reichen sie nicht (Paket ohne
 * oder mit zu kleinen Kategorien), füllen gemischte Spalten aus den übrigen Fragen auf.
 */
export function buildColumns(source: readonly SourceQuestion[], wanted: number, rng: Rng): Column[] {
  const size = VALUES.length;
  const rich = rng.shuffle([...groupByCategory(source)].filter(([, list]) => list.length >= size)).slice(0, wanted);
  const columns: Column[] = rich.map(([name, list]) => ({ name, questions: pickColumn(list, rng).map(strip) }));
  const used = new Set(columns.flatMap((c) => c.questions.map((q) => q.id)));
  const chosen = new Set(rich.map(([name]) => name));
  let left = rng.shuffle(source.filter((q) => !used.has(q.id) && !chosen.has(q.category ? columnName(q.category) : '')));
  const mixed = Math.min(wanted - columns.length, Math.floor(left.length / size));
  for (let i = 0; i < mixed; i++) {
    const questions = pickColumn(left, rng);
    const taken = new Set(questions.map((q) => q.id));
    left = left.filter((q) => !taken.has(q.id));
    columns.push({ name: mixed === 1 ? 'Gemischt' : `Gemischt ${i + 1}`, questions: questions.map(strip) });
  }
  return columns;
}

/** Die Fragen einer Partie: eigener Lernstoff aus der Option `lern`, sonst das Kompendium. */
export function questionSource(lern: unknown): SourceQuestion[] {
  const decoded = decodeLearnOption(lern, LEARN_MIN);
  if (decoded?.kind === 'choice') {
    const own = sourceFromLearn(decoded.items as ChoiceItem[]);
    if (own.length >= 2 * VALUES.length) return own;
  }
  return sourceFromCatalog();
}

/**
 * Reihenfolge vor dem Kürzen auf `LEARN_OPTION_MAX` (#793): Von einigen Kategorien mit genug Fragen kommt reihum je eine nach
 * vorn, damit auch bei großen Paketen volle Spalten übrig bleiben. Erwartet eine gemischte Liste.
 */
export function arrangeForBoard(items: readonly LearnItem[]): LearnItem[] {
  const groups = [...groupByCategory(items).values()].filter((list) => list.length >= VALUES.length).slice(0, ARRANGE_CATEGORIES);
  if (groups.length === 0) return [...items];
  const front: LearnItem[] = [];
  const longest = Math.max(...groups.map((g) => g.length));
  for (let i = 0; i < longest; i++) for (const group of groups) if (group[i]) front.push(group[i]!);
  const taken = new Set(front);
  return [...front, ...items.filter((item) => !taken.has(item))];
}
