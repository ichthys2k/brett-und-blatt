import { GAME_SERVER } from './server';

/* Betreiber-Aufrufe der gemeinsamen Baustelle (#2116); der Schlüssel wird nur mitgeschickt, nie gespeichert. */

export interface Person {
  id: string;
  kuerzel: string;
  gesperrt: boolean;
  geloescht?: boolean;
  angelegt: number;
  schritte: number;
  von: number | null;
  bis: number | null;
}

export interface Sicherung {
  z: number;
  anzahl: number;
}

export async function leitungsAufruf<T>(schluessel: string, body: Record<string, unknown>): Promise<{ ok: true; wert: T } | { ok: false; status: number }> {
  if (!GAME_SERVER) return { ok: false, status: 0 };
  try {
    const response = await fetch(`${GAME_SERVER}/betreiber/baustelle`, { method: 'POST', headers: { Authorization: `Bearer ${schluessel.trim()}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    return response.ok ? { ok: true, wert: (await response.json()) as T } : { ok: false, status: response.status };
  } catch {
    return { ok: false, status: 0 };
  }
}
