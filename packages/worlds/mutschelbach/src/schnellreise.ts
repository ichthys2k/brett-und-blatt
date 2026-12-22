import type { MinimapArea } from '@brett-und-blatt/hud';
import type { MinimapBounds, MinimapKind, MinimapPoint } from '@brett-und-blatt/hud/light';
import { ORTE } from './orte';
import { STADT_R } from './spec';
import { STADTTEILE, type Stadtteil, type StadtteilId } from './stadtteile';

/*
 * Schnellreise und Minikarte der Stadt (Lobby-HUD, #2161): Das Weltmenü bietet je Stadtteil einen Eintrag, der die eigene
 * Figur an dessen Ankunftspunkt setzt; die Minikarte färbt die Viertel ein und zeigt Tische, Portale und Plätze als Punkte.
 * Reine Rechnung ohne three, React und DOM.
 */

export interface Reiseziel {
  id: StadtteilId;
  name: string;
  farbe: string;
  x: number;
  z: number;
  /** Kamerawinkel (`yaw` zeigt von der Figur zur Kamera): die Figur blickt zur Stadtmitte, die Kamera steht auf der Außenseite. */
  yaw: number;
}

/** Ziele der Schnellreise in der Reihenfolge der Stadtteile. */
export const SCHNELLREISE: readonly Reiseziel[] = STADTTEILE.map((s: Stadtteil) => ({
  id: s.id,
  name: s.name,
  farbe: s.farbe,
  x: s.ankunft[0],
  z: s.ankunft[1],
  yaw: s.id === 'markt' ? Math.PI : Math.atan2(s.ankunft[0], s.ankunft[1]),
}));

/** Ziel einer Schnellreise; `null` bei unbekannter Kennung. */
export function schnellreiseZiel(id: string): Reiseziel | null {
  return SCHNELLREISE.find((z) => z.id === id) ?? null;
}

/** Ausschnitt der Minikarte: die Stadt samt Mauer mit etwas Rand. */
export const KARTE_GRENZEN: MinimapBounds = { minX: -STADT_R - 4, maxX: STADT_R + 4, minZ: -STADT_R - 4, maxZ: STADT_R + 4 };

/** Namen der Punktarten für den Vorleser-Text der Karte. */
export const KARTE_NAMEN: Partial<Record<MinimapKind, string>> = { item: 'Spieltische', goal: 'Portale', target: 'Plätze', player: 'Mitspieler', friend: 'Party' };

/** Eingefärbte Stadtteile (der Markt zuletzt, damit er die Ecken der Viertel überdeckt). */
export const KARTE_GEBIETE: readonly MinimapArea[] = [...STADTTEILE]
  .sort((a, b) => Number(a.id === 'markt') - Number(b.id === 'markt'))
  .map((s) => ({ x0: s.x0, z0: s.z0, x1: s.x1, z1: s.z1, color: s.farbe, name: s.name }));

/** Feste Punkte der Karte: Tische (Raute), Portale (Quadrat) und Plätze (Kreuz). */
export const KARTE_ORTE: readonly MinimapPoint[] = ORTE.map((o) => ({
  id: o.id,
  kind: o.art === 'tisch' ? 'item' : o.art === 'portal' ? 'goal' : 'target',
  x: o.x,
  z: o.z,
}));

/** Alle Punkte: feste Orte, Mitspieler und die eigene Figur (zuletzt, wird obenauf gezeichnet). */
export function karteBauen(eigen: readonly [number, number], andere: readonly (readonly [number, number])[], party: readonly (readonly [number, number])[] = []): MinimapPoint[] {
  return [
    ...KARTE_ORTE,
    ...andere.map((p, i) => ({ id: `p${i}`, kind: 'player' as const, x: p[0], z: p[1] })),
    ...party.map((p, i) => ({ id: `party${i}`, kind: 'friend' as const, x: p[0], z: p[1] })),
    { id: 'self', kind: 'self' as const, x: eigen[0], z: eigen[1] },
  ];
}
