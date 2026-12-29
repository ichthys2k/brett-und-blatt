import { withHubNames } from './dreiD';
import { CHAT_HISTORY_MAX, OnlineSession, PROTOCOL_VERSION, isReservedRoomCode, type AfterGameInfo, type ClassChatEntry, type ClientMessage, type GameMessage, type OpenRoomListing, type OpenRoomsMessage, type Reaction, type RoomMessage, type ServerMessage, type TableSeat } from '@brett-und-blatt/online';
import { ENCOUNTER_TTL_MS, encounterKind } from '@brett-und-blatt/engine';
import { figureReduced, type SoundName } from '@brett-und-blatt/ui';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { noteMemberClip, noteMemberClipName } from './figureSignals';
import { createBotRunner } from './botRunner';
import { notifyTurn } from './notifications';
import { currentSubscribeMessage, onPushSubscriptionChange } from './push';
import { loadGame, type LoadedGame } from './registry';
import { t } from '../i18n';
import { figureForRoom } from './profilePicture';
import { keepNamesOut } from './errorReport';
import { GAME_SERVER } from './server';
import { inviteFor, partyProof, rememberInvite } from './roomInvite';
import { sound } from './sound';
import { storage, type Profile } from './storage';

export type { OpenRoomListing };
export { GAME_SERVER };

/** Der Server bremst diesen Anschluss gerade (#321): zu viele neue Räume oder vertippte Codes. */
export class TooManyAttemptsError extends Error {
  constructor() {
    super('Zu viele Versuche');
  }
}

/** Passender Fehlertext für eine fehlgeschlagene Anfrage an den Spieleserver. */
export function onlineErrorKey(error: unknown): 'online.tooMany' | 'online.serverError' {
  return error instanceof TooManyAttemptsError ? 'online.tooMany' : 'online.serverError';
}

/** `hub`: Kennung eines 3D-Spiels (Welt-Id oder `rumpelpfad`); öffentliche Räume mit Kennung stehen in der Liste offener Runden. `table`: Tisch-Raum am Dorf (öffentlich, Fantasienamen, D2 #1896). `tableAt`: Tisch in Mutschelbach, an dem der Tisch-Raum sitzt. `classCode`/`orgCode`/`party`: Kreis, dessen Mitglieder in den privaten Raum ohne Anklopfen kommen. */
export async function createRoom(options?: { isPublic?: boolean; world?: boolean; hub?: string; voice?: boolean; table?: boolean; classTable?: boolean; partyName?: string; party?: string; tableAt?: TableSeat; classCode?: string; orgCode?: string; figurenzauber?: boolean }): Promise<string> {
  const response = await fetch(`${GAME_SERVER}/rooms`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ isPublic: options?.isPublic ?? !options?.figurenzauber, ...(options?.figurenzauber ? { figurenzauber: true } : {}), ...(options?.world ? { world: true } : {}), ...(options?.hub ? { hub: options.hub } : {}), ...(options?.voice ? { voice: true } : {}), ...(options?.table ? { table: true } : {}), ...(options?.classTable ? { classTable: true } : {}), ...(options?.tableAt ? { tableAt: options.tableAt } : {}), ...(options?.partyName ? { partyName: options.partyName } : {}), ...(options?.party ? { party: options.party } : {}), ...(options?.classCode ? { classCode: options.classCode } : {}), ...(options?.orgCode ? { orgCode: options.orgCode } : {}) }),
  });
  if (response.status === 429) throw new TooManyAttemptsError();
  if (!response.ok) throw new Error(`Server antwortet mit ${response.status}`);
  const created = (await response.json()) as { code: string; invite?: string };
  rememberInvite(created.code, created.invite);
  return created.code;
}

export async function roomExists(code: string): Promise<boolean> {
  const response = await fetch(`${GAME_SERVER}/rooms/${encodeURIComponent(code)}`);
  // Bremse gegen Durchprobieren (#321): „gerade zu viele Versuche“ heißt nicht „den Raum gibt es nicht“.
  if (response.status === 429) throw new TooManyAttemptsError();
  return response.ok && ((await response.json()) as { exists: boolean }).exists;
}

/** Spiel am Tisch einer Klasse; der Server nennt es nur für Tische, die für die Klasse geöffnet wurden. */
export async function roomGame(code: string): Promise<{ exists: boolean; gameId?: string }> {
  const response = await fetch(`${GAME_SERVER}/rooms/${encodeURIComponent(code)}`);
  if (response.status === 429) throw new TooManyAttemptsError();
  if (!response.ok) throw new Error(`Server antwortet mit ${response.status}`);
  return (await response.json()) as { exists: boolean; gameId?: string };
}

/** Gibt es eine Party bzw. ein Turnier mit diesem Code? Dieselbe Bremse wie beim Raum. */
async function codeExists(path: 'parties' | 'turniere', code: string): Promise<boolean> {
  const response = await fetch(`${GAME_SERVER}/${path}/${encodeURIComponent(code)}`);
  if (response.status === 429) throw new TooManyAttemptsError();
  return response.ok && ((await response.json()) as { exists: boolean }).exists;
}
export const partyExists = (code: string): Promise<boolean> => codeExists('parties', code);
export const tournamentCodeExists = (code: string): Promise<boolean> => codeExists('turniere', code);

/** Wie oft ein Lebenszeichen geht, damit Netz und Proxys die stille Verbindung nicht kappen. */
const OPEN_ROOMS_PING_MS = 30_000;

/**
 * Hält die Liste offener Runden live: eine WebSocket-Verbindung zum Verzeichnis,
 * das bei jeder Änderung die ganze Liste schickt. Bricht die Verbindung ab, wird
 * mit wachsenden Pausen neu verbunden (sofort, wenn die Seite wieder sichtbar ist);
 * bis dahin bleibt die zuletzt bekannte Liste stehen. Gibt eine Abmeldefunktion zurück.
 */
export function watchOpenRooms(onRooms: (rooms: OpenRoomListing[]) => void): () => void {
  if (!GAME_SERVER) return () => {};
  let ws: WebSocket | null = null;
  let stopped = false;
  let retries = 0;
  let retryTimer: number | undefined;
  let pingTimer: number | undefined;

  const connect = () => {
    if (stopped) return;
    const socket = new WebSocket(`${GAME_SERVER!.replace(/^http/, 'ws')}/rooms/open`);
    ws = socket;
    socket.onopen = () => {
      retries = 0;
      pingTimer = window.setInterval(() => {
        if (socket.readyState === WebSocket.OPEN) socket.send('ping');
      }, OPEN_ROOMS_PING_MS);
    };
    socket.onmessage = (event) => {
      if (typeof event.data !== 'string' || event.data === 'pong') return;
      try {
        const message = JSON.parse(event.data) as OpenRoomsMessage;
        if (message.type === 'openRooms' && Array.isArray(message.rooms)) onRooms(message.rooms);
      } catch {
        // Unlesbare Nachricht: ignorieren.
      }
    };
    socket.onclose = () => {
      window.clearInterval(pingTimer);
      if (ws !== socket || stopped) return;
      ws = null;
      const delay = Math.min(30_000, 1000 * 2 ** retries) * (0.75 + Math.random() * 0.5);
      retries++;
      retryTimer = window.setTimeout(connect, delay);
    };
  };

  const onVisible = () => {
    if (document.hidden || stopped || ws) return;
    window.clearTimeout(retryTimer);
    connect();
  };

  connect();
  document.addEventListener('visibilitychange', onVisible);
  return () => {
    stopped = true;
    window.clearTimeout(retryTimer);
    window.clearInterval(pingTimer);
    document.removeEventListener('visibilitychange', onVisible);
    ws?.close();
    ws = null;
  };
}

/** Offene Runden live; null, solange noch keine Liste angekommen ist. */
export async function fetchOpenRooms(): Promise<OpenRoomListing[]> {
  const response = await fetch(`${GAME_SERVER}/rooms/open`);
  if (response.status === 429) throw new TooManyAttemptsError();
  if (!response.ok) throw new Error(`Server antwortet mit ${response.status}`);
  return (await response.json()) as OpenRoomListing[];
}

export function useOpenRooms(): OpenRoomListing[] | null {
  const [rooms, setRooms] = useState<OpenRoomListing[] | null>(null);
  useEffect(() => watchOpenRooms((list) => setRooms(list.map(withHubNames))), []);
  return rooms;
}

/** Antwort des Servers an Nicht-Mitglieder einer Klassenstadt (muss zum Server passen). */
export const KLASSENSTADT_FREMD = 'Das ist nicht deine Klassenstadt.';
/** Ablehnung eines Raums, der früher ein Klassendorf war (Wortlaut wie `room.ts`). */
export const KLASSENDORF_WEG = 'Das Klassendorf gibt es nicht mehr.';

export type ConnectionStatus = 'connecting' | 'open' | 'reconnecting' | 'gone' | 'kicked' | 'outdated' | 'left' | 'knocking' | 'knockDenied' | 'knockTimeout';

/** Klang je Emoji-Reaktion; alle Schnellnachrichten teilen sich einen. */
const REACTION_SOUNDS: Record<Reaction, SoundName> = {
  '👍': 'emoji-daumen',
  '👏': 'emoji-applaus',
  '😂': 'emoji-lachen',
  '😮': 'emoji-staunen',
  '🤔': 'emoji-gruebeln',
  '😏': 'emoji-schmunzeln',
  '🤨': 'emoji-skeptisch',
  '😱': 'emoji-schreck',
  '🎉': 'emoji-konfetti',
  '❤️': 'emoji-herz',
  // Winken hat noch keinen eigenen Klang (neue Klänge wählt Cornelius aus); bis dahin der des Daumens.
  '👋': 'emoji-daumen',
};
/** Die eigene Reaktion kommt als Echo zurück und klingt leiser als die der anderen. */
const OWN_SIGNAL_VOLUME = 0.6;

export interface Signal {
  id: number;
  from: string;
  kind: 'react' | 'say';
  value: string;
  /** Kennung einer Figuren-Reaktion (#1585). */
  clip?: string;
}

/** Die Abstimmung am Rundenende mit der Endzeit nach der Uhr dieses Geräts. */
export type AfterState = AfterGameInfo & { endsAt: number };

export interface RoomState {
  status: ConnectionStatus;
  /** Die eigene Mitgliedsnummer im Raum. */
  you: string | null;
  /** Beamer-Fenster der Raumleitung (#1399): für welches Mitglied dieser Tisch-Bildschirm in der Lobby handeln darf. */
  leader?: string | null;
  /** Serverzeit minus Gerätezeit in ms (aus `welcome`), z. B. für den Countdown der Party-Lobby. */
  serverOffset?: number;
  room: RoomMessage | null;
  game: { session: OnlineSession; loaded: LoadedGame } | null;
  error: string | null;
  /** Kurzer, freundlicher Hinweis ohne Fehler, z. B. „Zu spät – jemand war schneller.“ */
  notice: string | null;
  signals: Signal[];
  /** Hinweise aufs Gerät (#242): hat der Server für dieses Gerät ein Abo? `null`, solange er nichts gesagt hat (nicht eingerichtet). */
  push: boolean | null;
  /** Abstimmung am Rundenende (#298); null, wenn keine läuft. */
  after: AfterState | null;
  /** Offene Begegnungsanfrage an uns (#1585): Absender, Art und Zeitpunkt des Verfalls (Gerätezeit). */
  encounter?: { from: string; kind: string; until: number } | null;
  /** Klassenchat aus festen Bausteinen (#1865): Verlauf im Speicher dieses Geräts, höchstens 50; nur in geschlossenen Welt-Räumen. */
  classChat?: readonly ClassChatEntry[];
  /** Klassenstadt: dieses Gerät gehört einer Klassenleitung (der Server hat es bei der Klasse geprüft); sie darf „Ruhe bitte“. */
  classLead?: boolean;
}

/** Tisch-Bildschirm: gar nicht, ohne Kennung oder mit der Kennung dieses Geräts. */
export type DisplayMode = boolean | 'leader' | 'member';

const HEARTBEAT_MS = 30_000;
const HEARTBEAT_TIMEOUT_MS = 10_000;

let botRunner: ReturnType<typeof createBotRunner> | null = null;

/**
 * Die Verbindung zu einem Raum. Bricht sie ab (Funkloch, Handy gesperrt), verbindet
 * sie sich selbst wieder – mit wachsenden Pausen, damit ein ausgefallener Server
 * nicht von allen gleichzeitig überrannt wird.
 */
export class RoomConnection {
  state: RoomState = { status: 'connecting', you: null, room: null, game: null, error: null, notice: null, signals: [], push: null, after: null };
  private ws: WebSocket | null = null;
  private listeners = new Set<() => void>();
  private retries = 0;
  private retryTimer: number | undefined;
  private stopped = false;
  private nextSignal = 1;
  /** Letzte Anmeldung in der Welt und die Verbindung, über die sie ging. Der Raum führt die Anmeldung je Verbindung. */
  private world: { message: Extract<ClientMessage, { type: 'world' }>; ws: WebSocket | null } | null = null;
  /** Sprachchat (#352): Vermittlungsdaten anderer Geräte, nicht im Zustand. */
  private rtcListeners = new Set<(message: Extract<ServerMessage, { type: 'rtc' }>) => void>();
  /** Zeiger der anderen am Spieltisch: flüchtig, nicht im Zustand (sonst zeichnete sich der ganze Raum neu). */
  private tableFocusListeners = new Set<(message: Extract<ServerMessage, { type: 'tableFocus' }>) => void>();
  /** Einladungen in die Party über die Figur (`partyInvite`): flüchtig, nicht im Zustand. */
  private partyInviteListeners = new Set<(message: Extract<ServerMessage, { type: 'partyInvite' }>) => void>();
  /** Echtzeit-Welten (#1616): WebSocket-Rückfall für Posen und Ereignisse, nicht im Zustand. */
  private worldPoseListeners = new Set<(message: Extract<ServerMessage, { type: 'worldPose' }>) => void>();
  /** Weltgegenstände (#2039): Beute am Boden, Antworten auf das Aufheben. */
  private worldItemListeners = new Set<(message: Extract<ServerMessage, { type: 'worldItems' }>) => void>();
  /** Kreiskiste (#2040): Stand, Antworten und Anteile. */
  private worldChestListeners = new Set<(message: Extract<ServerMessage, { type: 'worldChest' }>) => void>();
  /** Tauschfenster (#2041): Stand, Antworten und Anteile. */
  private worldTradeListeners = new Set<(message: Extract<ServerMessage, { type: 'worldTrade' }>) => void>();
  private worldEventListeners = new Set<(message: Extract<ServerMessage, { type: 'worldEvent' }>) => void>();
  /** Uhr-Abgleich der Welten (#1764): Antworten auf `{type:'ping'}` mit der Serverzeit. */
  private pongListeners = new Set<(serverNow: number) => void>();
  /** Spielnachricht, die eintraf, während die Regeln noch geladen werden. */
  private pendingGame: GameMessage | null = null;
  private loadingGame: string | null = null;

  constructor(
    readonly code: string,
    private profile: Profile | null,
    /** Tisch-Bildschirm (#100): kein Mitglied, nur zuschauen; `leader` meldet sich mit dem Geräte-Token (Beamer-Fenster der Raumleitung, #1399), `member` ebenso, damit der Server die Zugehörigkeit zur Klasse prüfen kann. */
    private readonly display: DisplayMode = false,
    /** Anklopfen (#1120): als Neuer in einem privaten Raum auf die Raumleitung warten. */
    private readonly knock = false,
  ) {
    this.connect();
    document.addEventListener('visibilitychange', this.onVisible);
    // Der Service Worker hat das Abo erneuert (#242): dem Server das neue melden.
    if (!display) this.stopPushWatch = onPushSubscriptionChange(() => void this.reportPush());
  }

  private stopPushWatch: () => void = () => {};
  private lastMessageAt = 0;
  private heartbeat: number | undefined;
  private pingDeadline: number | undefined;

  /** Lebenszeichen: Kam länger nichts, wird gefragt; bleibt die Antwort aus, ist die Verbindung tot und wird neu aufgebaut. */
  private checkAlive = (force = false): void => {
    const ws = this.ws;
    if (!ws || ws.readyState !== WebSocket.OPEN || this.state.status !== 'open' || this.pingDeadline !== undefined) return;
    // Welten fragen ohnehin laufend nach der Serverzeit; dann bleibt das Lebenszeichen still.
    if (Date.now() - this.lastMessageAt < (force ? HEARTBEAT_TIMEOUT_MS : HEARTBEAT_MS)) return;
    ws.send(JSON.stringify({ type: 'ping' } satisfies ClientMessage));
    this.pingDeadline = window.setTimeout(() => {
      this.pingDeadline = undefined;
      if (this.ws !== ws || this.stopped) return;
      this.ws = null;
      ws.close();
      this.state.game?.session.releaseWait();
      this.retry();
    }, HEARTBEAT_TIMEOUT_MS);
  };

  private stopHeartbeat(): void {
    window.clearInterval(this.heartbeat);
    window.clearTimeout(this.pingDeadline);
    this.pingDeadline = undefined;
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  getState = (): RoomState => this.state;

  /** Sprachchat (#352): Vermittlungsdaten anderer Geräte abonnieren. */
  onRtc = (listener: (message: Extract<ServerMessage, { type: 'rtc' }>) => void): (() => void) => {
    this.rtcListeners.add(listener);
    return () => this.rtcListeners.delete(listener);
  };

  onTableFocus = (listener: (message: Extract<ServerMessage, { type: 'tableFocus' }>) => void): (() => void) => {
    this.tableFocusListeners.add(listener);
    return () => this.tableFocusListeners.delete(listener);
  };

  onPartyInvite = (listener: (message: Extract<ServerMessage, { type: 'partyInvite' }>) => void): (() => void) => {
    this.partyInviteListeners.add(listener);
    return () => this.partyInviteListeners.delete(listener);
  };

  /** Echtzeit-Welten (#1616): gedrosselten WebSocket-Posen-Rückfall abonnieren. */
  onWorldPose = (listener: (message: Extract<ServerMessage, { type: 'worldPose' }>) => void): (() => void) => {
    this.worldPoseListeners.add(listener);
    return () => this.worldPoseListeners.delete(listener);
  };

  /** Echtzeit-Welten (#1764): Serverzeit aus Antworten auf `ping` (für die Uhr-Synchronisation) abonnieren. */
  onPong = (listener: (serverNow: number) => void): (() => void) => {
    this.pongListeners.add(listener);
    return () => this.pongListeners.delete(listener);
  };

  /** Echtzeit-Welten (#1616): verlässlichen Welt-Ereignis-Rückfall abonnieren. */
  onWorldEvent = (listener: (message: Extract<ServerMessage, { type: 'worldEvent' }>) => void): (() => void) => {
    this.worldEventListeners.add(listener);
    return () => this.worldEventListeners.delete(listener);
  };

  private figurListeners = new Set<(message: Extract<ServerMessage, { type: 'figur' }>) => void>();
  private figurPoseListeners = new Set<(message: Extract<ServerMessage, { type: 'figurPose' }>) => void>();
  /** Letzte Sicht: Die Bühne lädt später als die Verbindung und bekommt sie beim Abonnieren. */
  private lastFigur: Extract<ServerMessage, { type: 'figur' }> | null = null;

  /** Figurenzauber (verdeckte Rollen): Sicht, Antworten, Wirkungen und Korrekturen abonnieren. */
  onFigur = (listener: (message: Extract<ServerMessage, { type: 'figur' }>) => void): (() => void) => {
    this.figurListeners.add(listener);
    if (this.lastFigur) listener(this.lastFigur);
    return () => this.figurListeners.delete(listener);
  };

  onFigurPose = (listener: (message: Extract<ServerMessage, { type: 'figurPose' }>) => void): (() => void) => {
    this.figurPoseListeners.add(listener);
    return () => this.figurPoseListeners.delete(listener);
  };

  /** Weltgegenstände (#2039): Nachrichten `worldItems` abonnieren. */
  onWorldItems = (listener: (message: Extract<ServerMessage, { type: 'worldItems' }>) => void): (() => void) => {
    this.worldItemListeners.add(listener);
    return () => this.worldItemListeners.delete(listener);
  };

  private worldOfenListeners = new Set<(message: Extract<ServerMessage, { type: 'worldOfen' }>) => void>();
  /** Letzter Stand der Öfen: Wer später zuhört, bekommt ihn gleich (ohne nachzufragen, ältere Server kennen die Nachricht nicht). */
  private lastWorldOfen: Extract<ServerMessage, { type: 'worldOfen' }> | null = null;

  /** Öfen und Werkbankstufen (#1802): Nachrichten `worldOfen` abonnieren. */
  onWorldOfen = (listener: (message: Extract<ServerMessage, { type: 'worldOfen' }>) => void): (() => void) => {
    this.worldOfenListeners.add(listener);
    if (this.lastWorldOfen) listener(this.lastWorldOfen);
    return () => this.worldOfenListeners.delete(listener);
  };

  /** Kreiskiste (#2040): Nachrichten `worldChest` abonnieren. */
  onWorldChest = (listener: (message: Extract<ServerMessage, { type: 'worldChest' }>) => void): (() => void) => {
    this.worldChestListeners.add(listener);
    return () => this.worldChestListeners.delete(listener);
  };

  /** Tauschfenster (#2041): Nachrichten `worldTrade` abonnieren. */
  onWorldTrade = (listener: (message: Extract<ServerMessage, { type: 'worldTrade' }>) => void): (() => void) => {
    this.worldTradeListeners.add(listener);
    return () => this.worldTradeListeners.delete(listener);
  };

  send(message: ClientMessage): void {
    if (message.type === 'world') this.world = message.on ? { message, ws: this.ws?.readyState === WebSocket.OPEN ? this.ws : null } : null;
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(message));
    else if (message.type === 'move') this.state.game?.session.releaseWait(); // Zug ging verloren: Sperre aufheben (WEB-L-3)
  }

  /** Begegnung vorschlagen (`ask`) oder auf eine Anfrage antworten (`yes`/`no`, `peer` = Absender). */
  encounter(op: 'ask' | 'yes' | 'no', peer: string, kind: string): void {
    this.send({ type: 'encounter', op, peer, kind });
    if (op !== 'ask') this.set({ encounter: null });
  }

  /** Eigenen Namen und Bild im Raum ändern; gilt auch beim Wiederverbinden. */
  rename(profile: Profile): void {
    if (this.display) return;
    this.profile = profile;
    const figure = figureForRoom();
    this.send({ type: 'setName', name: profile.name, avatar: profile.avatar, ...(figure ? { figure } : {}) });
  }

  /** Den Raum endgültig verlassen: Der Platz geht an den Computer. */
  leave(): void {
    this.send({ type: 'leave' });
    this.set({ status: 'left' });
    this.dispose();
  }

  dispose(): void {
    this.stopped = true;
    window.clearTimeout(this.retryTimer);
    this.stopHeartbeat();
    document.removeEventListener('visibilitychange', this.onVisible);
    this.stopPushWatch();
    this.ws?.close();
    this.ws = null;
  }

  private set(change: Partial<RoomState>): void {
    this.state = { ...this.state, ...change };
    for (const listener of this.listeners) listener();
  }

  private connect(): void {
    if (this.stopped) return;
    const url = `${GAME_SERVER!.replace(/^http/, 'ws')}/rooms/${encodeURIComponent(this.code)}`;
    const ws = new WebSocket(url);
    this.ws = ws;
    let opened = false;
    ws.onopen = () => {
      opened = true;
      this.retries = 0;
      this.lastMessageAt = Date.now();
      this.stopHeartbeat();
      this.heartbeat = window.setInterval(() => this.checkAlive(), HEARTBEAT_MS);
      const invite = inviteFor(this.code);
      const proof = partyProof();
      const hello: ClientMessage = this.display
        ? { type: 'display', protocol: PROTOCOL_VERSION, ...(this.display !== true ? { token: storage.deviceToken() } : {}), ...(invite ? { invite } : {}) }
        : { type: 'hello', protocol: PROTOCOL_VERSION, token: storage.deviceToken(), name: this.profile?.name ?? '', avatar: this.profile?.avatar ?? '', ...(figureForRoom() ? { figure: figureForRoom() } : {}), ...(this.knock ? { knock: true as const } : {}), ...(invite ? { invite } : {}), ...(proof && !isReservedRoomCode(this.code) ? { party: proof } : {}) };
      ws.send(JSON.stringify(hello));
    };
    ws.onmessage = (event) => {
      if (typeof event.data !== 'string') return;
      let message: ServerMessage;
      try {
        message = JSON.parse(event.data) as ServerMessage;
      } catch {
        return; // unlesbare Nachricht (z. B. Proxy-Fehlerseite) ignorieren
      }
      this.lastMessageAt = Date.now();
      window.clearTimeout(this.pingDeadline);
      this.pingDeadline = undefined;
      this.receive(message);
    };
    ws.onclose = () => {
      if (this.ws !== ws || this.stopped) return;
      this.stopHeartbeat();
      this.ws = null;
      if (['kicked', 'outdated', 'left', 'knockDenied', 'knockTimeout'].includes(this.state.status)) return;
      // Kam gar keine Verbindung zustande, gibt es den Raum vielleicht nicht mehr.
      if (!opened) {
        roomExists(this.code).then(
          (exists) => (exists ? this.retry() : this.set({ status: 'gone' })),
          () => this.retry(),
        );
        return;
      }
      this.retry();
    };
  }

  /** Meldet das Abo dieses Geräts, falls es Hinweise wünscht (#242). */
  private async reportPush(): Promise<void> {
    const message = await currentSubscribeMessage();
    if (message && !this.stopped) this.send(message);
  }

  private retry(): void {
    if (this.stopped) return;
    this.set({ status: 'reconnecting' });
    const delay = Math.min(10_000, 500 * 2 ** this.retries) * (0.75 + Math.random() * 0.5);
    this.retries++;
    this.retryTimer = window.setTimeout(() => this.connect(), delay);
  }

  /** Zurück im Vordergrund (Handy entsperrt): sofort neu verbinden statt zu warten. */
  private onVisible = (): void => {
    if (document.hidden || this.stopped) return;
    if (this.ws) return this.checkAlive(true);
    if (this.state.status !== 'reconnecting') return;
    window.clearTimeout(this.retryTimer);
    this.connect();
  };

  private receive(message: ServerMessage): void {
    switch (message.type) {
      case 'welcome':
        this.set({ status: 'open', you: message.you, leader: message.leader ?? null, serverOffset: message.serverNow - Date.now() });
        // Nach einem Abbruch steht dieses Gerät noch in seiner Welt, für die anderen aber nicht mehr: neu anmelden.
        if (this.world && this.world.ws !== this.ws) this.send(this.world.message);
        return;
      case 'room':
        rememberInvite(this.code, message.invite);
        keepNamesOut(message.members);
        // In der Lobby gibt es keine laufende Partie mehr – auch keine, die gerade noch lädt.
        if (message.phase === 'lobby') this.pendingGame = null;
        return this.set(message.phase === 'lobby' ? { room: message, game: null, after: null } : { room: message });
      case 'classRole':
        return this.set({ classLead: message.lead === true });
      case 'classChat':
        // Verlauf (nach dem Beitritt oder Wiederverbinden) ersetzt den Stand, neue Nachrichten hängen sich an.
        return this.set({ classChat: message.history ? message.entries.slice(-CHAT_HISTORY_MAX) : [...(this.state.classChat ?? []), ...message.entries].slice(-CHAT_HISTORY_MAX) });
      case 'afterGame':
        return this.set({ after: message.after ? { ...message.after, endsAt: Date.now() + (message.after.deadline - message.after.serverNow) } : null });
      case 'game':
        return this.receiveGame(message);
      case 'signal': {
        const signal: Signal = { id: this.nextSignal++, from: message.from, kind: message.kind, value: message.value };
        if (message.clip) signal.clip = message.clip;
        this.set({ signals: [...this.state.signals.slice(-4), signal] });
        if (message.kind === 'react' && message.clip) noteMemberClip(message.from, message.clip);
        const name = message.kind === 'react' ? (REACTION_SOUNDS[message.value as Reaction] ?? 'reaktion') : 'schnellnachricht';
        sound.play(name, { volume: message.from === this.state.you ? OWN_SIGNAL_VOLUME : 1 });
        window.setTimeout(() => this.set({ signals: this.state.signals.filter((s) => s.id !== signal.id) }), 3500);
        return;
      }
      case 'encounter': {
        const note = (text: string) => {
          this.set({ notice: text });
          window.setTimeout(() => this.state.notice === text && this.set({ notice: null }), 3000);
        };
        if (message.event === 'request' && message.from) {
          const request = { from: message.from, kind: message.kind, until: Date.now() + ENCOUNTER_TTL_MS };
          this.set({ encounter: request });
          window.setTimeout(() => this.state.encounter === request && this.set({ encounter: null }), ENCOUNTER_TTL_MS);
          return;
        }
        if (message.event === 'start' && message.from && message.with) {
          const kind = encounterKind(message.kind);
          if (!kind) return;
          this.set({ encounter: null });
          noteMemberClipName(message.from, kind.clip);
          noteMemberClipName(message.with, kind.clip);
          // Bei „Bewegung reduzieren“ bewegt sich nichts: dann sagt ein Text, was passiert.
          if (figureReduced()) {
            const name = (id: string) => this.state.room?.members.find((m) => m.id === id)?.name ?? '';
            note(t('online.encounter.started', { a: name(message.from), b: name(message.with), kind: kind.label }));
          }
          return;
        }
        if (message.event === 'declined') return note(t('online.encounter.declined'));
        if (message.event === 'expired') return note(t('online.encounter.expired'));
        return;
      }
      case 'error':
        // Veraltete Züge löst der Server selbst auf – kein Grund für eine Meldung.
        if (message.code === 'staleMove') return;
        if (message.code === 'protocol') return this.set({ status: 'outdated' });
        // Fremde Klassenstadt: der Server schließt die Verbindung; nicht neu verbinden, die Welt zeigt den Hinweis.
        if (message.code === 'notAllowed' && (message.message === KLASSENSTADT_FREMD || message.message === KLASSENDORF_WEG)) return this.set({ status: 'kicked', error: message.message });
        // Kein neuer Spielstand folgt: sonst bliebe der Zug gesperrt (WEB-L-3).
        if (['illegalMove', 'tooLate', 'notAllowed', 'tooFast'].includes(message.code)) this.state.game?.session.releaseWait();
        if (message.code === 'tooLate') {
          this.set({ notice: message.message });
          window.setTimeout(() => this.state.notice === message.message && this.set({ notice: null }), 1500);
          return;
        }
        this.set({ error: message.message });
        window.setTimeout(() => this.state.error === message.message && this.set({ error: null }), 4000);
        return;
      case 'joinDenied': {
        const text = t('join.denied');
        this.set({ notice: text });
        window.setTimeout(() => this.state.notice === text && this.set({ notice: null }), 4000);
        return;
      }
      case 'kicked':
        return this.set({ status: 'kicked' });
      case 'knock':
        return this.set({ status: message.state === 'waiting' ? 'knocking' : message.state === 'denied' ? 'knockDenied' : 'knockTimeout' });
      case 'pushState':
        this.set({ push: message.enabled });
        // Wünscht dieses Gerät Hinweise, der Server kennt aber kein Abo (neu verbunden, Endpunkt gewechselt): neu melden.
        if (!message.enabled) void this.reportPush();
        return;
      case 'pong':
        for (const listener of this.pongListeners) listener(message.serverNow);
        return;
      case 'rtc':
        for (const listener of this.rtcListeners) listener(message);
        return;
      case 'partyInvite':
        for (const listener of this.partyInviteListeners) listener(message);
        return;
      case 'tableFocus':
        for (const listener of this.tableFocusListeners) listener(message);
        return;
      case 'figur':
        if (message.view) this.lastFigur = { type: 'figur', now: message.now, view: message.view };
        for (const listener of this.figurListeners) listener(message);
        return;
      case 'figurPose':
        for (const listener of this.figurPoseListeners) listener(message);
        return;
      case 'worldPose':
        for (const listener of this.worldPoseListeners) listener(message);
        return;
      case 'worldEvent':
        for (const listener of this.worldEventListeners) listener(message);
        return;
      case 'worldItems':
        for (const listener of this.worldItemListeners) listener(message);
        return;
      case 'worldOfen':
        if (message.view) this.lastWorldOfen = { type: 'worldOfen', view: message.view, ...(message.grants ? { grants: message.grants } : {}) };
        for (const listener of this.worldOfenListeners) listener(message);
        return;
      case 'worldChest':
        for (const listener of this.worldChestListeners) listener(message);
        return;
      case 'worldTrade':
        for (const listener of this.worldTradeListeners) listener(message);
        return;
      case 'pose':
        // Nur für Brillen; die Web-App bekommt keine, falls doch: übergehen.
        return;
      case 'gather':
        // „Alle an die Plätze“ (#916) betrifft nur den 3D-Tisch der VR-App.
        return;
    }
  }

  private receiveGame(message: GameMessage): void {
    const current = this.state.game;
    if (current && current.session.id === `${this.code}/${message.round}` && current.loaded.info.id === message.gameId) {
      current.session.update(message);
      if (message.yourSeat !== null && message.current.includes(message.yourSeat)) {
        notifyTurn(current.loaded.info.name);
      }
      return;
    }
    // Neue Partie: erst Regeln und Oberfläche laden, dann die Sitzung anlegen.
    this.pendingGame = message;
    if (this.loadingGame === message.gameId) return;
    this.loadingGame = message.gameId;
    loadGame(message.gameId).then((loaded) => {
      if (this.loadingGame === message.gameId) this.loadingGame = null;
      const latest = this.pendingGame;
      // Wartet inzwischen ein anderes Spiel auf seine Regeln, bleibt dessen Nachricht liegen.
      if (!latest || latest.gameId !== loaded.info.id) return;
      this.pendingGame = null;
      if (this.stopped) return;
      botRunner ??= createBotRunner();
      const session = new OnlineSession(latest, { module: loaded.module, roomCode: this.code, send: (m) => this.send(m), botRunner });
      this.set({ game: { session, loaded } });
      if (latest.yourSeat !== null && latest.current.includes(latest.yourSeat)) {
        notifyTurn(loaded.info.name);
      }
    }, () => {
      // Laden gescheitert (Funkloch, Chunk nach Update weg): nächste Nachricht darf es erneut versuchen (WEB-L-2).
      if (this.loadingGame === message.gameId) this.loadingGame = null;
      this.set({ error: 'Das Spiel konnte nicht geladen werden. Bitte die Seite neu laden.' });
    });
  }
}

/** Verbindung zu einem Raum für die Dauer eines Bildschirms. */
export function useRoomConnection(code: string, profile: Profile | null, display: DisplayMode = false, knock = false): [RoomState | null, RoomConnection | null] {
  const [connection, setConnection] = useState<RoomConnection | null>(null);
  useEffect(() => {
    if (!code || (!profile && !display) || !GAME_SERVER) {
      setConnection(null);
      return;
    }
    const next = new RoomConnection(code, profile, display, knock);
    setConnection(next);
    return () => next.dispose();
  }, [code, profile, display, knock]);
  const state = useSyncExternalStore(connection?.subscribe ?? noopSubscribe, connection?.getState ?? nullState);
  return [connection ? state : null, connection];
}

const noopSubscribe = () => () => {};
const nullState = () => null;
