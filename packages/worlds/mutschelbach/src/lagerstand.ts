import { UNITS_PER_WARE, inRegion, materialOf, regionIndex, type Column } from '@brett-und-blatt/gelaende';
import type { Pit } from '@brett-und-blatt/werkort';
import type { Erkundung } from './karte/erkundet';
import { VORKOMMEN, lagerPunkte, type Vorkommen } from './vorkommen';

/*
 * Wie viel in einem Lager noch liegt und welche Lager man schon kennt (Masterplan V2, Daten und Regeln; angezeigt wird noch
 * nichts). Beides wird aus vorhandenen Ständen gerechnet, gespeichert wird dafür nichts Neues. Rein, ohne three und DOM.
 */

export interface Lagerstand {
  /** Waren, die sich hier überhaupt holen lassen: Was unter Bauten und Wegen liegt, zählt nicht. */
  voll: number;
  /** Davon noch im Boden, gewachsen oder locker. */
  uebrig: number;
}

/** Rechnet die Reste; `mayChange` ist dieselbe Regel, nach der gegraben wird. */
export class Lagerbuch {
  private readonly voll = new Map<string, number>();

  constructor(private readonly mayChange: (i: number, j: number) => boolean) {}

  /** `pits` sind die Gruben des Werkorts. Gebiete überschneiden sich nie, also zählt jeder Punkt höchstens einmal. */
  stand(v: Vorkommen, pits: readonly Pick<Pit, 'region' | 'ground' | 'columns'>[]): Lagerstand {
    const dug = new Map<string, { column: Column; ground: number }>();
    for (const { region, ground, columns } of pits) {
      const changed = new Map(columns);
      if (changed.size === 0) continue;
      for (const { i, j } of lagerPunkte(v)) {
        if (!inRegion(region, i, j)) continue;
        const index = regionIndex(region, i, j);
        const column = changed.get(index);
        if (column) dug.set(`${i},${j}`, { column, ground: ground.cm[index]! });
      }
    }
    let voll = this.voll.get(v.id);
    if (voll === undefined) {
      voll = 0;
      for (const { i, j, dicke } of lagerPunkte(v)) if (this.mayChange(i, j)) voll += dicke;
      this.voll.set(v.id, voll);
    }
    let fehlt = 0;
    if (dug.size > 0) {
      for (const { i, j, decke, dicke } of lagerPunkte(v)) {
        const hier = dug.get(`${i},${j}`);
        if (!hier || !this.mayChange(i, j)) continue;
        const { column, ground } = hier;
        const fest = Math.min(dicke, Math.max(0, column.firm - (ground - decke - dicke)));
        // Losgerutschtes liegt noch da, und Zurückgeschüttetes auch.
        const locker = column.loose.reduce((n, [stoff, h]) => n + (stoff === v.stoff ? h : 0), 0);
        fehlt += dicke - fest - locker;
      }
    }
    const uebrig = Math.max(0, Math.min(voll, voll - fehlt));
    return { voll: Math.floor(voll / UNITS_PER_WARE), uebrig: Math.floor(uebrig / UNITS_PER_WARE) };
  }
}

export type LagerStufe = 'voll' | 'viel' | 'halb' | 'wenig' | 'leer';

/** Der Rest in Stufen: Kinder lesen am Lager Worte, keine Prozente. */
export function lagerStufe({ voll, uebrig }: Lagerstand): LagerStufe {
  if (uebrig <= 0) return 'leer';
  const anteil = uebrig / voll;
  return anteil > 0.95 ? 'voll' : anteil > 0.6 ? 'viel' : anteil > 0.25 ? 'halb' : 'wenig';
}

export const LAGER_WORTE: Readonly<Record<LagerStufe, string>> = {
  voll: 'noch voll', viel: 'noch viel da', halb: 'etwa halb leer', wenig: 'fast leer', leer: 'leer, nur noch ein kleiner Rest kommt nach',
};

/** „Kalkstein: noch viel da“. */
export const lagerSatz = (v: Vorkommen, stand: Lagerstand): string => `${materialOf(v.stoff).name}: ${LAGER_WORTE[lagerStufe(stand)]}`;

/**
 * Lager, die man schon gefunden hat: Wer nah genug war, um den Boden schimmern zu sehen, hat auf der Karte das Feld ihrer Mitte
 * aufgedeckt. Die Karte merkt sich das ohnehin, nur auf diesem Gerät.
 */
export const bekannteLager = (karte: Pick<Erkundung, 'kennt'>): Vorkommen[] => VORKOMMEN.filter((v) => karte.kennt(v.x, v.z));
