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
  answerModeOptions,
  answerTimeFactor,
  checkTyped,
  decodeLearnOption,
  describeLeadMove,
  isLeadMove,
  isTypedText,
  judgeMoves,
  leadAllowed,
  type LeadAnswer,
  type LeadHook,
  type LeadMove,
  type ReviewMark,
  learnOptionSpec,
  typedFieldsOf,
  typedQuestionFlags,
  typedSettingOf,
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
  type BotLevel,
  type TextTolerance,
  type TypedFields,
  itemsForAnswerMode,
} from '@brett-und-blatt/engine';
import { hasQuestionCatalog, prepare as prepareCatalog, questionCatalog } from '@brett-und-blatt/game-knowledge-wheel';
import { meta } from './meta';

export const RELAY_LEARN_MIN = 12;
/** Größte Gruppe; kleinere entstehen beim Verteilen. */
export const RELAY_GROUP_MAX = 4;
const DEFAULT_GOAL = 12;
const DEFAULT_COUNT = 30;

export interface RelayQuestion extends TypedFields {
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
  /** Nur in der Sicht beim Tippen: Hinweise für die Tastatur. */
  signs?: boolean;
  numeric?: boolean;
  words?: boolean;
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
  /**
   * Antworten tippen statt wählen (#2216): Je Frage sieht ein Mitglied (`writerOf`) nur die Eingabe, die anderen sehen die Frage
   * und lesen sie vor. Antworten zum Verteilen gibt es dann nicht.
   */
  typed?: boolean;
  textLevel?: TextTolerance;
  /** Eigener Lernstoff: je beantwortete Frage die Karteikarte, die Plätze der Gruppe und ob sie saß. */
  learned?: { row: string; seats: SeatId[]; sure: boolean }[];
  /** Leitung (#2346): je Gruppe der getippte Text und der Stand vor der Antwort. Nie in der Sicht. */
  judge?: ({ said: string; streak: number; best: number } | null)[];
  /** Für die Nachlese (#2346): je erledigte Frage Gruppe, Frage und Ausgang. Nie in der Sicht. */
  history?: { group: number; question: number; seats: SeatId[]; outcome: 'right' | 'wrong' | 'skipped' }[];
}

export type RelayMove =
  | { type: 'pick'; option: number }
  | { type: 'typed'; text: string }
  /** Bots beim Tippen (#2216): Sie kennen die Frage nicht; die Regeln würfeln. */
  | { type: 'quizBot'; level: BotLevel }
  | { type: 'next' }
  | Exclude<LeadMove, { type: 'extend' }>;

/** Wer beim Tippen die Antwort eingibt: reihum durch die Gruppe. */
export const writerOf = (group: Pick<RelayGroup, 'members' | 'step'>): SeatId => group.members[group.step % group.members.length]!;

/** So oft trifft ein Bot beim Tippen: wie beim Raten einer von vier Antworten. */
const BOT_TYPED_KNOWS = 0.25;

// ---------------------------------------------------------------- Fragen

/** Wandelt Lernstoff der Art `choice` in Fragen mit vier verschiedenen Antworten um. */
export function relayQuestionsFromLearn(items: readonly ChoiceItem[], rng: Rng, typed = false): RelayQuestion[] {
  const out: RelayQuestion[] = [];
  for (const item of itemsForAnswerMode(items, typed, RELAY_LEARN_MIN)) {
    const answers = [item.correct, ...item.wrong.slice(0, 3)].map((a) => a.trim());
    const stem = stemFromChoice(item);
    // Beim Tippen braucht es keine vier Antworten (z. B. „<“, „=“, „>“).
    if ((!stem.question.trim() && !stem.image) || (!typed && answers.length !== 4) || answers.some((a) => !a) || new Set(answers).size !== answers.length) continue;
    out.push(makeQuestion(stem.id, stem.question.trim(), answers, stem.info ?? '', rng, stem.id, stem.image, typed ? typedFieldsOf(stem) : {}));
  }
  return out;
}

function makeQuestion(id: string, text: string, answers: string[], info: string, rng: Rng, row?: string, image?: string, fields: TypedFields = {}): RelayQuestion {
  const order = rng.shuffle(answers.map((_, i) => i));
  return { id, text, options: order.map((i) => answers[i]!), correct: order.indexOf(0), info, ...(row ? { row } : {}), ...(image ? { image } : {}), ...fields };
}

function pickPool(options: Options, rng: Rng): RelayQuestion[] {
  const count = Math.max(RELAY_LEARN_MIN, Number(options.count ?? DEFAULT_COUNT) || DEFAULT_COUNT);
  const decoded = decodeLearnOption(options.lern, RELAY_LEARN_MIN);
  if (decoded?.kind === 'choice') {
    const own = relayQuestionsFromLearn(decoded.items as ChoiceItem[], rng, !!typedSettingOf(options).typed);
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
  ...answerModeOptions('Ein Mitglied tippt, die anderen lesen ihm die Frage vor.'),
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
    ...typedSettingOf(opts),
  };
  if (!base.typed) base.groups.forEach((group, g) => dealGroup(base, group, g, base.deal));
  return base;
}

function legalMoves(state: RelayState, actor: Actor): RelayMove[] {
  if (actor === 'system' || state.over) return [];
  const group = state.groups[state.groupOf[actor]!];
  if (!group) return [];
  if (group.phase === 'feedback') return [{ type: 'next' }];
  if (group.phase !== 'ask') return [];
  // Getippt: ein Beispielzug, erlaubt ist jeder kurze Text (isLegal).
  if (state.typed) return actor === writerOf(group) ? [{ type: 'typed', text: '?' }] : [];
  return (state.deal[actor] ?? []).map((option) => ({ type: 'pick' as const, option }));
}

function judgeable(state: RelayState): LeadAnswer[] {
  if (!state.typed || state.over) return [];
  return state.groups.flatMap((group, g) => {
    const entry = state.judge?.[g];
    const question = current(state, group);
    if (!entry || !question || group.phase !== 'feedback' || !group.pick) return [];
    return [{ seat: group.pick.seat, ok: group.pick.ok, said: entry.said, question: question.text, solution: question.options[question.correct]! }];
  });
}

export const relayLead: LeadHook<RelayState> = {
  moves(state) {
    if (state.over) return [];
    const open: LeadMove[] = state.groups.some((g) => g.phase === 'ask') ? [{ type: 'solve' }, { type: 'skip' }] : [];
    return [...open, ...judgeMoves(judgeable(state))];
  },
  answers: judgeable,
};

/** Zählt die Antwort einer Gruppe: Serie, Bestwert und, falls erreicht, der Sieg. */
function count(state: RelayState, index: number, ok: boolean, events: GameEvent[]): void {
  const group = state.groups[index]!;
  group.streak = ok ? group.streak + 1 : 0;
  group.best = Math.max(group.best, group.streak);
  if (ok) group.right++;
  else group.wrong++;
  if (ok && group.streak >= state.goal) {
    state.winner = index;
    state.over = true;
    events.push({ type: 'gameOver' });
  }
}

/** Nächste Frage der Gruppe oder fertig. */
function advanceGroup(state: RelayState, index: number, events: GameEvent[]): void {
  const group = state.groups[index]!;
  group.pick = null;
  if (state.judge) state.judge = state.judge.map((entry, g) => (g === index ? null : entry));
  group.step++;
  if (group.step >= group.order.length) {
    group.phase = 'done';
    group.members.forEach((m) => {
      state.deal[m] = null;
    });
    events.push({ type: 'groupDone', group: index });
    if (allDone(state)) {
      state.over = true;
      events.push({ type: 'gameOver' });
    }
  } else {
    group.phase = 'ask';
    if (!state.typed) dealGroup(state, group, index, state.deal);
    events.push({ type: 'nextQuestion', group: index });
  }
}

/** Skip und Auflösen gelten für alle Gruppen, die noch über ihrer Frage sitzen. */
function leadGroups(state: RelayState, move: Extract<RelayMove, { type: 'solve' | 'skip' }>): MoveResult<RelayState> {
  const next: RelayState = { ...state, groups: state.groups.map((g) => ({ ...g })), deal: [...state.deal], history: [...(state.history ?? [])] };
  const events: GameEvent[] = [{ type: move.type === 'skip' ? 'skipped' : 'solved' }];
  next.groups.forEach((group, index) => {
    if (group.phase !== 'ask') return;
    next.history!.push({ group: index, question: group.order[group.step]!, seats: group.members, outcome: 'skipped' });
    if (move.type === 'skip') advanceGroup(next, index, events);
    else group.phase = 'feedback';
  });
  return { state: next, events };
}

function isLegal(state: RelayState, actor: Actor, move: RelayMove): boolean {
  if (!move || typeof move !== 'object') return false;
  if (isLeadMove(move)) return leadAllowed(relayLead, state, actor, move);
  if (move.type === 'next') return legalMoves(state, actor).some((m) => m.type === 'next');
  if (move.type === 'typed' || move.type === 'quizBot') {
    if (!state.typed || !legalMoves(state, actor).some((m) => m.type === 'typed')) return false;
    return move.type === 'typed' ? isTypedText(move.text) : ['easy', 'medium', 'hard'].includes(move.level);
  }
  return move.type === 'pick' && legalMoves(state, actor).some((m) => m.type === 'pick' && m.option === move.option);
}

function allDone(state: RelayState): boolean {
  return state.groups.every((g) => g.phase === 'done');
}

function applyMove(state: RelayState, actor: Actor, move: RelayMove): MoveResult<RelayState> {
  if (!isLegal(state, actor, move)) throw new Error('Unerlaubter Zug.');
  if (move.type === 'solve' || move.type === 'skip') return leadGroups(state, move);
  if (move.type === 'judge') {
    const index = state.groups.findIndex((g) => g.pick?.seat === move.seat && g.phase === 'feedback');
    const before = state.judge![index]!;
    const next: RelayState = { ...state, groups: state.groups.map((g) => ({ ...g })), deal: [...state.deal] };
    const group = next.groups[index]!;
    const events: GameEvent[] = [{ type: 'judged', seat: move.seat, ok: move.ok, group: index }];
    // Stand vor der Antwort wiederherstellen und neu zählen.
    group.right -= group.pick!.ok ? 1 : 0;
    group.wrong -= group.pick!.ok ? 0 : 1;
    group.streak = before.streak;
    group.best = before.best;
    group.pick = { ...group.pick!, ok: move.ok };
    const at = (state.history ?? []).map((h) => h.group === index && h.question === group.order[group.step]).lastIndexOf(true);
    if (at >= 0) next.history = state.history!.map((h, i) => (i === at ? { ...h, outcome: move.ok ? 'right' : 'wrong' } : h));
    const row = current(state, state.groups[index]!)?.row;
    const learnedAt = row ? (state.learned ?? []).map((e) => e.row === row && e.seats === state.groups[index]!.members).lastIndexOf(true) : -1;
    if (learnedAt >= 0) next.learned = state.learned!.map((e, i) => (i === learnedAt ? { ...e, sure: move.ok } : e));
    count(next, index, move.ok, events);
    return { state: next, events };
  }
  const seat = actor as SeatId;
  const index = state.groupOf[seat]!;
  const next: RelayState = { ...state, groups: state.groups.map((g) => ({ ...g })), deal: [...state.deal], ...(state.learned ? { learned: [...state.learned] } : {}) };
  const group = next.groups[index]!;
  const events: GameEvent[] = [];
  if (move.type !== 'next') {
    const question = current(state, group)!;
    let option: number;
    if (move.type === 'typed') option = checkTyped(move.text, question as RelayQuestion & { options: string[] }, state.textLevel).option;
    else if (move.type === 'quizBot') option = Rng.fromSeed(state.seed, `bot:${index}:${group.step}`).chance(BOT_TYPED_KNOWS) ? question.correct : -1;
    else option = move.option;
    const ok = option === question.correct;
    if (move.type === 'typed') next.judge = next.groups.map((_, g) => (g === index ? { said: move.text, streak: group.streak, best: group.best } : (state.judge?.[g] ?? null)));
    group.pick = { seat, option, ok };
    group.phase = 'feedback';
    events.push({ type: 'picked', seat, group: index, ok });
    if (question.row) next.learned = [...(next.learned ?? []), { row: question.row, seats: group.members, sure: ok }];
    next.history = [...(state.history ?? []), { group: index, question: group.order[group.step]!, seats: group.members, outcome: ok ? 'right' : 'wrong' }];
    count(next, index, ok, events);
    return { state: next, events };
  }
  advanceGroup(next, index, events);
  return { state: next, events };
}

/**
 * Offene Frage beim Tippen: Wer tippt, sieht nur die Eingabe (mit Werkzeug), die übrigen Mitglieder nur die Frage. So muss
 * weiterhin gesprochen werden. Wer allein in der Gruppe ist, sieht beides. Nie dabei: Antworten, Lösung, Erklärung, Alternativen.
 */
function typedViewOf(q: RelayQuestion, group: RelayGroup, seat: SeatId): RelayQuestion {
  const writes = seat === writerOf(group);
  const reads = !writes || group.members.length === 1;
  const flags = typedQuestionFlags(q as RelayQuestion & { options: string[] });
  return {
    id: q.id,
    text: reads ? q.text : '',
    options: [],
    correct: -1,
    info: '',
    ...(reads && q.image ? { image: q.image } : {}),
    ...(writes ? { ...(q.tool ? { tool: q.tool } : {}), ...(q.form ? { form: q.form } : {}), ...(q.hint ? { hint: q.hint } : {}), ...flags } : {}),
  };
}

function playerView(state: RelayState, seat: SeatId | 'spectator'): RelayState {
  const mine = seat === 'spectator' ? undefined : state.groups[state.groupOf[seat]!];
  const group = mine;
  const cur = group && group.phase !== 'done' ? group.order[group.step]! : -1;
  const feedback = group?.phase === 'feedback';
  const { judge: _judge, history: _history, ...visible } = state;
  return {
    ...visible,
    seed: '',
    pool: state.pool.map((q, i) =>
      q && i === cur
        ? state.typed && !feedback
          ? typedViewOf(q, group!, seat as SeatId)
          : { ...q, correct: feedback ? q.correct : -1, info: feedback ? q.info : '', options: q.options.map((option, k) => (feedback || (seat !== 'spectator' && state.deal[seat]?.includes(k)) ? option : null)) }
        : null,
    ),
    // Alle Gruppen spielen dieselben Fragen in anderer Reihenfolge: Von fremden Gruppen bleibt nur der Fortschritt,
    // nicht welche Frage dran ist und welche Antwort gewählt wurde.
    groups: state.groups.map((g) => (g === mine ? g : { ...g, order: g.order.map(() => -1), pick: g.pick ? { ...g.pick, option: -1 } : null })),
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
  if (isLeadMove(move)) return describeLeadMove(move);
  if (move.type === 'next') return 'Weiter zur nächsten Frage';
  if (move.type === 'typed') return `Antwort „${move.text}“ für die Gruppe geben`;
  if (move.type === 'quizBot') return 'Bot antwortet';
  const text = view.pool.find((q) => q)?.options[move.option];
  return text ? `Antwort „${text}“ für die Gruppe geben` : `Antwort ${move.option + 1} für die Gruppe geben`;
}

/** Computerspieler wissen die Lösung nicht (sie steht nicht in ihrer Sicht): Sie raten nach langer Bedenkzeit. */
const relayBot: BotDefinition<RelayState, RelayMove> = {
  id: 'team-relay-bot',
  name: 'Ratefuchs',
  levels: ['easy', 'medium', 'hard'],
  chooseMove({ view, seat, level, rng }) {
    const group = view.groups[view.groupOf[seat]!];
    if (!group || group.phase === 'feedback') return { type: 'next' };
    if (view.typed) return { type: 'quizBot', level };
    const hand = view.deal[seat] ?? [0];
    return { type: 'pick', option: hand[rng.int(hand.length)]! };
  },
  delayMs: ({ view, move, rng }) =>
    move.type === 'next' ? 3000 + rng.next() * 4000 : (25_000 + rng.next() * 20_000) * answerTimeFactor(view.pool.find((q) => q)?.tool, !!view.typed),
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
  lead: relayLead,
  review: relayReview,
  playerView,
  sampleHidden: (view) => structuredClone(view),
  result,
  bots: [relayBot],
};

/** Nachlese (#2346): eine Antwort zählt für die ganze Gruppe; Computergruppen fallen weg. */
export function relayReview(state: RelayState): ReviewMark[] {
  return (state.history ?? []).flatMap((entry) => {
    const question = state.pool[entry.question];
    if (!question) return [];
    const base = { key: question.id, question: question.text, answer: question.options[question.correct]!, ...(question.image ? { image: question.image } : {}) };
    return entry.seats.map((seat) => ({ ...base, seat, outcome: entry.outcome }));
  });
}

/** Für `GameUi.learning` (#793): je beantwortete Frage eigenen Stoffs, ob die Gruppe sie richtig hatte. */
export function relayLearningReport(state: RelayState, seat: SeatId): { row: string; sure: boolean }[] {
  return (state.learned ?? []).filter((e) => e.seats.includes(seat)).map(({ row, sure }) => ({ row, sure }));
}
