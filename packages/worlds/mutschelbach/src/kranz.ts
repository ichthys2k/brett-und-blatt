/*
 * Der Klimakranz um die Stadt: Gebirgsgrate zwischen Heimat und den Ländern und zwischen den Ländern, die Pässe darin, die
 * Wege von der Stadt und die verrauschte Küste. Innerhalb von `HEIM_R` ändert sich nichts. Alles in Weltkoordinaten, rein,
 * ohne three und DOM; über `grund.ts` landet dieses Modul auch im Spieleserver.
 */
import { NEUE_LANDSCHAFT } from './geo/landschaft';
import { albGilt, kantenAbstand } from './geo/trauf';
import { suedAbstand } from './geo/suedkante';
import { richtung, type Richtung } from './geo/kranz';
import { regenwaldTiefe, tuebingenGegend } from './geo/tuebingen';

/* Küste, Grate, Wege und Himmelsrichtungen stehen in `geo/kranz.ts`. */
export { HEIM_R, LAND_WEGE, SATTEL, gratHoehe, landwegDistance, mitKueste, richtung, type Richtung } from './geo/kranz';

function smooth(a: number, b: number, v: number): number {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/** Bodenfarbe und Stärke je Richtung: die Töne der Länder und der Übergänge. */
const TOENE: Readonly<Record<Richtung, { farbe: readonly [number, number, number]; staerke: number }>> = {
  nord: { farbe: [66, 116, 62], staerke: 0.85 },
  nordost: { farbe: [156, 148, 116], staerke: 0.8 },
  ost: { farbe: [234, 196, 124], staerke: 0.95 },
  suedost: { farbe: [196, 182, 108], staerke: 0.85 },
  sued: { farbe: [217, 180, 98], staerke: 0.88 },
  suedwest: { farbe: [104, 160, 108], staerke: 0.7 },
  west: { farbe: [118, 158, 92], staerke: 0.7 },
  nordwest: { farbe: [96, 132, 104], staerke: 0.8 },
};

/** Neue Landschaft: Auf der ganzen Alb bleibt es grün, die Farbe der Länder beginnt an ihren Hängen. */
function neuerRand(x: number, z: number): number {
  const alb = albGilt(x, z) * smooth(-95, -35, kantenAbstand(x, z));
  // Auch die Ufer der Donau sind grün, golden wird es erst ein Stück dahinter.
  const sued = z > Math.abs(x) ? smooth(70, 200, -suedAbstand(x, z)) : 1;
  return Math.min(sued, 1 - alb);
}

/**
 * Tönung des Bodens zwischen Heimat und Küste: Jede Richtung nimmt die Farbe ihres Landes an, mit verrauschten Grenzen.
 * `null` in und um die Heimat.
 */
export function kranzTon(seed: number, x: number, z: number): { farbe: readonly [number, number, number]; staerke: number } | null {
  const r = Math.hypot(x, z);
  // Der Regenwald reicht bis ans Nordufer des Neckars, auch dicht vor der Heimat.
  const regen = smooth(0, 60, regenwaldTiefe(x, z));
  if (regen > 0) return { farbe: TOENE.nord.farbe, staerke: Math.max(regen, smooth(1040, 1350, r)) * TOENE.nord.staerke };
  const tuebingen = tuebingenGegend(x, z);
  // Um Tübingen bleiben die Täler so grün wie die Heimat; nur der Schönbuch hat Waldboden.
  if (tuebingen) return tuebingen === 'schoenbuch' ? { farbe: [106, 152, 84], staerke: 0.75 } : null;
  // Nach Süden bleibt das Albhochland grün; golden wird es erst zur Savanne hin.
  const staerke = smooth(1040, 1350, r) * (NEUE_LANDSCHAFT ? neuerRand(x, z) : z > Math.abs(x) ? smooth(1260, 1720, z) : 1);
  if (staerke <= 0) return null;
  const ton = TOENE[richtung(seed, x, z)];
  return { farbe: ton.farbe, staerke: staerke * ton.staerke };
}
