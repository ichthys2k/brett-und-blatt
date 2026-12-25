/**
 * Figurenzauber im Raum: verbindet die reine Rundenlogik (`packages/worlds/figurenzauber`) mit Mitgliedern und Nachrichten.
 * Rollen leben nur hier im Zustand; jedes Mitglied bekommt allein seine Sicht (`viewFor`).
 */
import {
  FZ_MIN_PLAYERS,
  FZ_TEST_MIN_PLAYERS,
  act,
  applyPose,
  createState,
  forgetPoseTimes,
  mapById,
  nextDeadline,
  removePlayer,
  setRunning,
  silenced,
  tick,
  viewFor,
  type FzAction,
  type FzMap,
  type FzResult,
  type FzState,
} from '@brett-und-blatt/world-figurenzauber';
import type { ClientMessage, ServerMessage } from './protocol';

/** Mindestabstand zweier Posen je Mitglied (etwas unter dem 10-Hz-Takt, damit Schwankungen durchgehen). */
export const FIGUR_POSE_MIN_MS = 60;

/** Nachrichten, die auch jemand schicken darf, der sich gerade nicht äußern darf (Verwandelte, Zuschauer). */
const SILENCED_ALLOWED: ReadonlySet<ClientMessage['type']> = new Set(['figur', 'figurPose', 'ping', 'leave', 'kick', 'answerKnock', 'pushUnsubscribe']);

/** Wege vorbei am Server (direkte Verbindungen, Welt-Nachrichten): in diesen Räumen nie. */
const BLOCKED: ReadonlySet<ClientMessage['type']> = new Set([
  'xr', 'rtc', 'pose', 'voice', 'reportVoice', 'setVoice', 'releaseVoice', 'setPublic', 'world', 'worldPose', 'worldEvent',
  'worldItemSpawn', 'worldItemPickup', 'worldChest', 'worldOfen', 'worldTrade', 'worldMode', 'worldModeVote',
]);

export interface FigurSnapshot {
  state: FzState;
  entered: string[];
  map: string;
}

/** Was der Raum dazu beisteuert. */
export interface FigurHost {
  now(): number;
  connected(memberId: string): boolean;
  send(memberId: string, message: ServerMessage): void;
  changed(): void;
}

export class FigurRound {
  private state: FzState;
  private entered = new Set<string>();
  private poseAt = new Map<string, number>();
  private readonly map: FzMap;

  constructor(
    private host: FigurHost,
    seed: string,
    private testMode = false,
    mapId = 'burg',
  ) {
    this.map = mapById(mapId);
    this.state = createState(seed);
  }

  static restore(snapshot: FigurSnapshot, host: FigurHost, testMode = false): FigurRound {
    const round = new FigurRound(host, '', testMode, snapshot.map);
    round.state = structuredClone(snapshot.state);
    forgetPoseTimes(round.state);
    round.entered = new Set(snapshot.entered);
    return round;
  }

  snapshot(): FigurSnapshot {
    return { state: structuredClone(this.state), entered: [...this.entered], map: this.map.id };
  }

  nextDeadline(): number | null {
    return nextDeadline(this.state);
  }

  /** Warum diese Nachricht hier nicht geht – oder null. */
  refuses(memberId: string, type: ClientMessage['type']): 'blocked' | 'silenced' | null {
    if (BLOCKED.has(type)) return 'blocked';
    return !SILENCED_ALLOWED.has(type) && this.silenced(memberId) ? 'silenced' : null;
  }

  silenced(memberId: string): boolean {
    return silenced(this.state, memberId);
  }

  private present(): string[] {
    return [...this.entered].filter((id) => this.host.connected(id));
  }

  private get minPlayers(): number {
    return this.testMode ? FZ_TEST_MIN_PLAYERS : FZ_MIN_PLAYERS;
  }

  private tickState(): boolean {
    return tick(this.state, this.map, this.present(), this.host.now(), this.minPlayers);
  }

  private sendView(memberId: string, present = this.present().length): void {
    const now = this.host.now();
    this.host.send(memberId, { type: 'figur', now, view: viewFor(this.state, this.map, memberId, present, this.minPlayers, now) });
  }

  private broadcast(): void {
    const present = this.present();
    for (const id of present) this.sendView(id, present.length);
  }

  /** Fälliges erledigen (Wecker, Verbinden, Trennen). `force`: Sichten auch ohne Änderung schicken. */
  update(force = false): void {
    if (!this.tickState() && !force) return;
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
    this.entered.delete(memberId);
    removePlayer(this.state, this.map, memberId, this.host.now());
    this.update(true);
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
    if (action.act === 'start' || action.act === 'stop') {
      if (!isHost) return reply('forbidden');
      if (action.act === 'start' && this.present().length < this.minPlayers) return reply('players');
      setRunning(this.state, action.act === 'start');
      reply();
      return this.update(true);
    }
    const outcome = act(this.state, this.map, memberId, action, now);
    reply(outcome.why);
    if (outcome.why) return;
    if (outcome.effect) for (const id of outcome.witnesses ?? []) if (this.entered.has(id)) this.host.send(id, { type: 'figur', now, effect: outcome.effect });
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
    const relay: ServerMessage = { type: 'figurPose', from: memberId, p: message.p, yaw: message.yaw, ...(message.a ? { a: message.a } : {}) };
    for (const id of this.present()) if (id !== memberId) this.host.send(id, relay);
    // Trittplatten: nur bei einem Wechsel neue Sichten.
    if (outcome.doors) this.broadcast();
  }
}
