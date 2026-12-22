import type { RankStats } from '@brett-und-blatt/online';
import { classAct, loadClasses } from './classes';
import { featureOn, loadFeatures } from './features';
import { GAME_SERVER } from './server';
import { storage } from './storage';
import { inPublicRank } from './tafelRank';

/*
 * Ranglisten auf dem Server (Klasse, öffentlich), beide nur mit Freigabe. Das Gerät nennt nur den Raum; das Ergebnis liest
 * der Server selbst aus dem Spielraum.
 */

export interface ClassRankRow {
  id: string;
  name: string;
  avatar: string;
  mine: boolean;
  stats: RankStats;
}

export interface PublicRankRow {
  name: string;
  mine: boolean;
  stats: RankStats;
}

export async function publicRank(action: 'board' | 'report' | 'forget', roomCode?: string): Promise<PublicRankRow[] | null> {
  if (!GAME_SERVER) return null;
  try {
    const response = await fetch(`${GAME_SERVER}/rangliste/tafelrunde`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, token: storage.deviceToken(), ...(roomCode ? { roomCode } : {}) }) });
    if (!response.ok) return null;
    return ((await response.json()) as { board: PublicRankRow[] }).board;
  } catch {
    return null;
  }
}

/** Nach einer Online-Partie: den Raum den eigenen Klassen und (nur mit Zustimmung) der öffentlichen Liste nennen. */
export async function reportRankedRoom(roomCode: string): Promise<void> {
  await loadFeatures();
  for (const item of loadClasses()) {
    if (featureOn('tafelrunde-rangliste', item.code)) await classAct(item.code, 'rankReport', { roomCode });
  }
  if (inPublicRank() && featureOn('tafelrunde-rangliste-offen')) await publicRank('report', roomCode);
}
