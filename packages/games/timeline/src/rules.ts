import { decodeLearnOption, learnOptionSpec, loadCatalog, makeRoundGame, type BotLevel, type EventItem, type Options, type PrepareContext, type Rng, type RoundMove, type RoundState } from '@brett-und-blatt/engine';
import { meta } from './meta';

/**
 * Ein Satz Ereignisse. `items` steht durcheinander und ohne Jahreszahl, sonst verriete die
 * Anzeige die Lösung. Die Antwort nennt die Einträge in der gewählten Reihenfolge als Indizes.
 */
export interface TimelineQuestion {
  id: string;
  title: string;
  items: string[];
  /** Index in `items` für Platz 1, 2, …; während der Antwortzeit null. */
  order: number[] | null;
  /** Jahreszahl oder leer, passend zu `items`; während der Antwortzeit null. */
  years: string[] | null;
  /** Zahlenstrahl (#1130): Zahlen der Größe nach ordnen; die Werte stehen nach der Auflösung in `years`. */
  scale?: 'number';
}

interface RawSet {
  id: string;
  title: string;
  items: string[];
  scale?: 'number';
}

/** Paket mit Zahlen statt Ereignissen (#1130); es läuft als Zahlenstrahl und gehört nicht zu „Alles gemischt“. */
export const NUMBER_PACK = 'zahlen';

/** Zahl aus der Klammer eines Zahlenstrahl-Eintrags: „0,75“, „-1,5“, „≈ 0,667“, „−2“. */
export function parseScaleValue(text: string): number | null {
  const t = text.replace(/[≈~\s  ]/g, '').replace(/[−–]/g, '-').replace(',', '.');
  if (!/^[-+]?(\d+\.?\d*|\.\d+)$/.test(t)) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

/** Zahl für die Anzeige auf dem Zahlenstrahl: deutsch mit Komma, höchstens drei Nachkommastellen, Minus als „−“. */
export function formatScaleValue(n: number): string {
  const rounded = Math.round(n * 1000) / 1000;
  return `${rounded < 0 ? '−' : ''}${String(Math.abs(rounded)).replace('.', ',')}`;
}

interface Pack {
  id: string;
  name: string;
  sets: RawSet[];
}

let catalog: Pack[] | null = null;

export function parseTimelineCatalog(raw: unknown): Pack[] {
  const packs = (raw as { packs?: Pack[] }).packs;
  if (!Array.isArray(packs) || packs.length === 0) throw new Error('Zeitstrahl: Katalog ohne Pakete');
  for (const pack of packs) {
    for (const set of pack.sets) {
      if (!set.id || !set.title || !Array.isArray(set.items) || set.items.length < 3) throw new Error(`Zeitstrahl: Satz ${set.id} ist fehlerhaft`);
    }
  }
  return packs;
}

export const setTimelineCatalog = (packs: Pack[]) => {
  catalog = packs;
};
export const hasTimelineCatalog = () => catalog !== null;

export const KATALOG = { serverPath: '/klassenspiele/zeitstrahl', file: 'klassenspiele/zeitstrahl.json', label: 'Zeitstrahl' };

async function prepare(context: PrepareContext): Promise<void> {
  if (!catalog) setTimelineCatalog(parseTimelineCatalog(await loadCatalog(context, KATALOG)));
}

/** „Telefon (1876)“ wird zu Name und Jahreszahl. */
export function splitItem(item: string): { name: string; year: string } {
  const match = /^(.*?)\s*\(([^()]*)\)$/.exec(item);
  return match ? { name: match[1]!, year: match[2]! } : { name: item, year: '' };
}

export function buildQuestion(set: RawSet, rng: Rng): TimelineQuestion {
  const parts = set.items.map(splitItem);
  const indices = parts.map((_, i) => i);
  let shown = rng.shuffle(indices);
  // Nie schon fertig sortiert anzeigen.
  if (shown.every((v, i) => v === i)) shown = [...shown.slice(1), shown[0]!];
  return {
    id: set.id,
    title: set.title,
    items: shown.map((i) => parts[i]!.name),
    order: indices.map((i) => shown.indexOf(i)),
    years: shown.map((i) => parts[i]!.year),
    ...(set.scale ? { scale: set.scale } : {}),
  };
}

/** Je Eintrag am richtigen Platz 2 Punkte, alles richtig 4 extra. */
export function scoreTimeline(order: number[], answers: (number[] | null)[]): number[] {
  return answers.map((answer) => {
    if (answer === null) return 0;
    const right = answer.filter((item, place) => order[place] === item).length;
    return right * 2 + (right === order.length ? 4 : 0);
  });
}

const isPermutation = (a: unknown, n: number): a is number[] => Array.isArray(a) && a.length === n && new Set(a).size === n && a.every((v) => Number.isInteger(v) && v >= 0 && v < n);

/** Einträge je Runde und Mindestzahl an Ereignissen bei eigenem Stoff (#793). */
export const TIMELINE_SET_SIZE = 5;

/**
 * Ist eine Reihe eigener Ereignisse ein Zahlenstrahl (#1130)? Ja, wenn sie „Zahlenstrahl“ heißt oder wenn keines ein Jahr hat und die
 * Ränge nicht einfach 1, 2, 3 … durchzählen (also selbst die Zahlenwerte sind, z. B. 0,75 oder −2).
 */
export function isNumberSeries(series: string, items: readonly EventItem[]): boolean {
  if (/zahlenstrahl/i.test(series)) return items.every((e) => e.rank !== undefined);
  if (items.length === 0 || items.some((e) => e.year !== undefined || e.rank === undefined)) return false;
  const ranks = [...new Set(items.map((e) => e.rank!))].sort((a, b) => a - b);
  return !ranks.every((r, i) => r === i + 1);
}

/**
 * Runden aus eigenen Ereignissen (Option `lern`, #793): je Runde fünf Ereignisse einer Reihe (Feld „Reihe“), sonst aus allen, nach
 * Jahr bzw. Rang geordnet. Ereignisse mit gleichem Jahr kommen nicht in dieselbe Runde, damit die Reihenfolge eindeutig ist. Reihen mit
 * Zahlenwerten als Rang laufen als Zahlenstrahl (#1130).
 */
export function timelineSetsFromLearn(items: readonly EventItem[], count: number, rng: Rng, name: string): RawSet[] {
  const groups = new Map<string, EventItem[]>();
  for (const item of items) {
    if (item.year === undefined && item.rank === undefined) continue;
    const key = item.series ?? '';
    groups.set(key, [...(groups.get(key) ?? []), item]);
  }
  const keyOf = (e: EventItem) => (e.year !== undefined ? e.year : (e.rank ?? 0));
  const usable = [...groups.entries()].filter(([, list]) => new Set(list.map(keyOf)).size >= TIMELINE_SET_SIZE);
  const sets: RawSet[] = [];
  for (let i = 0; i < count && usable.length > 0; i++) {
    const [series, list] = usable[i % usable.length]!;
    const numbers = isNumberSeries(series, list);
    const picked: EventItem[] = [];
    for (const e of rng.shuffle(list)) if (picked.length < TIMELINE_SET_SIZE && !picked.some((p) => keyOf(p) === keyOf(e))) picked.push(e);
    picked.sort((a, b) => keyOf(a) - keyOf(b));
    const label = (e: EventItem) =>
      e.year !== undefined ? `${e.event} (${e.year < 0 ? `${-e.year} v. Chr.` : e.year})` : numbers ? `${e.event} (${formatScaleValue(e.rank!)})` : e.event;
    sets.push({ id: `lern:${i}`, title: series || name, items: picked.map(label), ...(numbers ? { scale: 'number' as const } : {}) });
  }
  return sets;
}

function ownSets(options: Options, count: number, rng: Rng): RawSet[] | null {
  const decoded = decodeLearnOption(options.lern, TIMELINE_SET_SIZE);
  if (!decoded || decoded.kind !== 'event') return null;
  const sets = timelineSetsFromLearn(decoded.items as EventItem[], count, rng, decoded.name);
  return sets.length > 0 ? sets : null;
}

const SWAPS: Record<BotLevel, number> = { easy: 3, medium: 1, hard: 0 };

const baseModule = makeRoundGame<TimelineQuestion, number[]>({
  info: meta,
  defaultSeconds: 45,
  prepare,
  botName: 'Chronist',
  options: [
    {
      id: 'pack',
      label: 'Ereignisse',
      choices: [
        { value: 'all', label: 'Alles gemischt' },
        { value: 'bibel', label: 'Bibel' },
        { value: 'geschichte', label: 'Geschichte' },
        { value: 'erfindungen', label: 'Erfindungen' },
        { value: NUMBER_PACK, label: 'Zahlen ordnen (Zahlenstrahl)' },
      ],
      default: 'all',
    },
    // Eigener Lernstoff (#793): Ereignisse mit Jahr oder Rang statt der Pakete.
    learnOptionSpec(['event'], TIMELINE_SET_SIZE),
  ],
  pickQuestions(options, count, rng) {
    const own = ownSets(options, count, rng);
    if (own) return own.map((set) => buildQuestion(set, rng));
    if (!catalog) throw new Error('Zeitstrahl: Katalog nicht geladen');
    const all = options.pack === undefined || options.pack === 'all';
    const pool = catalog
      .filter((p) => (all ? p.id !== NUMBER_PACK : p.id === options.pack))
      .flatMap((p) => (p.id === NUMBER_PACK ? p.sets.map((set) => ({ ...set, scale: 'number' as const })) : p.sets));
    return rng.shuffle(pool).slice(0, count).map((set) => buildQuestion(set, rng));
  },
  publicQuestion: (q) => ({ ...q, order: null, years: null }),
  isValidAnswer: (q, a): a is number[] => isPermutation(a, q.items.length),
  describeAnswer: (q, a) => `Reihenfolge: ${a.map((i) => q.items[i] ?? '?').join(' → ')}`,
  sampleAnswers: (q) => [q.items.map((_, i) => i), q.items.map((_, i) => q.items.length - 1 - i)],
  scoreRound: (q, answers) => scoreTimeline(q.order!, answers),
  botAnswer(q, level, rng) {
    // Der Bot kennt die Reihenfolge aus dem Katalog und vertauscht je nach Stufe ein paar Einträge.
    const set = catalog?.flatMap((p) => p.sets).find((s) => s.id === q.id);
    const names = set?.items.map((item) => splitItem(item).name) ?? q.items;
    const answer = names.map((name) => q.items.indexOf(name));
    for (let i = 0; i < SWAPS[level]; i++) {
      const a = Math.floor(rng.next() * answer.length);
      const b = Math.floor(rng.next() * answer.length);
      [answer[a], answer[b]] = [answer[b]!, answer[a]!];
    }
    return answer;
  },
});

/** Die Beispielzüge der Antwort verraten sie: Online-Clients bekommen sie ohne Lösung (Protokoll 2). */
export const gameModule: typeof baseModule = { ...baseModule, redactMove: (move) => (move.type === 'answer' ? { ...move, answer: [] } : move) };

export type TimelineState = RoundState<TimelineQuestion, number[]>;
export type TimelineMove = RoundMove<number[]>;
