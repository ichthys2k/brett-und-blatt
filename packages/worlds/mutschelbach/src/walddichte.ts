/* Wie dicht an einem Ort Bäume stehen, für die Lichtstrahlen im Wald. Rein, ohne three und DOM. */

/** Kantenlänge eines Zählfelds in Metern; gezählt wird über das Feld und seine acht Nachbarn. */
const FELD = 16;
/** Bis zu so vielen Bäumen auf 48 m × 48 m ist es kein Wald, ab `DICHT` ganz. */
const LICHT = 6;
const DICHT = 18;

export interface Baeume {
  orte: readonly { x: number; z: number }[];
  /** Wie viele Bäume ein Eintrag vertritt (ausgedünnte Raster). */
  je: number;
}

/** Gibt eine Funktion, die für einen Ort 0 (frei) bis 1 (Wald) liefert. */
export function walddichteAus(gruppen: readonly Baeume[]): (x: number, z: number) => number {
  const felder = new Map<string, number>();
  for (const { orte, je } of gruppen)
    for (const { x, z } of orte) {
      const key = `${Math.floor(x / FELD)},${Math.floor(z / FELD)}`;
      felder.set(key, (felder.get(key) ?? 0) + je);
    }
  return (x, z) => {
    const [i, j] = [Math.floor(x / FELD), Math.floor(z / FELD)];
    let n = 0;
    for (let a = -1; a <= 1; a += 1) for (let b = -1; b <= 1; b += 1) n += felder.get(`${i + a},${j + b}`) ?? 0;
    return Math.min(1, Math.max(0, (n - LICHT) / (DICHT - LICHT)));
  };
}

/** Modelle, die als Baum zählen (Kenney: `tree_tall`, `tree_pineRoundA` …). */
export const istBaum = (model: string): boolean => /^tree/.test(model);
