import { describe, expect, it } from 'vitest';
import { naechsterOrt, ankunftVon } from '../src/orte';
import { inKartenOrt, KARTEN_ORTE, kartenColliders, kartenSensoren } from '../src/kartenorte';
import { aufKartenOrt } from '../src/kartenSperren';
import { buildWelt } from '../src/welt';

describe('Kartenorte aus Figurenzauber in der Stadt', () => {
  const welt = buildWelt();

  it('hat an beiden Orten ein erreichbares Portal', () => {
    expect(KARTEN_ORTE.map((o) => o.id)).toEqual(['altstadt', 'burg']);
    for (const o of KARTEN_ORTE) {
      const id = o.id === 'burg' ? 'portal-figurenzauber' : 'portal-figurenzauber-altstadt';
      const a = ankunftVon(id)!;
      expect(welt.kollision.blocked(a[0], a[1], 0.4), o.id).toBe(false);
      expect(inKartenOrt(a[0], a[1], welt.relief.y(a[0], a[1]) + 0.5, 0.4), o.id).toBe(false);
      expect(naechsterOrt(a[0], a[1])?.id).toBe(id);
    }
  });

  it('liegt ganz in den freigehaltenen Flächen und führt von unten auf den Kartenboden', () => {
    for (const o of KARTEN_ORTE) {
      for (const b of o.map.solids) expect(aufKartenOrt(o.lage[0] + Math.max(-24, Math.min(24, b.x)), o.lage[2] + Math.max(-24, Math.min(24, b.z))), o.id).toBe(true);
      // Die unterste sichtbare Stufe über dem Gelände ist höchstens eine Sprunghöhe hoch.
      const stufen = o.zutaten.filter((b) => b.h > 0 && b.d < 5);
      const unten = stufen.map((b) => o.lage[1] + b.y + b.h - welt.relief.y(o.lage[0] + b.x, o.lage[2] + b.z)).filter((h) => h > 0);
      expect(Math.min(...unten), o.id).toBeLessThan(1);
    }
  });

  it('gibt jedem Körper eine eigene Kennung', () => {
    const ids = [...kartenColliders(), ...kartenSensoren()].map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
