import { CELL_M, UNITS_PER_WARE, type Cm, type FirmBand, type MaterialId } from '@brett-und-blatt/gelaende';
import { inHochalb } from './geo/hochalb';
import { NEUE_LANDSCHAFT } from './geo/landschaft';
import { wuestenAnteil } from './wuestenBoden';
import { seedNumber, valueNoise } from './rng';
import { WELT_SEED } from './spec';

/*
 * Vorkommen der Welt (Masterplan V1b, nach dem Vorbild von Captain of Industry): kleine Lager nah an der Stadt, mittlere
 * verstreut, große weit weg. Ein Lager ist eine Linse dicht unter dem Oberboden, in der Mitte am dicksten; alles daraus ist
 * Formel, gespeichert wird nichts. Dazu zwei Gegenden ohne Ende: Die Hochalb ist ganz aus Erz, die Wüste ganz aus Quarzsand.
 * Jede Änderung hier erhöht `HOME_STRATA.version`. Rein, ohne three und DOM.
 */

export type VorkommenStufe = 'start' | 'mittel' | 'gross';

export interface Vorkommen {
  id: string;
  stoff: MaterialId;
  stufe: VorkommenStufe;
  /** Mitte (Meter). */
  x: number;
  z: number;
  /** Menge in Waren; Startwerte, V4 misst sie ein. */
  menge: number;
  /** Dicke in der Mitte (Zentimeter). */
  dicke: Cm;
}

const lager = (id: string, stoff: MaterialId, stufe: VorkommenStufe, x: number, z: number, menge: number, dicke: Cm): Vorkommen => ({ id, stoff, stufe, x, z, menge, dicke });

/** Plätze nach der Karte des Konzepts, verschoben auf freien und möglichst trockenen Grund (`test/vorkommen.test.ts`). */
export const VORKOMMEN: readonly Vorkommen[] = [
  lager('kalk-start', 4, 'start', 218, -44, 14_400, 540),
  lager('lehm-start', 2, 'start', 132, -168, 5_000, 180),
  lager('sand-start', 3, 'start', -56, 226, 4_600, 230),
  lager('erz-start', 6, 'start', 494, 226, 3_000, 250),
  lager('kalk-west', 4, 'mittel', -612, 836, 30_000, 400),
  lager('kalk-ost', 4, 'mittel', 670, 340, 30_000, 400),
  lager('lehm-west', 2, 'mittel', -510, -400, 15_000, 300),
  lager('lehm-ost', 2, 'mittel', 472, -370, 15_000, 300),
  lager('sand-west', 3, 'mittel', -568, -636, 10_000, 200),
  lager('sand-ost', 3, 'mittel', 746, -696, 10_000, 200),
  lager('erz-ost', 6, 'mittel', 896, 780, 12_000, 300),
  lager('erz-sued', 6, 'mittel', 88, 1134, 12_000, 300),
  lager('schiefer-west', 5, 'mittel', -350, 44, 5_000, 300),
  lager('salz-west', 9, 'mittel', -384, 584, 2_000, 250),
  lager('kupfer-west', 8, 'mittel', -824, 322, 800, 250),
  lager('lehm-gross', 2, 'gross', 486, -736, 60_000, 500),
  lager('sand-gross', 3, 'gross', -1022, -500, 40_000, 300),
  lager('salz-gross', 9, 'gross', 948, 2046, 10_000, 300),
  lager('kupfer-gross', 8, 'gross', -1600, -86, 20_000, 400),
];

/** Halbmesser (Meter), bei dem die Linse genau ihre Menge fasst: die Hälfte aus Fläche × Dicke. */
export const vorkommenRadius = ({ menge, dicke }: Pick<Vorkommen, 'menge' | 'dicke'>): number => CELL_M * Math.sqrt((2 * menge * UNITS_PER_WARE) / (Math.PI * dicke));

const SEED = seedNumber(WELT_SEED);
/** So weit wellt sich der Rand, als Anteil des Halbmessers. */
const WELLE = 0.16;
const RADIEN = VORKOMMEN.map(vorkommenRadius);

/** So viel Boden liegt über einem Lager: Man stößt schon beim ersten Graben darauf. */
const DECKE: Cm = 40;
/** Dünnere Ränder zählen nicht. */
const MINDEST: Cm = 15;

/** Das Lager unter `(x, z)` und seine Dicke dort. */
function lagerAn(x: number, z: number): { lager: Vorkommen; dicke: Cm } | null {
  for (let n = 0; n < VORKOMMEN.length; n += 1) {
    const v = VORKOMMEN[n]!;
    const r = RADIEN[n]!;
    const d = Math.hypot(x - v.x, z - v.z);
    if (d > r * (1 + WELLE)) continue;
    const t = d / (r * (1 + (valueNoise(SEED + 861, x, z, r * 0.7) - 0.5) * 2 * WELLE));
    const dicke = Math.round(v.dicke * (1 - t * t));
    return dicke >= MINDEST ? { lager: v, dicke } : null;
  }
  return null;
}

export interface Bodenschatz {
  stoff: MaterialId;
  /** Wie viel davon hier liegt, 0 bis 1: in der Mitte eines Lagers 1, zum Rand hin weniger. Für die Färbung des Bodens. */
  anteil: number;
  /** Boden darüber (Zentimeter). */
  decke: Cm;
  /** Das Lager; fehlt in den Gegenden ohne Ende (Hochalb, Wüste). */
  vorkommen?: Vorkommen;
}

/** Die Rasterpunkte eines Lagers mit seiner Dicke dort; `decke` Zentimeter Boden liegen darüber. */
export function* lagerPunkte(v: Vorkommen): Generator<{ i: number; j: number; decke: Cm; dicke: Cm }> {
  const r = vorkommenRadius(v) * (1 + WELLE);
  for (let i = Math.ceil((v.x - r) / CELL_M); i <= (v.x + r) / CELL_M; i += 1) {
    for (let j = Math.ceil((v.z - r) / CELL_M); j <= (v.z + r) / CELL_M; j += 1) {
      const hier = lagerAn(i * CELL_M, j * CELL_M);
      if (hier?.lager === v) yield { i, j, decke: DECKE, dicke: hier.dicke };
    }
  }
}

/** Welcher Rohstoff unter `(x, z)` verborgen liegt; `null`, wo nur das gewöhnliche Gestein ansteht. */
export function bodenschatzAn(x: number, z: number): Bodenschatz | null {
  if (!NEUE_LANDSCHAFT) return null;
  const hier = lagerAn(x, z);
  if (hier) return { stoff: hier.lager.stoff, anteil: hier.dicke / hier.lager.dicke, decke: DECKE, vorkommen: hier.lager };
  if (inHochalb(SEED, x, z)) return { stoff: 6, anteil: 1, decke: 140 };
  if (inWueste(x, z)) return { stoff: 7, anteil: 1, decke: 0 };
  return null;
}

/** Wo der Boden überwiegend Wüstensand zeigt. */
export const inWueste = (x: number, z: number): boolean => wuestenAnteil(x, z) > 0.5;

/** Legt das Lager an diesem Rasterpunkt über das gewöhnliche Gestein. */
export function mitVorkommen(i: number, j: number, ground: Cm, below: readonly FirmBand[]): readonly FirmBand[] {
  const hier = lagerAn(i * CELL_M, j * CELL_M);
  if (!hier) return below;
  const bottom = ground - DECKE - hier.dicke;
  return [{ material: 1, bottom: ground - DECKE }, { material: hier.lager.stoff, bottom }, ...below.filter((b) => b.bottom < bottom)];
}

/** Hochalb: ganz aus Erz. */
export const inErzalb = (x: number, z: number): boolean => inHochalb(SEED, x, z);
