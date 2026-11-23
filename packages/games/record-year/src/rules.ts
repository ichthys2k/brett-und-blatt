import { makeRoundGame, type BotLevel, type Options, type Rng, type RoundMove, type RoundState } from '@brett-und-blatt/engine';
import { DECK_MAX_LENGTH, DEMO_DECK, guessMatches, parseDeck, type DeckSong } from './deck';
import { meta } from './meta';

/** Ein Lied auf dem Zeitband (schon aufgedeckt). */
export interface BandCard {
  y: number;
  t: string;
  a: string;
}

/**
 * Eine Runde: das laufende Lied und das Band davor. `song` ist der Platz im Deck, über den die
 * Oberfläche des Gastgebers die Spotify-URI findet – die Zahl allein verrät nichts.
 */
export interface RecordQuestion {
  song: number;
  /** Bisher aufgedeckte Lieder, nach Jahr sortiert. */
  band: BandCard[];
  /** Lösung; während der Antwortzeit null. */
  card: BandCard | null;
  /** Im Probedeck (ohne Musik) stehen Titel und Interpret offen da, dann gibt es keinen Ansage-Punkt. */
  shown: { t: string; a: string } | null;
}

export interface RecordAnswer {
  /** Lücke im Band: 0 = vor dem ersten Lied, `band.length` = nach dem letzten. */
  gap: number;
  /** Eingetippter Titel oder Interpret, leer ohne Ansage. */
  guess: string;
}

export const GUESS_MAX = 80;
/** Bis zu dieser Breite (in Jahren) gilt eine Lücke als eng und gibt einen Punkt mehr. */
export const NARROW_YEARS = 10;
const EARLIEST = 1950;
const LATEST = 2026;

const byYear = (a: BandCard, b: BandCard) => a.y - b.y || a.t.localeCompare(b.t, 'de');
const toCard = (song: DeckSong): BandCard => ({ y: song.y, t: song.t, a: song.a });

/** Passt das Jahr in die Lücke? Gleiche Jahre dürfen auf beiden Seiten liegen. */
export function fitsGap(band: BandCard[], gap: number, year: number): boolean {
  const lower = band[gap - 1];
  const upper = band[gap];
  return (!lower || lower.y <= year) && (!upper || year <= upper.y);
}

export function isNarrowGap(band: BandCard[], gap: number): boolean {
  const lower = band[gap - 1];
  const upper = band[gap];
  return lower !== undefined && upper !== undefined && upper.y - lower.y <= NARROW_YEARS;
}

/** „Lücke 2: zwischen 1975 und 1983“ – die Nummer hält die Texte auch bei gleichen Jahren eindeutig. */
export function describeGap(band: BandCard[], gap: number): string {
  const lower = band[gap - 1];
  const upper = band[gap];
  const where = !lower && !upper ? 'irgendwo' : !lower ? `vor ${upper!.y}` : !upper ? `nach ${lower.y}` : `zwischen ${lower.y} und ${upper.y}`;
  return `Lücke ${gap + 1}: ${where}`;
}

export function scoreAnswer(question: RecordQuestion, answer: RecordAnswer | null): number {
  if (!answer || !question.card) return 0;
  const fits = fitsGap(question.band, answer.gap, question.card.y);
  const placed = fits ? 2 + (isNarrowGap(question.band, answer.gap) ? 1 : 0) : 0;
  const named = question.shown === null && guessMatches(answer.guess, question.card) ? 1 : 0;
  return placed + named;
}

/** Ein Startlied liegt offen auf dem Band, danach kommt je Runde ein Lied dazu. */
export function buildQuestions(deck: DeckSong[], count: number, rng: Rng, demo: boolean): RecordQuestion[] {
  const order = rng.shuffle(deck.map((_, i) => i));
  const rounds = Math.min(count, order.length - 1);
  const band: BandCard[] = [toCard(deck[order[0]!]!)];
  const questions: RecordQuestion[] = [];
  for (let round = 1; round <= rounds; round++) {
    const song = deck[order[round]!]!;
    questions.push({ song: order[round]!, band: [...band], card: toCard(song), shown: demo ? { t: song.t, a: song.a } : null });
    band.push(toCard(song));
    band.sort(byYear);
  }
  return questions;
}

const isAnswer = (question: RecordQuestion, answer: unknown): answer is RecordAnswer => {
  if (!answer || typeof answer !== 'object') return false;
  const { gap, guess } = answer as Record<string, unknown>;
  return Number.isInteger(gap) && (gap as number) >= 0 && (gap as number) <= question.band.length && typeof guess === 'string' && guess.length <= GUESS_MAX && Object.keys(answer).length === 2;
};

/** Breite einer Lücke in Jahren; die Ränder reichen bis 1950 bzw. 2026. */
function gapSpan(band: BandCard[], gap: number): number {
  const lower = band[gap - 1]?.y ?? Math.min(EARLIEST, band[0]?.y ?? EARLIEST);
  const upper = band[gap]?.y ?? Math.max(LATEST, band[band.length - 1]?.y ?? LATEST);
  return Math.max(1, upper - lower);
}

const NOISE: Record<BotLevel, number> = { easy: 25, medium: 8, hard: 0 };

/**
 * Bot „Ohrwurm“: Er hört die Musik nicht. Im Probedeck kennt er die Lieder (je Stufe mit Unschärfe),
 * sonst wählt er nach der Breite der Lücken – schwer die breiteste, mittel gewichtet, leicht zufällig.
 */
export function botGuess(question: RecordQuestion, level: BotLevel, rng: Rng): RecordAnswer {
  const gaps = question.band.length + 1;
  const known = question.shown ? DEMO_DECK.find((song) => song.t === question.shown!.t && song.a === question.shown!.a) : undefined;
  if (known) {
    const year = known.y + Math.round((rng.next() * 2 - 1) * NOISE[level]);
    const gap = [...Array(gaps).keys()].find((g) => fitsGap(question.band, g, year)) ?? 0;
    return { gap, guess: '' };
  }
  if (level === 'easy') return { gap: Math.floor(rng.next() * gaps), guess: '' };
  const spans = [...Array(gaps).keys()].map((g) => gapSpan(question.band, g));
  if (level === 'hard') return { gap: spans.indexOf(Math.max(...spans)), guess: '' };
  let pick = rng.next() * spans.reduce((sum, span) => sum + span, 0);
  const gap = spans.findIndex((span) => (pick -= span) < 0);
  return { gap: gap < 0 ? gaps - 1 : gap, guess: '' };
}

const roundGame = makeRoundGame<RecordQuestion, RecordAnswer>({
  info: meta,
  defaultSeconds: 60,
  botName: 'Ohrwurm',
  options: [
    {
      id: 'deck',
      label: 'Lieder',
      description: 'Die Oberfläche füllt die Lieder aus der gewählten Spotify-Playlist; ohne Playlist gilt das Probedeck.',
      choices: [{ value: 'probe', label: 'Probedeck (ohne Musik)' }],
      default: 'probe',
      hidden: true,
      pattern: '\\[[\\s\\S]*\\]',
      maxLength: DECK_MAX_LENGTH,
    },
  ],
  pickQuestions(options: Options, count: number, rng: Rng) {
    const deck = parseDeck(options.deck);
    return buildQuestions(deck, count, rng, deck === DEMO_DECK);
  },
  publicQuestion: (question) => ({ ...question, card: null }),
  isValidAnswer: isAnswer,
  sampleAnswers: (question) => [...Array(question.band.length + 1).keys()].map((gap) => ({ gap, guess: '' })),
  scoreRound: (question, answers) => answers.map((answer) => scoreAnswer(question, answer)),
  botAnswer: botGuess,
  describeAnswer: (question, answer) => `${describeGap(question.band, answer.gap)}${answer.guess.trim() ? `, Ansage „${answer.guess.trim()}“` : ''}`,
});

/**
 * Am Gerät mit Musik soll niemand gehetzt werden: ohne Zeitlimit, und nach der Auflösung geht es
 * erst weiter, wenn Platz 1 tippt – Zeit zum Mitsingen und Streiten.
 */
export const gameModule: typeof roundGame = {
  ...roundGame,
  options: roundGame.options.map((spec) => (spec.id === 'seconds' ? { ...spec, default: 'none' } : spec.id === 'advance' ? { ...spec, default: 'lead' } : spec)),
  setup: (seats, options, seed) => roundGame.setup(seats, { seconds: 'none', advance: 'lead', ...options }, seed),
};

export type RecordState = RoundState<RecordQuestion, RecordAnswer>;
export type RecordMove = RoundMove<RecordAnswer>;
