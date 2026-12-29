import { MATERIAL_COLORS } from '@brett-und-blatt/graben';
import { CELL_M, TILE_CELLS, UNITS_PER_WARE, inRegion, materialOf, regionIndex, type Column } from '@brett-und-blatt/gelaende';
import type { Pit } from '@brett-und-blatt/werkort';
import type { Erkundung } from './karte/erkundet';
import type { KartenEintrag } from './karte/namen';
import { VORKOMMEN, bodenschatzAn, lagerPunkte, vorkommenRadius, type Vorkommen } from './vorkommen';

/*
 * Wie viel in einem Lager noch liegt und welche Lager man schon kennt (Masterplan V2; angezeigt über `ui/useLager.ts`).
 * Beides wird aus vorhandenen Ständen gerechnet, gespeichert wird dafür nichts Neues. Rein, ohne three und DOM.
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
  voll: 'noch voll', viel: 'noch viel da', halb: 'etwa halb leer', wenig: 'fast leer', leer: 'leer',
};

/** „Kalkstein: noch viel da“. */
export const lagerSatz = (v: Vorkommen, stufe: LagerStufe): string => `${materialOf(v.stoff).name}: ${LAGER_WORTE[stufe]}`;

/**
 * Lager, die man schon gefunden hat: Wer nah genug war, um den Boden schimmern zu sehen, hat auf der Karte das Feld ihrer Mitte
 * aufgedeckt. Die Karte merkt sich das ohnehin, nur auf diesem Gerät.
 */
export const bekannteLager = (karte: Pick<Erkundung, 'kennt'>): Vorkommen[] => VORKOMMEN.filter((v) => karte.kennt(v.x, v.z));

/** Das Lager, auf dem man steht; am dünnen Rand und in den Gegenden ohne Ende keines. */
export const lagerUnter = (x: number, z: number): Vorkommen | null => bodenschatzAn(x, z)?.vorkommen ?? null;

/** Gruben ändern nur Lager in ihrer Nähe; alle übrigen sind voll, ohne dass man sie nachrechnet. */
export function lagerStufen(buch: Lagerbuch, pits: Parameters<Lagerbuch['stand']>[1]): Map<string, LagerStufe> {
  const stufen = new Map<string, LagerStufe>();
  const gegraben = pits.filter((p) => p.columns.length > 0);
  const kachel = CELL_M * TILE_CELLS;
  for (const v of VORKOMMEN) {
    // Etwas mehr als der Halbmesser: Der Rand wellt sich.
    const r = vorkommenRadius(v) * 1.2;
    const nah = gegraben.filter(({ region: { tx, tz, tw, th } }) => v.x + r >= tx * kachel && v.x - r <= (tx + tw) * kachel && v.z + r >= tz * kachel && v.z - r <= (tz + th) * kachel);
    if (nah.length === 0) continue;
    const stufe = lagerStufe(buch.stand(v, nah));
    if (stufe !== 'voll') stufen.set(v.id, stufe);
  }
  return stufen;
}

const FARBE_LEER = '#6b6b6b';
/** Auf dem weißen Zeichen wären die hellen Stoffe kaum zu sehen. */
const DUNKLER: Readonly<Record<string, string>> = { 'river-sand': '#b0842f', limestone: '#8d8462', 'quartz-sand': '#b8963f', salt: '#a8838f' };

/** Alle Lager als Zeichen für die Karte; wie bei jedem Ort zeigt sie nur, was erkundet ist. */
export const lagerEintraege = (stufen: ReadonlyMap<string, LagerStufe>): KartenEintrag[] =>
  VORKOMMEN.map((v) => {
    const { key, name } = materialOf(v.stoff);
    const stufe = stufen.get(v.id) ?? 'voll';
    return { id: `lager-${v.id}`, name, zusatz: LAGER_WORTE[stufe], x: v.x, z: v.z, von: 0, bis: 6, rang: 3, art: 'ort', zeichen: 'lager', farbe: stufe === 'leer' ? FARBE_LEER : (DUNKLER[key] ?? MATERIAL_COLORS[key]!) };
  });
