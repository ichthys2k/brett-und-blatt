import { decodeLearnOption, hashSeed, learnOptionSpec, loadCatalog, makeRoundGame, type Options, type PollItem, type PrepareContext, type Rng, type RoundMove, type RoundState } from '@brett-und-blatt/engine';
import { meta } from './meta';

export interface MajorityQuestion {
  id: string;
  text: string;
  options: string[];
}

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
const csvCell = (text: string): string => (/[;"\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text);

/** Die Häufigkeitstabelle als CSV für Tabellenprogramme (Semikolon, Dezimalkomma), mit der Frage in der ersten Zeile. */
export function frequencyCsv(question: MajorityQuestion, answers: readonly (number | null)[]): string {
  const { rows, total } = frequencyTable(question, answers);
  const lines = [
    csvCell(question.text),
    'Antwort;absolute Häufigkeit;relative Häufigkeit;Prozent',
    ...rows.map((r) => [csvCell(r.option), r.count, `${r.count}/${total}`, deNumber(r.share * 100, 1)].join(';')),
    `Summe;${total};${total}/${total};${total ? 100 : 0}`,
  ];
  return `${lines.join('\r\n')}\r\n`;
}

/** Eigene Umfragen (Lernart Umfrage, #1133): je Frage zwei bis acht Antworten. */
function ownQuestions(options: Options): MajorityQuestion[] | null {
  const decoded = decodeLearnOption(options.lern, 1);
  if (!decoded || decoded.kind !== 'poll') return null;
  const questions = (decoded.items as PollItem[])
    .map((p) => ({ id: p.id, text: p.question, options: [...new Set(p.answers)].slice(0, 8) }))
    .filter((q) => q.options.length >= 2);
  return questions.length ? questions : null;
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
    // Eigene Umfragen der Lehrkraft (#1133), z. B. für das Thema „Daten und Häufigkeit“.
    learnOptionSpec(['poll'], 1),
  ],
  pickQuestions(options, count, rng: Rng) {
    const own = ownQuestions(options);
    if (own) return own.slice(0, count);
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
