import type { OpenRoomListing } from '@brett-und-blatt/online';
import { isOfflineCode } from './offlineTournament';
import type { KnownTournament } from './storage';

/*
 * Turniere für die Turniertafel der Stadt (Refs #2161, Paket D1), reine Auswahl: eigene Turniere dieses Geräts und die
 * öffentlich ausgeschriebenen. Es gibt keine neue Rangliste: Der Zwischenstand kommt vom Turnier selbst, und Klassen-
 * Turniere zeigt der Server Fremden gar nicht (`closed`), sie erscheinen also nur bei Mitgliedern in der eigenen Liste.
 */

export interface TafelTurnier {
  code: string;
  name: string;
  /** Eigenes Turnier (aus der Liste dieses Geräts) oder öffentlich ausgeschrieben. */
  quelle: 'mein' | 'offen';
  phase?: 'signup' | 'running' | 'finished';
  /** Kurzer Hinweis, z. B. Gastgeber oder Plätze. */
  hinweis?: string;
}

const RANG: Record<NonNullable<TafelTurnier['phase']>, number> = { running: 0, signup: 1, finished: 2 };

/**
 * Eigene (nicht archivierte, nicht vor Ort geführte) Turniere zuerst, danach die öffentlichen Ausschreibungen ohne
 * ausgeblendete und ohne doppelte; laufende vor offenen vor beendeten.
 */
export function tafelTurniere(bekannt: readonly KnownTournament[], offen: readonly OpenRoomListing[] | null, ausgeblendet: readonly string[] = []): TafelTurnier[] {
  const mein: TafelTurnier[] = bekannt
    .filter((k) => !k.archived && !isOfflineCode(k.code))
    .map((k) => ({ code: k.code, name: k.name || k.code, quelle: 'mein' as const, ...(k.phase ? { phase: k.phase } : {}), ...(k.leader ? { hinweis: 'Du leitest es' } : {}) }));
  const eigene = new Set(mein.map((m) => m.code));
  const oeffentlich: TafelTurnier[] = (offen ?? [])
    .filter((r) => r.tournament && !eigene.has(r.code) && !ausgeblendet.includes(r.code))
    .map((r) => ({ code: r.code, name: r.gameName, quelle: 'offen' as const, phase: 'signup' as const, hinweis: `${r.hostName} · ${r.filledSeats}/${r.totalSeats}` }));
  const rang = (t: TafelTurnier) => (t.phase ? RANG[t.phase] : 1);
  const sortiert = (liste: TafelTurnier[]) => [...liste].sort((a, b) => rang(a) - rang(b));
  return [...sortiert(mein), ...sortiert(oeffentlich)];
}
