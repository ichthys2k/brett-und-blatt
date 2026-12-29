/**
 * Halde auf einer markierten Fläche: wie viel darauf passt und in welcher Reihenfolge geschüttet wird. Rein, nur ganze Zahlen.
 *
 * Die Fläche ist `wide` × `high` Rasterschritte zu 2 m groß, hat also `(wide + 1)` × `(high + 1)` Punkte. Ihre Randpunkte bleiben
 * auf dem Boden, nach innen steigt die Halde um höchstens `HEAP_STEP` je Punkt (Erde rutscht erst über 125 cm). Geschüttet wird
 * lagenweise: Jede Zwischenform hält dieselbe Böschung ein, rutscht auf ebenem Grund also nie.
 * Gerechnet ist für ebenen Grund; am Hang gilt die Menge nicht.
 */
import { toWares, UNITS_PER_WARE, type Cm } from './grid';

/** Größter Höhenunterschied zum Nachbarpunkt (cm je 2 m). */
export const HEAP_STEP: Cm = 120;

/** Eine Schüttung: Punkt ab der Ecke der Fläche und Menge in Einheiten, höchstens eine Ware. */
export interface HeapPour {
  i: number;
  j: number;
  units: number;
}

const valid = (wide: number, high: number): boolean => Number.isInteger(wide) && Number.isInteger(high) && wide >= 0 && high >= 0;

/** Höhe der vollen Halde je Punkt über dem Boden, Zeile für Zeile. */
export function heapShape(wide: number, high: number): Cm[] {
  if (!valid(wide, high)) throw new Error('Ungültige Fläche');
  return Array.from({ length: (wide + 1) * (high + 1) }, (_, index) => {
    const [i, j] = [index % (wide + 1), Math.floor(index / (wide + 1))];
    return HEAP_STEP * Math.min(i, j, wide - i, high - j);
  });
}

/** Fassungsvermögen in Einheiten und in ganzen Waren. */
export const heapUnits = (wide: number, high: number): number => heapShape(wide, high).reduce((a, b) => a + b, 0);
export const heapCapacity = (wide: number, high: number): number => toWares(heapUnits(wide, high)).wares;

/** Alle Schüttungen bis zur vollen Halde, in ihrer Reihenfolge. */
export function heapOrder(wide: number, high: number): HeapPour[] {
  const shape = heapShape(wide, high);
  const top = Math.max(0, ...shape);
  const order: HeapPour[] = [];
  for (let level = 0; level < top; level += UNITS_PER_WARE) {
    shape.forEach((target, index) => {
      const units = Math.min(UNITS_PER_WARE, target - level);
      if (units > 0) order.push({ i: index % (wide + 1), j: Math.floor(index / (wide + 1)), units });
    });
  }
  return order;
}

/** Höhe je Punkt, nachdem `units` Einheiten in der Reihenfolge geschüttet sind. Mehr als die volle Halde gibt es nicht. */
export function heapRise(wide: number, high: number, units: number): Cm[] {
  const rise = heapShape(wide, high).map(() => 0);
  let left = Math.max(0, Math.floor(units));
  for (const pour of heapOrder(wide, high)) {
    if (left <= 0) break;
    const n = Math.min(left, pour.units);
    rise[pour.j * (wide + 1) + pour.i]! += n;
    left -= n;
  }
  return rise;
}
