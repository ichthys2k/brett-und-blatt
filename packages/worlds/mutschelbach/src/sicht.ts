/*
 * Sichtweiten fürs Handy (#2116): Die bepflanzte Stadt hat mehrere tausend Streu- und Waldteile. Am Handy sind Gras und
 * Blumen nur in der Nähe zu sehen, und in der Ferne steht nur jeder dritte Baum. Häuser, Mauern und alles übrige bleiben.
 * Am Rechner bleibt alles wie bisher. Rein, ohne DOM.
 */

/** Sichtweiten (m) und Zellgrößen der drei zusätzlichen Schichten am Handy. */
export const HANDY_SICHT = { klein: 45, zelleKlein: 32, baum: 70, zelleBaum: 48, zelleBaumFern: 160 } as const;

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
