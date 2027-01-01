/*
 * „Drei Ansichten“ (`?ansichten=1`, Mathe 6): ein Feld von 3 × 3 Blöcken, drei vorgegebene Ansichten, und die Welt prüft,
 * ob das Gebaute dazu passt. Reine Logik; nichts davon wird gespeichert.
 */

export const ANSICHTEN_SEITE = 3;
export const ANSICHTEN_HOEHE = 3;

export interface Feld {
  /** Vordere linke Ecke, auf Höhe der untersten Blockschicht. */
  origin: readonly [number, number, number];
  /** Von vorne nach hinten (nur x/z, eine der vier Himmelsrichtungen). */
  vor: readonly [number, number];
}

/** Feld zwei Blöcke vor der Figur; `vorne` ist die Seite, auf der sie steht. */
export function feldVor(pos: readonly [number, number, number], blick: readonly [number, number]): Feld {
  const [x, z] = blick;
  const vor: [number, number] = Math.abs(x) > Math.abs(z) ? [Math.sign(x), 0] : [0, Math.sign(z) || -1];
  const rechts = [-vor[1], vor[0]] as const;
  return {
    origin: [Math.floor(pos[0]) + vor[0] * 2 - rechts[0], Math.floor(pos[1] + 0.01), Math.floor(pos[2]) + vor[1] * 2 - rechts[1]],
    vor,
  };
}

/** Weltblock zu den Feldkoordinaten: `u` nach rechts, `h` nach oben, `d` nach hinten. */
export function feldBlock({ origin, vor }: Feld, u: number, h: number, d: number): [number, number, number] {
  return [origin[0] - vor[1] * u + vor[0] * d, origin[1] + h, origin[2] + vor[0] * u + vor[1] * d];
}

const seite = [0, 1, 2] as const;

/** Der Platz ist frei (auch eine Schicht darüber) und hat festen Boden. */
export function feldFrei(feld: Feld, fest: (x: number, y: number, z: number) => boolean): boolean {
  return seite.every((u) => seite.every((d) => fest(...feldBlock(feld, u, -1, d)) && [0, 1, 2, 3].every((h) => !fest(...feldBlock(feld, u, h, d)))));
}

/** Der nächste ebene, freie Platz vor der Figur (auch ein paar Blöcke weiter, seitlich, eine Stufe höher oder tiefer). */
export function feldSuchen(pos: readonly [number, number, number], blick: readonly [number, number], fest: (x: number, y: number, z: number) => boolean): Feld | null {
  const basis = feldVor(pos, blick);
  const [vx, vz] = basis.vor;
  for (const weit of [0, 1, 2, 3, 4])
    for (const quer of [0, -1, 1, -2, 2, -3, 3])
      for (const hoch of [0, -1, 1]) {
        const feld: Feld = { vor: basis.vor, origin: [basis.origin[0] + vx * weit - vz * quer, basis.origin[1] + hoch, basis.origin[2] + vz * weit + vx * quer] };
        if (feldFrei(feld, fest)) return feld;
      }
  return null;
}

export interface Ansichten {
  /** Zeilen von oben nach unten. */
  vorne: boolean[][];
  /** Links im Bild ist vorne. */
  rechts: boolean[][];
  /** Zeilen von hinten nach vorne. */
  oben: boolean[][];
}

export function ansichtenVon(belegt: (u: number, h: number, d: number) => boolean): Ansichten {
  const zeilen = [2, 1, 0] as const;
  return {
    vorne: zeilen.map((h) => seite.map((u) => seite.some((d) => belegt(u, h, d)))),
    rechts: zeilen.map((h) => seite.map((d) => seite.some((u) => belegt(u, h, d)))),
    oben: zeilen.map((d) => seite.map((u) => [0, 1, 2].some((h) => belegt(u, h, d)))),
  };
}

export const gleicheAnsicht = (a: boolean[][], b: boolean[][]): boolean => a.every((row, r) => row.every((v, c) => v === b[r]![c]));

/** Eine neue Aufgabe: vier bis sechs Türme verschiedener Höhe (`hoehen[d][u]`). */
export function neueHoehen(random: () => number): number[][] {
  for (;;) {
    const h = seite.map(() => seite.map(() => (random() < 0.5 ? 1 + Math.floor(random() * ANSICHTEN_HOEHE) : 0)));
    const tuerme = h.flat().filter((v) => v > 0);
    if (tuerme.length >= 4 && tuerme.length <= 6 && new Set(tuerme).size >= 2) return h;
  }
}

export const ansichtenDerHoehen = (hoehen: number[][]): Ansichten => ansichtenVon((u, h, d) => hoehen[d]![u]! > h);

/** `?ansichten=1`: die Aufgabe ist an, gebaut wird im Baukasten (alle Blöcke, ohne Sammeln). */
export const ansichtenAn = (location: { search: string; hash: string }): boolean => [location.search, location.hash].some((s) => /[?&]ansichten=1(&|$)/.test(s));
