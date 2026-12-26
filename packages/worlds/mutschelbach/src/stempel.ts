/*
 * Stempelrundgang (#2426): In jedem Land steht eine Stempelstelle, „Benutzen“ gibt den Stempel. Gemerkt wird nur auf diesem
 * Gerät im Sammelbuch (`brett-und-blatt:sammelbuch`, nur Kennungen); keine Rangliste, keine Zeit, nichts geht an Server
 * oder Pass. Die Stellen sind reine Zierde ohne Körper und weichen wie die Greifenhorste Gebautem aus. Rein, ohne three,
 * React und DOM.
 */
import type { CollectionData } from '@brett-und-blatt/hud/light';
import { standHoehe } from './bruecke';
import { amBerg } from './geografie';
import { platzFrei } from './greifen';
import { LAGEN, toWelt, type LandId } from './lage';
import { stempelBild } from './stempelBilder';
import type { Welt } from './welt';

type Punkt = readonly [number, number];

export const STEMPEL_WELT = 'mutschelbach';
export const STEMPEL_ABSCHNITT = 'stempel';

export interface StempelLand {
  id: string;
  name: string;
  farbe: string;
  /** Wo man sucht (Sammelbuch, solange der Stempel fehlt). */
  hinweis: string;
  /** Plätze in Wunschreihenfolge: Ist einer verbaut, gilt der nächste. */
  plaetze: readonly Punkt[];
}

/** Plätze in den Koordinaten eines Landes (`lage.ts`), in die Welt gestellt. */
const ort = (land: LandId, plaetze: readonly Punkt[]): Punkt[] => plaetze.map(([x, z]) => toWelt(LAGEN[land], x, z));

export const STEMPEL_LAENDER: readonly StempelLand[] = [
  { id: 'echaz-auen', name: 'Echaz-Auen', farbe: '#4fa8d6', hinweis: 'Such beim Greifenhorst Echaz-Auen', plaetze: [[22, 230.5], [21, 234.5], [14, 238.5]] },
  { id: 'buchenwald', name: 'Buchenwald', farbe: '#2f7d46', hinweis: 'Such beim Greifenhorst Buchenwald', plaetze: [[-214, -165], [-215, -161], [-218, -158]] },
  { id: 'sonnensteine', name: 'Sonnensteine', farbe: '#d9822b', hinweis: 'Such beim Greifenhorst Sonnensteine', plaetze: [[-211.5, 144.5], [-224.5, 137], [-222.5, 133.5]] },
  { id: 'streuobstwiese', name: 'Streuobstwiese', farbe: '#8fbf3f', hinweis: 'Such beim Greifenhorst Streuobstwiese', plaetze: [[128.5, 99], [124.5, 100], [120.5, 99]] },
  { id: 'achalm', name: 'Achalm', farbe: '#8a6fb3', hinweis: 'Such beim Greifenhorst Achalm', plaetze: [amBerg(-37, -136), amBerg(-38, -140), amBerg(-37, -144)] },
  { id: 'savanne', name: 'Savanne', farbe: '#d9b462', hinweis: 'Such beim Greifenhorst Savanne', plaetze: ort('savanne', [[-158, 2124], [-159, 2128], [-162, 2131]]) },
  { id: 'bambusberge', name: 'Bambusberge', farbe: '#8fbc72', hinweis: 'Such beim Greifenhorst Bambusberge', plaetze: ort('bambus', [[-842, 2430], [-843, 2434], [-846, 2437]]) },
  { id: 'regenwald', name: 'Regenwald', farbe: '#4f8f52', hinweis: 'Such beim Greifenhorst Regenwald', plaetze: ort('regen', [[540, 2405], [525, 2409], [524, 2405]]) },
  { id: 'wueste', name: 'Wüste', farbe: '#e09a55', hinweis: 'Such beim Greifenhorst Wüste', plaetze: ort('wueste', [[1447, 2511], [1446, 2515], [1443, 2518]]) },
];

/** So nah muss man stehen. */
export const STEMPEL_REICHWEITE = 2.6;
const FREI = 1.6;

export interface Stempelstelle {
  id: string;
  name: string;
  x: number;
  y: number;
  z: number;
}

/** Nicht dort, wo die Baustelle Tiere, Wirkungen oder Auftragsziele gesetzt hat. */
function unbesetzt(welt: Welt, x: number, z: number): boolean {
  const nah = (p: readonly number[]) => Math.hypot(p[0]! - x, p[2]! - z) < 4;
  return !(welt.wesen ?? []).some((w) => nah(w.p)) && !(welt.wirkungen ?? []).some((w) => nah(w.p)) && !(welt.auftraege ?? []).some((q) => q.s.some(nah));
}

/** Die Stellen, die gerade stehen: Ist jeder Platz eines Landes verbaut, fehlt dort die Stelle. */
export function stempelStellen(welt: Welt): Stempelstelle[] {
  return STEMPEL_LAENDER.flatMap((l) => {
    const p = l.plaetze.find(([x, z]) => platzFrei(welt, x, z, FREI) && unbesetzt(welt, x, z));
    return p ? [{ id: l.id, name: l.name, x: p[0], y: standHoehe(welt.relief, p[0], p[1]), z: p[1] }] : [];
  });
}

export function stempelAn(stellen: readonly Stempelstelle[], x: number, z: number): Stempelstelle | null {
  return stellen.find((s) => Math.hypot(s.x - x, s.z - z) <= STEMPEL_REICHWEITE) ?? null;
}

/** Wie viele Länder schon gestempelt sind (fremde Kennungen zählen nicht). */
export const stempelZahl = (gesammelt: ReadonlySet<string>): number => STEMPEL_LAENDER.filter((l) => gesammelt.has(l.id)).length;
export const alleStempel = (gesammelt: ReadonlySet<string>): boolean => stempelZahl(gesammelt) === STEMPEL_LAENDER.length;

export function stempelBuch(gesammelt: ReadonlySet<string>): CollectionData {
  return {
    title: 'Stempelbuch',
    sections: [
      {
        id: STEMPEL_ABSCHNITT,
        title: 'Stempel aus den Ländern',
        noun: 'Stempel',
        entries: STEMPEL_LAENDER.map((l) => ({
          id: l.id,
          name: l.name,
          found: gesammelt.has(l.id),
          icon: gesammelt.has(l.id) ? { kind: 'image' as const, src: stempelBild(l.id, l.farbe) ?? '', color: l.farbe } : null,
          text: gesammelt.has(l.id) ? 'Gestempelt' : l.hinweis,
        })),
      },
    ],
  };
}
