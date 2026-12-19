import type { KloetzchenVariant } from '@brett-und-blatt/world-kloetzchenland';
import { DORF_ORTE, DORF_PORTAL_SITES, DORF_SEED, DORF_TABLE_SITES, SPAWN, zoneAt } from './karte';
import { meta } from './meta';
import { dorfTische } from './tische';

/**
 * Ausprägung der Voxel-Bühne für das Dorf (#1836): feste Karte (`DORF_SEED`), Lobby ohne Bauen,
 * zwölf Spieltische (`DORF_TABLE_SITES`, Spiel wechselt täglich, siehe `tische.ts`), Ortsname in der Kopfzeile. Eigener Speicherschlüssel,
 * damit Klötzchenland und Dorf nie denselben Stand teilen.
 */
export const DORF_VARIANT: KloetzchenVariant = {
  id: meta.id,
  name: meta.name,
  storageKey: 'brett-und-blatt:welt:dorf:v1',
  seed: DORF_SEED,
  lobby: true,
  allowGuestsBuild: false,
  spawn: SPAWN,
  tableSites: DORF_TABLE_SITES,
  tables: dorfTische(),
  portalSites: DORF_PORTAL_SITES,
  places: DORF_ORTE,
  tableRooms: true,
  zoneAt,
  schutzblase: true,
  resetTitle: 'Dorf zurücksetzen?',
  resetText: 'Das Dorf ist eine feste Karte; zurückgesetzt wird nur der gespeicherte Stand dieses Geräts.',
};
