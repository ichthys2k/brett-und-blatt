/*
 * Der Rübenhügel bei der Streuobstwiese: das Brett von Rübenacker lebensgroß. Die Felder kommen aus `board.ts` des Spiels,
 * der Hügel ist nur dazugestellt – Gelände und gespeicherte Einträge der Baustelle bleiben, wie sie sind.
 * Reine Geometrie, ohne three und DOM.
 */
import { FIELD_POINTS, HILL_CENTER, MEADOW, OUT, TURNIP } from '@brett-und-blatt/game-turnip-patch';
import type { WorldStaticColliderSpec } from '@brett-und-blatt/physik3d';
import { RUEBENACKER } from './sperre';

export { RUEBENACKER };

/** Mitte des Hügels in der Welt. */
export const MITTE = { x: 212, z: 208 } as const;
/** Radius am Fuß, Radius der Kuppe und Höhe in Metern. */
export const FUSS_R = 19;
export const KUPPE_R = 5.5;
export const HOEHE = 4.5;
/** Meter je Bildpunkt des Spielbretts. */
const MASS = 17 / 300;
/** Winkel zur Startwiese: nordwestlich, zur Stadt hin. */
export const WIESE_W = -2.36;
/** Kartentisch auf der Wiese. */
export const TISCH = { x: MITTE.x + Math.cos(WIESE_W) * (FUSS_R + 4.5), z: MITTE.z + Math.sin(WIESE_W) * (FUSS_R + 4.5) } as const;
/** Ankunft bei der Schnellreise: vor dem Tisch, Blick auf den Hügel. */
export const ACKER_ANKUNFT = { x: TISCH.x - 1.8, z: TISCH.z - 1.8, yaw: (-3 * Math.PI) / 4 } as const;

type Hoehe = (x: number, z: number) => number;

/** Höhe des Hügels über seiner Grundfläche im Abstand `r` von der Mitte. */
export function profil(r: number): number {
  return HOEHE * Math.max(0, Math.min(1, (FUSS_R - r) / (FUSS_R - KUPPE_R)));
}

/** Unterkante des Hügels: auf dem höchsten Punkt der Wiese darunter, damit nirgends Gras hindurchsticht. */
export function basisHoehe(y: Hoehe): number {
  let hoch = -Infinity;
  for (let x = MITTE.x - FUSS_R; x <= MITTE.x + FUSS_R; x += 2) for (let z = MITTE.z - FUSS_R; z <= MITTE.z + FUSS_R; z += 2) hoch = Math.max(hoch, y(x, z));
  return hoch;
}

/** Oberfläche des Hügels an `(x, z)`, außerhalb des Fußes `-Infinity` (dort gilt das Gelände). */
export function huegelY(basis: number, x: number, z: number): number {
  const r = Math.hypot(x - MITTE.x, z - MITTE.z);
  return r < FUSS_R ? basis + profil(r) : -Infinity;
}

export const imAcker = (x: number, z: number, rand = 0): boolean => x > RUEBENACKER.x0 - rand && x < RUEBENACKER.x1 + rand && z > RUEBENACKER.z0 - rand && z < RUEBENACKER.z1 + rand;

/** Mitte eines Feldes 1 … 26 in der Welt (ohne Höhe). */
export function feldXZ(field: number): [number, number] {
  const p = FIELD_POINTS[field - 1]!;
  return [MITTE.x + (p.x - HILL_CENTER.x) * MASS, MITTE.z + (p.y - HILL_CENTER.y) * MASS];
}

/**
 * Wo ein Hase steht: auf einem Feld, auf der Wiese (nach Plätzen in Reihen), an der Rübe oder, wenn er ins Loch
 * gefallen ist, am Ausgang des Baus am Hügelfuß. `slot` = Platz · Hasen + Nummer.
 */
export function hasenOrt(field: number, seat: number, hare: number, basis: number, y: Hoehe): [number, number, number] {
  let x: number;
  let z: number;
  if (field === MEADOW) {
    // Je Platz eine kleine Gruppe am Hügelfuß, links und rechts vom Weg.
    const w = WIESE_W + [-0.24, 0.24, -0.42, 0.42, -0.6, 0.6][seat]! + (hare % 2) * 0.055;
    const r = FUSS_R + 1.3 + Math.floor(hare / 2) * 1.4;
    x = MITTE.x + Math.cos(w) * r;
    z = MITTE.z + Math.sin(w) * r;
  } else if (field === OUT) {
    const w = Math.PI * 1.02 - (seat * 4 + hare) * -0.075;
    x = MITTE.x + Math.cos(w) * (FUSS_R + 1.3);
    z = MITTE.z + Math.sin(w) * (FUSS_R + 1.3);
  } else if (field === TURNIP) {
    const w = (seat / 6 + hare / 24) * Math.PI * 2 + Math.PI / 2;
    x = MITTE.x + Math.cos(w) * 3.4;
    z = MITTE.z + Math.sin(w) * 3.4;
  } else [x, z] = feldXZ(field);
  return [x, Math.max(y(x, z), huegelY(basis, x, z)), z];
}

/** Ringe und Ecken des Hügelnetzes. */
export const RINGE = [0, KUPPE_R, 7.75, 10, 12.25, 14.5, 16.75, FUSS_R] as const;
export const ECKEN = 48;

/** Dreiecke des Hügels (auch für die Physik); Grundfläche auf `basis`, der Rand reicht in den Boden. */
export function huegelNetz(basis: number): { vertices: Float32Array; indices: Uint32Array } {
  const ringe: [number, number][] = [...RINGE.map((r): [number, number] => [r, basis + profil(r)]), [FUSS_R + 1.6, basis - 0.55]];
  const v: number[] = [];
  for (const [r, h] of ringe)
    for (let i = 0; i < ECKEN; i += 1) {
      const w = (i / ECKEN) * Math.PI * 2;
      v.push(MITTE.x + Math.cos(w) * r, h, MITTE.z + Math.sin(w) * r);
    }
  const idx: number[] = [];
  for (let k = 0; k + 1 < ringe.length; k += 1)
    for (let i = 0; i < ECKEN; i += 1) {
      const a = k * ECKEN + i;
      const b = k * ECKEN + ((i + 1) % ECKEN);
      const c = a + ECKEN;
      const d = b + ECKEN;
      // Im Ring 0 fallen a und b zusammen: nur ein Dreieck je Ecke.
      if (k > 0) idx.push(a, b, d);
      idx.push(a, d, c);
    }
  return { vertices: Float32Array.from(v), indices: Uint32Array.from(idx) };
}

export function huegelColliders(y: Hoehe): WorldStaticColliderSpec[] {
  const basis = basisHoehe(y);
  return [
    { kind: 'trimesh', id: 'ruebenhuegel', ...huegelNetz(basis) },
    { kind: 'cuboid', id: 'ruebe', position: [MITTE.x, basis + HOEHE + 2, MITTE.z], half: [1.5, 2, 1.5] },
    { kind: 'cuboid', id: 'ruebentisch', position: [TISCH.x, y(TISCH.x, TISCH.z) + 0.5, TISCH.z], half: [1.1, 0.5, 0.7] },
  ];
}
