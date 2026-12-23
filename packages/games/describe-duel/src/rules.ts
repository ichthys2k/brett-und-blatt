import { type Actor, cleanEntry, OWN_WORDS_OPTION_ID, ownWordsOptionSpec, parseOwnWords, decodeLearnOption, findWord, forbiddenWordIn, type GameEvent, hasMath, learnOptionSpec, type MoveResult, type Options, type OptionSpec, rankProposals, type Result, Rng, sameWord, type SeatId, teamMembers, teamOption, teamsFromOptions, type TermItem, type TimePresets } from '@brett-und-blatt/engine';
import { duelPack, type DuelPack, type DuelTerm } from './catalog';

export type DuelMode = 'write' | 'speak';
/** `ready`: nur in der Zeitrunde, bis wer erklärt „Los“ tippt. */
export type DuelPhase = 'block' | 'ready' | 'explain' | 'done';

/** Ein abgehandelter Begriff der Zeitrunde, für den Rückblick. */
export interface RoundLogEntry {
  term: string;
  team: number;
  round: number;
  outcome: 'guessed' | 'skipped' | 'buzzed' | 'open';
}

/** Höchstens so viele Sperrwörter je Begriff (die meistgenannten gelten). */
export const MAX_BLOCKED = 3;
/** Höchstens so viele getippte Hinweise je Begriff. */
export const MAX_CLUES = 8;
/** Länge eines Hinweises in Zeichen. */
export const MAX_CLUE_LENGTH = 40;
/** Rateversuche je Ratendem und Hinweis. */
export const GUESSES_PER_CLUE = 2;

export interface TurnSummary {
  term: string;
  team: number;
  explainer: SeatId;
  blocked: string[];
  outcome: 'guessed' | 'skipped' | 'buzzed';
  points: number;
  /** Wer erraten hat (Schreib-Modus). */
  guessedBy: SeatId | null;
}

export interface DuelState {
  seats: number;
  teams: number[];
  packId: string;
  mode: DuelMode;
  totalTurns: number;
  turnIndex: number;
  /** Reihenfolge der Begriffe (Index im Paket); die Sicht zeigt nur die gespielten. */
  deck: number[];
  /** Aktueller Begriff – in der Sicht null für alle, die raten (und Zuschauer). */
  term: number | null;
  team: number;
  explainer: SeatId;
  /** Je Team: wer als Nächstes erklärt (Index in der Mitgliederliste). */
  rotation: number[];
  phase: DuelPhase;
  /** Sperrwort-Vorschläge je Platz (null: noch nicht abgegeben). Fremde sind in der Sicht leer. */
  proposals: (string[] | null)[];
  blocked: string[];
  clues: string[];
  guesses: { seat: SeatId; text: string; correct: boolean }[];
  /** Ratende, die für diesen Begriff aufgegeben haben. */
  passed: SeatId[];
  scores: number[];
  lastTurn: TurnSummary | null;
  /**
   * Eigener Lernstoff (#795): das Paket dieser Partie (Begriffe mit Tabuwörtern als Vorschlägen, Hinweise als Bot-Umschreibungen). Es steht
   * auch in der Sicht – wie der mitgelieferte Katalog, den jedes Gerät kennt; verborgen bleibt nur, welcher Begriff dran ist.
   */
  ownPack?: DuelPack;
  /** Kennung der Karteikarte je Begriff des eigenen Pakets. */
  rows?: string[];
  /** Je gespielter Begriff eigenen Stoffs: welches Team ihn erklärt hat und ob er erraten wurde. */
  learned?: { row: string; team: number; guessed: boolean }[];
  /** Zeitrunde (#2346): Sekunden je Runde, Stelle im Begriffsstapel und Rückblick. `turnIndex` zählt dann die Runden. */
  time?: { seconds: number; pos: number; log: RoundLogEntry[] };
  /** Die Begriffe wurden beim Aufbau eingetippt (#2346): In der Sicht stehen nur die, die man sehen darf. */
  ownList?: true;
}

/** So viele Begriffe braucht eigener Stoff mindestens. */
export const DUEL_LEARN_MIN = 8;

/** Eigene Begriffe als Paket: Tabuwörter werden Sperrwort-Vorschläge, Hinweise (sonst die Erklärung) die Umschreibungen des Bots. */
export function duelPackFromLearn(items: readonly TermItem[], name: string): { pack: DuelPack; rows: string[] } {
  // Formeln (#1181) lassen sich nicht erraten und eintippen: solche Begriffe überspringt das Duell.
  const usable = items.filter((t) => t.term.trim().length > 0 && t.term.length <= 40 && !hasMath(t.term));
  return {
    pack: {
      id: 'lern',
      name,
      terms: usable.map((t) => ({ name: t.term, hints: t.taboo.slice(0, 8), clues: (t.hints.length ? t.hints : t.explanation ? [t.explanation] : []).slice(0, 4), ...(t.aliases?.length ? { aliases: t.aliases } : {}), ...(t.image ? { image: t.image } : {}) })),
    },
    rows: usable.map((t) => t.id),
  };
}

export type DuelMove =
  | { type: 'block'; words: string[] }
  | { type: 'clue'; text: string }
  | { type: 'guess'; text: string }
  | { type: 'pass' }
  | { type: 'skip' }
  /** Sprech-Modus: Das eigene Team hat erraten (drückt, wer erklärt). */
  | { type: 'correct' }
  /** Sprech-Modus: Ein Sperrwort ist gefallen (das andere Team, auch außer der Reihe, oder wer erklärt). */
  | { type: 'buzz' }
  /** Zeitrunde: Runde starten bzw. Zeit um (Spielleitung). */
  | { type: 'start' }
  | { type: 'timeUp' };

export const options: OptionSpec[] = [
  {
    id: 'pack',
    label: 'Begriffe',
    default: 'alltag',
    choices: [
      { value: 'alltag', label: 'Alltag' },
      { value: 'natur', label: 'Tiere und Natur' },
      { value: 'schule', label: 'Schule und Mathe Kl. 5/6' },
      { value: 'bibel', label: 'Bibel' },
    ],
  },
  {
    id: 'mode',
    label: 'Erklären',
    default: 'write',
    choices: [
      { value: 'write', label: 'Schreiben (online, mit Bots)' },
      { value: 'speak', label: 'Sprechen (am Tisch, im Klassenzimmer)' },
    ],
  },
  {
    id: 'turns',
    label: 'Begriffe je Partie',
    default: '12',
    choices: [
      { value: '8', label: '8' },
      { value: '12', label: '12' },
      { value: '20', label: '20' },
    ],
    when: { timeRound: ['off'] },
  },
  {
    id: 'timeRound',
    label: 'Zeitrunde',
    description: 'Viele Begriffe nacheinander gegen die Uhr, danach ein Rückblick. Sperrwörter gibt dann das Spiel vor.',
    default: 'off',
    choices: [{ value: 'off', label: 'aus' }, ...['30', '60', '90', '120'].map((value) => ({ value, label: `${value} Sekunden` }))],
  },
  {
    id: 'rounds',
    label: 'Zeitrunden',
    default: '2',
    choices: [
      { value: '2', label: '2 (je Team eine)' },
      { value: '4', label: '4' },
      { value: '6', label: '6' },
    ],
    when: { timeRound: ['30', '60', '90', '120'] },
  },
  teamOption(),
  // Eigener Lernstoff (#795): Begriffe, mit Tabuwörtern als Sperrwort-Vorschlägen; ohne Tabuwörter wird nur erklärt.
  learnOptionSpec(['term'], DUEL_LEARN_MIN),
  // Schnelleingabe (#2346): eigene Begriffe.
  ownWordsOptionSpec({ min: DUEL_LEARN_MIN, label: 'Eigene Begriffe', hint: `Ein Begriff je Zeile, mindestens ${DUEL_LEARN_MIN}.` }),
];

/** Die Rundenuhr der Zeitrunde; ein neuer Begriff stellt sie nicht neu. */
export const systemDelayMs = (state: DuelState): number => (state.time && state.phase === 'explain' ? state.time.seconds * 1000 : 0);
export const systemTimerKey = (state: DuelState): string => `${state.phase}:${state.turnIndex}`;

export const timePresets: TimePresets = {
  relaxed: { kind: 'none' },
  normal: { kind: 'perMove', moveMs: 45_000, bankMs: 45_000 },
  fast: { kind: 'perMove', moveMs: 25_000, bankMs: 20_000 },
};

/** In der Zeitrunde läuft nur die Rundenuhr, keine Zugzeit. */
export const timePresetsFor = (opts: Options): TimePresets => (opts.timeRound && opts.timeRound !== 'off' ? { relaxed: { kind: 'none' }, normal: { kind: 'none' }, fast: { kind: 'none' } } : timePresets);

export function packOf(state: DuelState): DuelPack {
  return state.ownPack ?? duelPack(state.packId);
}

export function termOf(state: DuelState, index: number | null): DuelTerm | undefined {
  return index === null ? undefined : packOf(state).terms[index];
}

export function setup(seats: number, opts: Options, seed: string): DuelState {
  const rng = Rng.fromSeed(seed, 'umschreibe-duell');
  const typed = parseOwnWords(opts[OWN_WORDS_OPTION_ID]);
  const typedPack: DuelPack | null = typed.length >= DUEL_LEARN_MIN ? { id: 'eigene', name: 'Eigene Begriffe', terms: typed.map((name) => ({ name, hints: [], clues: [] })) } : null;
  const decoded = typedPack ? null : decodeLearnOption(opts.lern, DUEL_LEARN_MIN);
  const own = decoded?.kind === 'term' ? duelPackFromLearn(decoded.items as TermItem[], decoded.name) : null;
  const ownUsable = own && own.pack.terms.length >= DUEL_LEARN_MIN ? own : null;
  const pack = typedPack ?? ownUsable?.pack ?? duelPack(opts.pack ?? 'alltag');
  const seconds = [30, 60, 90, 120].find((n) => String(n) === opts.timeRound);
  const rounds = [2, 4, 6].find((n) => String(n) === opts.rounds) ?? 2;
  const totalTurns = seconds ? rounds : Math.min(pack.terms.length, [8, 12, 20].includes(Number(opts.turns)) ? Number(opts.turns) : 12);
  const ids = pack.terms.map((_, i) => i);
  // Zeitrunde: je Runde ein frisch gemischter Stapel.
  const deck = seconds ? Array.from({ length: rounds }, () => rng.shuffle(ids)).flat() : rng.shuffle(ids).slice(0, totalTurns);
  const teams = teamsFromOptions(opts, seats, 2, 2);
  const team = rng.int(2);
  const state: DuelState = {
    seats,
    teams,
    packId: pack.id,
    mode: opts.mode === 'speak' ? 'speak' : 'write',
    totalTurns,
    turnIndex: 0,
    deck,
    term: deck[0]!,
    team,
    explainer: teamMembers(teams, team)[0]!,
    rotation: [0, 0],
    phase: 'block',
    proposals: Array.from({ length: seats }, () => null),
    blocked: [],
    clues: [],
    guesses: [],
    passed: [],
    scores: [0, 0],
    lastTurn: null,
    ...(ownUsable ? { ownPack: ownUsable.pack, rows: ownUsable.rows, learned: [] } : {}),
    ...(typedPack ? { ownPack: typedPack, ownList: true as const } : {}),
    ...(seconds ? { time: { seconds, pos: 0, log: [] }, phase: 'ready' as const } : {}),
  };
  return { ...state, rotation: state.rotation.map((r, t) => (t === team ? 1 : r)) };
}

/** Wer im anderen Team sitzt (legt Sperrwörter fest, drückt „Gesagt!“). */
export function blockers(state: DuelState): SeatId[] {
  return teamMembers(state.teams, 1 - state.team);
}

/** Wer im erklärenden Team rät. */
export function guessers(state: DuelState): SeatId[] {
  return teamMembers(state.teams, state.team).filter((s) => s !== state.explainer);
}

function guessesBy(state: DuelState, seat: SeatId): number {
  return state.guesses.filter((g) => g.seat === seat).length;
}

/** Darf dieser Ratende gerade raten? Höchstens zwei Versuche je Hinweis. */
function mayGuess(state: DuelState, seat: SeatId): boolean {
  return state.clues.length > 0 && !state.passed.includes(seat) && guessesBy(state, seat) < state.clues.length * GUESSES_PER_CLUE;
}

export function currentPlayers(state: DuelState): Actor[] {
  if (state.phase === 'block') return blockers(state).filter((s) => state.proposals[s] === null);
  if (state.phase === 'ready') return [state.explainer];
  if (state.phase !== 'explain') return [];
  const clock: Actor[] = state.time ? ['system'] : [];
  if (state.mode === 'speak') return [state.explainer, ...clock];
  return [state.explainer, ...guessers(state).filter((s) => mayGuess(state, s)), ...clock];
}

/** Wörter, die beim Erklären tabu sind: der Begriff, seine anderen Namen und die Sperrwörter. */
export function forbiddenWords(state: DuelState): string[] {
  const term = termOf(state, state.term);
  return term ? [term.name, ...(term.aliases ?? []), ...state.blocked] : state.blocked;
}

/** Problem eines Hinweises – oder null, wenn er erlaubt ist. */
export function clueProblem(state: DuelState, text: string): string | null {
  if (cleanEntry(text, MAX_CLUE_LENGTH) !== text) return 'Dieser Hinweis geht so nicht.';
  const hit = forbiddenWordIn(text, forbiddenWords(state));
  if (hit) return `„${hit}“ ist gesperrt.`;
  if (state.clues.some((c) => sameWord(c, text))) return 'Diesen Hinweis gab es schon.';
  return null;
}

function validProposal(state: DuelState, words: unknown): words is string[] {
  if (!Array.isArray(words) || words.length > MAX_BLOCKED) return false;
  const term = termOf(state, state.term);
  return words.every(
    (w, i) =>
      typeof w === 'string' &&
      cleanEntry(w) === w &&
      !w.includes(' ') &&
      !words.slice(0, i).some((v) => sameWord(v as string, w)) &&
      !(term && sameWord(w, term.name)),
  );
}

export function isLegal(state: DuelState, actor: Actor, move: DuelMove): boolean {
  if (!move || typeof move !== 'object') return false;
  if (actor === 'system') return move.type === 'timeUp' && state.time !== undefined && state.phase === 'explain';
  if (typeof actor !== 'number') return false;
  if (state.phase === 'ready') return move.type === 'start' && actor === state.explainer;
  if (state.phase === 'block') {
    return move.type === 'block' && blockers(state).includes(actor) && state.proposals[actor] === null && validProposal(state, move.words);
  }
  if (state.phase !== 'explain') return false;
  const isExplainer = actor === state.explainer;
  switch (move.type) {
    case 'skip':
      return isExplainer;
    case 'clue':
      return isExplainer && state.mode === 'write' && state.clues.length < MAX_CLUES && typeof move.text === 'string' && clueProblem(state, move.text) === null;
    case 'guess':
      return state.mode === 'write' && guessers(state).includes(actor) && mayGuess(state, actor) && typeof move.text === 'string' && cleanEntry(move.text) === move.text;
    case 'pass':
      return state.mode === 'write' && guessers(state).includes(actor) && !state.passed.includes(actor);
    case 'correct':
      return isExplainer && state.mode === 'speak';
    case 'buzz':
      return state.mode === 'speak' && (isExplainer || blockers(state).includes(actor));
    default:
      return false;
  }
}

export function legalMoves(state: DuelState, actor: Actor): DuelMove[] {
  if (actor === 'system') return state.time && state.phase === 'explain' ? [{ type: 'timeUp' }] : [];
  if (state.phase === 'ready') return actor === state.explainer ? [{ type: 'start' }] : [];
  const term = termOf(state, state.term);
  if (state.phase === 'block') {
    if (!blockers(state).includes(actor) || state.proposals[actor] !== null) return [];
    const hints = (term?.hints ?? []).filter((h) => !h.includes(' ') && !(term && sameWord(h, term.name)));
    // Eigene Begriffe haben keine Merkwörter: Dann gibt es nur das leere Beispiel.
    const blocks: { type: 'block'; words: string[] }[] = [...(hints.length ? [{ type: 'block' as const, words: hints.slice(0, MAX_BLOCKED) }] : []), { type: 'block', words: [] }];
    return blocks.filter((m) => validProposal(state, m.words));
  }
  if (state.phase !== 'explain') return [];
  const moves: DuelMove[] = [];
  if (actor === state.explainer) {
    if (state.mode === 'speak') return [{ type: 'correct' }, { type: 'buzz' }, { type: 'skip' }];
    const clue = term?.clues.find((c) => isLegal(state, actor, { type: 'clue', text: c }));
    if (clue) moves.push({ type: 'clue', text: clue });
    moves.push({ type: 'skip' });
    return moves;
  }
  if (state.mode === 'write' && guessers(state).includes(actor)) {
    if (mayGuess(state, actor)) {
      // Ein Beispiel; nie der gesuchte Begriff, denn die erlaubten Züge gehen an die Ratenden.
      // Von eingetippten Begriffen nur ein schon gespielter.
      const played = state.ownList ? new Set(state.deck.slice(0, playedCount(state))) : null;
      const other = packOf(state).terms.find((t, i) => i !== state.term && (!played || played.has(i)));
      if (other && cleanEntry(other.name) === other.name) moves.push({ type: 'guess', text: other.name });
    }
    if (!state.passed.includes(actor)) moves.push({ type: 'pass' });
  }
  return moves;
}

function pointsFor(clues: number): number {
  return clues <= 2 ? 3 : clues <= 4 ? 2 : 1;
}

/** Zustand für den nächsten Begriff: ohne Hinweise, Vorschläge und Tipps des letzten. */
const freshTerm = (state: DuelState): Pick<DuelState, 'proposals' | 'blocked' | 'clues' | 'guesses' | 'passed'> => ({
  proposals: Array.from({ length: state.seats }, () => null),
  blocked: [],
  clues: [],
  guesses: [],
  passed: [],
});

/** Zeitrunde: feste Sperrwörter aus den Merkwörtern des Begriffs (eigene Begriffe haben keine). */
function fixedBlocked(state: DuelState, index: number): string[] {
  const term = termOf(state, index);
  return (term?.hints ?? []).filter((h) => !h.includes(' ') && !(term && sameWord(h, term.name))).slice(0, MAX_BLOCKED);
}

/** Zeitrunde: nächster Begriff derselben Runde oder, wenn die Zeit um oder der Stapel leer ist, die nächste Runde. */
function nextInRound(state: DuelState, outcome: RoundLogEntry['outcome'], scoringTeam: number, guessedBy: SeatId | null, timeUp: boolean, events: GameEvent[]): DuelState {
  const time = state.time!;
  const term = termOf(state, state.term);
  const points = outcome === 'guessed' || outcome === 'buzzed' ? 1 : 0;
  const log = [...time.log, { term: term?.name ?? '', team: state.team, round: state.turnIndex, outcome }];
  const scores = state.scores.map((s, t) => (t === scoringTeam ? s + points : s));
  const lastTurn: TurnSummary | null = outcome === 'open' ? state.lastTurn : { term: term?.name ?? '', team: state.team, explainer: state.explainer, blocked: state.blocked, outcome, points, guessedBy };
  events.push({ type: outcome === 'open' ? 'timeUp' : outcome, team: scoringTeam, points, term: term?.name ?? '' });
  const row = state.term !== null ? state.rows?.[state.term] : undefined;
  const learned = row && state.learned && outcome !== 'open' ? { learned: [...state.learned, { row, team: state.team, guessed: outcome === 'guessed' }] } : {};
  const pos = time.pos + 1;
  const perRound = packOf(state).terms.length;
  if (!timeUp && pos < (state.turnIndex + 1) * perRound) {
    const index = state.deck[pos]!;
    return { ...state, ...learned, ...freshTerm(state), scores, lastTurn, time: { ...time, pos, log }, term: index, blocked: fixedBlocked(state, index) };
  }
  const turnIndex = state.turnIndex + 1;
  const after = { ...state, ...learned, ...freshTerm(state), scores, lastTurn, turnIndex };
  if (turnIndex >= state.totalTurns) {
    events.push({ type: 'gameOver' });
    return { ...after, time: { ...time, pos, log }, phase: 'done', term: null };
  }
  const team = 1 - state.team;
  const members = teamMembers(state.teams, team);
  const explainer = members[state.rotation[team]! % members.length]!;
  events.push({ type: 'nextTerm', team, explainer });
  const start = turnIndex * perRound;
  return { ...after, time: { ...time, pos: start, log }, team, explainer, rotation: state.rotation.map((r, t) => (t === team ? r + 1 : r)), phase: 'ready', term: state.deck[start]! };
}

function endTurn(state: DuelState, outcome: TurnSummary['outcome'], points: number, scoringTeam: number, guessedBy: SeatId | null, events: GameEvent[]): DuelState {
  if (state.time) return nextInRound(state, outcome, scoringTeam, guessedBy, false, events);
  const term = termOf(state, state.term);
  const lastTurn: TurnSummary = { term: term?.name ?? '', team: state.team, explainer: state.explainer, blocked: state.blocked, outcome, points, guessedBy };
  const scores = state.scores.map((s, t) => (t === scoringTeam ? s + points : s));
  events.push({ type: outcome, team: scoringTeam, points, term: lastTurn.term });
  const row = state.term !== null ? state.rows?.[state.term] : undefined;
  if (row && state.learned) state = { ...state, learned: [...state.learned, { row, team: state.team, guessed: outcome === 'guessed' }] };
  const turnIndex = state.turnIndex + 1;
  if (turnIndex >= state.totalTurns) {
    events.push({ type: 'gameOver' });
    return { ...state, scores, lastTurn, turnIndex, phase: 'done' };
  }
  const team = 1 - state.team;
  const members = teamMembers(state.teams, team);
  const explainer = members[state.rotation[team]! % members.length]!;
  events.push({ type: 'nextTerm', team, explainer });
  return {
    ...state,
    scores,
    lastTurn,
    turnIndex,
    term: state.deck[turnIndex]!,
    team,
    explainer,
    rotation: state.rotation.map((r, t) => (t === team ? r + 1 : r)),
    phase: 'block',
    proposals: Array.from({ length: state.seats }, () => null),
    blocked: [],
    clues: [],
    guesses: [],
    passed: [],
  };
}

export function applyMove(state: DuelState, actor: Actor, move: DuelMove): MoveResult<DuelState> {
  if (!isLegal(state, actor, move)) throw new Error('Unerlaubter Zug in „Verboten!“.');
  const seat = actor as SeatId;
  const events: GameEvent[] = [];
  const team = state.team;

  switch (move.type) {
    case 'start':
      events.push({ type: 'roundStarted', team });
      return { state: { ...state, phase: 'explain', blocked: fixedBlocked(state, state.term!) }, events };
    case 'timeUp':
      return { state: nextInRound(state, 'open', team, null, true, events), events };
    case 'block': {
      const proposals = state.proposals.map((p, s) => (s === seat ? move.words : p));
      let next: DuelState = { ...state, proposals };
      events.push({ type: 'proposed', seat });
      if (blockers(next).every((s) => proposals[s] !== null)) {
        const ranked = rankProposals(blockers(next).map((s) => proposals[s]!));
        next = { ...next, phase: 'explain', blocked: ranked.slice(0, MAX_BLOCKED).map((r) => r.word) };
        events.push({ type: 'blocked', count: next.blocked.length });
      }
      return { state: next, events };
    }
    case 'clue':
      events.push({ type: 'clue', seat });
      return { state: { ...state, clues: [...state.clues, move.text] }, events };
    case 'guess': {
      const term = termOf(state, state.term)!;
      const correct = findWord(move.text, [term.name, ...(term.aliases ?? [])]) !== null;
      const next: DuelState = { ...state, guesses: [...state.guesses, { seat, text: move.text, correct }] };
      if (correct) return { state: endTurn(next, 'guessed', pointsFor(state.clues.length), team, seat, events), events };
      events.push({ type: 'wrongGuess', seat });
      return { state: settle(next, events), events };
    }
    case 'pass':
      return { state: settle({ ...state, passed: [...state.passed, seat] }, events), events };
    case 'skip':
      return { state: endTurn(state, 'skipped', 0, team, null, events), events };
    case 'correct':
      return { state: endTurn(state, 'guessed', 2, team, null, events), events };
    case 'buzz':
      return { state: endTurn(state, 'buzzed', 1, 1 - team, null, events), events };
  }
}

/** Kann niemand mehr raten und gibt es keine Hinweise mehr, ist der Begriff verloren. */
function settle(state: DuelState, events: GameEvent[]): DuelState {
  const stuck = state.clues.length >= MAX_CLUES && guessers(state).every((s) => !mayGuess(state, s));
  const allPassed = guessers(state).every((s) => state.passed.includes(s));
  return stuck || allPassed ? endTurn(state, 'skipped', 0, state.team, null, events) : state;
}

export function result(state: DuelState): Result | null {
  if (state.phase !== 'done') return null;
  const [a, b] = state.scores as [number, number];
  if (a === b) return { kind: 'draw' };
  const winner = a > b ? 0 : 1;
  return { kind: 'win', winners: teamMembers(state.teams, winner) };
}

/** Sieht dieser Platz den aktuellen Begriff? Wer erklärt und das andere Team – nicht die Ratenden, nicht Zuschauer (Tafel). */
export function seesTerm(state: DuelState, viewer: SeatId | 'spectator'): boolean {
  if (state.phase === 'done') return true;
  if (viewer === 'spectator') return false;
  return viewer === state.explainer || state.teams[viewer] !== state.team;
}

/** Stelle im Stapel bis zu den schon gespielten Begriffen. */
const playedCount = (state: DuelState): number => (state.time ? state.time.pos : state.turnIndex);

/** Eigene Begriffe: In der Sicht stehen nur die gespielten und der sichtbare, der Rest als Platzhalter. */
function visiblePack(state: DuelState, sees: boolean): DuelPack {
  const shown = new Set(state.deck.slice(0, playedCount(state)));
  if (sees && state.term !== null) shown.add(state.term);
  return { ...state.ownPack!, terms: state.ownPack!.terms.map((t, i) => (shown.has(i) ? t : { name: '?', hints: [], clues: [] })) };
}

export function playerView(state: DuelState, viewer: SeatId | 'spectator'): DuelState {
  const sees = seesTerm(state, viewer);
  return {
    ...state,
    ...(state.ownList ? { ownPack: visiblePack(state, sees) } : {}),
    deck: state.deck.slice(0, playedCount(state)),
    term: sees ? state.term : null,
    blocked: sees ? state.blocked : [],
    proposals: state.proposals.map((p, s) => (p === null || s === viewer ? p : [])),
  };
}

export function sampleHidden(view: DuelState, _seat: SeatId, rng: Rng): DuelState {
  const pack = packOf(view);
  const used = new Set(view.deck);
  if (view.term !== null) used.add(view.term);
  const rest = rng.shuffle(pack.terms.map((_, i) => i).filter((i) => !used.has(i)));
  const term = view.term ?? rest.shift() ?? 0;
  if (view.time) {
    const length = view.totalTurns * pack.terms.length;
    const filler = Array.from({ length: Math.max(0, length - view.deck.length - 1) }, (_, i) => i % pack.terms.length);
    return { ...view, term, deck: [...view.deck, term, ...filler] };
  }
  const future = rest.slice(0, Math.max(0, view.totalTurns - view.turnIndex - 1));
  return { ...view, term, deck: [...view.deck, term, ...future] };
}

/** Für den Karteikasten (#795): Begriffe, die das eigene Team erklärt hat – erraten zählt als Gut, sonst Schwer. */
export function learningReport(state: DuelState, seat: SeatId): { row: string; sure: boolean }[] {
  const team = state.teams[seat];
  return (state.learned ?? []).filter((l) => l.team === team).map((l) => ({ row: l.row, sure: l.guessed }));
}

export function timeoutMove(state: DuelState, seat: SeatId): DuelMove {
  if (state.phase === 'ready') return { type: 'start' };
  if (state.phase === 'block') return { type: 'block', words: [] };
  if (seat === state.explainer) return { type: 'skip' };
  return { type: 'pass' };
}
