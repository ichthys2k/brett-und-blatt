import type { DeckSong } from '../deck';
import { chosenDevice } from './devices';

/*
 * Verbindung zur Spotify-Brücke (`apps/web/public/spotify/`, #759). Die Brücke läuft in einem
 * unsichtbaren iframe derselben Herkunft mit eigener CSP; nur dort laufen Spotifys Skripte und
 * Anfragen. Hier gehen nur Befehle per postMessage hin und Antworten zurück.
 */

export const CLIENT_KEY = 'bub-spotify:client';
const TOKEN_KEY = 'bub-spotify:token';
/** Berechtigungen der Anmeldung; dieselbe Liste steht in `apps/web/public/spotify/bruecke.js`. */
export const SCOPES = ['streaming', 'user-read-email', 'user-read-private', 'user-read-playback-state', 'user-modify-playback-state', 'playlist-read-private', 'playlist-read-collaborative'];
const CLIENT_ID = /^[0-9a-f]{32}$/;

export interface SpotifyStatus {
  client: boolean;
  loggedIn: boolean;
  deviceReady: boolean;
  error: string | null;
}

export interface SpotifyPlaylist {
  id: string;
  name: string;
  total: number | null;
}

export interface SpotifyDevice {
  id: string;
  name: string;
  type: string;
}

type Listener = (event: string, data: unknown) => void;

const bridgeUrl = (query = '') => new URL(`spotify/index.html${query}`, document.baseURI).href;
/** Rückleit-Adresse, die in der eigenen Spotify-App eingetragen sein muss. */
export const redirectUri = () => bridgeUrl().split('?')[0]!;

let frame: HTMLIFrameElement | null = null;
let loaded: Promise<void> | null = null;
let counter = 0;
const pending = new Map<number, { resolve(data: unknown): void; reject(error: Error): void }>();
const listeners = new Set<Listener>();

function onMessage(event: MessageEvent) {
  const msg = event.data as { bub?: string; id?: number; ok?: boolean; data?: unknown; error?: string; event?: string } | null;
  if (event.origin !== location.origin || !msg || msg.bub !== 'spotify') return;
  if (typeof msg.id === 'number') {
    const waiting = pending.get(msg.id);
    pending.delete(msg.id);
    if (msg.ok) waiting?.resolve(msg.data);
    else waiting?.reject(new Error(msg.error ?? 'Spotify-Fehler'));
    return;
  }
  if (msg.event) for (const listener of listeners) listener(msg.event, msg.data);
}

function bridge(): Promise<HTMLIFrameElement> {
  if (!loaded) {
    window.addEventListener('message', onMessage);
    frame = document.createElement('iframe');
    frame.src = bridgeUrl();
    frame.title = 'Spotify-Brücke';
    frame.allow = 'autoplay; encrypted-media';
    frame.setAttribute('aria-hidden', 'true');
    frame.tabIndex = -1;
    Object.assign(frame.style, { position: 'fixed', width: '1px', height: '1px', border: '0', opacity: '0', pointerEvents: 'none', left: '-10px', top: '-10px' });
    const created = frame;
    loaded = new Promise<void>((resolve, reject) => {
      const waitForLoad: Listener = (event) => {
        if (event !== 'loaded') return;
        listeners.delete(waitForLoad);
        clearTimeout(timer);
        resolve();
      };
      const timer = setTimeout(() => {
        listeners.delete(waitForLoad);
        created.remove();
        frame = null;
        loaded = null;
        reject(new Error('Die Spotify-Brücke lädt nicht.'));
      }, 15_000);
      listeners.add(waitForLoad);
    });
    document.body.appendChild(created);
  }
  return loaded.then(() => frame!);
}

export async function request<T>(cmd: string, args: Record<string, unknown> = {}, timeoutMs = 30_000): Promise<T> {
  const target = await bridge();
  const id = ++counter;
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      pending.delete(id);
      reject(new Error('Die Spotify-Brücke antwortet nicht.'));
    }, timeoutMs);
    pending.set(id, {
      resolve: (data) => {
        clearTimeout(timer);
        resolve(data as T);
      },
      reject: (error) => {
        clearTimeout(timer);
        reject(error);
      },
    });
    target.contentWindow?.postMessage({ bub: 'spotify', id, cmd, args }, location.origin);
  });
}

export function onSpotifyEvent(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function read(key: string): string {
  try {
    return localStorage.getItem(key) ?? '';
  } catch {
    return '';
  }
}

export const storedClientId = () => (CLIENT_ID.test(read(CLIENT_KEY)) ? read(CLIENT_KEY) : '');
/** Angemeldet mit allen nötigen Berechtigungen? Ein älterer Schlüssel ohne sie verlangt eine neue Anmeldung. */
export function hasToken(): boolean {
  try {
    const stored = JSON.parse(read(TOKEN_KEY) || 'null') as { scope?: unknown } | null;
    const granted = typeof stored?.scope === 'string' ? stored.scope.split(' ') : [];
    return SCOPES.every((scope) => granted.includes(scope));
  } catch {
    return false;
  }
}
export const isClientId = (value: string) => CLIENT_ID.test(value.trim());

export function saveClientId(value: string): void {
  try {
    if (value) localStorage.setItem(CLIENT_KEY, value.trim());
    else localStorage.removeItem(CLIENT_KEY);
  } catch {
    /* ohne Speicher bleibt es beim Probedeck */
  }
}

/** Öffnet die Anmeldung in einem eigenen Fenster; das Ergebnis meldet die Brücke per Nachricht. */
export function openLogin(): Promise<void> {
  const popup = window.open(bridgeUrl('?anmelden=1'), 'bub-spotify-login', 'width=480,height=720');
  if (!popup) return Promise.reject(new Error('Das Anmeldefenster wurde blockiert. Bitte Pop-ups für diese Seite erlauben.'));
  return new Promise((resolve, reject) => {
    const onLogin = (event: MessageEvent) => {
      const msg = event.data as { bub?: string; event?: string; ok?: boolean; error?: string } | null;
      if (event.origin !== location.origin || !msg || msg.bub !== 'spotify' || msg.event !== 'login') return;
      window.removeEventListener('message', onLogin);
      if (msg.ok) resolve();
      else reject(new Error(msg.error ?? 'Anmeldung fehlgeschlagen'));
    };
    window.addEventListener('message', onLogin);
  });
}

export const playlists = () => request<SpotifyPlaylist[]>('playlists');
export const playlistSongs = (id: string) => request<DeckSong[]>('songs', { id }, 120_000);
export const devices = () => request<SpotifyDevice[]>('devices');
export const connectPlayer = () => request<boolean>('connect', {}, 30_000);
// Ohne Gerät spielt der Browser selbst (Web Playback SDK), sonst das gewählte Spotify-Gerät (Connect, #1112).
const device = () => chosenDevice()?.id;
export const pause = () => request('pause', { device: device() });
export const resume = () => request('resume', { device: device() });
/** Lautstärke nur für den Browser; Lautsprecher und Handys regelt man dort selbst. */
export const setVolume = (value: number) => (device() ? Promise.resolve(null) : request('volume', { value }));
export const logout = () => request('logout');
export const play = (uri: string, positionMs: number) => request('play', { uri, positionMs, device: device() }, 30_000);
