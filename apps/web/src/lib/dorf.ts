import type { DorfInstance } from '@brett-und-blatt/online';
import { GAME_SERVER, TooManyAttemptsError } from './online';

/*
 * Öffentliches Dorf (Etappe D1, #1837): Eingang ohne Raumcode und ohne Konto. Der Server führt die Instanzen
 * „Dorf 1 …“ (`POST /dorf` weist die erste mit freiem Platz zu, `GET /dorf` zeigt den Füllstand); hier liegen nur
 * die Anfragen und die Anzeige. Nichts davon wird im Gerät gespeichert.
 */

/** Antwort auf `GET /dorf`. */
export interface DorfStatus {
  instances: DorfInstance[];
  capacity: number;
}

/** Antwort auf `POST /dorf`: die zugewiesene Instanz. */
export interface DorfEntry {
  code: string;
  number: number;
  count: number;
  capacity: number;
}

/** Fehler „alle Dörfer voll“ (Server antwortet 503 `full`). */
export class DorfFullError extends Error {
  constructor() {
    super('Alle Dörfer sind gerade voll.');
  }
}

async function dorfRequest(method: 'GET' | 'POST'): Promise<Response> {
  const response = await fetch(`${GAME_SERVER}/dorf`, { method });
  if (response.status === 429) throw new TooManyAttemptsError();
  return response;
}

/** Füllstand aller Dorf-Instanzen; null, wenn der Server nicht erreichbar ist. */
export async function fetchDorfStatus(): Promise<DorfStatus | null> {
  if (!GAME_SERVER) return null;
  try {
    const response = await dorfRequest('GET');
    if (!response.ok) return null;
    return (await response.json()) as DorfStatus;
  } catch {
    return null;
  }
}

/** Betritt das öffentliche Dorf: der Server nennt die erste Instanz mit freiem Platz (oder legt die nächste an). */
export async function enterDorf(): Promise<DorfEntry> {
  const response = await dorfRequest('POST');
  if (response.status === 503) {
    const body = (await response.json().catch(() => ({}))) as { error?: string };
    if (body.error === 'full') throw new DorfFullError();
  }
  if (!response.ok) throw new Error(`Server antwortet mit ${response.status}`);
  return (await response.json()) as DorfEntry;
}
