/*
 * Arbeitet ein Haus gerade? (#2577) Nur gelesen aus dem Kern, rein, ohne three und DOM. Danach bewegen sich die Häuser in 3D
 * (`workScene.ts`). Werkstätten und Quellen: ein Arbeitsgang läuft. Wasserrad: Es hat Wasser. Welle: Sie hängt an einem Antrieb,
 * der sich dreht. Lager, Sortierweiche, Kippe und Ziel: Eben kam eine Ware an (Lager auch: ging eine hinaus, oder der Träger lief).
 * Erdlader: Eben ging eine Ware hinaus.
 */
import { walkPower, type BuildingNode, type Site, type Strand } from '@brett-und-blatt/fabrik';

/** So viele Takte nach der letzten Ware gilt ein Durchgangshaus noch als beschäftigt (2 Sekunden). */
export const RECENT = 40;

/** Wellen, die gerade Kraft weitergeben. Ändert sich nur beim Umbau. */
export function drivenShafts(site: Site): ReadonlySet<number> {
  const driven = new Set<number>();
  walkPower(site, (_, to) => void (to.type.kind === 'shaft' && driven.add(to.id)));
  return driven;
}

/** Takt 0 heißt „noch nie“. */
const fresh = (at: number, tick: number): boolean => at > 0 && tick - at < RECENT;
/** Eintrittstakt der jüngsten Ware auf einem Strang, 0 wenn er leer ist. */
const newest = (s: Strand): number => (s.count > 0 ? s.entered[(s.head + s.count - 1) % s.lanes.length]! : 0);

export function isBusy(b: BuildingNode, tick: number, shafts: ReadonlySet<number>): boolean {
  switch (b.type.kind) {
    case 'machine': return b.busyUntil >= 0;
    case 'drive': return b.points > 0 || b.flow > 0;
    case 'shaft': return shafts.has(b.id);
    case 'store': return fresh(b.went, tick) || b.ins.some((s) => fresh(s.lastOut, tick)) || b.outs.some((s) => fresh(newest(s), tick));
    case 'sorter':
    case 'tip':
    case 'target': return b.ins.some((s) => fresh(s.lastOut, tick));
    case 'scoop': return b.outs.some((s) => fresh(newest(s), tick));
    default: return false;
  }
}
