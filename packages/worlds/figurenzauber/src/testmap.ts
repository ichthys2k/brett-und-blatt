import type { FzBox, FzMap } from './map';
import type { Vec3 } from './types';

/** Kasten aus Mitte (x, z), Größe (w, d), Höhe und Unterkante. */
const box = (x: number, z: number, w: number, d: number, h = 3, y = 0): FzBox => ({ x, y, z, w, h, d });

/** Graue Testkarte, 40 × 30 m: Hof im Süden (Start), Mauer mit Trittplattentür und Zeittor, Podest mit Leiter, Ausgang im Norden. */
export const TEST_MAP: FzMap = {
  id: 'testkarte',
  name: 'Testkarte',
  bounds: { min: [-20, 0, -15], max: [20, 12, 18] },
  solids: [
    box(0, 0, 40, 30, 1, -1),
    // Außenmauern, im Norden mit Lücke fürs Ausgangstor.
    box(-19.75, 0, 0.5, 30), box(19.75, 0, 0.5, 30), box(0, 14.75, 40, 0.5),
    box(-11, -14.75, 18, 0.5), box(11, -14.75, 18, 0.5),
    // Querwand mit zwei Durchgängen (x = -10 und x = 10).
    box(-15.5, 0, 9, 0.5), box(0, 0, 18, 0.5), box(15.5, 0, 9, 0.5),
    // Deckung und ein Podest (oben begehbar, 3 m).
    box(-6, 7.75, 4, 1, 2), box(7, -6, 1, 5, 2), box(14, -9, 6, 6, 3),
  ],
  spawns: Array.from({ length: 32 }, (_, i): Vec3 => [-14 + (i % 8) * 4, 0, 4 + Math.floor(i / 8) * 2.5]),
  seals: [
    { id: 'eule', pos: [-16, 0, -11] },
    { id: 'turm', pos: [14, 3, -9] },
    { id: 'hof', pos: [16, 0, 11] },
  ],
  exit: { pos: [0, 0, -14], radius: 1.8, gate: box(0, -14.75, 4, 0.5) },
  ladders: [box(10.75, -9, 0.5, 1.5, 3.2)],
  doors: [
    { id: 'platte', box: box(-10, 0, 2, 0.5), plate: { pos: [-10, 0, 2], radius: 1 } },
    { id: 'zeittor', box: box(10, 0, 2, 0.5), timer: { openMs: 8000, closedMs: 8000 } },
  ],
};
