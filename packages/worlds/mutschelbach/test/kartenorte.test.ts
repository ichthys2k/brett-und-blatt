import { describe, expect, it } from 'vitest';
import { naechsterOrt, ankunftVon } from '../src/orte';
import { inKartenOrt, KARTEN_ORTE, kartenColliders, kartenSensoren } from '../src/kartenorte';
import { aufKartenOrt } from '../src/kartenSperren';
import { linkAnkunft } from '../src/schnellreise';
import { buildWelt } from '../src/welt';

describe('Kartenorte aus Figurenzauber in der Stadt', () => {
  const welt = buildWelt();

  it('hat an jedem Ort ein erreichbares Portal', () => {
    expect(KARTEN_ORTE.map((o) => o.id)).toEqual(['altstadt', 'burg', 'schule']);
    for (const o of KARTEN_ORTE) {
      const id = o.id === 'burg' ? 'portal-figurenzauber' : `portal-figurenzauber-${o.id}`;
      const a = ankunftVon(id)!;
      expect(welt.kollision.blocked(a[0], a[1], 0.4), o.id).toBe(false);
      expect(inKartenOrt(a[0], a[1], welt.relief.y(a[0], a[1]) + 0.5, 0.4), o.id).toBe(false);
      expect(naechsterOrt(a[0], a[1])?.id).toBe(id);
    }
  });

  it('liegt ganz in den freigehaltenen Flächen und führt von unten auf den Kartenboden', () => {
    // Die Schule steht ebenerdig auf der Wiese, die anderen beiden auf Treppen.
    for (const o of KARTEN_ORTE) {
      for (const b of o.map.solids) expect(aufKartenOrt(o.lage[0] + Math.max(-24, Math.min(24, b.x)), o.lage[2] + Math.max(-24, Math.min(24, b.z))), o.id).toBe(true);
      if (o.id === 'schule') continue;
      // Die unterste sichtbare Stufe über dem Gelände ist höchstens eine Sprunghöhe hoch.
      const stufen = o.zutaten.filter((b) => b.h > 0 && b.d < 5);
      const unten = stufen.map((b) => o.lage[1] + b.y + b.h - welt.relief.y(o.lage[0] + b.x, o.lage[2] + b.z)).filter((h) => h > 0);
      expect(Math.min(...unten), o.id).toBeLessThan(1);
    }
  });

  it('stellt die Schule ebenerdig hin, ohne Keller', () => {
    const o = KARTEN_ORTE.find((k) => k.id === 'schule')!;
    expect(o.map.solids.every((b) => b.y >= -0.5)).toBe(true);
    for (const b of o.map.solids) expect(aufKartenOrt(o.lage[0] + b.x, o.lage[2] + b.z), `${b.x}/${b.z}`).toBe(true);
    for (let x = -25; x <= 25; x += 5) for (let z = -29; z <= 30; z += 5) expect(Math.abs(welt.relief.y(o.lage[0] + x, o.lage[2] + z)), `${x}/${z}`).toBeLessThan(0.02);
    // Durch das Schultor kommt man hinein.
    expect(inKartenOrt(o.lage[0], o.lage[2] + 24.3, 1, 0.35)).toBe(false);
  });

  it('hält das Gelände aus dem Spielgebiet heraus', () => {
    for (const o of KARTEN_ORTE) {
      for (let x = -24; x <= 24; x += 1) for (let z = -24; z <= 24; z += 1) expect(welt.relief.y(o.lage[0] + x, o.lage[2] + z) - o.lage[1], `${o.id} ${x}/${z}`).toBeLessThan(0.05);
    }
  });

  it('bringt den Link `?ziel=schule` vor das Schultor', () => {
    const a = linkAnkunft(welt, 'schule')!;
    expect([a.x, a.z]).toEqual(ankunftVon('portal-figurenzauber-schule'));
    expect(a.z).toBeGreaterThan(KARTEN_ORTE[2]!.eingang.z);
  });

  it('gibt jedem Körper eine eigene Kennung', () => {
    const ids = [...kartenColliders(), ...kartenSensoren()].map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
