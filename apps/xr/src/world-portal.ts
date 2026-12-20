/**
 * Welten-Portal in der VR-Taverne (#1611, W9 #1621):
 * Reine Daten- und Link-Logik (ohne Three/DOM), um gemeinsam aus der VR-Taverne mit demselben
 * Raumcode in eine Echtzeit-3D-Welt (Gipfelhüpfer, Brezelbach 3D, Klötzchenland) zu wechseln.
 */
import { isListingCode } from './notices';
import type { Vec3 } from './world';
import { ROOM } from './world';

export interface WorldPortalEntry {
  readonly id: 'gipfelhuepfer' | 'brezelbach-3d' | 'kloetzchenland' | 'sammelfieber' | 'dorf';
  readonly name: string;
  readonly subtitle: string;
  readonly symbol: string;
}

/** Freigegebene 3D-Welten für das Tavernen-Portal (W6–W8). */
export const WORLD_PORTAL_ENTRIES: readonly WorldPortalEntry[] = [
  { id: 'gipfelhuepfer', name: 'Gipfelhüpfer', subtitle: '3D-Jump’n’Run · VR-Diorama', symbol: '▲' },
  { id: 'brezelbach-3d', name: 'Mutschelland 3D', subtitle: 'Dorf-Baukasten · VR-Diorama', symbol: '⌂' },
  { id: 'kloetzchenland', name: 'Klötzchenland', subtitle: 'Voxel-Bauwelt · VR', symbol: '⊞' },
  { id: 'sammelfieber', name: 'Sammelfieber', subtitle: 'Team-Sammeln · VR-Diorama', symbol: '◈' },
  { id: 'dorf', name: 'Dorf Mutschelland', subtitle: 'Lobby-Dorf · VR-Diorama', symbol: '⌂' },
];

/**
 * Tafel an der linken Wand direkt neben der Anschlagtafel (`z = 0.95`, Breite `0.9`),
 * mit sauberem Abstand (`z = -0.10`, Breite `0.86`) und Blick in den Raum (+x).
 */
export const WORLD_PORTAL_BOARD = {
  position: [-ROOM.halfX + 0.03, 1.55, -0.1] as Vec3,
  yaw: Math.PI / 2,
  width: 0.86,
  height: 0.62,
};

/** Standard-Adresse der Web-App, in der die 3D-Welten laufen. */
export const DEFAULT_WORLD_WEB_BASE = 'https://spiele.lipponer.de/';

/**
 * Baut den Ziel-Link in die gewählte 3D-Welt. Ein gültiger 4-Bilder-Raumcode der Taverne wird
 * direkt angehängt, sodass Web-App- und VR-Spieler denselben Raum betreten.
 */
export function worldPortalUrl(worldId: WorldPortalEntry['id'], roomCode: string | null | undefined, base = DEFAULT_WORLD_WEB_BASE): string {
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  const validCode = roomCode && isListingCode(roomCode) ? roomCode : null;
  if (validCode) {
    return `${normalizedBase}#/welt/${encodeURIComponent(worldId)}/${encodeURIComponent(validCode)}`;
  }
  return `${normalizedBase}#/welt/${encodeURIComponent(worldId)}`;
}
