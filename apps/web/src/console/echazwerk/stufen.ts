/* Detailstufen und Wege der Waren im Echazwerk. Rein, ohne DOM und three. */
import { DX, DY, laneDir } from '@brett-und-blatt/fabrik';
import type { StrangBau } from '@brett-und-blatt/fabrik-gelaende/echazwerk/protokoll';

/** 0 nah (Leisten, einzelne Waren), 1 mittel (fließendes Muster), 2 fern (ein Bild je Stück). */
export type Stufe = 0 | 1 | 2;

/** Ab so vielen Bildpunkten je Feld gilt nah bzw. mittel (Gesamtplan, Abschnitt Zeichnen). */
export const NAH_PX = 36;
export const MITTEL_PX = 12;
/** So viel muss sich die Größe ändern, bevor ein Stück zurückschaltet. */
const TRAEGHEIT = 1.12;

/** Breite eines Felds in Bildpunkten, `abstand` Meter vor der Kamera. */
export const pxJeFeld = (abstand: number, bildhoehe: number, fovGrad: number): number =>
  bildhoehe / (2 * Math.tan((fovGrad * Math.PI) / 360) * Math.max(0.1, abstand));

export function stufeFuer(px: number, bisher: Stufe | null = null): Stufe {
  const nah = bisher === 0 ? NAH_PX / TRAEGHEIT : NAH_PX;
  const mittel = bisher !== null && bisher < 2 ? MITTEL_PX / TRAEGHEIT : MITTEL_PX;
  return px >= nah ? 0 : px >= mittel ? 1 : 2;
}

/**
 * Wie weit die `j`-te Ware von vorn ist, in Feldern ab der Eintrittskante (0) bis zur Austrittskante (Länge des Strangs).
 * Wie `warePosition` im Kern, aber bis zur Kante: So geht die Ware ohne Sprung in den nächsten Strang über. Kurz vor dem
 * Eintritt ist der Wert negativ.
 */
export const wegDerWare = (laenge: number, taktJeFeld: number, j: number, alter: number, seitAustritt: number): number =>
  Math.min(alter / taktJeFeld, laenge - 1 - j + Math.max(0, Math.min(1, seitAustritt / taktJeFeld)));

/** Höhe der Bahn: auf dem Boden und auf der Brücke. */
export const BAHN_Y = 0.12;
export const BRUECKE_Y = 0.62;
/** Auf dieser Strecke vor und hinter der Brücke steigen und sinken die Waren. */
const RAMPE = 0.4;

const spurHoehe = (spur: number | undefined): number => (spur !== undefined && spur & 1 ? BRUECKE_Y : BAHN_Y);

/** Ort auf dem Strang in Feldern der Baufläche (Mitte des ersten Felds = 0,5). `breite` in Feldern. Schreibt `x, y, z` nach `aus`. */
export function punktAufStrang(s: StrangBau, spurWerte: Uint8Array, breite: number, weg: number, aus: [number, number, number]): void {
  const i = Math.max(0, Math.min(s.spuren.length - 1, Math.floor(weg)));
  const teil = weg - i;
  const spur = s.spuren[i]!;
  const feld = spur >> 1;
  const raus = laneDir(spurWerte[spur]!);
  const rein = i > 0 ? laneDir(spurWerte[s.spuren[i - 1]!]!) : s.eintritt;
  // Erste Hälfte aus der Eintrittsrichtung, zweite zur Austrittskante; Kurven laufen als Viertelkreis wie die Bahn.
  let dx = teil - 0.5;
  let dy = 0;
  const seite = kurve(rein, raus);
  if (seite !== 0) {
    const w = Math.max(0, Math.min(1, teil)) * (Math.PI / 2);
    dx = 0.5 - 0.5 * Math.cos(w);
    dy = seite * (0.5 - 0.5 * Math.sin(w));
    if (teil < 0) dy -= seite * teil;
  }
  // (dx, dy) gilt für eine Bahn nach Osten und wird in die Laufrichtung gedreht.
  aus[0] = (feld % breite) + 0.5 + dx * DX[raus]! - dy * DY[raus]!;
  aus[2] = Math.floor(feld / breite) + 0.5 + dx * DY[raus]! + dy * DX[raus]!;
  const hier = spurHoehe(spur);
  const vor = spurHoehe(s.spuren[i - 1] ?? spur);
  const nach = spurHoehe(s.spuren[i + 1] ?? spur);
  let y = hier;
  if (vor > hier && teil < RAMPE) y = vor + (hier - vor) * Math.max(0, teil / RAMPE);
  if (nach > hier && teil > 1 - RAMPE) y = nach + (hier - nach) * Math.max(0, (1 - teil) / RAMPE);
  aus[1] = y;
}

/** Form eines Bahnfelds, das nach Osten führt: 0 gerade, 1 die Ware kommt von Süden, -1 von Norden. */
export function kurve(rein: number, raus: number): -1 | 0 | 1 {
  const d = (raus - rein + 4) & 3;
  return d === 1 ? 1 : d === 3 ? -1 : 0;
}
