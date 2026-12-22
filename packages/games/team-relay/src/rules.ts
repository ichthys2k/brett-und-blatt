/*
 * Teamstaffel (#1367): Die Klasse wird beim Start zufällig in Gruppen zu drei oder vier Plätzen geteilt. Jede
 * Gruppe läuft für sich durch dieselben Fragen (in eigener Reihenfolge). Die Frage sieht die Gruppe ganz, die vier
 * Antworten aber sind auf die Plätze verteilt: Jeder sieht nur seine ein oder zwei. Wer die richtige hat, wählt sie.
 * Richtig verlängert die Serie der Gruppe, falsch setzt sie auf null. Zuerst am Ziel gewinnt.
 *
 * Es gibt keine Uhr: Jede Gruppe geht in ihrem Tempo weiter (ein Mitglied tippt „Weiter“), also gibt es auch keine
 * Systemzüge. Die Fragen stehen nur im Spielstand; die Sicht zeigt je Platz nur die laufende Frage der eigenen Gruppe
 * mit den eigenen Antworten.
 */
import {
  decodeLearnOption,
  learnOptionSpec,
  randomGroups,
  Rng,
  stemFromChoice,
  type Actor,
  type BotDefinition,
  type ChoiceItem,
  type GameEvent,
  type GameModule,
  type MoveResult,
  type Options,
  type OptionSpec,
  type PrepareContext,
  type Result,
  type SeatId,
} from '@brett-und-blatt/engine';
import { hasQuestionCatalog, prepare as prepareCatalog, questionCatalog } from '@brett-und-blatt/game-knowledge-wheel';
import { meta } from './meta';

export const RELAY_LEARN_MIN = 12;
/** Größte Gruppe; kleinere entstehen beim Verteilen. */
export const RELAY_GROUP_MAX = 4;
const DEFAULT_GOAL = 12;
const DEFAULT_COUNT = 30;

export interface RelayQuestion {
  id: string;
  text: string;
  /** Vier Antworten; in der Sicht nur die eigenen (sonst null), bei der Auflösung alle. */
  options: (string | null)[];
  /** Index der richtigen Antwort; in der Sicht -1, bis die Gruppe geantwortet hat. */
  correct: number;
  info: string;
  /** Emoji, Bilddatei oder Zeichnung (`figur:…`) zur Frage (#2216). */
  image?: string;
  /** Karteikarte bei eigenem Lernstoff (#793). */
  row?: string;
}

export interface RelayGroup {
  members: SeatId[];
  /** Reihenfolge der Fragen (Index in `pool`) – ohne die Fragen selbst verrät sie nichts. */
  order: number[];
  /** Nummer der laufenden Frage ab 0. */
  step: number;
  phase: 'ask' | 'feedback' | 'done';
  streak: number;
  best: number;
  right: number;
  wrong: number;
  /** Die Antwort der Gruppe auf die laufende Frage (in der Auflösung). */
  pick: { seat: SeatId; option: number; ok: boolean } | null;
}

export interface RelayState {
  seats: number;
  /** Zielserie: so viele richtige in Folge gewinnen. */
  goal: number;
  /** Quelle der Antwortverteilung; in der Sicht leer. */
  seed: string;
  /** Alle Fragen; in der Sicht nur die laufende der eigenen Gruppe, sonst null. */
  pool: (RelayQuestion | null)[];
  groupOf: number[];
  groups: RelayGroup[];
  /** Je Platz die Nummern der Antworten, die er für die laufende Frage hält; in der Sicht nur die eigenen. */
  deal: (number[] | null)[];
  winner: number | null;
  over: boolean;
  /** Eigener Lernstoff: je beantwortete Frage die Karteikarte, die Plätze der Gruppe und ob sie saß. */
  learned?: { row: string; seats: SeatId[]; sure: boolean }[];
}

export type RelayMove = { type: 'pick'; option: number } | { type: 'next' };

// ---------------------------------------------------------------- Fragen

/** Wandelt Lernstoff der Art `choice` in Fragen mit vier verschiedenen Antworten um. */
export function relayQuestionsFromLearn(items: readonly ChoiceItem[], rng: Rng): RelayQuestion[] {
  const out: RelayQuestion[] = [];
  for (const item of items) {
    const answers = [item.correct, ...item.wrong.slice(0, 3)].map((a) => a.trim());
    const stem = stemFromChoice(item);
    if ((!stem.question.trim() && !stem.image) || answers.length !== 4 || answers.some((a) => !a) || new Set(answers).size !== 4) continue;
    out.push(makeQuestion(stem.id, stem.question.trim(), answers, stem.info ?? '', rng, stem.id, stem.image));
  }
  return out;
}

function makeQuestion(id: string, text: string, answers: string[], info: string, rng: Rng, row?: string, image?: string): RelayQuestion {
  const order = rng.shuffle([0, 1, 2, 3]);
  return { id, text, options: order.map((i) => answers[i]!), correct: order.indexOf(0), info, ...(row ? { row } : {}), ...(image ? { image } : {}) };
}

function pickPool(options: Options, rng: Rng): RelayQuestion[] {
  const count = Math.max(RELAY_LEARN_MIN, Number(options.count ?? DEFAULT_COUNT) || DEFAULT_COUNT);
  const decoded = decodeLearnOption(options.lern, RELAY_LEARN_MIN);
  if (decoded?.kind === 'choice') {
    const own = relayQuestionsFromLearn(decoded.items as ChoiceItem[], rng);
    if (own.length >= RELAY_LEARN_MIN) return rng.shuffle(own).slice(0, count);
  }
  if (!hasQuestionCatalog()) throw new Error('Teamstaffel: Fragenkatalog nicht geladen');
  const fromCatalog = questionCatalog().flatMap((q) => {
    const answers = q.options.map((a) => a.trim());
    return new Set(answers).size === 4 ? [makeQuestion(`k${q.id}`, q.question, answers, q.info, rng, undefined, q.image)] : [];
  });
  return rng.shuffle(fromCatalog).slice(0, count);
}

// ---------------------------------------------------------------- Verteilen

/** Verteilt die vier Antworten reihum auf die Mitglieder (bei drei bekommt eines zwei). */
export function dealAnswers(members: number, rng: Rng): number[][] {
  const hands: number[][] = Array.from({ length: members }, () => []);
  rng.shuffle([0, 1, 2, 3]).forEach((option, i) => hands[i % members]!.push(option));
  return hands.map((hand) => hand.sort((a, b) => a - b));
}

function dealGroup(state: Pick<RelayState, 'seed'>, group: RelayGroup, index: number, deal: (number[] | null)[]): void {
  const hands = dealAnswers(group.members.length, Rng.fromSeed(state.seed, `deal:${index}:${group.step}`));
  group.members.forEach((seat, i) => {
    deal[seat] = hands[i]!;
  });
}

// ---------------------------------------------------------------- Spielmodul

export const options: OptionSpec[] = [
  {
    id: 'goal',
    label: 'Zielserie',
    description: 'So viele richtige Antworten in Folge braucht eine Gruppe zum Sieg.',
    choices: [8, 12, 16].map((n) => ({ value: String(n), label: `${n} in Folge` })),
    default: String(DEFAULT_GOAL),
  },
  {
    id: 'count',
    label: 'Fragen je Gruppe',
    description: 'Erreicht keine Gruppe die Zielserie, gewinnt nach allen Fragen die beste Serie.',
    choices: [20, 30, 40].map((n) => ({ value: String(n), label: String(n) })),
    default: String(DEFAULT_COUNT),
  },
  learnOptionSpec(['choice'], RELAY_LEARN_MIN),
];

const current = (state: RelayState, group: RelayGroup): RelayQuestion | null => (group.phase === 'done' ? null : (state.pool[group.order[group.step]!] ?? null));

function setup(seats: number, opts: Options, seed: string): RelayState {
  const rng = Rng.fromSeed(seed, meta.id);
  const pool = pickPool(opts, rng);
  const groupOf = randomGroups(seats, RELAY_GROUP_MAX, () => rng.next());
  const count = Math.max(...groupOf) + 1;
  const base: RelayState = {
    seats,
    goal: Math.min(Number(opts.goal) || DEFAULT_GOAL, pool.length),
    seed,
    pool,
    groupOf,
    groups: Array.from({ length: count }, (_, g) => ({
      members: groupOf.flatMap((x, seat) => (x === g ? [seat] : [])),
      order: Rng.fromSeed(seed, `order:${g}`).shuffle(pool.map((_, i) => i)),
      step: 0,
      phase: 'ask' as const,
      streak: 0,
      best: 0,
      right: 0,
      wrong: 0,
      pick: null,
    })),
    deal: new Array(seats).fill(null),
    winner: null,
    over: false,
  };
  base.groups.forEach((group, g) => dealGroup(base, group, g, base.deal));
  return base;
}

function legalMoves(state: RelayState, actor: Actor): RelayMove[] {
  if (actor === 'system' || state.over) return [];
  const group = state.groups[state.groupOf[actor]!];
  if (!group) return [];
  if (group.phase === 'feedback') return [{ type: 'next' }];
  if (group.phase !== 'ask') return [];
  return (state.deal[actor] ?? []).map((option) => ({ type: 'pick' as const, option }));
}

function isLegal(state: RelayState, actor: Actor, move: RelayMove): boolean {
  if (!move || typeof move !== 'object') return false;
  if (move.type === 'next') return legalMoves(state, actor).some((m) => m.type === 'next');
  return move.type === 'pick' && legalMoves(state, actor).some((m) => m.type === 'pick' && m.option === move.option);
}

function allDone(state: RelayState): boolean {
  return state.groups.every((g) => g.phase === 'done');
}

function applyMove(state: RelayState, actor: Actor, move: RelayMove): MoveResult<RelayState> {
  if (!isLegal(state, actor, move)) throw new Error('Unerlaubter Zug.');
  const seat = actor as SeatId;
  const index = state.groupOf[seat]!;
  const next: RelayState = { ...state, groups: state.groups.map((g) => ({ ...g })), deal: [...state.deal], ...(state.learned ? { learned: [...state.learned] } : {}) };
  const group = next.groups[index]!;
  const events: GameEvent[] = [];
  if (move.type === 'pick') {
    const question = current(state, group)!;
    const ok = move.option === question.correct;
    group.pick = { seat, option: move.option, ok };
    group.phase = 'feedback';
    group.streak = ok ? group.streak + 1 : 0;
    group.best = Math.max(group.best, group.streak);
    if (ok) group.right++;
    else group.wrong++;
    events.push({ type: 'picked', seat, group: index, ok });
    if (question.row) next.learned = [...(next.learned ?? []), { row: question.row, seats: group.members, sure: ok }];
    if (ok && group.streak >= next.goal) {
      next.winner = index;
      next.over = true;
      events.push({ type: 'gameOver' });
    }
    return { state: next, events };
  }
  group.pick = null;
  group.step++;
  if (group.step >= group.order.length) {
    group.phase = 'done';
    group.members.forEach((m) => {
      next.deal[m] = null;
    });
    events.push({ type: 'groupDone', group: index });
    if (allDone(next)) {
      next.over = true;
      events.push({ type: 'gameOver' });
    }
  } else {
    group.phase = 'ask';
    dealGroup(next, group, index, next.deal);
    events.push({ type: 'nextQuestion', group: index });
  }
  return { state: next, events };
}

function playerView(state: RelayState, seat: SeatId | 'spectator'): RelayState {
  const mine = seat === 'spectator' ? undefined : state.groups[state.groupOf[seat]!];
  const group = mine;
  const cur = group && group.phase !== 'done' ? group.order[group.step]! : -1;
  const feedback = group?.phase === 'feedback';
  return {
    ...state,
    seed: '',
    pool: state.pool.map((q, i) =>
      q && i === cur
        ? { ...q, correct: feedback ? q.correct : -1, options: q.options.map((option, k) => (feedback || (seat !== 'spectator' && state.deal[seat]?.includes(k)) ? option : null)) }
        : null,
    ),
    deal: state.deal.map((hand, i) => (i === seat ? hand : null)),
  };
}

/** Wer gewinnt: die Gruppe, die zuerst die Zielserie erreicht hat, sonst die mit der besten Serie und den meisten richtigen. */
function winningGroups(state: RelayState): number[] {
  if (state.winner !== null) return [state.winner];
  const key = (g: RelayGroup) => g.best * 1000 + g.right;
  const top = Math.max(...state.groups.map(key));
  return state.groups.flatMap((g, i) => (key(g) === top ? [i] : []));
}

function result(state: RelayState): Result | null {
  if (!state.over) return null;
  return { kind: 'win', winners: winningGroups(state).flatMap((g) => state.groups[g]!.members).sort((a, b) => a - b) };
}

function describeMove(view: RelayState, move: RelayMove): string {
  if (move.type === 'next') return 'Weiter zur nächsten Frage';
  const text = view.pool.find((q) => q)?.options[move.option];
  return text ? `Antwort „${text}“ für die Gruppe geben` : `Antwort ${move.option + 1} für die Gruppe geben`;
}

/** Computerspieler wissen die Lösung nicht (sie steht nicht in ihrer Sicht): Sie raten nach langer Bedenkzeit. */
const relayBot: BotDefinition<RelayState, RelayMove> = {
  id: 'team-relay-bot',
  name: 'Ratefuchs',
  levels: ['easy', 'medium', 'hard'],
  chooseMove({ view, seat, rng }) {
    const group = view.groups[view.groupOf[seat]!];
    if (!group || group.phase === 'feedback') return { type: 'next' };
    const hand = view.deal[seat] ?? [0];
    return { type: 'pick', option: hand[rng.int(hand.length)]! };
  },
  delayMs: ({ move, rng }) => (move.type === 'next' ? 3000 + rng.next() * 4000 : 25_000 + rng.next() * 20_000),
};

export const gameModule: GameModule<RelayState, RelayMove> = {
  info: meta,
  options,
  timePresets: { relaxed: { kind: 'none' }, normal: { kind: 'none' }, fast: { kind: 'none' } },
  prepare: (context: PrepareContext) => prepareCatalog(context),
  setup,
  currentPlayers: (state) => (state.over ? [] : state.groupOf.map((_, seat) => seat).filter((seat) => legalMoves(state, seat).length > 0)),
  legalMoves,
  isLegal,
  applyMove,
  describeMove,
  playerView,
  sampleHidden: (view) => structuredClone(view),
  result,
  bots: [relayBot],
};

/** Für `GameUi.learning` (#793): je beantwortete Frage eigenen Stoffs, ob die Gruppe sie richtig hatte. */
export function relayLearningReport(state: RelayState, seat: SeatId): { row: string; sure: boolean }[] {
  return (state.learned ?? []).filter((e) => e.seats.includes(seat)).map(({ row, sure }) => ({ row, sure }));
}
