/* Was auf den Bauplätzen steht, als Grundflächen in Weltmetern (ein Baufeld ist ein Meter): Aufträge in der Welt weichen aus. */
import { BUILDINGS } from '@brett-und-blatt/fabrik';
import type { Grundflaeche } from '@brett-und-blatt/world-mutschelbach';
import type { Hill } from '@brett-und-blatt/fabrik-gelaende/hill';
import { LOT, type Lot } from '@brett-und-blatt/fabrik-gelaende/settlement';
import { projectAt } from './projectSite';
import { villageAt } from './village';
import type { Bau } from '@brett-und-blatt/fabrik-gelaende/echazwerk/protokoll';

export interface BuiltArea {
  area: { corner: { x: number; z: number } };
  bau: Pick<Bau, 'breite' | 'spuren' | 'gebaeude'>;
  /** Hausstellen der Siedlung. */
  lots?: readonly Pick<Lot, 'x' | 'y'>[];
  /** Flächen des Großprojekts. */
  pads?: readonly { x: number; y: number; size: number }[];
}

/** Der Bauplatz samt den Stellen seiner Siedlung. */
export const withVillage = (hill: Hill): BuiltArea => {
  const view = villageAt(hill);
  return { area: hill.area, bau: hill.bau, lots: view ? [view.square, ...view.houses.map((h) => h.lot)].flatMap((lot) => lot ?? []) : [], pads: projectAt(hill)?.pads ?? [] };
};

export function footprints(hills: readonly BuiltArea[]): Grundflaeche[] {
  const boxes: Grundflaeche[] = [];
  for (const { area: { corner }, bau, lots, pads } of hills) {
    const box = (col: number, row: number, width: number, height: number) =>
      boxes.push({ x0: corner.x + col, z0: corner.z + row, x1: corner.x + col + width, z1: corner.z + row + height });
    for (const b of bau.gebaeude) {
      const type = BUILDINGS[b.type]!;
      box(b.at % bau.breite, Math.floor(b.at / bau.breite), type.width, type.height);
    }
    for (const { x, y } of lots ?? []) box(x, y, LOT, LOT);
    for (const { x, y, size } of pads ?? []) box(x, y, size, size);
    // Bänder und Bahnen: je Zeile zusammenhängende Felder als eine Fläche.
    for (let start = 0; start < bau.spuren.length;) {
      if (!bau.spuren[start]) {
        start++;
        continue;
      }
      let end = start + 1;
      while (end % bau.breite !== 0 && bau.spuren[end]) end++;
      box(start % bau.breite, Math.floor(start / bau.breite), end - start, 1);
      start = end;
    }
  }
  return boxes;
}
