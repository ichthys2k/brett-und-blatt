/*
 * „Maus umkehren“ (Cornelius 25.12.2026): Maus nach vorn schaut nach unten statt nach oben. Gilt in allen 3D-Welten und bleibt
 * auf dem Gerät.
 */

const KEY = 'brett-und-blatt:maus-umkehren';
const listeners = new Set<() => void>();
let cached: boolean | null = null;

export function mouseInverted(): boolean {
  if (cached === null) {
    try {
      cached = globalThis.localStorage?.getItem(KEY) === '1';
    } catch {
      cached = false;
    }
  }
  return cached;
}

export function setMouseInverted(on: boolean): void {
  cached = on;
  try {
    if (on) globalThis.localStorage.setItem(KEY, '1');
    else globalThis.localStorage.removeItem(KEY);
  } catch {
    // Ohne Speicher gilt es bis zum Neuladen.
  }
  for (const listener of listeners) listener();
}

export function subscribeMouseInverted(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
