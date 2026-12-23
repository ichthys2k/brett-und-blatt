/**
 * Zeiger der anderen am Spieltisch (`tableFocus`): rechnet eine Stelle des eigenen Tischs in eine für alle Plätze gleiche
 * Angabe um und zurück. Es geht nie ein Kartenwert mit, nur Zone und Nummer; für die eigene Hand nicht einmal die Nummer.
 */
import type { Spot, TableSpec, Zone } from './types';

export interface TableFocus {
  zone: string;
  at: number | null;
}

/** Zonenkennung, die über das Netz gehen darf. */
export const TABLE_ZONE_PATTERN = /^[a-z0-9-]{1,32}$/;
export const TABLE_AT_MAX = 999;

/** Arten, auf die man zeigen kann. Knöpfe, Eingaben und Vorräte hängen vom eigenen Platz und seinen Zügen ab. */
const POINTABLE = new Set<Zone['kind']>(['grid', 'points', 'rack', 'pile', 'stock', 'row', 'trick', 'hand', 'seat-hand', 'bench', 'arena', 'hero', 'dice', 'cup', 'bell']);

const sharedOf = (zone: Zone) => ('shared' in zone ? zone.shared : undefined);
/** Eigene Hand und eigene Plättchenbank: Die Stelle in einer sortierten Ablage verriete etwas. */
const isPrivate = (zone: Zone) => zone.kind === 'hand' || (zone.kind === 'bench' && zone.id === 'bank') || sharedOf(zone)?.zone === 'hand';

/** Was die anderen erfahren dürfen, wenn man auf `spot` zeigt; `null`: nichts. */
export function focusOf(spec: TableSpec, spot: Spot): TableFocus | null {
  // Wo schon der Zug die Lösung verriete (Fix gefunden!), gilt das auch für den Zeiger.
  if (spec.secretMoves) return null;
  const zone = spec.zones.find((z) => z.id === spot.zone);
  if (!zone || !POINTABLE.has(zone.kind)) return null;
  if (isPrivate(zone)) return { zone: 'hand', at: null };
  const shared = sharedOf(zone);
  const id = shared?.zone ?? zone.id;
  const at = shared?.at ? shared.at[spot.at] : spot.at;
  return at !== undefined && Number.isInteger(at) && at >= 0 && at <= TABLE_AT_MAX && TABLE_ZONE_PATTERN.test(id) ? { zone: id, at } : null;
}

/** Stelle des eigenen Tischs zu einer empfangenen Angabe; `null`, wenn es sie hier nicht gibt (auch `hand`: dafür der Platz). */
export function spotOfFocus(spec: TableSpec, focus: TableFocus): Spot | null {
  if (focus.at === null || focus.zone === 'hand') return null;
  for (const zone of spec.zones) {
    const shared = sharedOf(zone);
    if (!POINTABLE.has(zone.kind) || isPrivate(zone) || (shared?.zone ?? zone.id) !== focus.zone) continue;
    const at = shared?.at ? shared.at.indexOf(focus.at) : focus.at;
    const size = zone.kind === 'grid' ? zone.cols * zone.rows : zone.kind === 'points' ? zone.points.length : TABLE_AT_MAX + 1;
    return at >= 0 && at < size ? { zone: zone.id, at } : null;
  }
  return null;
}
