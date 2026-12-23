/*
 * Der große Preis: eine Tafel aus Kategorien und Punktwerten. Platz 0 ist die Leitung; nur sie handelt, nur ihre Sicht enthält
 * Lösungen, ungeöffnete Fragen und Joker. Weitere Plätze gehören reihum zu den Teams (`seatTeams`) und sehen nur, was alle sehen.
 *
 * Ablauf: Feld wählen → Frage → Lösung → Punkte vergeben (kein Team, eines oder mehrere zu gleichen Teilen) → nächstes Team.
 * Joker-Felder haben keine Frage; das Team an der Reihe bekommt die Punkte.
 */
import {
  canonicalJson,
  learnOptionSpec,
  Rng,
  type Actor,
  type GameEvent,
  type MoveResult,
  type Options,
  type OptionSpec,
  type Result,
  type SeatId,
} from '@brett-und-blatt/engine';
import { meta } from './meta';
import { buildColumns, LEARN_MIN, questionSource, VALUES, type PrizeQuestion } from './questions';

export const LEADER: SeatId = 0;
export const ADJUST_STEP = 10;
export const TEAM_NAMES = ['Team Rot', 'Team Blau', 'Team Grün', 'Team Gelb'] as const;
export const TEAM_SYMBOLS = ['🔴', '🔵', '🟢', '🟨'] as const;
export const teamName = (team: number): string => TEAM_NAMES[team] ?? `Team ${team + 1}`;

export interface Cell {
  value: number;
  done: boolean;
  /** In Sichten ohne Leitung bis zum Öffnen falsch. */
  joker: boolean;
  /** In Sichten ohne Leitung nur beim offenen Feld, die Lösung erst nach dem Aufdecken. */
  question: PrizeQuestion | null;
  /** Teams, die für dieses Feld Punkte bekommen haben. */
  awarded: number[];
}

export interface Category {
  name: string;
  cells: Cell[];
}

export type PrizePhase = 'board' | 'question' | 'joker' | 'solution' | 'finished';

export interface PrizeState {
  seats: number;
  teamCount: number;
  /** Team je Platz; die Leitung hat keines. */
  seatTeams: (number | null)[];
  categories: Category[];
  scores: number[];
  /** Team an der Reihe. */
  turn: number;
  open: { column: number; row: number } | null;
  phase: PrizePhase;
}

export type PrizeMove =
  | { type: 'pick'; column: number; row: number }
  | { type: 'reveal' }
  | { type: 'award'; teams: number[] }
  | { type: 'cancel' }
  | { type: 'adjust'; team: number; delta: number }
  | { type: 'turn'; team: number }
  | { type: 'finish' };

export const options: OptionSpec[] = [
  {
    id: 'teamCount',
    label: 'Teams',
    choices: [2, 3, 4].map((n) => ({ value: String(n), label: `${n} Teams` })),
    default: '2',
  },
  {
    id: 'columns',
    label: 'Kategorien',
    description: 'So viele Spalten hat die Tafel höchstens. Sie hat weniger, wenn der Stoff nicht reicht.',
    choices: [3, 4, 5, 6].map((n) => ({ value: String(n), label: String(n) })),
    default: '5',
  },
  {
    id: 'joker',
    label: 'Joker-Felder',
    description: 'Ohne Frage: Das Team an der Reihe bekommt die Punkte. Höchstens eines je Kategorie.',
    choices: [0, 1, 2, 3].map((n) => ({ value: String(n), label: n === 0 ? 'Keine' : String(n) })),
    default: '2',
  },
  learnOptionSpec(['choice'], LEARN_MIN),
];

const range = (n: number): number[] => Array.from({ length: n }, (_, i) => i);

export function setup(seats: number, opts: Options, seed: string): PrizeState {
  const rng = Rng.fromSeed(seed, meta.id);
  const teamCount = Math.min(4, Math.max(2, Number(opts.teamCount ?? 2) || 2));
  const columns = buildColumns(questionSource(opts.lern), Math.min(6, Math.max(3, Number(opts.columns ?? 5) || 5)), rng);
  const categories: Category[] = columns.map((column) => ({
    name: column.name,
    cells: column.questions.map((question, row) => ({ value: VALUES[row]!, done: false, joker: false, question, awarded: [] })),
  }));
  const jokers = Math.min(categories.length, Math.max(0, Number(opts.joker ?? 2) || 0));
  for (const column of rng.shuffle(range(categories.length)).slice(0, jokers)) {
    const cell = categories[column]!.cells[rng.int(categories[column]!.cells.length)]!;
    cell.joker = true;
    cell.question = null;
  }
  return {
    seats,
    teamCount,
    seatTeams: range(seats).map((seat) => (seat === LEADER ? null : (seat - 1) % teamCount)),
    categories,
    scores: new Array<number>(teamCount).fill(0),
    turn: 0,
    open: null,
    phase: 'board',
  };
}

export const currentPlayers = (state: PrizeState): Actor[] => (state.phase === 'finished' ? [] : [LEADER]);

export const openCell = (state: Pick<PrizeState, 'categories' | 'open'>): Cell | null => (state.open ? state.categories[state.open.column]!.cells[state.open.row]! : null);

/** Alle Auswahlen von Teams, die leere zuerst. */
const teamSets = (count: number): number[][] => range(1 << count).map((mask) => range(count).filter((t) => mask & (1 << t)));

/** Punkte je Team beim Teilen, gerundet. */
export const share = (value: number, teams: number): number => (teams > 0 ? Math.round(value / teams) : 0);

export function legalMoves(state: PrizeState, actor: Actor): PrizeMove[] {
  if (actor !== LEADER || state.phase === 'finished') return [];
  const finish: PrizeMove = { type: 'finish' };
  switch (state.phase) {
    case 'board':
      return [
        ...state.categories.flatMap((category, column) => category.cells.flatMap((cell, row): PrizeMove[] => (cell.done ? [] : [{ type: 'pick', column, row }]))),
        ...range(state.teamCount).flatMap((team): PrizeMove[] => [
          { type: 'adjust', team, delta: ADJUST_STEP },
          { type: 'adjust', team, delta: -ADJUST_STEP },
        ]),
        ...range(state.teamCount).flatMap((team): PrizeMove[] => (team === state.turn ? [] : [{ type: 'turn', team }])),
        finish,
      ];
    case 'question':
      return [{ type: 'reveal' }, { type: 'cancel' }, finish];
    case 'joker':
      return [{ type: 'award', teams: [state.turn] }, { type: 'cancel' }, finish];
    case 'solution':
      return [...teamSets(state.teamCount).map((teams): PrizeMove => ({ type: 'award', teams })), { type: 'cancel' }, finish];
  }
}

export function applyMove(state: PrizeState, actor: Actor, move: PrizeMove): MoveResult<PrizeState> {
  const text = canonicalJson(move);
  if (!legalMoves(state, actor).some((m) => canonicalJson(m) === text)) throw new Error('Unerlaubter Zug.');
  const events: GameEvent[] = [];
  switch (move.type) {
    case 'pick': {
      const joker = state.categories[move.column]!.cells[move.row]!.joker;
      events.push({ type: joker ? 'joker' : 'picked' });
      return { state: { ...state, open: { column: move.column, row: move.row }, phase: joker ? 'joker' : 'question' }, events };
    }
    case 'reveal':
      events.push({ type: 'revealed' });
      return { state: { ...state, phase: 'solution' }, events };
    case 'cancel':
      events.push({ type: 'cancelled' });
      return { state: { ...state, open: null, phase: 'board' }, events };
    case 'adjust': {
      events.push({ type: 'adjusted' });
      return { state: { ...state, scores: state.scores.map((s, t) => (t === move.team ? s + move.delta : s)) }, events };
    }
    case 'turn':
      events.push({ type: 'turnSet' });
      return { state: { ...state, turn: move.team }, events };
    case 'finish':
      events.push({ type: 'gameOver' });
      return { state: { ...state, open: null, phase: 'finished' }, events };
    case 'award': {
      const { column, row } = state.open!;
      const points = share(openCell(state)!.value, move.teams.length);
      const categories = state.categories.map((category, c) =>
        c !== column ? category : { ...category, cells: category.cells.map((cell, r) => (r !== row ? cell : { ...cell, done: true, awarded: [...move.teams] })) },
      );
      const over = categories.every((category) => category.cells.every((cell) => cell.done));
      events.push({ type: 'awarded', ok: move.teams.length > 0 });
      if (over) events.push({ type: 'gameOver' });
      return {
        state: {
          ...state,
          categories,
          scores: state.scores.map((s, t) => (move.teams.includes(t) ? s + points : s)),
          turn: (state.turn + 1) % state.teamCount,
          open: null,
          phase: over ? 'finished' : 'board',
        },
        events,
      };
    }
  }
}

export function playerView(state: PrizeState, seat: SeatId | 'spectator'): PrizeState {
  if (seat === LEADER) return state;
  return {
    ...state,
    categories: state.categories.map((category, c) => ({
      ...category,
      cells: category.cells.map((cell, r) => {
        const open = state.open?.column === c && state.open.row === r;
        if (!open) return { ...cell, joker: false, question: null };
        if (!cell.question || state.phase === 'solution') return cell;
        const { id, question, image } = cell.question;
        return { ...cell, question: { id, question, answer: '', ...(image ? { image } : {}) } };
      }),
    })),
  };
}

/** Für Bots anderer Plätze (sie ziehen nie): ein Stand, dessen Sicht wieder diese ist. */
export function sampleHidden(view: PrizeState): PrizeState {
  return structuredClone(view);
}

/** Die Teams mit den meisten Punkten (alle bei Gleichstand). */
export function leadingTeams(state: Pick<PrizeState, 'scores'>): number[] {
  const best = Math.max(...state.scores);
  return state.scores.flatMap((score, team) => (score === best ? [team] : []));
}

export function result(state: PrizeState): Result | null {
  if (state.phase !== 'finished') return null;
  const top = leadingTeams(state);
  const winners = state.seatTeams.flatMap((team, seat) => (team !== null && top.includes(team) ? [seat] : []));
  const reason = `${top.map(teamName).join(' und ')}: ${state.scores[top[0]!]} Punkte`;
  // Ohne Mitspieler-Plätze gewinnt kein Platz: Die Leitung soll weder Sieg noch Niederlage gutgeschrieben bekommen.
  return winners.length === 0 || top.length === state.teamCount ? { kind: 'draw', reason } : { kind: 'win', winners, reason };
}

export function describeMove(view: PrizeState, move: PrizeMove): string {
  switch (move.type) {
    case 'pick': {
      const category = view.categories[move.column];
      return `${category?.name ?? `Spalte ${move.column + 1}`} für ${category?.cells[move.row]?.value ?? 0} Punkte öffnen`;
    }
    case 'reveal':
      return 'Lösung zeigen';
    case 'cancel':
      return 'Abbrechen, Feld bleibt offen';
    case 'award': {
      if (move.teams.length === 0) return 'Niemand bekommt Punkte';
      const points = share(openCell(view)?.value ?? 0, move.teams.length);
      return `${points} Punkte an ${move.teams.map(teamName).join(' und ')}${move.teams.length > 1 ? ' (je)' : ''}`;
    }
    case 'adjust':
      return `${teamName(move.team)}: ${move.delta > 0 ? '+' : '−'}${Math.abs(move.delta)} Punkte`;
    case 'turn':
      return `${teamName(move.team)} ist an der Reihe`;
    case 'finish':
      return 'Spiel beenden';
  }
}
