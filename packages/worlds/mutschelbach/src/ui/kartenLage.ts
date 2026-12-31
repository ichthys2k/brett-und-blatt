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

/** So oft bekommt die übrige Oberfläche beim Laufen höchstens einen neuen Standort. */
export const STAND_ABSTAND_MS = 500;

/**
 * Ob die Bühne ihren Stand erneuern muss. Jede Erneuerung zeichnet die ganze Oberfläche neu, auf schwachen
 * Tablets eines der teuersten Dinge überhaupt. Solange keine Karte die Blickrichtung braucht (`fein` falsch),
 * zählt das Umsehen deshalb nicht und das Laufen nur alle halbe Sekunde; die Minikarte liest selbst mit.
 */
export const neuerStand = (alt: Lage, neu: Lage, seitMs: number, fein: boolean): boolean =>
  fein ? !gleicheLage(alt, neu) : seitMs >= STAND_ABSTAND_MS && !gleicheLage({ ...alt, yaw: neu.yaw }, neu);

/** Der genaue Stand für die Minikarte, an der Bühne vorbei. */
export interface LageSpeicher {
  lies: () => Lage;
  setze: (neu: Lage) => void;
  abonniere: (hoerer: () => void) => () => void;
}

export function lageSpeicher(start: Lage): LageSpeicher {
  let jetzt = start;
  const alle = new Set<() => void>();
  return {
    lies: () => jetzt,
    setze: (neu) => {
      if (gleicheLage(jetzt, neu)) return;
      jetzt = neu;
      for (const hoerer of alle) hoerer();
    },
    abonniere: (hoerer) => {
      alle.add(hoerer);
      return () => void alle.delete(hoerer);
    },
  };
}
