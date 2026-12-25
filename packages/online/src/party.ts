/**
 * Party (Vorhaben Party-Ansicht, #1875): ein dauerhafter Kreis von höchstens sechs Personen, der neben den
 * Spielräumen lebt und jede Partie überdauert. Der Party-Raum vermittelt nur: wer dazugehört, wer die Leitung
 * hat, welches Spiel gewählt ist, in welchen Spielraum alle gehen, und die Vermittlungsdaten (`rtc`) für den
 * Sprachchat. Die Stimme läuft direkt zwischen den Geräten; der Server hört und speichert keinen Ton.
 *
 * Rein und ohne Anbieterbindung wie `Room`: der Worker reicht Verbindungen und Nachrichten durch und sorgt
 * für Speicher und Wecker.
 */
import { MAX_NAME_LENGTH, cleanAvatar, cleanPersonName, figureField } from './names';
import { parseRoomCode } from './codes';
import { parseRtcSignal, type MemberInfo, type RtcSignal } from './protocol';

/** Mehr Personen schaffen direkte Verbindungen zwischen allen Paaren nicht mehr (5 je Gerät). */
export const PARTY_MAX_MEMBERS = 6;
/** So lange bleibt eine Party ohne verbundene Person bestehen (Handy gesperrt, Seite neu geladen). */
export const PARTY_IDLE_MS = 15 * 60_000;
/** Kennung eines Geräts, die es beim Wiederverbinden wieder zur selben Person macht. */
export const PARTY_KEY_PATTERN = /^[A-Za-z0-9_-]{16,64}$/;

/** Gesten der Bühne: feste Bausteine, nie Text (Clip-Namen der Spielfigur). Keine verhöhnenden Gesten. */
export const PARTY_EMOTES = [
  'winken',
  'jubeln',
  'tanzen_1',
  'klatschen',
  'verbeugen',
  // Alle freundlichen Bewegungen des gemeinsamen Reaktionsrads (`FIGURE_REACTIONS`, #1971).
  'huepfen',
  'staunen',
  'daumen_hoch',
  'schade',
  'nachdenken',
  'streicheln',
  'nicken',
  'schlafen',
] as const;
export type PartyEmote = (typeof PARTY_EMOTES)[number];

export type PartyClientMessage =
  | { type: 'hello'; key: string; name: string; avatar?: string; figure?: string }
  | { type: 'voice'; on: boolean }
  /** Bereit-Zeichen über der Figur; gilt, bis die Party in einen Raum geht oder zur Bühne zurückkehrt. */
  | { type: 'ready'; on: boolean }
  /** Geste auf der Bühne, für alle sichtbar. */
  | { type: 'emote'; emote: PartyEmote }
  | { type: 'rtc'; to: string; signal: RtcSignal }
  /** Leitung: Spiel wählen (`null` = keins). */
  | { type: 'pick'; game: string | null }
  /** Leitung: Alle gehen in diesen Raum (den die Leitung zuvor angelegt hat); mit `world` in diese 3D-Welt (#1879). */
  | { type: 'go'; room: string; world?: string }
  /** Leitung: Zurück zur Bühne. Auch jede Person darf für sich zurückkehren, ohne dass sich etwas ändert. */
  | { type: 'stage' }
  /** Leitung: Ruhemodus (#1880): Sprache für alle aus, bis die Leitung ihn beendet (Unterricht, Ansagen). */
  | { type: 'quiet'; on: boolean }
  | { type: 'reportVoice'; member: string }
  | { type: 'releaseVoice'; member: string }
  | { type: 'kick'; member: string }
  | { type: 'leave' };

/** Ein Mitglied: dieselben Felder wie im Spielraum, damit `peerWishes` und die Sprachleiste sie lesen können. */
export interface PartyMember extends MemberInfo {
  leader?: true;
  /** Hat „bereit“ gedrückt. */
  ready?: true;
}

export interface PartyView {
  code: string;
  you: string;
  leader: string;
  /** Gewähltes Spiel, `null` ohne Wahl. */
  game: string | null;
  /** Spielraum, in dem die Party gerade spielt, `null` auf der Bühne. */
  room: string | null;
  /** Kennung der 3D-Welt, wenn der Raum eine Welt ist (#1879). */
  world?: string;
  /** Ruhemodus: niemand spricht. */
  quiet?: true;
  /** Dauerhaft ohne Sprache, weil die Party über das Schwarze Brett zustande kam; `quiet` ist dann immer gesetzt. */
  silent?: true;
  members: PartyMember[];
}

export type PartyServerMessage =
  | ({ type: 'party' } & PartyView)
  | { type: 'rtc'; from: string; signal: RtcSignal }
  /** Eine Person macht eine Geste. */
  | { type: 'emote'; from: string; emote: PartyEmote }
  /** Alle gehen in diesen Spielraum. */
  | { type: 'go'; room: string; game: string | null; world?: string }
  | { type: 'error'; message: string; fatal?: boolean };

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const GAME_ID = /^[a-z0-9][a-z0-9-]{0,59}$/;
const MEMBER_ID = /^[a-z0-9]{6,12}$/;

/** Liest eine Nachricht vom Browser; Ungültiges ergibt null. */
export function parsePartyMessage(raw: string): PartyClientMessage | null {
  if (raw.length > 20_000) return null;
  let m: unknown;
  try {
    m = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isRecord(m)) return null;
  switch (m.type) {
    case 'hello':
      return typeof m.key === 'string' && PARTY_KEY_PATTERN.test(m.key) && typeof m.name === 'string' && m.name.length <= 80
        ? { type: 'hello', key: m.key, name: m.name, ...(typeof m.avatar === 'string' ? { avatar: m.avatar.slice(0, 16) } : {}), ...figureField(m.figure) }
        : null;
    case 'voice':
      return typeof m.on === 'boolean' ? { type: 'voice', on: m.on } : null;
    case 'ready':
      return typeof m.on === 'boolean' ? { type: 'ready', on: m.on } : null;
    case 'emote':
      return typeof m.emote === 'string' && (PARTY_EMOTES as readonly string[]).includes(m.emote) ? { type: 'emote', emote: m.emote as PartyEmote } : null;
    case 'rtc': {
      const signal = parseRtcSignal(m.signal);
      return typeof m.to === 'string' && MEMBER_ID.test(m.to) && signal ? { type: 'rtc', to: m.to, signal } : null;
    }
    case 'pick':
      return m.game === null || (typeof m.game === 'string' && GAME_ID.test(m.game)) ? { type: 'pick', game: m.game } : null;
    case 'go': {
      const room = typeof m.room === 'string' ? parseRoomCode(m.room) : null;
      return room ? { type: 'go', room, ...(typeof m.world === 'string' && GAME_ID.test(m.world) ? { world: m.world } : {}) } : null;
    }
    case 'stage':
      return { type: 'stage' };
    case 'quiet':
      return typeof m.on === 'boolean' ? { type: 'quiet', on: m.on } : null;
    case 'leave':
      return { type: 'leave' };
    case 'reportVoice':
    case 'releaseVoice':
    case 'kick':
      return typeof m.member === 'string' && MEMBER_ID.test(m.member) ? { type: m.type, member: m.member } : null;
    default:
      return null;
  }
}

interface Stored {
  id: string;
  key: string;
  name: string;
  avatar: string;
  figure?: string;
  voiceMuted: boolean;
  joinedAt: number;
}

export interface PartySnapshot {
  code: string;
  leader: string | null;
  game: string | null;
  room: string | null;
  world?: string | null;
  quiet?: boolean;
  /** Dauerhaft ohne Sprache; fehlt in Schnappschüssen vor dem 25.12.2026. */
  silent?: boolean;
  members: Stored[];
  /** Ab diesem Zeitpunkt (ms) darf die Party gelöscht werden; `null`, solange jemand da ist. */
  expiresAt: number | null;
}

export interface PartyDeps {
  now(): number;
  randomId(): string;
  send(connection: string, message: PartyServerMessage): void;
  close(connection: string): void;
}

const SILENT_TEXT = 'Diese Party war am Schwarzen Brett und bleibt ohne Sprache.';

export class Party {
  private members = new Map<string, Stored>();
  /** Verbindung → Mitglied (`null` vor dem `hello`). */
  private connections = new Map<string, string | null>();
  /** Wer gerade im Sprachchat ist (nur im Speicher; geht mit der Verbindung verloren). */
  private voice = new Set<string>();
  /** Wer „bereit“ ist (nur im Speicher). */
  private ready = new Set<string>();
  private leader: string | null = null;
  private game: string | null = null;
  private room: string | null = null;
  private world: string | null = null;
  private quiet = false;
  private silent = false;
  private expiresAt: number | null = null;

  constructor(
    readonly code: string,
    private readonly deps: PartyDeps,
  ) {}

  static restore(snapshot: PartySnapshot, deps: PartyDeps): Party {
    const party = new Party(snapshot.code, deps);
    for (const member of snapshot.members) party.members.set(member.id, member);
    party.leader = snapshot.leader;
    party.game = snapshot.game;
    party.room = snapshot.room;
    party.world = snapshot.world ?? null;
    party.silent = snapshot.silent === true;
    party.quiet = party.silent || snapshot.quiet === true;
    party.expiresAt = snapshot.expiresAt;
    return party;
  }

  /** Gehört dieser Schlüssel (nur dem Gerät bekannt) zu einem Mitglied? Grundlage für die TURN-Ausgabe (Audit SRV-B-09). */
  hasMemberKey(key: string): boolean {
    return key.length >= 16 && [...this.members.values()].some((m) => m.key === key);
  }

  snapshot(): PartySnapshot {
    return { code: this.code, leader: this.leader, game: this.game, room: this.room, world: this.world, quiet: this.quiet, silent: this.silent, members: [...this.members.values()], expiresAt: this.expiresAt };
  }

  /** Gehört dieser Schlüssel der Leitung? */
  isLeaderKey(key: string): boolean {
    return this.leader !== null && this.hasMemberKey(key) && this.members.get(this.leader)?.key === key;
  }

  /** Dauerhaft ohne Sprache (Gruppe vom Schwarzen Brett)? */
  get isSilent(): boolean {
    return this.silent;
  }

  /** Macht die Party dauerhaft still: Ruhemodus an, Sprache aus; das nimmt niemand zurück, auch nicht die Leitung. */
  silence(): void {
    if (this.silent) return;
    this.silent = true;
    this.quiet = true;
    this.voice.clear();
    this.broadcast();
  }

  /**
   * Die Party wird am Schwarzen Brett ausgeschrieben („Party sucht Mitglieder“). Das darf nur die Leitung, nachgewiesen
   * mit ihrem Schlüssel. Weil danach Fremde beitreten können, bleibt die Party ab jetzt ohne Sprache, auch wenn der
   * Zettel wieder abgenommen wird. Liefert die freien Plätze oder `null` (nicht die Leitung oder voll).
   */
  advertise(key: string): { free: number } | null {
    const free = this.freeSeats();
    if (free <= 0 || !this.isLeaderKey(key)) return null;
    this.silence();
    return { free };
  }

  /** Wie viele Plätze noch frei sind. */
  freeSeats(): number {
    return PARTY_MAX_MEMBERS - this.members.size;
  }

  /** Wann der Wecker die Party löschen soll; `null`, solange jemand verbunden ist. */
  expiry(): number | null {
    return this.expiresAt;
  }

  expired(): boolean {
    return this.expiresAt !== null && this.deps.now() >= this.expiresAt && this.connectedIds().length === 0;
  }

  /** Nach dem Aufwachen: eine bestehende Verbindung ihrem Mitglied wieder zuordnen. */
  reattach(connection: string, memberId: string | null): void {
    this.connections.set(connection, memberId && this.members.has(memberId) ? memberId : null);
  }

  connect(connection: string): void {
    this.connections.set(connection, null);
  }

  /** Setzt den Sprachchat-Zustand nach dem Aufwachen zurück, soweit er an der Verbindung hing. */
  restoreVoice(memberId: string, on: boolean): void {
    if (on && !this.quiet) this.voice.add(memberId);
  }

  memberOf(connection: string): string | null {
    return this.connections.get(connection) ?? null;
  }

  isVoice(memberId: string): boolean {
    return this.voice.has(memberId);
  }

  disconnect(connection: string): void {
    const id = this.connections.get(connection) ?? null;
    this.connections.delete(connection);
    if (!id) return;
    if (!this.connectedIds().includes(id)) {
      this.voice.delete(id);
      this.ready.delete(id);
    }
    this.afterChange();
  }

  receive(connection: string, raw: string): void {
    if (!this.connections.has(connection)) return;
    const message = parsePartyMessage(raw);
    if (!message) return this.fail(connection, 'Das habe ich nicht verstanden.');
    if (message.type === 'hello') return this.hello(connection, message);
    const id = this.connections.get(connection) ?? null;
    if (!id) return this.fail(connection, 'Erst anmelden.');
    const isLeader = id === this.leader;
    switch (message.type) {
      case 'voice':
        if (message.on && this.silent) return this.fail(connection, SILENT_TEXT);
        if (message.on && this.quiet) return this.fail(connection, 'Die Leitung hat den Ruhemodus eingeschaltet.');
        if (message.on && this.members.get(id)?.voiceMuted) return this.fail(connection, 'Du bist im Sprachchat stumm geschaltet.');
        if (message.on) this.voice.add(id);
        else this.voice.delete(id);
        return this.broadcast();
      case 'ready':
        if (message.on) this.ready.add(id);
        else this.ready.delete(id);
        return this.broadcast();
      case 'emote':
        for (const conn of this.connections.keys()) this.deps.send(conn, { type: 'emote', from: id, emote: message.emote });
        return;
      case 'rtc': {
        // Die Vermittlung dient nur der Sprache: In einer dauerhaft stillen Party gibt es keine.
        if (this.silent) return;
        // Nur zwischen Mitgliedern und nur zu verbundenen Geräten.
        const to = this.connectionOf(message.to);
        if (to && message.to !== id) this.deps.send(to, { type: 'rtc', from: id, signal: message.signal });
        return;
      }
      case 'pick':
        if (!isLeader) return this.fail(connection, 'Das darf nur die Leitung.');
        this.game = message.game;
        return this.broadcast();
      case 'go':
        if (!isLeader) return this.fail(connection, 'Das darf nur die Leitung.');
        this.room = message.room;
        this.world = message.world ?? null;
        this.ready.clear();
        this.broadcast();
        for (const conn of this.connections.keys()) this.deps.send(conn, { type: 'go', room: message.room, game: this.game, ...(message.world ? { world: message.world } : {}) });
        return;
      case 'stage':
        if (!isLeader) return;
        this.room = null;
        this.world = null;
        this.ready.clear();
        return this.broadcast();
      case 'quiet':
        if (!isLeader) return this.fail(connection, 'Das darf nur die Leitung.');
        if (this.silent) return message.on ? undefined : this.fail(connection, SILENT_TEXT);
        this.quiet = message.on;
        if (message.on) this.voice.clear();
        return this.broadcast();
      case 'reportVoice': {
        const target = this.members.get(message.member);
        if (!target || message.member === id || !this.voice.has(id)) return;
        target.voiceMuted = true;
        this.voice.delete(message.member);
        return this.broadcast();
      }
      case 'releaseVoice': {
        if (!isLeader) return this.fail(connection, 'Das darf nur die Leitung.');
        const target = this.members.get(message.member);
        if (target) target.voiceMuted = false;
        return this.broadcast();
      }
      case 'kick':
        if (!isLeader || message.member === id) return this.fail(connection, 'Das darf nur die Leitung.');
        return this.remove(message.member, 'Die Leitung hat dich aus der Party genommen.');
      case 'leave':
        return this.remove(id, null);
    }
  }

  private hello(connection: string, message: Extract<PartyClientMessage, { type: 'hello' }>): void {
    const name = cleanPersonName(message.name, MAX_NAME_LENGTH);
    if (!name) return this.fail(connection, 'Dieser Name geht nicht.');
    // Eine Verbindung gehört zu höchstens einem Mitglied.
    const current = this.connections.get(connection);
    if (current && this.members.get(current)?.key !== message.key) return this.fail(connection, 'Diese Verbindung ist schon angemeldet.');
    let member = [...this.members.values()].find((m) => m.key === message.key);
    if (!member) {
      if (this.members.size >= PARTY_MAX_MEMBERS) {
        this.deps.send(connection, { type: 'error', message: 'Die Party ist voll.', fatal: true });
        this.deps.close(connection);
        return;
      }
      member = { id: this.deps.randomId(), key: message.key, name, avatar: cleanAvatar(message.avatar ?? ''), ...(message.figure ? { figure: message.figure } : {}), voiceMuted: false, joinedAt: this.deps.now() };
      this.members.set(member.id, member);
      this.leader ??= member.id;
    } else {
      member.name = name;
      if (message.avatar) member.avatar = cleanAvatar(message.avatar);
      if (message.figure) member.figure = message.figure;
      else delete member.figure;
      // Ein zweites Gerät derselben Person ersetzt das erste.
      const older = this.connectionOf(member.id);
      if (older && older !== connection) {
        this.connections.set(older, null);
        this.deps.close(older);
      }
    }
    this.connections.set(connection, member.id);
    this.expiresAt = null;
    this.ensureLeader();
    this.broadcast();
  }

  private remove(memberId: string, reason: string | null): void {
    const conn = this.connectionOf(memberId);
    this.members.delete(memberId);
    this.voice.delete(memberId);
    this.ready.delete(memberId);
    if (conn) {
      if (reason) this.deps.send(conn, { type: 'error', message: reason, fatal: true });
      this.connections.set(conn, null);
      this.deps.close(conn);
    }
    this.afterChange();
  }

  private afterChange(): void {
    this.ensureLeader();
    if (this.members.size === 0) this.expiresAt = this.deps.now();
    else if (this.connectedIds().length === 0) this.expiresAt = this.deps.now() + PARTY_IDLE_MS;
    this.broadcast();
  }

  /** Die Leitung geht an die dienstälteste verbundene Person, wenn die bisherige weg ist. */
  private ensureLeader(): void {
    const connected = this.connectedIds();
    if (this.leader && this.members.has(this.leader) && (connected.includes(this.leader) || connected.length === 0)) return;
    const next = [...this.members.values()].filter((m) => connected.includes(m.id)).sort((a, b) => a.joinedAt - b.joinedAt)[0];
    this.leader = next?.id ?? [...this.members.keys()][0] ?? null;
  }

  private connectedIds(): string[] {
    return [...new Set([...this.connections.values()].filter((v): v is string => v !== null))];
  }

  private connectionOf(memberId: string): string | null {
    for (const [conn, id] of this.connections) if (id === memberId) return conn;
    return null;
  }

  private fail(connection: string, message: string): void {
    this.deps.send(connection, { type: 'error', message });
  }

  view(you: string): PartyView {
    const connected = this.connectedIds();
    const members = [...this.members.values()]
      .sort((a, b) => a.joinedAt - b.joinedAt)
      .map((m): PartyMember => ({
        id: m.id,
        name: m.name,
        avatar: m.avatar,
        ...(m.figure ? { figure: m.figure } : {}),
        connected: connected.includes(m.id),
        ...(this.voice.has(m.id) ? { voice: true as const } : {}),
        ...(m.voiceMuted ? { voiceMuted: true as const } : {}),
        ...(m.id === this.leader ? { leader: true as const } : {}),
        ...(this.ready.has(m.id) ? { ready: true as const } : {}),
      }));
    return { code: this.code, you, leader: this.leader ?? '', game: this.game, room: this.room, ...(this.world ? { world: this.world } : {}), ...(this.quiet ? { quiet: true as const } : {}), ...(this.silent ? { silent: true as const } : {}), members };
  }

  private broadcast(): void {
    for (const [conn, id] of this.connections) if (id) this.deps.send(conn, { type: 'party', ...this.view(id) });
  }
}
