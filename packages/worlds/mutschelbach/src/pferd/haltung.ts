/*
 * Die Bewegungen des Pferdes: aus Takt und Gangart die Drehungen aller Gelenke. Reine Rechnung. Positive Drehung um x
 * führt ein hängendes Bein nach hinten (−z); vorn ist +z, links +x.
 */
import { FOLGE, GALOPP, KANTER, SCHRITT, STEHT, TRAB, type Gangart } from './reiten';

/** Beine in der Reihenfolge der Hufschlagfolge. */
export const BEINE = ['lh', 'lv', 'rh', 'rv'] as const;
export type Bein = (typeof BEINE)[number];

export interface Haltung {
  /** Je Bein: Drehung in Hüfte bzw. Schulter und im unteren Gelenk. */
  beine: Record<Bein, readonly [number, number]>;
  hals: number;
  kopf: number;
  schweif: number;
  /** Heben und Nicken des Rumpfs (Meter, rad; positiv: Kopf hoch). */
  wippen: number;
  nicken: number;
}

interface Art {
  /** Anteil des Takts, den ein Huf am Boden ist. */
  stand: number;
  weit: number;
  knick: number;
}

const ARTEN: Record<Gangart, Art> = {
  0: { stand: 1, weit: 0, knick: 0 },
  1: { stand: 0.65, weit: 0.36, knick: 0.75 },
  2: { stand: 0.45, weit: 0.48, knick: 1.15 },
  3: { stand: 0.4, weit: 0.58, knick: 1.35 },
  4: { stand: 0.3, weit: 0.75, knick: 1.6 },
};

const weich = (u: number): number => u * u * (3 - 2 * u);
const bruch = (v: number): number => v - Math.floor(v);

/** Auf den Hinterbeinen: `hoch` 0 … 1. */
export function steigHaltung(hoch: number): Haltung {
  const vorn = [-1.1 * hoch, 1.6 * hoch] as const;
  const hinten = [0.5 * hoch, -0.15 * hoch] as const;
  return { beine: { lh: hinten, rh: hinten, lv: vorn, rv: vorn }, hals: -0.1 * hoch, kopf: 0.25 * hoch, schweif: 0.4 * hoch, wippen: 0, nicken: 0 };
}

export function haltung(gang: Gangart, takt: number, zeit: number, luft = false, grast = false): Haltung {
  const art = ARTEN[gang];
  const beine = {} as Record<Bein, readonly [number, number]>;
  BEINE.forEach((bein, i) => {
    const hinten = bein === 'lh' || bein === 'rh';
    if (luft) {
      // Im Sprung: vorn angezogen, hinten gestreckt.
      beine[bein] = hinten ? [0.7, -0.35] : [-0.8, 1.5];
      return;
    }
    if (gang === STEHT) {
      // Ein Hinterbein ruht leicht angewinkelt.
      beine[bein] = bein === 'rh' && !grast && bruch(zeit / 11) > 0.55 ? [-0.14, -0.3] : [0, 0];
      return;
    }
    const u = bruch(takt - FOLGE[gang][i]!);
    let hufte: number;
    let knie = 0;
    if (u < art.stand) hufte = -art.weit + 2 * art.weit * (u / art.stand);
    else {
      const s = (u - art.stand) / (1 - art.stand);
      hufte = art.weit - 2 * art.weit * weich(s);
      knie = Math.sin(Math.PI * s) * art.knick;
    }
    // Vorderbeine klappen den Unterarm nach hinten, Hinterbeine das Sprunggelenk nach vorn.
    beine[bein] = [hufte, hinten ? -knie * 0.65 : knie];
  });
  const w = 2 * Math.PI * takt;
  const wippen = luft ? 0 : gang === SCHRITT ? 0.025 * Math.sin(2 * w) : gang === TRAB ? 0.075 * Math.abs(Math.sin(w)) : gang === KANTER ? 0.09 * Math.sin(w) : gang === GALOPP ? 0.11 * Math.sin(w) : 0.008 * Math.sin(zeit * 1.6);
  const nicken = luft ? 0 : gang === KANTER ? 0.07 * Math.cos(w) : gang === GALOPP ? 0.09 * Math.cos(w) : 0;
  // Grasen: ab und zu den Kopf zum Boden.
  const unten = grast && gang === STEHT && !luft ? weich(Math.max(0, Math.min(1, (Math.sin(zeit * 0.35) - 0.1) * 2.5))) : 0;
  const hals = unten * 1.55 + (gang === SCHRITT ? 0.09 * Math.sin(2 * w) : gang === KANTER ? 0.14 * Math.sin(w) : gang === GALOPP ? 0.42 + 0.18 * Math.sin(w) : gang === TRAB ? 0.06 : 0);
  return {
    beine,
    hals: luft ? 0.3 : hals,
    kopf: unten * -0.35 + (gang === GALOPP ? -0.22 : 0),
    schweif: (gang === STEHT ? Math.sin(zeit * 1.1) * 0.06 : 0) + (gang >= KANTER || luft ? 0.95 : gang === TRAB ? 0.45 : 0),
    wippen,
    nicken,
  };
}
