/** Regalpackung für den Schilderatlas (rein, testbar): Rechtecke von links nach rechts in Reihen, höchste zuerst. */
export interface Rechteck {
  w: number;
  h: number;
}

export interface Platz {
  x: number;
  y: number;
}

/** Packt die Rechtecke in eine Fläche der Breite `breite`; gibt die Plätze (in Eingabereihenfolge) und die benötigte Höhe zurück. */
export function packeRegale(rechtecke: readonly Rechteck[], breite: number, rand = 2): { plaetze: Platz[]; hoehe: number } {
  const reihenfolge = rechtecke.map((r, i) => i).sort((a, b) => rechtecke[b]!.h - rechtecke[a]!.h);
  const plaetze: Platz[] = new Array(rechtecke.length);
  let x = 0;
  let y = 0;
  let reihe = 0;
  for (const i of reihenfolge) {
    const r = rechtecke[i]!;
    if (x + r.w + rand > breite) {
      x = 0;
      y += reihe + rand;
      reihe = 0;
    }
    plaetze[i] = { x, y };
    x += r.w + rand;
    reihe = Math.max(reihe, r.h);
  }
  return { plaetze, hoehe: y + reihe + rand };
}

/** Pixel je Meter eines Schilds: Wegweiser und Ortsschilder gibt es viele, sie sind etwas gröber; sonst der Standard. */
export const schildPpm = (s: { id: string; pfeil?: unknown }): number | undefined => (s.pfeil ? 68 : s.id.startsWith('ortsschild-') ? 64 : undefined);

/** Zellgröße in Pixeln für ein Schild von `breite` × `hoehe` Metern (Pixel je Meter, höchstens `maxBreite`). */
export function zellGroesse(breite: number, hoehe: number, ppm = 80, maxBreite = 640): { w: number; h: number } {
  const f = Math.min(ppm, maxBreite / breite);
  return { w: Math.max(16, Math.round(breite * f)), h: Math.max(16, Math.round(hoehe * f)) };
}
