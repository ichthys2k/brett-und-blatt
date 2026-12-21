import { describe, expect, it } from 'vitest';
import { ankunftVon, buildWelt, naechsterOrt, ORTE, SPAWN, STADT_R, stadtteilAt, STADTTEILE, tischSpiel } from '../src';

const PORTALE = [
  'kloetzchenland', 'schneeball', 'minigolf', 'rumpelpfad', 'sammelfieber', 'gipfelhuepfer',
  'brezelbach-3d', 'dorf', 'spielwiese', 'bewegungslabor', 'vr-app', 'bibliothek',
];

describe('Orte der Stadt', () => {
  const welt = buildWelt();
  it('hat alle zwölf Portal-Kennungen genau einmal, in den richtigen Gruppen', () => {
    const portale = ORTE.filter((o) => o.art === 'portal');
    expect(portale.map((o) => (o.art === 'portal' ? o.ziel : '')).sort()).toEqual([...PORTALE].sort());
    const gruppe = (g: string) => portale.filter((o) => o.art === 'portal' && o.gruppe === g).length;
    expect([gruppe('abenteuer'), gruppe('experiment'), gruppe('lernen')]).toEqual([6, 5, 1]);
  });

  it('hat eindeutige Kennungen und zwölf Tische, vier je Rubrik', () => {
    expect(new Set(ORTE.map((o) => o.id)).size).toBe(ORTE.length);
    const tische = ORTE.filter((o) => o.art === 'tisch');
    expect(tische.length).toBe(12);
    for (const r of ['brett', 'karten', 'familie']) expect(tische.filter((o) => o.art === 'tisch' && o.rubrik === r).length).toBe(4);
    for (const o of ORTE) {
      if (o.art === 'tisch') expect(o.id).toMatch(/^tisch-(brett|karten|familie)-[1-4]$/);
      if (o.art === 'portal') expect(o.id).toBe(`portal-${o.ziel}`);
      if (o.art === 'ort') expect(o.id).toBe(`ort-${o.ort}`);
    }
  });

  it('liegt jeder Ort in einem Stadtteil innerhalb der Mauer', () => {
    for (const o of ORTE) {
      expect(Math.abs(o.x) < STADT_R && Math.abs(o.z) < STADT_R, o.id).toBe(true);
      expect(stadtteilAt(o.x, o.z), o.id).not.toBeNull();
    }
    expect(stadtteilAt(0, 0)?.id).toBe('markt');
    expect(stadtteilAt(500, 0)).toBeNull();
    for (const s of STADTTEILE) expect(stadtteilAt(s.ankunft[0], s.ankunft[1])?.id, s.id).toBe(s.id);
  });

  it('hat Ankunftspunkte ohne Blocker, die den Ort selbst als nächsten finden', () => {
    for (const o of ORTE) {
      const a = ankunftVon(o.id)!;
      expect(welt.kollision.blocked(a[0], a[1], 0.4), `${o.id} Ankunft`).toBe(false);
      expect(naechsterOrt(a[0], a[1])?.id, o.id).toBe(o.id);
    }
    expect(ankunftVon('gibt-es-nicht')).toBeNull();
    expect(welt.kollision.blocked(SPAWN[0], SPAWN[1], 0.4)).toBe(false);
  });

  it('liefert für jeden Tisch ein Spiel, das täglich wechselt', () => {
    const jetzt = Date.UTC(2026, 11, 21);
    for (const o of ORTE.filter((x) => x.art === 'tisch')) {
      expect(tischSpiel(o, jetzt).length, o.id).toBeGreaterThan(0);
    }
    const spiele = ORTE.filter((x) => x.art === 'tisch' && x.rubrik === 'brett').map((x) => tischSpiel(x, jetzt));
    expect(new Set(spiele).size).toBe(4);
  });

  it('bleibt deterministisch', () => {
    const b = buildWelt();
    expect(b.teile).toEqual(welt.teile);
  });
});
