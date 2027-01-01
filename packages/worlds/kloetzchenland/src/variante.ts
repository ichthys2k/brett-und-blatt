import type { HudSpec } from '@brett-und-blatt/hud/light';
import type { KenneyPlacement } from '@brett-und-blatt/kenney3d/light';
import type { VoxelHideBox } from '@brett-und-blatt/welt3d/light';
import { DORF_TISCHE, type DorfPlace, type DorfTisch } from './dorfTische';
import { KLOETZCHEN_ORTE } from './orte';
import { DEFAULT_KLOETZCHEN_SEED, KLOETZCHEN_STORAGE_KEY } from './storage';
import { UEBUNGSWIESE_SEED } from './uebungswiese';

/*
 * Ausprägung der Voxel-Bühne (#1836): Dieselbe Bühne trägt Klötzchenland (Zufallsgelände, frei bauen) und
 * „Dorf Brezelbach“ (feste Karte, Lobby ohne Bauen). Eine Welt reicht ihre Ausprägung als `variant` an
 * `KloetzchenWorldView`; ohne Angabe gilt `KLOETZCHEN_VARIANT`. Rein, ohne three und DOM.
 */

/**
 * Dekorschicht (K4 #1851, Schalter in `dekor.ts`): feste Kenney-Modelle über der Voxel-Welt und die Kästen, deren Blöcke
 * darunter unsichtbar werden (sie bleiben fest für Kollision und Zielstrahl). `cellSize` teilt die Modelle in Zellen,
 * die je einen Zeichenaufruf kosten und außerhalb der Sichtweite wegfallen.
 */
export interface KloetzchenDecor {
  placements: readonly KenneyPlacement[];
  hide: readonly VoxelHideBox[];
  cellSize?: number;
}

export interface KloetzchenVariant {
  /** Welt-id (für `data-world-stage`). */
  id: string;
  /** Anzeigename in der Kopfzeile und in Rückfragen. */
  name: string;
  /** Schlüssel im localStorage für den gespeicherten Stand. */
  storageKey: string;
  /** Seed eines frischen Stands (bei fester Karte bestimmt er die Landschaft). */
  seed: string;
  /** Lobby: Bauen und Abbauen sind aus, solange es nicht ausdrücklich eingeschaltet ist. */
  lobby: boolean;
  /** Ob Gäste im frischen Stand mitbauen dürfen. */
  allowGuestsBuild: boolean;
  /** Startpunkt `[x, z]`, die Höhe findet die Bühne selbst. */
  spawn: readonly [number, number];
  /** Spieltische (Plätze `[x, z]` und Spiele in gleicher Reihenfolge). */
  tableSites: readonly (readonly [number, number])[];
  tables: readonly DorfTisch[];
  /** Portale (D3 #1897): Plätze `[x, z]` der Torbögen; die Ziele reicht die Web-App als `portals` in gleicher Reihenfolge. */
  portalSites?: readonly (readonly [number, number])[];
  /** Orte mit Nähe-Anzeige (D4 #1905): Bühne, Spiegel, Rathaus, Schwarzes Brett, Marktstände. */
  places?: readonly DorfPlace[];
  /** Ortsname an einer Stelle (Kopfzeile), falls die Welt Orte kennt. */
  zoneAt?: (x: number, z: number) => string;
  /** Übungswelt: immer frisch, nichts wird gespeichert. */
  ephemeral?: boolean;
  resetTitle: string;
  resetText: string;
  /**
   * Tische sind Räume (D2 #1896): Am Tisch zeigt die Bühne, wer sitzt (`tableStatus`), und „Platz nehmen“ meldet das Spiel an
   * `onSitAtTable`. Ohne diese Angabe bleiben die Tische wie in Klötzchenland (Spielen und „Online mit Freunden“).
   */
  tableRooms?: boolean;
  /** Kennt die Schutzblase (#1837): wirkt nur in einem öffentlichen Raum (`room.dorf`) und mit eingeschaltetem Gerätewert. */
  schutzblase?: boolean;
  /** Eigene HUD-Belegung (G2 #1967, z. B. das Dorf ohne Leiste, Beutel und Bauen); fehlt sie, gilt `KLOETZCHEN_HUD`. */
  hud?: HudSpec;
  /** Ausschnitt der Minikarte in Blöcken (G2 #1967); ohne Angabe keine Minikarte. */
  mapBounds?: { minX: number; maxX: number; minZ: number; maxZ: number };
  /**
   * Minikarte rund um die eigene Lage statt eines festen Ausschnitts (G4 #1969): Halbmesser in Blöcken; die große Karte zeigt
   * den dreifachen Ausschnitt. Für Welten ohne feste Grenzen (Klötzchenland); `mapBounds` hat Vorrang.
   */
  mapRadius?: number;
  /** Dekorschicht (K4 #1851): wird erst beim Betreten berechnet; `null`/fehlend = reine Voxel-Optik. */
  decor?: () => KloetzchenDecor;
  /** Zuschaltbarer Kenney-Stil für das erzeugte Gelände (K6 #1851, `kenneyStil.ts`); nur für Welten mit Zufallsgelände. */
  kenneyGelaende?: boolean;
}

export const KLOETZCHEN_VARIANT: KloetzchenVariant = {
  id: 'kloetzchenland',
  name: 'Klötzchenland',
  storageKey: KLOETZCHEN_STORAGE_KEY,
  seed: DEFAULT_KLOETZCHEN_SEED,
  lobby: false,
  allowGuestsBuild: true,
  spawn: [8, 8],
  tableSites: [
    [13, 5],
    [13, 8],
    [13, 11],
  ],
  tables: DORF_TISCHE,
  places: KLOETZCHEN_ORTE,
  mapRadius: 40,
  // Kenney-Stil für alle aus (29.12.2026): auch ein gespeichertes Ein oder `?kenneyklotz=1` wirkt nicht mehr.
  kenneyGelaende: false,
  resetTitle: 'Klötzchenland zurücksetzen?',
  resetText: 'Dadurch verschwinden alle Bauten, und die Startlandschaft kommt zurück. Eine ältere Welt bekommt dabei tiefe Höhlen und Dungeons.',
};

/** Index des nächsten Tischplatzes oder `null`, wenn keiner innerhalb von `radius` Blöcken liegt. */
export function nearestSiteIndex(
  sites: readonly (readonly [number, number])[],
  x: number,
  z: number,
  radius = 2.6,
): number | null {
  let best: number | null = null;
  let bestD = radius * radius;
  sites.forEach(([sx, sz], i) => {
    const d = (x - (sx + 0.5)) ** 2 + (z - (sz + 0.5)) ** 2;
    if (d <= bestD) {
      bestD = d;
      best = i;
    }
  });
  return best;
}

/**
 * Bauen in der Lobby: aus, außer `?bauen=1` in der Adresse oder gespeichert `1` unter
 * `brett-und-blatt:bauen` (Prüf- und Entwicklerschalter, kein Spielerschalter).
 */
export const LOBBY_BUILD_SWITCH_KEY = 'brett-und-blatt:bauen';

export function lobbyBuildEnabled(search: string = typeof location !== 'undefined' ? location.search + location.hash : ''): boolean {
  const q = /[?&]bauen=([^&#]*)/.exec(search)?.[1];
  if (q === '1' || q === 'an') return true;
  if (q === '0' || q === 'aus') return false;
  try {
    return globalThis.localStorage?.getItem(LOBBY_BUILD_SWITCH_KEY) === '1';
  } catch {
    return false;
  }
}

/**
 * Startpunkt aus der Adresse (`?start=x,z`, Blöcke): für Rundgänge, Bildschirmfotos und Prüfungen.
 * Eine dritte Zahl ist die Höhe der Füße (`?start=x,z,y`), z. B. für Höhlen; siehe `startHeightFromSearch`.
 */
export function startFromSearch(search: string = typeof location !== 'undefined' ? location.search + location.hash : ''): readonly [number, number] | null {
  const m = /[?&]start=(-?\d{1,4}),(-?\d{1,4})(?:,\d{1,2})?(?:[&#]|$)/.exec(search);
  return m ? [Number(m[1]), Number(m[2])] : null;
}

/** Höhe der Füße aus `?start=x,z,y` oder `null` (dann steht man oben auf dem Boden). */
export function startHeightFromSearch(search: string = typeof location !== 'undefined' ? location.search + location.hash : ''): number | null {
  const m = /[?&]start=-?\d{1,4},-?\d{1,4},(\d{1,2})(?:[&#]|$)/.exec(search);
  return m ? Number(m[1]) : null;
}

/** „Drei Ansichten“: ebene Wiese ohne Orte und Tische, immer frisch. */
export const UEBUNGSWIESE_VARIANT: KloetzchenVariant = {
  ...KLOETZCHEN_VARIANT,
  name: 'Übungswiese',
  seed: UEBUNGSWIESE_SEED,
  ephemeral: true,
  tableSites: [],
  tables: [],
  places: [],
};
