/* Die Spiel-Schauplätze in der Welt: Teile und Hindernisse kommen dazu, nichts Vorhandenes ändert sich. */
import { placementBox } from '@brett-und-blatt/kenney3d/light';
import { Bau } from '../bau';
import { WASSER_Y } from '../geo/hoehe';
import { SCHAUPLAETZE } from '../schauplaetze';
import { STADT_PLAETZE } from '../stadtNeu/spielPlaetze';
import { mitBlockern, type Welt } from '../welt';
import type { SpielOrt } from './teile';

export const platzVon = (ort: SpielOrt) => SCHAUPLAETZE.find((p) => p.id === ort.platz) ?? STADT_PLAETZE.find((p) => p.id === ort.platz)!;

/** Mitte des Spieltischs in Weltmetern. */
export function tischMitte(ort: SpielOrt): { x: number; z: number } {
  const p = platzVon(ort);
  return { x: p.x + ort.tisch.x, z: p.z + ort.tisch.z };
}

/** Der Ort, an dessen Tisch man steht. */
export function ortAmTisch(orte: readonly SpielOrt[], x: number, z: number): SpielOrt | undefined {
  return orte.find((o) => {
    const m = tischMitte(o);
    return Math.hypot(x - m.x, z - m.z) <= o.reichweite;
  });
}

/** Ankunft neben dem Tisch, mit Blick auf ihn. */
export function ortAnkunft(ort: SpielOrt): { x: number; z: number; yaw: number } {
  const m = tischMitte(ort);
  const [dx, dz] = ort.ankunft;
  return { x: m.x + dx, z: m.z + dz, yaw: Math.atan2(dx, dz) };
}

export function mitSpielorten(welt: Welt, orte: readonly SpielOrt[], miniatur = false): Welt {
  if (!orte.length) return welt;
  const b = new Bau();
  for (const ort of orte) {
    const p = platzVon(ort);
    for (const werk of ort.bauwerke()) {
      if (werk.nurMiniatur && !miniatur) continue;
      if (!werk.teile.length) continue;
      // Ein Bauwerk steht auf seiner tiefsten Stelle, damit am Hang nichts schwebt (außer dem Tisch auf einem Podest).
      // Am Ufer zählt die höchste: die Modelle bringen ihren Fuß bis ins Flussbett mit.
      const boxen = werk.teile.map((t) => placementBox(t));
      const xs = [Math.min(...boxen.map((q) => q.min[0])), Math.max(...boxen.map((q) => q.max[0]))];
      const zs = [Math.min(...boxen.map((q) => q.min[2])), Math.max(...boxen.map((q) => q.max[2]))];
      const hoehen = xs.flatMap((x) => zs.map((z) => welt.relief.y(p.x + x, p.z + z)));
      // Im Wasser tauchen die Pfähle knapp einen Meter ein, egal wie tief es ist.
      const boden = werk.imWasser ? WASSER_Y - 0.9 : werk.oben || werk.amUfer ? Math.max(...hoehen) : Math.min(...hoehen);
      b.from = `spielort-${ort.id}-${werk.name}`;
      for (const t of werk.teile) {
        const gesetzt = b.put(t.kit, t.model, [p.x + t.pos[0], boden + t.pos[1], p.z + t.pos[2]], t.rotY, t.scale, t.solid);
        if (t.farbe) gesetzt.farbe = t.farbe;
      }
    }
  }
  return mitBlockern({ ...welt, teile: [...welt.teile, ...b.teile] }, [...welt.blocker, ...b.blocker]);
}
