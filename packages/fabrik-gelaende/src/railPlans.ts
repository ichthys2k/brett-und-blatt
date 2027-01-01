/*
 * Geplante Gleise in einer gemeinsamen Stadt oder privaten Welt (Bahn B8, Schalter `stadt-gleisplan`): Sie stehen im Stand (`works.plans`, Eintrag
 * `gleisplaene`), bis jemand sie baut oder verwirft. Allein liegen Planungen auf dem Gerät (`readRailPlans`). Hier steht, was
 * gespeichert wird und was eine Strecke kostet; die Züge dazu in `shared/plannedRails.ts`, die Lieferung in `baustellen.ts`.
 */
import { surveyTrack, type Survey, type Track, type TrackPoint } from '@brett-und-blatt/bahn';
import { WARE, WARES, isHandover, type WareId } from '@brett-und-blatt/fabrik';
import { CELL_M } from '@brett-und-blatt/gelaende';
import type { Waren } from './fuhren';
import { MAX_SHARED_POINTS, isRailTrack, type PlanEnd, type Rail, type RailPlan } from './rails';
import type { Price } from './shared/cost';
import type { StoreRef, Works } from './works';

/** In der öffentlichen Stadt hat jede Person höchstens so viele offene Planungen. */
export const MAX_PLANS_EACH = 2;
/** So viele stehen in einer Stadt zugleich, in Klassen von allen zusammen. */
export const MAX_CITY_PLANS = 12;

export interface CityPlan extends RailPlan {
  /** Wer geplant hat; leer außer in der öffentlichen Stadt. */
  owner: string;
  /** Wird gerade gebaut: was der Zug fahren soll, und die Bestellung im Fuhrwerk. */
  work?: { ware: WareId; order: number };
}

export const trackHash = (track: Track): number => [...JSON.stringify(track)].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 0);

/** Woran eine Planung und das Gleis daraus zu erkennen sind: die beiden Lager und die Strecke. Steht im Protokoll, darum nie ändern. */
export const refOf = ({ track, from, to }: RailPlan): string => [from.site, from.id, to.site, to.id, trackHash(track)].join(':');
export const isPlanRef = (v: unknown): v is string => typeof v === 'string' && /^\d{1,16}:\d{1,16}:\d{1,16}:\d{1,16}:\d{1,10}$/.test(v);

/** Nur, was zur Strecke gehört: Was ein Gerät sonst noch hineinschreibt, kommt nicht in den Stand. */
export const cleanTrack = ({ points }: Track): Track => ({
  format: 1,
  kind: 'rail',
  points: points.map(({ x, z, y, build, rack, radius }): TrackPoint => ({
    x, z, y, ...(build === undefined ? {} : { build }), ...(rack ? { rack: true } : {}), ...(radius === undefined ? {} : { radius }),
  })),
});

const endOf = (works: Works, { area, id }: StoreRef): PlanEnd => ({ site: works.hills[area]!.site.id, id });
/** Dieselbe Strecke als Planung, mit den Kennungen der Plätze. */
export const planOf = (works: Works, { track, from, to }: Pick<Rail, 'track' | 'from' | 'to'>): RailPlan => ({ track, from: endOf(works, from), to: endOf(works, to) });
export const railRef = (works: Works, rail: Rail): string => refOf(planOf(works, rail));

/** Die Lager einer Planung; `null`, wenn eines weg ist. */
export function planStores(works: Works, { from, to }: RailPlan): { from: StoreRef; to: StoreRef } | null {
  const at = ({ site, id }: PlanEnd): StoreRef => ({ area: works.hills.findIndex((hill) => hill.site.id === site), id });
  const ends = { from: at(from), to: at(to) };
  return [ends.from, ends.to].every((ref) => ref.area >= 0 && works.store(ref)) ? ends : null;
}

// ---------------------------------------------------------------- Vermessen

/** Unter Häusern und Bändern wird nicht gebaut. Die Lager am Ende des Gleises zählen nicht. */
export function blockedBy(works: Works): (i: number, j: number) => 'protected' | null {
  return (i, j) => {
    const x = i * CELL_M;
    const z = j * CELL_M;
    for (const hill of works.hills) {
      const { corner, side } = hill.area;
      const cx = Math.floor(x - corner.x);
      const cz = Math.floor(z - corner.z);
      for (let dz = -1; dz <= 0; dz++) {
        for (let dx = -1; dx <= 0; dx++) {
          const [a, b] = [cx + dx, cz + dz];
          if (a < 0 || b < 0 || a >= side || b >= side) continue;
          const cell = b * side + a;
          const owner = hill.site.buildings.get(hill.site.owner[cell]!);
          if (owner && (owner.type.kind !== 'store' || isHandover(owner.type))) return 'protected';
          if (hill.site.lanes[cell * 2]! || hill.site.lanes[cell * 2 + 1]!) return 'protected';
        }
      }
    }
    return null;
  };
}

/** Neben den Plätzen kommt der Boden aus der Landschaft, und die runden Browser verschieden: In der Stadt rechnet das nur der Server. */
export const survey = (works: Works, track: Track): Survey => surveyTrack(track, { field: works.field, blocked: blockedBy(works) });

/** Der Preis einer Strecke als Waren des Katalogs, in dessen Reihenfolge. */
export function priceOfTrack(cost: Survey['cost']): Price {
  return cost.map(({ ware, count }): [WareId, number] => {
    const id = (WARE as Readonly<Record<string, WareId | undefined>>)[ware];
    if (id === undefined) throw new Error(`Unbekannte Ware im Gleispreis: ${ware}`);
    return [id, count];
  }).sort(([a], [b]) => a - b);
}

export const goodsOf = (price: Price): Waren => Object.fromEntries(price.map(([ware, n]) => [WARES[ware]!.key, n]));

// ---------------------------------------------------------------- Speichern

const PERSON = /^[0-9a-f]{8}$/;
const isCount = (v: unknown, min: number): v is number => Number.isSafeInteger(v) && (v as number) >= min;
const readEnd = (v: unknown): PlanEnd | null => {
  const { site, id } = (v ?? {}) as Partial<PlanEnd>;
  return isCount(site, 0) && isCount(id, 1) ? { site, id } : null;
};

/** `null`, solange nichts geplant ist: Dann steht auch kein Eintrag im Stand. */
export const plansText = (plans: readonly CityPlan[]): string | null =>
  (plans.length === 0 ? null : JSON.stringify(plans.map(({ track, from, to, owner, work }) => ({ track, from, to, ...(owner ? { owner } : {}), ...(work ? { work } : {}) }))));

/** Unlesbares fällt weg; daran darf kein Stand scheitern. Ob es Lager und Bestellung noch gibt, prüft `gleichePlanungenAb`. */
export function readCityPlans(text: string | undefined): CityPlan[] {
  let rows: unknown;
  try {
    rows = JSON.parse(text ?? '[]');
  } catch {
    return [];
  }
  const plans = new Map<string, CityPlan>();
  for (const row of Array.isArray(rows) ? (rows as unknown[]) : []) {
    if (typeof row !== 'object' || row === null || plans.size >= MAX_CITY_PLANS) continue;
    const { track, owner, work, ...ends } = row as Partial<CityPlan>;
    const [from, to] = [readEnd(ends.from), readEnd(ends.to)];
    if (!isRailTrack(track) || track.points.length > MAX_SHARED_POINTS || !from || !to || from.site === to.site) continue;
    const plan: CityPlan = { track: cleanTrack(track), from, to, owner: typeof owner === 'string' && PERSON.test(owner) ? owner : '' };
    if (typeof work === 'object' && work !== null && WARES[work.ware] && isCount(work.order, 1)) plan.work = { ware: work.ware, order: work.order };
    const ref = refOf(plan);
    if (!plans.has(ref)) plans.set(ref, plan);
  }
  return [...plans.values()];
}
