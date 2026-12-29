/*
 * Die Wiese vor dem Nordwestgrat (Klimakranz): Zwischen dem Wald der Heimat (bis 520 m) und den Übergängen (ab `HEIM_R`)
 * stand nichts. Hier wachsen wenige Haine, Gras und Blumen, zum Grat hin dunklere Bäume wie im Nebelwald dahinter. Nur
 * Modelle, die die Übergänge ohnehin zeigen; die Höhen bleiben, und die erzeugten Teile des Welt-Editors werden nicht
 * neu gezählt.
 */
import type { Biom } from '../biome';
import { HEIM_R, landwegDistance } from '../kranz';
import { NEUE_LANDSCHAFT } from '../geo/landschaft';
import { regenwaldTiefe } from '../geo/tuebingen';
import { valueNoise } from '../rng';

const VON = 560;
const BIS = HEIM_R + 30;

/** Nur im Nordwesten zwischen Waldrand und Grat, neben den Wegen zu den Ländern. */
const hier = (x: number, z: number): boolean => {
  const r = Math.hypot(x, z);
  // Die Ränder fransen aus, damit kein Ringstück zu sehen ist.
  const rand = 90 * (valueNoise(81, x, z, 70) - 0.5);
  return x < 0 && z < 0 && Math.min(-x, -z) > 0.4 * Math.max(-x, -z) + rand && r > VON + rand && r < BIS && landwegDistance(x, z) > 7 && regenwaldTiefe(x, z) < 0;
};

export const NORDWESTWIESE: Biom = {
  landschaft: { id: 'nordwestwiese', name: 'Nordwestwiese', gebiet: { x0: -1000, z0: -1000, x1: -150, z1: -150 }, rand: 0 },
  boden: { farbe: [0, 0, 0], staerke: 0 },
  schichten: [
    {
      raster: 28,
      abstand: 2.6,
      gross: true,
      waehle: (w, x, z) => {
        // Lockere Haine, dazwischen freie Wiese.
        if (w(4) > (valueNoise(82, x, z, 110) > 0.55 ? 0.55 : 0.05) || !hier(x, z)) return null;
        const g = 0.8 + w(6) * 0.45;
        if (w(5) < 0.08) return { model: 'rock_largeB', scale: 3.5 * g, kern: [0.9 * g, 1.4 * g] };
        const dunkel = !NEUE_LANDSCHAFT && Math.hypot(x, z) > 820 + 100 * w(7);
        const model = dunkel ? 'tree_default_dark' : w(5) < 0.55 ? 'tree_oak' : 'tree_default';
        return { model, scale: (dunkel ? 7.5 : 6.5) * g, kern: [0.5, 4] };
      },
    },
    {
      raster: 12,
      abstand: 1.2,
      waehle: (w, x, z) => {
        const a = w(4);
        if (a > 0.3 || !hier(x, z)) return null;
        return a < 0.24 ? { model: 'grass_leafs', scale: 3.5 * (0.8 + w(5) * 0.6) } : { model: 'flower_yellowA', scale: 3 * (0.8 + w(5) * 0.6) };
      },
    },
  ],
  orte: [],
  schilder: [],
  wirkungen: [],
  wesen: [],
};
