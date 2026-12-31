/*
 * Tore zu den Nebenwelten in der Stadt (#2258): ein Höhleneingang am Fuß der Alb und das Schrumpftor auf der
 * Streuobstwiese. Wie die Orte der Landschaften sind sie Zierde: Nichts wird gespeichert, das Gelände bleibt, und wo
 * etwas gebaut, geformt oder gesetzt ist, weicht das Tor auf den nächsten freien Platz der Liste aus. Rein.
 */
import type { AuenWelt } from '../auen';
import { baueBiome, namensSchild, type Biom, type BiomTeil } from '../biome';
import type { Schild } from '../schilder';
import type { Blocker } from '../spec';
import { torFront, torTeile, torWand, VORN, type Platz } from './torTeile';
import type { NebenweltId, TorWeltId } from './typen';

export interface NebenTor {
  welt: NebenweltId;
  /** Mitte des Tors. */
  x: number;
  z: number;
  /** Blickrichtung, in der man davor steht (wie `Ort.drehung`). */
  drehung: Platz[2];
  /** Punkt vor dem Tor, an dem man wieder herauskommt. */
  front: readonly [number, number];
}

export { torFront };

export const TOR_PLAETZE: Record<TorWeltId, readonly Platz[]> = {
  hoehlen: [
    [-70, 566, 270],
    [-88, 590, 270],
    [-217, 718, 90],
  ],
  miniatur: [
    [152, 127, 180],
    [170, 140, 180],
    [130, 146, 180],
  ],
};

export interface NebenTore {
  tore: NebenTor[];
  teile: BiomTeil[];
  blocker: Blocker[];
  schilder: Schild[];
}

const TITEL: Record<TorWeltId, readonly [string, string]> = {
  hoehlen: ['Albhöhlen', 'Eingang zur Tropfsteinhöhle'],
  miniatur: ['Schrumpftor', 'Werde klein wie ein Käfer'],
};

export function baueNebenTore(welt: AuenWelt): NebenTore {
  const out: NebenTore = { tore: [], teile: [], blocker: [], schilder: [] };
  for (const id of Object.keys(TOR_PLAETZE) as TorWeltId[]) {
    for (const platz of TOR_PLAETZE[id]) {
      const [x, z, drehung] = platz;
      const v = VORN[drehung]!;
      // Das Schild steht seitlich vor dem Tor.
      const [sx, sz] = [x + v[0] * 1.6 + (v[0] === 0 ? 6.4 : 0), z + v[1] * 1.6 + (v[1] === 0 ? 6.4 : 0)];
      const flaeche = [x - 7, z - 7, x + 7, z + 7] as const;
      const biom: Biom = {
        landschaft: { id: `tor-${id}`, name: TITEL[id][0], gebiet: { x0: x - 12, z0: z - 12, x1: x + 12, z1: z + 12 }, rand: 0 },
        boden: { farbe: [0, 0, 0], staerke: 0 },
        schichten: [],
        orte: [{ id: 'tor', flaeche, teile: torTeile(id, platz) }],
        schilder: [namensSchild(`tor-${id}`, TITEL[id][0], TITEL[id][1], sx, sz, drehung)],
        wirkungen: [],
        wesen: [],
      };
      const bau = baueBiome(welt, [biom]);
      // Ohne Schild ist sein Platz verbaut; das Tor braucht nur seine eigene Fläche.
      if (!bau.gross.some((t) => t.id.startsWith(`biom-tor-${id}-tor-`))) continue;
      out.tore.push({ welt: id, x, z, drehung, front: torFront(platz) });
      out.teile.push(...bau.gross);
      out.blocker.push(...bau.blocker);
      const w = torWand(platz);
      const y = welt.relief.y(w.x, w.z);
      out.blocker.push({ x0: w.x - w.halbX, z0: w.z - w.halbZ, x1: w.x + w.halbX, z1: w.z + w.halbZ, from: 'biom', y0: y - 0.3, y1: y + w.hoch });
      out.schilder.push(...bau.schilder);
      break;
    }
  }
  return out;
}

/** Ab diesem Abstand zum Tor erscheint sein Fenster. */
export const TOR_REICHWEITE = 3.2;
