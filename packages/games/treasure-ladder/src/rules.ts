/*
 * Regeln der Schatzleiter (#764): 15 Stufen mit je einer Frage und vier Antworten, Sicherheitsstufen,
 * Joker und Aussteigen. Eigene Fassung nach dem Vorbild bekannter Quiz-Leitern; Konzept in
 * `docs/spiele/schatzleiter.md`. Diese erste Fassung ist für einen Platz (Solo oder Familie am Gerät).
 */
import {
  Rng,
  type Actor,
  type GameEvent,
  type MoveResult,
  type Options,
  type OptionSpec,
  type Result,
  type RngState,
  type SeatId,
  type TimePresets,
} from '@brett-und-blatt/engine';
import {
  LADDER_LEVELS,
  hasLadderCatalog,
  ladderCatalog,
  ladderQuestionById,
  type LadderLevel,
  type LadderQuestion,
} from './questions';

/** Goldtaler je Stufe (Stufe 1 = Index 0). */
export const PRIZES = [50, 100, 200, 300, 500, 1000, 2000, 4000, 8000, 16000, 32000, 64000, 125000, 500000, 1000000] as const;
export const STAGES = PRIZES.length;

export type LadderVariant = 'classic' | 'risk';
export type Lifeline = 'fifty' | 'audience' | 'advisor' | 'swap';
export type LadderPhase = 'question' | 'reveal' | 'over';
export type LadderOutcome = 'won' | 'lost' | 'quit';

export const LIFELINE_ORDER: readonly Lifeline[] = ['fifty', 'audience', 'advisor', 'swap'];

export const LIFELINE_NAMES: Record<Lifeline, string> = {
  fifty: 'Halbe-Halbe',
  audience: 'Publikum',
  advisor: 'Ratgeber',
  swap: 'Frage tauschen',
};

/** Sicherheitsstufen: Wer sie geschafft hat, fällt bei einer falschen Antwort nicht tiefer. */
export function safeStages(variant: LadderVariant): number[] {
  return variant === 'risk' ? [5] : [5, 10];
}

/** Joker zu Beginn: klassisch drei, in der Risiko-Variante zusätzlich „Frage tauschen“. */
export function startLifelines(variant: LadderVariant): Lifeline[] {
  return variant === 'risk' ? ['fifty', 'audience', 'advisor', 'swap'] : ['fifty', 'audience', 'advisor'];
}

/** Schwierigkeitsklasse einer Stufe: Stufen 1–3 Klasse 1, 4–6 Klasse 2 … */
export function levelOfStage(stage: number): LadderLevel {
  return Math.min(5, Math.max(1, Math.ceil(stage / 3))) as LadderLevel;
}

/** Gewinn, wenn man vor Stufe `stage` aussteigt: der Betrag der geschafften Stufe davor. */
export function prizeBefore(stage: number): number {
  return stage <= 1 ? 0 : PRIZES[stage - 2]!;
}

/** Gewinn, wenn die Antwort auf Stufe `stage` falsch ist: die höchste geschaffte Sicherheitsstufe. */
export function fallbackPrize(variant: LadderVariant, stage: number): number {
  const safe = safeStages(variant).filter((s) => s < stage);
  const top = safe[safe.length - 1];
  return top === undefined ? 0 : PRIZES[top - 1]!;
}

/** Formatiert Goldtaler mit Tausenderpunkten, unabhängig von der Sprache der Laufzeit. */
export function formatTaler(value: number): string {
  return String(value).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

export interface LadderQuestionView {
  id: string;
  level: LadderLevel;
  prompt: string;
  emojis?: string;
  category: string;
  /** Die vier Antworten in gemischter Reihenfolge. */
  options: string[];
  /** Index der richtigen Antwort; -1, solange die Frage offen ist. */
  correct: number;
  /** Erklärung; leer, solange die Frage offen ist. */
  info: string;
  link?: string;
}

export interface Advice {
  option: number;
  /** Wie sicher der Ratgeber ist, in Prozent. */
  confidence: number;
}

export interface LadderState {
  variant: LadderVariant;
  /** Aktuelle Stufe 1–15. */
  stage: number;
  phase: LadderPhase;
  question: LadderQuestionView;
  /** Frage-ids je Stufe; die Sicht zeigt nur die bisherigen. */
  planned: string[];
  /** Ersatzfrage je Klasse für „Frage tauschen“ (leer: keine oder verbraucht; in der Sicht `?`). */
  spares: string[];
  /** Noch verfügbare Joker. */
  lifelines: Lifeline[];
  /** Von Halbe-Halbe entfernte Antworten der aktuellen Frage. */
  removed: number[];
  /** Abstimmung des Publikums in Prozent je Antwort (aktuelle Frage). */
  audience: number[] | null;
  advice: Advice | null;
  /** Gewählte Antwort, sobald eingeloggt. */
  chosen: number | null;
  outcome: LadderOutcome | null;
  /** Gesicherte Goldtaler am Ende. */
  winnings: number;
  rng: RngState;
}

export type LadderMove =
  | { type: 'answer'; option: number }
  | { type: 'lifeline'; lifeline: Lifeline }
  | { type: 'quit' }
  | { type: 'next' };

export const options: OptionSpec[] = [
  {
    id: 'variant',
    label: 'Joker',
    description: 'Risiko: ein vierter Joker „Frage tauschen“, dafür nur die Sicherheitsstufe bei 500 Talern.',
    default: 'classic',
    choices: [
      { value: 'classic', label: 'Klassisch (3 Joker, 2 Sicherheitsstufen)' },
      { value: 'risk', label: 'Risiko (4 Joker, 1 Sicherheitsstufe)' },
    ],
  },
];

export const timePresets: TimePresets = {
  relaxed: { kind: 'perMove', moveMs: 90_000 },
  normal: { kind: 'perMove', moveMs: 60_000 },
  fast: { kind: 'perMove', moveMs: 30_000 },
};

function toView(raw: LadderQuestion, rng: Rng): LadderQuestionView {
  const perm = rng.shuffle([0, 1, 2, 3]);
  return {
    id: raw.id,
    level: raw.level,
    prompt: raw.prompt,
    ...(raw.emojis ? { emojis: raw.emojis } : {}),
    category: raw.category,
    options: perm.map((index) => raw.options[index]!),
    correct: perm.indexOf(0),
    info: raw.info,
    ...(raw.link ? { link: raw.link } : {}),
  };
}

/**
 * Lösung einer Frage aus dem Katalog (dort ist die erste Antwort richtig). Die Sicht verbirgt sie,
 * solange die Frage offen ist; Bot und `sampleHidden` holen sie von hier.
 */
export function solutionOf(question: LadderQuestionView): Pick<LadderQuestionView, 'correct' | 'info' | 'link'> {
  const raw = ladderQuestionById(question.id);
  if (!raw) return { correct: question.correct, info: question.info, ...(question.link ? { link: question.link } : {}) };
  return {
    correct: question.options.indexOf(raw.options[0]),
    info: raw.info,
    ...(raw.link ? { link: raw.link } : {}),
  };
}

function withoutSolution(question: LadderQuestionView): LadderQuestionView {
  const { link: _link, ...rest } = question;
  return { ...rest, correct: -1, info: '' };
}

/** Plant 15 Fragen (je Stufe passend zur Klasse) und je Klasse eine Ersatzfrage. */
function plan(rng: Rng): { planned: string[]; spares: string[] } {
  const byLevel = new Map<LadderLevel, string[]>();
  for (const level of LADDER_LEVELS) {
    byLevel.set(level, rng.shuffle(ladderCatalog().filter((q) => q.level === level).map((q) => q.id)));
  }
  const used = new Set<string>();
  const take = (level: LadderLevel): string => {
    // Erst die eigene Klasse, dann die nächstgelegenen – ein kleiner Katalog soll trotzdem reichen.
    const order = [...LADDER_LEVELS].sort((a, b) => Math.abs(a - level) - Math.abs(b - level) || b - a);
    for (const candidate of order) {
      const id = byLevel.get(candidate)!.find((entry) => !used.has(entry));
      if (id) {
        used.add(id);
        return id;
      }
    }
    return '';
  };
  const planned = Array.from({ length: STAGES }, (_, index) => take(levelOfStage(index + 1)));
  if (planned.some((id) => id === '')) throw new Error(`Schatzleiter: Der Katalog braucht mindestens ${STAGES} Fragen.`);
  const spares = LADDER_LEVELS.map((level) => take(level));
  return { planned, spares };
}

export function setup(seats: number, gameOptions: Options, seed: string): LadderState {
  if (!hasLadderCatalog()) {
    throw new Error('Schatzleiter: Der Fragenkatalog fehlt – die Plattform muss ihn vor dem Start laden (`prepare`).');
  }
  if (seats !== 1) throw new Error('Schatzleiter: Diese Fassung ist für einen Platz.');
  const variant: LadderVariant = gameOptions.variant === 'risk' ? 'risk' : 'classic';
  const rng = Rng.fromSeed(seed, 'treasure-ladder');
  const { planned, spares } = plan(rng);
  const question = toView(ladderQuestionById(planned[0]!)!, rng);
  return {
    variant,
    stage: 1,
    phase: 'question',
    question,
    planned,
    spares,
    lifelines: startLifelines(variant),
    removed: [],
    audience: null,
    advice: null,
    chosen: null,
    outcome: null,
    winnings: 0,
    rng: rng.state,
  };
}

export function currentPlayers(state: LadderState): Actor[] {
  return state.phase === 'over' ? [] : [0];
}

function visibleOptions(state: LadderState): number[] {
  return [0, 1, 2, 3].filter((index) => !state.removed.includes(index));
}

function canUse(state: LadderState, lifeline: Lifeline): boolean {
  if (!state.lifelines.includes(lifeline)) return false;
  if (lifeline === 'swap') return (state.spares[state.question.level - 1] ?? '') !== '';
  return true;
}

export function legalMoves(state: LadderState, actor: Actor): LadderMove[] {
  if (actor !== 0) return [];
  if (state.phase === 'reveal') return [{ type: 'next' }];
  if (state.phase !== 'question') return [];
  return [
    ...visibleOptions(state).map((option): LadderMove => ({ type: 'answer', option })),
    ...LIFELINE_ORDER.filter((lifeline) => canUse(state, lifeline)).map((lifeline): LadderMove => ({ type: 'lifeline', lifeline })),
    { type: 'quit' },
  ];
}

export function isLegal(state: LadderState, actor: Actor, move: LadderMove): boolean {
  if (actor !== 0 || !move || typeof move !== 'object') return false;
  if (state.phase === 'reveal') return move.type === 'next';
  if (state.phase !== 'question') return false;
  switch (move.type) {
    case 'answer':
      return Number.isInteger(move.option) && move.option >= 0 && move.option < 4 && !state.removed.includes(move.option);
    case 'lifeline':
      return LIFELINE_ORDER.includes(move.lifeline) && canUse(state, move.lifeline);
    case 'quit':
      return true;
    default:
      return false;
  }
}

/** Wie gut das Publikum je Klasse Bescheid weiß. */
const AUDIENCE_KNOWS = [0.85, 0.7, 0.55, 0.4, 0.25] as const;
/** Wie oft der Ratgeber je Klasse die Antwort wirklich weiß. */
const ADVISOR_KNOWS = [0.95, 0.85, 0.7, 0.55, 0.4] as const;

function audienceVote(state: LadderState, rng: Rng): number[] {
  const visible = visibleOptions(state);
  const correct = state.question.correct;
  const wrong = visible.filter((index) => index !== correct);
  // Wer rät, neigt zu einer naheliegenden falschen Antwort – bei schweren Fragen kippt so manchmal die Mehrheit.
  const decoy = wrong.length > 0 ? rng.pick(wrong) : correct;
  const knows = AUDIENCE_KNOWS[state.question.level - 1]!;
  const votes = [0, 0, 0, 0];
  for (let voter = 0; voter < 100; voter++) {
    const choice = rng.chance(knows) ? correct : rng.chance(0.45) ? decoy : rng.pick(visible);
    votes[choice]! += 1;
  }
  return votes;
}

function advisorTip(state: LadderState, rng: Rng): Advice {
  if (rng.chance(ADVISOR_KNOWS[state.question.level - 1]!)) {
    return { option: state.question.correct, confidence: 70 + rng.int(26) };
  }
  return { option: rng.pick(visibleOptions(state)), confidence: 20 + rng.int(31) };
}

function useLifeline(state: LadderState, lifeline: Lifeline): MoveResult<LadderState> {
  const rng = new Rng(state.rng);
  const lifelines = state.lifelines.filter((entry) => entry !== lifeline);
  const events: GameEvent[] = [{ type: 'lifeline', lifeline }];
  let next: LadderState = { ...state, lifelines };
  if (lifeline === 'fifty') {
    const wrong = visibleOptions(state).filter((index) => index !== state.question.correct);
    const removed = rng.shuffle(wrong).slice(0, Math.max(0, wrong.length - 1)).sort((a, b) => a - b);
    next = { ...next, removed: [...state.removed, ...removed].sort((a, b) => a - b) };
  } else if (lifeline === 'audience') {
    next = { ...next, audience: audienceVote(state, rng) };
  } else if (lifeline === 'advisor') {
    next = { ...next, advice: advisorTip(state, rng) };
  } else {
    const level = state.question.level;
    const spareId = state.spares[level - 1]!;
    const question = toView(ladderQuestionById(spareId)!, rng);
    const spares = state.spares.map((id, index) => (index === level - 1 ? '' : id));
    const planned = state.planned.map((id, index) => (index === state.stage - 1 ? spareId : id));
    next = { ...next, question, spares, planned, removed: [], audience: null, advice: null };
  }
  return { state: { ...next, rng: rng.state }, events };
}

export function applyMove(state: LadderState, actor: Actor, move: LadderMove): MoveResult<LadderState> {
  if (!isLegal(state, actor, move)) return { state, events: [] };

  if (move.type === 'lifeline') return useLifeline(state, move.lifeline);

  if (move.type === 'quit') {
    const winnings = prizeBefore(state.stage);
    return {
      state: { ...state, phase: 'over', outcome: 'quit', winnings },
      events: [
        { type: 'quit', stage: state.stage, winnings },
        { type: 'over', outcome: 'quit', winnings },
      ],
    };
  }

  if (move.type === 'answer') {
    const correct = move.option === state.question.correct;
    const events: GameEvent[] = [{ type: 'answered', correct, stage: state.stage }];
    if (!correct) {
      return {
        state: { ...state, phase: 'reveal', chosen: move.option, outcome: 'lost', winnings: fallbackPrize(state.variant, state.stage) },
        events,
      };
    }
    if (state.stage === STAGES) {
      return { state: { ...state, phase: 'reveal', chosen: move.option, outcome: 'won', winnings: PRIZES[STAGES - 1] }, events };
    }
    if (safeStages(state.variant).includes(state.stage)) events.push({ type: 'safe', stage: state.stage });
    return { state: { ...state, phase: 'reveal', chosen: move.option }, events };
  }

  // Weiter nach der Auflösung.
  if (state.outcome !== null) {
    return { state: { ...state, phase: 'over' }, events: [{ type: 'over', outcome: state.outcome, winnings: state.winnings }] };
  }
  const rng = new Rng(state.rng);
  const stage = state.stage + 1;
  const question = toView(ladderQuestionById(state.planned[stage - 1]!)!, rng);
  return {
    state: { ...state, stage, phase: 'question', question, removed: [], audience: null, advice: null, chosen: null, rng: rng.state },
    events: [{ type: 'nextQuestion', stage }],
  };
}

const HIDDEN_RNG: RngState = [0, 0, 0, 0];

export function playerView(state: LadderState, _viewer: SeatId | 'spectator'): LadderState {
  return {
    ...state,
    rng: HIDDEN_RNG,
    question: state.phase === 'question' ? withoutSolution(state.question) : state.question,
    planned: state.planned.slice(0, state.stage),
    spares: state.spares.map((id) => (id === '' ? '' : '?')),
  };
}

export function sampleHidden(view: LadderState, _viewer: SeatId, rng: Rng): LadderState {
  const catalog = ladderCatalog();
  const anyOf = (level: LadderLevel) => catalog.find((q) => q.level === level)?.id ?? catalog[0]?.id ?? '';
  return {
    ...view,
    rng: rng.state,
    question: view.phase === 'question' ? { ...view.question, ...solutionOf(view.question) } : view.question,
    planned: Array.from({ length: STAGES }, (_, index) => view.planned[index] ?? anyOf(levelOfStage(index + 1))),
    spares: view.spares.map((id, index) => (id === '' ? '' : anyOf((index + 1) as LadderLevel))),
  };
}

/** Läuft die Bedenkzeit ab, steigt man mit dem bisher Erreichten aus. */
export function timeoutMove(state: LadderState, _seat: SeatId): LadderMove {
  return state.phase === 'reveal' ? { type: 'next' } : { type: 'quit' };
}

export function result(state: LadderState): Result | null {
  if (state.phase !== 'over' || state.outcome === null) return null;
  if (state.outcome === 'won') return { kind: 'win', winners: [0] };
  if (state.winnings > 0) return { kind: 'win', winners: [0], reason: state.outcome === 'quit' ? 'quit' : 'safe' };
  return { kind: 'loss', reason: state.outcome };
}
