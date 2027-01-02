/*
 * Baustein für die Spiel-Schauplätze draußen im Land (Alb, Tübingen, Bodensee, ferne Länder): Tisch mit Bänken, etwas
 * Schmuck zum Spiel und die Wahrzeichen des Orts. Die Orte selbst stehen in `land-*.ts`.
 */
import type { KenneyRotY, KenneyVec3 } from '@brett-und-blatt/kenney3d/light';
import { bannerLage } from '../bau';
import { KACHEL, TOWN, baenke, teil, tisch, type Bauwerk, type OrtSpiel, type SpielOrt } from './teile';

/** Ein Teil vom Tisch aus gesehen: Bausatz, Modell, x, z, Größe, Drehung, im Weg, Höhe. */
export type Deko = readonly [kit: string, model: string, x: number, z: number, scale: number | KenneyVec3, rotY?: KenneyRotY, solid?: boolean, y?: number];

/** Fahnentuch an der Ostseite eines Holzmasts bei `(x, z)`; die Stange bleibt unter der Mastspitze (2,8 m). */
export function fahnenTuch(farbe: 'red' | 'green', x: number, z: number, scale = KACHEL * 0.7, y = 1.05, halb = 0.08 * 1.2): Deko {
  const l = bannerLage(x + halb, z, 'o', scale);
  return [TOWN, `banner-${farbe}`, l.x, l.z, scale, l.rotY, false, y];
}

/** Wandbanner ohne eigene Stange (`castle-kit/flag-banner-*`): bekommt einen Holzmast im Rücken, sonst schwebt es. */
function schmuckTeile([kit, model, x, z, scale, rotY = 0, solid = false, y = 0]: Deko) {
  if (!model.startsWith('flag-banner-') || typeof scale !== 'number') return [teil(kit, model, x, y, z, scale, rotY, solid)];
  const hang = 0.3;
  const hoehe = y + hang + (model === 'flag-banner-long' ? 2.17 : 0.78) * scale + 0.15;
  // Das Tuch zeigt bei rotY 0 nach Osten, bei 180 nach Westen; der Mast steht dahinter.
  return [teil(TOWN, 'pillar-wood', x + (rotY === 180 ? 0.13 : -0.13), y, z, [1.6, hoehe - y, 1.6], 0, solid), teil(kit, model, x, y + hang, z, scale, rotY)];
}

export interface LandVorgabe {
  /** Kennung in `schauplaetze.ts`. */
  id: string;
  name: string;
  text: string;
  /** Tischmitte, von der Mitte des Schauplatzes aus. */
  tisch: readonly [number, number];
  /** Wo man ankommt, vom Tisch aus; nördlich des Tischs (z < 0) schaut man nach Süden. */
  ankunft?: readonly [number, number];
  /** Kennung aus `packages/games`, Knopftext; `flach` ohne 3D-Tisch (kein `src/tisch.ts`). */
  spiele: readonly { id: string; knopf: string; flach?: boolean }[];
  /** Kleiner Schmuck am Tisch (in der Miniaturwelt doppelt so groß). */
  schmuck: readonly Deko[];
  /** Wahrzeichen, relativ zur Mitte des Schauplatzes; jedes steht auf seiner tiefsten Stelle. */
  bauten: () => Bauwerk[];
  /** Am Hang: Tisch auf einem Steinpodest. */
  podest?: boolean;
  boden: string;
  himmel?: SpielOrt['miniatur']['himmel'];
  /** Gestreutes in der Ferne der Miniaturwelt. */
  streu?: SpielOrt['miniatur']['streu'];
  gras?: number;
}

export const HIMMEL = { oben: '#78b6e8', horizont: '#e4eef0' };

export function landOrt(v: LandVorgabe): SpielOrt {
  const mitte = { x: v.tisch[0], z: v.tisch[1], hoehe: 0.75 };
  const spiele: OrtSpiel[] = v.spiele.map((g) => ({ id: g.id, knopf: g.knopf, params: (g.flach ? {} : { schauplatz: 'miniatur' }) as Readonly<Record<string, string>> }));
  return {
    id: v.id,
    platz: v.id,
    name: v.name,
    text: v.text,
    tisch: mitte,
    reichweite: 3,
    ankunft: v.ankunft ?? [1.4, 2.4],
    spiele,
    bauwerke: () => [
      {
        name: 'tisch',
        teile: [...tisch(mitte, 1.4), ...baenke(mitte, 1.1), ...(v.podest ? [teil(TOWN, 'wall-block', mitte.x, -1.2, mitte.z, [4.2, 1.2, 4.2])] : [])],
        nurWelt: true,
        ...(v.podest ? { oben: true } : {}),
      },
      { name: 'schmuck', teile: v.schmuck.flatMap(([kit, model, x, z, ...rest]) => schmuckTeile([kit, model, mitte.x + x, mitte.z + z, ...rest])) },
      ...v.bauten(),
    ],
    miniatur: {
      umkreis: 55,
      halb: 10,
      frei: 15,
      schmuckMass: 2,
      platte: 0.42,
      boden: v.boden,
      himmel: v.himmel ?? HIMMEL,
      streu: v.streu ?? [{ modelle: ['nature-kit/tree_default', 'nature-kit/tree_oak', 'nature-kit/tree_fat'], anzahl: 45, groesse: [3.5, 5.2], saat: v.id.length * 7 + v.id.charCodeAt(0), ring: [36, 60] }],
      gras: v.gras ?? 0,
    },
  };
}
