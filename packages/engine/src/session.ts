import type { SheetRun } from './daily';
import { seriesTally, type RoundSeries, type SeriesTally } from './round-series';
import { Clocks, type ClockReading, type ClocksState } from './clock';
import type { GameSession } from './game-session';
import type { ReplayData } from './replay-frames';
import { buildReview, LEAD_MORE_MS, leadMoveOf, type LeadCommand, type LeadState, type ReviewItem } from './lead';
import { describeMoves, isBotOnlyMove, isLegalMove, isSelfCallMove, optionsForLog, replay, seatActors } from './module-helpers';
import { sameValue } from './canonical';
import { Rng } from './random';
import type { Actor, BotLevel, GameEvent, GameModule, Options, Result, SeatId, TimeControl } from './types';

export type SeatKind = 'human' | 'bot';

export interface SeatConfig {
  kind: SeatKind;
  name: string;
  /** Ausgewähltes Emoji des Spielers (Avatar), erscheint beim Spielernamen. */
  avatar?: string;
  /** Pass dieses Geräts, für den der Platz spielt (#139). Bleibt lokal und geht nie an einen Server. */
  passId?: string;
  /** Nur bei Bots: Stärke und welcher Bot (sonst der Standard-Bot des Spiels). */
  level?: BotLevel;
  botId?: string;
}

export interface SessionConfig {
  gameId: string;
  seats: SeatConfig[];
  /** Ursprüngliche Platzzahl beim Start, falls im laufenden Spiel Plätze hinzukamen. */
  initialSeats?: number;
  options: Options;
  seed: string;
  time: TimeControl;
  /** Nur Schachuhr: Bei Zeitablauf verliert man (klassisch) oder der Bot zieht. */
  onTimeout?: 'bot' | 'lose';
  /** Rundenserie (#2358): Stand vor dieser Runde; fehlt bei einer einzelnen Partie. */
  series?: RoundSeries;
  /** Festes Blatt (#2369: Tagesaufgabe, geteilter Link, „Gleiches Blatt“): „Neu starten“ behält den Startwert. */
  sheet?: true;
  /** Unterscheidet Versuche desselben Blatts, damit jede Partie ihre eigene Kennung hat (`LocalSession.id`). */
  attempt?: string;
  /** Tipp oder Zurücknehmen benutzt: Die Partie zählt nicht als Bestwert. */
  assisted?: true;
}

export type MoveCause = 'player' | 'bot' | 'timeout' | 'system';

export interface LogEntry<M = unknown> {
  actor: Actor;
  move: M;
  cause: MoveCause;
}

export interface Forfeit {
  seat: SeatId;
  reason: 'time' | 'resign';
}

export interface SessionSnapshot<M = unknown> {
  version: 1;
  config: SessionConfig;
  log: LogEntry<M>[];
  forfeit: Forfeit | null;
  /** Uhren und Abwesenheit – nur für einen Server, der die Partie nahtlos weiterführt. */
  runtime?: SessionRuntime;
}

export interface SessionRuntime {
  clocks: ClocksState;
  away: SeatId[];
  timeouts: number[];
  /** Wann der nächste verzögerte Systemzug fällig ist (`GameModule.systemDelayMs`); fehlt in älteren Schnappschüssen. */
  systemDue?: number | null;
  /** Uhrenstand vor Zügen von Menschen (Logindex → Stand), für `undoSeat`; fehlt in älteren Schnappschüssen. */
  clockMarks?: [number, ClocksState][];
  /** Die Leitung hat angehalten: Restzeit des Systemzugs und sein Abschnitt. */
  leadPause?: LeadPause;
}

export interface LeadPause {
  leftMs: number | null;
  key: string | null;
}

export interface BotRequest<V = unknown> {
  gameId: string;
  botId: string;
  level: BotLevel;
  seat: SeatId;
  view: V;
  seed: string;
  timeBudgetMs: number;
}

/** Rechnet Bot-Züge aus – im Browser in einem Web Worker, in Tests direkt. */
export interface BotRunner {
  requestMove(request: BotRequest): Promise<unknown>;
}

export interface SessionChange {
  events: GameEvent[];
  entry: LogEntry | null;
}

export interface SessionDeps {
  botRunner: BotRunner;
  now?: () => number;
  /**
   * Kulanz bei Zeitablauf: Die Zeit gilt erst so viel später als abgelaufen. Online
   * gleicht das die Netzverzögerung aus; ein Zug, der knapp zu spät eintrifft, zählt noch.
   */
  graceMs?: number;
  /** Bedenkzeit der Bots je Stufe, z. B. knapper auf einem Server mit wenig Rechenzeit. */
  botBudgetMs?: Partial<Record<BotLevel, number>>;
  /**
   * Ein Bot hat einen Zug mit Bedenkpause geparkt (`BotDefinition.delayMs`), `nextDeadline()`
   * hat sich also geändert. Ein Server stellt daraufhin seinen Wecker neu.
   */
  deadlineChanged?: () => void;
  /**
   * Mindest-Bedenkzeit für Bots, die kein eigenes `delayMs` haben (rundenbasierte Spiele): Der
   * Zug wird zwischen `minMs` und `maxMs` geparkt (deterministisch aus dem Seed), damit er nicht
   * im selben Augenblick erscheint. Fehlt die Angabe, ziehen solche Bots sofort. Mit begrenzter
   * Restzeit höchstens ein Zehntel davon, damit schnelle Uhren nicht an der Pause scheitern.
   */
  botPauseMs?: { minMs: number; maxMs: number };
  /**
   * Höchstens so lange parken Bots mit eigenem `delayMs` ihren Zug (#720, Zuschauen für die Micro-Trailer):
   * Sonst zöge etwa die Bingo-Spielleitung nur alle 6–8 Sekunden. Fehlt die Angabe, gilt `delayMs` unverändert.
   */
  botDelayCapMs?: number;
}

/** Anteil der Restzeit, den die Mindest-Bedenkzeit höchstens verbrauchen darf. */
const BOT_PAUSE_CLOCK_SHARE = 0.1;
/** Bis zu dieser Verspätung holt ein fester Takt auf; danach (Gerät schlief, Partie neu geladen) beginnt er neu. */
const MAX_CATCH_UP_MS = 5_000;

/** Ein Bot-Zug, der erst nach seiner Bedenkpause ausgeführt wird. */
interface ParkedMove<M> {
  move: M;
  cause: 'bot' | 'timeout';
  due: number;
  token: number;
}

/** So viele Uhrenstände vor Zügen von Menschen merkt sich die Spielleitung für `undoSeat`. */
const CLOCK_MARKS_KEPT = 24;

/** Ab dieser Zugzeit (Fernpartien) wären zehn Sekunden extra sinnlos. */
const EXTRA_TIME_MAX_MOVE_MS = 3_600_000;

/** Nach so vielen Zeitüberschreitungen in Folge übernimmt der Bot den Platz. */
export const AWAY_AFTER_TIMEOUTS = 3;

const BOT_BUDGET_MS: Record<BotLevel, number> = { easy: 150, medium: 600, hard: 1500 };

/** Zugart, auch verpackt von der Quiz-Hülle (`{ type: 'play', move }`). */
function moveKind(move: unknown): unknown {
  const { type, move: inner } = (move ?? {}) as { type?: unknown; move?: { type?: unknown } | null };
  return type === 'play' && inner && typeof inner === 'object' ? inner.type : type;
}

/**
 * Die lokale Spielleitung: nimmt Züge entgegen, prüft sie mit dem Regelwerk,
 * lässt Bots ziehen, führt die Uhren und merkt sich die Zugliste.
 */
export class LocalSession<S = unknown, M = unknown, V = unknown> implements GameSession<M, V> {
  readonly config: SessionConfig;
  private _state: S;
  private _log: LogEntry<M>[] = [];
  private _forfeit: Forfeit | null = null;
  private _version = 0;
  /** Wie viele Nebenzüge (`GameModule.keepsClock`) es gab: Sie verwerfen keinen rechnenden Bot. */
  private sideCommits = 0;
  private _paused = false;
  /** Von der Leitung angehalten (`lead`); beim Weiter läuft die Zeit dort weiter, wo sie stand. */
  private leadPause: LeadPause | null = null;
  /** Gewöhnliche Pause: Restzeit des wartenden Systemzugs, sein Abschnitt und die Länge der Zugliste beim Anhalten. */
  private heldSystem: { leftMs: number; key: string | null; moves: number } | null = null;
  /** `holdBots`: Bot-Züge bleiben geparkt, bis die Oberfläche sie freigibt. */
  private botsHeld = false;
  private _disposed = false;
  private clocks: Clocks;
  private now: () => number;
  private graceMs: number;
  private botBudgets: Record<BotLevel, number>;
  private botPause: { minMs: number; maxMs: number } | undefined;
  private botDelayCap: number | undefined;
  private botRunner: BotRunner;
  private listeners = new Set<(change: SessionChange) => void>();
  private pendingBots = new Map<SeatId, number>();
  private parked = new Map<SeatId, ParkedMove<M>>();
  private parkTimer: ReturnType<typeof setTimeout> | null = null;
  /** Fälligkeit des nächsten verzögerten Systemzugs (`GameModule.systemDelayMs`). */
  private systemDue: number | null = null;
  /** Fälligkeit des eben verspätet ausgeführten Systemzugs im festen Takt (`GameModule.systemKeepsPace`). */
  private paceFrom: number | null = null;
  /** Abschnitt, für den der Wecker gestellt ist (`GameModule.systemTimerKey`). */
  private systemKey: string | undefined;
  private deadlineChanged: (() => void) | undefined;
  private consecutiveTimeouts: number[];
  private away = new Set<SeatId>();
  /** Uhrenstand vor jedem der letzten Züge von Menschen, nach Logindex. */
  private clockMarks = new Map<number, ClocksState>();
  private cachedViews = new Map<SeatId | 'spectator', V>();
  private cachedMoves = new Map<SeatId, M[]>();

  private invalidateCache(): void {
    this.cachedViews.clear();
    this.cachedMoves.clear();
  }

  constructor(
    readonly module: GameModule<S, M, V>,
    config: SessionConfig,
    deps: SessionDeps,
    log: LogEntry<M>[] = [],
    forfeit: Forfeit | null = null,
    runtime?: SessionRuntime,
  ) {
    if (config.seats.length < module.info.players.min || config.seats.length > module.info.players.max) {
      throw new Error(`${module.info.name} braucht ${module.info.players.min}–${module.info.players.max} Spieler.`);
    }
    this.config = { ...config, options: optionsForLog(module, config.options, log.length) };
    this.now = deps.now ?? (() => Date.now());
    this.graceMs = deps.graceMs ?? 0;
    this.botBudgets = { ...BOT_BUDGET_MS, ...deps.botBudgetMs };
    this.botRunner = deps.botRunner;
    this.botPause = deps.botPauseMs;
    this.botDelayCap = deps.botDelayCapMs;
    this.deadlineChanged = deps.deadlineChanged;
    this.clocks = new Clocks(config.time, config.seats.length);
    this.consecutiveTimeouts = config.seats.map(() => 0);
    this._log = [...log];
    this._forfeit = forfeit;
    this._state = replay<S, M>(module, config.initialSeats ?? config.seats.length, this.config.options, config.seed, this._log);
    if (runtime) {
      this.clocks.load(runtime.clocks);
      runtime.away.forEach((seat) => this.away.add(seat));
      runtime.timeouts.forEach((count, seat) => (this.consecutiveTimeouts[seat] = count));
      this.systemDue = runtime.systemDue ?? null;
      for (const [index, mark] of runtime.clockMarks ?? []) if (index < this._log.length) this.clockMarks.set(index, mark);
      this.systemKey = this.module.systemTimerKey?.(this._state);
      if (runtime.leadPause) {
        this.leadPause = { ...runtime.leadPause };
        this._paused = true;
      }
    }
    this.advance();
    // Ein übernommener Systemzug-Wecker muss auch hier klingeln, nicht nur beim Server-Wecker.
    this.armParkTimer();
  }

  /**
   * Stellt eine Partie aus einem Schnappschuss wieder her. Im Browser beginnen die Uhren
   * dabei von vorn (wer eine Partie Stunden später fortsetzt, soll nicht sofort verlieren);
   * ein Server übernimmt mit `resumeClocks` auch Uhren und Abwesenheit.
   */
  static restore<S, M, V>(module: GameModule<S, M, V>, snapshot: SessionSnapshot<M>, deps: SessionDeps, options: { resumeClocks?: boolean } = {}): LocalSession<S, M, V> {
    return new LocalSession(module, snapshot.config, deps, snapshot.log, snapshot.forfeit, options.resumeClocks ? snapshot.runtime : undefined);
  }

  get id(): string {
    return this.config.attempt ? `${this.config.seed}.${this.config.attempt}` : this.config.seed;
  }

  /** Vermerkt eine Hilfe von außen (Tipp, Zurücknehmen); steht im Schnappschuss und übersteht das Neuladen. */
  markAssisted(): void {
    this.config.assisted = true;
  }

  /** Das Ergebnis samt allem, was für Bestwerte zählt (#2369, `sheetScore`). */
  sheetRun(): SheetRun {
    return { config: this.config, log: this._log, result: this.result, forfeit: this._forfeit, state: this._state };
  }

  get state(): S {
    return this._state;
  }

  get log(): readonly LogEntry<M>[] {
    return this._log;
  }

  /** Steigt bei jeder Änderung – praktisch für React (`useSyncExternalStore`). */
  get version(): number {
    return this._version;
  }

  get paused(): boolean {
    return this._paused;
  }

  get result(): Result | null {
    const result = this.module.result(this._state);
    if (result) return result;
    if (!this._forfeit) return null;
    const winners = this.config.seats.map((_, seat) => seat).filter((seat) => seat !== this._forfeit?.seat);
    if (winners.length === 0) return { kind: 'loss', reason: this._forfeit.reason };
    return { kind: 'win', winners, reason: this._forfeit.reason };
  }

  get forfeit(): Forfeit | null {
    return this._forfeit;
  }

  view(seat: SeatId | 'spectator'): V {
    let cached = this.cachedViews.get(seat);
    if (cached === undefined) {
      cached = this.module.playerView(this._state, seat);
      this.cachedViews.set(seat, cached);
    }
    return cached;
  }

  currentSeats(): SeatId[] {
    if (this.result) return [];
    return seatActors(this.module.currentPlayers(this._state));
  }

  isHuman(seat: SeatId): boolean {
    return this.config.seats[seat]?.kind === 'human';
  }

  isAway(seat: SeatId): boolean {
    return this.away.has(seat);
  }

  isThinking(seat: SeatId): boolean {
    // Überlegt der Bot außer der Reihe (`offTurnMoves`), bleibt das verborgen: Es verriete etwas über seine Hand.
    return this.pendingBots.has(seat) && (!this.module.offTurnMoves || this.currentSeats().includes(seat));
  }

  /** Plätze, an denen gerade ein Mensch ziehen kann. */
  humanSeatsToAct(): SeatId[] {
    if (this._paused) return [];
    return this.currentSeats().filter((seat) => this.isHuman(seat) && !this.away.has(seat));
  }

  legalMoves(seat: SeatId): M[] {
    if (this.result) return [];
    if (!this.currentSeats().includes(seat)) return this.offTurnMoves(seat);
    let cached = this.cachedMoves.get(seat);
    if (cached === undefined) {
      cached = this.module.legalMoves(this._state, seat);
      this.cachedMoves.set(seat, cached);
    }
    return cached;
  }

  private offTurnMoves(seat: SeatId): M[] {
    return this.result ? [] : ((this.module.offTurnMoves?.(this._state, seat) as M[] | undefined) ?? []);
  }

  /** Darf dieser Platz gerade ziehen, am Zug oder außer der Reihe? */
  private mayMove(seat: SeatId): boolean {
    return this.currentSeats().includes(seat) || this.offTurnMoves(seat).length > 0;
  }

  clock(seat: SeatId): ClockReading {
    return this.clocks.read(seat, this.now());
  }

  get timed(): boolean {
    return this.clocks.enabled;
  }

  subscribe(listener: (change: SessionChange) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /** Ein Mensch macht einen Zug. Gibt false zurück, wenn der Zug gerade nicht erlaubt ist. */
  submit(seat: SeatId, move: M): boolean {
    if (this._disposed || this._paused || this.result) return false;
    if (!this.isHuman(seat)) return false;
    // Bot-Züge (`quizBot`) nie von Menschen: Sie würfeln eine Trefferchance statt Wissen.
    if (isBotOnlyMove(move)) return false;
    if (!this.currentSeats().includes(seat)) {
      // Außer-der-Reihe-Reaktionszüge (`SELF_CALL_MOVE_TYPES`): „Mau!“/„Eins!“, „Gesagt!“ in
      // „Verboten!“ und die Glocke der Obstglocke – wer nicht am Zug ist, darf nur diese ins Spiel rufen,
      // dazu die Zugarten, die das Spiel ihm außer der Reihe anbietet (`offTurnMoves`).
      if (!isSelfCallMove(move) && !this.offTurnMoves(seat).some((m) => moveKind(m) === moveKind(move))) return false;
      if (!this.module.isLegal || !isLegalMove(this.module, this._state, seat, move)) return false;
    } else {
      if (!isLegalMove(this.module, this._state, seat, move)) return false;
    }
    this.away.delete(seat);
    this.consecutiveTimeouts[seat] = 0;
    this.dropBot(seat);
    this.commit(seat, move, 'player');
    return true;
  }

  holdBots(held: boolean): void {
    if (this.botsHeld === held) return;
    this.botsHeld = held;
    if (held) this.armParkTimer();
    else this.runParked();
  }

  /** Prüft die Uhren und geparkte Bot-Züge. Die Oberfläche ruft das regelmäßig auf (etwa alle 200 ms). */
  tick(): void {
    if (this._disposed || this._paused || this.result) return;
    this.runParked();
    if (this.result || !this.clocks.enabled) return;
    const now = this.now();
    for (const seat of this.currentSeats()) {
      if (!this.isHuman(seat) || this.away.has(seat) || this.pendingBots.has(seat)) continue;
      if (this.clocks.isExpired(seat, now - this.graceMs) && !this.grantExtraTime(seat, now)) this.handleTimeout(seat);
      if (this.result) return;
    }
  }

  systemDueAt(): number | null {
    return this.module.publicSystemTimer ? this.systemDue : null;
  }

  /**
   * Wann läuft die nächste Uhr eines Menschen ab (einschließlich Kulanz)? Ein Server
   * stellt danach seinen Wecker, statt ständig nachzusehen. null: keine Uhr läuft.
   */
  nextDeadline(): number | null {
    if (this._disposed || this._paused || this.result) return null;
    const now = this.now();
    let next: number | null = this.systemDue;
    for (const parked of this.parked.values()) if (next === null || parked.due < next) next = parked.due;
    if (!this.clocks.enabled) return next;
    for (const seat of this.currentSeats()) {
      if (!this.isHuman(seat) || this.away.has(seat) || this.pendingBots.has(seat) || !this.clocks.isRunning(seat)) continue;
      const reading = this.clocks.read(seat, now);
      // Zugzeit: erst die Zugzeit, dann die Zeitbank; Schachuhr: die Gesamtzeit; Byo-yomi: Hauptzeit und alle Perioden.
      const control = this.config.time;
      const left =
        control.kind === 'byoyomi'
          ? (reading.leftMs ?? 0) + Math.max(0, (reading.periodsLeft ?? 0) - (reading.usingBank ? 1 : 0)) * control.periodMs
          : reading.usingBank
            ? (reading.bankLeftMs ?? 0)
            : (reading.leftMs ?? 0) + (reading.bankLeftMs ?? 0);
      // +1: Abgelaufen ist die Zeit erst, wenn mehr als die volle Zeit verstrichen ist.
      const at = now + left + this.graceMs + 1;
      if (next === null || at < next) next = at;
    }
    return next;
  }

  /** Ein Mensch ist nicht mehr da (z. B. Verbindung weg): Der Bot übernimmt, bis er zurückkommt. */
  markAway(seat: SeatId): void {
    if (!this.isHuman(seat) || this.away.has(seat) || this.result) return;
    this.away.add(seat);
    this.bump();
    this.advance();
    this.notify([{ type: 'away', seat }], null);
  }

  pause(): void {
    if (this._paused || this.result) return;
    this._paused = true;
    this.clocks.pause(this.now());
    // Die Restzeit eines wartenden Systemzugs merken: Nach der Pause läuft sie weiter, statt von vorn zu beginnen.
    this.heldSystem = this.systemDue === null ? null : { leftMs: Math.max(0, this.systemDue - this.now()), key: this.systemKey ?? null, moves: this._log.length };
    this.dropAllBots();
    this.bump();
    this.notify([{ type: 'paused' }], null);
  }

  resume(): void {
    if (!this._paused) return;
    this._paused = false;
    this.clocks.resume(this.now());
    const held = this.leadPause;
    const system = this.heldSystem;
    this.leadPause = null;
    this.heldSystem = null;
    this.bump();
    this.advance();
    // Nach einer Pause der Leitung läuft die Restzeit weiter, statt von vorn zu beginnen.
    if (held && held.leftMs !== null && this.systemDue !== null && held.key === (this.systemKey ?? null)) {
      this.systemDue = this.now() + held.leftMs;
      this.armParkTimer();
      this.deadlineChanged?.();
    } else if (!held && system && this.systemDue !== null && system.key === (this.systemKey ?? null) && system.moves === this._log.length) {
      // Gewöhnliche Pause ohne Zug dazwischen (kein Zurücknehmen): derselbe Systemzug wartet nur noch seine Restzeit, nie länger als neu gestellt.
      const due = this.now() + system.leftMs;
      if (due < this.systemDue) {
        this.systemDue = due;
        this.armParkTimer();
        this.deadlineChanged?.();
      }
    }
    this.notify([{ type: 'resumed' }], null);
  }

  /** Was der Leitung gerade zur Wahl steht (#2346); null, wenn das Spiel keine Leitung kennt oder vorbei ist. */
  leadState(): LeadState | null {
    const hook = this.module.lead;
    if (!hook || this._disposed || this.result) return null;
    const moves = hook.moves(this._state);
    const paused = this.leadPause !== null && this._paused;
    const timer = paused ? this.leadPause!.leftMs !== null : this.systemDue !== null;
    const more = hook.ownTime ? moves.some((m) => m.type === 'extend') : timer || (this.clocks.enabled && this.currentSeats().some((s) => this.isHuman(s)));
    return { paused, more, skip: moves.some((m) => m.type === 'skip'), reveal: moves.some((m) => m.type === 'solve'), answers: hook.answers?.(this._state) ?? [] };
  }

  /** Ein Befehl der Leitung; wer ihn geben darf, prüft der Aufrufer (online der Raum). */
  lead(command: LeadCommand): boolean {
    const hook = this.module.lead;
    if (!hook || this._disposed || this.result) return false;
    if (command.kind === 'pause') {
      if (this._paused) return false;
      this.leadPause = { leftMs: this.systemDue === null ? null : Math.max(0, this.systemDue - this.now()), key: this.systemKey ?? null };
      this.pause();
      return true;
    }
    if (command.kind === 'resume') {
      if (!this._paused || !this.leadPause) return false;
      this.resume();
      return true;
    }
    if (command.kind === 'more' && !hook.ownTime) return this.addTime(LEAD_MORE_MS);
    const move = leadMoveOf(command) as M | null;
    if (move === null || !hook.moves(this._state).some((m) => sameValue(m, move))) return false;
    this.commit('system', move, 'system');
    return true;
  }

  /** Nachlese (#2346): erst nach Partieende, nur über die Menschen und ohne Plätze. */
  tally(): SeriesTally | null {
    return this.config.series ? seriesTally(this.config.series, this.result) : null;
  }

  review(): ReviewItem[] {
    if (!this.result || !this.module.review) return [];
    const humans = new Set(this.config.seats.flatMap((s, seat) => (s.kind === 'human' ? [seat] : [])));
    return buildReview(this.module.review(this._state), humans);
  }

  private addTime(ms: number): boolean {
    let added = false;
    if (this.leadPause && this._paused) {
      if (this.leadPause.leftMs !== null) {
        this.leadPause = { ...this.leadPause, leftMs: this.leadPause.leftMs + ms };
        added = true;
      }
    } else if (this.systemDue !== null) {
      this.systemDue += ms;
      this.armParkTimer();
      this.deadlineChanged?.();
      added = true;
    }
    if (this.clocks.enabled) {
      for (const seat of this.currentSeats()) if (this.isHuman(seat)) added = this.clocks.addTime(seat, ms) || added;
    }
    if (!added) return false;
    this.bump();
    this.notify([{ type: 'moreTime', ms }], null);
    return true;
  }

  /** Ein abwesender Mensch übernimmt seinen Platz wieder vom Bot. */
  returnSeat(seat: SeatId): void {
    if (!this.away.delete(seat)) return;
    this.consecutiveTimeouts[seat] = 0;
    this.dropBot(seat);
    this.bump();
    this.advance();
    this.notify([{ type: 'returned', seat }], null);
  }

  /** Gibt es einen Zug eines Menschen, den man zurücknehmen kann? */
  canUndo(): boolean {
    return this._log.some((entry) => entry.cause === 'player');
  }

  /** Nimmt den letzten Zug eines Menschen zurück – und alles, was danach kam. */
  undo(): boolean {
    const index = this.lastPlayerMove();
    if (index < 0) return false;
    this.truncate(index, false);
    return true;
  }

  /** Hat dieser Platz selbst einen Zug gemacht, der sich zurücknehmen lässt (`undoSeat`)? */
  canUndoSeat(seat: SeatId): boolean {
    return !this._disposed && !this.result && this.lastPlayerMove(seat) >= 0;
  }

  /**
   * Nimmt den letzten eigenen Zug dieses Platzes zurück – samt allem, was danach kam – und
   * setzt die Uhren auf den Stand vor diesem Zug (online nach Zustimmung aller, siehe Raum).
   */
  undoSeat(seat: SeatId): boolean {
    if (!this.canUndoSeat(seat)) return false;
    this.truncate(this.lastPlayerMove(seat), true);
    return true;
  }

  /** Logindex des letzten Zugs eines Menschen (nur von diesem Platz, falls angegeben), sonst -1. */
  private lastPlayerMove(seat?: SeatId): number {
    for (let i = this._log.length - 1; i >= 0; i--) {
      const entry = this._log[i];
      if (entry?.cause === 'player' && (seat === undefined || entry.actor === seat)) return i;
    }
    return -1;
  }

  private truncate(index: number, restoreClocks: boolean): void {
    const mark = restoreClocks ? this.clockMarks.get(index) : undefined;
    this._log = this._log.slice(0, index);
    for (const key of [...this.clockMarks.keys()]) if (key >= index) this.clockMarks.delete(key);
    this._state = replay<S, M>(this.module, this.config.initialSeats ?? this.config.seats.length, this.config.options, this.config.seed, this._log);
    this.invalidateCache();
    this._forfeit = null;
    this.dropAllBots();
    const pausedAt = this.clocks.state().pausedAt;
    if (mark && mark.seats.length === this.config.seats.length) {
      // Zeiten wie vor dem Zug; wer dran ist, beginnt seinen Zug jetzt (bzw. nach der Pause) neu.
      this.clocks.load({ seats: mark.seats.map((clock) => ({ ...clock, startedAt: null })), pausedAt });
    } else {
      this.config.seats.forEach((_, seat) => this.clocks.cancel(seat));
    }
    this.bump();
    this.advance();
    this.notify([{ type: 'undo' }], null);
  }

  /** Ein Zugvorschlag des Standard-Bots für einen Menschen („Tipp“). Wird nicht ausgeführt. */
  async hint(seat: SeatId): Promise<M | null> {
    if (this.result || !this.currentSeats().includes(seat)) return null;
    const token = this._version;
    const bot = this.module.bots[0];
    if (!bot) return null;
    const move = (await this.botRunner.requestMove({
      gameId: this.module.info.id,
      botId: bot.id,
      level: 'hard',
      seat,
      view: this.module.playerView(this._state, seat),
      seed: `${this.config.seed}/tipp/${this._log.length}`,
      timeBudgetMs: this.botBudgets.hard,
    })) as M;
    // Ein Bot-Zug (`quizBot`) taugt nicht als Tipp: Ein Mensch darf ihn nicht schicken.
    if (token !== this._version || isBotOnlyMove(move) || !isLegalMove(this.module, this._state, seat, move)) return null;
    return move;
  }

  canResign(seat: SeatId): boolean {
    if (this.result || !this.isHuman(seat)) return false;
    return !this.module.resignMove || this.module.resignMove(this._state, seat) !== null;
  }

  /** Spiele mit `resignMove` lassen nur diesen Platz ausscheiden, sonst endet die Partie. */
  resign(seat: SeatId): void {
    if (!this.canResign(seat)) return;
    const move = this.module.resignMove?.(this._state, seat);
    if (move) {
      this.pendingBots.delete(seat);
      this.commit(seat, move, 'player');
    } else {
      this.endByForfeit({ seat, reason: 'resign' });
    }
  }

  canJoinSeat(seat: SeatId): boolean {
    if (this._disposed || this.result || !this.module.seatChangeMove) return false;
    return this.module.seatChangeMove(this._state, seat, true) !== null;
  }

  joinSeat(seat: SeatId, kind: SeatKind = 'human', name?: string, level: BotLevel = 'medium', avatar?: string): boolean {
    if (!this.canJoinSeat(seat)) return false;
    const move = this.module.seatChangeMove!(this._state, seat, true);
    if (!move) return false;
    if (seat >= this.config.seats.length) {
      this.config.initialSeats ??= this.config.seats.length;
    }
    const defaultName = kind === 'bot' ? `Bot ${seat + 1}` : `Spieler ${seat + 1}`;
    this.config.seats[seat] = kind === 'bot' ? { kind: 'bot', name: name ?? defaultName, level, avatar } : { kind: 'human', name: name ?? defaultName, avatar };
    this.away.delete(seat);
    this.consecutiveTimeouts[seat] = 0;
    this.clocks.resetSeat(seat);
    this.commit('system', move, 'system');
    return true;
  }

  canLeaveSeat(seat: SeatId): boolean {
    if (this._disposed || this.result || !this.module.seatChangeMove) return false;
    return this.module.seatChangeMove(this._state, seat, false) !== null;
  }

  leaveSeat(seat: SeatId, nextName = 'Frei'): boolean {
    if (!this.canLeaveSeat(seat)) return false;
    const move = this.module.seatChangeMove!(this._state, seat, false);
    if (!move) return false;
    this.dropBot(seat);
    this.away.delete(seat);
    this.consecutiveTimeouts[seat] = 0;
    this.clocks.resetSeat(seat);
    this.config.seats[seat] = { kind: 'human', name: nextName };
    this.commit('system', move, 'system');
    return true;
  }

  /** Zum Nachspielen (#99): erst wenn die Partie zu Ende ist. */
  replayData(): ReplayData | null {
    if (!this.result) return null;
    return {
      seed: this.config.seed,
      options: this.config.options,
      seats: this.config.initialSeats ?? this.config.seats.length,
      log: this._log.map(({ actor, move }) => ({ actor, move })),
    };
  }

  snapshot(): SessionSnapshot<M> {
    return {
      version: 1,
      config: this.config,
      log: [...this._log],
      forfeit: this._forfeit,
      runtime: {
        clocks: this.clocks.state(),
        away: [...this.away],
        timeouts: [...this.consecutiveTimeouts],
        systemDue: this.systemDue,
        ...(this.leadPause && this._paused ? { leadPause: { ...this.leadPause } } : {}),
        ...(this.clockMarks.size > 0 ? { clockMarks: [...this.clockMarks] } : {}),
      },
    };
  }

  dispose(): void {
    this._disposed = true;
    this.dropAllBots();
    this.listeners.clear();
  }

  /**
   * Einmal je Partie gibt es Extrazeit, bevor der Computer zieht (#2212, Entscheidung Cornelius 22.12.2026). Nur wenn ein
   * einzelner Platz am Zug ist und die Zugzeit nicht zur Regel gehört (`strictTime`), nicht bei Fernpartien. Die Version
   * bleibt gleich: Am Spielstand ändert sich nichts, und ein Zug, der gerade unterwegs ist, gilt weiter.
   */
  private grantExtraTime(seat: SeatId, now: number): boolean {
    const control = this.config.time;
    if (control.kind !== 'perMove' || control.moveMs >= EXTRA_TIME_MAX_MOVE_MS || this.module.strictTime) return false;
    if (this.currentSeats().length !== 1 || !this.clocks.grantExtra(seat, now)) return false;
    this.notify([{ type: 'extraTime', seat }], null);
    return true;
  }

  private handleTimeout(seat: SeatId): void {
    const planned = this.module.timeoutMove?.(this._state, seat) as M | undefined;
    // Ein Nebenzug bei Zeitablauf (Quiz-Hülle: Frage entfällt) zählt nicht doppelt; der eigentliche Zug folgt.
    const side = planned !== undefined && this.module.keepsClock?.(planned) === true && isLegalMove(this.module, this._state, seat, planned);
    if (!side) this.consecutiveTimeouts[seat] = (this.consecutiveTimeouts[seat] ?? 0) + 1;
    const kind = this.config.time.kind;
    if ((kind === 'chessClock' || kind === 'byoyomi') && (this.config.onTimeout ?? 'lose') === 'lose') {
      // Spiele mit `resignMove` lassen nur diesen Platz ausscheiden, sonst endet die Partie.
      const move = this.module.resignMove?.(this._state, seat, 'time');
      if (move) {
        this.pendingBots.delete(seat);
        this.commit(seat, move, 'timeout');
      } else {
        this.endByForfeit({ seat, reason: 'time' });
      }
      return;
    }
    if ((this.consecutiveTimeouts[seat] ?? 0) >= AWAY_AFTER_TIMEOUTS && !this.module.waitsForHuman?.(this._state, seat)) this.away.add(seat);
    if (planned !== undefined && isLegalMove(this.module, this._state, seat, planned)) {
      this.commit(seat, planned, 'timeout');
    } else {
      this.requestBot(seat, 'timeout');
    }
  }

  private endByForfeit(forfeit: Forfeit): void {
    this._forfeit = forfeit;
    this.invalidateCache();
    this.clocks.stopAll(this.now());
    this.dropAllBots();
    this.bump();
    this.notify([{ type: 'forfeit', ...forfeit }], null);
  }

  private commit(actor: Actor, move: M, cause: MoveCause): void {
    if (cause === 'player' && this.clocks.enabled) {
      this.clockMarks.set(this._log.length, this.clocks.state());
      if (this.clockMarks.size > CLOCK_MARKS_KEPT) this.clockMarks.delete(this.clockMarks.keys().next().value!);
    }
    const side = actor !== 'system' && this.module.keepsClock?.(move) === true;
    // Entfällt nur die Frage, hat noch niemand gezogen: Die Meldung kommt mit dem Zug des Bots.
    const timeoutEvent = cause === 'timeout' && !side && typeof actor === 'number' ? this.timeoutEvent(actor, move) : null;
    const { state, events } = this.module.applyMove(this._state, actor, move);
    this._state = state;
    this.invalidateCache();
    const entry: LogEntry<M> = { actor, move, cause };
    this._log.push(entry);
    // Nebenzüge (Antwort in der Quiz-Hülle) halten keine Uhr an: Sonst begänne die Zugzeit mit jeder Antwort neu.
    if (side) this.sideCommits++;
    else if (actor !== 'system') this.clocks.stop(actor, this.now());
    this.bump();
    const systemEvents = this.advance();
    this.notify([...events, ...systemEvents, ...(timeoutEvent ? [timeoutEvent] : [])], entry as LogEntry);
  }

  /**
   * Sagt der Oberfläche, dass der Computer nach Zeitablauf gezogen hat (#2212). `label` stammt aus der Sicht des Platzes
   * und ist nur für ihn bestimmt; der Raum entfernt es für alle anderen.
   */
  private timeoutEvent(seat: SeatId, move: M): GameEvent | null {
    const { kind } = this.config.time;
    if (this.module.strictTime || ((kind === 'chessClock' || kind === 'byoyomi') && (this.config.onTimeout ?? 'lose') === 'lose')) return null;
    const label = this.module.redactMove ? null : describeMoves(this.module, this.view(seat), [move])?.[0];
    return { type: 'timeoutMove', seat, ...(label ? { label } : {}) };
  }

  /** Nach jeder Änderung: Systemzüge ausführen, Uhren starten, Bots anstoßen. */
  private advance(): GameEvent[] {
    const events: GameEvent[] = [];
    if (this._disposed) return events;
    let systemWaits = false;
    for (let guard = 0; !this.module.result(this._state) && this.module.currentPlayers(this._state).includes('system'); guard++) {
      if (guard > 10_000) throw new Error('Zu viele Systemzüge hintereinander.');
      const delay = this.module.systemDelayMs?.(this._state) ?? 0;
      // Neuer Abschnitt, etwa wenn alle früher abgegeben haben: Der alte Wecker gilt nicht mehr.
      const key = this.module.systemTimerKey?.(this._state);
      if (key !== this.systemKey) {
        if (this.systemKey !== undefined) this.systemDue = null;
        this.systemKey = key;
      }
      if (delay > 0) {
        // Echtzeit: Der Systemzug wartet; ein schon gestellter Wecker bleibt (sonst schöbe jeder Zug ihn hinaus).
        systemWaits = true;
        if (this.systemDue === null && !this._paused && !this._forfeit) {
          const from = this.paceFrom !== null && this.module.systemKeepsPace?.(this._state) ? this.paceFrom : this.now();
          this.systemDue = from + delay;
          this.armParkTimer();
          this.deadlineChanged?.();
        }
        break;
      }
      const move = this.module.legalMoves(this._state, 'system')[0] as M | undefined;
      if (move === undefined) throw new Error('Die Spielleitung ist am Zug, hat aber keinen Systemzug.');
      const step = this.module.applyMove(this._state, 'system', move);
      this._state = step.state;
      this.invalidateCache();
      events.push(...step.events);
      this._log.push({ actor: 'system', move, cause: 'system' });
    }

    if (!systemWaits && this.systemDue !== null) {
      this.systemDue = null;
      this.armParkTimer();
    }

    const now = this.now();
    if (this.result) {
      this.clocks.stopAll(now);
      return events;
    }
    const current = this.currentSeats();
    this.config.seats.forEach((_, seat) => {
      if (!current.includes(seat) && this.clocks.isRunning(seat)) this.clocks.cancel(seat);
    });
    for (const seat of current) this.clocks.start(seat, now);
    if (this._paused) return events;
    for (const seat of current) {
      if (!this.isHuman(seat)) this.requestBot(seat, 'bot');
      else if (this.away.has(seat) && !this.module.waitsForHuman?.(this._state, seat)) this.requestBot(seat, 'bot');
    }
    // Erst nach den Plätzen am Zug: Wer am Zug ist, wird zuerst gefragt.
    if (this.module.offTurnMoves) {
      this.config.seats.forEach((_, seat) => {
        if (current.includes(seat) || (this.isHuman(seat) && !this.away.has(seat))) return;
        if (this.offTurnMoves(seat).length > 0) this.requestBot(seat, 'bot');
      });
    }
    return events;
  }

  private requestBot(seat: SeatId, cause: 'bot' | 'timeout'): void {
    if (this.pendingBots.has(seat)) return;
    const token = this._version;
    const sides = this.sideCommits;
    this.pendingBots.set(seat, token);
    const seatConfig = this.config.seats[seat];
    const level: BotLevel = seatConfig?.kind === 'bot' ? (seatConfig.level ?? 'medium') : 'medium';
    const bot = this.module.bots.find((b) => b.id === seatConfig?.botId) ?? this.module.bots[0];
    if (!bot) throw new Error(`${this.module.info.name} hat keinen Bot.`);

    const request: BotRequest = {
      gameId: this.module.info.id,
      botId: bot.id,
      level,
      seat,
      view: this.module.playerView(this._state, seat),
      seed: `${this.config.seed}/bot/${seat}/${this._log.length}`,
      timeBudgetMs: this.botBudget(seat, level),
    };

    const finish = (move: M | undefined) => {
      if (this._disposed || this.pendingBots.get(seat) !== token) return;
      // Mit Bedenkpause: Der Zug wird geparkt und erst bei Fälligkeit geprüft – auch wenn
      // inzwischen andere gezogen haben (bei gleichzeitigen Spielen wie Bingo der Normalfall).
      let wait = cause === 'bot' && move !== undefined && bot.delayMs ? bot.delayMs({ view: request.view as V, seat, level, move, rng: Rng.fromSeed(request.seed, 'pause') }) : 0;
      if (wait > 0 && this.botDelayCap !== undefined) wait = Math.min(wait, this.botDelayCap);
      if (cause === 'bot' && move !== undefined && !bot.delayMs && this.botPause) wait = this.thinkPause(seat, request.seed);
      if (wait <= 0 && this.botsHeld && cause === 'bot' && move !== undefined) wait = 1;
      if (wait > 0) {
        this.park(seat, { move: move as M, cause, due: this.now() + wait, token });
        return;
      }
      this.pendingBots.delete(seat);
      // Nebenzüge anderer ändern nichts an der Stellung: Der Zug bleibt gültig.
      if (token + (this.sideCommits - sides) !== this._version || this.result || !this.mayMove(seat)) {
        this.advance();
        return;
      }
      const chosen = move !== undefined && isLegalMove(this.module, this._state, seat, move) ? move : this.fallbackMove(seat);
      this.commit(seat, chosen, cause);
    };
    this.botRunner.requestMove(request).then(
      (move) => finish(move as M),
      () => finish(undefined),
    );
  }

  /** Mindest-Bedenkzeit eines Bots ohne eigenes `delayMs` (siehe `SessionDeps.botPauseMs`). */
  private thinkPause(seat: SeatId, seed: string): number {
    const { minMs, maxMs } = this.botPause!;
    let wait = Math.round(minMs + Rng.fromSeed(seed, 'think').next() * Math.max(0, maxMs - minMs));
    const left = this.clocks.read(seat, this.now()).leftMs;
    if (left !== null && left !== undefined) wait = Math.min(wait, Math.floor(Math.max(0, left) * BOT_PAUSE_CLOCK_SHARE));
    return Math.max(0, wait);
  }

  private park(seat: SeatId, parked: ParkedMove<M>): void {
    this.parked.set(seat, parked);
    this.armParkTimer();
    this.deadlineChanged?.();
  }

  /** Führt fällige geparkte Bot-Züge und den verzögerten Systemzug aus, sofern sie noch erlaubt sind; sonst rechnet der Bot neu. */
  private runParked(): void {
    const now = this.now();
    if (this.systemDue !== null && this.systemDue <= now && !this._disposed && !this._paused && !this.result) {
      const due = this.systemDue;
      this.systemDue = null;
      const move = this.module.currentPlayers(this._state).includes('system') ? (this.module.legalMoves(this._state, 'system')[0] as M | undefined) : undefined;
      this.paceFrom = now - due <= MAX_CATCH_UP_MS && this.module.systemKeepsPace?.(this._state) ? due : null;
      try {
        if (move !== undefined) this.commit('system', move, 'system');
        else this.advance();
      } finally {
        this.paceFrom = null;
      }
    }
    for (const [seat, parked] of [...this.parked]) {
      if (parked.due > now || this._disposed || this._paused || this.result) continue;
      if (this.botsHeld && parked.cause === 'bot') continue;
      this.parked.delete(seat);
      if (this.pendingBots.get(seat) !== parked.token) continue;
      this.pendingBots.delete(seat);
      const botSeat = !this.isHuman(seat) || this.away.has(seat) || parked.cause === 'timeout';
      if (botSeat && this.mayMove(seat) && isLegalMove(this.module, this._state, seat, parked.move)) this.commit(seat, parked.move, parked.cause);
      else this.advance();
    }
    this.armParkTimer();
  }

  /** Ein Wecker für den nächsten geparkten Zug. Ein Server weckt zusätzlich über `nextDeadline()`. */
  private armParkTimer(): void {
    if (this.parkTimer !== null) clearTimeout(this.parkTimer);
    this.parkTimer = null;
    // Gehaltene Bot-Züge wecken nicht: Sie laufen erst nach `holdBots(false)`.
    const waiting = [...this.parked.values()].filter((p) => !(this.botsHeld && p.cause === 'bot'));
    if (this._disposed || (waiting.length === 0 && this.systemDue === null)) return;
    const due = Math.min(...waiting.map((p) => p.due), this.systemDue ?? Infinity);
    this.parkTimer = setTimeout(() => this.runParked(), Math.max(0, due - this.now()));
  }

  private dropBot(seat: SeatId): void {
    this.pendingBots.delete(seat);
    if (this.parked.delete(seat)) this.armParkTimer();
  }

  private dropAllBots(): void {
    this.pendingBots.clear();
    this.parked.clear();
    // Auch der verzögerte Systemzug: Nach Pause, Rücknahme oder Ende stellt `advance()` ihn neu.
    this.systemDue = null;
    this.armParkTimer();
  }

  /** Notlösung, falls ein Bot ausfällt: ein zufälliger erlaubter Zug. */
  private fallbackMove(seat: SeatId): M {
    const moves = this.module.legalMoves(this._state, seat) as M[];
    return Rng.fromSeed(this.config.seed, `fallback/${this._log.length}`).pick(moves);
  }

  private botBudget(seat: SeatId, level: BotLevel): number {
    const base = this.botBudgets[level];
    const reading = this.clocks.read(seat, this.now());
    if (reading.kind === 'none' || reading.leftMs === null) return base;
    // Nie mehr als ein Drittel der verbleibenden Zeit verbrauchen.
    const available = reading.leftMs + (reading.bankLeftMs ?? 0);
    return Math.max(50, Math.min(base, Math.floor(available / 3)));
  }

  private bump(): void {
    this._version++;
  }

  private notify(events: GameEvent[], entry: LogEntry | null): void {
    for (const listener of this.listeners) listener({ events, entry });
  }
}
