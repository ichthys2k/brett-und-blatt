import { MUTSCHELBACH_PUBLIC, type MutschelbachInstance } from '@brett-und-blatt/online';
import { GAME_SERVER, TooManyAttemptsError } from './online';

/*
 * Öffentliche Stadt (Paket D2, #2161; vorher das öffentliche Dorf, #1837): Eingang ohne Raumcode und ohne Konto.
 * Der Server führt die Instanzen „Mutschelbach 1 …“ (`POST /mutschelbach` weist die erste mit freiem Platz zu,
 * `GET /mutschelbach` zeigt den Füllstand); hier liegen nur die Anfragen. Nichts davon wird im Gerät gespeichert.
 */

/** Antwort auf `GET /mutschelbach`. */
export interface MutschelbachStatus {
  instances: MutschelbachInstance[];
  capacity: number;
}

/** Antwort auf `POST /mutschelbach`: die zugewiesene Instanz. */
export interface MutschelbachEntry {
  code: string;
  number: number;
  count: number;
  capacity: number;
}

/** Fehler „alle Instanzen voll“ (Server antwortet 503 `full`). */
export class MutschelbachFullError extends Error {
  constructor() {
    super('Alle Mutschelbach-Instanzen sind gerade voll.');
  }
}

/** Ob die Stadt beim Öffnen ohne Raumcode eine öffentliche Instanz betritt (Schalter im Code, Server vorhanden). */
export const mutschelbachOeffentlich = (): boolean => MUTSCHELBACH_PUBLIC && Boolean(GAME_SERVER);

async function request(method: 'GET' | 'POST'): Promise<Response> {
  const response = await fetch(`${GAME_SERVER}/mutschelbach`, { method });
  if (response.status === 429) throw new TooManyAttemptsError();
  return response;
}

/** Füllstand aller Instanzen; null, wenn der Server nicht erreichbar ist. */
export async function fetchMutschelbachStatus(): Promise<MutschelbachStatus | null> {
  if (!GAME_SERVER) return null;
  try {
    const response = await request('GET');
    if (!response.ok) return null;
    return (await response.json()) as MutschelbachStatus;
  } catch {
    return null;
  }
}

/** Betritt die Stadt: der Server nennt die erste Instanz mit freiem Platz (oder legt die nächste an). */
export async function enterMutschelbach(): Promise<MutschelbachEntry> {
  const response = await request('POST');
  if (response.status === 503) {
    const body = (await response.json().catch(() => ({}))) as { error?: string };
    if (body.error === 'full') throw new MutschelbachFullError();
  }
  if (!response.ok) throw new Error(`Server antwortet mit ${response.status}`);
  return (await response.json()) as MutschelbachEntry;
}
