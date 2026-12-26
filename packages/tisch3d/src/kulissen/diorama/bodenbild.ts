/*
 * Farbkarte des Kulissenbodens: Wiese, Wege, Äcker und Höfe je Bildpunkt statt je Eckpunkt des Geländenetzes, damit die
 * Grenzen scharf bleiben. Rein (ohne three und DOM); außerhalb der Karte gelten die Farben der Eckpunkte.
 */
import { bodenArt, type KulisseDoc } from './doc';

/** Halbe Kantenlänge (Weltmeter) der Karte um das Brett; weiter draußen verschluckt der Dunst die Grenzen ohnehin. */
export const KARTE_HALB = 48;

/** Glattes Wertrauschen (0 … 1) auf einem Einheitsraster, überall gleich für gleiche Stellen. */
function rauschen(x: number, z: number): number {
  const x0 = Math.floor(x);
  const z0 = Math.floor(z);
  const fx = x - x0;
  const fz = z - z0;
  const wert = (i: number, j: number) => {
    let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
  };
  const u = fx * fx * (3 - 2 * fx);
  const v = fz * fz * (3 - 2 * fz);
  const a = wert(x0, z0) + (wert(x0 + 1, z0) - wert(x0, z0)) * u;
  const b = wert(x0, z0 + 1) + (wert(x0 + 1, z0 + 1) - wert(x0, z0 + 1)) * u;
  return a + (b - a) * v;
}

/**
 * RGBA-Bild (sRGB) mit `seite` × `seite` Punkten; Zeile 0 liegt bei z = −`KARTE_HALB`. Die Grenzen sind leicht
 * ausgefranst, dazu kommen dezente Flecken (sichtbar auch dort, wo die Kachel mit Halmen und Körnern fehlt).
 */
export function bodenBild(doc: KulisseDoc, seite: number): Uint8Array {
  const farben = Object.fromEntries(
    Object.entries(doc.gelaende.farben).map(([art, hex]) => [art, [1, 3, 5].map((o) => parseInt(hex.slice(o, o + 2), 16))]),
  ) as Record<string, number[]>;
  const out = new Uint8Array(seite * seite * 4);
  const schritt = (KARTE_HALB * 2) / seite;
  for (let j = 0; j < seite; j += 1) {
    const z = -KARTE_HALB + (j + 0.5) * schritt;
    for (let i = 0; i < seite; i += 1) {
      const x = -KARTE_HALB + (i + 0.5) * schritt;
      // Zwei Stufen Verzerrung: große Buchten und kleine Fransen.
      const dx = (rauschen(x * 0.55, z * 0.55) - 0.5) * 1.3 + (rauschen(x * 2.3 + 31, z * 2.3) - 0.5) * 0.45;
      const dz = (rauschen(x * 0.55 + 57, z * 0.55) - 0.5) * 1.3 + (rauschen(x * 2.3, z * 2.3 + 77) - 0.5) * 0.45;
      const f = farben[bodenArt(doc, x + dx, z + dz)]!;
      const k = 1 + (rauschen(x * 0.3 + 11, z * 0.3 + 5) - 0.5) * 0.1 + (rauschen(x * 1.7, z * 1.7) - 0.5) * 0.08;
      const o = (j * seite + i) * 4;
      out[o] = Math.min(255, Math.round(f[0]! * k));
      out[o + 1] = Math.min(255, Math.round(f[1]! * k));
      out[o + 2] = Math.min(255, Math.round(f[2]! * k));
      out[o + 3] = 255;
    }
  }
  return out;
}
