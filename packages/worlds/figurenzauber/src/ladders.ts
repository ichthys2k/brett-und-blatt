import type { FzBox, FzMap } from './map';
import type { Vec3 } from './types';

/** Waagerechte Richtung von der Wand hinter der Leiter weg (zur nächstliegenden Kastenfläche hin gerechnet). */
export function ladderNormal(map: FzMap, ladder: FzBox): Vec3 {
  const thinX = ladder.w <= ladder.d;
  const touching = map.solids.find(
    (b) =>
      b.y + b.h > ladder.y + 1 &&
      (thinX
        ? Math.abs(b.z - ladder.z) < b.d / 2 && Math.abs(Math.abs(b.x - ladder.x) - (b.w + ladder.w) / 2) < 0.1
        : Math.abs(b.x - ladder.x) < b.w / 2 && Math.abs(Math.abs(b.z - ladder.z) - (b.d + ladder.d) / 2) < 0.1),
  );
  const sign = touching ? Math.sign(thinX ? ladder.x - touching.x : ladder.z - touching.z) : 1;
  return thinX ? [sign, 0, 0] : [0, 0, sign];
}
