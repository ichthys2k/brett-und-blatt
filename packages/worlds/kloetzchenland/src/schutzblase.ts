/*
 * Schutzblase im öffentlichen Dorf (#1837, T8): Fremde, die der eigenen Figur zu nahe kommen, werden durchsichtig,
 * ihre Emotes in dieser Nähe nicht gezeigt, und Stolpern wirkt weder von noch auf einen selbst. Alles rein lokal
 * auf diesem Gerät; der Server und die anderen merken nichts davon. Rechnung ohne three und DOM.
 */

/** Innerhalb dieses Abstands (Blöcke, waagerecht) beginnt die Blase zu wirken. */
export const BUBBLE_RADIUS = 2.5;
/** Ab hier (näher) ist die Figur am durchsichtigsten. */
export const BUBBLE_CORE = 1.25;
/** Kleinste Deckkraft: ein schwacher Geist bleibt sichtbar, damit man nicht in jemanden hineinläuft. */
export const BUBBLE_MIN_OPACITY = 0.12;

/** Schlüssel im localStorage (je Gerät). */
export const BUBBLE_STORAGE_KEY = 'brett-und-blatt:dorf:schutzblase';

/** Waagerechter Abstand zweier Orte `[x, y, z]` oder `[x, z]`-artiger Tupel (x und z je Index 0 und 2). */
export function bubbleDistance(a: readonly number[], b: readonly number[]): number {
  return Math.hypot((a[0] ?? 0) - (b[0] ?? 0), (a[2] ?? 0) - (b[2] ?? 0));
}

/** Deckkraft einer fremden Figur im Abstand `distance`: 1 außerhalb, linear bis `BUBBLE_MIN_OPACITY` im Kern; ohne Blase immer 1. */
export function bubbleOpacity(distance: number, on: boolean): number {
  if (!on || !Number.isFinite(distance) || distance >= BUBBLE_RADIUS) return 1;
  if (distance <= BUBBLE_CORE) return BUBBLE_MIN_OPACITY;
  const t = (distance - BUBBLE_CORE) / (BUBBLE_RADIUS - BUBBLE_CORE);
  return BUBBLE_MIN_OPACITY + (1 - BUBBLE_MIN_OPACITY) * t;
}

/** Ob die Blase die Figur im Abstand `distance` erfasst (Emotes und Schilder werden dann nicht gezeigt). */
export function inBubble(distance: number, on: boolean): boolean {
  return on && Number.isFinite(distance) && distance < BUBBLE_RADIUS;
}

/** Stolpern und Anrempeln wirken bei eingeschalteter Blase weder von noch auf dich. */
export function bubbleBlocksPush(on: boolean): boolean {
  return on;
}

/** Gespeicherte Einstellung; ohne Eintrag oder bei Fehlern gilt „an“ (Standard in öffentlichen Dorf-Instanzen). */
export function readBubblePref(storage: Pick<Storage, 'getItem'> | null | undefined = safeStorage()): boolean {
  try {
    return storage?.getItem(BUBBLE_STORAGE_KEY) !== '0';
  } catch {
    return true;
  }
}

export function writeBubblePref(on: boolean, storage: Pick<Storage, 'setItem'> | null | undefined = safeStorage()): void {
  try {
    storage?.setItem(BUBBLE_STORAGE_KEY, on ? '1' : '0');
  } catch {
    // Speicher gesperrt: die Einstellung gilt nur bis zum Neuladen.
  }
}

function safeStorage(): Storage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

/* Kleiner Speicher mit Abo, damit Knopf (Web-App) und Bühne denselben Wert sehen (für `useSyncExternalStore`). */
let cached: boolean | null = null;
const listeners = new Set<() => void>();

export function getBubblePref(): boolean {
  cached ??= readBubblePref();
  return cached;
}

export function setBubblePref(on: boolean): void {
  cached = on;
  writeBubblePref(on);
  for (const l of listeners) l();
}

export function subscribeBubblePref(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Nur für Tests: Zwischenspeicher vergessen. */
export function resetBubblePrefCache(): void {
  cached = null;
}
