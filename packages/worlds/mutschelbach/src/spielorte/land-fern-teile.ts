/* Bausteine der fernen Schauplätze: eingefärbte Quader, Kopien von dem, was in der Welt schon steht. */
import { placementBox, type KenneyVec3 } from '@brett-und-blatt/kenney3d/light';
import type { Biom, OrtTeil as BiomOrtTeil } from '../biome';
import { LAGEN, dreheGrad, toWelt, type Lage } from '../lage';
import { SCHAUPLAETZE } from '../schauplaetze';
import { NATUR, TOWN, teil, type Bauwerk, type OrtTeil } from './teile';

export type Farbe = readonly [number, number, number];

export const BURG = 'castle-kit';
export const TIERE = 'cube-pets';
export const LAGERKIT = 'survival-kit';

/** Eingefärbtes Teil. */
export const bunt = (farbe: Farbe, kit: string, model: string, x: number, y: number, z: number, scale: number | KenneyVec3, rotY = 0, solid = false): OrtTeil => ({ ...teil(kit, model, x, y, z, scale, rotY, solid), farbe });

/** Quader: Mitte (x, z), Unterkante y, Kanten w × h × d. */
export const quader = (farbe: Farbe, x: number, y: number, z: number, w: number, h: number, d: number, solid = false): OrtTeil => bunt(farbe, TOWN, 'wall-block', x, y, z, [w, h, d], 0, solid);

/** Brett oder Teppich: flache Platte, Kanten b × t, Dicke h. */
export const platte = (farbe: Farbe, x: number, y: number, z: number, b: number, t: number, h = 0.15): OrtTeil => bunt(farbe, TOWN, 'planks', x, y, z, [b, h / 0.06, t]);

/** Steinsäule mit Durchmesser `d` und Höhe `h`. */
export const saeule = (farbe: Farbe, x: number, y: number, z: number, d: number, h: number, solid = false): OrtTeil => bunt(farbe, TOWN, 'pillar-stone', x, y, z, [d / 0.16, h, d / 0.16], 0, solid);

/** Spitzes Dach, Breite `b`, Höhe `h`. */
export const dach = (farbe: Farbe, x: number, y: number, z: number, b: number, h: number, t = b): OrtTeil => bunt(farbe, TOWN, 'roof-point', x, y, z, [b / 1.1, h / 0.5, t / 1.1]);

/** Pflanze oder Stein aus dem Nature-Kit, auf Wunsch eingefärbt. */
export const natur = (model: string, x: number, z: number, scale: number | KenneyVec3, rotY = 0, farbe?: Farbe, y = 0, solid = false): OrtTeil => {
  const t = teil(NATUR, model, x, y, z, scale, rotY, solid);
  return farbe ? { ...t, farbe } : t;
};

const viertel = (grad: number): number => (Math.round(grad / 90) * 90) % 360;

/** Nur was ganz im Quadrat des Schauplatzes liegt. */
export function imPlatz(platzId: string, teile: readonly OrtTeil[]): OrtTeil[] {
  const { halb } = SCHAUPLAETZE.find((p) => p.id === platzId)!;
  return teile.filter((t) => {
    const b = placementBox(t);
    return [b.min[0], b.max[0], b.min[2], b.max[2]].every((v) => Math.abs(v) <= halb);
  });
}

/** Ein Ort eines Bioms, der in der Welt schon steht, als Kopie für die Miniaturwelt. */
export function biomKopie(platzId: string, biom: Biom, ortId: string): Bauwerk {
  const platz = SCHAUPLAETZE.find((p) => p.id === platzId)!;
  const lage: Lage = LAGEN[biom.land!];
  const teile = biom.orte
    .find((o) => o.id === ortId)!
    .teile.map((t: BiomOrtTeil): OrtTeil => {
      const [x, z] = toWelt(lage, t.x, t.z);
      const kopie = teil(t.kit ?? NATUR, t.model, x - platz.x, t.dy ?? 0, z - platz.z, t.scale ?? 1, viertel(dreheGrad(lage, t.rotY ?? 0)));
      return t.farbe ? { ...kopie, farbe: t.farbe } : kopie;
    });
  return { name: `bestand-${ortId}`, teile: imPlatz(platzId, teile), nurMiniatur: true };
}
