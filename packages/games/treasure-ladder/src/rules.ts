/*
 * Regeln der Schatzleiter (#764): 15 Stufen mit je einer Frage und vier Antworten, Sicherheitsstufen,
 * Joker und Aussteigen. Eigene Fassung nach dem Vorbild bekannter Quiz-Leitern; Konzept in
 * `docs/spiele/schatzleiter.md`. Diese erste Fassung ist für einen Platz (Solo oder Familie am Gerät).
 */
import {
  checkTypedAnswer,
  checkTypedChoice,
  tolerantOption,
  textToleranceOf,
  type TextTolerance,
  isComparisonOptions,
  isNumberAnswer,
  Rng,
  decodeLearnOption,
  learnOptionSpec,
  poolTimeFactor,
  stemFromChoice,
  type BotLevel,
  teamOption,
  type Actor,
  type ChoiceItem,
  type GameEvent,
  type MoveResult,
  type Options,
  type OptionSpec,
  type Result,
  type RngState,
  type SeatId,
  type TimePresets,
  fitsAnswerMode,
  typedQuestionFlags,
} from '@brett-und-blatt/engine';
import {
  LADDER_LEARN_MIN,
  LADDER_LEVELS,
  PACKS,
  hasLadderCatalog,
  ladderQuestionsFromLearn,
  ladderCatalog,
  ladderQuestionById,
  type LadderLevel,
  type LadderQuestion,
  type PackId,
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
  image?: string;
  /** Antwort-Werkzeug (#1775): beim Tippen statt des Eingabefelds; ohne Lösung. */
  tool?: string;
  /** Antwortform und Hinweis zum Ansatz (Hinweisstufen 1 und 2) beim Tippen; ohne Lösung. */
  form?: string;
  hint?: string;
  category: string;
  /** Die vier Antworten in gemischter Reihenfolge. */
  options: string[];
  /** Index der richtigen Antwort; -1, solange die Frage offen ist. */
  correct: number;
  /** Erklärung; leer, solange die Frage offen ist. */
  info: string;
  link?: string;
  /** Antworten sind Vergleichszeichen (#1392): beim Tippen eigene Tasten „<“, „=“, „>“ statt Ziffern. Nur in der Sicht gesetzt. */
  signs?: boolean;
  /** Die Antwort ist eine Zahl: beim Tippen Zifferntastatur statt Buchstaben. Nur in der Sicht gesetzt. */
  numeric?: boolean;
  words?: boolean;
}

export interface Advice {
  option: number;
  /** Wie sicher der Ratgeber ist, in Prozent. */
  confidence: number;
}

export interface LadderState {
  pack: PackId;
  /** Höchste Klassenstufe (3–7) beim Kompendium, sonst `null`. */
  maxGrade: number | null;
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
  /**
   * Eigener Lernstoff (#793): die Fragen dieser Leiter samt Lösungen. Nur im Spielstand, nie in der Sicht – dort steht nur `own`
   * (Name des Stoffs). Fehlt bei den mitgelieferten Paketen.
   */
  custom?: LadderQuestion[];
  own?: string;
  /** Beantwortete Fragen eigenen Stoffs (für den Karteikasten, `GameUi.learning`). */
  answers?: { id: string; correct: boolean; trap?: string }[];
  /** Antworten tippen (#1129): die Sicht zeigt die Antworten der offenen Frage nicht, Joker gibt es keine. */
  typed?: boolean;
  /** Tippfehler beim Tippen von Wörtern (#2010). */
  textLevel?: TextTolerance;
  /** Getippte Antwort der aufgelösten Frage (zur Anzeige). */
  typedText?: string;
  rng: RngState;
}

export type LadderMove =
  /** `said`/`key`: nur im Team beim Tippen – der angezeigte Vorschlag und sein Vergleichsschlüssel. */
  | { type: 'answer'; option: number; said?: string; key?: string }
  /** Nur im Team beim Tippen: Bots sehen keine Antworten; die Regeln würfeln, ob sie die Lösung wissen. */
  | { type: 'quizBot'; level: BotLevel }
  /** Antwort getippt (#1129, Option „Antworten: Tippen“); gleichwertige Schreibweisen zählen. */
  | { type: 'typed'; text: string }
  | { type: 'lifeline'; lifeline: Lifeline }
  | { type: 'quit' }
  | { type: 'next' }
  /** Nur im Team (#766): kein Vorschlag, die anderen entscheiden. Im Einzelspiel nie erlaubt. */
  | { type: 'pass' };

export const options: OptionSpec[] = [
  {
    id: 'pack',
    label: 'Fragenpaket',
    default: 'bibel',
    choices: PACKS.map((p) => ({ value: p.id, label: p.label })),
  },
  {
    id: 'klasse',
    label: 'Klassenstufe',
    description: 'Zieht nur Fragen bis zur gewählten Klassenstufe.',
    default: 'alle',
    when: { pack: ['kompendium'] },
    choices: [
      { value: 'alle', label: 'Alle Klassen' },
      { value: '3', label: 'Klasse 3' },
      { value: '4', label: 'Klasse 4' },
      { value: '5', label: 'Klasse 5' },
      { value: '6', label: 'Klasse 6' },
      { value: '7', label: 'Klasse 7' },
    ],
  },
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
  {
    id: 'mode',
    label: 'Spielart',
    description: 'Mit einem Platz spielst du allein (oder die Familie am Gerät). Ab zwei Plätzen: ein Team auf einer Leiter, Team gegen Team oder jeder seine eigene Leiter in der Klasse.',
    default: 'auto',
    choices: [
      { value: 'auto', label: 'Allein, sonst ein Team auf einer Leiter' },
      { value: 'duel', label: 'Team gegen Team (2–4 Teams, dieselben Fragen)' },
      { value: 'class', label: 'Klasse (jeder seine Leiter, Leitung schaltet weiter)' },
    ],
  },
  {
    id: 'teamDecide',
    label: 'Teamentscheidung',
    description: 'Mehrheit: Alle schlagen vor, die meisten Stimmen gelten, bei Gleichstand entscheidet der Sprecher. Sprecher: Alle schlagen vor, der Sprecher (reihum) loggt ein.',
    default: 'majority',
    when: { mode: ['auto', 'duel'] },
    choices: [
      { value: 'majority', label: 'Mehrheit (Gleichstand: Sprecher)' },
      { value: 'speaker', label: 'Sprecher entscheidet' },
    ],
  },
  teamOption(),
  // Eigener Lernstoff (#793): Auswahlfragen aus dem Karteikasten oder einem Anki-Paket, gefüllt von der Einrichtung.
  learnOptionSpec(['choice'], LADDER_LEARN_MIN),
  // Antwort tippen (#1129): ohne Joker, die Antworten bleiben bis zur Auflösung verborgen.
  {
    id: 'antworten',
    // Getippte Antworten sehen auch die anderen: nur an privaten Tischen.
    privateOnly: true,
    label: 'Antworten',
    description: 'Tippen: Die Antwort wird eingegeben statt aus vier Möglichkeiten gewählt (ohne Joker); gleichwertige Schreibweisen zählen. Im Team zählen gleich geprüfte Antworten als dieselbe Stimme.',
    default: 'waehlen',
    choices: [
      { value: 'waehlen', label: 'Wählen (A–D)' },
      { value: 'tippen', label: 'Tippen (ohne Joker)' },
    ],
  },
  tolerantOption(),
  // Unsichtbar: Bis #2216 galt „Tippen“ nur allein. Laufende Team- und Klassenpartien wählen weiter aus A–D (siehe `savedOptions`).
  { id: 'teamTippen', label: 'Tippen im Team', default: 'an', hidden: true, once: true, choices: [{ value: 'an', label: 'an' }, { value: 'aus', label: 'aus' }] },
];

/** Eine Frage dieser Partie: aus dem eigenen Stoff im Spielstand oder aus dem Katalog. */
export function questionOf(state: { custom?: LadderQuestion[] }, id: string): LadderQuestion | undefined {
  return state.custom?.find((q) => q.id === id) ?? ladderQuestionById(id);
}

export const timePresets: TimePresets = {
  relaxed: { kind: 'perMove', moveMs: 90_000 },
  normal: { kind: 'perMove', moveMs: 60_000 },
  fast: { kind: 'perMove', moveMs: 30_000 },
};

/** Beim Tippen mehr Zeit, je nach Werkzeug (#2216). */
export function timePresetsFor(gameOptions: Options): TimePresets {
  if (gameOptions.antworten !== 'tippen') return timePresets;
  const decoded = decodeLearnOption(gameOptions.lern, LADDER_LEARN_MIN);
  const tools = decoded?.kind === 'choice' ? (decoded.items as ChoiceItem[]).map((item) => stemFromChoice(item).tool) : [];
  const factor = poolTimeFactor(tools, true);
  const scaled = (moveMs: number) => ({ kind: 'perMove' as const, moveMs: Math.round(moveMs * factor) });
  return { relaxed: scaled(90_000), normal: scaled(60_000), fast: scaled(30_000) };
}

export function toView(raw: LadderQuestion, rng: Rng): LadderQuestionView {
  const perm = rng.shuffle([0, 1, 2, 3]);
  return {
    id: raw.id,
    level: raw.level,
    prompt: raw.prompt,
    ...(raw.emojis ? { emojis: raw.emojis } : {}),
    ...(raw.image ? { image: raw.image } : {}),
    ...(raw.tool ? { tool: raw.tool } : {}),
    ...(raw.form ? { form: raw.form } : {}),
    ...(raw.hint ? { hint: raw.hint } : {}),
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
export function solutionOf(question: LadderQuestionView, state?: { custom?: LadderQuestion[] }): Pick<LadderQuestionView, 'correct' | 'info' | 'link'> {
  const raw = state ? questionOf(state, question.id) : ladderQuestionById(question.id);
  if (!raw) return { correct: question.correct, info: question.info, ...(question.link ? { link: question.link } : {}) };
  return {
    correct: question.options.indexOf(raw.options[0]),
    info: raw.info,
    ...(raw.link ? { link: raw.link } : {}),
  };
}

export function withoutSolution(question: LadderQuestionView): LadderQuestionView {
  const { link: _link, ...rest } = question;
  return { ...rest, correct: -1, info: '' };
}

/** Höchstlänge einer getippten Antwort (#1129). */
export const TYPED_MAX = 40;

function withoutTyped(state: LadderState): LadderState {
  const { typedText: _typedText, ...rest } = state;
  return rest;
}

const GRADES = ['3', '4', '5', '6', '7'] as const;

function parseMaxGrade(value: string | undefined): number | null {
  return value && (GRADES as readonly string[]).includes(value) ? Number(value) : null;
}

/**
 * Filtert ein Paket auf `grade <= maxGrade` (Fragen ohne Klassenstufe bleiben erhalten).
 * Reicht die Auswahl nicht für eine volle Leiter (15 Stufen), wird schrittweise mit der
 * nächsthöheren Klassenstufe aufgefüllt; innerhalb der ausgewählten Fragen füllt `plan`
 * fehlende Schwierigkeitsstufen aus den Nachbarstufen auf (wie bei `ladderQuestionsFromLearn`).
 */
function filterPoolForGrade(pool: readonly LadderQuestion[], maxGrade: number | null): readonly LadderQuestion[] {
  if (maxGrade === null) return pool;
  const direct = pool.filter((q) => q.grade === undefined || q.grade <= maxGrade);
  if (direct.length >= STAGES) return direct;
  const higherGrades = [...new Set(pool.map((q) => q.grade).filter((g): g is number => g !== undefined && g > maxGrade))].sort((a, b) => a - b);
  for (const limit of higherGrades) {
    const filled = pool.filter((q) => q.grade === undefined || q.grade <= limit);
    if (filled.length >= STAGES) return filled;
  }
  return pool;
}

/** Plant 15 Fragen (je Stufe passend zur Klasse) und je Klasse eine Ersatzfrage. */
function plan(rng: Rng, pool: readonly LadderQuestion[]): { planned: string[]; spares: string[] } {
  const byLevel = new Map<LadderLevel, string[]>();
  for (const level of LADDER_LEVELS) {
    byLevel.set(level, rng.shuffle(pool.filter((q) => q.level === level).map((q) => q.id)));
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

/** Eigener Stoff aus der Option `lern`: genug brauchbare Auswahlfragen oder null. */
function customPool(gameOptions: Options): { name: string; questions: LadderQuestion[] } | null {
  const decoded = decodeLearnOption(gameOptions.lern, LADDER_LEARN_MIN);
  if (!decoded || decoded.kind !== 'choice') return null;
  const typed = gameOptions.antworten === 'tippen';
  const fitting = (decoded.items as ChoiceItem[]).filter((item) => fitsAnswerMode(item, typed));
  const short = typed ? ladderQuestionsFromLearn(fitting.filter((item) => !item.long)) : [];
  const questions = short.length >= STAGES ? short : ladderQuestionsFromLearn(fitting);
  return questions.length >= STAGES ? { name: decoded.name, questions } : null;
}

/** Was Einzelspiel und Gruppenspiel beim Start gleich vorbereiten: Paket, Klassenstufe, Joker-Satz, Fragenplan und erste Frage. */
export interface LadderStart {
  pack: PackId;
  maxGrade: number | null;
  variant: LadderVariant;
  planned: string[];
  spares: string[];
  question: LadderQuestionView;
  custom?: LadderQuestion[];
  own?: string;
  rng: Rng;
}

export function prepareStart(gameOptions: Options, seed: string): LadderStart {
  const own = customPool(gameOptions);
  if (!own && !hasLadderCatalog()) {
    throw new Error('Schatzleiter: Der Fragenkatalog fehlt – die Plattform muss ihn vor dem Start laden (`prepare`).');
  }
  const pack: PackId = PACKS.some((p) => p.id === gameOptions.pack) ? (gameOptions.pack as PackId) : 'bibel';
  const maxGrade = !own && pack === 'kompendium' ? parseMaxGrade(gameOptions.klasse) : null;
  const variant: LadderVariant = gameOptions.variant === 'risk' ? 'risk' : 'classic';
  const rng = Rng.fromSeed(seed, 'treasure-ladder');
  const pool = own ? own.questions : filterPoolForGrade(ladderCatalog().filter((q) => q.pack === pack), maxGrade);
  const { planned, spares } = plan(rng, pool);
  const question = toView((own?.questions.find((q) => q.id === planned[0]) ?? ladderQuestionById(planned[0]!))!, rng);
  return { pack, maxGrade, variant, planned, spares, question, ...(own ? { custom: own.questions, own: own.name } : {}), rng };
}

export function setup(seats: number, gameOptions: Options, seed: string): LadderState {
  if (seats !== 1) throw new Error('Schatzleiter: Das Einzelspiel ist für einen Platz.');
  const { rng, custom, own, ...start } = prepareStart(gameOptions, seed);
  return {
    ...(own !== undefined ? { custom, own, answers: [] } : {}),
    ...start,
    stage: 1,
    phase: 'question',
    lifelines: gameOptions.antworten === 'tippen' ? [] : startLifelines(start.variant),
    ...(gameOptions.antworten === 'tippen' ? { typed: true, textLevel: textToleranceOf(gameOptions.tippfehler) } : {}),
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

export function visibleOptions(state: { removed: number[] }): number[] {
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
    // Getippt (#1129): ein Beispielzug, erlaubt ist jeder kurze Text; die Antworten selbst stehen nicht in den Zügen.
    ...(state.typed ? [{ type: 'typed', text: '?' } as LadderMove] : visibleOptions(state).map((option): LadderMove => ({ type: 'answer', option }))),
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
      return !state.typed && Number.isInteger(move.option) && move.option >= 0 && move.option < 4 && !state.removed.includes(move.option);
    case 'typed':
      return !!state.typed && typeof move.text === 'string' && move.text.trim().length > 0 && move.text.length <= TYPED_MAX;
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

export function audienceVote(state: { removed: number[]; question: LadderQuestionView }, rng: Rng): number[] {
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

export function advisorTip(state: { removed: number[]; question: LadderQuestionView }, rng: Rng): Advice {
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
    const question = toView(questionOf(state, spareId)!, rng);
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

  if (move.type === 'answer' || move.type === 'typed') {
    // Getippt (#1129): richtig, wenn gleichwertig zur Lösung; sonst die gleichwertige falsche Antwort (für den typischen Fehler) oder keine.
    const own = state.custom?.find((q) => q.id === state.question.id);
    const textLevel = own?.typing ?? state.textLevel;
    const option =
      move.type === 'answer'
        ? move.option
        : checkTypedChoice(move.text, { options: state.question.options, correct: state.question.correct, strict: own?.strict, typing: own?.typing, aliases: own?.aliases }, state.textLevel)
          ? state.question.correct
          : state.question.options.findIndex((o, i) => i !== state.question.correct && checkTypedAnswer(move.text, o, false, undefined, textLevel, state.question.options.filter((r) => r !== o)));
    const typedText = move.type === 'typed' ? { typedText: move.text.trim() } : {};
    const correct = option === state.question.correct;
    const events: GameEvent[] = [{ type: 'answered', correct, stage: state.stage }];
    // Typischer Fehler der gewählten Antwort (#1128): Antworttext in der Frage des Spielstands nachschlagen.
    const raw = !correct ? state.custom?.find((q) => q.id === state.question.id) : undefined;
    const trapIndex = raw && option >= 0 ? raw.options.indexOf(state.question.options[option] ?? '') : -1;
    const trap = raw?.traps && trapIndex >= 0 && raw.traps[trapIndex] !== '-' ? raw.traps[trapIndex] : undefined;
    const base: LadderState = state.answers ? { ...state, answers: [...state.answers, { id: state.question.id, correct, ...(trap ? { trap } : {}) }] } : state;
    if (!correct) {
      return {
        state: { ...base, ...typedText, phase: 'reveal', chosen: option, outcome: 'lost', winnings: fallbackPrize(state.variant, state.stage) },
        events,
      };
    }
    if (state.stage === STAGES) {
      return { state: { ...base, ...typedText, phase: 'reveal', chosen: option, outcome: 'won', winnings: PRIZES[STAGES - 1] }, events };
    }
    if (safeStages(state.variant).includes(state.stage)) events.push({ type: 'safe', stage: state.stage });
    return { state: { ...base, ...typedText, phase: 'reveal', chosen: option }, events };
  }

  // Weiter nach der Auflösung.
  if (state.outcome !== null) {
    return { state: { ...state, phase: 'over' }, events: [{ type: 'over', outcome: state.outcome, winnings: state.winnings }] };
  }
  const rng = new Rng(state.rng);
  const stage = state.stage + 1;
  const question = toView(questionOf(state, state.planned[stage - 1]!)!, rng);
  return {
    state: { ...withoutTyped(state), stage, phase: 'question', question, removed: [], audience: null, advice: null, chosen: null, rng: rng.state },
    events: [{ type: 'nextQuestion', stage }],
  };
}

export const HIDDEN_RNG: RngState = [0, 0, 0, 0];

export function playerView(state: LadderState, _viewer: SeatId | 'spectator'): LadderState {
  const { custom: _custom, ...rest } = state;
  return {
    ...rest,
    rng: HIDDEN_RNG,
    question:
      state.phase === 'question'
        ? state.typed
          ? { ...withoutSolution(state.question), options: ['', '', '', ''], ...typedQuestionFlags(state.question) }
          : withoutSolution(state.question)
        : state.question,
    planned: state.planned.slice(0, state.stage),
    spares: state.spares.map((id) => (id === '' ? '' : '?')),
  };
}

/** Was Einzelspiel und Gruppenspiel an Fragen gemeinsam haben (für `sampleFlow`). */
export interface QuestionFlow {
  pack: PackId;
  own?: string;
  phase: LadderPhase;
  question: LadderQuestionView;
  planned: string[];
  spares: string[];
}

/** Ergänzt, was die Sicht von den Fragen verbirgt: Lösung der offenen Frage, künftige Fragen und Ersatzfragen. */
export function sampleFlow(view: QuestionFlow, removed: readonly number[], rng: Rng): Pick<LadderState, 'rng' | 'question' | 'planned' | 'spares' | 'custom'> {
  if (view.own !== undefined) return sampleOwn(view, removed, rng);
  const byPack = ladderCatalog().filter((q) => q.pack === view.pack);
  const catalog = byPack.length > 0 ? byPack : ladderCatalog();
  const anyOf = (level: LadderLevel) => catalog.find((q) => q.level === level)?.id ?? catalog[0]?.id ?? '';
  return {
    rng: rng.state,
    question: view.phase === 'question' ? { ...view.question, ...solutionOf(view.question) } : view.question,
    planned: Array.from({ length: STAGES }, (_, index) => view.planned[index] ?? anyOf(levelOfStage(index + 1))),
    spares: view.spares.map((id, index) => (id === '' ? '' : anyOf((index + 1) as LadderLevel))),
  };
}

export function sampleHidden(view: LadderState, _viewer: SeatId, rng: Rng): LadderState {
  return { ...view, ...sampleFlow(view, view.removed, rng) };
}

/**
 * Mit eigenem Stoff kennt die Sicht weder Lösungen noch künftige Fragen: Die Probe denkt sich eine Lösung unter den sichtbaren
 * Antworten und Platzhalter-Fragen für die übrigen Stufen aus (`sampleHiddenApproximate`).
 */
function sampleOwn(view: QuestionFlow, removed: readonly number[], rng: Rng): Pick<LadderState, 'rng' | 'question' | 'planned' | 'spares' | 'custom'> {
  const filler = (id: string, level: LadderLevel): LadderQuestion => ({ id, pack: 'lern', level, prompt: '?', options: ['?', '?', '?', '?'], info: '', category: '' });
  const planned = Array.from({ length: STAGES }, (_, index) => view.planned[index] ?? `probe:${index}`);
  const spares = view.spares.map((id, index) => (id === '' ? '' : `probe:ersatz:${index}`));
  const correct = view.phase === 'question' ? rng.pick([0, 1, 2, 3].filter((i) => !removed.includes(i))) : view.question.correct;
  const current = view.question;
  const currentRaw: LadderQuestion = {
    id: current.id,
    pack: 'lern',
    level: current.level,
    prompt: current.prompt,
    ...(current.emojis ? { emojis: current.emojis } : {}),
    ...(current.image ? { image: current.image } : {}),
    ...(current.tool ? { tool: current.tool } : {}),
    ...(current.form ? { form: current.form } : {}),
    ...(current.hint ? { hint: current.hint } : {}),
    options: [current.options[correct]!, ...current.options.filter((_, i) => i !== correct)] as unknown as readonly [string, string, string, string],
    info: current.info,
    category: current.category,
  };
  const custom = [currentRaw, ...planned.filter((id) => id !== current.id).map((id, i) => filler(id, levelOfStage(i + 1))), ...spares.filter(Boolean).map((id, i) => filler(id, (i + 1) as LadderLevel))];
  return { rng: rng.state, question: view.phase === 'question' ? { ...current, correct } : current, planned, spares, custom };
}

/** Läuft die Bedenkzeit ab, steigt man mit dem bisher Erreichten aus. */
export function timeoutMove(state: LadderState, _seat: SeatId): LadderMove {
  return state.phase === 'reveal' ? { type: 'next' } : { type: 'quit' };
}

/** Für den Karteikasten (#793): je beantwortete Frage eigenen Stoffs die Zeile und ob die Antwort saß. */
export function learningReport(state: LadderState): { row: string; sure: boolean; trap?: string }[] {
  return (state.answers ?? []).filter((a) => a.id.startsWith('lern:')).map((a) => ({ row: a.id.slice('lern:'.length), sure: a.correct, ...(a.trap ? { trap: a.trap } : {}) }));
}

export function result(state: LadderState): Result | null {
  if (state.phase !== 'over' || state.outcome === null) return null;
  if (state.outcome === 'won') return { kind: 'win', winners: [0] };
  if (state.winnings > 0) return { kind: 'win', winners: [0], reason: state.outcome === 'quit' ? 'quit' : 'safe' };
  return { kind: 'loss', reason: state.outcome };
}
