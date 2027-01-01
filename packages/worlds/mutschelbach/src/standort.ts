/*
 * Wo die eigene Figur zuletzt stand (#2577): Beim Verlassen der Bühne (Spieltisch, Portal, Fenster, Neuladen) gemerkt, beim
 * nächsten Betreten in diesem Tab wieder eingenommen, egal auf welchem Weg man zurückkommt. Wer bewusst zu einem Ziel reist
 * (Link, Quest-Buch), vergisst den Standort vorher.
 */
export const STANDORT_KEY = 'brett-und-blatt:stadt-standort';

export interface Standort {
  x: number;
  /** Fehlt, wenn man in der Luft war: dann geht es am Boden darunter weiter. */
  y?: number;
  z: number;
  yaw: number;
}

/** Welche Welt unter dieser Adresse läuft: Der Grabplatz und die alte Stadt haben eigene Standorte. */
export function standortArt(hash: string): string {
  const q = new URLSearchParams(hash.split('?')[1] ?? '');
  const graben = q.get('graben') === '1' || q.get('aufbau') === '1';
  return [q.get('stadt') === 'alt' ? 'alt' : '', graben ? 'graben' : '', q.get('abbauberg') ?? '', q.get('stadtwelt') ?? ''].join('|');
}

function alle(): Record<string, Standort> {
  try {
    const v: unknown = JSON.parse(globalThis.sessionStorage?.getItem(STANDORT_KEY) ?? '{}');
    return v && typeof v === 'object' ? (v as Record<string, Standort>) : {};
  } catch {
    return {};
  }
}

export function standortMerken(art: string, ort: Standort): void {
  if (![ort.x, ort.z, ort.yaw, ort.y ?? 0].every(Number.isFinite)) return;
  try {
    globalThis.sessionStorage?.setItem(STANDORT_KEY, JSON.stringify({ ...alle(), [art]: ort }));
  } catch {
    /* ohne Speicher keine Rückkehr an dieselbe Stelle */
  }
}

export function standortLesen(art: string): Standort | null {
  const o = alle()[art];
  return o && Number.isFinite(o.x) && Number.isFinite(o.z) && Number.isFinite(o.yaw) ? o : null;
}

export function standortVergessen(): void {
  try {
    globalThis.sessionStorage?.removeItem(STANDORT_KEY);
  } catch {
    /* ohne Speicher gibt es nichts zu vergessen */
  }
}
