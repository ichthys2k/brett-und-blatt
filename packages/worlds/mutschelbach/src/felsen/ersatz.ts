/*
 * Ersetzt beim Zeichnen die Kenney-Felsen der Welt durch die Felsen aus `form.ts`, mit dem Gestein der Landschaft:
 * Weißer Jura an der Alb, Sandstein in der Wüste, Granit in der Savanne, Karst in den Bambusbergen, moosiger Fels im
 * Regenwald, in der neuen Landschaft Eisenstein auf der Hochalb. Nur das Aussehen ändert sich: Der neue Fels füllt genau den Kasten des alten, Kollision und gespeicherte
 * Bauten bleiben unberührt. Von Spielenden gesetzte Teile (`from: 'bau'`) behalten ihr Modell. Rein, ohne three.
 */
import { hasKenneyModel, kenneyModelBox, kenneyScale, type KenneyPlacement } from '@brett-und-blatt/kenney3d/light';
import { ALLE_BIOME, landschaftWelt } from '../biome/index';
import { aufAlbtrauf } from '../albtrauf';
import { HOCHALB_FELS, inHochalb } from '../gebirge';
import { NEUE_LANDSCHAFT } from '../geo/landschaft';
import { seedNumber } from '../rng';
import { WELT_SEED } from '../spec';
import type { FelsForm } from './form';

export const FELS_KIT = 'felsen';

const SEED = seedNumber(WELT_SEED);

export type Gestein = 'alb' | 'sandstein' | 'granit' | 'karst' | 'moosfels' | 'kalk' | 'eisenstein';

/** Grundfarbe und Moos je Gestein. */
export const GESTEINE: Readonly<Record<Gestein, { farbe: readonly [number, number, number]; moos: number }>> = {
  // Über 255 ist Absicht: Der Weiße Jura bleibt auch im Schatten hell.
  alb: { farbe: [300, 292, 268], moos: 0.12 },
  sandstein: { farbe: [196, 130, 84], moos: 0 },
  granit: { farbe: [166, 140, 118], moos: 0.1 },
  karst: { farbe: [142, 148, 138], moos: 0.75 },
  moosfels: { farbe: [108, 110, 98], moos: 0.95 },
  kalk: { farbe: [170, 162, 146], moos: 0.45 },
  eisenstein: { farbe: HOCHALB_FELS, moos: 0.12 },
};

const JE_LAND: Readonly<Record<string, Gestein>> = { achalm: 'alb', albpass: 'alb', savanne: 'granit', bambusberge: 'karst', regenwald: 'moosfels', wueste: 'sandstein' };

export function gesteinAn(x: number, z: number): Gestein {
  if (NEUE_LANDSCHAFT && inHochalb(SEED, x, z)) return 'eisenstein';
  if (aufAlbtrauf(x, z) || (x > 200 && x < 420 && z > 960 && z < 1100)) return 'alb';
  for (const b of ALLE_BIOME) {
    const g = landschaftWelt(b).gebiet;
    if (x >= g.x0 && x <= g.x1 && z >= g.z0 && z <= g.z1) return JE_LAND[b.landschaft.id] ?? 'kalk';
  }
  return 'kalk';
}

const FORMEN: readonly (readonly [RegExp, FelsForm])[] = [
  [/^cliff_block(Half)?_(rock|stone)$/, 'block'],
  [/^(rock|stone)_tall/, 'turm'],
  [/^(rock|stone)_large/, 'brocken'],
  [/^(rock|stone)_small/, 'kiesel'],
];

/** Name des erzeugten Modells: `form.stufe.r.g.b.moos.variante`. */
export function felsTeil<T extends KenneyPlacement & { from?: string; id?: string }>(t: T): T {
  if (t.kit !== 'nature-kit' || t.from === 'bau' || t.from?.startsWith('portal')) return t;
  const form = FORMEN.find(([muster]) => muster.test(t.model))?.[1];
  const kasten = form && hasKenneyModel(t) ? kenneyModelBox(t) : null;
  if (!form || !kasten) return t;
  const s = kenneyScale(t);
  const mass = [0, 1, 2].map((k) => (kasten.max[k]! - kasten.min[k]!) * s[k]!);
  const gross = Math.max(...mass);
  const stufe = gross < 1.3 ? 0 : gross < 3.5 ? 1 : gross < 9 ? 2 : 3;
  const [x, y, z] = t.pos;
  const gestein = GESTEINE[gesteinAn(x, z)];
  // Eigene Farben der Orte bleiben (z. B. die Bögen der Wüste), etwas gedämpft wie das Kenney-Material.
  const farbe = t.farbe ? (t.farbe.map((c) => Math.round(c * 0.92)) as unknown as readonly [number, number, number]) : gestein.farbe;
  const variante = Math.abs(Math.floor(Math.sin(x * 12.9898 + z * 78.233 + y) * 43758.5453)) % 4;
  const { farbe: _weg, ...rest } = t;
  return {
    ...(rest as unknown as T),
    kit: FELS_KIT,
    model: `${form}.${form === 'block' ? 0 : stufe}.${farbe.join('.')}.${Math.round(gestein.moos * 100)}.${variante}`,
    pos: [x, y + kasten.min[1]! * s[1]!, z],
    scale: mass as unknown as [number, number, number],
  };
}

export const mitFelsen = <T extends KenneyPlacement & { from?: string; id?: string }>(teile: readonly T[]): T[] => teile.map(felsTeil);
