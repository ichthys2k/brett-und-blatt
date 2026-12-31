/**
 * Geländeaufträge im Speicherformat: je Auftrag eine Zeile, die Sollpunkte gepackt als Reihen. Ob ein Auftrag am Gelände
 * gilt, prüft `checkOrder` beim Anlegen; hier zählt nur, dass er heil ist.
 */
import { HEIGHT_MAX, HEIGHT_MIN, MAX_ORDER_POINTS, isMaterial, type OrderPoint, type TerrainOrder } from '@brett-und-blatt/gelaende';

/** Nach Nummer gespeichert: nur hinten anhängen. */
const ORIGINS = ['manual', 'rail', 'site'] as const;

/** Nebeneinander liegende Punkte einer Zeile: `[j, i, Höhe, Unterschied, …]`. */
type Run = number[];
/** `[id, origin, ref, by, prio, paused, done, dumpMaterials, targets, walled]` */
type OrderRow = [string, number, string, string, number, number, number, number[], Run[], number[]];

function packTargets(targets: readonly OrderPoint[]): Run[] {
  const runs: Run[] = [];
  let last: OrderPoint | undefined;
  for (const p of targets) {
    if (last && p.j === last.j && p.i === last.i + 1) runs[runs.length - 1]!.push(p.cm - last.cm);
    else runs.push([p.j, p.i, p.cm]);
    last = p;
  }
  return runs;
}

/** `null`: keine geordneten Reihen mit erlaubten Höhen. */
function unpackTargets(v: unknown): OrderPoint[] | null {
  if (!Array.isArray(v)) return null;
  const out: OrderPoint[] = [];
  for (const run of v as unknown[]) {
    if (!Array.isArray(run) || run.length < 3 || !run.every((n) => Number.isSafeInteger(n))) return null;
    const [j, first, ...steps] = run as number[];
    const before = out[out.length - 1];
    if (before && (j! < before.j || (j === before.j && first! <= before.i))) return null;
    let cm = 0;
    for (const [n, step] of steps.entries()) {
      cm += step;
      if (cm < HEIGHT_MIN || cm > HEIGHT_MAX || out.length >= MAX_ORDER_POINTS) return null;
      out.push({ i: first! + n, j: j!, cm });
    }
  }
  return out;
}

export const orderRows = (orders: readonly TerrainOrder[]): unknown[] => orders.map((o): OrderRow => [
  o.id, ORIGINS.indexOf(o.origin), o.ref, o.by, o.prio, o.paused ? 1 : 0, o.done ? 1 : 0, [...o.dumpMaterials], packTargets(o.targets),
  o.walled.flatMap(({ i, j }) => [i, j]),
]);

const ID = /^[a-z0-9-]{1,40}$/;
const REF = /^[a-z0-9-]{0,40}$/;
const BY = /^([0-9a-f]{8})?$/;
const isFlag = (v: unknown): boolean => v === 0 || v === 1;

/** `unknown`: heil, aber mit einem Stoff, den erst eine neuere App kennt. */
export function readOrders(v: unknown): TerrainOrder[] | 'unknown' | 'broken' {
  if (!Array.isArray(v)) return 'broken';
  const out: TerrainOrder[] = [];
  let unknown = false;
  for (const row of v as unknown[]) {
    if (!Array.isArray(row) || row.length !== 10) return 'broken';
    const [id, origin, ref, by, prio, paused, done, dump, packed, walled] = row as unknown[];
    if (typeof id !== 'string' || !ID.test(id) || out.some((o) => o.id === id)) return 'broken';
    if (typeof ref !== 'string' || !REF.test(ref) || typeof by !== 'string' || !BY.test(by)) return 'broken';
    if (!ORIGINS[origin as number] || ![0, 1, 2].includes(prio as number) || !isFlag(paused) || !isFlag(done)) return 'broken';
    if (!Array.isArray(dump) || !dump.every((m) => Number.isSafeInteger(m) && (m as number) >= 0)) return 'broken';
    if (!Array.isArray(walled) || walled.length % 2 !== 0 || walled.length > 2 * MAX_ORDER_POINTS || !walled.every((n) => Number.isSafeInteger(n))) return 'broken';
    const targets = unpackTargets(packed);
    if (!targets) return 'broken';
    unknown ||= !dump.every(isMaterial);
    out.push({
      id, origin: ORIGINS[origin as number]!, ref, by, prio: prio as 0 | 1 | 2, paused: paused === 1, done: done === 1,
      dumpMaterials: dump as number[], targets,
      walled: Array.from({ length: walled.length / 2 }, (_, n) => ({ i: walled[2 * n] as number, j: walled[2 * n + 1] as number })),
    });
  }
  return unknown ? 'unknown' : out;
}
