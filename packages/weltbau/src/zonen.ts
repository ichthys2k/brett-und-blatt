/*
 * Zonen und Baubudget (#2116): Die Welt ist in Quadrate von 32 m geteilt (so groß wie ein Geländeblock). Jede Zone trägt
 * nur eine begrenzte Menge gebauter Teile, gewichtet nach Größe, damit auch Handys mitkommen. Erzeugte Teile der Welt
 * zählen nicht. Später bekommen Zonen Besitzer und eigene Detailstufen.
 */
import { hasKenneyModel, placementBox } from '@brett-und-blatt/kenney3d/light';
import { WIRKUNGEN, type Wirkung } from './atmosphaere';
import { wesenKosten, type Wesen } from './wesen';
import { STATION_KOSTEN, type WeltAuftrag } from './auftraege';
import { FLAECHE_ZELLE, flaechenKosten, type Flaeche } from './flaechen';
import type { BauTeil } from './types';

export const ZONE_METER = 32;
/** Punkte je Zone (geschätzt; nach Messung auf Handys nachstellen). */
export const ZONE_BUDGET = 400;

export function zoneVon(x: number, z: number): string {
  return `${Math.floor(x / ZONE_METER)},${Math.floor(z / ZONE_METER)}`;
}

/** Punkte eines Teils: klein 1, mittel 2, groß 4 (größte Kante der Box, mit Skalierung). */
export function teilKosten(t: Pick<BauTeil, 'kit' | 'model' | 'pos' | 'rotY' | 'scale'>): number {
  if (!hasKenneyModel(t)) return 1;
  const b = placementBox(t);
  const kante = Math.max(b.max[0] - b.min[0], b.max[1] - b.min[1], b.max[2] - b.min[2]);
  return kante <= 1.5 ? 1 : kante <= 4 ? 2 : 4;
}

/** Verbrauchte Punkte je Zone. */
export function budgetJeZone(teile: Iterable<BauTeil>, flaechen: Iterable<Flaeche> = [], wirkungen: Iterable<Wirkung> = [], wesen: Iterable<Wesen> = [], auftraege: Iterable<WeltAuftrag> = []): Map<string, number> {
  const m = new Map<string, number>();
  for (const t of teile) {
    const z = zoneVon(t.pos[0], t.pos[2]);
    m.set(z, (m.get(z) ?? 0) + teilKosten(t));
  }
  for (const f of flaechen) {
    const z = zoneVon(f.c[0] * FLAECHE_ZELLE, f.c[1] * FLAECHE_ZELLE);
    m.set(z, (m.get(z) ?? 0) + flaechenKosten(f));
  }
  for (const w of wirkungen) {
    const z = zoneVon(w.p[0], w.p[2]);
    m.set(z, (m.get(z) ?? 0) + WIRKUNGEN[w.a].kosten);
  }
  for (const w of wesen) {
    const z = zoneVon(w.p[0], w.p[2]);
    m.set(z, (m.get(z) ?? 0) + wesenKosten(w));
  }
  for (const q of auftraege)
    for (const p of q.s) {
      const z = zoneVon(p[0], p[2]);
      m.set(z, (m.get(z) ?? 0) + STATION_KOSTEN);
    }
  return m;
}
