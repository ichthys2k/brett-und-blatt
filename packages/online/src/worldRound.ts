/**
 * Figurenzauber im Raum: verbindet die reine Rundenlogik (`packages/worlds/figurenzauber`) mit Mitgliedern und Nachrichten.
 * Rollen leben nur hier im Zustand; jedes Mitglied bekommt allein seine Sicht (`viewFor`).
 */
import {
  FZ_MAX_PLAYERS,
  FZ_MIN_PLAYERS,
  FZ_TEST_MIN_PLAYERS,
  act,
  applyPose,
  botSee,
  botStep,
  createState,
  freshMind,
  forgetPoseTimes,
  mapById,
  nextDeadline,
  removePlayer,
  sayAudience,
  setRunning,
  silenced,
  tick,
  viewFor,
  playerOf,
  type ActOutcome,
  type FzAction,
  type FzBot,
  type FzBotMind,
  type FzMap,
  type FzResult,
  type FzSound,
  type FzState,
  type FzView,
  type Vec3,
} from '@brett-und-blatt/world-figurenzauber';
import { Rng, type RngState } from '@brett-und-blatt/engine';
import { phraseTake } from './phrases';
import type { ClientMessage, ServerMessage } from './protocol';

/** Mindestabstand zweier Posen je Mitglied (etwas unter dem 10-Hz-Takt, damit Schwankungen durchgehen). */
export const FIGUR_POSE_MIN_MS = 60;
/** Takt der Computerspieler, solange eine Runde läuft und jemand zuschaut; beim Raten genügt ein langsamer. */
export const FIGUR_BOT_TICK_MS = 250;
const BOT_GUESS_TICK_MS = 1000;
/** Längster Schritt nach einer Verspätung, damit niemand springt. */
const BOT_MAX_STEP_S = 0.6;

/** Nachrichten, die auch jemand schicken darf, der sich gerade nicht äußern darf (Verwandelte, Zuschauer). Sätze (`say`) prüft `sayAudience`. */
const SILENCED_ALLOWED: ReadonlySet<ClientMessage['type']> = new Set(['figur', 'figurPose', 'ping', 'leave', 'kick', 'answerKnock', 'pushUnsubscribe', 'reportMember']);

/** Wege vorbei am Server (direkte Verbindungen, Welt-Nachrichten): in diesen Räumen nie. */
const BLOCKED: ReadonlySet<ClientMessage['type']> = new Set([
  'xr', 'rtc', 'pose', 'voice', 'reportVoice', 'setVoice', 'releaseVoice', 'setPublic', 'world', 'worldPose', 'worldEvent',
  'worldItemSpawn', 'worldItemPickup', 'worldChest', 'worldOfen', 'worldTrade', 'worldMode', 'worldModeVote',
]);

export interface FigurSnapshot {
  state: FzState;
  entered: string[];
  map: string;
  /** Computerspieler samt Gedächtnis (fehlt in älteren Ständen und ohne Bots). */
  bots?: (FzBot & { mind: FzBotMind })[];
  botRng?: RngState;
  nextBot?: number;
  /** Die Raumleitung hat Sätze und Gesten ausgeschaltet. */
  quiet?: true;
}

/** Was der Raum dazu beisteuert. */
export interface FigurHost {
  now(): number;
  connected(memberId: string): boolean;
  send(memberId: string, message: ServerMessage): void;
  changed(): void;
  /** Darf `to` von `from` nichts mehr wahrnehmen (gemeldet)? */
  muted(from: string, to: string): boolean;
}

export class FigurRound {
  private state: FzState;
  private entered = new Set<string>();
  private poseAt = new Map<string, number>();
  private map: FzMap;
  private bots = new Map<string, FzBot & { mind: FzBotMind }>();
  private botRng: Rng;
  private nextBot = 1;
  private botAt = 0;
  private quiet = false;
  /** Ratenbegrenzung je Figur und die zuletzt gemeldeten Lagen im Warteraum – beides nur im Speicher. */
  private sayTimes = new Map<string, number[]>();
  private waitingAt = new Map<string, Vec3>();

  constructor(
    private host: FigurHost,
    seed: string,
    private testMode = false,
    mapId = 'burg',
  ) {
    this.map = mapById(mapId);
    this.state = createState(seed);
    this.botRng = Rng.fromSeed(seed, 'figurenzauber-bots');
  }

  static restore(snapshot: FigurSnapshot, host: FigurHost, testMode = false): FigurRound {
    const round = new FigurRound(host, '', testMode, snapshot.map);
    round.state = structuredClone(snapshot.state);
    forgetPoseTimes(round.state);
    round.entered = new Set(snapshot.entered);
    for (const bot of snapshot.bots ?? []) round.bots.set(bot.id, structuredClone(bot));
    if (snapshot.botRng) round.botRng = new Rng(snapshot.botRng);
    round.nextBot = snapshot.nextBot ?? 1;
    round.quiet = snapshot.quiet === true;
    return round;
  }

  snapshot(): FigurSnapshot {
    const bots = this.bots.size ? { bots: structuredClone([...this.bots.values()]), botRng: structuredClone(this.botRng.state), nextBot: this.nextBot } : {};
    return { state: structuredClone(this.state), entered: [...this.entered], map: this.map.id, ...bots, ...(this.quiet ? { quiet: true as const } : {}) };
  }

  nextDeadline(): number | null {
    const times = [nextDeadline(this.state), this.botDue()].filter((t): t is number => t !== null);
    return times.length ? Math.min(...times) : null;
  }

  /** Ist gerade nur ein Schritt der Computerspieler fällig (keine Phase, kein Tor, niemand abwesend)? */
  onlyBotsDue(): boolean {
    const now = this.host.now();
    const due = this.botDue();
    const rules = nextDeadline(this.state);
    return due !== null && due <= now && (rules === null || rules > now);
  }

  /** Warum diese Nachricht hier nicht geht – oder null. */
  refuses(memberId: string, type: ClientMessage['type']): 'blocked' | 'silenced' | null {
    if (BLOCKED.has(type)) return 'blocked';
    return !SILENCED_ALLOWED.has(type) && this.silenced(memberId) ? 'silenced' : null;
  }

  silenced(memberId: string): boolean {
    return silenced(this.state, memberId);
  }

  private humans(): string[] {
    return [...this.entered].filter((id) => this.host.connected(id));
  }

  /** Wer mitspielt: die verbundenen Menschen und, solange jemand von ihnen da ist, die Computerspieler. */
  private present(): string[] {
    const humans = this.humans();
    return humans.length ? [...humans, ...this.bots.keys()] : [];
  }

  private get minPlayers(): number {
    return this.testMode ? FZ_TEST_MIN_PLAYERS : FZ_MIN_PLAYERS;
  }

  private tickState(): boolean {
    return tick(this.state, this.map, this.present(), this.host.now(), this.minPlayers);
  }

  private viewOf(id: string, present: number, now: number): FzView {
    const view = viewFor(this.state, this.map, id, present, this.minPlayers, now);
    if (this.quiet) view.quiet = true;
    if (this.bots.size) view.bots = [...this.bots.values()].map(({ id: bot, level }) => ({ id: bot, level }));
    return view;
  }

  private sendView(memberId: string, present = this.present().length): void {
    const now = this.host.now();
    this.host.send(memberId, { type: 'figur', now, view: this.viewOf(memberId, present, now) });
  }

  private broadcast(): void {
    const present = this.present().length;
    for (const id of this.humans()) this.sendView(id, present);
  }

  /** Fälliges erledigen (Wecker, Verbinden, Trennen). `force`: Sichten auch ohne Änderung schicken. */
  update(force = false): void {
    let changed = this.tickState();
    if (this.stepBots()) changed = true;
    if (!changed && !force) return;
    this.broadcast();
    this.host.changed();
  }

  /** Neue Verbindung eines Mitglieds, das schon mitspielt: seine Sicht. */
  rejoin(memberId: string): void {
    if (!this.entered.has(memberId)) return;
    this.update(true);
  }

  remove(memberId: string): void {
    this.poseAt.delete(memberId);
    this.waitingAt.delete(memberId);
    this.entered.delete(memberId);
    removePlayer(this.state, this.map, memberId, this.host.now());
    // Ohne Menschen spielen die Computerspieler nicht allein weiter.
    if (!this.entered.size) setRunning(this.state, false);
    this.update(true);
  }

  /** Wann die Computerspieler wieder dran sind; null, wenn es nichts zu tun gibt oder niemand zuschaut. */
  private botDue(): number | null {
    if (!this.bots.size || !this.humans().length) return null;
    const { phase, ending } = this.state;
    if (phase === 'head' || phase === 'play') return [...this.bots.keys()].some((id) => playerOf(this.state, id)?.state === 'alive') ? this.botAt + FIGUR_BOT_TICK_MS : null;
    if (phase !== 'end' || !ending || ending.revealed) return null;
    const guessing = [...this.bots.keys()].some((id) => {
      const p = playerOf(this.state, id);
      return p?.state === 'figure' && p.role !== 'verwandler' && !p.guess;
    });
    return guessing ? this.botAt + BOT_GUESS_TICK_MS : null;
  }

  /**
   * Eine Wirkung an alle, die sie sehen: Menschen bekommen sie geschickt, Computerspieler merken sie sich. Wer sie nur
   * hört, bekommt Art und ungefähren Ort; Computerspieler hören nichts und wissen so nie mehr als Menschen.
   */
  private show(outcome: ActOutcome, now: number): void {
    const { effect } = outcome;
    if (!effect) return;
    const present = this.present().length;
    for (const id of outcome.witnesses ?? []) {
      const bot = this.bots.get(id);
      if (bot) botSee(bot.mind, bot.level, this.viewOf(id, present, now), effect, now, this.botRng);
      else if (this.entered.has(id)) this.host.send(id, { type: 'figur', now, effect });
    }
    const { cue } = outcome;
    if (cue) for (const id of outcome.hearers ?? []) if (this.entered.has(id)) this.host.send(id, { type: 'figur', now, cue });
  }

  /** Geräusche ohne Wirkung (Spuren, Geheimwege) an alle Menschen in Hörweite. */
  private sound(sounds: readonly (FzSound | undefined)[], now: number): void {
    for (const s of sounds) if (s) for (const id of s.hearers) if (this.entered.has(id)) this.host.send(id, { type: 'figur', now, cue: s.cue });
  }

  /** Satz oder Geste an alle, die sie wahrnehmen; liefert, warum nicht. */
  private say(from: string, say: number): FzResult['why'] {
    if (this.quiet) return 'closed';
    const now = this.host.now();
    const audience = sayAudience(this.state, this.map, from, this.waitingAt, now);
    if (!audience) return 'dead';
    let times = this.sayTimes.get(from);
    if (!times) this.sayTimes.set(from, (times = []));
    if (!phraseTake(times, now)) return 'cooldown';
    for (const id of audience) if (this.entered.has(id) && !this.host.muted(from, id)) this.host.send(id, { type: 'figur', now, said: { from, say } });
    return undefined;
  }

  /** Alle Computerspieler einen Schritt weiter; true, wenn sich für alle etwas geändert hat (neue Sichten). */
  private stepBots(): boolean {
    const now = this.host.now();
    const due = this.botDue();
    if (due === null || now < due) return false;
    const dt = Math.min(BOT_MAX_STEP_S, this.botAt ? (now - this.botAt) / 1000 : FIGUR_BOT_TICK_MS / 1000);
    this.botAt = now;
    let changed = false;
    const humans = this.humans();
    const present = humans.length + this.bots.size;
    for (const [id, bot] of this.bots) {
      if (!playerOf(this.state, id)) continue;
      const step = botStep(bot.mind, bot.level, this.viewOf(id, present, now), this.map, now, dt, this.botRng);
      if (step.pos) {
        // Dieselbe Prüfung wie bei Menschen (Tempo, Kartengrenzen, Winden).
        const outcome = applyPose(this.state, this.map, id, this.state.round, step.pos, step.yaw, now);
        if (outcome.correct) bot.mind = freshMind(this.state.round);
        if (outcome.doors) changed = true;
        if (outcome.relay) for (const to of humans) this.host.send(to, { type: 'figurPose', from: id, p: step.pos, yaw: step.yaw });
      }
      if (step.action) {
        const outcome = act(this.state, this.map, id, step.action, now);
        if (!outcome.why) {
          changed = true;
          this.show(outcome, now);
        }
      }
      if (step.say !== undefined) this.say(id, step.say);
    }
    // Ein Zug kann die Runde oder das Raten beendet haben.
    return this.tickState() || changed;
  }

  private addBot(level: FzBot['level']): boolean {
    if (this.entered.size + this.bots.size >= FZ_MAX_PLAYERS) return false;
    const id = `b${this.nextBot++}`;
    this.bots.set(id, { id, level, mind: freshMind() });
    return true;
  }

  action(memberId: string, action: FzAction, isHost: boolean): void {
    const now = this.host.now();
    const reply = (why?: FzResult['why']) => this.host.send(memberId, { type: 'figur', now, result: { act: action.act, ok: !why, ...(why ? { why } : {}) } });
    // Erst Fälliges, damit Züge nie in eine abgelaufene Phase fallen.
    this.update();
    if (action.act === 'enter') {
      this.entered.add(memberId);
      reply();
      return this.update(true);
    }
    if (!this.entered.has(memberId)) return reply('forbidden');
    if (action.act === 'quit') {
      reply();
      return this.remove(memberId);
    }
    if (action.act === 'addBot' || action.act === 'removeBot') {
      if (!isHost) return reply('forbidden');
      if (this.state.phase !== 'waiting') return reply('phase');
      if (action.act === 'addBot') {
        if (!this.addBot(action.level)) return reply('forbidden');
      } else {
        if (!this.bots.delete(action.bot)) return reply('target');
        removePlayer(this.state, this.map, action.bot, now);
      }
      reply();
      return this.update(true);
    }
    if (action.act === 'map') {
      if (!isHost) return reply('forbidden');
      if (this.state.phase !== 'waiting') return reply('phase');
      this.map = mapById(action.map);
      this.waitingAt.clear();
      reply();
      return this.update(true);
    }
    if (action.act === 'start' || action.act === 'stop') {
      if (!isHost) return reply('forbidden');
      if (action.act === 'start' && this.present().length < this.minPlayers) return reply('players');
      setRunning(this.state, action.act === 'start');
      reply();
      return this.update(true);
    }
    if (action.act === 'say') return reply(this.say(memberId, action.say));
    if (action.act === 'quiet') {
      if (!isHost) return reply('forbidden');
      this.quiet = action.on;
      reply();
      return this.update(true);
    }
    const outcome = act(this.state, this.map, memberId, action, now);
    reply(outcome.why);
    if (outcome.why) return;
    this.show(outcome, now);
    // Geheimweg: Der Server hat die Figur versetzt.
    if (outcome.moved) this.host.send(memberId, { type: 'figur', now, correct: { round: this.state.round, p: outcome.moved } });
    this.sound(outcome.sounds ?? [], now);
    this.update(true);
  }

  pose(memberId: string, message: Extract<ClientMessage, { type: 'figurPose' }>): void {
    if (!this.entered.has(memberId)) return;
    const now = this.host.now();
    if (now - (this.poseAt.get(memberId) ?? -Infinity) < FIGUR_POSE_MIN_MS) return;
    this.poseAt.set(memberId, now);
    this.update();
    const outcome = applyPose(this.state, this.map, memberId, message.round, message.p, message.yaw, now);
    if (outcome.correct) this.host.send(memberId, { type: 'figur', now, correct: { round: message.round, p: outcome.correct } });
    if (!outcome.relay) return;
    if (this.state.phase === 'waiting') this.waitingAt.set(memberId, message.p);
    const relay: ServerMessage = { type: 'figurPose', from: memberId, p: message.p, yaw: message.yaw, ...(message.a ? { a: message.a } : {}) };
    for (const id of this.humans()) if (id !== memberId) this.host.send(id, relay);
    this.sound([outcome.noise], now);
    // Trittplatten: nur bei einem Wechsel neue Sichten.
    if (outcome.doors) this.broadcast();
  }
}
