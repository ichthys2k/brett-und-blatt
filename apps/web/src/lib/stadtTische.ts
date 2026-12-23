import type { OpenRoomListing } from '@brett-und-blatt/online';
import { ORTE, tischSpiel } from '@brett-und-blatt/world-mutschelbach';
import { TISCH_SPIELE } from '../../../../packages/worlds/dorf/src/tische';
import { isTableRoom } from './dorfTische';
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

/** Ein wartender Tisch, der noch an keinem Platz in der Stadt steht. */
export interface WartenderTisch {
  code: string;
  gameId: string;
  createdAt: number;
}

/** Öffentliche Tische aus dem Menü: offen, nicht am Laufen, mit freiem Platz und an keinen Tisch einer Stadt gebunden. */
export function wartendeTische(rooms: readonly OpenRoomListing[]): OpenRoomListing[] {
  return rooms.filter((r) => isTableRoom(r) && !r.table && !r.running && r.filledSeats < r.totalSeats);
}

function streuung(text: string): number {
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (Math.imul(h, 31) + text.charCodeAt(i)) >>> 0;
  return h;
}

/**
 * Verteilt wartende Tische auf freie Plätze der Stadt, ohne Zustand: Alle Geräte rechnen aus derselben Liste dasselbe.
 * Die ältesten kommen zuerst; ein Platz mit demselben Spiel geht vor, dann einer derselben Rubrik, dann irgendein freier
 * (Startpunkt aus dem Code). `belegt` wird nie überschrieben. Spiele, die es an Stadttischen nicht gibt, und alles über
 * die freien Plätze hinaus bleiben nur in der Liste. Ein Tisch wandert höchstens, wenn ein älterer verschwindet.
 */
export function tischeVerteilen(warten: readonly WartenderTisch[], belegt: ReadonlySet<string>, jetztMs: number = Date.now()): Record<string, { code: string; gameId: string }> {
  const frei = ORTE.filter((o) => o.art === 'tisch' && !belegt.has(o.id));
  const out: Record<string, { code: string; gameId: string }> = {};
  const reihe = [...warten].sort((a, b) => a.createdAt - b.createdAt || (a.code < b.code ? -1 : 1));
  for (const tisch of reihe) {
    const spiel = TISCH_SPIELE.find((s) => s.id === tisch.gameId);
    if (!spiel || frei.length === 0) continue;
    const passend = frei.filter((o) => tischSpiel(o, jetztMs) === spiel.id);
    const rubrik = frei.filter((o) => o.art === 'tisch' && o.rubrik === spiel.rubrik);
    const wahl = passend.length > 0 ? passend : rubrik.length > 0 ? rubrik : frei;
    const ort = wahl[streuung(tisch.code) % wahl.length]!;
    frei.splice(frei.indexOf(ort), 1);
    out[ort.id] = { code: tisch.code, gameId: tisch.gameId };
  }
  return out;
}
