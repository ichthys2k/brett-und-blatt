import { useEffect, useState, useSyncExternalStore } from 'react';
import { BRIDGE_FROM_EXTENSION, BRIDGE_FROM_PAGE, passFingerprint } from '../../../erweiterung/src/names';
import { brezelbachAllowed, onClassFlags } from './classFlags';
import { FAVORITES_KEY, onFavoritesChanged, parseFavorites } from './favorites';
import { storage } from './storage';

/*
 * Brücke zur Browser-Erweiterung „Brezelbach“ für Chrome und Edge (#1027, `apps/erweiterung`). Die Erweiterung legt
 * ein Inhaltsskript auf die Seite, das Nachrichten per `window.postMessage` weiterreicht. Die Seite fragt nach dem Stand,
 * verbindet auf Wunsch den aktiven Pass (Passschlüssel, damit die Erweiterung den Block `brezelbach` abgleichen kann) und
 * meldet Leitungsschalter (#856) und Lieblingsspiele (für die Meldungen zu offenen Runden).
 */

export interface ExtensionState {
  /** Die Erweiterung hat sich gemeldet. */
  present: boolean;
  version: string;
  /** Fingerabdruck des Passes, mit dem sie verbunden ist. */
  pass: string | null;
  lastSync: number;
  error: string | null;
}

const EMPTY: ExtensionState = { present: false, version: '', pass: null, lastSync: 0, error: null };

let state: ExtensionState = EMPTY;
const listeners = new Set<() => void>();

function setState(next: ExtensionState): void {
  state = next;
  for (const listener of listeners) listener();
}

function post(message: Record<string, unknown>): void {
  window.postMessage({ source: BRIDGE_FROM_PAGE, ...message }, window.location.origin);
}

function favorites(): string[] {
  try {
    return parseFavorites(window.localStorage.getItem(FAVORITES_KEY));
  } catch {
    return [];
  }
}

/** Fingerabdruck des aktiven Passes oder `null`, wenn er (noch) keinen Passschlüssel hat. */
async function currentPass(): Promise<string | null> {
  const key = storage.loadPassKey();
  return key ? passFingerprint(key) : null;
}

/** Ist die Erweiterung mit dem aktiven Pass verbunden, bekommt sie Schalter und Lieblingsspiele nachgereicht. */
async function sendUpdate(): Promise<void> {
  if (!state.present || !state.pass || state.pass !== (await currentPass())) return;
  post({ type: 'update', allowed: brezelbachAllowed(), favorites: favorites() });
}

let started = false;

/** Einmal beim Start: hört auf die Erweiterung und fragt nach ihr. */
export function startExtensionBridge(): void {
  if (started || typeof window === 'undefined') return;
  started = true;
  let updated = false;
  window.addEventListener('message', (event: MessageEvent) => {
    if (event.source !== window || event.origin !== window.location.origin) return;
    const data = event.data as Record<string, unknown> | null;
    if (!data || data.source !== BRIDGE_FROM_EXTENSION || data.type !== 'status') return;
    setState({
      present: true,
      version: typeof data.version === 'string' ? data.version.slice(0, 20) : '',
      pass: typeof data.pass === 'string' ? data.pass.slice(0, 32) : null,
      lastSync: typeof data.lastSync === 'number' ? data.lastSync : 0,
      error: typeof data.error === 'string' ? data.error.slice(0, 200) : null,
    });
    if (!updated) {
      updated = true;
      void sendUpdate();
    }
  });
  onFavoritesChanged(() => void sendUpdate());
  onClassFlags(() => void sendUpdate());
  post({ type: 'ask' });
}

/** Verbindet die Erweiterung mit dem aktiven Pass. `false`, wenn der Pass noch keinen Passschlüssel hat. */
export function connectExtension(): boolean {
  const passKey = storage.loadPassKey();
  if (!passKey) return false;
  post({ type: 'connect', passKey, allowed: brezelbachAllowed(), favorites: favorites() });
  return true;
}

export function disconnectExtension(): void {
  post({ type: 'disconnect' });
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Stand der Erweiterung und ob sie mit dem aktiven Pass verbunden ist. */
export function useExtension(): ExtensionState & { here: boolean; hasPassKey: boolean } {
  const current = useSyncExternalStore(subscribe, () => state, () => EMPTY);
  const [pass, setPass] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    void currentPass().then((p) => alive && setPass(p));
    return () => {
      alive = false;
    };
  }, [current]);
  return { ...current, here: current.pass !== null && current.pass === pass, hasPassKey: storage.loadPassKey() !== null };
}

/** Desktop-Chrome oder -Edge: Dort lässt sich die Erweiterung installieren. */
export function extensionSupported(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent;
  return /Chrome\/|Edg\//.test(ua) && !/Android|Mobile|iPhone|iPad|CrOS/.test(ua);
}
