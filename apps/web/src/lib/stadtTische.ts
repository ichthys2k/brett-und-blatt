import { ORTE, tischSpiel } from '@brett-und-blatt/world-mutschelbach';
import { LOBBY_WORLD_ID } from './worlds';

/*
 * Tische der Stadt Mutschelbach (Refs #2161, Paket D1), reine Logik: Die Bühne meldet beim Hinsetzen nur die Spiel-Kennung
 * (`onSitAtTable(gameId)`); hier wird daraus die Ort-Kennung des Tisches (`tisch-brett-1`), damit man nach der Partie wieder
 * dort ankommt (Ankunftszettel `ankunftMerken`, `lib/mutschelbachPortale.ts`).
 */

/** Ort-Kennung des Tisches, an dem heute dieses Spiel liegt (der erste, falls ein Spiel an mehreren liegt); `null`, wenn keiner. */
export function tischOrtVonSpiel(gameId: string, jetztMs: number = Date.now()): string | null {
  for (const o of ORTE) {
    if (o.art === 'tisch' && tischSpiel(o, jetztMs) === gameId) return o.id;
  }
  return null;
}

/**
 * Welten, die ein geöffneter Tisch zählt: die eigene Welt, in der Stadt zusätzlich das Dorf, damit die bestehende Quest
 * „Ein Platz am Dorftisch“ (`welt:dorf:tisch`) auch an den Tischen der Stadt weiterzählt.
 */
export function tischZaehlWelten(worldId: string): readonly string[] {
  return worldId === LOBBY_WORLD_ID ? [worldId, 'dorf'] : [worldId];
}
