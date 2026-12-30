/** Wo man selbst und die anderen gerade sind, wie die Minikarte es zeigt. */
export interface Lage {
  eigen: readonly [number, number];
  andere: readonly (readonly [number, number])[];
  party: readonly (readonly [number, number])[];
  yaw: number;
}

/** So viel Bewegung (Meter bzw. Bogenmaß) sieht man auf der Karte nicht. */
const WEG = 0.25;
const DREHUNG = 0.03;

const nah = (a: readonly [number, number], b: readonly [number, number]): boolean => Math.abs(a[0] - b[0]) < WEG && Math.abs(a[1] - b[1]) < WEG;
const alleNah = (a: Lage['andere'], b: Lage['andere']): boolean => a.length === b.length && a.every((p, i) => nah(p, b[i]!));

export const gleicheLage = (a: Lage, b: Lage): boolean =>
  nah(a.eigen, b.eigen) && Math.abs(a.yaw - b.yaw) < DREHUNG && alleNah(a.andere, b.andere) && alleNah(a.party, b.party);
