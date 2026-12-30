import { AMMER_DOERFER, AMMER_ORTE } from './geo/ammerauen';
import { ORTSCHAFTEN } from './ortschaften';
import { LANDZIELE } from './reiseziele';
import { SCHNELLREISE } from './schnellreise';
import type { WegZiel } from './wegweiser';

/*
 * Orte im Weltmenü: Schnellreise (Stadtteile, Land) und „Weg zeigen“ (Kartenziele) zu einer Liste ohne Doppelte,
 * aufgeteilt in vier Reiter. Zusammengeführt wird über den Namen, weil Reiseziele und Kartenziele eigene Kennungen haben.
 * Reine Rechnung ohne three, React und DOM.
 */

/** Kartenziele, die im Menü unter „Mitmachen“ stehen statt unter „Orte“. */
export const MITMACH_WEGE: ReadonlySet<string> = new Set(['minigolf', 'turmplatz', 'boot', 'stocherkahn', 'feldflur']);

export type OrtsGruppeId = 'stadt' | 'doerfer' | 'natur' | 'ferne';

export const ORTS_GRUPPEN: readonly { id: OrtsGruppeId; title: string }[] = [
  { id: 'stadt', title: 'Stadt' },
  { id: 'doerfer', title: 'Dörfer' },
  { id: 'natur', title: 'Natur' },
  { id: 'ferne', title: 'Ferne' },
];

export interface MenueOrt {
  id: string;
  name: string;
  reise?: { id: string; go: () => void };
  weg?: WegZiel;
}

const DOERFER = new Set<string>([...ORTSCHAFTEN.map((o) => o.id), ...Object.keys(AMMER_ORTE), ...Object.keys(AMMER_DOERFER), 'tuebingen']);
const STADT = new Set<string>(SCHNELLREISE.map((z) => z.id));
const FERNE = new Set<string>(LANDZIELE.filter((z) => z.blatt !== 'umland').map((z) => z.id));

/** Kartenziele ohne Schnellreise: in der Stadt (`ort-`, `portal-`) oder draußen. */
function gruppeVon(reiseId: string | undefined, wegId: string | undefined): OrtsGruppeId {
  if (reiseId) {
    if (reiseId.startsWith('werk-') || STADT.has(reiseId)) return 'stadt';
    if (DOERFER.has(reiseId)) return 'doerfer';
    return FERNE.has(reiseId) ? 'ferne' : 'natur';
  }
  if (wegId?.startsWith('ort-') || wegId?.startsWith('portal-') || wegId?.startsWith('viertel-')) return 'stadt';
  return wegId?.startsWith('dorf-') ? 'doerfer' : 'natur';
}

/** Die Reiter der Orte; leere fehlen. Stadt in der Reihenfolge der Stadt, sonst nach Namen. */
export function ortsGruppen(reisen: readonly { id: string; name: string; go: () => void }[], wege: readonly WegZiel[]): { id: OrtsGruppeId; title: string; orte: MenueOrt[] }[] {
  const orte = new Map<string, MenueOrt>();
  for (const { id, name, go } of reisen) if (!orte.has(name)) orte.set(name, { id, name, reise: { id, go } });
  for (const weg of wege) {
    const ort = orte.get(weg.name);
    if (ort) ort.weg = weg;
    else orte.set(weg.name, { id: weg.id, name: weg.name, weg });
  }
  return ORTS_GRUPPEN.map((g) => {
    const darin = [...orte.values()].filter((o) => gruppeVon(o.reise?.id, o.weg?.id) === g.id);
    return { ...g, orte: g.id === 'stadt' ? darin : darin.sort((a, b) => a.name.localeCompare(b.name, 'de')) };
  }).filter((g) => g.orte.length > 0);
}
