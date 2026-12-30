/**
 * Abgelegte Waren: Holz und anderes, das nicht zu Boden wird, bleibt als Haufen liegen, bis jemand es aufhebt oder die Zeit um
 * ist. Nur ganze Zahlen und feste Reihenfolge, damit alle Geräte einer Gruppe dasselbe rechnen.
 */
import { WARES, type WareId } from '@brett-und-blatt/fabrik';
import { RESPROUT } from '@brett-und-blatt/gelaende';

/** Stelle in Dezimetern der Welt, Ware, Stück, Takt des letzten Ablegens (Uhr des Walds). `owner` schreibt zurzeit niemand: Dafür fehlt in der öffentlichen Stadt der passende Datenschutztext. */
export type Heap = readonly [x: number, z: number, ware: WareId, count: number, since: number, owner?: string];

/** Sieben Tage nach dem letzten Ablegen ist ein Haufen weg. */
export const HEAP_DAYS = 7;
export const HEAP_TICKS = HEAP_DAYS * RESPROUT;
/** Mehr liegt an einem Werkort nicht; dann muss erst etwas aufgehoben werden. Verdrängt wird nie etwas. */
export const MAX_HEAPS = 300;
/** Wo die Person am Haufen steht, je Person. */
export const MAX_HEAPS_EACH = 12;

const order = (a: Heap, b: Heap): number => a[4] - b[4] || a[0] - b[0] || a[1] - b[1] || a[2] - b[2];

/** Ohne Verfallenes. Ändert sich nichts, bleibt es dieselbe Liste. */
export function freshHeaps(heaps: readonly Heap[], now: number): readonly Heap[] {
  return heaps.some((h) => now - h[4] >= HEAP_TICKS) ? heaps.filter((h) => now - h[4] < HEAP_TICKS) : heaps;
}

export const heapAt = (heaps: readonly Heap[], x: number, z: number, ware: WareId): Heap | undefined => heaps.find((h) => h[0] === x && h[1] === z && h[2] === ware);

/** Legt dazu oder neu hin; `null` = kein Platz, oder dort liegt schon etwas von jemand anderem. */
export function withHeap(heaps: readonly Heap[], [x, z, ware, count, now, owner]: Heap): readonly Heap[] | null {
  const there = heapAt(heaps, x, z, ware);
  if (there ? there[5] !== owner : heaps.length >= MAX_HEAPS || (owner !== undefined && heaps.filter((h) => h[5] === owner).length >= MAX_HEAPS_EACH)) return null;
  const total = count + (there?.[3] ?? 0);
  const heap: Heap = owner === undefined ? [x, z, ware, total, now] : [x, z, ware, total, now, owner];
  return [...heaps.filter((h) => h !== there), heap].sort(order);
}

/** Nimmt `n` Stück weg, höchstens alle. */
export const withoutHeap = (heaps: readonly Heap[], heap: Heap, n: number): readonly Heap[] =>
  heaps.flatMap((h): Heap[] => (h !== heap ? [h] : h[3] > n ? [(h[5] === undefined ? [h[0], h[1], h[2], h[3] - n, h[4]] : [h[0], h[1], h[2], h[3] - n, h[4], h[5]])] : []));

/** Vergisst, wer etwas abgelegt hat; es bleibt für alle liegen. */
export const disownHeaps = (heaps: readonly Heap[], owner: string): readonly Heap[] =>
  heaps.map((h): Heap => (h[5] === owner ? [h[0], h[1], h[2], h[3], h[4]] : h));

/** `unknown`: heil, aber mit einer Ware, die erst eine neuere App kennt. */
export function checkHeaps(v: unknown, member: RegExp): 'ok' | 'unknown' | 'broken' {
  if (!Array.isArray(v) || v.length > MAX_HEAPS) return 'broken';
  const seen = new Set<string>();
  const sound = v.every((row: unknown, n) => {
    if (!Array.isArray(row) || (row.length !== 5 && row.length !== 6) || !row.slice(0, 5).every((e) => Number.isSafeInteger(e))) return false;
    if (row[2] < 0 || row[3] < 1 || row[4] < 0 || (row.length === 6 && (typeof row[5] !== 'string' || !member.test(row[5])))) return false;
    const key = `${row[0]},${row[1]},${row[2]}`;
    if (seen.has(key) || (n > 0 && order(v[n - 1] as Heap, row as unknown as Heap) >= 0)) return false;
    seen.add(key);
    return true;
  });
  return !sound ? 'broken' : (v as Heap[]).every((h) => WARES[h[2]]) ? 'ok' : 'unknown';
}
