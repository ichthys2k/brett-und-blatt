import type { LebensRaum } from '@brett-und-blatt/weltbau';
import type { FernKacheln } from './fernKacheln';
import { Kollision } from './kollision';
import { sitzplaetze } from './sitzen';
import type { Blocker } from './spec';
import { WASSER_Y } from './relief';
import type { Welt } from './welt';

/** Wo sich Bewohner und Tiere aufhalten dürfen: nichts Festes, nicht im Wasser. Dazu die Bänke zum Sitzen. */
export function wesenUmgebung(welt: Pick<Welt, 'kollision' | 'relief' | 'teile'>, zierde: readonly Blocker[] = [], fern?: FernKacheln): LebensRaum {
  const stamm = new Kollision([...zierde]);
  return {
    frei: (x, z) => {
      const y = welt.relief.y(x, z);
      return y > WASSER_Y && !welt.kollision.blockedAt(x, z, 0.35, y) && !stamm.blockedAt(x, z, 0.35, y) && !fern?.belegt(x, z, 0.35);
    },
    sitze: sitzplaetze(welt.teile),
  };
}
