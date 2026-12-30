/** Aufträge der Leute am eigenen Werkort: wo sie liegen, was man bringt und wer wo fragt. Die Regeln stehen in `packages/anliegen`. */
import { jobOf, pointsOf, toWorld, type Goods, type Job, type Need as JobNeed, type Point, type Spot as Plot } from '@brett-und-blatt/anliegen';
import { WARES, type WareKey } from '@brett-und-blatt/fabrik';
import { CELL_M, UNITS_PER_WARE } from '@brett-und-blatt/gelaende';
import type { Bag, JobRecord } from '@brett-und-blatt/werkort';
import { freeUnits } from './carry';
import type { Spot } from './aim';
import { waresOf, type Need } from './recipes';

/** Ein Auftrag an seinem festen Platz. Der Platz darf sich nie ändern, sobald Kinder dort gebaut haben. */
export interface JobSite { job: Job; at: Plot }

export function jobSite(id: string, i: number, j: number, turn: Plot['turn']): JobSite {
  const job = jobOf(id);
  if (!job) throw new Error(`Unbekannter Auftrag ${id}`);
  return { job, at: { i, j, turn } };
}

/** Was man auch ohne Fabrik sammelt und ausschüttet. */
const BY_HAND: readonly string[] = ['wood', 'limestone', 'clay', 'soil', 'river-sand'];
/** Verlangt der Auftrag Waren, die erst eine Fabrik herstellt? */
export const needsFactory = ({ job }: JobSite): boolean =>
  job.needs.some((n) => (n.kind === 'goods' ? Object.keys(n.goods) : n.kind === 'cover' ? [n.material] : []).some((key) => !BY_HAND.includes(key)));

/** Ein Punkt des Platzes in Metern. */
export const placed = (at: Plot, p: Point): Spot => {
  const { i, j } = toWorld(at, p);
  return { x: i * CELL_M, z: j * CELL_M };
};
/** Mitte des Platzes in Metern. */
export const jobCentre = ({ job, at }: JobSite): Spot => placed(at, [(job.size[0] - 1) / 2, (job.size[1] - 1) / 2]);
/** Wer fragt, steht neben der oberen Ecke, außerhalb des Platzes. */
export const giverSpot = ({ at }: JobSite): Spot => placed(at, [-1.5, 1]);
/** Alle Rasterpunkte des Platzes. */
export const jobPoints = ({ job, at }: JobSite): { i: number; j: number }[] => pointsOf([[0, 0], [job.size[0] - 1, job.size[1] - 1]]).map((p) => toWorld(at, p));

/** Abstand zum Platz in Metern, darauf 0. */
export function jobDistance({ job, at }: JobSite, { x, z }: Spot): number {
  const a = placed(at, [0, 0]);
  const b = placed(at, [job.size[0] - 1, job.size[1] - 1]);
  return Math.hypot(Math.max(Math.min(a.x, b.x) - x, 0, x - Math.max(a.x, b.x)), Math.max(Math.min(a.z, b.z) - z, 0, z - Math.max(a.z, b.z)));
}

export const broughtTo = (record: JobRecord | undefined): Goods =>
  Object.fromEntries((record?.brought ?? []).map(([id, count]) => [WARES[id]!.key, count]));

const goodsOf = (needs: readonly JobNeed[]): [WareKey, number][] => needs.flatMap((n) => (n.kind === 'goods' ? (Object.entries(n.goods) as [WareKey, number][]) : []));

/** Welche Waren noch fehlen. */
export function goodsLeft({ needs }: Job, record: JobRecord | undefined): Need[] {
  const brought = broughtTo(record);
  return goodsOf(needs).map(([key, count]) => ({ key, name: WARES.find((w) => w.key === key)!.name, count: count - (brought[key] ?? 0) })).filter(({ count }) => count > 0);
}

/** Unter so viel freiem Platz (Waren) passt kein gefällter Baum mehr in den Beutel: die größte Buche gibt sechs Holz. */
const ROOM_FOR_A_TREE = 6;

/** Ein Lager außerhalb des Beutels, aus dem man auch abgeben kann: die eigene Fabrik. */
export interface Depot {
  count(key: string): number;
  /** Nimmt höchstens `n` heraus und sagt, wie viele es waren. */
  take(key: string, n: number): number;
}

/** Der nächste Schritt zu den fehlenden Waren, kurz; `null` = nichts fehlt oder es gibt nichts zu raten. */
export function goodsHint({ needs }: Job, record: JobRecord | undefined, bag: Bag, depot?: Depot): string | null {
  const left = goodsLeft({ needs } as Job, record);
  if (left.length === 0) return null;
  if (left.some(({ key }) => waresOf(bag, key) > 0)) return 'Du hast etwas dabei: hier „Abgeben“.';
  if (left.some(({ key }) => (depot?.count(key) ?? 0) > 0)) return 'In deinem Fabriklager liegt etwas davon: hier „Abgeben“.';
  const wood = left.some(({ key }) => key === 'wood');
  if (wood && freeUnits(bag) < ROOM_FOR_A_TREE * UNITS_PER_WARE) return 'Beutel zu voll: Fach mit Inhalt wählen und ausschütten.';
  if (wood) return 'Holz: Fälle Bäume, etwa im Wäldchen.';
  return left.some(({ key }) => key === 'limestone') ? 'Kalkstein gräbst du unter den Felsbrocken.' : null;
}
