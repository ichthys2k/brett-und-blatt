/*
 * Fähren über Neckar und Erms (#2577, T5): An jedem Ufer wartet ein Boot, das geradewegs ans andere Ufer fährt. Es fährt wie das
 * Boot auf der Echaz (`boot.ts`), nur eine Strecke statt einer Runde. Nichts wird gespeichert. Liegt etwas Gebautes im Wasser oder
 * führt eine Brücke darüber, gibt es an dieser Stelle keine Fähre. Rein, ohne three und DOM.
 */
import { bootsWasserFrei, type BootsRunde } from './boot';
import { standHoehe } from './bruecke';
import { NEUE_LANDSCHAFT } from './geo';
import { WASSER_Y } from './relief';
import type { Welt } from './welt';

/** Mitte des Flusses und Richtung quer hinüber. */
export interface Faehrstelle {
  id: string;
  fluss: string;
  x: number;
  z: number;
  quer: readonly [number, number];
}

export const FAEHRSTELLEN: readonly Faehrstelle[] = NEUE_LANDSCHAFT
  ? [
      { id: 'faehre-neckar', fluss: 'den Neckar', x: -155, z: -690, quer: [0, 1] },
      { id: 'faehre-erms', fluss: 'die Erms', x: 1090, z: -265, quer: [1, 0] },
    ]
  : [];

/** Weiter als so viele Meter von der Flussmitte wird kein Ufer gesucht. */
const UFER_WEIT = 30;
export const FAEHRE_REICHWEITE = 3;

export interface Faehre extends BootsRunde {
  stelle: Faehrstelle;
  /** Liegeplatz am Startufer: Bugrichtung 0 = +z. */
  liegt: { x: number; z: number; yaw: number };
  /** Hier steht man nach der Überfahrt. */
  ziel: readonly [number, number, number];
}

interface Ufer {
  /** Trockener Platz zum Stehen und das letzte tiefe Wasser davor. */
  land: readonly [number, number, number];
  wasser: readonly [number, number];
}

function ufer(welt: Welt, { x, z, quer }: Faehrstelle, seite: 1 | -1): Ufer | null {
  let wasser: [number, number] | null = null;
  for (let d = 0; d <= UFER_WEIT; d += 0.5) {
    const [px, pz] = [x + quer[0] * d * seite, z + quer[1] * d * seite];
    if (bootsWasserFrei(welt, px, pz)) {
      wasser = [px, pz];
      continue;
    }
    const y = standHoehe(welt.relief, px, pz);
    if (wasser && y > WASSER_Y + 0.25 && !welt.kollision.blockedAt(px, pz, 0.5, y)) return { land: [px, y, pz], wasser };
  }
  return null;
}

/** Beide Richtungen jeder Fährstelle, an der gerade gefahren werden kann. */
export function faehren(welt: Welt): Faehre[] {
  return FAEHRSTELLEN.flatMap((stelle) => {
    const [a, b] = [ufer(welt, stelle, -1), ufer(welt, stelle, 1)];
    if (!a || !b) return [];
    const laenge = Math.hypot(b.wasser[0] - a.wasser[0], b.wasser[1] - a.wasser[1]);
    for (let d = 0; d < laenge; d += 0.5) {
      if (!bootsWasserFrei(welt, a.wasser[0] + ((b.wasser[0] - a.wasser[0]) * d) / laenge, a.wasser[1] + ((b.wasser[1] - a.wasser[1]) * d) / laenge)) return [];
    }
    return [[a, b], [b, a]].map(([von, nach]): Faehre => ({
      stelle,
      punkte: [von!.wasser, nach!.wasser],
      weg: [0, laenge],
      laenge,
      steg: von!.land,
      ziel: nach!.land,
      liegt: { x: von!.wasser[0], z: von!.wasser[1], yaw: Math.atan2(nach!.wasser[0] - von!.wasser[0], nach!.wasser[1] - von!.wasser[1]) },
    }));
  });
}

/** Die Fähre, an deren Liegeplatz `(x, z)` steht. */
export function anFaehre(alle: readonly Faehre[], x: number, z: number): Faehre | null {
  return alle.find((f) => Math.hypot(f.steg[0] - x, f.steg[2] - z) <= FAEHRE_REICHWEITE || Math.hypot(f.liegt.x - x, f.liegt.z - z) <= FAEHRE_REICHWEITE) ?? null;
}

/** Ist `(x, z)` auf einer Überfahrt? Für die Boote der anderen. */
export function aufFaehrlinie(alle: readonly Faehre[], x: number, z: number): boolean {
  return alle.some(({ punkte: [a, b], laenge }) => {
    const t = Math.min(1, Math.max(0, ((x - a![0]) * (b![0] - a![0]) + (z - a![1]) * (b![1] - a![1])) / (laenge * laenge || 1)));
    return Math.hypot(a![0] + (b![0] - a![0]) * t - x, a![1] + (b![1] - a![1]) * t - z) < 1.6;
  });
}
