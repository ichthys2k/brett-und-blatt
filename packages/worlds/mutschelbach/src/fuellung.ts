import type { Bau } from './bau';
import { fachwerkhaus } from './haus';
import { hash2, seedNumber } from './rng';
import { CELL, STADT_HALB } from './spec';
import type { Sperre } from './stadt';

/*
 * Füllung der Stadt (Feinschliff, #2161): Grundstücke, die weder die Wohnviertel-Würfel noch die Orte belegt haben (kahle Wiesen,
 * vor allem neben den Toren), bekommen ein Fachwerkhaus oder einen kleinen Garten. Rein, ohne three und DOM.
 */

const TOWN = 'fantasy-town-kit';

function schneidet(a: Sperre, c: Sperre): boolean {
  return a.x0 < c.x1 && a.x1 > c.x0 && a.z0 < c.z1 && a.z1 > c.z0;
}

export function baueFuellung(b: Bau, sperren: readonly Sperre[], seedText: string): number {
  const seed = seedNumber(seedText) + 31;
  const lot = 5;
  const ende = STADT_HALB - 2;
  let n = 0;
  for (let qx = -1; qx <= 1; qx += 2) {
    for (let qz = -1; qz <= 1; qz += 2) {
      for (let ix = 2; ix + lot <= ende + 1; ix += lot) {
        for (let iz = 2; iz + lot <= ende + 1; iz += lot) {
          const cx = qx * (ix + (lot - 1) / 2) * CELL;
          const cz = qz * (iz + (lot - 1) / 2) * CELL;
          const flaeche: Sperre = { x0: cx - 2.5 * CELL, z0: cz - 2.5 * CELL, x1: cx + 2.5 * CELL, z1: cz + 2.5 * CELL };
          if (sperren.some((s) => schneidet(s, flaeche))) continue;
          const innen: Sperre = { x0: flaeche.x0 + 0.3, z0: flaeche.z0 + 0.3, x1: flaeche.x1 - 0.3, z1: flaeche.z1 - 0.3 };
          if (b.blocker.some((k) => schneidet(k, innen))) continue;
          const r = hash2(seed, Math.round(cx), Math.round(cz));
          b.from = `fuell-haus-${qx > 0 ? 'o' : 'w'}${qz > 0 ? 's' : 'n'}${ix}-${iz}`;
          // Tür zur nächsten Hauptstraße.
          const zuX = Math.abs(cx) < Math.abs(cz);
          const front = zuX ? (cx > 0 ? 'w' : 'o') : cz > 0 ? 'n' : 's';
          if (r < 0.7) {
            const w = zuX ? 6 + Math.floor(r * 10) % 3 : 6.8;
            const d = zuX ? 6.8 : 6 + Math.floor(r * 10) % 3;
            fachwerkhaus(b, { cx, cz, w, d, front, etagen: r < 0.3 ? 1 : 2, dachH: 2.2 + (r * 7) % 1 });
            b.put(TOWN, 'tree-high', [cx + (zuX ? (cx > 0 ? 1 : -1) * 4.6 : 4.4), 0, cz + (zuX ? 4.4 : (cz > 0 ? 1 : -1) * 4.6)], 0, 2.6, true);
          } else {
            b.put(TOWN, 'tree-high', [cx - 2.4, 0, cz - 1.5], 0, 2.7, true);
            b.put(TOWN, 'tree', [cx + 2.8, 0, cz + 2.4], 0, 3, true);
            b.put(TOWN, 'hedge-large', [cx, 0, cz + 3.6], 0, CELL);
            b.put(TOWN, 'stall-bench', [cx + 0.4, 0, cz - 0.6], zuX ? 90 : 0, CELL * 0.8);
            b.put(TOWN, 'lantern', [cx + 1.6, 0, cz - 1.8], 0, CELL);
          }
          n += 1;
        }
      }
    }
  }
  return n;
}
