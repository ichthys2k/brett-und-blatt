import { describe, expect, it } from 'vitest';
import { DORF_PORTAL_SITES, DORF_TABLE_SITES } from '../src/karte';
import {
  TISCH_RUBRIKEN_JE_PLATZ,
  TISCH_SPIELE,
  TISCH_WECHSEL_MS,
  dorfTische,
  spieleDerRubrik,
  tischSlot,
  tischSpielAm,
} from '../src/tische';
import { DORF_VARIANT } from '../src/variante';

describe('Dorftische (D2 #1896)', () => {
  it('hat eine Rubrik und ein Spiel je Tischplatz', () => {
    expect(TISCH_RUBRIKEN_JE_PLATZ.length).toBe(DORF_TABLE_SITES.length);
    expect(DORF_VARIANT.tables.length).toBe(DORF_TABLE_SITES.length);
    expect(DORF_VARIANT.tableSites).toBe(DORF_TABLE_SITES);
    expect(DORF_VARIANT.tableRooms).toBe(true);
    expect(DORF_VARIANT.portalSites).toBe(DORF_PORTAL_SITES);
  });

  it('zeigt nie dasselbe Spiel an zwei Tischen zugleich', () => {
    for (let slot = 0; slot < 60; slot += 1) {
      const ids = DORF_TABLE_SITES.map((_, platz) => tischSpielAm(platz, slot).id);
      expect(new Set(ids).size, `Tag ${slot}`).toBe(ids.length);
    }
  });

  it('bleibt an einem Tag gleich und wechselt am nächsten', () => {
    const t0 = Date.UTC(2026, 11, 18, 3, 0, 0);
    expect(dorfTische(t0)).toEqual(dorfTische(t0 + 3 * 60 * 60 * 1000));
    expect(tischSlot(t0 + TISCH_WECHSEL_MS)).toBe(tischSlot(t0) + 1);
    expect(dorfTische(t0).map((t) => t.game)).not.toEqual(dorfTische(t0 + TISCH_WECHSEL_MS).map((t) => t.game));
  });

  it('kommt innerhalb einer Rubrik reihum an jedes Spiel', () => {
    for (const rubrik of ['brett', 'karten', 'familie'] as const) {
      const liste = spieleDerRubrik(rubrik);
      const gesehen = new Set<string>();
      for (let slot = 0; slot < liste.length; slot += 1) {
        TISCH_RUBRIKEN_JE_PLATZ.forEach((r, platz) => {
          if (r === rubrik) gesehen.add(tischSpielAm(platz, slot).id);
        });
      }
      expect(gesehen.size, rubrik).toBe(liste.length);
    }
  });

  it('nennt Rubrik und Spielerzahl für die Anzeige', () => {
    for (const t of dorfTische(0)) {
      expect(t.rubrik).toMatch(/spiele$/);
      expect(t.min).toBeGreaterThanOrEqual(1);
      expect(t.max).toBeGreaterThanOrEqual(t.min!);
      expect(TISCH_SPIELE.some((s) => s.id === t.game)).toBe(true);
    }
  });

  it('hat keine doppelten Spiele in der Liste', () => {
    expect(new Set(TISCH_SPIELE.map((s) => s.id)).size).toBe(TISCH_SPIELE.length);
  });
});
