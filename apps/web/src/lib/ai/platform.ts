import type { AiMix, AiMode } from '@brett-und-blatt/engine';
import { loadClasses } from '../classes';
import { loadOrgs } from '../orgServer';
import { GAME_SERVER } from '../server';
import { storage } from '../storage';

/*
 * Plattform-KI (#1055, Schüler #1057): Lehrkräfte einer Schule und freigegebene Schüler erzeugen Karten über den Schlüssel von
 * Brett & Blatt. Der Server baut den Auftrag selbst, ruft Claude Haiku und zählt Kontingent und Monatsbudget. Anders als beim
 * eigenen Schlüssel sieht hier der Spieleserver Thema und Foto (nur zum Weiterreichen, ohne Speichern).
 */

export interface PlatformRoute {
  type: 'school' | 'class';
  code: string;
  name: string;
  limit: number;
  used: number;
  period: 'month' | 'week';
}

export interface PlatformStatus {
  available: boolean;
  budgetLeft: boolean;
  routes: PlatformRoute[];
}

const NONE: PlatformStatus = { available: false, budgetLeft: false, routes: [] };

const known = () => ({ schools: loadOrgs().map((o) => o.code), classes: loadClasses().map((c) => c.code) });

/** Welche Wege es für dieses Gerät gibt. Ohne Server, ohne Plattform-Schlüssel oder ohne Rolle: keine. */
export async function platformStatus(): Promise<PlatformStatus> {
  const { schools, classes } = known();
  if (!GAME_SERVER || (schools.length === 0 && classes.length === 0)) return NONE;
  try {
    const response = await fetch(`${GAME_SERVER}/ki`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'status', token: storage.deviceToken(), schools, classes }) });
    if (!response.ok) return NONE;
    const data = (await response.json()) as Partial<PlatformStatus>;
    return { available: data.available === true, budgetLeft: data.budgetLeft === true, routes: Array.isArray(data.routes) ? data.routes : [] };
  } catch {
    return NONE;
  }
}

export const routeId = (route: Pick<PlatformRoute, 'type' | 'code'>): string => `platform:${route.type}:${route.code}`;
export const routeLeft = (route: PlatformRoute): number => Math.max(0, route.limit - route.used);
export function routeLabel(route: PlatformRoute): string {
  return route.type === 'school' ? `Brett & Blatt – Schule „${route.name}“` : `Brett & Blatt – Klasse „${route.name}“`;
}
export function routeHint(route: PlatformRoute): string {
  const left = routeLeft(route);
  return route.period === 'month' ? `Noch ${left} von ${route.limit} Anfragen in diesem Monat.` : `Noch ${left} von ${route.limit} Anfragen in dieser Woche – freigegeben von deiner Lehrkraft.`;
}

/** Erzeugt über den Plattform-Schlüssel; Ergebnis ist der JSON-Text der KI. Fehler kommen als `Error` mit deutschem Text. */
export async function platformGenerate(route: Pick<PlatformRoute, 'type' | 'code'>, req: { kind: AiMode; mix?: AiMix; topic: string; level: string; count: number; image?: string }, signal?: AbortSignal): Promise<{ text: string; used: number }> {
  const { schools, classes } = known();
  let response: Response;
  try {
    response = await fetch(`${GAME_SERVER}/ki`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'generate', token: storage.deviceToken(), schools, classes, routeType: route.type, routeCode: route.code, ...req }),
      signal,
    });
  } catch (error) {
    if ((error as Error)?.name === 'AbortError') throw error;
    throw new Error('Keine Verbindung zum Spieleserver.');
  }
  const data = (await response.json().catch(() => ({}))) as { text?: string; used?: number; error?: string };
  if (!response.ok || typeof data.text !== 'string') throw new Error(data.error ?? 'Das hat nicht geklappt. Bitte später noch einmal versuchen.');
  return { text: data.text, used: data.used ?? 0 };
}
