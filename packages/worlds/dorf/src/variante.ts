import { VOXEL_TABLE_SITES } from '@brett-und-blatt/welt3d/light';
import { DORF_TISCHE, type KloetzchenVariant } from '@brett-und-blatt/world-kloetzchenland';
import { DORF_SEED, SPAWN, zoneAt } from './karte';
import { meta } from './meta';

/**
 * Ausprägung der Voxel-Bühne für das Dorf (#1836): feste Karte (`DORF_SEED`), Lobby ohne Bauen,
 * Spieltische an den Plätzen der Engine (`VOXEL_TABLE_SITES`, gleiche Spiele wie in Klötzchenland), Ortsname in der Kopfzeile. Eigener Speicherschlüssel,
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
  tableSites: VOXEL_TABLE_SITES,
  tables: DORF_TISCHE,
  zoneAt,
  schutzblase: true,
  resetTitle: 'Dorf zurücksetzen?',
  resetText: 'Das Dorf ist eine feste Karte; zurückgesetzt wird nur der gespeicherte Stand dieses Geräts.',
};
