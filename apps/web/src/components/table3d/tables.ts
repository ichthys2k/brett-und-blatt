/**
 * Spiele mit Tischbeschreibung (Tisch-Baukasten S2, #965): Jedes Spiel mit `src/tisch.ts` bekommt in
 * der Web-App den Umschalter „3D“. Gefunden wird über die Dateien, geladen erst beim Einschalten.
 * Schach hat seinen eigenen 3D-Umschalter (`schach3d`, #710) und ist hier nicht dabei.
 */
import type { TableOf } from '@brett-und-blatt/engine';

const LOADERS = import.meta.glob<TableOf>('../../../../../packages/games/*/src/tisch.ts', { import: 'table' });

const idOf = (path: string): string => path.split('/packages/games/')[1]!.split('/')[0]!;
/** Schach hat in der Web-App sein eigenes 3D-Brett; sein `tisch.ts` (S3b) dient nur der VR-App. */
const OWN_3D = new Set(['chess']);
const BY_ID = new Map(Object.entries(LOADERS).flatMap(([path, load]) => (OWN_3D.has(idOf(path)) ? [] : [[idOf(path), load] as const])));

/** Hat das Spiel einen Tisch für den 3D-Modus? */
export const has3DTable = (gameId: string): boolean => BY_ID.has(gameId);

/** Lädt die Tischbeschreibung eines Spiels (oder `null`). */
export function loadTable(gameId: string): Promise<TableOf | null> {
  const load = BY_ID.get(gameId);
  return load ? load() : Promise.resolve(null);
}

/** Für Zuschauertische in Welten: jedes Spiel mit `tisch.ts`, auch Schach. */
export function loadSpectatorTable(gameId: string): Promise<TableOf | null> {
  const path = Object.keys(LOADERS).find((p) => idOf(p) === gameId);
  return path ? LOADERS[path]!() : Promise.resolve(null);
}
