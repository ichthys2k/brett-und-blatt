/*
 * Der große Preis: eine Tafel aus Kategorien und Punktwerten. Platz 0 ist die Leitung; nur ihre Sicht enthält Lösungen,
 * ungeöffnete Fragen und Joker. Weitere Plätze gehören zu den Teams (`seatTeams`, Lobby-Wahl oder reihum).
 *
 * Ablauf: Feld wählen → Frage → mündlich auflösen oder Antworten an den Handys sammeln (Auswahl, Tippen, Schätzen, Buzzer)
 * → Lösung mit Punktevorschlag, den die Leitung ändern kann → Übernehmen → nächstes Team. Ohne Mitspieler-Plätze läuft alles
 * wie in Etappe 1. Joker-Felder haben keine Frage; das Team an der Reihe bekommt die Punkte.
 *
 * Battle Royale (Option `mode`, ab zwei Mitspieler-Plätzen): jedes Kind für sich mit Leben. Start → Antworten sammeln →
 * kurze Auflösung → per Systemzug die nächste Frage, bis höchstens eines übrig ist oder die Fragen ausgehen.
 */
import {
  answerTimeFactor,
  canTypeAnswer,
  canonicalJson,
  checkTypedChoice,
  isNumberAnswer,
  isTypedText,
  learnOptionSpec,
  mathToPlain,
  orderAnswer,
  orderToolCode,
  parseAnswerTool,
  parseRational,
  shuffleOrder,
  wrongOrders,
  Rng,
  TEXT_TOLERANCE_OPTION,
  teamOption,
  textToleranceOf,
  typedQuestionFlags,
  TEAM_OPTION_ID,
  type Actor,
  type GameEvent,
  type MoveResult,
  type Options,
  type OptionSpec,
  type Result,
  type SeatId,
  type TextTolerance,
} from '@brett-und-blatt/engine';
import { actionInfo, ACTIONS, MATH_LEVELS, MATH_TASKS, mathTasks, type BoardAction, type MathTask } from './actions';
import { BOARD_OPTION_MAX, decodeBoard, redactBoard, type PrizeBoard } from './boards';
import { meta } from './meta';
import { buildColumns, LEARN_MIN, questionSource, VALUES, type PrizeQuestion, type SourceQuestion } from './questions';

export const LEADER: SeatId = 0;
export const ADJUST_STEP = 10;
export const DEFAULT_SECONDS = 20;
export const DEFAULT_LIVES = 3;
/** So viele Fragen hat eine Battle Royale höchstens; danach zählen die Leben. */
export const ROYALE_QUESTIONS = 40;
/** Längste gestoppte Zeit (Stoppuhr). */
export const WATCH_MAX_MS = 3_600_000;
const TALLY_MAX = 99;
/** So lange steht im Battle Royale die Auflösung, bis die nächste Frage kommt. */
export const REVEAL_MS = 7000;
export const TEAM_NAMES = ['Team Rot', 'Team Blau', 'Team Grün', 'Team Gelb'] as const;
export const TEAM_SYMBOLS = ['🔴', '🔵', '🟢', '🟨'] as const;
export const teamName = (team: number): string => TEAM_NAMES[team] ?? `Team ${team + 1}`;

export type AskMode = 'choice' | 'typed' | 'estimate' | 'buzz';
export const MODE_NAMES: Record<AskMode, string> = { choice: 'Auswahl', typed: 'Tippen', estimate: 'Schätzen', buzz: 'Buzzer' };

/** Frage im Spielstand: dazu die beim Aufbau gemischte Auswahl und die Hinweise für die Tastatur. */
export interface BoardQuestion extends PrizeQuestion {
  /** Antworten in gemischter Reihenfolge; in Sichten ohne Leitung nur, solange gewählt wird, und in der Auflösung. */
  options?: string[];
  /** Index der richtigen Antwort; in Sichten ohne Leitung -1 bis zur Auflösung. */
  correct?: number;
  input?: { signs: boolean; numeric: boolean; words?: boolean };
}

export interface Cell {
  value: number;
  done: boolean;
  /** In Sichten ohne Leitung bis zum Öffnen falsch. */
  joker: boolean;
  /** In Sichten ohne Leitung nur beim offenen Feld, die Lösung erst nach dem Aufdecken. */
  question: BoardQuestion | null;
  /** Teams, die für dieses Feld Punkte bekommen haben. */
  awarded: number[];
  /** Aktionsfeld; in Sichten ohne Leitung nur beim offenen Feld. */
  action?: BoardAction;
  /** Kopfrechnen: Aufgaben je Stufe; in Sichten ohne Leitung nur die gezeigte, ohne Lösung. */
  tasks?: MathTask[][];
}

/** Stand beim offenen Aktionsfeld. */
export interface Activity {
  /** Strichliste je Team. */
  tally: number[];
  /**
   * Uhr: Restzeit, bei der Stoppuhr die gelaufene Zeit, in Millisekunden – beim letzten Start oder Anhalten. Läuft sie, zählt jedes
   * Gerät selbst ab dem Empfang.
   */
  clock: { running: boolean; ms: number };
  /** Gestoppte Zeit je Team (nur Stoppuhr). */
  times: (number | null)[];
  /** Kopfrechnen: gezeigte Aufgabe. */
  level: number;
  task: number;
}

export interface Category {
  name: string;
  cells: Cell[];
}

export interface Answer {
  /** Gewählte Antwort (Index als Text) oder getippter Text; null: in dieser Sicht verborgen. */
  value: string | null;
  /** Gewertet als richtig; null: noch offen oder verborgen. */
  ok: boolean | null;
  /** Die Leitung zeigt diesen Text allen (nur getippt und geschätzt). */
  released?: boolean;
}

export interface TeamTally {
  /** Richtige und alle Mitglieder des Teams. */
  right: number;
  of: number;
  /** Mittlere Schätzung des Teams (nur Schätzfragen). */
  guess?: number;
}

export interface Ask {
  mode: AskMode;
  /** Antwortzeit in Millisekunden; 0 ohne Frist. */
  ms: number;
  /** Antwort je Platz; null: (noch) keine. */
  answers: (Answer | null)[];
  /** Buzzer: Plätze in der Reihenfolge des Drückens, höchstens einer je Team. */
  queue: SeatId[];
  /** Buzzer: Teams, die bei dieser Frage falsch lagen. */
  locked: number[];
  /** Buzzer: Team mit der richtigen Antwort. */
  winner: number | null;
  /** Nach dem Sammeln: Stand je Team. */
  tally: TeamTally[];
  /** Nach dem Sammeln: Änderungen der Leitung an den Punkten je Team. */
  extra: number[];
  /** Nach dem Sammeln: Punktevorschlag je Team. */
  points: number[];
}

/** Stand einer Battle Royale. */
export interface Royale {
  maxLives: number;
  /** Leben je Platz; die Leitung hat keine. */
  lives: number[];
  /** Die laufende Frage; vor dem Start und am Ende null. */
  question: BoardQuestion | null;
  /** Kommende Fragen; in Sichten ohne Leitung leer. */
  pile: BoardQuestion[];
  /** Nummer der laufenden Frage (ab 1) und Zahl der vorbereiteten. */
  number: number;
  total: number;
  /** Plätze, die bei der letzten Auswertung ein Leben verloren haben. */
  lost: SeatId[];
  /** Alle Übrigen hätten ihr letztes Leben verloren, deshalb verlor keiner. */
  spared: boolean;
}

export type PrizePhase = 'ready' | 'board' | 'question' | 'collect' | 'buzz' | 'joker' | 'action' | 'solution' | 'finished';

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
  /** Eingestellte Antwortzeit in Sekunden; 0 ohne Frist. */
  seconds: number;
  textLevel: TextTolerance;
  /** Darf die Leitung getippte Antworten allen zeigen? Online nur mit Freigabe `grosser-preis-freitext`. */
  freeText: boolean;
  /** Antworten an den Handys zur offenen Frage; null beim mündlichen Antworten. */
  ask: Ask | null;
  /** Battle Royale; null in der Quizshow. */
  royale: Royale | null;
  /** Offenes Aktionsfeld, sonst null. */
  activity: Activity | null;
}

export type PrizeMove =
  | { type: 'start' }
  | { type: 'next' }
  | { type: 'pick'; column: number; row: number }
  | { type: 'ask'; mode: AskMode }
  | { type: 'reveal' }
  | { type: 'judge'; ok: boolean }
  | { type: 'points'; team: number; delta: number }
  | { type: 'mark'; seat: SeatId }
  | { type: 'release'; seat: SeatId }
  | { type: 'apply' }
  | { type: 'award'; teams: number[] }
  | { type: 'cancel' }
  | { type: 'adjust'; team: number; delta: number }
  | { type: 'turn'; team: number }
  | { type: 'finish' }
  // Aktionsfelder
  | { type: 'clock'; act: 'start' | 'reset' }
  | { type: 'clock'; act: 'pause'; ms: number }
  | { type: 'timeUp' }
  | { type: 'tally'; team: number; delta: number }
  | { type: 'time'; team: number; ms: number }
  | { type: 'task'; level: number; task: number }
  // Mitspieler
  | { type: 'choose'; option: number }
  | { type: 'text'; text: string }
  | { type: 'buzz' }
  /** Ein Computerspieler antwortet nicht. */
  | { type: 'skip' }
  // Spielleitung
  | { type: 'close' };

export const options: OptionSpec[] = [
  {
    id: 'mode',
    label: 'Modus',
    description: 'Battle Royale: jeder für sich mit Leben. Braucht mindestens zwei Mitspieler mit Handys, sonst läuft die Quizshow.',
    choices: [
      { value: 'show', label: 'Quizshow' },
      { value: 'royale', label: 'Battle Royale' },
    ],
    default: 'show',
  },
  {
    id: 'lives',
    label: 'Leben',
    choices: [1, 3, 5].map((n) => ({ value: String(n), label: String(n) })),
    default: String(DEFAULT_LIVES),
    when: { mode: ['royale'] },
  },
  {
    id: 'teamCount',
    when: { mode: ['show'] },
    label: 'Teams',
    choices: [2, 3, 4].map((n) => ({ value: String(n), label: `${n} Teams` })),
    default: '2',
  },
  {
    id: 'columns',
    when: { mode: ['show'], tafel: [''] },
    label: 'Kategorien',
    description: 'So viele Spalten hat die Tafel höchstens. Sie hat weniger, wenn der Stoff nicht reicht.',
    choices: [3, 4, 5, 6].map((n) => ({ value: String(n), label: String(n) })),
    default: '5',
  },
  {
    id: 'joker',
    when: { mode: ['show'], tafel: [''] },
    label: 'Joker-Felder',
    description: 'Ohne Frage: Das Team an der Reihe bekommt die Punkte. Höchstens eines je Kategorie.',
    choices: [0, 1, 2, 3].map((n) => ({ value: String(n), label: n === 0 ? 'Keine' : String(n) })),
    default: '2',
  },
  {
    id: 'actions',
    when: { mode: ['show'], tafel: [''] },
    label: 'Aktionsfelder',
    description: 'Statt einer Frage ein kleines Spiel für alle Teams, z. B. Pantomime oder Kopfrechnen. Höchstens eines je Kategorie.',
    choices: [0, 1, 2, 3].map((n) => ({ value: String(n), label: n === 0 ? 'Keine' : String(n) })),
    default: '0',
  },
  {
    id: 'seconds',
    label: 'Antwortzeit am Handy',
    description: 'Zeit zum Wählen; zum Tippen und Schätzen gibt es mehr. Gilt nur, wenn mit Handys gespielt wird. Battle Royale: ohne Frist gilt 20 s.',
    choices: [
      { value: '10', label: '10 s' },
      { value: '20', label: '20 s' },
      { value: '30', label: '30 s' },
      { value: '45', label: '45 s' },
      { value: '0', label: 'ohne Frist' },
    ],
    default: String(DEFAULT_SECONDS),
  },
  {
    // Setzt allein der Spieleserver beim Start (`featureOptions`, Freigabe `grosser-preis-freitext`).
    id: 'freitext',
    label: 'Antworten an die Wand',
    hidden: true,
    choices: [
      { value: 'aus', label: 'aus' },
      { value: 'an', label: 'an' },
    ],
    default: 'aus',
  },
  {
    // Eigene Tafel (füllt die Oberfläche, `ui/BoardPicker.tsx`): ersetzt Lernstoff, Kategorien und Joker.
    id: 'tafel',
    label: 'Eigene Tafel',
    hidden: true,
    privateOnly: true,
    pattern: '[\\s\\S]*',
    maxLength: BOARD_OPTION_MAX,
    validate: (value) => value === '' || decodeBoard(value) !== null,
    redact: redactBoard,
    choices: [{ value: '', label: 'keine' }],
    default: '',
  },
  { ...TEXT_TOLERANCE_OPTION, choices: [...TEXT_TOLERANCE_OPTION.choices] },
  learnOptionSpec(['choice'], LEARN_MIN),
  teamOption(),
];

const range = (n: number): number[] => Array.from({ length: n }, (_, i) => i);

/** Teams aus der Lobby (Option `teams`, ein Eintrag je Platz; der der Leitung zählt nicht), sonst reihum. */
function seatTeamsOf(seats: number, teamCount: number, raw: unknown): (number | null)[] {
  const parsed = typeof raw === 'string' && raw ? raw.split(',').map(Number) : [];
  const valid = parsed.length === seats && parsed.every((t, seat) => seat === LEADER || (Number.isInteger(t) && t >= 0 && t < teamCount));
  return range(seats).map((seat) => (seat === LEADER ? null : valid ? parsed[seat]! : (seat - 1) % teamCount));
}

/** Reihenfolge-Fragen (#2297): Lösung, falsche Reihenfolgen und die gemischten Teile aus dem Seed-Rng. */
function ordered({ order, ...question }: PrizeQuestion, rng: Rng): PrizeQuestion {
  if (!order) return question;
  return { ...question, answer: orderAnswer(order), wrong: wrongOrders(order, rng), tool: orderToolCode(shuffleOrder(order, rng)) };
}

/** Die angezeigten (gemischten) Teile einer Reihenfolge-Frage, sonst null. */
export function orderPartsOf(question: Pick<BoardQuestion, 'tool'>): string[] | null {
  const tool = question.tool ? parseAnswerTool(question.tool) : null;
  return tool?.kind === 'reihenfolge' ? tool.task.parts : null;
}

/** Name einer Antwortart; Reihenfolge-Fragen werden gelegt statt getippt. */
export const modeName = (mode: AskMode, question: Pick<BoardQuestion, 'tool'> | null | undefined): string => (mode === 'typed' && question && orderPartsOf(question) ? 'Reihenfolge' : MODE_NAMES[mode]);

function boardQuestion(source: PrizeQuestion, rng: Rng): BoardQuestion {
  const question = ordered(source, rng);
  const answers = [question.answer, ...(question.wrong ?? [])].map((a) => a.trim());
  const usable = answers.length > 1 && new Set(answers).size === answers.length;
  const order = rng.shuffle(range(answers.length));
  const input = typedQuestionFlags({ options: answers, correct: 0 });
  return { ...question, ...(usable ? { options: order.map((i) => answers[i]!), correct: order.indexOf(0) } : {}), input };
}

/** Antwortart einer Battle-Royale-Frage; null, wenn sie am Handy nicht zu beantworten ist. */
export function royaleModeOf(question: BoardQuestion): AskMode | null {
  const modes = modesOf(question);
  // Aufgaben mit eigenem Werkzeug werden getippt, Zahlen geschätzt, sonst wird gewählt oder getippt.
  if (question.tool && modes.includes('typed')) return 'typed';
  return (['estimate', 'choice', 'typed'] as const).find((mode) => modes.includes(mode)) ?? null;
}

/** Die Fragen einer eigenen Tafel für die Battle Royale; der Punktwert ist die Stufe. */
const boardSource = (board: PrizeBoard): SourceQuestion[] =>
  board.categories.flatMap((category, column) =>
    // Fragen mit Datei fallen weg: Die Handys haben sie nicht.
    category.entries.flatMap((entry, row) => (entry.joker || entry.media || entry.action !== undefined ? [] : [{ ...boardEntryQuestion(entry, column, row), level: entry.points / 20 }])),
  );

const boardEntryQuestion = (entry: PrizeBoard['categories'][number]['entries'][number], column: number, row: number): PrizeQuestion => ({
  id: `t${column}.${row}`,
  question: entry.question,
  answer: entry.answer,
  ...(entry.order ? { order: entry.order } : {}),
  ...(entry.wrong.length ? { wrong: entry.wrong } : {}),
  ...(entry.info ? { info: entry.info } : {}),
  ...(entry.media ? { media: entry.media } : {}),
  ...(entry.spot ? { spot: true } : {}),
});

/** Fragen für die Battle Royale: zufällig gezogen, dann nach Stufe aufsteigend. */
function royalePile(opts: Options, rng: Rng): BoardQuestion[] {
  const board = decodeBoard(opts.tafel);
  return rng
    .shuffle(board ? boardSource(board) : questionSource(opts.lern))
    .map(({ category: _category, level = 3, ...question }) => ({ level, question: boardQuestion(question, rng) }))
    .filter((entry) => royaleModeOf(entry.question) !== null)
    .slice(0, ROYALE_QUESTIONS)
    .sort((a, b) => a.level - b.level)
    .map((entry) => entry.question);
}

function royaleSetup(seats: number, opts: Options, rng: Rng): PrizeState | null {
  const maxLives = [1, 3, 5].includes(Number(opts.lives)) ? Number(opts.lives) : DEFAULT_LIVES;
  const pile = royalePile(opts, rng);
  // Keine Frage am Handy beantwortbar (nur bei eigenen Tafeln möglich): dann Quizshow.
  if (pile.length === 0) return null;
  return {
    seats,
    teamCount: 0,
    seatTeams: new Array<null>(seats).fill(null),
    categories: [],
    scores: [],
    turn: 0,
    open: null,
    phase: 'ready',
    seconds: Number(opts.seconds ?? DEFAULT_SECONDS) || DEFAULT_SECONDS,
    textLevel: textToleranceOf(opts.tippfehler),
    freeText: false,
    ask: null,
    activity: null,
    royale: { maxLives, lives: range(seats).map((seat) => (seat === LEADER ? 0 : maxLives)), question: null, pile, number: 0, total: pile.length, lost: [], spared: false },
  };
}

/** Tafel aus Lernstoff oder Kompendium, mit zufälligen Joker-Feldern. */
function drawnCategories(opts: Options, rng: Rng): Category[] {
  const columns = buildColumns(questionSource(opts.lern), Math.min(6, Math.max(3, Number(opts.columns ?? 5) || 5)), rng);
  const categories: Category[] = columns.map((column) => ({
    name: column.name,
    cells: column.questions.map((question, row) => ({ value: VALUES[row]!, done: false, joker: false, question: boardQuestion(question, rng), awarded: [] })),
  }));
  const jokers = Math.min(categories.length, Math.max(0, Number(opts.joker ?? 2) || 0));
  for (const column of rng.shuffle(range(categories.length)).slice(0, jokers)) {
    const cell = categories[column]!.cells[rng.int(categories[column]!.cells.length)]!;
    cell.joker = true;
    cell.question = null;
  }
  const actions = Math.min(categories.length, Math.max(0, Number(opts.actions ?? 0) || 0));
  if (actions > 0) {
    const games = rng.shuffle([...ACTIONS]);
    for (const [i, column] of rng.shuffle(range(categories.length)).slice(0, actions).entries()) {
      const free = categories[column]!.cells.filter((cell) => !cell.joker);
      const cell = free[rng.int(free.length)]!;
      cell.question = null;
      Object.assign(cell, actionCell(games[i]!.id, rng));
    }
  }
  return categories;
}

const actionCell = (action: BoardAction, rng: Rng): Pick<Cell, 'action' | 'tasks'> => ({ action, ...(actionInfo(action).math ? { tasks: mathTasks(rng) } : {}) });

/** Eigene Tafel: Spalten, Werte, Joker- und Aktionsfelder genau wie gebaut. */
const boardCategories = (board: PrizeBoard, rng: Rng): Category[] =>
  board.categories.map((category, column) => ({
    name: category.name,
    cells: category.entries.map((entry, row) => ({
      value: entry.points,
      done: false,
      joker: entry.joker === true,
      question: entry.joker || entry.action !== undefined ? null : boardQuestion(boardEntryQuestion(entry, column, row), rng),
      awarded: [],
      ...(entry.action !== undefined ? actionCell(entry.action, rng) : {}),
    })),
  }));

export function setup(seats: number, opts: Options, seed: string): PrizeState {
  const rng = Rng.fromSeed(seed, meta.id);
  // Erst ab zwei Mitspielern gibt es etwas auszuscheiden.
  const royale = opts.mode === 'royale' && seats >= 3 ? royaleSetup(seats, opts, rng) : null;
  if (royale) return royale;
  const teamCount = Math.min(4, Math.max(2, Number(opts.teamCount ?? 2) || 2));
  const board = decodeBoard(opts.tafel);
  const categories = board ? boardCategories(board, rng) : drawnCategories(opts, rng);
  return {
    seats,
    teamCount,
    seatTeams: seatTeamsOf(seats, teamCount, opts[TEAM_OPTION_ID]),
    categories,
    scores: new Array<number>(teamCount).fill(0),
    turn: 0,
    open: null,
    phase: 'board',
    seconds: Number(opts.seconds ?? DEFAULT_SECONDS) || 0,
    textLevel: textToleranceOf(opts.tippfehler),
    freeText: opts.freitext === 'an',
    ask: null,
    royale: null,
    activity: null,
  };
}

export const openCell = (state: Pick<PrizeState, 'categories' | 'open'>): Cell | null => (state.open ? state.categories[state.open.column]!.cells[state.open.row]! : null);

/** Dauer der Uhr beim offenen Aktionsfeld in Millisekunden; 0: Stoppuhr. */
export const durationMs = (state: Pick<PrizeState, 'categories' | 'open'>): number => actionInfo(openCell(state)!.action!).seconds * 1000;

const newActivity = (state: PrizeState, action: BoardAction): Activity => ({
  tally: new Array<number>(state.teamCount).fill(0),
  clock: { running: false, ms: actionInfo(action).seconds * 1000 },
  times: new Array<number | null>(state.teamCount).fill(null),
  level: 0,
  task: 0,
});

/** Die erlaubten Züge beim offenen Aktionsfeld, ohne Abbrechen und Beenden. */
function actionMoves(state: PrizeState): PrizeMove[] {
  const { clock, tally, level, task } = state.activity!;
  const duration = durationMs(state);
  const teams = range(state.teamCount);
  return [
    ...(!clock.running && (duration === 0 || clock.ms > 0) ? ([{ type: 'clock', act: 'start' }] as PrizeMove[]) : []),
    ...(clock.running ? ([{ type: 'clock', act: 'pause', ms: clock.ms }] as PrizeMove[]) : []),
    ...(clock.running || clock.ms !== duration ? ([{ type: 'clock', act: 'reset' }] as PrizeMove[]) : []),
    ...(clock.running && duration > 0 ? ([{ type: 'timeUp' }] as PrizeMove[]) : []),
    ...teams.flatMap((team): PrizeMove[] => [
      ...(tally[team]! < TALLY_MAX ? ([{ type: 'tally', team, delta: 1 }] as PrizeMove[]) : []),
      ...(tally[team]! > 0 ? ([{ type: 'tally', team, delta: -1 }] as PrizeMove[]) : []),
      ...(duration === 0 && (clock.running || clock.ms > 0) ? ([{ type: 'time', team, ms: clock.ms }] as PrizeMove[]) : []),
    ]),
    ...(openCell(state)!.tasks
      ? [
          ...(task + 1 < MATH_TASKS ? [{ level, task: task + 1 }] : []),
          ...(task > 0 ? [{ level, task: task - 1 }] : []),
          ...range(MATH_LEVELS.length).flatMap((other) => (other === level ? [] : [{ level: other, task: 0 }])),
        ].map((to): PrizeMove => ({ type: 'task', ...to }))
      : []),
    ...teamSets(state.teamCount).map((winners): PrizeMove => ({ type: 'award', teams: winners })),
  ];
}

export const playerSeats = (state: Pick<PrizeState, 'seats'>): SeatId[] => range(state.seats).filter((seat) => seat !== LEADER);

/** Die Frage, um die es gerade geht: aus dem offenen Feld oder die laufende der Battle Royale. */
export const currentQuestion = (state: Pick<PrizeState, 'categories' | 'open' | 'royale'>): BoardQuestion | null => (state.royale ? state.royale.question : (openCell(state)?.question ?? null));

/** Wer in der Battle Royale noch Leben hat. */
export const survivors = (state: Pick<PrizeState, 'seats' | 'royale'>): SeatId[] => playerSeats(state).filter((seat) => (state.royale?.lives[seat] ?? 0) > 0);

/** Battle Royale: Nach dieser Frage kommt keine mehr. */
export const royaleOver = (state: Pick<PrizeState, 'seats' | 'royale'>): boolean => survivors(state).length <= 1 || state.royale!.number >= state.royale!.total;

/** Die Plätze mit den meisten Leben (alle bei Gleichstand). */
export function royaleWinners(state: Pick<PrizeState, 'seats' | 'royale'>): SeatId[] {
  const lives = state.royale!.lives;
  const best = Math.max(0, ...playerSeats(state).map((seat) => lives[seat]!));
  return playerSeats(state).filter((seat) => lives[seat] === best);
}

/** Alle Teams, die Mitspieler haben. */
const teamsWithPlayers = (state: PrizeState): number[] => range(state.teamCount).filter((team) => state.seatTeams.includes(team));

const canBuzz = (state: PrizeState, seat: SeatId): boolean => {
  const team = state.seatTeams[seat];
  const ask = state.ask;
  return state.phase === 'buzz' && ask !== null && team !== null && team !== undefined && !ask.locked.includes(team) && !ask.queue.some((s) => state.seatTeams[s] === team);
};

const waiting = (state: PrizeState): SeatId[] =>
  state.phase === 'collect' && state.ask ? (state.royale ? survivors(state) : playerSeats(state)).filter((seat) => state.ask!.answers[seat] === null) : [];

export function currentPlayers(state: PrizeState): Actor[] {
  if (state.phase === 'finished') return [];
  if (state.royale && state.phase === 'solution') return [LEADER, 'system'];
  if (state.phase === 'buzz') return [LEADER, ...playerSeats(state).filter((seat) => canBuzz(state, seat))];
  if (state.phase !== 'collect') return [LEADER];
  const open = waiting(state);
  return [LEADER, ...open, ...(state.ask!.ms > 0 || open.length === 0 ? (['system'] as const) : [])];
}

/** Die Wege, die offene Frage an den Handys zu beantworten. */
export function askModes(state: PrizeState): AskMode[] {
  const question = openCell(state)?.question;
  return question && state.seats >= 2 ? modesOf(question) : [];
}

function modesOf(question: BoardQuestion): AskMode[] {
  const typable = canTypeAnswer({ correct: question.answer, ...(question.tool ? { tool: question.tool } : {}), ...(question.aliases ? { aliases: question.aliases } : {}) });
  // „Stelle im Bild zeigen“: Die Handys haben das Bild nicht, geantwortet wird mündlich.
  if (question.spot) return ['buzz'];
  return [
    ...(question.options ? (['choice'] as const) : []),
    ...(typable ? (['typed'] as const) : []),
    ...(isNumberAnswer(question.answer) ? (['estimate'] as const) : []),
    'buzz',
  ];
}

export const askMs = (seconds: number, mode: AskMode, tool?: string): number =>
  mode === 'buzz' ? 0 : Math.round(seconds * 1000 * (mode === 'typed' ? answerTimeFactor(tool, true) : mode === 'estimate' ? 1.5 : 1));

/** Zahl einer Schätzung oder Lösung, sonst null. */
export function numberOf(text: string): number | null {
  const value = parseRational(mathToPlain(text).trim().replace(/^≈\s*/, ''));
  return value ? value.n / value.d : null;
}

/** Alle Auswahlen von Teams, die leere zuerst. */
const teamSets = (count: number): number[][] => range(1 << count).map((mask) => range(count).filter((t) => mask & (1 << t)));

/** Punkte je Team beim Teilen, gerundet. */
export const share = (value: number, teams: number): number => (teams > 0 ? Math.round(value / teams) : 0);

const median = (list: number[]): number => {
  const sorted = [...list].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
};

/** Stand und Punktevorschlag aus den Antworten. */
function scored(state: PrizeState, ask: Ask): Ask {
  const value = openCell(state)!.value;
  const members = range(state.teamCount).map((team) => playerSeats(state).filter((seat) => state.seatTeams[seat] === team));
  let tally: TeamTally[] = members.map((seats) => ({ right: seats.filter((s) => ask.answers[s]?.ok).length, of: seats.length }));
  let base = tally.map((t) => (t.of > 0 ? Math.round((value * t.right) / t.of) : 0));
  if (ask.mode === 'buzz') base = range(state.teamCount).map((team) => (ask.winner === team ? value : 0));
  if (ask.mode === 'estimate') {
    const solution = numberOf(openCell(state)!.question!.answer)!;
    const guesses = members.map((seats) => seats.flatMap((s) => (ask.answers[s]?.value != null ? [numberOf(ask.answers[s]!.value!)!] : [])));
    tally = members.map((seats, team) => ({ right: 0, of: seats.length, ...(guesses[team]!.length ? { guess: median(guesses[team]!) } : {}) }));
    // Abstände auf neun Stellen, damit gleich weit (0,4 und 0,6 um 0,5) auch gleich weit bleibt.
    const off = tally.map((t) => (t.guess === undefined ? Infinity : Number(Math.abs(t.guess - solution).toPrecision(9))));
    const best = Math.min(...off);
    base = off.map((d) => (d === best && best !== Infinity ? value : 0));
  }
  const points = base.map((p, team) => Math.min(value, Math.max(0, p + (ask.extra[team] ?? 0))));
  return { ...ask, tally, points };
}

export function legalMoves(state: PrizeState, actor: Actor): PrizeMove[] {
  if (state.phase === 'finished') return [];
  if (actor === 'system') {
    if (state.royale && state.phase === 'solution') return [{ type: 'next' }];
    if (state.phase !== 'collect') return [];
    return [{ type: 'close' }];
  }
  if (actor !== LEADER) {
    const ask = state.ask;
    if (canBuzz(state, actor)) return [{ type: 'buzz' }];
    if (!ask || state.phase !== 'collect' || !waiting(state).includes(actor)) return [];
    // Getippt: ein Beispielzug; erlaubt ist jeder kurze Text (isLegal), die Lösung steht nicht in den Zügen.
    if (ask.mode === 'choice') return [...currentQuestion(state)!.options!.map((_, option): PrizeMove => ({ type: 'choose', option })), { type: 'skip' }];
    return [{ type: 'text', text: ask.mode === 'estimate' ? '0' : '?' }, { type: 'skip' }];
  }
  const finish: PrizeMove = { type: 'finish' };
  const cancel: PrizeMove = { type: 'cancel' };
  if (state.royale) {
    const main: PrizeMove = { type: state.phase === 'ready' ? 'start' : state.phase === 'collect' ? 'reveal' : 'next' };
    return [main, finish];
  }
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
      return [{ type: 'reveal' }, ...askModes(state).map((mode): PrizeMove => ({ type: 'ask', mode })), cancel, finish];
    case 'collect':
      return [{ type: 'reveal' }, cancel, finish];
    case 'buzz':
      return [...(state.ask!.queue.length > 0 ? ([{ type: 'judge', ok: true }, { type: 'judge', ok: false }] as PrizeMove[]) : []), { type: 'reveal' }, cancel, finish];
    case 'joker':
      return [{ type: 'award', teams: [state.turn] }, cancel, finish];
    case 'action':
      return [...actionMoves(state), cancel, finish];
    case 'solution': {
      const ask = state.ask;
      if (!ask) return [...teamSets(state.teamCount).map((teams): PrizeMove => ({ type: 'award', teams })), cancel, finish];
      const value = openCell(state)!.value;
      return [
        { type: 'apply' },
        ...range(state.teamCount).flatMap((team): PrizeMove[] => [
          ...(ask.points[team]! < value ? ([{ type: 'points', team, delta: ADJUST_STEP }] as PrizeMove[]) : []),
          ...(ask.points[team]! > 0 ? ([{ type: 'points', team, delta: -ADJUST_STEP }] as PrizeMove[]) : []),
        ]),
        ...(ask.mode === 'choice' || ask.mode === 'typed' ? playerSeats(state).flatMap((seat): PrizeMove[] => (ask.answers[seat] ? [{ type: 'mark', seat }] : [])) : []),
        // Schätzungen sind nur Zahlen und gehen auch ohne Freigabe an die Wand.
        ...(ask.mode === 'estimate' || (ask.mode === 'typed' && state.freeText) ? playerSeats(state).flatMap((seat): PrizeMove[] => (ask.answers[seat] ? [{ type: 'release', seat }] : [])) : []),
        cancel,
        finish,
      ];
    }
    case 'ready':
      return [];
  }
}

export function isLegal(state: PrizeState, actor: Actor, move: PrizeMove): boolean {
  if (!move || typeof move !== 'object') return false;
  const moves = legalMoves(state, actor);
  if (move.type === 'text') {
    if (!moves.some((m) => m.type === 'text') || !isTypedText(move.text)) return false;
    return state.ask!.mode !== 'estimate' || numberOf(move.text) !== null;
  }
  // Die Uhr läuft auf dem Gerät der Leitung: Sie nennt die angehaltene Zeit selbst.
  if ((move.type === 'clock' && move.act === 'pause') || move.type === 'time') {
    const max = state.activity ? durationMs(state) || WATCH_MAX_MS : 0;
    if (!Number.isInteger(move.ms) || move.ms! < 0 || move.ms! > max) return false;
    return moves.some((m) => canonicalJson({ ...m, ms: move.ms }) === canonicalJson(move));
  }
  const text = canonicalJson(move);
  return moves.some((m) => canonicalJson(m) === text);
}

/** Antwort eines Platzes eintragen. */
function answered(state: PrizeState, seat: SeatId, answer: Answer): PrizeState {
  return { ...state, ask: { ...state.ask!, answers: state.ask!.answers.map((a, i) => (i === seat ? answer : a)) } };
}

const toSolution = (state: PrizeState, ask: Ask): PrizeState => ({ ...state, phase: 'solution', ask: scored(state, ask) });

const newAsk = (state: PrizeState, mode: AskMode, tool?: string): Ask => ({
  mode,
  ms: askMs(state.seconds, mode, tool),
  answers: new Array<Answer | null>(state.seats).fill(null),
  queue: [],
  locked: [],
  winner: null,
  tally: [],
  extra: new Array<number>(state.teamCount).fill(0),
  points: [],
});

/** Battle Royale: die nächste Frage stellen oder, wenn es keine mehr gibt, beenden. */
function nextQuestion(state: PrizeState, events: GameEvent[]): PrizeState {
  const royale = state.royale!;
  const [question, ...pile] = royale.pile;
  if (!question || (royale.number > 0 && royaleOver(state))) return royaleEnd(state, events);
  events.push({ type: 'asked' });
  return {
    ...state,
    phase: 'collect',
    ask: newAsk(state, royaleModeOf(question)!, question.tool),
    royale: { ...royale, question, pile, number: royale.number + 1, lost: [], spared: false },
  };
}

function royaleEnd(state: PrizeState, events: GameEvent[]): PrizeState {
  events.push({ type: 'gameOver' });
  return { ...state, phase: 'finished', ask: null, royale: { ...state.royale!, question: null, pile: [] } };
}

/**
 * Wer bei dieser Frage ein Leben verliert: falsch oder ohne Antwort. Beim Schätzen ohne Antwort und unter den übrigen nur die
 * am weitesten entfernte Gruppe – nicht, wenn alle gleich weit liegen.
 */
function losers(state: PrizeState): SeatId[] {
  const ask = state.ask!;
  const alive = survivors(state);
  if (ask.mode !== 'estimate') return alive.filter((seat) => !ask.answers[seat]?.ok);
  const solution = numberOf(state.royale!.question!.answer)!;
  const off = new Map(alive.flatMap((seat) => {
    const value = ask.answers[seat]?.value;
    return value == null ? [] : [[seat, Number(Math.abs(numberOf(value)! - solution).toPrecision(9))] as const];
  }));
  const far = Math.max(...off.values());
  const near = Math.min(...off.values());
  return alive.filter((seat) => !off.has(seat) || (far > near && off.get(seat) === far));
}

/** Battle Royale auswerten. Verlören alle Verbliebenen ihr letztes Leben, verliert keiner. */
function royaleReveal(state: PrizeState): PrizeState {
  const royale = state.royale!;
  const alive = survivors(state);
  const hit = losers(state);
  const spared = alive.length > 0 && alive.every((seat) => hit.includes(seat) && royale.lives[seat] === 1);
  const lost = spared ? [] : hit;
  return { ...state, phase: 'solution', royale: { ...royale, lives: royale.lives.map((n, seat) => (lost.includes(seat) ? n - 1 : n)), lost, spared } };
}

/** Feld werten und zurück zur Tafel. */
function close(state: PrizeState, points: number[], events: GameEvent[]): PrizeState {
  const { column, row } = state.open!;
  const awarded = range(state.teamCount).filter((team) => points[team]! > 0);
  const categories = state.categories.map((category, c) =>
    c !== column ? category : { ...category, cells: category.cells.map((cell, r) => (r !== row ? cell : { ...cell, done: true, awarded })) },
  );
  const over = categories.every((category) => category.cells.every((cell) => cell.done));
  events.push({ type: 'awarded', ok: awarded.length > 0 });
  if (over) events.push({ type: 'gameOver' });
  return {
    ...state,
    categories,
    scores: state.scores.map((s, t) => s + points[t]!),
    turn: (state.turn + 1) % state.teamCount,
    open: null,
    ask: null,
    activity: null,
    phase: over ? 'finished' : 'board',
  };
}

export function applyMove(state: PrizeState, actor: Actor, move: PrizeMove): MoveResult<PrizeState> {
  if (!isLegal(state, actor, move)) throw new Error('Unerlaubter Zug.');
  const events: GameEvent[] = [];
  const next = (patch: Partial<PrizeState>): MoveResult<PrizeState> => ({ state: { ...state, ...patch }, events });
  const activity = (patch: Partial<Activity>) => next({ activity: { ...state.activity!, ...patch } });
  switch (move.type) {
    case 'pick': {
      const { joker, action } = state.categories[move.column]!.cells[move.row]!;
      events.push({ type: joker ? 'joker' : 'picked' });
      const open = { column: move.column, row: move.row };
      if (action !== undefined) return next({ open, phase: 'action', activity: newActivity(state, action) });
      return next({ open, phase: joker ? 'joker' : 'question' });
    }
    case 'clock': {
      const { clock } = state.activity!;
      if (move.act === 'start') return activity({ clock: { running: true, ms: clock.ms } });
      return activity({ clock: { running: false, ms: move.act === 'pause' ? move.ms : durationMs(state) }, ...(move.act === 'reset' ? { times: state.activity!.times.map(() => null) } : {}) });
    }
    case 'timeUp':
      events.push({ type: 'timeUp' });
      return activity({ clock: { running: false, ms: 0 } });
    case 'tally':
      return activity({ tally: state.activity!.tally.map((n, t) => (t === move.team ? n + move.delta : n)) });
    case 'time':
      return activity({ times: state.activity!.times.map((n, t) => (t === move.team ? move.ms : n)) });
    case 'task':
      return activity({ level: move.level, task: move.task });
    case 'ask': {
      events.push({ type: 'asked' });
      return next({ phase: move.mode === 'buzz' ? 'buzz' : 'collect', ask: newAsk(state, move.mode, openCell(state)!.question!.tool) });
    }
    case 'start':
    case 'next':
      return { state: nextQuestion(state, events), events };
    case 'choose': {
      const question = currentQuestion(state)!;
      events.push({ type: 'answered' });
      return { state: answered(state, actor as SeatId, { value: String(move.option), ok: move.option === question.correct }), events };
    }
    case 'text': {
      const question = currentQuestion(state)!;
      const text = move.text.trim();
      const ok =
        state.ask!.mode === 'typed'
          ? checkTypedChoice(text, { options: [question.answer, ...(question.wrong ?? [])], correct: 0, ...(question.aliases ? { aliases: question.aliases } : {}), ...(question.strict ? { strict: true } : {}), ...(question.typing ? { typing: question.typing } : {}) }, state.textLevel)
          : null;
      events.push({ type: 'answered' });
      return { state: answered(state, actor as SeatId, { value: text, ok }), events };
    }
    case 'skip':
      return { state: answered(state, actor as SeatId, { value: null, ok: false }), events };
    case 'buzz':
      events.push({ type: 'buzzed', seat: actor as SeatId });
      return next({ ask: { ...state.ask!, queue: [...state.ask!.queue, actor as SeatId] } });
    case 'judge': {
      const ask = state.ask!;
      const team = state.seatTeams[ask.queue[0]!]!;
      events.push({ type: 'judged', ok: move.ok });
      if (move.ok) return { state: toSolution(state, { ...ask, winner: team }), events };
      const rest: Ask = { ...ask, queue: ask.queue.slice(1), locked: [...ask.locked, team] };
      // Alle Teams lagen falsch: auflösen.
      if (teamsWithPlayers(state).every((t) => rest.locked.includes(t))) return { state: toSolution(state, rest), events };
      return next({ ask: rest });
    }
    case 'close':
    case 'reveal':
      events.push({ type: 'revealed' });
      if (state.royale) return { state: royaleReveal(state), events };
      return { state: state.ask ? toSolution(state, state.ask) : { ...state, phase: 'solution' }, events };
    case 'points': {
      // Vom sichtbaren Vorschlag aus ändern, auch wenn er schon an der Grenze 0 oder beim Feldwert stand.
      const ask = state.ask!;
      const base = scored(state, { ...ask, extra: ask.extra.map((e, t) => (t === move.team ? 0 : e)) }).points[move.team]!;
      const target = Math.min(openCell(state)!.value, Math.max(0, ask.points[move.team]! + move.delta));
      events.push({ type: 'adjusted' });
      return next({ ask: scored(state, { ...ask, extra: ask.extra.map((e, t) => (t === move.team ? target - base : e)) }) });
    }
    case 'mark': {
      const ask = state.ask!;
      const answers = ask.answers.map((a, i) => (i === move.seat && a ? { ...a, ok: !a.ok } : a));
      events.push({ type: 'adjusted' });
      return next({ ask: scored(state, { ...ask, answers }) });
    }
    case 'release': {
      const ask = state.ask!;
      const answers = ask.answers.map((a, i) => (i === move.seat && a ? { ...a, released: !a.released } : a));
      return next({ ask: { ...ask, answers } });
    }
    case 'apply':
      return { state: close(state, state.ask!.points, events), events };
    case 'award': {
      const points = share(openCell(state)!.value, move.teams.length);
      return { state: close(state, range(state.teamCount).map((t) => (move.teams.includes(t) ? points : 0)), events), events };
    }
    case 'cancel':
      events.push({ type: 'cancelled' });
      return next({ open: null, ask: null, activity: null, phase: 'board' });
    case 'adjust':
      events.push({ type: 'adjusted' });
      return next({ scores: state.scores.map((s, t) => (t === move.team ? s + move.delta : s)) });
    case 'turn':
      events.push({ type: 'turnSet' });
      return next({ turn: move.team });
    case 'finish':
      if (state.royale) return { state: royaleEnd(state, events), events };
      events.push({ type: 'gameOver' });
      return next({ open: null, ask: null, activity: null, phase: 'finished' });
  }
}

/** Die offene Frage für alle außer der Leitung: ohne Lösung, bis aufgedeckt ist. */
function hiddenQuestion(state: PrizeState, question: BoardQuestion): BoardQuestion {
  const { id, question: text, image, media, tool, form, hint, options: answers, input } = question;
  const collecting = state.phase === 'collect' ? state.ask!.mode : null;
  return {
    id,
    question: text,
    answer: '',
    ...(image ? { image } : {}),
    // Nur die zufällige Kennung: Andere Geräte zeigen damit den Hinweis.
    ...(media ? { media } : {}),
    ...(tool ? { tool } : {}),
    ...(collecting === 'typed' ? { ...(form ? { form } : {}), ...(hint ? { hint } : {}), ...(input ? { input } : {}) } : {}),
    ...(collecting === 'choice' && answers ? { options: answers, correct: -1 } : {}),
  };
}

export function playerView(state: PrizeState, seat: SeatId | 'spectator'): PrizeState {
  if (seat === LEADER) return state;
  const solved = state.phase === 'solution';
  const royale = state.royale;
  return {
    ...state,
    royale: royale && { ...royale, pile: [], question: !royale.question || solved ? royale.question : hiddenQuestion(state, royale.question) },
    categories: state.categories.map((category, c) => ({
      ...category,
      cells: category.cells.map((cell, r) => {
        const open = state.open?.column === c && state.open.row === r;
        const { action, tasks, ...plain } = cell;
        if (!open) return { ...plain, joker: false, question: null };
        // Kopfrechnen: nur die gezeigte Aufgabe, ohne Lösung.
        if (tasks) {
          const { level, task } = state.activity!;
          return { ...plain, action: action!, tasks: tasks.map((list, l) => list.map((t, i) => (l === level && i === task ? { prompt: t.prompt, answer: '' } : { prompt: '', answer: '' }))) };
        }
        if (!cell.question || solved) return cell;
        return { ...cell, question: hiddenQuestion(state, cell.question) };
      }),
    })),
    // Fremde Antworten bleiben verborgen (nur „hat geantwortet“); gezeigt wird, was die Leitung freigibt.
    ask: state.ask && {
      ...state.ask,
      answers: state.ask.answers.map((a, i) => {
        if (!a || i === seat) return a;
        return solved && a.released ? { value: a.value, ok: null, released: true } : { value: null, ok: null };
      }),
    },
  };
}

/** Für Bots anderer Plätze: ein Stand, dessen Sicht wieder diese ist. */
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
  if (state.royale) {
    const winners = royaleWinners(state);
    const lives = state.royale.lives[winners[0]!] ?? 0;
    const reason = `${lives} Leben übrig`;
    return winners.length === playerSeats(state).length ? { kind: 'draw', reason } : { kind: 'win', winners, reason };
  }
  const top = leadingTeams(state);
  const winners = state.seatTeams.flatMap((team, seat) => (team !== null && top.includes(team) ? [seat] : []));
  const reason = `${top.map(teamName).join(' und ')}: ${state.scores[top[0]!]} Punkte`;
  // Ohne Mitspieler-Plätze gewinnt kein Platz: Die Leitung soll weder Sieg noch Niederlage gutgeschrieben bekommen.
  return winners.length === 0 || top.length === state.teamCount ? { kind: 'draw', reason } : { kind: 'win', winners, reason };
}

/** Eigene Tafeln dürfen einen Wert doppelt haben: dann nennt der Zugtext die Stelle. */
export function cellSuffix(category: Category, row: number): string {
  const value = category.cells[row]?.value;
  const same = category.cells.flatMap((cell, r) => (cell.value === value ? [r] : []));
  return same.length > 1 ? ` (${same.indexOf(row) + 1}. Feld)` : '';
}

export function describeMove(view: PrizeState, move: PrizeMove): string {
  switch (move.type) {
    case 'start':
      return 'Battle Royale starten';
    case 'next':
      return royaleOver(view) ? 'Zur Siegerehrung' : 'Nächste Frage';
    case 'pick': {
      const category = view.categories[move.column];
      const value = category?.cells[move.row]?.value ?? 0;
      const twice = category && view.categories.filter((c) => c.name === category.name).length > 1;
      return `${category?.name ?? `Spalte ${move.column + 1}`}${twice ? ` (Spalte ${move.column + 1})` : ''} für ${value} Punkte${category ? cellSuffix(category, move.row) : ''} öffnen`;
    }
    case 'ask':
      return move.mode === 'buzz' ? 'Buzzer freigeben' : `Antworten sammeln: ${modeName(move.mode, currentQuestion(view))}`;
    case 'reveal':
      return view.phase === 'collect' ? 'Antworten auswerten' : 'Lösung zeigen';
    case 'judge':
      return move.ok ? 'Richtig' : 'Falsch';
    case 'points':
      return `${teamName(move.team)}: Vorschlag ${move.delta > 0 ? '+' : '−'}${Math.abs(move.delta)}`;
    case 'mark':
      return `Antwort von Platz ${move.seat + 1} anders werten`;
    case 'release':
      return `Antwort von Platz ${move.seat + 1} ${view.ask?.answers[move.seat]?.released ? 'verbergen' : 'allen zeigen'}`;
    case 'apply':
      return 'Punkte übernehmen';
    case 'choose': {
      const text = currentQuestion(view)?.options?.[move.option];
      return text ? `Antwort „${text}“ wählen` : `Antwort ${move.option + 1} wählen`;
    }
    case 'text':
      // Ohne die Prüfsumme der Werkzeuge „Reihenfolge“ und „Satz“.
      return `Antwort „${move.text.replace(/ ⟨[0-9a-f]{8}⟩$/, '')}“ abschicken`;
    case 'buzz':
      return 'Buzzer drücken';
    case 'skip':
      return 'Nicht antworten';
    case 'close':
      return 'Antwortzeit ist um';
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
    case 'clock':
      return move.act === 'start' ? 'Uhr starten' : move.act === 'pause' ? 'Uhr anhalten' : 'Uhr neu stellen';
    case 'timeUp':
      return 'Die Zeit ist um';
    case 'tally':
      return `${teamName(move.team)}: Strich ${move.delta > 0 ? 'dazu' : 'weg'}`;
    case 'time':
      return `${teamName(move.team)}: Zeit stoppen`;
    case 'task':
      return `Rechenaufgabe ${move.task + 1} (${MATH_LEVELS[move.level]}) zeigen`;
  }
}
