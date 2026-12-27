/*
 * Sichtweiten fürs Handy (#2116): Die bepflanzte Stadt hat mehrere tausend Streu- und Waldteile. Am Handy sind Gras und
 * Blumen nur in der Nähe zu sehen, und in der Ferne steht nur jeder dritte Baum. Häuser, Mauern und alles übrige bleiben.
 * Am Rechner bleibt alles wie bisher. Rein, ohne DOM.
 */
import { ORTSCHAFTEN } from './ortschaften';

/** Sichtweiten (m) und Zellgrößen der drei zusätzlichen Schichten am Handy. */
export const HANDY_SICHT = { klein: 45, zelleKlein: 32, baum: 70, zelleBaum: 48, zelleBaumFern: 160 } as const;

/** Häuser der Kleinstädte und Dörfer: Zellgröße und Sichtweite am Handy (m); dahinter sind sie ausgeblendet. */
export const ORTS_ZELLE = 96;
export const ORTS_SICHT_HANDY = 220;

/** Gehört das Teil zu einem Ort rund um die Stadt (`<ort>-…`)? */
export const istOrtsTeil = (from: string): boolean => ORTSCHAFTEN.some((o) => from.startsWith(`${o.id}-`));

/**
 * Sichtweiten (m) im fernen Land (#2257) am Handy: Bäume und Felsen, Gras, und das Gelände, sobald man unten in der Savanne
 * ist (vom Pass aus bleibt der weite Blick). Der Nebel zieht mit (`landschaften.ts`).
 */
export const HANDY_FERN = { gross: 220, klein: 55, zelleKlein: 64, gelaende: 480, abZ: 1960 } as const;

/**
 * Im Becken des Regenwalds (#2392) reicht das Gelände am Rechner kürzer: Die Hänge ringsum verdecken alles dahinter, und
 * der Dunst schließt vorher.
 */
export const REGEN_GELAENDE = 448;

const DICHT = /^(crops_bamboo|plant_flat|plant_bushLarge|plant_bushDetailed|grass_leafsLarge)/;

/**
 * Am Handy steht im fernen Land nur jeder zweite Bambus (#2385) und nur jede zweite Unterwuchs-Pflanze des Regenwalds
 * (#2392); sie haben keinen festen Kern, also gibt es nichts Unsichtbares.
 */
export const duennerBambus = <T extends { model: string }>(teile: readonly T[]): T[] => {
  let n = 0;
  return teile.filter((t) => !DICHT.test(t.model) || n++ % 2 === 0);
};

const KLEIN = /^(grass|flower)/;
const BAUM = /^tree/;

export interface HandyTeile<T> {
  /** Alles Übrige, in den üblichen Sichtweiten. */
  rest: T[];
  /** Gras und Blumen aus Gebieten: nur nah. */
  klein: T[];
  /** Zwei von drei Bäumen: bis mittlere Entfernung. */
  baumNah: T[];
  /** Jeder dritte Baum: so weit wie bisher. */
  baumFern: T[];
}

export function handyTeile<T extends { from: string; model: string }>(teile: readonly T[]): HandyTeile<T> {
  const out: HandyTeile<T> = { rest: [], klein: [], baumNah: [], baumFern: [] };
  let baum = 0;
  for (const t of teile) {
    const gepflanzt = t.from === 'streu' || t.from === 'wald' || t.from === 'biom';
    if (gepflanzt && KLEIN.test(t.model)) out.klein.push(t);
    else if (gepflanzt && BAUM.test(t.model)) (baum++ % 3 === 0 ? out.baumFern : out.baumNah).push(t);
    else out.rest.push(t);
  }
  return out;
}
