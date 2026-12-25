/**
 * Verbindung zum Spieleserver über das offene Protokoll (#334). Die XR-App kennt keine
 * Spielregeln: Sie zeigt `view`, bietet `legalMoves` (mit `moveLabels`) an und schickt den
 * gewählten Eintrag unverändert zurück. Typen kommen aus `packages/online`.
 */
import { AVATARS, PROTOCOL_VERSION, isRoomInvite, type ClientMessage, type GameMessage, type RoomMessage, type ServerMessage } from '@brett-und-blatt/online';
import type { AfterState } from './scene/round-end';
import { useCallback, useEffect, useRef, useState } from 'react';
import { goHome } from './ui-state';

/** Flüchtige VR-Nachrichten (#351), die nicht in den Zustand gehören. */
export type XrMessage = Extract<ServerMessage, { type: 'rtc' | 'pose' }>;

const DEFAULT_SERVER = 'https://brett-und-blatt.lipponer.workers.dev';

/** Adresse des Spieleservers: `?server=` (Tests, lokal) vor Build-Variable vor dem echten Server. */
export function serverUrl(): string {
  const fromQuery = new URLSearchParams(location.search).get('server');
  const fromBuild = import.meta.env.VITE_GAME_SERVER as string | undefined;
  return (fromQuery || fromBuild || DEFAULT_SERVER).replace(/\/+$/, '');
}

const STORE = 'brett-und-blatt-xr';

interface Stored {
  token: string;
  name: string;
  avatar: string;
  /** Figur des Avatars in der Taverne (T4, #911); fehlt = feste Figur aus der Kennung. */
  figure?: string;
}

/** Name, Bild und geheime Gerätekennung bleiben im Browser (localStorage, mit Rückfall). */
export function loadProfile(): Stored {
  try {
    const raw = JSON.parse(localStorage.getItem(STORE) ?? 'null') as Partial<Stored> | null;
    if (raw?.token && raw.token.length >= 16) return { token: raw.token, name: raw.name ?? 'Gast', avatar: raw.avatar ?? AVATARS[0]!, ...(raw.figure ? { figure: raw.figure } : {}) };
  } catch {
    // Kein Speicher (privates Fenster): dann gilt die Kennung nur für diese Sitzung.
  }
  const profile = { token: `xr-${crypto.randomUUID()}`, name: 'Gast', avatar: AVATARS[0]! };
  saveProfile(profile);
  return profile;
}

export function saveProfile(profile: Stored): void {
  try {
    localStorage.setItem(STORE, JSON.stringify(profile));
  } catch {
    // ohne Speicher weiter
  }
}

export async function createRoom(server: string): Promise<string> {
  const response = await fetch(`${server}/rooms`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ isPublic: false }) });
  if (response.status !== 201) throw new Error(`Tisch eröffnen ging nicht (HTTP ${response.status}).`);
  const created = (await response.json()) as { code: string; invite?: string };
  rememberInvite(created.code, created.invite);
  return created.code;
}

/**
 * Einladungsschlüssel privater Räume, nur für diese Sitzung: aus dem Link (`#<Code>?einladung=…`), von Freunden oder vom Raum
 * selbst. Ohne Schlüssel klopft man an.
 */
const invites = new Map<string, string>();
export function rememberInvite(code: string, invite: unknown): void {
  if (isRoomInvite(invite)) invites.set(code, invite);
}

/**
 * Öffentliche Taverne (T9a, #916): der Server nennt die erste Taverne mit freiem Platz. Ohne
 * eingerichteten Umweg-Server (TURN) gibt es keine öffentliche Taverne.
 */
export async function openTavern(server: string): Promise<{ code: string; number: number }> {
  const response = await fetch(`${server}/taverne`, { method: 'POST' });
  const data = (await response.json().catch(() => ({}))) as { code?: string; number?: number; error?: string; message?: string };
  if (response.ok && data.code) return { code: data.code, number: data.number ?? 1 };
  if (data.error === 'full') throw new Error('Alle öffentlichen Tavernen sind gerade voll. Versuch es gleich noch einmal.');
  throw new Error(data.message ?? `Die öffentliche Taverne ist gerade nicht erreichbar (HTTP ${response.status}).`);
}

/** Eine Reaktion oder Schnellnachricht, die gerade über einem Platz schwebt. */
export interface Signal {
  id: number;
  from: string;
  kind: 'react' | 'say';
  value: string;
  /** Kennung einer Rad-Reaktion (#1585), nur wenn der Absender eine Figur-Bewegung mitschickt. */
  clip?: string;
  at: number;
}

/** Anklopfen (#1120): beim nächsten Betreten dieses Raums als Neuer auf die Raumleitung warten (Nachkommen zu Freunden). */
let knockFor: string | null = null;
export function knockNext(code: string): void {
  knockFor = code;
}

export interface RoomState {
  status: 'connecting' | 'open' | 'reconnecting' | 'closed';
  /** Anklopfen (#1120): wartet auf die Raumleitung, abgelehnt oder ohne Antwort. */
  knock?: 'waiting' | 'denied' | 'timeout';
  you: string | null;
  room: RoomMessage | null;
  game: GameMessage | null;
  /** Ortszeit, zu der die letzte `game`-Nachricht ankam (zum Weiterzählen der Uhren). */
  gameAt: number;
  signals: Signal[];
  error: string | null;
  /** Laufende Abstimmung am Rundenende (#298). */
  after: AfterState | null;
  /** Für die Lastmessung (#339): empfangene Nachrichten und Zeichen, gesendete Nachrichten. */
  stats: { received: number; receivedChars: number; sent: number };
}

const initialRoomState = (): RoomState => ({ status: 'connecting', you: null, room: null, game: null, gameAt: 0, signals: [], error: null, after: null, stats: { received: 0, receivedChars: 0, sent: 0 } });

/**
 * Hält die WebSocket-Verbindung zu einem Raum, meldet sich mit `hello` an und verbindet nach
 * einem Abbruch mit demselben Token neu (Wiedereinstieg). Ein Herzschlag mit `ping` bemerkt
 * Funklöcher, die sich sonst nicht melden.
 */
export function useRoom(server: string, code: string | null, profile: Stored) {
  const [state, setState] = useState<RoomState>(initialRoomState);
  const socket = useRef<WebSocket | null>(null);
  const xrListeners = useRef(new Set<(message: XrMessage) => void>());
  const stats = useRef({ received: 0, receivedChars: 0, sent: 0 });

  const send = useCallback((message: ClientMessage) => {
    const ws = socket.current;
    if (ws?.readyState !== WebSocket.OPEN) return;
    ws.send(JSON.stringify(message));
    stats.current.sent++;
  }, []);

  useEffect(() => {
    // Beim Verlassen oder Wechseln des Tisches nichts vom alten stehen lassen (die Szene bleibt bestehen).
    setState(initialRoomState);
    if (!code) return;
    let stopped = false;
    let retries = 0;
    let heartbeat = 0;
    let lastHeard = Date.now();
    let signalId = 0;
    const url = `${server.replace(/^http/, 'ws')}/rooms/${encodeURIComponent(code)}`;

    const connect = () => {
      const ws = new WebSocket(url);
      socket.current = ws;
      const knock = knockFor === code;
      ws.onopen = () => ws.send(JSON.stringify({ type: 'hello', protocol: PROTOCOL_VERSION, token: profile.token, name: profile.name, avatar: profile.avatar, ...(knock ? { knock: true as const } : {}), ...(invites.has(code) ? { invite: invites.get(code)! } : {}) } satisfies ClientMessage));
      ws.onmessage = (event) => {
        lastHeard = Date.now();
        const text = String(event.data);
        stats.current.received++;
        stats.current.receivedChars += text.length;
        // Für Tests und die Lastmessung lesbar (keine Geheimnisse, nur Zähler).
        (window as unknown as { __brettXrStats?: unknown }).__brettXrStats = stats.current;
        let message: ServerMessage;
        try {
          message = JSON.parse(text) as ServerMessage;
        } catch {
          return;
        }
        if (message.type === 'rtc' || message.type === 'pose') {
          for (const fn of xrListeners.current) fn(message);
          return;
        }
        if (message.type === 'gather') {
          // Die Raumleitung ruft alle an ihre Plätze (Klassen-Taverne, #916).
          goHome();
          return;
        }
        if (message.type === 'knock' && message.state !== 'waiting') {
          // Abgelehnt oder ohne Antwort: nicht neu verbinden.
          stopped = true;
          knockFor = null;
        }
        if (message.type === 'room') rememberInvite(code, message.invite);
        if (message.type === 'welcome') {
          if (knockFor === code) knockFor = null;
          // Die VR-App ist immer eine Brille im Sinne des Treffpunkts (#351).
          ws.send(JSON.stringify({ type: 'xr', on: true } satisfies ClientMessage));
        }
        setState((s) => {
          const next = { ...s, stats: { ...stats.current } };
          switch (message.type) {
            case 'welcome':
              retries = 0;
              return { ...next, status: 'open', you: message.you, error: null, knock: undefined };
            case 'knock':
              return { ...next, knock: message.state };
            case 'room':
              return { ...next, room: message, game: message.phase === 'lobby' ? null : s.game, after: message.phase === 'lobby' ? null : s.after };
            case 'game':
              // Eine neue Partie beendet die Abstimmung über die alte.
              return { ...next, game: message, gameAt: Date.now(), after: message.result ? s.after : null };
            case 'afterGame':
              return { ...next, after: message.after ? { info: message.after, endsAt: Date.now() + message.after.deadline - message.after.serverNow } : null };
            case 'signal': {
              const now = Date.now();
              const fresh = s.signals.filter((x) => now - x.at < 4000);
              return { ...next, signals: [...fresh, { id: ++signalId, from: message.from, kind: message.kind, value: message.value, ...(message.clip ? { clip: message.clip } : {}), at: now }] };
            }
            case 'error':
              return { ...next, error: message.message };
            default:
              // Unbekannte Nachrichten still übergehen (Protokoll, „Versionen“).
              return next;
          }
        });
      };
      ws.onclose = () => {
        if (socket.current !== ws || stopped) return;
        clearInterval(heartbeat);
        retries++;
        setState((s) => ({ ...s, status: retries > 8 ? 'closed' : 'reconnecting' }));
        if (retries <= 8) setTimeout(connect, Math.min(500 * 2 ** (retries - 1), 8000));
      };
      clearInterval(heartbeat);
      heartbeat = window.setInterval(() => {
        if (Date.now() - lastHeard > 25_000) return ws.close();
        if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: 'ping' }));
      }, 10_000);
    };
    connect();
    return () => {
      stopped = true;
      clearInterval(heartbeat);
      socket.current?.close();
      socket.current = null;
    };
  }, [server, code, profile.token, profile.name, profile.avatar]);

  const onXr = useCallback((fn: (message: XrMessage) => void) => {
    xrListeners.current.add(fn);
    return () => {
      xrListeners.current.delete(fn);
    };
  }, []);

  return { ...state, send, onXr };
}

/** Den Zug aus `legalMoves` mit der zuletzt gesehenen Version schicken. */
export function sendMove(send: (m: ClientMessage) => void, game: GameMessage, move: unknown): void {
  send({ type: 'move', version: game.version, move });
}
