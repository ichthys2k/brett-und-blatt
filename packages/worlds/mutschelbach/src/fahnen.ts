import type { Bau } from './bau';
import { imRathausSaal } from './rathaus';
import { STADT_NEU } from './stadtNeu/an';
import { imKern } from './stadtNeu/entruempeln';
import { CELL } from './spec';
import type { StadtteilId } from './stadtteile';
import { STADTTEILE } from './stadtteile';

/*
 * Fahnen an den vier Straßen ab dem Markt (Feinschliff, #2161): Masten am Straßenrand mit Fahnen in der Farbe des Viertels,
 * das auf dieser Seite der Straße liegt. Die Fahnen zeichnet die Bühne (Schilderatlas), die Masten das Bauwerk hier.
 */

export interface Fahne {
  /** Mast und Fahnenmitte (Meter). */
  mx: number;
  mz: number;
  x: number;
  z: number;
  /** Blickrichtung der Vorderseite (0 Süden, 90 Osten, 180 Norden, 270 Westen). */
  drehung: number;
  viertel: Exclude<StadtteilId, 'markt'>;
  farbe: string;
}

/** Abstände vom Markt entlang der Straße (gerade Zellen, damit sie nicht auf den Laternen und Bänken des Schmucks liegen). */
const ABSTAENDE = [14.4, 33.6];
const QUER = 4.1;

function viertelVon(x: number, z: number): Exclude<StadtteilId, 'markt'> {
  if (x < 0) return z < 0 ? 'brettgasse' : 'gelehrte';
  return z < 0 ? 'kirche' : 'abenteuer';
}

function berechne(): Fahne[] {
  const out: Fahne[] = [];
  for (const t of ABSTAENDE) {
    for (const dir of [-1, 1]) {
      for (const seite of [-1, 1]) {
        for (const achse of ['z', 'x'] as const) {
          const along = dir * t;
          const mx = achse === 'z' ? seite * QUER : along;
          const mz = achse === 'z' ? along : seite * QUER;
          const viertel = viertelVon(mx, mz);
          const farbe = STADTTEILE.find((s) => s.id === viertel)!.farbe;
          // Die Fahne hängt auf der Straßenseite des Mastes, quer zur Straße gedreht.
          const x = achse === 'z' ? mx - seite * 0.6 : mx;
          const z = achse === 'z' ? mz : mz - seite * 0.6;
          out.push({ mx, mz, x, z, drehung: achse === 'z' ? 0 : 90, viertel, farbe });
        }
      }
    }
  }
  return out;
}

// Wo die Weststraße ins Rathaus läuft, stehen keine Masten im Saal.
export const FAHNEN: readonly Fahne[] = berechne().filter((f) => !imRathausSaal(f.mx, f.mz) && !(STADT_NEU && imKern(f.mx, f.mz)));

export function baueFahnenmasten(b: Bau): void {
  b.from = 'fahnenmasten';
  for (const f of FAHNEN) b.put('fantasy-town-kit', 'pillar-wood', [f.mx, 0, f.mz], 0, [CELL * 0.6, 4.9, CELL * 0.6]);
}
