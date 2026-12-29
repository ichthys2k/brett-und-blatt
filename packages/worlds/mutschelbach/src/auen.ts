/*
 * Echaz-Auen (#2253, Etappe 5 der Tier-Biome): Wiese, Schilf und Seerosen am Fluss, dazu Schmetterlinge, Klänge und Tiere.
 * Alles hier ist reine Zierde: Es steht nicht in `Welt.teile`, hat keine Kollision und wird nirgends gespeichert. Gelände
 * und Wasser bleiben, wie sie sind (darum auch kein eigener Teich; die Seerosen liegen auf einer stillen Flussstrecke).
 * Was Spielende bauen, setzen oder formen, hat Vorrang: Dort fällt die Zierde weg. Die Kennungen (`aue-…`) folgen aus dem
 * festen Raster, nicht aus der Liste, und bleiben deshalb gleich, wenn nebenan etwas wegfällt. Rein, ohne three und DOM.
 */
import { placementBox, type KenneyRotY } from '@brett-und-blatt/kenney3d/light';
import type { Wesen, Wirkung } from '@brett-und-blatt/weltbau';
import { BRUECKE_LANG, BRUECKE_Z } from './bruecke';
import { albwegDistance } from './ferne';
import { burgwegDistance, echazDistance, aufLandstrasse } from './geografie';
import { Kollision } from './kollision';
import { inOrtschaft } from './ortschaften';
import { WASSER_Y } from './relief';
import { hash2, seedNumber } from './rng';
import type { Blocker, WeltTeil } from './spec';
import type { Welt } from './welt';

const KIT = 'nature-kit';

/** Gebiet der Aue in Metern; die Landschaft (`landschaften.ts`) färbt dasselbe Stück. */
export const AUE_GEBIET = { x0: -450, z0: 230, x1: 450, z1: 370 } as const;
/** Raster der Zierde in Metern. */
const RASTER = 4;
/** Abstand zu Gebautem in Metern. */
const ABSTAND = 1.2;
/** Die Stille Bucht: eine Flussstrecke westlich der Brücke mit vielen Seerosen und Fröschen. */
export const STILLE_BUCHT = { x0: -80, x1: -25 } as const;

export interface AuenTeil extends WeltTeil {
  id: string;
}

export interface Auen {
  teile: AuenTeil[];
  wirkungen: Wirkung[];
  wesen: Wesen[];
}

export type AuenWelt = Pick<Welt, 'teile' | 'blocker' | 'relief' | 'wesen' | 'wirkungen' | 'auftraege' | 'fremd'>;

/** Alles, worüber keine Zierde liegen soll: Teile der Welt (auch Gebautes ohne Kollision), Blocker und gesetzte Punkte. */
export function belegt(welt: AuenWelt, gebiet: { x0: number; z0: number; x1: number; z1: number } = AUE_GEBIET): Kollision {
  const { x0, z0, x1, z1 } = gebiet;
  const innen = (b: Blocker) => b.x1 > x0 - 40 && b.x0 < x1 + 40 && b.z1 > z0 - 40 && b.z0 < z1 + 40;
  const boxen: Blocker[] = welt.blocker.filter(innen);
  for (const f of welt.fremd ?? []) if (innen({ ...f, from: 'gesetzt' })) boxen.push({ ...f, from: 'gesetzt' });
  for (const t of welt.teile) {
    // Bäume zählen mit ihrem Stamm (Blocker), nicht mit der Krone.
    if (t.from === 'wald' || t.pos[0] < x0 - 40 || t.pos[0] > x1 + 40 || t.pos[2] < z0 - 40 || t.pos[2] > z1 + 40) continue;
    const b = placementBox(t);
    boxen.push({ x0: b.min[0], z0: b.min[2], x1: b.max[0], z1: b.max[2], from: t.from });
  }
  const punkt = (p: readonly number[], r: number) => boxen.push({ x0: p[0]! - r, z0: p[2]! - r, x1: p[0]! + r, z1: p[2]! + r, from: 'gesetzt' });
  for (const w of welt.wesen ?? []) punkt(w.p, Math.min(w.r, 6));
  for (const w of welt.wirkungen ?? []) punkt(w.p, Math.min(w.r, 4));
  for (const q of welt.auftraege ?? []) for (const p of q.s) punkt(p, 3);
  return new Kollision(boxen);
}

export function echazAuen(welt: AuenWelt, seedText = 'echaz-auen'): Auen {
  const seed = seedNumber(seedText);
  const { relief } = welt;
  const gebaut = belegt(welt);
  /** Vom Welt-Editor geformter oder bemalter Boden. */
  const bearbeitet = (x: number, z: number) => Boolean(relief.boden?.(x, z)) || Boolean(relief.bearbeitet?.(x - 2, z - 2, x + 2, z + 2));
  const frei = (x: number, z: number) => !gebaut.blocked(x, z, ABSTAND) && !bearbeitet(x, z) && !inOrtschaft(x, z, 1);

  const teile: AuenTeil[] = [];
  const { x0, z0, x1, z1 } = AUE_GEBIET;
  for (let i = Math.ceil(x0 / RASTER); i <= x1 / RASTER; i += 1) {
    for (let j = Math.ceil(z0 / RASTER); j <= z1 / RASTER; j += 1) {
      const z6 = (k: number) => hash2(seed + k, i, j);
      const x = (i + z6(1) - 0.5) * RASTER;
      const z = (j + z6(2) - 0.5) * RASTER;
      const d = echazDistance(x, z);
      if (d > 34) continue;
      // Brücke, Burgweg, Albweg und Landstraße bleiben frei.
      if (Math.abs(x) < 9 && Math.abs(z - BRUECKE_Z) < BRUECKE_LANG + 6) continue;
      if (burgwegDistance(x, z) < 4 || albwegDistance(x, z) < 3 || aufLandstrasse(x, z)) continue;
      const y = relief.y(x, z);
      const wahl = z6(3);
      let model: string;
      let scale: number | [number, number, number];
      let hoehe = y;
      if (y < WASSER_Y - 0.6) {
        // Seerosen in Ufernähe, in der Stillen Bucht dichter.
        const dicht = x > STILLE_BUCHT.x0 && x < STILLE_BUCHT.x1 ? 0.85 : 0.14;
        if (d < 4 || wahl > dicht) continue;
        model = z6(4) < 0.6 ? 'lily_large' : 'lily_small';
        scale = 4.5 + z6(5) * 2;
        hoehe = WASSER_Y + 0.04;
      } else if (y < WASSER_Y + 0.5) {
        // Schilf am Ufer.
        if (wahl > 0.75) continue;
        model = z6(4) < 0.7 ? 'grass_large' : 'grass';
        const s = 2.6 + z6(5) * 1.2;
        scale = [s, s * 2.2, s];
        hoehe = y - 0.05;
      } else {
        if (relief.steigung(x, z) > 0.5 || wahl > 0.55) continue;
        const art = z6(4);
        if (art < 0.3) model = 'grass';
        else if (art < 0.5) model = 'grass_leafs';
        else if (art < 0.66) model = (['flower_yellowA', 'flower_purpleA', 'flower_redA'] as const)[Math.floor(z6(6) * 3)]!;
        else if (art < 0.94) model = z6(6) < 0.5 ? 'plant_bush' : 'plant_bushSmall';
        else model = z6(6) < 0.5 ? 'stump_round' : 'rock_smallFlatA';
        scale = 2.6 + z6(5) * 1.4;
      }
      if (!frei(x, z)) continue;
      teile.push({ id: `aue-${i}_${j}`, kit: KIT, model, pos: [x, hoehe, z], rotY: (Math.floor(z6(7) * 4) * 90) as KenneyRotY, scale, from: 'aue' });
    }
  }
  // Ein liegendes Kanu im Flachen an der Bucht.
  const kanu: [number, number] = [-48, 280];
  if (frei(...kanu)) teile.push({ id: 'aue-kanu', kit: KIT, model: 'canoe', pos: [kanu[0], Math.max(relief.y(...kanu), WASSER_Y - 0.1), kanu[1]], rotY: 90, scale: 3.4, from: 'aue' });

  const p = (x: number, z: number): [number, number, number] => [x, Math.max(relief.y(x, z), WASSER_Y), z];
  const nichtBelegt = <T extends { p: [number, number, number] }>(liste: T[]): T[] => liste.filter((e) => frei(e.p[0], e.p[2]));
  const wirkungen = nichtBelegt<Wirkung>([
    { id: 'aue-e1', a: 'schmetterlinge', p: p(-30, 252), r: 7 },
    { id: 'aue-e2', a: 'schmetterlinge', p: p(60, 298), r: 7 },
    { id: 'aue-e3', a: 'froesche', p: p(-55, 264), r: 30 },
    { id: 'aue-e4', a: 'bach', p: p(12, 264), r: 24 },
    { id: 'aue-e5', a: 'voegel', p: p(100, 318), r: 45 },
    { id: 'aue-e6', a: 'voegel', p: p(-190, 262), r: 45 },
  ]);
  // Je Revier wenige Tiere und weit auseinander: Jedes kostet rund sechs Zeichenaufrufe je Auge.
  const wesen = nichtBelegt<Wesen>([
    { id: 'aue-biber', a: 'biber', p: p(-95, 255), r: 7, n: 2 },
    { id: 'aue-bienen', a: 'biene', p: p(45, 302), r: 8, n: 2 },
    { id: 'aue-hasen', a: 'hase', p: p(140, 315), r: 9, n: 2 },
    { id: 'aue-rehe', a: 'reh', p: p(-200, 260), r: 12, n: 2 },
  ]);
  return { teile, wirkungen, wesen };
}
