import { abstainBallot, type Actor, castBallot, cleanEntry, decodeLearnOption, findWord, type GameEvent, hasMath, initialLetter, isValidBallot, type LearnItem, learnOptionSpec, type MoveResult, normalizeWord, openVote, type Options, type OptionSpec, type Result, Rng, type SeatId, type TimePresets, type VoteBox, voteComplete, voteView, voteWinner, OWN_WORDS_OPTION_ID, ownWordsOptionSpec, parseOwnWords } from '@brett-und-blatt/engine';
import { categoryById, categoryKeys, sprintCatalog, type SprintCategory } from './catalog';

export const SPRINT_LEARN_MIN = 3;
export const SPRINT_LEARN_KINDS = ['term', 'pair'] as const;
export const SPRINT_OWN_BONUS = 5;

export type SprintPhase = 'write' | 'review' | 'done';
export type StopRule = 'first' | 'all';
export type CheckRule = 'vote' | 'list' | 'trust';

/** Wie eine Antwort nach dem Aufdecken eingestuft ist. */
export type AnswerStatus = 'empty' | 'wrongLetter' | 'known' | 'disputed' | 'unknown' | 'accepted' | 'rejected' | 'trusted';

export interface ReviewEntry {
  seat: SeatId;
  category: number;
}

export interface ScoredAnswer {
  text: string;
  status: AnswerStatus;
  points: number;
  /** Jemand anderes hat dasselbe Wort. */
  shared: boolean;
  /** Treffer aus dem eigenen Lernstoff (+5 Bonus). */
  ownBonus?: boolean;
}

export interface RoundSummary {
  round: number;
  letter: string;
  /** [Platz][Kategorie] */
  answers: ScoredAnswer[][];
  points: number[];
}

export interface SprintState {
  seats: number;
  categoryIds: string[];
  categoryNames: string[];
  /** Buchstaben aller Runden; die Sicht zeigt nur die bisherigen. */
  letters: string[];
  round: number;
  totalRounds: number;
  phase: SprintPhase;
  stopRule: StopRule;
  checkRule: CheckRule;
  /** [Platz][Kategorie] – fremde Antworten sind in der Sicht leer, solange geschrieben wird. */
  answers: string[][];
  /** Wie viele Felder jeder Platz gefüllt hat (immer sichtbar). */
  filled: number[];
  /** Hat abgegeben. */
  finished: boolean[];
  /** Wer „Stopp!“ gerufen hat. */
  stoppedBy: SeatId | null;
  /** In der Auflösung: Einstufung jeder Antwort vor der Abstimmung. */
  status: AnswerStatus[][];
  /** Antworten, über die abgestimmt wird (Reihenfolge der Abstimmungsfragen). */
  disputed: ReviewEntry[];
  /** Abstimmung über die Zweifelsfälle; jeder gibt einen Zettel ab, auch ohne Zweifelsfall (= „Weiter“). */
  vote: VoteBox | null;
  scores: number[];
  lastRound: RoundSummary | null;
  /** Eigener Lernstoff (#1138): Name, geheime Wortlisten je Kategorie, Karteikarten-Zuordnung und Lernstand. */
  own?: string;
  ownWords?: Record<string, string[]>;
  ownRows?: Record<string, Record<string, string>>;
  learned?: { row: string; seat: SeatId; sure: boolean }[];
  /** Rundenlimit in Sekunden; fehlt ohne Limit und in älteren Spielständen. */
  limit?: number;
  /** Diese Auflösung kam durch den Ablauf der Sanduhr. */
  timedOut?: boolean;
}

export type SprintMove =
  | { type: 'answer'; category: number; text: string }
  | { type: 'finish' }
  /** Systemzug: Die Sanduhr der Runde ist abgelaufen. */
  | { type: 'timeUp' }
  /** Je Zweifelsfall: 1 = gilt, 0 = gilt nicht, null = Enthaltung. */
  | { type: 'review'; verdicts: (number | null)[] };

/** Buchstaben, zu denen fast jede Kategorie etwas hat. */
export const EASY_LETTERS = 'ABDEFGHKLMNPRSTW'.split('');
/** Alle außer Q, X und Y. */
export const ALL_LETTERS = 'ABCDEFGHIJKLMNOPRSTUVWZ'.split('');

/** Feste Reihenfolge im Paket „Klassisch“. */
const CLASSIC = ['stadt', 'land', 'fluss', 'tier', 'beruf', 'vorname', 'pflanze', 'essen'];

export const options: OptionSpec[] = [
  {
    id: 'pack',
    label: 'Kategorien',
    default: 'classic',
    choices: [
      { value: 'classic', label: 'Klassisch (Stadt, Land, Fluss …)' },
      { value: 'allgemein', label: 'Bunt gemischt' },
      { value: 'tiere', label: 'Tiere' },
      { value: 'bibel', label: 'Bibel' },
      { value: 'mathe', label: 'Mathe Kl. 5/6' },
    ],
  },
  {
    id: 'count',
    label: 'Kategorien je Runde',
    default: '5',
    choices: [
      { value: '3', label: '3' },
      { value: '4', label: '4' },
      { value: '5', label: '5' },
      { value: '6', label: '6' },
    ],
  },
  {
    id: 'rounds',
    label: 'Runden',
    default: '5',
    choices: [
      { value: '3', label: '3' },
      { value: '5', label: '5' },
      { value: '8', label: '8' },
    ],
  },
  {
    id: 'letters',
    label: 'Buchstaben',
    default: 'easy',
    choices: [
      { value: 'easy', label: 'Häufige Buchstaben' },
      { value: 'all', label: 'Alle (ohne Q, X, Y)' },
    ],
  },
  {
    id: 'stop',
    label: 'Rundenende',
    default: 'first',
    choices: [
      { value: 'first', label: '„Stopp!“ beendet die Runde für alle' },
      { value: 'all', label: 'Jeder gibt selbst ab' },
    ],
  },
  {
    id: 'check',
    label: 'Unbekannte Wörter',
    default: 'vote',
    choices: [
      { value: 'vote', label: 'Die Runde stimmt ab' },
      { value: 'list', label: 'Nur Wörter aus der Liste' },
      { value: 'trust', label: 'Alles mit dem richtigen Buchstaben' },
    ],
  },
  {
    id: 'limit',
    label: 'Sanduhr je Runde',
    description: 'Läuft sie ab, wird aufgedeckt. Sie gilt für alle gemeinsam, an einem Gerät also für alle zusammen.',
    default: 'off',
    choices: [
      { value: 'off', label: 'Ohne' },
      { value: '60', label: '1 min' },
      { value: '120', label: '2 min' },
      { value: '180', label: '3 min' },
    ],
  },
  learnOptionSpec(SPRINT_LEARN_KINDS, SPRINT_LEARN_MIN),
  // Schnelleingabe (#2346): eigene Kategorien; ohne Wortliste entscheidet die Abstimmung.
  ownWordsOptionSpec({ min: 3, label: 'Eigene Kategorien', hint: 'Eine Kategorie je Zeile, mindestens 3.' }),
];

export const timePresets: TimePresets = {
  relaxed: { kind: 'none' },
  normal: { kind: 'perMove', moveMs: 60_000, bankMs: 60_000 },
  fast: { kind: 'perMove', moveMs: 30_000, bankMs: 30_000 },
};

interface OwnCategory {
  id: string;
  name: string;
  words: string[];
  rows: Record<string, string>;
}

/** Bildet Kategorien aus eigenem Lernstoff (nach Kategorie/Unterstapel, sonst Stapelname). */
export function sprintCategoriesFromLearn(items: readonly LearnItem[], fallbackName: string): OwnCategory[] {
  const byName = new Map<string, { words: string[]; seen: Set<string>; rows: Record<string, string> }>();
  for (const item of items) {
    const rawWords =
      item.kind === 'term'
        ? [item.term, ...(item.aliases ?? [])]
        : item.kind === 'pair'
          ? [item.b]
          : [];
    const catName = item.category?.trim() || fallbackName;
    for (const raw of rawWords) {
      // Formeln (#1181) lassen sich nicht nach dem Anfangsbuchstaben eintippen.
      if (hasMath(raw)) continue;
      const cleaned = cleanEntry(raw);
      if (!cleaned) continue;
      const key = normalizeWord(cleaned);
      if (!key || !initialLetter(cleaned)) continue;
      let bucket = byName.get(catName);
      if (!bucket) {
        bucket = { words: [], seen: new Set(), rows: {} };
        byName.set(catName, bucket);
      }
      if (!bucket.seen.has(key)) {
        bucket.seen.add(key);
        bucket.words.push(cleaned);
        bucket.rows[key] = item.id;
      }
    }
  }
  const out: OwnCategory[] = [];
  let idx = 0;
  for (const [name, bucket] of byName) {
    if (bucket.words.length === 0) continue;
    out.push({ id: `lern:${idx++}`, name, words: bucket.words, rows: bucket.rows });
  }
  return out;
}

function pickCategories(pack: string, count: number, rng: Rng): SprintCategory[] {
  const all = sprintCatalog().categories;
  if (pack === 'classic') return CLASSIC.slice(0, count).map((id) => categoryById(id)!).filter(Boolean);
  const own = rng.shuffle(all.filter((c) => c.pack === pack));
  const filler = rng.shuffle(all.filter((c) => c.pack === 'allgemein' && !own.includes(c)));
  return [...own, ...filler].slice(0, count);
}

export function setup(seats: number, opts: Options, seed: string): SprintState {
  const rng = Rng.fromSeed(seed, 'kategorien-sprint');
  const count = Math.min(6, Math.max(3, Number(opts.count) || 5));
  const totalRounds = [3, 5, 8].includes(Number(opts.rounds)) ? Number(opts.rounds) : 5;
  const pool = opts.letters === 'all' ? ALL_LETTERS : EASY_LETTERS;

  const typed = parseOwnWords(opts[OWN_WORDS_OPTION_ID]);
  const typedList = typed.length >= 3 ? rng.shuffle(typed).slice(0, count) : null;
  const decoded = typedList ? null : decodeLearnOption(opts.lern, SPRINT_LEARN_MIN);
  const ownAll =
    decoded && (SPRINT_LEARN_KINDS as readonly string[]).includes(decoded.kind)
      ? sprintCategoriesFromLearn(decoded.items, decoded.name)
      : [];
  const ownSelected = ownAll.length > 0 ? rng.shuffle(ownAll).slice(0, count) : null;

  let categoryIds: string[];
  let categoryNames: string[];
  let letters: string[];
  let ownWords: Record<string, string[]> | undefined;
  let ownRows: Record<string, Record<string, string>> | undefined;

  if (ownSelected) {
    categoryIds = ownSelected.map((c) => c.id);
    categoryNames = ownSelected.map((c) => c.name);
    ownWords = Object.fromEntries(ownSelected.map((c) => [c.id, c.words]));
    ownRows = Object.fromEntries(ownSelected.map((c) => [c.id, c.rows]));
    // Bevorzugt Anfangsbuchstaben wählen, die im Lernstoff wirklich vorkommen
    const ownInitials = Array.from(
      new Set(
        ownSelected.flatMap((c) => c.words.map((w) => initialLetter(w)).filter((l) => l && /^[A-ZÄÖÜ]$/.test(l))),
      ),
    );
    const fillerLetters = pool.filter((l) => !ownInitials.includes(l));
    letters = [...rng.shuffle(ownInitials), ...rng.shuffle(fillerLetters)].slice(0, totalRounds);
  } else if (typedList) {
    categoryIds = typedList.map((_, i) => `own:${i}`);
    categoryNames = typedList;
    letters = rng.shuffle([...pool]).slice(0, totalRounds);
  } else {
    const categories = pickCategories(opts.pack ?? 'classic', count, rng);
    categoryIds = categories.map((c) => c.id);
    categoryNames = categories.map((c) => c.name);
    letters = rng.shuffle([...pool]).slice(0, totalRounds);
  }

  return {
    seats,
    categoryIds,
    categoryNames,
    letters,
    round: 0,
    totalRounds,
    phase: 'write',
    stopRule: opts.stop === 'all' ? 'all' : 'first',
    // Eigene Kategorien haben keine Wortliste: abstimmen, allein vertrauen.
    checkRule: typedList ? (seats === 1 || opts.check === 'trust' ? 'trust' : 'vote') : opts.check === 'list' || opts.check === 'trust' ? opts.check : 'vote',
    answers: emptySheets(seats, categoryIds.length),
    filled: Array.from({ length: seats }, () => 0),
    finished: Array.from({ length: seats }, () => false),
    stoppedBy: null,
    status: [],
    disputed: [],
    vote: null,
    scores: Array.from({ length: seats }, () => 0),
    lastRound: null,
    ...(ownSelected && decoded && ownWords && ownRows
      ? { own: decoded.name, ownWords, ownRows, learned: [] }
      : {}),
    ...(['60', '120', '180'].includes(String(opts.limit)) ? { limit: Number(opts.limit) } : {}),
  };
}

/** Für den Karteikasten (#1138): jedes gefundene Stoffwort dieses Platzes als sicher gemeldet. */
export function learningReport(state: SprintState, seat: SeatId): { row: string; sure: boolean }[] {
  return (state.learned ?? []).filter((l) => l.seat === seat).map((l) => ({ row: l.row, sure: l.sure }));
}

function emptySheets(seats: number, count: number): string[][] {
  return Array.from({ length: seats }, () => Array.from({ length: count }, () => ''));
}

export function currentLetter(state: SprintState): string {
  return state.letters[state.round] ?? 'A';
}

export function currentPlayers(state: SprintState): Actor[] {
  if (state.phase === 'write') {
    const writing: Actor[] = state.finished.flatMap((done, seat) => (done ? [] : [seat]));
    return state.limit ? [...writing, 'system'] : writing;
  }
  if (state.phase === 'review' && state.vote) return state.vote.voters.filter((seat) => state.vote!.ballots[seat] === null);
  return [];
}

/** Ein Wort aus der Liste der Kategorie, das mit dem Buchstaben anfängt (für Beispielzüge und Bots). */
export function wordsFor(categoryId: string, letter: string): string[] {
  return (categoryById(categoryId)?.words ?? []).filter((w) => initialLetter(w) === letter);
}

/** Läuft eine Rundenfrist, wartet die Spielleitung so lange mit dem Systemzug. */
export const systemDelayMs = (state: SprintState): number => (state.phase === 'write' && state.limit ? state.limit * 1000 : 0);
export const systemTimerKey = (state: SprintState): string => `runde-${state.round}-${state.phase}`;

export function isLegal(state: SprintState, actor: Actor, move: SprintMove): boolean {
  if (actor === 'system') return move?.type === 'timeUp' && state.phase === 'write' && !!state.limit;
  if (typeof actor !== 'number' || !move || typeof move !== 'object') return false;
  if (state.phase === 'write') {
    if (state.finished[actor] !== false) return false;
    if (move.type === 'finish') return true;
    if (move.type !== 'answer') return false;
    if (!Number.isInteger(move.category) || move.category < 0 || move.category >= state.categoryIds.length) return false;
    if (typeof move.text !== 'string') return false;
    return move.text === '' || cleanEntry(move.text) === move.text;
  }
  if (state.phase === 'review' && move.type === 'review' && state.vote) {
    return isValidBallot(state.vote, actor, move.verdicts) && move.verdicts.every((v) => v === null || v === 0 || v === 1);
  }
  return false;
}

export function legalMoves(state: SprintState, actor: Actor): SprintMove[] {
  if (actor === 'system') return state.phase === 'write' && state.limit ? [{ type: 'timeUp' }] : [];
  if (typeof actor !== 'number') return [];
  if (state.phase === 'write') {
    if (state.finished[actor] !== false) return [];
    const letter = currentLetter(state);
    const moves: SprintMove[] = [];
    state.categoryIds.forEach((id, category) => {
      if (state.answers[actor]![category] !== '') return;
      const word = wordsFor(id, letter)[0];
      if (word) moves.push({ type: 'answer', category, text: word });
    });
    moves.push({ type: 'finish' });
    return moves;
  }
  if (state.phase === 'review' && state.vote && state.vote.ballots[actor] === null && state.vote.voters.includes(actor)) {
    const n = state.disputed.length;
    // Ohne Zweifelsfälle sind alle drei Stimmzettel gleich; dann genügt einer (eindeutige Zugtexte, #358).
    if (n === 0) return [{ type: 'review', verdicts: [] }];
    return [
      { type: 'review', verdicts: Array.from({ length: n }, () => 1) },
      { type: 'review', verdicts: Array.from({ length: n }, () => 0) },
      { type: 'review', verdicts: abstainBallot(state.vote) },
    ];
  }
  return [];
}

/** Einstufung beim Aufdecken – unabhängig von der Abstimmung. */
export function classify(
  text: string,
  categoryId: string,
  letter: string,
  rule: CheckRule,
  ownWords?: readonly string[],
): AnswerStatus {
  if (text === '') return 'empty';
  if (initialLetter(text) !== letter) return 'wrongLetter';
  const ownKnown = ownWords ? findWord(text, ownWords) !== null : false;
  const known =
    ownKnown ||
    categoryKeys(categoryId).has(normalizeWord(text)) ||
    findWord(text, categoryById(categoryId)?.words ?? []) !== null;
  if (known) return 'known';
  if (rule === 'trust') return 'trusted';
  if (rule === 'list') return 'unknown';
  return 'disputed';
}

function isValid(status: AnswerStatus): boolean {
  return status === 'known' || status === 'accepted' || status === 'trusted';
}

/** Schlüssel, unter dem gleiche Antworten zusammenfallen: das Listenwort oder die normalisierte Eingabe. */
function answerKey(text: string, categoryId: string, ownWords?: readonly string[]): string {
  const match = ownWords ? findWord(text, ownWords) : findWord(text, categoryById(categoryId)?.words ?? []);
  return normalizeWord(match ?? text);
}

function startReview(state: SprintState, events: GameEvent[]): SprintState {
  const letter = currentLetter(state);
  // Allein gibt es niemanden, der abstimmt: Dann zählt nur, was in der Liste steht.
  const rule: CheckRule = state.seats === 1 && state.checkRule === 'vote' ? 'list' : state.checkRule;
  const status = state.answers.map((sheet) =>
    sheet.map((text, c) => {
      const id = state.categoryIds[c]!;
      return classify(text, id, letter, rule, state.ownWords?.[id]);
    }),
  );
  const disputed: ReviewEntry[] = [];
  status.forEach((sheet, seat) => sheet.forEach((s, category) => s === 'disputed' && disputed.push({ seat, category })));
  const voters = Array.from({ length: state.seats }, (_, seat) => seat);
  const vote = openVote(state.seats, voters, {
    items: disputed.length,
    choices: 2,
    secret: true,
    excluded: disputed.map((d) => [d.seat]),
  });
  events.push({ type: 'roundStopped', stoppedBy: state.stoppedBy, letter });
  return { ...state, phase: 'review', status, disputed, vote };
}

function finishReview(state: SprintState, events: GameEvent[]): SprintState {
  const vote = state.vote!;
  // Zweifelsfälle: Mehrheit entscheidet, Gleichstand und keine Stimme gelten für die Antwort.
  const status = state.status.map((sheet) => [...sheet]);
  state.disputed.forEach((entry, item) => {
    status[entry.seat]![entry.category] = voteWinner(vote, item, 1) === 1 ? 'accepted' : 'rejected';
  });

  const answers: ScoredAnswer[][] = state.answers.map((sheet, seat) =>
    sheet.map((text, c) => ({ text, status: status[seat]![c]!, points: 0, shared: false })),
  );
  const newLearned: { row: string; seat: SeatId; sure: boolean }[] = [];

  state.categoryIds.forEach((id, c) => {
    const ownList = state.ownWords?.[id];
    const rowMap = state.ownRows?.[id];
    const valid = answers.map((sheet, seat) => ({ seat, entry: sheet[c]! })).filter((x) => isValid(x.entry.status));
    const counts = new Map<string, number>();
    for (const { entry } of valid) {
      const key = answerKey(entry.text, id, ownList);
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    for (const { seat, entry } of valid) {
      const key = answerKey(entry.text, id, ownList);
      const n = counts.get(key) ?? 1;
      entry.shared = n > 1;
      const base = valid.length === 1 ? 20 : n > 1 ? 5 : 10;
      const isOwnHit = Boolean(ownList && findWord(entry.text, ownList) !== null);
      if (isOwnHit) {
        entry.ownBonus = true;
        const row = rowMap?.[key];
        if (row) newLearned.push({ row, seat, sure: true });
      }
      entry.points = base + (isOwnHit ? SPRINT_OWN_BONUS : 0);
    }
  });
  const points = answers.map((sheet) => sheet.reduce((sum, a) => sum + a.points, 0));
  const scores = state.scores.map((s, seat) => s + points[seat]!);
  const lastRound: RoundSummary = { round: state.round + 1, letter: currentLetter(state), answers, points };
  const learned = state.learned ? { learned: [...state.learned, ...newLearned] } : {};
  events.push({ type: 'roundScored', points });

  const next = state.round + 1;
  if (next >= state.totalRounds) {
    events.push({ type: 'gameOver' });
    return { ...state, ...learned, phase: 'done', scores, lastRound, vote, status };
  }
  events.push({ type: 'newLetter', letter: state.letters[next] });
  return {
    ...state,
    ...learned,
    round: next,
    phase: 'write',
    answers: emptySheets(state.seats, state.categoryIds.length),
    filled: Array.from({ length: state.seats }, () => 0),
    finished: Array.from({ length: state.seats }, () => false),
    stoppedBy: null,
    status: [],
    disputed: [],
    vote: null,
    scores,
    lastRound,
    ...(state.limit ? { timedOut: false } : {}),
  };
}

export function applyMove(state: SprintState, actor: Actor, move: SprintMove): MoveResult<SprintState> {
  if (!isLegal(state, actor, move)) throw new Error('Unerlaubter Zug im Kategorien-Sprint.');
  const events: GameEvent[] = [];
  if (move.type === 'timeUp') {
    events.push({ type: 'timeUp' });
    return { state: startReview({ ...state, finished: state.finished.map(() => true), timedOut: true }, events), events };
  }
  const seat = actor as SeatId;

  if (move.type === 'answer') {
    const answers = state.answers.map((sheet, s) => (s === seat ? sheet.map((t, c) => (c === move.category ? move.text : t)) : sheet));
    const filled = state.filled.map((n, s) => (s === seat ? answers[s]!.filter((t) => t !== '').length : n));
    events.push({ type: 'answered', seat });
    return { state: { ...state, answers, filled }, events };
  }

  if (move.type === 'finish') {
    const complete = state.filled[seat] === state.categoryIds.length;
    let next: SprintState = { ...state, finished: state.finished.map((f, s) => f || s === seat) };
    events.push({ type: 'finished', seat });
    if (state.stopRule === 'first' && complete) {
      next = { ...next, stoppedBy: seat, finished: next.finished.map(() => true) };
      events.push({ type: 'stop', seat });
    }
    if (next.finished.every(Boolean)) next = startReview(next, events);
    return { state: next, events };
  }

  // Abstimmung
  const vote = castBallot(state.vote!, seat, move.verdicts);
  let next: SprintState = { ...state, vote };
  events.push({ type: 'voted', seat });
  if (voteComplete(vote)) next = finishReview(next, events);
  return { state: next, events };
}

export function result(state: SprintState): Result | null {
  if (state.phase !== 'done') return null;
  const best = Math.max(...state.scores);
  return { kind: 'win', winners: state.scores.flatMap((s, seat) => (s === best ? [seat] : [])) };
}

export function playerView(state: SprintState, viewer: SeatId | 'spectator'): SprintState {
  const writing = state.phase === 'write';
  const { ownWords: _w, ownRows: _r, ...publicState } = state;
  return {
    ...publicState,
    letters: state.letters.slice(0, state.round + 1),
    answers: writing ? state.answers.map((sheet, seat) => (seat === viewer ? sheet : sheet.map(() => ''))) : state.answers,
    vote: state.vote ? voteView(state.vote, viewer) : null,
  };
}

/** Die Sicht ist schon ein gültiger Stand: Fremde Antworten sind leer, künftige Buchstaben unbekannt. */
export function sampleHidden(view: SprintState, _seat: SeatId, rng: Rng): SprintState {
  const missing = view.totalRounds - view.letters.length;
  const pool = EASY_LETTERS.filter((l) => !view.letters.includes(l));
  return { ...view, letters: [...view.letters, ...rng.shuffle(pool).slice(0, missing)] };
}

export function timeoutMove(state: SprintState, seat: SeatId): SprintMove {
  if (state.phase === 'review' && state.vote) return { type: 'review', verdicts: abstainBallot(state.vote) };
  return { type: 'finish' };
}

