/**
 * Turmbau (#1364): Klassenspiel mit Lernstoff in drei Spielarten.
 *
 * - Hochwasser (`flood`): Alle bauen gemeinsam einen Turm. Richtig setzt so viele Steine wie die gewählte Stufe,
 *   falsch lässt einen Stein des unfertigen Stockwerks bröckeln. Das Wasser steigt im Takt, erst langsam, dann
 *   schneller; die Runde endet, wenn es die Spitze erreicht (oder das Ziel geschafft ist).
 * - Wettklettern (`climb`): Jeder klettert am eigenen Turm. Richtig bringt so viele Stockwerke wie die Stufe,
 *   falsch heißt Sturz zum letzten Lager (alle fünf Stockwerke). Ende nach Zeit oder am Gipfel.
 * - Stausee (`lake`): Jeder baut am eigenen Turm auf dem Grund des leeren Beckens, das Wasser läuft für alle voll.
 *   Wen es erreicht, der ist raus; wer die Dammkrone (24 Stockwerke) erreicht, ist gerettet.
 *
 * Vor jeder Frage wählt man die Stufe (Wagnis). Die Regeln kennen keine Uhr: Alles Zeitliche läuft über den
 * Systemzug `tick` im festen Takt (`systemDelayMs`).
 */
import {
  QUIZ_BOT_KNOWS,
  Rng,
  answerModeOptions,
  checkTyped,
  decodeLearnOption,
  isLeadMove,
  leadAllowed,
  LEAD_MORE_MS,
  type LeadHook,
  type LeadMove,
  type ReviewMark,
  isTypedText,
  learnOptionSpec,
  poolTimeFactor,
  typedFieldsOf,
  typedOption,
  typedQuestionFlags,
  typedSettingOf,
  type TextTolerance,
  type TypedFields,
  type Actor,
  type BotLevel,
  type ChoiceItem,
  stemFromChoice,
  type GameEvent,
  type MoveResult,
  type Options,
  type Result,
  type SeatId,
  itemsForAnswerMode,
} from '@brett-und-blatt/engine';

export type TowerMode = 'flood' | 'climb' | 'lake';
export type Stage = 1 | 2 | 3;
export type MathTopic = 'plus20' | 'plus100' | 'times' | 'mix';
export type Tempo = 'slow' | 'normal' | 'fast';

export const STAGES: readonly Stage[] = [1, 2, 3];
/** Takt der Spielleitung: So oft steigt das Wasser und läuft die Zeit. */
export const TICK_MS = 2_000;
/** Countdown zu Beginn; so lange ruht alles. */
export const COUNTDOWN_MS = 3_000;
/** Ein Stockwerk in Tausendsteln (Wasserstand und Turmhöhe). */
export const FLOOR = 1_000;
/** Das Wasser beginnt anderthalb Stockwerke unter der Insel. */
export const WATER_START = -1_500;
/** So viele Takte hält „Wasser anhalten“ (30 Sekunden), höchstens dreimal je Runde. */
export const PAUSE_TICKS = 15;
export const MAX_PAUSES = 3;
/** „Wasser anheben“: ein halbes Stockwerk, höchstens dreimal je Runde. */
export const SURGE = 500;
export const MAX_SURGES = 3;
/** Wettklettern: alle so viele Stockwerke ein Lager. */
export const CAMP_EVERY = 5;
/** Stausee: Höhe der Dammkrone in Stockwerken; wer sie erreicht, ist gerettet. */
export const LAKE_CREST = 24;
/** Stausee: Eine richtige Antwort bringt je Stufe ein halbes Stockwerk. */
export const LAKE_STEP = 0.5;
/** Stausee: Zu Beginn liegt der Beckengrund trocken, das Wasser steht drei Stockwerke „darunter“ im Zulauf. */
export const LAKE_START = -3_000;
/** Stausee: Nach einem Fehler so viele Takte Pause. */
export const LAKE_BLOCK_TICKS = 3;
/** Stausee: Nach so vielen Takten (10 Sekunden) beginnt das Pumpen. */
export const LAKE_PUMP_TICKS = 5;
/** Eigener Lernstoff braucht so viele Auswahlfragen. */
export const TOWER_LEARN_MIN = 12;
export const learnOption = learnOptionSpec(['choice'], TOWER_LEARN_MIN);

/** Wasser: Anstieg je Takt in Tausendsteln am Anfang und Zuwachs je Takt in Hundertsteln davon (Tempo). */
const WATER_CURVE: Record<Tempo, { base: number; accel: number }> = {
  slow: { base: 47, accel: 150 },
  normal: { base: 67, accel: 217 },
  fast: { base: 94, accel: 300 },
};

/** Eine Frage auf dem Gerät eines Kindes. `answer` und `traps` stehen nur im Spielstand, nie in der Sicht. */
export interface TowerQuestion extends TypedFields {
  id: string;
  prompt: string;
  choices: string[];
  /** Index der richtigen Antwort; in der Sicht `null`. */
  answer: number | null;
  /** Typischer Fehler je Antwort (#1128) oder „-“; in der Sicht weggelassen. */
  traps?: string[];
  /** Karteikarte des Lernstoffs (für den Karteikasten). */
  row?: string;
  /** Emoji, Bilddatei oder Mathe-Bild (`figur:…`). */
  image?: string;
  stage: Stage;
  /** Nur in der Sicht beim Tippen: Hinweise für die Tastatur. */
  signs?: boolean;
  numeric?: boolean;
  words?: boolean;
}

export interface Climber {
  seat: SeatId;
  /** Spielt dieser Platz mit? (Die Spielleitung kann auch nur leiten.) */
  plays: boolean;
  phase: 'pick' | 'answer';
  stage: Stage | null;
  question: TowerQuestion | null;
  /** Bis zu diesem Takt wartet der Platz nach einem Fehler (kurze Pause). */
  blockedUntil: number;
  /** So viele Fragen hat der Platz schon bekommen (für die Reihenfolge des Stoffs). */
  asked: number;
  correct: number;
  wrong: number;
  /** Hochwasser: gesetzte Steine. */
  stones: number;
  /** Wettklettern: Höhe, letztes Lager, Stürze, höchste erreichte Höhe. */
  height: number;
  camp: number;
  falls: number;
  best: number;
  /** Stausee: Takt, in dem das Wasser den Platz erreicht hat bzw. er oben war. */
  out?: number;
  safe?: number;
  /** Nach der Antwort: richtig?, und welche Antwort richtig war (nur in der eigenen Sicht). */
  last: { ok: boolean; correct: string; stage: Stage; led?: true } | null;
}

export interface FloodState {
  /** Steine des Turms; ein Stockwerk hat `perFloor` Steine. */
  stones: number;
  perFloor: number;
  /** Wasserstand in Tausendsteln Stockwerk (0 = Inselkante). */
  water: number;
  /** Takte, in denen das Wasser gestiegen ist (bestimmt das Tempo). */
  riseTicks: number;
  tempo: Tempo;
  pausedUntil: number;
  pauses: number;
  surges: number;
  /** Ziel in Stockwerken, 0 = offen (bis das Wasser gewinnt). */
  goal: number;
}

export interface ClimbState {
  summit: number;
  /** Nach so vielen Takten ist die Zeit um. */
  endTick: number;
}

export interface LakeState {
  /** Wasserstand in Tausendsteln Stockwerk über dem Beckengrund. */
  water: number;
  riseTicks: number;
  tempo: Tempo;
  pausedUntil: number;
  pauses: number;
  surges: number;
}

export interface TowerState {
  mode: TowerMode;
  seats: number;
  host: SeatId;
  topic: MathTopic;
  ticks: number;
  /** Ende erreicht (Grund), sonst null. */
  over: null | 'flooded' | 'goal' | 'time' | 'summit' | 'lake';
  climbers: Climber[];
  flood: FloodState | null;
  climb: ClimbState | null;
  lake?: LakeState;
  /** Eigener Lernstoff: Name. */
  own?: string;
  /** Alle Fragen des Stoffs (in der Sicht leer). */
  pool: ChoiceItem[];
  /** Interner Schlüssel für die Fragen (in der Sicht leer). */
  seedKey: string;
  /** Antworten für den Karteikasten; in der Sicht nur die eigenen. */
  learned: { row: string; seat: SeatId; ok: boolean; trap?: string }[];
  /** Antworten tippen statt wählen (#2216); `pace` streckt dann den Takt im Hochwasser. */
  typed?: boolean;
  textLevel?: TextTolerance;
  pace?: number;
  /**
   * Startschuss in den Regeln (verborgene Option `startGate`): Bis zum ersten Systemzug nach dem Countdown nimmt die Partie
   * keine Antworten und keine Stufenwahl an. Fehlt in Partien, die vorher begonnen wurden.
   */
  startGate?: true;
  /** Für die Nachlese (#2346): je Antwort Frage, Lösung, Platz und Ausgang. Nie in der Sicht. */
  history?: { question: string; answer: string; image?: string; seat: SeatId | null; outcome: 'right' | 'wrong' | 'skipped' }[];
}

export type TowerMove =
  | { type: 'pick'; stage: Stage }
  | { type: 'answer'; index: number }
  | { type: 'typed'; text: string }
  /** Bots kennen die Lösung nicht; die Regeln würfeln je Stufe, ob sie sie wissen. */
  | { type: 'quizBot'; level: BotLevel }
  /** Nur die Spielleitung, Hochwasser und Stausee. */
  | { type: 'pause' }
  | { type: 'surge' }
  /** Systemzug: ein Takt vergeht. */
  | { type: 'tick' }
  /** Leitung (#2346): auflösen, überspringen, im Wettklettern mehr Zeit. */
  | Exclude<LeadMove, { type: 'judge' }>;

// ---------------------------------------------------------------- Optionen

const pickOf = <T extends string>(value: string | undefined, allowed: readonly T[], fallback: T): T => (allowed as readonly string[]).includes(value ?? '') ? (value as T) : fallback;

// ---------------------------------------------------------------- Fragen

/** Schwierigkeit 1–3 eines Eintrags: Feld „Schwierigkeit“, sonst „Stufe“ 1–5; ohne Angabe null. */
export function itemStage(item: Pick<ChoiceItem, 'difficulty' | 'level'>): Stage | null {
  const d = item.difficulty;
  if (d === 1 || d === 2 || d === 3) return d;
  const l = item.level;
  if (typeof l === 'number' && l >= 1) return l <= 2 ? 1 : l === 3 ? 2 : 3;
  return null;
}

/** Brauchbare Auswahlfragen: Frage, richtige und mindestens eine falsche Antwort. */
export function usableItems(items: readonly ChoiceItem[], typed = false): ChoiceItem[] {
  return itemsForAnswerMode(items, typed, TOWER_LEARN_MIN).filter((i) => (i.question || i.image) && i.correct && (typed || i.wrong.some((w) => w && w !== i.correct)));
}

/** Auf Stufe 1 zwei Antworten, auf Stufe 2 drei, auf Stufe 3 vier: Raten lohnt oben am wenigsten. */
export const choicesFor = (stage: Stage): number => stage + 1;

/** Fragen des Stoffs, die zur Stufe passen; fehlt die Stufe im Stoff, die nächstliegende, ohne Angaben alle. */
function poolFor(pool: readonly ChoiceItem[], stage: Stage): ChoiceItem[] {
  const staged = pool.map((item) => ({ item, s: itemStage(item) }));
  if (staged.every((x) => x.s === null)) return [...pool];
  for (const distance of [0, 1, 2]) {
    const found = staged.filter((x) => x.s !== null && Math.abs(x.s - stage) === distance).map((x) => x.item);
    if (found.length > 0) return found;
  }
  return [...pool];
}

function fromItem(item: ChoiceItem, stage: Stage, rng: Rng, id: string, typed: boolean): TowerQuestion {
  const wrongAll = [...new Set(item.wrong.filter((w) => w && w !== item.correct))];
  // Beim Tippen bleiben alle Falschantworten im Spielstand: So wird der typische Fehler erkannt.
  const wrong = rng.shuffle(wrongAll).slice(0, typed ? wrongAll.length : choicesFor(stage) - 1);
  const choices = rng.shuffle([item.correct, ...wrong]);
  const trapOf = (text: string) => {
    const i = item.wrong.indexOf(text);
    return i >= 0 ? item.traps?.[i] ?? '-' : '-';
  };
  const stem = stemFromChoice(item);
  return {
    id,
    prompt: stem.question,
    choices,
    answer: choices.indexOf(item.correct),
    ...(item.traps ? { traps: choices.map((c) => (c === item.correct ? '-' : trapOf(c))) } : {}),
    row: stem.id,
    ...(stem.image ? { image: stem.image } : {}),
    ...(typed ? typedFieldsOf(stem) : {}),
    stage,
  };
}

/** Falschantworten in der Nähe einer Zahl: typische Verrechner (±1, ±2, ±10), alle verschieden und nicht negativ. */
function nearNumbers(value: number, count: number, rng: Rng): number[] {
  const offsets = rng.shuffle([-1, 1, -2, 2, -10, 10, 3, -3, 5, -5]);
  const out: number[] = [];
  for (const o of offsets) {
    const n = value + o;
    if (n >= 0 && n !== value && !out.includes(n)) out.push(n);
    if (out.length >= count) break;
  }
  return out;
}

/** Eingebaute Kopfrechenaufgabe: Zahlen je Stufe größer (Stufe 3 mit Zehnerübergang bzw. größeren Faktoren). */
export function mathQuestion(topic: MathTopic, stage: Stage, rng: Rng, id: string): TowerQuestion {
  const int = (lo: number, hi: number) => lo + rng.int(hi - lo + 1);
  let prompt = '';
  let value = 0;
  const kind = topic === 'mix' ? rng.pick(['plus', 'minus', 'times', 'divide'] as const) : topic === 'times' ? rng.pick(['times', 'divide'] as const) : rng.pick(['plus', 'minus'] as const);
  const limit = topic === 'plus20' ? [10, 15, 20][stage - 1]! : topic === 'plus100' ? [30, 70, 100][stage - 1]! : [100, 500, 1000][stage - 1]!;
  if (kind === 'plus') {
    const a = int(1, limit - 1);
    const b = int(1, Math.max(1, limit - a));
    prompt = `${a} + ${b}`;
    value = a + b;
  } else if (kind === 'minus') {
    const a = int(2, limit);
    const b = int(1, a - 1);
    prompt = `${a} − ${b}`;
    value = a - b;
  } else {
    const max = topic === 'mix' ? [10, 12, 20][stage - 1]! : [5, 10, 10][stage - 1]!;
    const a = int(2, max);
    const b = int(2, topic === 'mix' && stage === 3 ? 15 : 10);
    if (kind === 'times') {
      prompt = `${a} · ${b}`;
      value = a * b;
    } else {
      prompt = `${a * b} : ${a}`;
      value = b;
    }
  }
  const choices = rng.shuffle([value, ...nearNumbers(value, choicesFor(stage) - 1, rng)]).map(String);
  return { id, prompt, choices, answer: choices.indexOf(String(value)), stage };
}

/** Die nächste Frage für einen Platz: aus dem Stoff (jede einmal, bevor sich eine wiederholt) oder eingebaut. */
function nextQuestion(state: TowerState, climber: Climber, stage: Stage): TowerQuestion {
  const rng = Rng.fromSeed(state.seedKey || 'turmbau', `frage-${climber.seat}-${climber.asked}`);
  const id = `q-${climber.seat}-${climber.asked}`;
  if (state.own !== undefined && state.pool.length > 0) {
    const candidates = poolFor(state.pool, stage);
    // Je Platz eine eigene, feste Reihenfolge der passenden Fragen; danach beginnt sie von vorn.
    const order = Rng.fromSeed(state.seedKey || 'turmbau', `reihe-${climber.seat}-${stage}`).shuffle(candidates);
    const item = order[climber.asked % order.length]!;
    return fromItem(item, stage, rng, id, !!state.typed);
  }
  return mathQuestion(state.topic, stage, rng, id);
}

// ---------------------------------------------------------------- Aufbau

export function setup(seats: number, options: Options, seed: string): TowerState {
  const mode = pickOf(options.mode, ['flood', 'climb', 'lake'] as const, 'flood');
  const topic = pickOf(options.topic, ['plus20', 'plus100', 'times', 'mix'] as const, 'plus100');
  const hostPlays = seats === 1 || options.host !== 'leads';
  const decoded = decodeLearnOption(options.lern, TOWER_LEARN_MIN);
  const setting = typedSettingOf(options);
  const items = decoded?.kind === 'choice' ? usableItems(decoded.items as ChoiceItem[], setting.typed) : [];
  const own = decoded && items.length >= TOWER_LEARN_MIN ? decoded.name : undefined;
  const climbers: Climber[] = Array.from({ length: seats }, (_, seat) => ({
    seat,
    plays: seat !== 0 || hostPlays,
    phase: 'pick',
    stage: null,
    question: null,
    blockedUntil: 0,
    asked: 0,
    correct: 0,
    wrong: 0,
    stones: 0,
    height: 0,
    camp: 0,
    falls: 0,
    best: 0,
    last: null,
  }));
  const playing = climbers.filter((c) => c.plays).length;
  return {
    mode,
    seats,
    host: 0,
    topic,
    ticks: 0,
    ...(options.startGate !== 'off' ? { startGate: true as const } : {}),
    over: null,
    climbers,
    flood:
      mode === 'flood'
        ? {
            stones: 0,
            perFloor: Math.max(2, 2 * playing),
            water: WATER_START,
            riseTicks: 0,
            tempo: pickOf(options.tempo, ['slow', 'normal', 'fast'] as const, 'normal'),
            pausedUntil: 0,
            pauses: 0,
            surges: 0,
            goal: Number(pickOf(options.goal, ['0', '15', '25', '40'] as const, '0')),
          }
        : null,
    climb:
      mode === 'climb'
        ? {
            summit: Number(pickOf(options.summit, ['30', '50', '80'] as const, '50')),
            endTick: Math.round((Number(pickOf(options.time, ['3', '5', '8'] as const, '5')) * 60_000) / TICK_MS),
          }
        : null,
    ...(mode === 'lake' ? { lake: { water: LAKE_START, riseTicks: 0, tempo: pickOf(options.tempo, ['slow', 'normal', 'fast'] as const, 'normal'), pausedUntil: 0, pauses: 0, surges: 0 } } : {}),
    ...(own !== undefined ? { own } : {}),
    ...(setting.typed ? { ...setting, pace: own !== undefined ? poolTimeFactor(items.map((i) => stemFromChoice(i).tool), true) : poolTimeFactor([], true) } : {}),
    pool: own !== undefined ? items : [],
    seedKey: seed,
    learned: [],
  };
}

// ---------------------------------------------------------------- Abfragen

/** Turmhöhe im Hochwasser in Tausendsteln Stockwerk. */
export const towerHeight = (flood: FloodState): number => Math.floor((flood.stones * FLOOR) / flood.perFloor);
/** Fertige Stockwerke im Hochwasser. */
export const towerFloors = (flood: FloodState): number => Math.floor(flood.stones / flood.perFloor);
/** Wie sehr das Wasser gerade steigt (Tausendstel je Takt). */
export function waterRate(flood: Pick<FloodState, 'tempo' | 'riseTicks'>): number {
  const curve = WATER_CURVE[flood.tempo];
  return curve.base + Math.floor((flood.riseTicks * curve.accel) / 100);
}
export const isPaused = (state: TowerState): boolean => ((state.flood ?? state.lake)?.pausedUntil ?? 0) > state.ticks;
/** Stausee: Ist der Platz noch im Rennen (weder nass noch gerettet)? */
export const stillClimbing = (c: Climber): boolean => c.plays && c.out === undefined && c.safe === undefined;
/** Verbleibende Takte im Wettklettern. */
export const ticksLeft = (state: TowerState): number => (state.climb ? Math.max(0, state.climb.endTick - state.ticks) : 0);

/** Läuft noch der Countdown? Dann ist nur die Spielleitung am Zug; ihr erster Zug gibt das Spiel frei. */
const beforeStart = (state: TowerState): boolean => state.startGate === true && state.ticks === 0;

const canAct = (state: TowerState, c: Climber): boolean => !beforeStart(state) && c.plays && c.out === undefined && c.safe === undefined && c.blockedUntil <= state.ticks;

function hostMoves(state: TowerState, seat: SeatId): TowerMove[] {
  const water = state.flood ?? state.lake;
  if (seat !== state.host || !water || beforeStart(state)) return [];
  const moves: TowerMove[] = [];
  if (water.pauses < MAX_PAUSES && !isPaused(state)) moves.push({ type: 'pause' });
  if (water.surges < MAX_SURGES) moves.push({ type: 'surge' });
  return moves;
}

export function result(state: TowerState): Result | null {
  if (!state.over) return null;
  const players = state.climbers.filter((c) => c.plays).map((c) => c.seat);
  if (state.flood) {
    const floors = towerFloors(state.flood);
    // Gemeinsam gebaut: Bei offenem Ziel gewinnen alle zusammen; mit Ziel nur, wenn es geschafft ist.
    if (state.over === 'goal' || state.flood.goal === 0) return { kind: 'win', winners: players, reason: `${floors} Stockwerke` };
    return { kind: 'loss', reason: `${floors} von ${state.flood.goal} Stockwerken` };
  }
  if (state.lake) {
    const saved = state.climbers.filter((c) => c.safe !== undefined).map((c) => c.seat);
    return saved.length > 0 ? { kind: 'win', winners: saved, reason: 'auf die Dammkrone gerettet' } : { kind: 'loss', reason: 'Das Wasser war schneller' };
  }
  const ranked = rankClimbers(state);
  const top = ranked[0];
  if (!top) return { kind: 'draw' };
  const winners = ranked.filter((c) => c.height === top.height && c.falls === top.falls).map((c) => c.seat);
  return { kind: 'win', winners };
}

/** Rangfolge im Wettklettern: Höhe, dann weniger Stürze, dann Platz. */
export function rankClimbers(state: TowerState): Climber[] {
  return state.climbers.filter((c) => c.plays).sort((a, b) => b.height - a.height || a.falls - b.falls || a.seat - b.seat);
}

export function currentPlayers(state: TowerState): Actor[] {
  if (result(state)) return [];
  if (beforeStart(state)) return ['system'];
  const seats: Actor[] = state.climbers.filter((c) => canAct(state, c) || hostMoves(state, c.seat).length > 0).map((c) => c.seat);
  return [...seats, 'system'];
}

/** Erster Takt nach dem Countdown, danach im festen Takt. */
export function systemDelayMs(state: TowerState): number {
  // Beim Tippen steigt das Wasser langsamer; im Wettklettern bleibt die Spielzeit, wie sie eingestellt ist.
  const tick = !state.climb ? TICK_MS * (state.pace ?? 1) : TICK_MS;
  if (beforeStart(state)) return COUNTDOWN_MS;
  return state.ticks === 0 ? COUNTDOWN_MS + tick : tick;
}

export function legalMoves(state: TowerState, actor: Actor): TowerMove[] {
  if (result(state)) return [];
  if (actor === 'system') return [{ type: 'tick' }];
  const c = state.climbers[actor];
  if (!c) return [];
  const moves: TowerMove[] = [];
  if (canAct(state, c)) {
    if (c.phase === 'pick') for (const stage of STAGES) moves.push({ type: 'pick', stage });
    // Getippt: ein Beispielzug, erlaubt ist jeder kurze Text (isLegal).
    else if (c.question && state.typed) moves.push({ type: 'typed', text: '?' });
    else if (c.question) c.question.choices.forEach((_, index) => moves.push({ type: 'answer', index }));
  }
  return [...moves, ...hostMoves(state, actor)];
}

export const towerLead: LeadHook<TowerState> = {
  ownTime: true,
  moves(state) {
    if (result(state)) return [];
    const open: LeadMove[] = state.climbers.some((c) => c.question) ? [{ type: 'solve' }, { type: 'skip' }] : [];
    return [...open, ...(state.climb ? ([{ type: 'extend' }] as const) : [])];
  },
};

/** Löst alle offenen Fragen auf bzw. nimmt sie weg – ohne Abzug. */
function leadMove(state: TowerState, move: Extract<TowerMove, { type: 'solve' | 'skip' | 'extend' }>): MoveResult<TowerState> {
  if (move.type === 'extend') {
    return { state: { ...state, climb: { ...state.climb!, endTick: state.climb!.endTick + Math.round(LEAD_MORE_MS / TICK_MS) } }, events: [{ type: 'moreTime', ms: LEAD_MORE_MS }] };
  }
  const history = [...(state.history ?? [])];
  const climbers = state.climbers.map((c): Climber => {
    const q = c.question;
    if (!q) return c;
    history.push({ ...reviewEntry(q), seat: c.seat, outcome: 'skipped' });
    return { ...c, phase: 'pick', stage: null, question: null, last: move.type === 'solve' ? { ok: false, correct: q.choices[q.answer!] ?? '', stage: q.stage, led: true } : null };
  });
  return { state: { ...state, climbers, history }, events: [{ type: move.type === 'skip' ? 'skipped' : 'solved' }] };
}

const reviewEntry = (q: TowerQuestion) => ({ question: q.prompt, answer: q.choices[q.answer!] ?? '', ...(q.image ? { image: q.image } : {}) });

/** Nachlese (#2346). */
export function towerReview(state: TowerState): ReviewMark[] {
  return (state.history ?? []).map((entry) => ({ ...entry, key: `${entry.question}|${entry.answer}` }));
}

export function isLegal(state: TowerState, actor: Actor, move: TowerMove): boolean {
  if (result(state) || !move || typeof move !== 'object') return false;
  if (isLeadMove(move)) return leadAllowed(towerLead, state, actor, move);
  if (actor === 'system') return move.type === 'tick';
  const c = state.climbers[actor];
  if (!c) return false;
  switch (move.type) {
    case 'pick':
      return canAct(state, c) && c.phase === 'pick' && STAGES.includes(move.stage);
    case 'typed':
      return !!state.typed && canAct(state, c) && c.phase === 'answer' && c.question !== null && isTypedText(move.text);
    case 'answer':
      return !state.typed && canAct(state, c) && c.phase === 'answer' && c.question !== null && Number.isInteger(move.index) && move.index >= 0 && move.index < c.question.choices.length;
    case 'quizBot':
      return canAct(state, c) && c.phase === 'answer' && c.question !== null && (['easy', 'medium', 'hard'] as unknown[]).includes(move.level);
    case 'pause':
    case 'surge':
      return hostMoves(state, actor).some((m) => m.type === move.type);
    default:
      return false;
  }
}

// ---------------------------------------------------------------- Züge

export function applyMove(state: TowerState, actor: Actor, move: TowerMove): MoveResult<TowerState> {
  if (!isLegal(state, actor, move)) throw new Error('Unerlaubter Zug in Turmbau.');
  if (move.type === 'solve' || move.type === 'skip' || move.type === 'extend') return leadMove(state, move);
  if (actor === 'system') return tick(state);
  const flood = state.flood;
  if (move.type === 'pause' && state.lake) {
    return { state: { ...state, lake: { ...state.lake, pauses: state.lake.pauses + 1, pausedUntil: state.ticks + PAUSE_TICKS } }, events: [{ type: 'pause' }] };
  }
  if (move.type === 'surge' && state.lake) {
    return checkDrowned({ ...state, lake: { ...state.lake, surges: state.lake.surges + 1, water: state.lake.water + SURGE } }, [{ type: 'surge' }]);
  }
  if (move.type === 'pause' && flood) {
    return { state: { ...state, flood: { ...flood, pauses: flood.pauses + 1, pausedUntil: state.ticks + PAUSE_TICKS } }, events: [{ type: 'pause' }] };
  }
  if (move.type === 'surge' && flood) {
    const next = { ...state, flood: { ...flood, surges: flood.surges + 1, water: flood.water + SURGE } };
    return checkFlooded(next, [{ type: 'surge' }]);
  }
  const c = state.climbers[actor]!;
  if (move.type === 'pick') {
    const question = nextQuestion(state, c, move.stage);
    return { state: withClimber(state, { ...c, phase: 'answer', stage: move.stage, question, asked: c.asked + 1 }), events: [{ type: 'picked', seat: actor, stage: move.stage }] };
  }
  const q = c.question!;
  let ok: boolean;
  /** Welche der Antworten gemeint war (−1: keine), für den typischen Fehler. */
  let chosen = -1;
  if (move.type === 'quizBot') {
    // Der Bot kennt die Lösung nicht: je Stufe und Stand wird gewürfelt, ob er sie weiß; schwere Fragen weiß er seltener.
    const rng = Rng.fromSeed(state.seedKey || 'turmbau', `bot-${actor}-${c.asked}`);
    const know = rng.chance(Math.max(0.2, QUIZ_BOT_KNOWS[move.level] - (q.stage - 1) * 0.08));
    const wrong = q.choices.map((_, i) => i).filter((i) => i !== q.answer);
    ok = know || (!state.typed && wrong.length === 0);
    chosen = ok ? q.answer! : state.typed || wrong.length === 0 ? -1 : rng.pick(wrong);
  } else if (move.type === 'typed') {
    ok = checkTyped(move.text, { options: q.choices, correct: q.answer!, strict: q.strict, typing: q.typing, aliases: q.aliases }, state.textLevel).right;
    chosen = ok ? q.answer! : typedOption({ options: q.choices, typing: q.typing }, move.text, state.textLevel);
  } else if (move.type === 'answer') {
    chosen = move.index;
    ok = chosen === q.answer;
  } else throw new Error('Unerlaubter Zug in Turmbau.');
  const stage = q.stage;
  const trap = !ok ? q.traps?.[chosen] : undefined;
  const learned = q.row ? [...state.learned, { row: q.row, seat: actor, ok, ...(trap && trap !== '-' ? { trap } : {}) }] : state.learned;
  const base: Climber = {
    ...c,
    phase: 'pick',
    stage: null,
    question: null,
    correct: c.correct + (ok ? 1 : 0),
    wrong: c.wrong + (ok ? 0 : 1),
    // Nach einem Fehler eine kurze Pause bis zum nächsten Takt: Dauertippen lohnt nicht.
    blockedUntil: ok ? c.blockedUntil : state.ticks + 1,
    last: { ok, correct: q.choices[q.answer!] ?? '', stage },
  };
  const history = [...(state.history ?? []), { ...reviewEntry(q), seat: actor as SeatId, outcome: ok ? ('right' as const) : ('wrong' as const) }];
  const events: GameEvent[] = [{ type: ok ? 'right' : 'wrong', seat: actor, stage }];
  if (flood) {
    const floorsBefore = towerFloors(flood);
    // Falsch: Ein Stein des unfertigen Stockwerks bröckelt (nie unter ein fertiges Stockwerk).
    const stones = ok ? flood.stones + stage : flood.stones % flood.perFloor > 0 ? flood.stones - 1 : flood.stones;
    const nextFlood = { ...flood, stones };
    const climber = { ...base, stones: c.stones + (ok ? stage : 0) };
    if (ok) events.push({ type: 'stone', seat: actor, stage });
    else if (stones < flood.stones) events.push({ type: 'crumble', seat: actor });
    const floorsAfter = towerFloors(nextFlood);
    if (floorsAfter > floorsBefore) events.push({ type: 'floor', floors: floorsAfter });
    const next = { ...withClimber(state, climber), flood: nextFlood, learned, history };
    if (nextFlood.goal > 0 && floorsAfter >= nextFlood.goal) return { state: { ...next, over: 'goal' }, events: [...events, { type: 'goal' }] };
    return checkFlooded(next, events);
  }
  if (state.lake) {
    const height = ok ? Math.min(LAKE_CREST, c.height + stage * LAKE_STEP) : c.height;
    const saved = height >= LAKE_CREST;
    const climber: Climber = { ...base, height, best: Math.max(c.best, height), blockedUntil: ok ? c.blockedUntil : state.ticks + LAKE_BLOCK_TICKS, ...(saved ? { safe: state.ticks } : {}) };
    if (ok) events.push({ type: 'climb', seat: actor, height });
    if (saved) events.push({ type: 'rescued', seat: actor });
    return endLake({ ...withClimber(state, climber), learned, history }, events);
  }
  const climb = state.climb!;
  let climber: Climber;
  if (ok) {
    const height = Math.min(climb.summit, c.height + stage);
    const camp = Math.max(c.camp, Math.floor(height / CAMP_EVERY) * CAMP_EVERY);
    climber = { ...base, height, camp, best: Math.max(c.best, height) };
    events.push({ type: 'climb', seat: actor, height });
    if (camp > c.camp) events.push({ type: 'camp', seat: actor, camp });
  } else {
    climber = { ...base, height: c.camp, falls: c.falls + (c.height > c.camp ? 1 : 0) };
    if (c.height > c.camp) events.push({ type: 'fall', seat: actor, from: c.height, to: c.camp });
  }
  const next = { ...withClimber(state, climber), learned, history };
  if (climber.height >= climb.summit) return { state: { ...next, over: 'summit' }, events: [...events, { type: 'summit', seat: actor }] };
  return { state: next, events };
}

function withClimber(state: TowerState, climber: Climber): TowerState {
  const climbers = state.climbers.slice();
  climbers[climber.seat] = climber;
  return { ...state, climbers };
}

function checkFlooded(state: TowerState, events: GameEvent[]): MoveResult<TowerState> {
  const flood = state.flood!;
  if (flood.water >= towerHeight(flood) && state.ticks > 0) return { state: { ...state, over: 'flooded' }, events: [...events, { type: 'flooded', floors: towerFloors(flood) }] };
  return { state, events };
}

/** Stausee: Ist niemand mehr im Rennen, ist die Runde vorbei. */
function endLake(state: TowerState, events: GameEvent[]): MoveResult<TowerState> {
  return { state: state.climbers.some(stillClimbing) ? state : { ...state, over: 'lake' }, events };
}

/** Stausee: Wen das Wasser erreicht, der ist raus. */
function checkDrowned(state: TowerState, events: GameEvent[]): MoveResult<TowerState> {
  const water = state.lake!.water;
  const drowned: GameEvent[] = [];
  const climbers = state.climbers.map((c): Climber => {
    if (!stillClimbing(c) || water < c.height * FLOOR) return c;
    drowned.push({ type: 'drowned', seat: c.seat });
    return { ...c, out: state.ticks, phase: 'pick', stage: null, question: null };
  });
  return endLake({ ...state, climbers }, [...events, ...drowned]);
}

/** Ein Takt: Im Hochwasser steigt das Wasser (außer angehalten), im Wettklettern läuft die Zeit. */
function tick(state: TowerState): MoveResult<TowerState> {
  // Der erste Takt nach dem Countdown ist nur der Startschuss; Wasser und Zeit setzen mit dem nächsten ein.
  if (beforeStart(state)) return { state: { ...state, ticks: 1 }, events: [{ type: 'started' }] };
  const ticks = state.ticks + 1;
  if (state.lake) {
    const lake = state.lake;
    if (ticks <= LAKE_PUMP_TICKS || lake.pausedUntil > state.ticks) return { state: { ...state, ticks }, events: ticks === LAKE_PUMP_TICKS ? [{ type: 'pumping' }] : [] };
    return checkDrowned({ ...state, ticks, lake: { ...lake, water: lake.water + waterRate(lake), riseTicks: lake.riseTicks + 1 } }, []);
  }
  if (state.flood) {
    const flood = state.flood;
    const paused = flood.pausedUntil > state.ticks;
    const next: TowerState = { ...state, ticks, flood: paused ? flood : { ...flood, water: flood.water + waterRate(flood), riseTicks: flood.riseTicks + 1 } };
    return checkFlooded(next, []);
  }
  const over = state.climb && ticks >= state.climb.endTick ? 'time' : null;
  return { state: { ...state, ticks, over }, events: over ? [{ type: 'time' }] : [] };
}

// ---------------------------------------------------------------- Sichten

function maskQuestion(q: TowerQuestion | null, typed: boolean): TowerQuestion | null {
  if (!q) return null;
  const { traps: _traps, ...rest } = q;
  if (!typed) return { ...rest, answer: null };
  // Beim Tippen verraten die Antworten die Lösung.
  const { strict: _strict, typing: _typing, aliases: _aliases, ...shown } = rest;
  return { ...shown, ...typedQuestionFlags({ options: q.choices, correct: q.answer ?? 0, numeric: q.numeric }), choices: [], answer: null };
}

/** Eigene Frage ohne Lösung; fremde Fragen, Stoff, Schlüssel und fremde Karteikarten bleiben verborgen. */
export function playerView(state: TowerState, seat: SeatId | 'spectator'): TowerState {
  const { history: _history, ...visible } = state;
  return {
    ...visible,
    pool: [],
    seedKey: '',
    climbers: state.climbers.map((c) => (c.seat === seat ? { ...c, question: maskQuestion(c.question, !!state.typed) } : { ...c, question: null, last: null })),
    learned: state.learned.filter((l) => l.seat === seat),
  };
}

/** Füllt die verborgene Lösung der eigenen Frage auf (die Sicht entsteht daraus unverändert). */
export function sampleHidden(view: TowerState, seat: SeatId, rng: Rng): TowerState {
  return {
    ...view,
    climbers: view.climbers.map((c) => {
      if (c.seat !== seat || !c.question) return c;
      // Beim Tippen fehlen auch die Antworten: Platzhalter, aus denen dieselben Tastatur-Hinweise folgen.
      const choices = view.typed ? (c.question.signs ? ['<', '=', '>'] : ['?']) : c.question.choices;
      return { ...c, question: { ...c.question, choices, answer: rng.int(choices.length) } };
    }),
  };
}

/** Für den Karteikasten: je Karteikarte gut, wenn alle Antworten dieses Platzes richtig waren; dazu der typische Fehler. */
export function learningReport(state: TowerState, seat: SeatId): { row: string; sure: boolean; trap?: string }[] {
  const byRow = new Map<string, { sure: boolean; trap?: string }>();
  for (const l of state.learned) {
    if (l.seat !== seat) continue;
    const prev = byRow.get(l.row);
    byRow.set(l.row, { sure: (prev?.sure ?? true) && l.ok, ...(l.trap ? { trap: l.trap } : prev?.trap ? { trap: prev.trap } : {}) });
  }
  return [...byRow].map(([row, v]) => ({ row, ...v }));
}

/** Online: Antworten und Steine anderer Kinder sieht nur der Tisch-Bildschirm; so klingelt nicht jedes Gerät bei jedem Stein. */
const OWN_EVENTS = new Set(['right', 'wrong', 'stone', 'crumble', 'climb', 'fall', 'camp', 'picked']);
export function eventView(event: GameEvent, seat: SeatId | 'spectator'): GameEvent | null {
  if (seat === 'spectator' || !OWN_EVENTS.has(event.type) || event.seat === seat) return event;
  return null;
}
