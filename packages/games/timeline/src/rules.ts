import { decodeLearnOption, formatYear, learnOptionSpec, loadCatalog, makeRoundGame, type BotLevel, type EventItem, type Options, type PrepareContext, type Rng, type RoundMove, type RoundState } from '@brett-und-blatt/engine';
import { meta } from './meta';
import { BAND_ANCHORS, BAND_STAGES, type BandCard, type BandSource, bandSourcesFromLearn, botGap, centuryHint, correctGaps, dealBand, gapLabel, insertCard, parseYear, scoreBandGap } from './band';

/**
 * Ein Satz Ereignisse. `items` steht durcheinander und ohne Jahreszahl, sonst verriete die
 * Anzeige die Lösung. Die Antwort nennt die Einträge in der gewählten Reihenfolge als Indizes.
 */
export interface TimelineQuestion {
  id: string;
  title: string;
  items: string[];
  /** Bilder passend zu `items` (eigener Stoff; leer: keines). */
  images?: string[];
  /** Index in `items` für Platz 1, 2, …; während der Antwortzeit null. */
  order: number[] | null;
  /** Jahreszahl oder leer, passend zu `items`; während der Antwortzeit null. */
  years: string[] | null;
  /** Zahlenstrahl (#1130): Zahlen der Größe nach ordnen; die Werte stehen nach der Auflösung in `years`. */
  scale?: 'number';
  /** Zeitband (#1360): das gemeinsame Band vor dieser Runde, nach Jahr sortiert und öffentlich. Fehlt in der Spielart Reihenfolge. */
  band?: BandCard[];
  /** Zeitband: Jahr der neuen Karte als Zahl; während der Antwortzeit null. */
  value?: number | null;
  /** Zeitband „ohne Tempo“ (#2346): Die Stufe beim Festlegen zählt nicht. */
  flat?: true;
  /** Zeitband: Stufe 2 und 3 der Hinweisleiter (Thema, Jahrhunderthälfte); noch nicht offene Stufen null. */
  hints?: (string | null)[];
}

/** Spielart: Reihenfolge ordnen (Standard) oder Zeitband (#1360). */
export const BAND_MODE = 'band';
export const isBand = (q: TimelineQuestion): q is TimelineQuestion & { band: BandCard[] } => Array.isArray(q.band);

interface RawSet {
  id: string;
  title: string;
  items: string[];
  images?: string[];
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
    ...(set.images ? { images: shown.map((i) => set.images![i] ?? '') } : {}),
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
      e.year !== undefined ? `${e.event} (${formatYear(e.year)})` : numbers ? `${e.event} (${formatScaleValue(e.rank!)})` : e.event;
    sets.push({ id: `lern:${i}`, title: series || name, items: picked.map(label), ...(picked.some((e) => e.image) ? { images: picked.map((e) => e.image ?? '') } : {}), ...(numbers ? { scale: 'number' as const } : {}) });
  }
  return sets;
}

/** Karten mit Jahr aus den Paketen fürs Zeitband; „Alles gemischt“ heißt Geschichte und Erfindungen. */
function catalogBandSources(pack: string | undefined): BandSource[] {
  if (!catalog) throw new Error('Zeitstrahl: Katalog nicht geladen');
  const all = pack === undefined || pack === 'all';
  return catalog
    .filter((p) => (all ? p.id === 'geschichte' || p.id === 'erfindungen' : p.id === pack))
    .flatMap((p) =>
      p.sets.flatMap((set) =>
        set.items.flatMap((item) => {
          const { name, year } = splitItem(item);
          const value = parseYear(year);
          return value === null ? [] : [{ name, year, value, topic: set.title }];
        }),
      ),
    );
}

/** Runden des Zeitbands: je Runde das Band vor der Karte, die Karte selbst und ihre Hinweise. */
function bandQuestions(options: Options, count: number, rng: Rng): TimelineQuestion[] {
  const decoded = decodeLearnOption(options.lern, TIMELINE_SET_SIZE);
  const own = decoded && decoded.kind === 'event' ? bandSourcesFromLearn(decoded.items as EventItem[], decoded.name) : [];
  const pool = new Set(own.map((c) => c.value)).size >= BAND_ANCHORS + 3 ? own : catalogBandSources(options.bandPack);
  const { anchors, cards } = dealBand(pool, count, rng);
  const bandCard = ({ name, year, value, image }: BandSource): BandCard => ({ name, year, value, ...(image ? { image } : {}) });
  let band: BandCard[] = anchors.map(bandCard).sort((a, b) => a.value - b.value);
  return cards.map((card, round) => {
    const question: TimelineQuestion = {
      id: `band:${round}`,
      title: 'Zeitband',
      items: [card.name],
      ...(card.image ? { images: [card.image] } : {}),
      order: [0],
      years: [card.year],
      band,
      value: card.value,
      hints: [`Thema: ${card.topic}`, centuryHint(card.value)],
    };
    band = insertCard(band, bandCard(card));
    return question;
  });
}

/** Jahr einer Karte aus dem Katalog (für den Bot, der die Lösung nicht in der Sicht hat). */
function catalogValueOf(name: string): number | null {
  for (const set of catalog?.flatMap((p) => p.sets) ?? []) {
    for (const item of set.items) {
      const split = splitItem(item);
      if (split.name === name) return parseYear(split.year);
    }
  }
  return null;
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
      id: 'modus',
      label: 'Spielart',
      description: 'Zeitband: Alle legen gleichzeitig eine neue Karte auf ein gemeinsames Band. Enge Lücken und frühes Festlegen geben mehr Punkte.',
      choices: [
        { value: 'reihe', label: 'Reihenfolge ordnen' },
        { value: BAND_MODE, label: 'Zeitband' },
      ],
      default: 'reihe',
    },
    {
      id: 'pack',
      label: 'Ereignisse',
      when: { modus: ['reihe'] },
      choices: [
        { value: 'all', label: 'Alles gemischt' },
        { value: 'bibel', label: 'Bibel' },
        { value: 'geschichte', label: 'Geschichte' },
        { value: 'erfindungen', label: 'Erfindungen' },
        { value: NUMBER_PACK, label: 'Zahlen ordnen (Zahlenstrahl)' },
      ],
      default: 'all',
    },
    {
      id: 'bandPack',
      label: 'Ereignisse',
      when: { modus: [BAND_MODE] },
      choices: [
        { value: 'all', label: 'Alles gemischt' },
        { value: 'geschichte', label: 'Geschichte' },
        { value: 'erfindungen', label: 'Erfindungen' },
      ],
      default: 'all',
    },
    {
      id: 'punkte',
      label: 'Punkte',
      description: 'Ohne Tempo zählt nur, ob die Lücke stimmt – wann festgelegt wird, ist egal.',
      when: { modus: [BAND_MODE] },
      choices: [
        { value: 'tempo', label: 'Früh festlegen bringt mehr' },
        { value: 'ohne', label: 'Ohne Tempo' },
      ],
      default: 'tempo',
    },
    // Eigener Lernstoff (#793): Ereignisse mit Jahr oder Rang statt der Pakete.
    learnOptionSpec(['event'], TIMELINE_SET_SIZE),
  ],
  stages: (options) => (options.modus === BAND_MODE ? BAND_STAGES : 1),
  pickQuestions(options, count, rng) {
    if (options.modus === BAND_MODE) return bandQuestions(options, count, rng).map((q) => (options.punkte === 'ohne' ? { ...q, flat: true } : q));
    const own = ownSets(options, count, rng);
    if (own) return own.map((set) => buildQuestion(set, rng));
    if (!catalog) throw new Error('Zeitstrahl: Katalog nicht geladen');
    const all = options.pack === undefined || options.pack === 'all';
    const pool = catalog
      .filter((p) => (all ? p.id !== NUMBER_PACK : p.id === options.pack))
      .flatMap((p) => (p.id === NUMBER_PACK ? p.sets.map((set) => ({ ...set, scale: 'number' as const })) : p.sets));
    return rng.shuffle(pool).slice(0, count).map((set) => buildQuestion(set, rng));
  },
  publicQuestion: (q, stage) => ({
    ...q,
    order: null,
    years: null,
    ...(isBand(q) ? { value: null, hints: (q.hints ?? []).map((h, i) => (i < stage ? h : null)) } : {}),
  }),
  isValidAnswer: (q, a): a is number[] =>
    isBand(q) ? Array.isArray(a) && a.length === 1 && Number.isInteger(a[0]) && a[0] >= 0 && a[0] <= q.band.length : isPermutation(a, q.items.length),
  describeAnswer: (q, a) => (isBand(q) ? `„${q.items[0]}“ ${gapLabel(q.band, a[0]!)}` : `Reihenfolge: ${a.map((i) => q.items[i] ?? '?').join(' → ')}`),
  sampleAnswers: (q) => (isBand(q) ? q.band.map((_, i) => [i]).concat([[q.band.length]]) : [q.items.map((_, i) => i), q.items.map((_, i) => q.items.length - 1 - i)]),
  scoreRound: (q, answers, stages) =>
    isBand(q) ? answers.map((a, seat) => (a === null ? 0 : scoreBandGap(q.band, q.value!, a[0]!, q.flat ? 0 : (stages[seat] ?? 0)))) : scoreTimeline(q.order!, answers),
  review: (q) => {
    if (isBand(q)) {
      return q.value === null || q.value === undefined ? null : { question: `Wann war „${q.items[0]}“?`, answer: q.years?.[0] ?? String(q.value), right: (a) => correctGaps(q.band, q.value!).includes(a[0]!) };
    }
    return q.order ? { question: `${q.title}: in die richtige Reihenfolge`, answer: q.order.map((i) => q.items[i]).join(' → '), right: (a) => a.every((item, place) => q.order![place] === item) } : null;
  },
  botAnswer(q, level, rng) {
    if (isBand(q)) return [botGap(q.band, catalogValueOf(q.items[0]!), level, rng)];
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
export const gameModule: typeof baseModule = {
  ...baseModule,
  // Im Zeitband sind die Beispielzüge alle Lücken und verraten nichts.
  redactMove: (move) => (move.type === 'answer' && move.answer.length > 1 ? { ...move, answer: [] } : move),
};

export type TimelineState = RoundState<TimelineQuestion, number[]>;
export type TimelineMove = RoundMove<number[]>;
