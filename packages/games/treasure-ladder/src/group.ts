/*
 * Die Schatzleiter für viele (#1141, Teams #766, Klasse #767). Drei Spielarten teilen sich eine Fragenfolge:
 *
 * - **Team** (`team`): Alle Plätze bilden ein Team auf einer Leiter. Jedes Mitglied legt einen Vorschlag
 *   (eine Antwort, einen Joker oder das Aussteigen); die Mehrheit gilt, bei Gleichstand entscheidet der
 *   Sprecher – oder der Sprecher loggt allein ein (Option `teamDecide`).
 * - **Duell** (`duel`): 2–4 Teams, jedes mit eigener Leiter und eigenen Jokern, dieselben Fragen gleichzeitig.
 *   Vorschläge und Joker-Ergebnisse sieht nur das eigene Team; wer ausgestiegen oder gefallen ist, schaut zu.
 * - **Klasse** (`class`): Jeder Platz hat seine eigene Leiter, alle antworten gleichzeitig auf dieselbe Frage.
 *   Die Joker gehören allen gemeinsam, Platz 1 (die Leitung) löst sie aus und schaltet weiter.
 *
 * Das Einzelspiel (`rules.ts`) bleibt unverändert; alte Spielstände haben kein Feld `mode`.
 * Konzept: `docs/spiele/schatzleiter.md`.
 */
import { QUIZ_BOT_KNOWS, Rng, alternatingTeams, checkTyped, isComparisonOptions, isNumberAnswer, isTypedText, textToleranceOf, TEAM_OPTION_ID, type TextTolerance, type Actor, type GameEvent, type MoveResult, type Options, type Result, type RngState, type SeatId } from '@brett-und-blatt/engine';
import {
  HIDDEN_RNG,
  LIFELINE_ORDER,
  PRIZES,
  STAGES,
  advisorTip,
  audienceVote,
  fallbackPrize,
  prepareStart,
  prizeBefore,
  questionOf,
  safeStages,
  sampleFlow,
  startLifelines,
  toView,
  visibleOptions,
  withoutSolution,
  type Advice,
  type LadderMove,
  type LadderOutcome,
  type LadderPhase,
  type LadderQuestionView,
  type LadderVariant,
  type Lifeline,
} from './rules';
import type { LadderQuestion, PackId } from './questions';

export type GroupMode = 'team' | 'duel' | 'class';
export type LadderDecide = 'majority' | 'speaker';

/** Höchstzahl der Teams im Duell. */
export const MAX_TEAMS = 4;

/** Ein Vorschlag im Team: eine Antwort, ein Joker, Aussteigen oder Enthalten. */
export type Ballot = Extract<LadderMove, { type: 'answer' } | { type: 'lifeline' } | { type: 'quit' } | { type: 'pass' }>;

/** Joker einer Leiter (im Team und Duell je Team, in der Klasse für alle). */
export interface LadderHelp {
  lifelines: Lifeline[];
  /** Von Halbe-Halbe entfernte Antworten der aktuellen Frage. */
  removed: number[];
  audience: number[] | null;
  advice: Advice | null;
}

/** Eine Leiter: ein Team (Team, Duell) oder ein Platz (Klasse). */
export interface LadderLane {
  /** Nummer des Teams in der Lobby (Duell: 0–3, für die Namen), sonst 0 bzw. der Platz. */
  team: number;
  /** Mitglieder in Tisch-Reihenfolge. */
  seats: SeatId[];
  /** Joker dieser Leiter; in der Klasse leer, dort stehen sie in `LadderGroupState.shared`. */
  help: LadderHelp;
  /** Je Mitglied der Vorschlag zur aktuellen Frage; nur das eigene Team sieht sie. */
  ballots: (Ballot | null)[];
  /** Gleichstand, den der Sprecher auflöst: die gleich starken Vorschläge. */
  tie: Ballot[] | null;
  /** Hat diese Leiter eine Antwort eingeloggt? (öffentlich) */
  locked: boolean;
  /** Eingeloggte Antwort; für andere erst nach der Auflösung sichtbar, in der Klasse nie. */
  chosen: number | null;
  outcome: LadderOutcome | null;
  /** Gesicherte Goldtaler, sobald die Leiter zu Ende ist. */
  winnings: number;
  /** Stufe, auf der die Leiter endete; 0, solange sie noch dabei ist. */
  endedAt: number;
  /** Verbrauchte Joker (Gleichstand im Duell: wer weniger brauchte, gewinnt). */
  used: number;
  /** Wie oft diese Leiter zuerst eingeloggt hat (zweiter Gleichstandsentscheid im Duell). */
  firsts: number;
}

export interface LadderGroupState {
  mode: GroupMode;
  seats: number;
  decide: LadderDecide;
  pack: PackId;
  maxGrade: number | null;
  variant: LadderVariant;
  /** Aktuelle Stufe 1–15, für alle Leitern, die noch dabei sind, dieselbe. */
  stage: number;
  phase: LadderPhase;
  question: LadderQuestionView;
  planned: string[];
  spares: string[];
  lanes: LadderLane[];
  /** Nur Klasse: die gemeinsamen Joker. */
  shared: LadderHelp | null;
  /** Nur Klasse, nach der Auflösung: wie viele welche Antwort gewählt haben (ohne Namen). */
  tally: number[] | null;
  custom?: LadderQuestion[];
  own?: string;
  /** Antworten tippen (#2216): ohne Joker; gleich geprüfte Antworten zählen im Team als dieselbe Stimme. */
  typed?: boolean;
  textLevel?: TextTolerance;
  /** Eigener Stoff: je beantwortete Frage, welcher Platz richtig lag (null: nicht beantwortet). */
  results?: { id: string; correct: (boolean | null)[] }[];
  rng: RngState;
}

/** Was ein Platz sieht: der Stand ohne Verborgenes, dazu der eigene Platz. */
export type LadderGroupView = LadderGroupState & { viewer: SeatId | null };

/** Welche Spielart gilt bei dieser Platzzahl und diesen Optionen? `null`: das Einzelspiel. */
export function groupModeOf(seats: number, options: Options): GroupMode | null {
  if (seats < 2) return null;
  if (options.mode === 'class') return 'class';
  if (options.mode === 'duel') return 'duel';
  return 'team';
}

/** Teams im Duell aus der Lobby-Option, sonst zwei Teams im Wechsel. */
export function duelTeams(options: Options, seats: number): number[] {
  const raw = options[TEAM_OPTION_ID];
  if (raw) {
    const parsed = raw.split(',').map(Number);
    if (parsed.length === seats && parsed.every((team) => Number.isInteger(team) && team >= 0 && team < MAX_TEAMS)) return parsed;
  }
  return alternatingTeams(seats, 2);
}

function emptyHelp(): LadderHelp {
  return { lifelines: [], removed: [], audience: null, advice: null };
}

/** Die Joker am Anfang: Frage tauschen gibt es nur im Team, wo es eine Frage für alle ersetzt. */
export function groupLifelines(mode: GroupMode, variant: LadderVariant): Lifeline[] {
  return startLifelines(variant).filter((lifeline) => mode === 'team' || lifeline !== 'swap');
}

function newLane(team: number, seats: SeatId[], help: LadderHelp): LadderLane {
  return { team, seats, help, ballots: seats.map(() => null), tie: null, locked: false, chosen: null, outcome: null, winnings: 0, endedAt: 0, used: 0, firsts: 0 };
}

export function groupSetup(seats: number, gameOptions: Options, seed: string, mode: GroupMode): LadderGroupState {
  const { rng, custom, own, ...start } = prepareStart(gameOptions, seed);
  const typed = gameOptions.antworten === 'tippen' && gameOptions.teamTippen !== 'aus';
  const start0 = typed ? [] : groupLifelines(mode, start.variant);
  const help = (): LadderHelp => ({ ...emptyHelp(), lifelines: [...start0] });
  let groups: { team: number; seats: SeatId[] }[];
  if (mode === 'team') groups = [{ team: 0, seats: Array.from({ length: seats }, (_, seat) => seat) }];
  else if (mode === 'class') groups = Array.from({ length: seats }, (_, seat) => ({ team: seat, seats: [seat] }));
  else {
    const teams = duelTeams(gameOptions, seats);
    groups = [...new Set(teams)].sort((a, b) => a - b).map((team) => ({ team, seats: teams.flatMap((t, seat) => (t === team ? [seat] : [])) }));
  }
  return {
    ...(own !== undefined ? { custom, own, results: [] } : {}),
    mode,
    seats,
    decide: gameOptions.teamDecide === 'speaker' ? 'speaker' : 'majority',
    ...start,
    stage: 1,
    phase: 'question',
    lanes: groups.map((group) => newLane(group.team, group.seats, mode === 'class' ? emptyHelp() : help())),
    shared: mode === 'class' ? help() : null,
    tally: null,
    ...(typed ? { typed: true, textLevel: textToleranceOf(gameOptions.tippfehler) } : {}),
    rng: rng.state,
  };
}

// ——— Plätze, Sprecher, Hilfen ———

type Shape = Pick<LadderGroupState, 'mode' | 'lanes'>;

/** Index der Leiter, zu der ein Platz gehört; -1 für Plätze ohne Leiter. */
export function laneIndexOf(state: Shape, seat: SeatId | null): number {
  if (seat === null) return -1;
  return state.mode === 'class' ? (seat >= 0 && seat < state.lanes.length ? seat : -1) : state.lanes.findIndex((lane) => lane.seats.includes(seat));
}

/** Der Sprecher einer Leiter auf dieser Stufe: reihum durch die Mitglieder. */
export function speakerOf(lane: Pick<LadderLane, 'seats'>, stage: number): SeatId {
  return lane.seats[(stage - 1) % lane.seats.length]!;
}

export function helpOf(state: Pick<LadderGroupState, 'shared'>, lane: LadderLane): LadderHelp {
  return state.shared ?? lane.help;
}

/** Der Platz entscheidet allein: allein in der Leiter oder Sprecher, wo der Sprecher entscheidet. */
function isDecisive(state: Pick<LadderGroupState, 'decide' | 'stage'>, lane: LadderLane, seat: SeatId): boolean {
  return lane.seats.length === 1 || (state.decide === 'speaker' && seat === speakerOf(lane, state.stage));
}

/** Entscheidet dieser Platz mit seinem nächsten Zug (statt nur vorzuschlagen)? Für Beschriftungen. */
export function isDeciding(state: LadderGroupState, seat: SeatId | null): boolean {
  const lane = state.lanes[laneIndexOf(state, seat)];
  if (!lane || seat === null) return false;
  return lane.tie ? seat === speakerOf(lane, state.stage) : isDecisive(state, lane, seat);
}

const keyOf = (ballot: Ballot): string => (ballot.type === 'answer' ? (ballot.option >= 0 ? `a${ballot.option}` : `t:${ballot.key ?? ''}`) : ballot.type === 'lifeline' ? `l:${ballot.lifeline}` : ballot.type);

function canUse(state: Pick<LadderGroupState, 'mode' | 'spares' | 'question'>, help: LadderHelp, lifeline: Lifeline): boolean {
  if (!help.lifelines.includes(lifeline)) return false;
  if (lifeline === 'swap') return state.mode === 'team' && (state.spares[state.question.level - 1] ?? '') !== '';
  return true;
}

// ——— Züge ———

export function groupLegalMoves(state: LadderGroupState, seat: Actor): LadderMove[] {
  if (typeof seat !== 'number') return [];
  if (state.phase === 'reveal') return seat === 0 ? [{ type: 'next' }] : [];
  if (state.phase !== 'question') return [];
  const lane = state.lanes[laneIndexOf(state, seat)];
  if (!lane || lane.outcome !== null || lane.locked) return [];
  if (lane.tie) return seat === speakerOf(lane, state.stage) ? [...lane.tie] : [];
  const index = lane.seats.indexOf(seat);
  if (lane.ballots[index] !== null) return [];
  const decisive = isDecisive(state, lane, seat);
  // Der Sprecher loggt erst ein, wenn die anderen vorgeschlagen haben.
  if (decisive && lane.ballots.some((ballot, i) => i !== index && ballot === null)) return [];
  const help = helpOf(state, lane);
  // In der Klasse löst nur die Leitung die gemeinsamen Joker aus.
  const lifelines = state.mode === 'class' && seat !== 0 ? [] : LIFELINE_ORDER.filter((lifeline) => canUse(state, help, lifeline));
  return [
    ...(state.typed ? typedMoves(lane, index, decisive) : visibleOptions(help).map((option): LadderMove => ({ type: 'answer', option }))),
    ...lifelines.map((lifeline): LadderMove => ({ type: 'lifeline', lifeline })),
    { type: 'quit' },
    ...(!decisive && lane.seats.length > 1 ? [{ type: 'pass' } as const] : []),
  ];
}

/** Beim Tippen: ein Beispielzug (erlaubt ist jeder kurze Text); wer entscheidet, kann auch einen Vorschlag des Teams übernehmen. */
function typedMoves(lane: LadderLane, index: number, decisive: boolean): LadderMove[] {
  const proposals = new Map<string, Ballot>();
  if (decisive) {
    for (const [i, ballot] of lane.ballots.entries()) if (i !== index && ballot?.type === 'answer' && !proposals.has(keyOf(ballot))) proposals.set(keyOf(ballot), ballot);
  }
  return [{ type: 'typed', text: '?' }, ...proposals.values()];
}

/**
 * Wie ein getippter Vorschlag den anderen erscheint: nie freier Text (Jugendschutz) – Zahlen und Rechenzeichen wie getippt,
 * sonst die passende Antwort der Frage, sonst nur „eigene Antwort“.
 */
function saidOf(text: string, option: string | undefined, seat: SeatId): string {
  const clean = text.trim();
  if (/^[\d\s.,+\-−*/·:=()%<>^√²³]+$/.test(clean)) return clean;
  return option ?? `eigene Antwort (Platz ${seat + 1})`;
}

/** Vergleichsschlüssel unerkannter Antworten: eine Prüfsumme, damit kein freier Text in die Sichten gelangt. */
function textKey(text: string): string {
  let hash = 2166136261;
  for (const char of text.trim().toLowerCase().replace(/\s+/g, '')) hash = Math.imul(hash ^ char.codePointAt(0)!, 16777619);
  return (hash >>> 0).toString(36);
}

/** Macht aus einer getippten (oder gewürfelten) Antwort den Vorschlag. */
function typedBallot(s: LadderGroupState, move: LadderMove, seat: SeatId): LadderMove {
  const q = s.question;
  if (move.type === 'quizBot') {
    const rng = new Rng(s.rng);
    const knows = rng.chance(QUIZ_BOT_KNOWS[move.level]);
    // Auch ein falscher Vorschlag nennt eine Antwort: Sonst wäre jeder Bot-Vorschlag mit Text sicher richtig.
    const option = knows ? q.correct : rng.pick(q.options.map((_, i) => i).filter((i) => i !== q.correct));
    s.rng = rng.state;
    return { type: 'answer', option, said: q.options[option]! };
  }
  if (move.type !== 'typed') return move;
  const own = s.custom?.find((entry) => entry.id === q.id);
  const { option } = checkTyped(move.text, { options: q.options, correct: q.correct, strict: own?.strict, typing: own?.typing, aliases: own?.aliases }, s.textLevel);
  const said = saidOf(move.text, q.options[option], seat);
  return option >= 0 ? { type: 'answer', option, said } : { type: 'answer', option, said, key: textKey(move.text) };
}

export function groupIsLegal(state: LadderGroupState, actor: Actor, move: LadderMove): boolean {
  if (!move || typeof move !== 'object' || typeof move.type !== 'string') return false;
  if (move.type === 'typed' || move.type === 'quizBot') {
    if (!state.typed || !groupLegalMoves(state, actor).some((legal) => legal.type === 'typed')) return false;
    return move.type === 'typed' ? isTypedText(move.text) : ['easy', 'medium', 'hard'].includes(move.level);
  }
  const key = JSON.stringify(move);
  return groupLegalMoves(state, actor).some((legal) => JSON.stringify(legal) === key);
}

export function groupCurrentPlayers(state: LadderGroupState): Actor[] {
  if (state.phase === 'over') return [];
  if (state.phase === 'reveal') return [0];
  return Array.from({ length: state.seats }, (_, seat) => seat).filter((seat) => groupLegalMoves(state, seat).length > 0);
}

function copyOf(state: LadderGroupState): LadderGroupState {
  const help = (h: LadderHelp): LadderHelp => ({ ...h, lifelines: [...h.lifelines], removed: [...h.removed] });
  return {
    ...state,
    lanes: state.lanes.map((lane) => ({ ...lane, ballots: [...lane.ballots], help: help(lane.help) })),
    shared: state.shared ? help(state.shared) : null,
  };
}

function plurality(lane: LadderLane, speaker: SeatId): { winner: Ballot | null; tied: Ballot[] } {
  const counts = new Map<string, { ballot: Ballot; n: number }>();
  for (const ballot of lane.ballots) {
    if (!ballot || ballot.type === 'pass') continue;
    const entry = counts.get(keyOf(ballot));
    if (entry) entry.n += 1;
    else counts.set(keyOf(ballot), { ballot, n: 1 });
  }
  if (counts.size === 0) return { winner: { type: 'quit' }, tied: [] };
  const top = Math.max(...[...counts.values()].map((entry) => entry.n));
  const tied = [...counts.values()].filter((entry) => entry.n === top).map((entry) => entry.ballot);
  if (tied.length === 1) return { winner: tied[0]!, tied };
  const own = lane.ballots[lane.seats.indexOf(speaker)];
  const byspeaker = own ? tied.find((ballot) => keyOf(ballot) === keyOf(own)) : undefined;
  return { winner: byspeaker ?? null, tied };
}

function useLifeline(s: LadderGroupState, lane: LadderLane, index: number, lifeline: Lifeline, events: GameEvent[]): void {
  const rng = new Rng(s.rng);
  const help = s.shared ?? lane.help;
  help.lifelines = help.lifelines.filter((entry) => entry !== lifeline);
  lane.used += 1;
  events.push({ type: 'lifeline', lifeline, lane: index });
  if (lifeline === 'fifty') {
    const wrong = visibleOptions(help).filter((i) => i !== s.question.correct);
    const removed = rng.shuffle(wrong).slice(0, Math.max(0, wrong.length - 1));
    help.removed = [...help.removed, ...removed].sort((a, b) => a - b);
  } else if (lifeline === 'audience') {
    help.audience = audienceVote({ removed: help.removed, question: s.question }, rng);
  } else if (lifeline === 'advisor') {
    help.advice = advisorTip({ removed: help.removed, question: s.question }, rng);
  } else {
    const level = s.question.level;
    const spareId = s.spares[level - 1]!;
    s.question = toView(questionOf(s, spareId)!, rng);
    s.spares = s.spares.map((id, i) => (i === level - 1 ? '' : id));
    s.planned = s.planned.map((id, i) => (i === s.stage - 1 ? spareId : id));
    help.removed = [];
    help.audience = null;
    help.advice = null;
  }
  s.rng = rng.state;
}

function decide(s: LadderGroupState, index: number, ballot: Ballot, events: GameEvent[]): void {
  const lane = s.lanes[index]!;
  lane.tie = null;
  if (ballot.type === 'answer') {
    if (!s.lanes.some((other, i) => i !== index && other.locked)) lane.firsts += 1;
    lane.locked = true;
    lane.chosen = ballot.option;
    events.push({ type: 'locked', lane: index });
  } else if (ballot.type === 'quit') {
    lane.outcome = 'quit';
    lane.winnings = prizeBefore(s.stage);
    lane.endedAt = s.stage;
    events.push({ type: 'quit', lane: index, stage: s.stage, winnings: lane.winnings });
  } else if (ballot.type === 'lifeline') {
    useLifeline(s, lane, index, ballot.lifeline, events);
    lane.ballots = lane.ballots.map(() => null);
  }
}

function finish(s: LadderGroupState, events: GameEvent[]): void {
  s.phase = 'over';
  const best = Math.max(0, ...s.lanes.map((lane) => lane.winnings));
  events.push({ type: 'over', outcome: s.lanes.some((lane) => lane.outcome === 'won') ? 'won' : 'done', winnings: best });
}

/** Alle, die noch dabei sind, haben eingeloggt: Auflösung. */
function reveal(s: LadderGroupState, events: GameEvent[]): void {
  s.phase = 'reveal';
  const tally = [0, 0, 0, 0];
  const bySeat: (boolean | null)[] = Array.from({ length: s.seats }, () => null);
  let right = 0;
  let wrong = 0;
  let safe = false;
  for (const lane of s.lanes) {
    if (!lane.locked || lane.outcome !== null) continue;
    const ok = lane.chosen === s.question.correct;
    if (lane.chosen! >= 0) tally[lane.chosen!] = (tally[lane.chosen!] ?? 0) + lane.seats.length;
    for (const seat of lane.seats) bySeat[seat] = ok;
    if (!ok) {
      wrong += 1;
      lane.outcome = 'lost';
      lane.winnings = fallbackPrize(s.variant, s.stage);
      lane.endedAt = s.stage;
    } else {
      right += 1;
      if (s.stage === STAGES) {
        lane.outcome = 'won';
        lane.winnings = PRIZES[STAGES - 1]!;
        lane.endedAt = STAGES;
      } else if (safeStages(s.variant).includes(s.stage)) safe = true;
    }
  }
  s.tally = s.mode === 'class' ? tally : null;
  if (s.results) s.results = [...s.results, { id: s.question.id, correct: bySeat }];
  events.push({ type: 'reveal', right, wrong, correct: s.question.correct });
  if (safe) events.push({ type: 'safe', stage: s.stage });
}

function settle(s: LadderGroupState, events: GameEvent[]): void {
  if (s.phase !== 'question') return;
  const active = s.lanes.filter((lane) => lane.outcome === null);
  if (active.length === 0) finish(s, events);
  else if (active.every((lane) => lane.locked)) reveal(s, events);
}

export function groupApply(state: LadderGroupState, actor: Actor, move: LadderMove): MoveResult<LadderGroupState> {
  if (typeof actor !== 'number' || !groupIsLegal(state, actor, move)) return { state, events: [] };
  const s = copyOf(state);
  const events: GameEvent[] = [];

  if (move.type === 'next') {
    if (s.lanes.every((lane) => lane.outcome !== null)) {
      finish(s, events);
      return { state: s, events };
    }
    const rng = new Rng(s.rng);
    s.stage += 1;
    s.phase = 'question';
    s.question = toView(questionOf(s, s.planned[s.stage - 1]!)!, rng);
    s.rng = rng.state;
    s.tally = null;
    for (const lane of s.lanes) {
      lane.locked = false;
      lane.chosen = null;
      lane.tie = null;
      lane.ballots = lane.ballots.map(() => null);
      lane.help = { ...lane.help, removed: [], audience: null, advice: null };
    }
    if (s.shared) s.shared = { ...s.shared, removed: [], audience: null, advice: null };
    events.push({ type: 'nextQuestion', stage: s.stage });
    return { state: s, events };
  }

  const index = laneIndexOf(s, actor);
  const lane = s.lanes[index]!;
  const ballot = typedBallot(s, move, actor) as Ballot;
  if (lane.tie || isDecisive(s, lane, actor)) {
    decide(s, index, ballot, events);
  } else {
    lane.ballots[lane.seats.indexOf(actor)] = ballot;
    events.push({ type: 'ballot', lane: index });
    if (s.decide === 'majority' && lane.ballots.every((entry) => entry !== null)) {
      const { winner, tied } = plurality(lane, speakerOf(lane, s.stage));
      if (winner) decide(s, index, winner, events);
      else lane.tie = tied;
    }
    // Im Sprecher-Modus ist der Sprecher an der Reihe, sobald alle anderen vorgeschlagen haben (siehe `groupLegalMoves`).
  }
  settle(s, events);
  return { state: s, events };
}

// ——— Sicht und Stichprobe ———

export function groupView(state: LadderGroupState, viewer: SeatId | 'spectator'): LadderGroupView {
  const { custom: _custom, ...rest } = state;
  const me = viewer === 'spectator' ? null : viewer;
  const mine = laneIndexOf(state, me);
  const open = state.phase === 'question';
  const lanes = state.lanes.map((lane, i) => {
    const own = i === mine;
    // Andere Teams sehen erst nach der Auflösung, was gewählt wurde; in der Klasse nie (nur die Verteilung).
    const showChoice = own || (!open && state.mode !== 'class');
    return {
      ...lane,
      ballots: own ? lane.ballots : lane.ballots.map(() => null),
      tie: own ? lane.tie : null,
      chosen: showChoice ? lane.chosen : null,
      help: own || state.mode === 'class' ? lane.help : { lifelines: lane.help.lifelines, removed: [], audience: null, advice: null },
    };
  });
  return {
    ...rest,
    viewer: me,
    rng: HIDDEN_RNG,
    question: !open
      ? state.question
      : state.typed
        ? { ...withoutSolution(state.question), options: ['', '', '', ''], signs: isComparisonOptions(state.question.options), numeric: state.question.numeric ?? isNumberAnswer(state.question.options[state.question.correct] ?? '') }
        : withoutSolution(state.question),
    planned: state.planned.slice(0, state.stage),
    spares: state.spares.map((id) => (id === '' ? '' : '?')),
    lanes,
    ...(state.results ? { results: state.results.map((entry) => ({ ...entry, correct: entry.correct.map((c, seat) => (seat === me ? c : null)) })) } : {}),
  };
}

export function groupSample(view: LadderGroupView, viewer: SeatId, rng: Rng): LadderGroupState {
  const { viewer: _viewer, ...state } = view;
  const lane = view.lanes[laneIndexOf(view, viewer)];
  const removed = view.shared?.removed ?? lane?.help.removed ?? [];
  return { ...state, ...sampleFlow(view, removed, rng) };
}

// ——— Zeitablauf und Ergebnis ———

/** Läuft die Zeit ab: abwarten (Enthalten), der Sprecher folgt der Mehrheit, sonst Aussteigen – wie im Einzelspiel. */
export function groupTimeoutMove(state: LadderGroupState, seat: SeatId): LadderMove {
  if (state.phase === 'reveal') return { type: 'next' };
  const moves = groupLegalMoves(state, seat);
  if (moves.some((move) => move.type === 'pass')) return { type: 'pass' };
  const lane = state.lanes[laneIndexOf(state, seat)];
  if (lane && lane.tie) return moves.find((move) => move.type === 'quit') ?? moves[0] ?? { type: 'quit' };
  if (lane && lane.seats.length > 1) {
    const { winner } = plurality(lane, seat);
    if (winner && moves.some((move) => keyOf(move as Ballot) === keyOf(winner))) return winner;
  }
  return { type: 'quit' };
}

export function groupResult(state: LadderGroupState): Result | null {
  if (state.phase !== 'over') return null;
  const ranked = state.lanes;
  const best = Math.max(...ranked.map((lane) => lane.winnings));
  if (state.mode === 'team' || state.lanes.length === 1) {
    const lane = state.lanes[0]!;
    if (lane.outcome === 'won') return { kind: 'win', winners: lane.seats };
    if (lane.winnings > 0) return { kind: 'win', winners: lane.seats, reason: lane.outcome === 'quit' ? 'quit' : 'safe' };
    return { kind: 'loss', reason: lane.outcome ?? 'lost' };
  }
  if (best <= 0) return { kind: 'draw', reason: 'empty' };
  let top = ranked.filter((lane) => lane.winnings === best);
  if (state.mode === 'duel' && top.length > 1) {
    // Gleichstand: weniger Joker gebraucht, dann öfter zuerst eingeloggt.
    const fewest = Math.min(...top.map((lane) => lane.used));
    top = top.filter((lane) => lane.used === fewest);
    const fastest = Math.max(...top.map((lane) => lane.firsts));
    top = top.filter((lane) => lane.firsts === fastest);
  }
  return { kind: 'win', winners: top.flatMap((lane) => lane.seats).sort((a, b) => a - b), reason: top.length > 1 ? 'shared' : 'best' };
}

/** Für den Karteikasten (#793): je beantwortete Frage eigenen Stoffs, ob dieser Platz (bzw. sein Team) richtig lag. */
export function groupLearningReport(state: LadderGroupState, seat: SeatId): { row: string; sure: boolean }[] {
  return (state.results ?? []).flatMap((entry) => {
    const correct = entry.correct[seat];
    return entry.id.startsWith('lern:') && correct !== null && correct !== undefined ? [{ row: entry.id.slice('lern:'.length), sure: correct }] : [];
  });
}
