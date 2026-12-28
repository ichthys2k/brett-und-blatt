/** Werkbank und Lehmofen: was sie kosten, wo sie stehen dürfen und wie der Ofen rechnet. Alle Zahlen sind Startwerte. */
import { CELL_M } from '@brett-und-blatt/gelaende';
import { cornersOf, type Station, type StationKind, type Turn } from '@brett-und-blatt/werkort';
import { clay, iron, stone, wood, type Need, type Recipe } from './recipes';
import type { Spot } from './aim';

export interface Building extends Recipe {
  id: StationKind;
}

export const BUILDINGS: Readonly<Record<StationKind, Building>> = {
  bench: { id: 'bench', name: 'Werkbank', text: 'Hier baust du bessere Werkzeuge.', needs: [wood(4)] },
  oven: { id: 'oven', name: 'Lehmofen', text: 'Er schmilzt Eisen aus Bohnerz.', needs: [clay(6), stone(3)] },
};

/** Ein Eisen: das Erz wie im Schmelzofen der Fabrik; das Holz wird im Ofen erst zu Holzkohle. */
export const SMELT: { needs: readonly Need[]; gives: Need; ms: number } = {
  needs: [{ key: 'bog-iron', name: 'Bohnerz', count: 3 }, wood(2)],
  gives: iron(1),
  ms: 10_000,
};
export const OVEN_MAX = 5;

/** So nah muss man für Werkbank und Ofen stehen (Meter bis zur Mitte). */
export const STATION_REACH_M = 5;
/** So schief darf der Boden unter einer Stelle höchstens sein (Zentimeter zwischen höchster und tiefster Ecke). */
export const STATION_SLOPE_CM = 70;

export const centreOf = ({ i, j }: Pick<Station, 'i' | 'j'>): Spot => ({ x: (i + 0.5) * CELL_M, z: (j + 0.5) * CELL_M });

/** Berührt dieser Rasterpunkt ein Feld, auf dem etwas steht? */
export const standsOn = (stations: readonly Station[], i: number, j: number): boolean => stations.some((s) => cornersOf(s).some(([a, b]) => a === i && b === j));

/** Fertiges Eisen im Ofen. Eine zurückgestellte Uhr macht nichts wieder flüssig, was schon herausgenommen ist. */
export const smelted = ({ load, since }: Station, now: number): number => Math.min(load, Math.max(0, Math.floor((now - since) / SMELT.ms)));

/** Sekunden bis zum nächsten Eisen; `null` = es schmilzt nichts mehr. */
export function secondsLeft(oven: Station, now: number): number | null {
  const done = smelted(oven, now);
  return done >= oven.load ? null : Math.min(SMELT.ms, Math.ceil(oven.since + (done + 1) * SMELT.ms - now)) / 1000;
}

/** Felder vor der Figur, die nächstliegenden zuerst; hinter ihr und unter ihren Füßen keines. */
export function fieldsAhead(feet: Spot, yaw: number): { i: number; j: number }[] {
  const [dx, dz] = [-Math.sin(yaw), -Math.cos(yaw)];
  const mid = { i: Math.floor(feet.x / CELL_M), j: Math.floor(feet.z / CELL_M) };
  const out: { i: number; j: number; cost: number }[] = [];
  for (let b = -3; b <= 3; b++) {
    for (let a = -3; a <= 3; a++) {
      const at = { i: mid.i + a, j: mid.j + b };
      const { x, z } = centreOf(at);
      const far = Math.hypot(x - feet.x, z - feet.z);
      if (far < 2.2 || far > STATION_REACH_M) continue;
      const ahead = ((x - feet.x) * dx + (z - feet.z) * dz) / far;
      if (ahead > 0.5) out.push({ ...at, cost: Math.abs(far - 3) + (1 - ahead) * 6 });
    }
  }
  return out.sort((a, b) => a.cost - b.cost).map(({ i, j }) => ({ i, j }));
}

/** Vorderseite zur Figur, auf Viertel gerundet. */
export function turnTo(field: { i: number; j: number }, feet: Spot): Turn {
  const { x, z } = centreOf(field);
  return ((Math.round(Math.atan2(feet.x - x, feet.z - z) / (Math.PI / 2)) + 4) % 4) as Turn;
}
