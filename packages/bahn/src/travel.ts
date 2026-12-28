/**
 * Wer auf welchem Weg fährt und wie lange er braucht. Aus der Fahrzeit rechnen die Linien (Masterplan T1) später den Durchsatz;
 * Ladung und Laden gehören dorthin. Alles in ganzen Zahlen, Takte wie im Fabrikkern (20 je Sekunde).
 */
import type { Alignment } from './geometry';
import type { TrackKind } from './track';

export type VehicleKind = 'donkey' | 'ox-cart' | 'coach' | 'lorry' | 'train';

export interface Vehicle {
  name: string;
  /** Befahrbare Wege mit der Geschwindigkeit in der Ebene (cm je Sekunde). Fehlt eine Wegart, kommt es dort nicht durch. */
  speed: Readonly<Partial<Record<TrackKind, number>>>;
  /** Geschwindigkeit quer über die Wiese; fehlt sie, braucht es einen Weg. */
  meadow?: number;
  /** Bei dieser Steigung in Promille braucht es bergauf doppelt so lang; bergab bremst die halbe Strafe. */
  climb: number;
  /** Geschwindigkeit auf der Zahnstange (nur die Bahn). */
  rackSpeed?: number;
}

/**
 * Startwerte, noch von niemandem erspielt. Zu Fuß mit dem Esel: Wiese 5, Erdweg 10, Kalkschotter 20, Pflaster 30 km/h
 * (139, 278, 556, 833 cm/s); Wagen und Kutschen brauchen einen befestigten Weg.
 */
export const VEHICLES: Readonly<Record<VehicleKind, Vehicle>> = {
  donkey: { name: 'Esel', speed: { trail: 278, path: 556, road: 833 }, meadow: 139, climb: 200 },
  'ox-cart': { name: 'Ochsenwagen', speed: { path: 417, road: 556 }, climb: 60 },
  coach: { name: 'Pferdekutsche', speed: { path: 556, road: 833 }, climb: 50 },
  lorry: { name: 'Loren', speed: { wood: 400 }, climb: 30 },
  train: { name: 'Zug', speed: { rail: 1_200 }, climb: 40, rackSpeed: 300 },
};

export const TICKS_PER_SECOND = 20;

/**
 * Fahrzeit hin (vom ersten Punkt) und zurück in Takten, `null` = dieses Fahrzeug fährt hier nicht. `line` ist `Survey.line`:
 * Erst die Vermessung setzt die Höhen eines Wegs auf dem Gelände.
 */
export function travelTicks(line: Alignment, kind: TrackKind, vehicle: VehicleKind): { there: number; back: number } | null {
  const v = VEHICLES[vehicle];
  const speed = v.speed[kind];
  if (!speed) return null;
  const { samples, legs } = line;
  const one = (dir: 1 | -1): number => {
    // Länge, Anstieg und Gefälle getrennt für die freie Strecke [0] und die Zahnstange [1].
    const sum = [{ run: 0, up: 0, down: 0 }, { run: 0, up: 0, down: 0 }];
    for (let k = 1; k < samples.length; k++) {
      const a = samples[k - 1]!;
      const b = samples[k]!;
      const part = sum[legs[b.leg]!.rack ? 1 : 0]!;
      const rise = (b.y - a.y) * dir;
      part.run += b.s - a.s;
      if (rise > 0) part.up += rise;
      else part.down -= rise;
    }
    return sum.reduce((ticks, p, rack) => {
      // Höhe zählt als zusätzlicher Weg: bei `climb` Promille so viel wie die Strecke selbst.
      const way = p.run + Math.floor((p.up * 1_000) / v.climb) + Math.floor((p.down * 500) / v.climb);
      return ticks + Math.ceil((way * TICKS_PER_SECOND) / (rack ? v.rackSpeed ?? speed : speed));
    }, 0);
  };
  return { there: one(1), back: one(-1) };
}
