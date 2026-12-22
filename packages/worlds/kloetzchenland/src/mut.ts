/*
 * Mut und Hunger im Überlebensmodus (#2230, Etappe 2): reine Rechnung ohne three, React und DOM.
 * Mut statt Leben: Wird man von einem Klötzchen-Wesen angerempelt, sinkt er; bei null wacht man am Lagerfeuer auf, mit vollem
 * Beutel. Leer gegessen heißt nur: der Mut kommt nicht von selbst zurück. Der Stand liegt nur auf diesem Gerät.
 */
export const MUT_MAX = 10;
export const SATT_MAX = 10;
/** Sekunden je Hungerzeichen. */
export const SATT_SEKUNDEN = 90;
/** Nach so viel Ruhe kommt Mut zurück; danach je Zeichen so viele Sekunden, am Feuer schneller. */
export const RUHE_SEKUNDEN = 6;
export const MUT_SEKUNDEN = 5;
export const MUT_SEKUNDEN_FEUER = 1.5;
/** So lange kann nach einem Schubser keiner folgen. */
export const SCHONZEIT = 1.4;
/** So satt ist man nach dem Aufwachen mindestens (sonst käme der Mut nie zurück). */
export const SATT_NACH_AUFWACHEN = 3;

export interface Vitals {
  mut: number;
  satt: number;
  /** Sekunden seit dem letzten Hungerzeichen, seit dem letzten Schubser und seit dem letzten Mutzeichen. */
  hungerZeit: number;
  ruhe: number;
  mutZeit: number;
}

export const freshVitals = (): Vitals => ({ mut: MUT_MAX, satt: SATT_MAX, hungerZeit: 0, ruhe: RUHE_SEKUNDEN, mutZeit: 0 });

export function stepVitals(v: Vitals, dt: number, amFeuer: boolean): Vitals {
  const d = Number.isFinite(dt) ? Math.min(1, Math.max(0, dt)) : 0;
  const next = { ...v, hungerZeit: v.hungerZeit + d, ruhe: Math.min(3600, v.ruhe + d) };
  if (next.hungerZeit >= SATT_SEKUNDEN) {
    next.hungerZeit = 0;
    next.satt = Math.max(0, v.satt - 1);
  }
  if (next.mut >= MUT_MAX || next.satt <= 0 || (next.ruhe < RUHE_SEKUNDEN && !amFeuer)) {
    next.mutZeit = 0;
    return next;
  }
  next.mutZeit += d;
  if (next.mutZeit >= (amFeuer ? MUT_SEKUNDEN_FEUER : MUT_SEKUNDEN)) {
    next.mutZeit = 0;
    next.mut = Math.min(MUT_MAX, v.mut + 1);
  }
  return next;
}

/** Ein Schubser; `null` in der Schonzeit. `down`: Mut aufgebraucht, aufwachen. */
export function bumpVitals(v: Vitals, loss = 1): { vitals: Vitals; down: boolean } | null {
  if (v.ruhe < SCHONZEIT) return null;
  const mut = Math.max(0, v.mut - loss);
  return { vitals: { ...v, mut, ruhe: 0, mutZeit: 0 }, down: mut <= 0 };
}

export const wakeVitals = (v: Vitals): Vitals => ({ ...freshVitals(), satt: Math.max(SATT_NACH_AUFWACHEN, v.satt), hungerZeit: 0 });

/** Essen; `null`, wenn man schon satt ist (nichts wird verschwendet). */
export const eatVitals = (v: Vitals, food: number): Vitals | null => (v.satt >= SATT_MAX || !(food > 0) ? null : { ...v, satt: Math.min(SATT_MAX, v.satt + food), hungerZeit: 0 });

/** Highfive im Überlebensmodus (Etappe 3): so viel Mut bekommt jede der beiden Personen, höchstens einmal je Zeitspanne (Sekunden). */
export const MUT_HIGHFIVE = 3;
export const HIGHFIVE_PAUSE = 30;

/** Aufgemuntert; `null`, wenn der Mut schon voll ist. Jedes Gerät rechnet nur für die eigene Person. */
export const cheerVitals = (v: Vitals): Vitals | null => (v.mut >= MUT_MAX ? null : { ...v, mut: Math.min(MUT_MAX, v.mut + MUT_HIGHFIVE) });

export const VITALS_KEY = 'brett-und-blatt:kloetzchenland:mut';

export function parseVitals(raw: string | null | undefined): Vitals {
  const out = freshVitals();
  try {
    const o = raw ? (JSON.parse(raw) as Record<string, unknown>) : null;
    if (o && typeof o === 'object') {
      if (Number.isInteger(o.mut) && (o.mut as number) >= 1 && (o.mut as number) <= MUT_MAX) out.mut = o.mut as number;
      if (Number.isInteger(o.satt) && (o.satt as number) >= 0 && (o.satt as number) <= SATT_MAX) out.satt = o.satt as number;
    }
  } catch {
    // kaputter Stand: frisch anfangen
  }
  return out;
}
export const serializeVitals = (v: Vitals): string => JSON.stringify({ mut: Math.max(1, v.mut), satt: v.satt });
