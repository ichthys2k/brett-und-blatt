import { csvSafe, decodeLearnOption, hashSeed, ownWordsOptionSpec, parseOwnWords, OWN_WORDS_OPTION_ID, learnOptionSpec, loadCatalog, makeRoundGame, mathToPlain, type PollItem, type PrepareContext, type Rng, type RoundMove, type RoundState } from '@brett-und-blatt/engine';
import { meta } from './meta';

export const MAJORITY_LEARN_MIN = 5;

export interface MajorityQuestion {
  id: string;
  text: string;
  options: string[];
}

/** Wandelt eigene Umfragen (Lernart `poll`) in Mehrheitsfragen um (2–6 eindeutige Antworten). */
export function majorityQuestionsFromLearn(items: readonly PollItem[]): MajorityQuestion[] {
  const out: MajorityQuestion[] = [];
  for (const item of items) {
    const text = item.question.trim();
    const seen = new Set<string>();
    const opts: string[] = [];
    for (const raw of item.answers) {
      const a = raw.trim();
      const key = a.toLowerCase();
      if (!a || seen.has(key)) continue;
      seen.add(key);
      opts.push(a);
      if (opts.length >= 6) break;
    }
    if (!text || opts.length < 2) continue;
    out.push({ id: item.id, text, options: opts });
  }
  return out;
}

/** Länge einer eigenen Zeile „Frage? Antwort; Antwort“. */
const OWN_LINE_MAX = 200;

/** Eigene Fragen (#2346), eine je Zeile: „Was ist besser? Sommer; Winter“ (2 bis 6 Antworten, mit Semikolon getrennt). */
export function ownMajorityQuestions(value: unknown): MajorityQuestion[] {
  return majorityQuestionsFromLearn(
    parseOwnWords(value, OWN_LINE_MAX).map((line, i) => {
      const cut = /[?:]/.exec(line);
      const question = cut ? line.slice(0, cut.index + (cut[0] === '?' ? 1 : 0)) : '';
      return { id: `own-${i + 1}`, question, answers: cut ? line.slice(cut.index + 1).split(';') : [] } as PollItem;
    }),
  );
}

export const majorityOwnOption = ownWordsOptionSpec({
  min: 1,
  label: 'Eigene Fragen',
  hint: 'Eine Frage je Zeile, etwa „Was ist besser? Sommer; Winter“.',
  maxLength: OWN_LINE_MAX,
  count: (value) => ownMajorityQuestions(value).length,
});

interface Pack {
  id: string;
  name: string;
  questions: MajorityQuestion[];
}

let catalog: Pack[] | null = null;

export function parseMajorityCatalog(raw: unknown): Pack[] {
  const packs = (raw as { packs?: Pack[] }).packs;
  if (!Array.isArray(packs) || packs.length === 0) throw new Error('Mehrheitsfrage: Katalog ohne Pakete');
  for (const pack of packs) {
    for (const q of pack.questions) {
      if (!q.id || !q.text || !Array.isArray(q.options) || q.options.length < 2) throw new Error(`Mehrheitsfrage: Frage ${q.id} ist fehlerhaft`);
    }
  }
  return packs;
}

export const setMajorityCatalog = (packs: Pack[]) => {
  catalog = packs;
};
export const hasMajorityCatalog = () => catalog !== null;

export const KATALOG = { serverPath: '/klassenspiele/mehrheit', file: 'klassenspiele/mehrheit.json', label: 'Mehrheitsfrage' };

async function prepare(context: PrepareContext): Promise<void> {
  if (!catalog) setMajorityCatalog(parseMajorityCatalog(await loadCatalog(context, KATALOG)));
}

/** Punkte nach dem Anteil derer, die dasselbe gewählt haben: Wählen es alle, sind es 10. */
export function scoreMajority(answers: (number | null)[]): number[] {
  const given = answers.filter((a) => a !== null).length;
  return answers.map((answer) => (answer === null ? 0 : Math.round((answers.filter((a) => a === answer).length / given) * 10)));
}

/** Eine Zeile der Häufigkeitstabelle (#1133). */
export interface FrequencyRow {
  option: string;
  /** Absolute Häufigkeit. */
  count: number;
  /** Relative Häufigkeit (0–1); 0, wenn niemand geantwortet hat. */
  share: number;
}

/** Häufigkeitstabelle einer aufgelösten Frage: je Antwort absolute und relative Häufigkeit; `total` = Zahl der Antworten. Ohne Namen. */
export function frequencyTable(question: MajorityQuestion, answers: readonly (number | null)[]): { rows: FrequencyRow[]; total: number } {
  const total = answers.filter((a) => a !== null).length;
  return {
    total,
    rows: question.options.map((option, i) => {
      const count = answers.filter((a) => a === i).length;
      return { option, count, share: total ? count / total : 0 };
    }),
  };
}

const deNumber = (n: number, digits: number): string => (Math.round(n * 10 ** digits) / 10 ** digits).toString().replace('.', ',');
const csvCell = (raw: string): string => {
  const text = csvSafe(raw);
  return /[;"\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

/** Die Häufigkeitstabelle als CSV für Tabellenprogramme (Semikolon, Dezimalkomma), mit der Frage in der ersten Zeile. */
export function frequencyCsv(question: MajorityQuestion, answers: readonly (number | null)[]): string {
  const { rows, total } = frequencyTable(question, answers);
  const lines = [
    csvCell(question.text),
    'Antwort;absolute Häufigkeit;relative Häufigkeit;Prozent',
    ...rows.map((r) => [csvCell(mathToPlain(r.option)), r.count, `${r.count}/${total}`, deNumber(r.share * 100, 1)].join(';')),
    `Summe;${total};${total}/${total};${total ? 100 : 0}`,
  ];
  return `${lines.join('\r\n')}\r\n`;
}

/** Bots haben zu jeder Frage dieselbe Vorliebe, damit auch unter ihnen Mehrheiten entstehen. */
function favourite(q: MajorityQuestion): number {
  return hashSeed(q.id)[0] % q.options.length;
}

export const gameModule = makeRoundGame<MajorityQuestion, number>({
  info: meta,
  defaultSeconds: 20,
  prepare,
  botName: 'Stimmungsfühler',
  options: [
    {
      id: 'pack',
      label: 'Fragen',
      choices: [
        { value: 'all', label: 'Alles gemischt' },
        { value: 'alltag', label: 'Alltag' },
        { value: 'bibel', label: 'Bibel' },
        { value: 'schule', label: 'Schule' },
      ],
      default: 'all',
    },
    learnOptionSpec(['poll'], MAJORITY_LEARN_MIN),
    majorityOwnOption,
  ],
  shared: { max: 10, counted: 'Gezählt wird, wie einig sich die Klasse ist (alle gleich = 100 %).' },
  pickQuestions(options, count, rng: Rng) {
    const typed = ownMajorityQuestions(options[OWN_WORDS_OPTION_ID]);
    if (typed.length > 0) return rng.shuffle(typed).slice(0, count);
    const decoded = decodeLearnOption(options.lern, MAJORITY_LEARN_MIN);
    if (decoded?.kind === 'poll') {
      const own = majorityQuestionsFromLearn(decoded.items as PollItem[]);
      if (own.length >= MAJORITY_LEARN_MIN) return rng.shuffle(own).slice(0, count);
    }
    if (!catalog) throw new Error('Mehrheitsfrage: Katalog nicht geladen');
    const pool = catalog.filter((p) => options.pack === undefined || options.pack === 'all' || p.id === options.pack).flatMap((p) => p.questions);
    return rng.shuffle(pool).slice(0, count);
  },
  publicQuestion: (q) => q,
  isValidAnswer: (q, a): a is number => typeof a === 'number' && Number.isInteger(a) && a >= 0 && a < q.options.length,
  describeAnswer: (q, a) => `${q.options[a] ?? `Antwort ${a + 1}`} wählen`,
  sampleAnswers: (q) => q.options.map((_, i) => i),
  scoreRound: (_q, answers) => scoreMajority(answers),
  botAnswer(q, level, rng) {
    const stray = level === 'easy' ? 0.6 : level === 'medium' ? 0.3 : 0.1;
    return rng.next() < stray ? Math.floor(rng.next() * q.options.length) : favourite(q);
  },
});

export type MajorityState = RoundState<MajorityQuestion, number>;
export type MajorityMove = RoundMove<number>;
