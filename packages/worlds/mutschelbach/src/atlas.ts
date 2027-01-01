/** Regalpackung für den Schilderatlas (rein, testbar): Rechtecke von links nach rechts in Reihen, höchste zuerst. */
export interface Rechteck {
  w: number;
  h: number;
}

export interface Platz {
  x: number;
  y: number;
}

/** Höchste Atlas-Seite in Pixeln: Ältere Tablets nehmen keine größeren Texturen. */
export const ATLAS_MAX_HOEHE = 4096;

/**
 * Packt die Rechtecke in Seiten der Breite `breite`, jede höchstens `maxHoehe` hoch; was nicht mehr passt, beginnt die
 * nächste Seite. Gibt die Plätze (in Eingabereihenfolge, mit Seite) und die benötigte Höhe je Seite zurück.
 */
export function packeSeiten(rechtecke: readonly Rechteck[], breite: number, maxHoehe: number, rand = 2): { plaetze: (Platz & { seite: number })[]; hoehen: number[] } {
  const reihenfolge = rechtecke.map((r, i) => i).sort((a, b) => rechtecke[b]!.h - rechtecke[a]!.h);
  const plaetze: (Platz & { seite: number })[] = new Array(rechtecke.length);
  const hoehen: number[] = [];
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
    // Nach Höhe sortiert: das erste Stück einer Reihe ist ihr höchstes.
    if (x === 0 && y > 0 && y + r.h + rand > maxHoehe) {
      hoehen.push(y);
      y = 0;
    }
    plaetze[i] = { x, y, seite: hoehen.length };
    x += r.w + rand;
    reihe = Math.max(reihe, r.h);
  }
  hoehen.push(y + reihe + rand);
  return { plaetze, hoehen };
}

/** Wie `packeSeiten` auf einer einzigen Seite ohne Höhengrenze. */
export function packeRegale(rechtecke: readonly Rechteck[], breite: number, rand = 2): { plaetze: Platz[]; hoehe: number } {
  const { plaetze, hoehen } = packeSeiten(rechtecke, breite, Infinity, rand);
  return { plaetze: plaetze.map(({ x, y }) => ({ x, y })), hoehe: hoehen[0]! };
}

/** Pixel je Meter eines Schilds: Wegweiser und Ortsschilder gibt es viele, sie sind etwas gröber; sonst der Standard. */
export const schildPpm = (s: { id: string; pfeil?: unknown }): number | undefined => (s.pfeil ? 68 : s.id.startsWith('ortsschild-') ? 64 : undefined);

/** Zellgröße in Pixeln für ein Schild von `breite` × `hoehe` Metern (Pixel je Meter, höchstens `maxBreite`). */
export function zellGroesse(breite: number, hoehe: number, ppm = 80, maxBreite = 640): { w: number; h: number } {
  const f = Math.min(ppm, maxBreite / breite);
  return { w: Math.max(16, Math.round(breite * f)), h: Math.max(16, Math.round(hoehe * f)) };
}
