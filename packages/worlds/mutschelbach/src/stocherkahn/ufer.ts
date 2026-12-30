/*
 * Was am Ufer steht: die Häuser der Neckarfront, der Hölderlinturm, die Platanen auf der Neckarinsel. Reine Daten für
 * Zeichnung (`../ui/StocherUfer.tsx`) und Physik.
 */
import { NEUE_LANDSCHAFT } from '../geo/landschaft';
import { STEG } from './strecke';
import type { WorldStaticColliderSpec } from '@brett-und-blatt/physik3d/character';

export interface FrontHaus {
  z: number;
  breit: number;
  /** Traufhöhe. */
  hoch: number;
  farbe: string;
}

/** Wasserseite (Westwand) und Rückwand der Häuser. */
export const FRONT_X0 = -1125.6;
export const FRONT_X1 = -1121;

export const FRONT_HAEUSER: readonly FrontHaus[] = [
  { z: -867.5, breit: 3.4, hoch: 7.4, farbe: '#d9764a' },
  { z: -871, breit: 3.2, hoch: 8.6, farbe: '#eadfc4' },
  { z: -874.4, breit: 3.2, hoch: 6.8, farbe: '#7fa3b8' },
  { z: -877.9, breit: 3.4, hoch: 8, farbe: '#c9534b' },
  { z: -881.3, breit: 3, hoch: 7, farbe: '#b9c98a' },
  { z: -895.4, breit: 3.6, hoch: 8.2, farbe: '#e9c06a' },
  { z: -899.2, breit: 3.6, hoch: 7.2, farbe: '#d8d0bd' },
];

/** Der Hölderlinturm: rund, gelb, mit spitzem Dach, direkt am Wasser. */
export const TURM_AM_NECKAR = { x: -1124.6, z: -888, r: 3, hoch: 8 } as const;

/** Die Allee auf der Neckarinsel, entlang ihrer Mitte. */
export const INSEL_LINIE: readonly (readonly [number, number])[] = [[-1192, -921], [-1232, -946], [-1290, -986], [-1340, -1028], [-1384, -1064]];

export function uferColliders(): WorldStaticColliderSpec[] {
  if (!NEUE_LANDSCHAFT) return [];
  return [
    { kind: 'cuboid', id: 'kahnsteg', position: [(STEG.x0 + STEG.x1) / 2, STEG.oben - 0.1, STEG.z], half: [(STEG.x1 - STEG.x0) / 2, 0.1, STEG.breit / 2] },
    ...FRONT_HAEUSER.map((h, i): WorldStaticColliderSpec => ({ kind: 'cuboid', id: `neckarfront-${i}`, position: [(FRONT_X0 + FRONT_X1) / 2, (h.hoch - 1) / 2, h.z], half: [(FRONT_X1 - FRONT_X0) / 2, (h.hoch + 1) / 2, h.breit / 2] })),
    { kind: 'cuboid', id: 'hoelderlinturm', position: [TURM_AM_NECKAR.x, (TURM_AM_NECKAR.hoch - 1) / 2, TURM_AM_NECKAR.z], half: [TURM_AM_NECKAR.r * 0.85, (TURM_AM_NECKAR.hoch + 1) / 2, TURM_AM_NECKAR.r * 0.85] },
  ];
}
