/*
 * Schlüssel zu den Welt-Plätzen auf dem Server (#1850). Sie reisen als Pass-Block `welten` verschlüsselt mit dem Pass, also auch
 * zu Geräten, die den Pass schon haben oder ihn über Rettungskarte oder Anmeldung holen. Haben zwei Geräte unabhängig
 * voneinander gesichert, gibt es zwei Schlüssel: Beide bleiben erhalten, die Liste wächst nur, keine gesicherte Welt wird
 * unerreichbar. Überall gilt derselbe (der kleinste) als Hauptschlüssel, auf den gesichert wird.
 */

/** Hauptschlüssel (schon immer hier; ältere Fassungen lesen nur ihn). */
export const WORLD_SECRET_KEY = 'brett-und-blatt:welten-plaetze';
/** Alle Schlüssel desselben Passes (JSON-Liste), sobald es mehr als einen gibt. */
export const WORLD_MORE_KEY = 'brett-und-blatt:welten-weitere';

export interface WorldKeys {
  keys: string[];
}

const SECRET = /^[0-9a-f]{32}$/;

export function sanitizeWorldKeys(value: unknown): WorldKeys {
  const raw = (value as Partial<WorldKeys> | null | undefined)?.keys;
  const keys = Array.isArray(raw) ? raw.filter((k): k is string => typeof k === 'string' && SECRET.test(k)) : [];
  return { keys: [...new Set(keys)].sort() };
}

export const mergeWorldKeys = (a: unknown, b: unknown): WorldKeys => sanitizeWorldKeys({ keys: [...sanitizeWorldKeys(a).keys, ...sanitizeWorldKeys(b).keys] });

export const sameWorldKeys = (a: unknown, b: unknown): boolean => sanitizeWorldKeys(a).keys.join() === sanitizeWorldKeys(b).keys.join();

/** Alle Schlüssel dieses Passes auf diesem Gerät, der Hauptschlüssel zuerst. */
export function loadWorldKeys(): WorldKeys {
  try {
    const main = window.localStorage.getItem(WORLD_SECRET_KEY);
    let more: unknown = [];
    try {
      more = JSON.parse(window.localStorage.getItem(WORLD_MORE_KEY) ?? '[]');
    } catch {
      // Unlesbare Liste: Der Hauptschlüssel gilt trotzdem.
    }
    return sanitizeWorldKeys({ keys: [main, ...(Array.isArray(more) ? more : [])] });
  } catch {
    return { keys: [] };
  }
}

/** Nimmt Schlüssel dazu; vorhandene fallen nie weg. Erst die ganze Liste, dann der Hauptschlüssel: So geht auch bei vollem Speicher keiner verloren. */
export function saveWorldKeys(value: unknown): void {
  const { keys } = mergeWorldKeys(loadWorldKeys(), value);
  if (keys.length === 0) return;
  if (keys.length > 1) window.localStorage.setItem(WORLD_MORE_KEY, JSON.stringify(keys));
  window.localStorage.setItem(WORLD_SECRET_KEY, keys[0]!);
}
