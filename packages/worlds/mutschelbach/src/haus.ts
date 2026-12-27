import { platte, satteldach, type Bau, type Seite } from './bau';
import { CELL } from './spec';

/*
 * Fachwerkhaus aus Fantasy-Town-Teilen (Feinschliff der Stadt, #2161): verputztes Erdgeschoss, vorkragendes Obergeschoss in Holz,
 * Satteldach, Schornstein, Tür und Fensterläden zur Straße. Dient der Brettgasse, dem Forschungslabor und den Läden; die Häuser
 * der Wohnviertel erzeugt weiter `baueHaeuser`. Rein, ohne three und DOM.
 */

const TOWN = 'fantasy-town-kit';

export interface HausSpec {
  cx: number;
  cz: number;
  /** Breite (x) und Tiefe (z) des Erdgeschosses in Metern. */
  w: number;
  d: number;
  /** Seite mit der Tür (Blickrichtung des Hauses). */
  front: Seite;
  etagen?: 1 | 2;
  /** Dachhöhe in Metern. */
  dachH?: number;
  schornstein?: boolean;
  /** Herkunft der Teile (`Bau.from`); sonst bleibt der Wert des Aufrufers. */
  from?: string;
  /** Verschiebung der Tür entlang der Fassade in Metern (Mitte = 0). */
  tuerVersatz?: number;
  /** Schlichte Fenster statt Läden: ein Drittel der Dreiecke (Dörfer in der Ferne). */
  schlicht?: boolean;
}

/** Baut das Haus und gibt die Mitte der Tür vor dem Haus (etwa 1 m davor) zurück. */
export function fachwerkhaus(b: Bau, s: HausSpec): [number, number] {
  if (s.from) b.from = s.from;
  const etagen = s.etagen ?? 2;
  const hUnten = etagen === 2 ? 3 : 3.6;
  b.put(TOWN, 'wall-block', [s.cx, 0, s.cz], 0, [s.w, hUnten, s.d], true);
  let dachY = hUnten;
  let ow = s.w;
  let od = s.d;
  if (etagen === 2) {
    ow = s.w + 0.5;
    od = s.d + 0.5;
    b.put(TOWN, 'wall-wood-block', [s.cx, hUnten, s.cz], 0, [ow, 3, od]);
    dachY = hUnten + 3;
  }
  satteldach(b, TOWN, 'roof-high', s.cx - ow / 2 - 0.1, s.cz - od / 2 - 0.1, s.cx + ow / 2 + 0.1, s.cz + od / 2 + 0.1, dachY, s.dachH ?? 2.6);
  if (s.schornstein !== false) b.put(TOWN, 'chimney', [s.cx + s.w * 0.28, dachY + 0.7, s.cz - s.d * 0.18], 0, CELL * 0.9);
  for (const seite of ['n', 's', 'o', 'w'] as const) {
    const waagrecht = seite === 'n' || seite === 's';
    const laenge = waagrecht ? s.w : s.d;
    const mitteLaenge = waagrecht ? s.cx : s.cz;
    const kante = seite === 'o' ? s.cx + s.w / 2 : seite === 'w' ? s.cx - s.w / 2 : seite === 'n' ? s.cz - s.d / 2 : s.cz + s.d / 2;
    const aussen = seite === 'o' || seite === 's' ? 1 : -1;
    const n = Math.max(1, Math.round(laenge / CELL));
    for (let k = 0; k < n; k += 1) {
      const m = mitteLaenge - laenge / 2 + ((k + 0.5) * laenge) / n;
      const tuer = seite === s.front && k === Math.floor(n / 2);
      platte(b, tuer ? 'wall-doorway-round' : s.schlicht ? 'wall-window-small' : 'wall-window-shutters', seite, kante, tuer ? m + (s.tuerVersatz ?? 0) : m, laenge / n, 0, 3);
      if (etagen === 2) {
        const fachwerk = n >= 3 && k % 2 === 1;
        platte(b, fachwerk ? 'wall-wood-detail-cross' : s.schlicht ? 'wall-wood-window-small' : 'wall-wood-window-shutters', seite, kante + aussen * 0.25, m, laenge / n, 3, 3);
      }
    }
  }
  const vorn = { n: [0, -1], s: [0, 1], o: [1, 0], w: [-1, 0] }[s.front];
  const halb = (s.front === 'n' || s.front === 's' ? s.d : s.w) / 2;
  return [s.cx + vorn[0]! * (halb + 1.2) + (vorn[0] === 0 ? (s.tuerVersatz ?? 0) : 0), s.cz + vorn[1]! * (halb + 1.2) + (vorn[1] === 0 ? (s.tuerVersatz ?? 0) : 0)];
}
