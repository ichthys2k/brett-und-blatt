import type { Landschaft } from '@brett-und-blatt/weltbau';
import { AUE_GEBIET } from './auen';
import { ALLE_BIOME, landschaftWelt } from './biome/index';
import { BAMBUSBERGE } from './biome/bambusberge';
import { REGENWALD } from './biome/regenwald';
import { SAVANNE } from './biome/savanne';
import { WUESTE } from './biome/wueste';
import { WUESTE_WELT } from './lande';
import { NEUE_LANDSCHAFT } from './geo/landschaft';
import { inTuebingen, regenwaldTiefe } from './geo/tuebingen';
import { inAmmerauen } from './geo/ammerauen';
import { HOCHALB_GEBIET } from './gebirge';
import { inOase, seeAbstand } from './geo/bodensee';
import { schluchtSeite } from './geo/schlucht';
import { hinterDerWand } from './geo/tafelberge';
import { ostGrenze } from './geo/sandsturm';

/*
 * Landschaften rund um Mutschelbach (#2252, Vorhaben Tier-Biome #2248) als Daten; Mischregeln in `weltbau/landschaft`.
 * Die Echaz-Auen (#2253) sind die erste; ihre Pflanzen und Tiere stehen in `auen.ts`, die übrigen (#2256, #2257) in `biome/`. Das Testbiom zum Ansehen liegt
 * südlich der Stadtmauer und ist nur mit `?testbiom=1` an der Adresse zu sehen.
 */

/** Flusstal der Echaz: heller Dunst wie am Morgen. */
export const ECHAZ_AUEN: Landschaft = {
  id: 'echaz-auen',
  name: 'Echaz-Auen',
  gebiet: AUE_GEBIET,
  rand: 80,
  farbe: [205, 224, 218],
  daemmerFarbe: [214, 188, 188], nachtFarbe: [34, 56, 82], sterne: 0.6, wetter: { regen: 0.15, nebel: 0.3, winterSchnee: 0.15 }, wolkig: 1.1,
  hemi: 1.05,
  sonne: 0.85,
  sicht: 0.6,
};

/** Wetter der Stadt und des Umlands außerhalb der Länder. */
export const STADT_WETTER = { regen: 0.12, winterSchnee: 0.15 } as const;

/** Das Hochgebirge im Südwesten: klare Luft, weite Sicht, oft Schnee. */
export const HOCHALB: Landschaft = {
  id: 'hochalb',
  name: 'Hochalb',
  gebiet: HOCHALB_GEBIET,
  rand: 180,
  farbe: [205, 222, 244],
  daemmerFarbe: [214, 160, 176], nachtFarbe: [30, 44, 84], sterne: 1.4, wetter: { schnee: 0.3, nebel: 0.1, winterSchnee: 0.6 }, wolkig: 0.8,
  hemi: 1.15,
  sonne: 1.15,
  sicht: 1,
};

/** Das Neckartal um Tübingen: Morgendunst über dem Fluss. */
export const TUEBINGEN: Landschaft = {
  id: 'tuebingen',
  name: 'Tübingen',
  gebiet: { x0: -1500, z0: -1450, x1: -760, z1: -860 },
  rand: 120,
  farbe: [206, 224, 220],
  daemmerFarbe: [220, 186, 176], nachtFarbe: [34, 54, 82], sterne: 0.7, wetter: { regen: 0.15, nebel: 0.2, winterSchnee: 0.2 }, wolkig: 1,
  hemi: 1.05,
  sonne: 0.95,
  sicht: 0.8,
};

/** Ammerbuch: weiches Licht über den Wiesen. */
export const AMMERAUEN: Landschaft = {
  id: 'ammerauen',
  name: 'Ammerauen',
  gebiet: { x0: -2050, z0: -2180, x1: -1470, z1: -1460 },
  rand: 100,
  farbe: [222, 232, 206],
  daemmerFarbe: [234, 190, 160], nachtFarbe: [38, 52, 80], sterne: 0.9, wetter: { regen: 0.1, nebel: 0.15, winterSchnee: 0.2 }, wolkig: 0.9,
  hemi: 1.1,
  sonne: 1.05,
  sicht: 0.9,
};

export const LANDSCHAFTEN: readonly Landschaft[] = [ECHAZ_AUEN, ...ALLE_BIOME.map(landschaftWelt), HOCHALB, ...(NEUE_LANDSCHAFT ? [TUEBINGEN, AMMERAUEN] : [])];

/** Der Bodensee und seine Oase: nur Name und Klang, das Licht kommt von den Ländern darunter. */
const BODENSEE: Landschaft = { id: 'bodensee', name: 'Bodensee-Oase', gebiet: { x0: -1500, z0: 2400, x1: 1400, z1: 3500 }, rand: 0, farbe: [205, 228, 236] };

const SCHWARZWALD: Landschaft = { id: 'schwarzwald', name: 'Schwarzwaldschlucht', gebiet: { x0: -3000, z0: -3000, x1: -2000, z1: 3400 }, rand: 0, farbe: [190, 210, 214] };

const TAFELBERGE: Landschaft = { id: 'tafelberge', name: 'Tafelberge', gebiet: { x0: -3000, z0: -3000, x1: 3000, z1: -1400 }, rand: 0, farbe: [200, 222, 214] };

const STURM: Landschaft = { id: 'sandsturm', name: 'Sandsturm', gebiet: { x0: 2500, z0: -3000, x1: 3000, z1: 3400 }, rand: 0, farbe: [222, 190, 130] };

/** Die Landschaft, in der `(x, z)` liegt (nur ihr Gebiet, ohne Mischrand). */
export const landschaftAn = (x: number, z: number): Landschaft | null =>
  // Die Wüste (#2402) beginnt hinter dem Felsrand, auch wenn der Dunst des Regenwalds noch hinüberreicht.
  (x >= WUESTE_WELT.x0 && z >= WUESTE_WELT.z0 && x <= WUESTE_WELT.x1 && z <= WUESTE_WELT.z1 ? landschaftWelt(WUESTE) : undefined) ??
  // Die Bambusberge enden am Neckar, ihr Rechteck reicht weiter.
  (x > ostGrenze(z) - 140 ? STURM : undefined) ??
  (hinterDerWand(x, z) > -110 ? TAFELBERGE : undefined) ??
  (schluchtSeite(x, z) < 130 ? SCHWARZWALD : undefined) ??
  (inOase(x, z) || seeAbstand(x, z) < 0 ? BODENSEE : undefined) ??
  (inAmmerauen(x, z) ? AMMERAUEN : inTuebingen(x, z) ? TUEBINGEN : regenwaldTiefe(x, z) > 0 ? landschaftWelt(REGENWALD) : undefined) ??
  LANDSCHAFTEN.find(({ gebiet: g }) => x >= g.x0 && x <= g.x1 && z >= g.z0 && z <= g.z1) ?? null;

/** Grünlicher Dunst: beginnt am Südrand der Stadt (z = 60) und ist ab z = 140 voll da. */
export const TEST_LANDSCHAFT: Landschaft = {
  id: 'testbiom',
  name: 'Testbiom',
  gebiet: { x0: -160, z0: 100, x1: 160, z1: 260 },
  rand: 80,
  farbe: [150, 190, 140],
  hemi: 0.75,
  sonne: 0.55,
  sicht: 0.25,
};

/** Nebel im fernen Land am Handy: Faktor auf die Sicht, passend zur kürzeren Weite des Geländes (`sicht.ts`). */
const HANDY_NEBEL = 0.5;
const amHandy = (l: Landschaft): Landschaft =>
  [SAVANNE, BAMBUSBERGE, REGENWALD, WUESTE].some((b) => b.landschaft.id === l.id) ? { ...l, sicht: Math.min(HANDY_NEBEL, l.sicht ?? 1) } : l;

/** Die Landschaften zur Adresse (`location.hash`); am Handy sieht man in der Savanne weniger weit. */
export function landschaftenFuer(hash: string, handy = false): readonly Landschaft[] {
  const alle = handy ? LANDSCHAFTEN.map(amHandy) : LANDSCHAFTEN;
  return new URLSearchParams(hash.split('?')[1] ?? '').get('testbiom') === '1' ? [...alle, TEST_LANDSCHAFT] : alle;
}
