import { decodeLearnOption, learnOptionSpec, loadCatalog, makeRoundGame, type BotLevel, type EstimateItem, type Options, type PrepareContext, type Rng, type RoundMove, type RoundState } from '@brett-und-blatt/engine';
import { meta } from './meta';

export interface EstimateQuestion {
  id: string;
  text: string;
  /** Die Lösung; während der Antwortzeit null. */
  answer: number | null;
  unit: string;
  min: number;
  max: number;
  /** Erlaubte Nachkommastellen (nur eigener Stoff mit Dezimalzahlen); fehlt: ganze Zahlen. */
  decimals?: number;
  /** Bild zur Frage (eigener Stoff). */
  image?: string;
}

interface Pack {
  id: string;
  name: string;
  questions: EstimateQuestion[];
}

let catalog: Pack[] | null = null;

/** Prüft den Katalog beim Einlesen; ein Fehler darin soll nicht erst mitten in der Partie auffallen. */
export function parseEstimateCatalog(raw: unknown): Pack[] {
  const packs = (raw as { packs?: Pack[] }).packs;
  if (!Array.isArray(packs) || packs.length === 0) throw new Error('Schätzmeister: Katalog ohne Pakete');
  for (const pack of packs) {
    for (const q of pack.questions) {
      if (!q.id || !q.text || typeof q.answer !== 'number' || !(q.min <= q.answer && q.answer <= q.max)) throw new Error(`Schätzmeister: Frage ${q.id} ist fehlerhaft`);
    }
  }
  return packs;
}

export const setEstimateCatalog = (packs: Pack[]) => {
  catalog = packs;
};
export const hasEstimateCatalog = () => catalog !== null;

export const KATALOG = { serverPath: '/klassenspiele/schaetzen', file: 'klassenspiele/schaetzen.json', label: 'Schätzmeister' };

async function prepare(context: PrepareContext): Promise<void> {
  if (!catalog) setEstimateCatalog(parseEstimateCatalog(await loadCatalog(context, KATALOG)));
}

const packs = () => {
  if (!catalog) throw new Error('Schätzmeister: Katalog nicht geladen');
  return catalog;
};

/** Die Punkte einer Runde: am nächsten 10, bis 10 % daneben 5, bis 25 % daneben 2, genau getroffen 5 extra. */
export function scoreEstimate(truth: number, answers: (number | null)[]): number[] {
  const given = answers.filter((a): a is number => a !== null);
  const best = given.length > 0 ? Math.min(...given.map((a) => Math.abs(a - truth))) : 0;
  return answers.map((answer) => {
    if (answer === null) return 0;
    const off = Math.abs(answer - truth);
    const share = truth === 0 ? (off === 0 ? 0 : 1) : off / Math.abs(truth);
    let points = off === best ? 10 : share <= 0.1 ? 5 : share <= 0.25 ? 2 : 0;
    if (off === 0) points += 5;
    return points;
  });
}

/** So viele Schätzfragen braucht eigener Stoff mindestens. */
export const ESTIMATE_LEARN_MIN = 3;

/** Nachkommastellen einer Zahl, höchstens drei. */
const decimalsOf = (v: number): number => {
  for (let d = 0; d < 3; d++) if (Math.abs(v * 10 ** d - Math.round(v * 10 ** d)) < 1e-9) return d;
  return 3;
};
const rounded = (v: number, decimals = 0): number => Math.round(v * 10 ** decimals) / 10 ** decimals;

/** Rundet vom Nullpunkt weg auf zwei geltende Stellen (1234 → 1300), damit Grenzen glatt aussehen. */
const roundedAway = (x: number): number => {
  const abs = Math.abs(x);
  if (abs < 10) return Math.sign(x) * Math.ceil(abs);
  const step = 10 ** (Math.floor(Math.log10(abs)) - 1);
  return Math.sign(x) * Math.ceil(abs / step) * step;
};

/**
 * Schätzfragen aus eigenem Stoff (Option `lern`, #793; die Einrichtung leitet sie auch aus Ereignissen und Steckbriefen ab). Fehlen
 * Min und Max, wird der Bereich aus dem Zufall der Partie gewählt: So lässt sich aus den Grenzen nicht auf die Lösung
 * zurückrechnen. Bei Lösungen ab 0 beginnt er bei 0; er reicht immer mindestens bis zum Doppelten der Lösung.
 */
export function estimateQuestionsFromLearn(items: readonly EstimateItem[], rng: Rng): EstimateQuestion[] {
  return items.map((item) => {
    const v = item.value;
    const span = Math.max(Math.abs(v), 10);
    const beyond = () => span * (1 + 3 * rng.next());
    let min = Math.floor(item.min ?? (v < 0 ? roundedAway(v - beyond()) : 0));
    let max = Math.ceil(item.max ?? roundedAway(v + beyond()));
    if (min > v) min = Math.floor(v);
    if (max < v) max = Math.ceil(v);
    const decimals = decimalsOf(v);
    return { id: `lern:${item.id}`, text: item.question, answer: v, unit: item.unit, min, max, ...(decimals ? { decimals } : {}), ...(item.image ? { image: item.image } : {}) };
  });
}

function ownItems(options: Options): EstimateItem[] | null {
  const decoded = decodeLearnOption(options.lern, ESTIMATE_LEARN_MIN);
  return decoded && decoded.kind === 'estimate' ? (decoded.items as EstimateItem[]) : null;
}

const NOISE: Record<BotLevel, number> = { easy: 0.45, medium: 0.2, hard: 0.08 };

const baseModule = makeRoundGame<EstimateQuestion, number>({
  info: meta,
  defaultSeconds: 30,
  prepare,
  botName: 'Schätzfuchs',
  options: [
    {
      id: 'pack',
      label: 'Fragen',
      choices: [
        { value: 'all', label: 'Alles gemischt' },
        { value: 'allgemein', label: 'Allgemein' },
        { value: 'bibel', label: 'Bibel' },
        { value: 'mathe', label: 'Mathe Kl. 5/6' },
      ],
      default: 'all',
    },
    // Eigener Lernstoff (#793): Schätzfragen statt der Pakete.
    learnOptionSpec(['estimate'], ESTIMATE_LEARN_MIN),
  ],
  pickQuestions(options, count, rng: Rng) {
    const own = ownItems(options);
    // Erst mischen, dann die Bereiche würfeln: So bleibt die Fragenfolge je Startwert dieselbe.
    if (own) return estimateQuestionsFromLearn(rng.shuffle(own).slice(0, count), rng);
    const pool = packs().filter((p) => options.pack === undefined || options.pack === 'all' || p.id === options.pack).flatMap((p) => p.questions);
    return rng.shuffle(pool).slice(0, count);
  },
  publicQuestion: (q) => ({ ...q, answer: null }),
  isValidAnswer: (q, a): a is number => typeof a === 'number' && rounded(a, q.decimals) === a && a >= q.min && a <= q.max,
  describeAnswer: (q, a) => `${a.toLocaleString('de-DE')} ${q.unit} schätzen`,
  sampleAnswers: (q) => [q.min, rounded((q.min + q.max) / 2, q.decimals), q.max],
  scoreRound: (q, answers) => scoreEstimate(q.answer!, answers),
  learnRow: (q) => (q.id.startsWith('lern:') ? q.id.slice('lern:'.length) : undefined),
  learnSure: (q, a) => (q.answer === 0 ? a === 0 : Math.abs(a - q.answer!) <= Math.abs(q.answer!) * 0.1),
  review: (q) => (q.answer === null ? null : { question: q.text, answer: `${q.answer.toLocaleString('de-DE')} ${q.unit}`.trim(), ...(q.image ? { image: q.image } : {}), right: (a) => (q.answer === 0 ? a === 0 : Math.abs(a - q.answer!) <= Math.abs(q.answer!) * 0.1) }),
  botAnswer(q, level, rng) {
    // Der Bot kennt die Lösung aus dem Katalog und liegt je nach Stufe mehr oder weniger daneben (bei eigenem Stoff rät er).
    const truth = (catalog ?? []).flatMap((p) => p.questions).find((x) => x.id === q.id)?.answer ?? (q.min + q.max) / 2;
    const guess = truth * (1 + (rng.next() * 2 - 1) * NOISE[level]);
    return Math.max(q.min, Math.min(q.max, rounded(guess, q.decimals)));
  },
});

/** Die Beispielzüge der Antwort verraten sie: Online-Clients bekommen sie ohne Lösung (Protokoll 2). */
export const gameModule: typeof baseModule = { ...baseModule, redactMove: (move) => (move.type === 'answer' ? { ...move, answer: 0 } : move) };

export type EstimateState = RoundState<EstimateQuestion, number>;
export type EstimateMove = RoundMove<number>;
